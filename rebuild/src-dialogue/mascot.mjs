import {getPortrait,portraitKey,setPortrait} from './preference.mjs';
import {renderer} from './scene.mjs';
const widget=document.querySelector('[data-ginka-widget]');
if(widget){
 const toggle=widget.querySelector('[data-ginka-toggle]'),mount=widget.querySelector('[data-ginka-mascot]');
 const canvas=mount.querySelector('canvas'),bubble=widget.querySelector('[data-ginka-bubble]'),caption=bubble.firstElementChild,original=bubble.querySelector('[data-ginka-original]');
 const tools=widget.querySelector('[data-ginka-tools]'),talk=tools.querySelector('[data-ginka-talk]');
 const dress=tools.querySelector('[data-ginka-dress]'),volume=tools.querySelector('[data-ginka-volume]'),status=tools.querySelector('[data-ginka-status]');
 const audio=new Audio();audio.preload='none';
 const dims={stageWidth:canvas.width,stageHeight:canvas.height,displayWidth:()=>widget.getBoundingClientRect().width};
 const makeDraw=pack=>renderer(canvas,pack.layers,pack.forms,dims);
 const volumeKey='ginka-voice-level-v1',levels=[100,60,30,0];
 let level=100;
 try{const saved=localStorage.getItem(volumeKey);if(saved!==null&&levels.includes(Number(saved)))level=Number(saved);}catch{}
 function syncVolume(){
  audio.volume=level/100;audio.muted=level===0;
  volume.dataset.level=String(level);
  volume.title=volume.ariaLabel='银花语音：'+(level===0?'静音':level+'%')+'，点击切换音量';
 }
 syncVolume();
 volume.onclick=()=>{
  level=levels[(levels.indexOf(level)+1)%levels.length];syncVolume();
  try{localStorage.setItem(volumeKey,String(level));}catch{}
  status.textContent=level===0?'银花语音已静音':'银花语音音量 '+level+'%';
 };
 let ready=null,draw=null,index=-1,revision=0,open=false,changing=false,timer=0,showTime=0;
 const hideBubble=()=>{clearTimeout(timer);bubble.hidden=true;caption.textContent='';original.textContent='';original.hidden=true;};
 const hideSoon=ms=>{clearTimeout(timer);timer=setTimeout(hideBubble,ms);};
 function stop(){audio.pause();audio.removeAttribute('src');audio.load();hideBubble();}
 async function readProfile(prefs, fallback=false){
  let r=prefs?await fetch('/ginka/portraits/'+portraitKey(prefs)+'.json'):null;
  if(!r?.ok&&fallback)r=await fetch('/ginka/mascot.json');
  if(!r?.ok)throw Error('mascot data unavailable');
  const pack=await r.json();if(pack.version!==2||!pack.idle||!pack.lines?.length)throw Error('invalid mascot data');
  return pack;
 }
 function updateDress(pack){
  const current=pack.wardrobe?.find(x=>x.dress===pack.profile?.dress);
  dress.title=dress.ariaLabel=current?'换衣服（当前：'+current.label+'）':'换衣服';
  dress.disabled=(pack.wardrobe?.length??0)<2;
 }
 function start(){
  if(!ready)ready=(async()=>{
   const pack=await readProfile(getPortrait(),true);
   draw=makeDraw(pack);
   await draw.show(pack.idle);
   draw.preload(pack.lines[0].visual).catch(()=>{});return pack;
  })().catch(error=>{draw?.dispose();draw=null;ready=null;throw error;});
  return ready;
 }
 dress.onclick=async()=>{
  if(!open||changing||dress.disabled)return;
  changing=true;talk.disabled=true;mount.setAttribute('aria-busy','true');dress.setAttribute('aria-busy','true');
  const call=++revision;draw?.cancel();let candidate=null;
  try{
   const pack=await start();if(!open||call!==revision)return;
   const at=pack.wardrobe.findIndex(x=>x.dress===pack.profile.dress);
   const next=pack.wardrobe[(at+1)%pack.wardrobe.length];
   const selected={...pack.profile,dress:next.dress};
   const target=await readProfile(selected);
   if(!open||call!==revision)return;
   const current=index<0?-1:target.lines.findIndex(line=>line.id===pack.lines[index]?.id);
   candidate=makeDraw(target);
   const visual=current<0?target.idle:target.lines[current].visual;
   await candidate.preload(visual);
   if(!open||call!==revision)return;
   // Publish in the same render task as the new figure, retaining the line/audio.
   await candidate.show(visual,()=>{
    if(!open||call!==revision)return;
    draw.dispose();draw=candidate;candidate=null;
    index=current;ready=Promise.resolve(target);updateDress(target);
    setPortrait(selected.form,selected.period,selected.dress);
    status.textContent='已换成'+next.label;
   });
  }catch{
   if(open&&call===revision)status.textContent='没有换装成功，已保留当前服装';
  }finally{
   candidate?.dispose();
   if(call===revision){changing=false;talk.disabled=false;mount.removeAttribute('aria-busy');dress.removeAttribute('aria-busy');}
  }
 };
 function close(moveFocus=false){
  open=false;changing=false;revision++;mount.hidden=true;tools.hidden=true;talk.disabled=false;
  mount.removeAttribute('aria-busy');dress.removeAttribute('aria-busy');status.textContent='';
  toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label','展开银花');
  toggle.removeAttribute('aria-busy');draw?.cancel();stop();
  if(moveFocus)toggle.focus({preventScroll:true});
 }
 toggle.onclick=async()=>{
  if(open){close();return;}
  const token=++revision;open=true;
  toggle.setAttribute('aria-busy','true');
  try{
   const pack=await start();
   if(token!==revision||!open)return;
   if(!canvas.dataset.state)await draw.show(pack.idle);
   if(token!==revision||!open)return;
   toggle.removeAttribute('aria-busy');
   toggle.setAttribute('aria-expanded','true');toggle.setAttribute('aria-label','收起银花');
   mount.hidden=false;updateDress(pack);tools.hidden=false;
  }catch{if(token===revision){close();toggle.setAttribute('aria-label','重新加载银花');}}
 };
 async function nextLine(){
  if(!open||changing)return;
  const call=++revision;
  try{
   const pack=await start();
   if(!open||call!==revision)return;
   const nextIndex=(index+1)%pack.lines.length,line=pack.lines[nextIndex];
   stop();
   const changed=await draw.show(line.visual,()=>{
    index=nextIndex;mount.dataset.clip=line.id;caption.lang=line.language==='ja'?'ja':'zh-CN';
    original.textContent=line.language==='ja'?'':(line.originalJapanese??'');original.hidden=!original.textContent;
    caption.textContent=line.text.startsWith('"')&&line.text.endsWith('"')?line.text.slice(1,-1):line.text;bubble.hidden=false;showTime=Date.now();hideSoon(4500);
   });
   if(!changed||call!==revision||!open)return;
   audio.src='/ginka-pack/'+line.voice;void audio.play().catch(()=>{});
   draw.preload(pack.lines[(index+1)%pack.lines.length].visual).catch(()=>{});
  }catch{} // Missing private art must not disturb reading.
 }
 mount.onclick=talk.onclick=nextLine;
 audio.onended=()=>{if(!bubble.hidden)hideSoon(Math.max(500,2400-(Date.now()-showTime)));};
 audio.onloadedmetadata=()=>{if(!bubble.hidden&&Number.isFinite(audio.duration))hideSoon(Math.min(11000,Math.max(2500,audio.duration*1000+650)));};
 window.addEventListener('pagehide',()=>close());
 // The existing blog keeps this dock mounted during PJAX page changes.
 document.addEventListener('pjax:send',()=>close());
 widget.addEventListener('keydown',e=>{if(e.key==='Escape'&&open){e.stopPropagation();close(true);}});
}
