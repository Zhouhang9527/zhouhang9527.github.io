type Point={x:number;y:number};
type Part=Point&{image:string;blend:'over'|'replace'};
type Layer=Part&{slot:string;alternate:Part|null};
type Pose={canvas:{width:number;height:number};base:string;baseOffset?:Point;layers:Layer[];voice:string;text:string};
type Pack={day:Pose;night:Pose};
let release:(()=>void)|undefined,request:Promise<Pack>|undefined;
const pictures=new Map<string,Promise<HTMLImageElement>>();
function image(path:string){
 let p=pictures.get(path);
 if(!p){
  const img=new Image();
  p=new Promise<HTMLImageElement>((resolve,reject)=>{img.onload=()=>resolve(img);img.onerror=()=>{pictures.delete(path);reject(Error('Original sprite unavailable'));};img.src=path;});
  pictures.set(path,p);
 }
 return p;
}
function mount(){
 if(release)return;
 const root=document.querySelector<HTMLElement>('[data-portrait]');
 if(!root)return;
 try{if(localStorage.getItem('ginka.editorial.portraitHidden')==='true')return;}catch{}
 const disclosure=root.querySelector<HTMLDetailsElement>('details')!,canvas=root.querySelector('canvas')!;
 const status=root.querySelector<HTMLElement>('[data-portrait-line]')!;
 const play=root.querySelector<HTMLButtonElement>('[data-portrait-play]')!,mute=root.querySelector<HTMLInputElement>('[data-portrait-muted]')!;
 const ctx=canvas.getContext('2d');if(!ctx)return;
 const motion=matchMedia('(prefers-reduced-motion: reduce)'), wide=matchMedia('(min-width: 800px)');
 const audio=new Audio();audio.preload='none';
 const listeners=new AbortController(),signal=listeners.signal;
 let pose:Pose|null=null, loaded=new Map<string,HTMLImageElement>(), opening=0,timer=0,blinkTimer=0,frame=0,eye=false,mouth=false;
 let graph:AudioContext|null=null,analyser:AnalyserNode|null=null,level=new Uint8Array(256);
 const history=root.querySelector('ol')!;
 const strip=(line:string)=>line.replace(/^["“]|["”]$/g,'');
 try{mute.checked=localStorage.getItem('ginka.editorial.voiceMute')==='true';const log=JSON.parse(sessionStorage.getItem('ginka.editorial.voiceHistory')||'[]');if(Array.isArray(log))for(const t of log.slice(0,6))if(typeof t==='string')addHistory(t,false);}catch{}
 audio.muted=mute.checked;
 try{const volume=Number(localStorage.getItem('ginka.editorial.voiceVolume')??80);if(Number.isFinite(volume))audio.volume=Math.min(100,Math.max(0,volume))/100;}catch{}
 const voiceState=(playing:boolean)=>document.dispatchEvent(new CustomEvent('editorial:voice',{detail:playing&&!audio.muted&&audio.volume>0}));
 function addHistory(text:string,save=true){
  const li=document.createElement('li');li.textContent=text;
  if(save)history.prepend(li);else history.append(li);
  while(history.children.length>6)history.lastElementChild?.remove();
  if(save)try{sessionStorage.setItem('ginka.editorial.voiceHistory',JSON.stringify([...history.children].map(el=>el.textContent)));}catch{}
 }
 function paint(){
  if(!pose||!ctx)return;
  ctx.clearRect(0,0,canvas.width,canvas.height);const base=loaded.get(pose.base);if(!base)return;
  ctx.drawImage(base,pose.baseOffset?.x??0,pose.baseOffset?.y??0);
  for(const layer of pose.layers){
   const part=layer.alternate&&(layer.slot==='eye'&&eye||layer.slot==='mouth'&&mouth)?layer.alternate:layer;
   const raster=loaded.get(part.image);if(!raster)continue;
   if(part.blend==='replace')ctx.clearRect(part.x,part.y,raster.naturalWidth,raster.naturalHeight);
   ctx.drawImage(raster,part.x,part.y);
  }
  canvas.dataset.blink=String(eye&&pose.layers.some(p=>p.slot==='eye'&&!!p.alternate));
  canvas.dataset.mouth=String(mouth&&pose.layers.some(p=>p.slot==='mouth'&&!!p.alternate));
 }
 const reduceMotion=()=>motion.matches||document.documentElement.dataset.reduceMotion==='true';
 const active=()=>disclosure.open&&!document.hidden&&!reduceMotion();
 function cancelFrames(){
  clearTimeout(timer);clearTimeout(blinkTimer);cancelAnimationFrame(frame);eye=false;mouth=false;paint();
 }
 function blink(){
  clearTimeout(timer);
  if(!active()||!pose?.layers.some(p=>p.slot==='eye'&&p.alternate))return;
  timer=window.setTimeout(()=>{if(!active())return;eye=true;paint();blinkTimer=window.setTimeout(()=>{eye=false;paint();blink();},120);},3100+Math.random()*1600);
 }
 function animate(){
  if(audio.paused||!active()||!analyser){if(mouth){mouth=false;paint();}return;}
  analyser.getByteTimeDomainData(level);
  let sum=0;for(const sample of level)sum+=Math.abs(sample-128);
  const next=sum/level.length>3.0;
  if(next!==mouth){mouth=next;paint();}
  frame=requestAnimationFrame(animate);
 }
 async function set(){
  const id=++opening;cancelFrames();audio.pause();play.disabled=true;
  if(!disclosure.open)return;
  const theme=document.documentElement.dataset.theme==='night'?'night':'day';
  status.textContent='正在读取原作立绘…';
  try{
   request??=fetch(root!.dataset.manifest!,{credentials:'same-origin'}).then(r=>{if(!r.ok)throw Error('Private kit unavailable');return r.json() as Promise<Pack>;}).catch(e=>{request=undefined;throw e;});
   const p=(await request)[theme];
   const paths=new Set([p.base,...p.layers.flatMap(part=>[part.image,...(part.alternate?[part.alternate.image]:[])])]);
   const sprites=await Promise.all([...paths].map(async src=>[src,await image(src)] as const));
   if(id!==opening||!root?.isConnected||!disclosure.open)return;
   pose=p;loaded=new Map(sprites);canvas.width=p.canvas.width;canvas.height=p.canvas.height;
   root.dataset.pose=theme;paint();blink();play.disabled=false;status.textContent='';play.textContent='播放原声';
  }catch{if(id===opening)status.textContent='原作资源当前不可用。';}
 }
 function silence(){audio.pause();voiceState(false);cancelFrames();}
 disclosure.addEventListener('toggle',()=>{if(disclosure.open)void set();else{opening++;play.disabled=true;silence();}},{signal});
 mute.addEventListener('change',()=>{audio.muted=mute.checked;voiceState(!audio.paused);try{localStorage.setItem('ginka.editorial.voiceMute',String(mute.checked));}catch{}},{signal});
 play.addEventListener('click',()=>{
  if(!pose||!disclosure.open)return;
  status.textContent=strip(pose.text);addHistory(strip(pose.text));
  try{
   if(!graph){graph=new AudioContext();const source=graph.createMediaElementSource(audio);analyser=graph.createAnalyser();analyser.fftSize=256;level=new Uint8Array(analyser.fftSize);source.connect(analyser);analyser.connect(graph.destination);}
   void graph.resume().catch(()=>{});
  }catch{}
  if(audio.getAttribute('src')!==pose.voice)audio.src=pose.voice;
  else audio.currentTime=0;
  void audio.play().then(()=>{play.textContent='重播原声';cancelAnimationFrame(frame);animate();}).catch(()=>{status.textContent='原声暂时无法播放。';});
 },{signal});
 audio.addEventListener('play',()=>voiceState(true),{signal});
 audio.addEventListener('ended',()=>{cancelFrames();blink();},{signal});
 audio.addEventListener('pause',()=>{voiceState(false);cancelAnimationFrame(frame);mouth=false;paint();},{signal});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)silence();else blink();},{signal});
 motion.addEventListener('change',()=>{cancelFrames();blink();},{signal});
 const observer=new MutationObserver(records=>{
  if(records.some(r=>r.attributeName==='data-theme')&&disclosure.open&&root.dataset.pose!==document.documentElement.dataset.theme)void set();
  else if(records.some(r=>r.attributeName==='data-reduce-motion')){cancelFrames();blink();if(!audio.paused)animate();}
 });
 observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme','data-reduce-motion']});
 root.hidden=false;
 if(wide.matches&&!reduceMotion())disclosure.open=true;
 release=()=>{opening++;silence();observer.disconnect();listeners.abort();if(graph)void graph.close().catch(()=>{});audio.removeAttribute('src');release=undefined;};
}
document.addEventListener('astro:page-load',mount);
document.addEventListener('astro:after-swap',()=>{release?.();mount();});
mount();
export {};
