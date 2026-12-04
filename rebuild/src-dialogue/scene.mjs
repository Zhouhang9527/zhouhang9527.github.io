import {getPortrait,setPortrait} from './preference.mjs';
import {lookFor,periods} from './period.mjs';
const assetPath='/ginka-pack/';
const lookup=(root,s)=>root.querySelector('#'+s);
export function renderer(canvas,layers,forms,{load,displayWidth,stageWidth=canvas.width,stageHeight=canvas.height}={}){
 const front=canvas.getContext('2d'),cache=new Map(), back=document.createElement('canvas');back.width=stageWidth;back.height=stageHeight;
 const scratch=back.getContext('2d'); if(!front||!scratch)throw Error('Canvas 2D unavailable');
 load??=(path=>{const i=new Image();i.src=path;return i.decode().then(()=>i)});
 // Preserve original layer coordinates, then filter the finished frame
 // down to the backing size actually needed by the display.
 const smaller=[document.createElement('canvas'),document.createElement('canvas')];
 let revision=0, painted=false;
 const targetWidth=()=>Math.min(back.width,Math.round((displayWidth?.()||0)*(window.devicePixelRatio||1))||back.width);
 function present(){
  const target=targetWidth(),height=Math.round(back.height*target/back.width);
  let src=back, step=0;
  while(src.width>target*2){
   const dest=smaller[step++%2];dest.width=Math.ceil(src.width/2);dest.height=Math.ceil(src.height/2);
   const c=dest.getContext('2d');c.imageSmoothingQuality='high';c.drawImage(src,0,0,dest.width,dest.height);src=dest;
  }
  if(canvas.width!==target||canvas.height!==height){canvas.width=target;canvas.height=height;}
  front.imageSmoothingQuality='high';front.globalCompositeOperation='copy';front.drawImage(src,0,0,target,height);front.globalCompositeOperation='source-over';
 }
 let watch;
 if(displayWidth&&typeof ResizeObserver!=='undefined'){
  watch=new ResizeObserver(()=>{if(painted&&canvas.getBoundingClientRect().width>0&&canvas.width!==targetWidth())present();});
  watch.observe(canvas,{box:'device-pixel-content-box'});
 }
 function image(id){
  if(!layers[id])return Promise.reject(Error('missing layer '+id));
  if(!cache.has(id)){
   const p=load(assetPath+layers[id].url).catch(error=>{if(cache.get(id)===p)cache.delete(id);throw error});
   cache.set(id,p);
   if(cache.size>56)cache.delete(cache.keys().next().value);
  }
  return cache.get(id);
 }
 const prepare=state=>Promise.all(state.layers.map(image));
 return {
  preload(state){return state?prepare(state):Promise.resolve([])},
  cancel(){++revision},
  dispose(){++revision;watch?.disconnect();},
  async show(state,commit){
   const token=++revision, images=await prepare(state);
   if(token!==revision)return false;
   const dx=Math.floor((back.width-forms[state.form].canvas.width)/2);
   state.layers.forEach((id,i)=>{
    const [x,y,w,h]=layers[id].rect,bitmap=images[i];
    if(bitmap.naturalWidth!==w||bitmap.naturalHeight!==h)throw Error('invalid dimensions '+id);
   });
   scratch.clearRect(0,0,back.width,back.height);
   state.layers.forEach((id,i)=>{
    const [x,y]=layers[id].rect;scratch.drawImage(images[i],x+dx,y);
   });
   // Present the completed frame and update the text in the same JS task.
   painted=true;present();
   canvas.dataset.state=state.id;commit?.();return true;
  },
 };
}
export async function mount(root){
 const $=s=>lookup(root,s), [f,d,m,p]=['form','dress','mode','period'].map($);
 const status=t=>$('status').textContent=t;
 let pack;
 try{
  const r=await fetch(assetPath+'manifest.json');if(!r.ok)throw Error('pack missing');pack=await r.json();if(pack.version!==3)throw Error('pack schema');
 }catch{ $('line').textContent='没有加载私有角色素材。阅读博客不受影响。';return; }
 const states=Object.values(pack.states),draw=renderer($('stand'),pack.layers,pack.forms,{displayWidth:()=>$('stand').getBoundingClientRect().width}),audio=new Audio();
 audio.preload='none';
 let track=[],dressStates=[],faces=[],cursor=0,asked=0,current=null,serial=0;
 const opts=(select,rows,k,l)=>select.replaceChildren(...rows.map(item=>new Option(l(item),k(item))));
 const extras={snapshot:'原作场景记录',definition:'原作资源定义（未核实剧情）',paired:'原作同条对白配对'};
 const note=s=>[extras[s.source.kind],s.source.scene||'',s.source.record||''].filter(Boolean).join(' · ');
 function stop(){audio.pause();audio.removeAttribute('src');audio.load();$('silence').hidden=true;}
 function display(){
  $('prev').disabled=asked<=0;$('next').disabled=asked>=track.length-1||m.value==='debug';
  $('advancePortrait').disabled=m.value==='debug'||asked>=track.length-1;
 }
 async function go(index){
  if(index<0||index>=track.length)return;
  asked=index;display();
  const line=track[index],state=lookFor(pack,line,d.value),call=++serial;
  if(!state){status('找不到立绘状态。');return;}
  if(current?.id!==line.id)stop();
  try{
   const done=await draw.show(state,()=>{
    cursor=index;current=line; if(line.voice){$('voice-choice').value=String(index);} $('line').lang=line.language==='ja'?'ja':'zh-CN';$('speaker').textContent=line.speaker||'银花';
    $('line').textContent=line.text;const original=$('line-original');original.textContent=line.language==='ja'?'':(line.originalJapanese??'');original.hidden=!original.textContent;$('source').textContent=line.from==='original'?(state.id===line.state?'精选原作对白':'同阶段原声 · 换装立绘'):note(state);
    $('listen').hidden=!(line.from==='original'&&line.voice);$('details').textContent=[note(state),state.face,...state.layers.map(id=>id+'  ['+pack.layers[id].rect.join(', ')+']  '+pack.layers[id].blob)].join('\n');
    status(m.value==='debug'?'姿势 '+state.pose+' · '+(state.eye??'无眼部记录')+' / '+(state.mouth??'无嘴部记录'):line.voice?(index+1)+' / '+track.length:'');
   });
   if(!done||call!==serial)return;
   for(const i of [index+1,index-1])if(track[i])draw.preload(lookFor(pack,track[i],d.value)).catch(()=>{});
  }catch{
   if(call===serial){asked=cursor;display();status('当前素材未完整加载，保留上一帧，稍后可重试。');}
  }
 }
 function debugChoice(){
  draw.cancel();stop();const picked=faces[+$('face').value];
  if(!picked)return;
  track=[{id:picked.id,from:'debug',text:'原作立绘 · '+picked.face,state:picked.id}];go(0);
 }
 function debugPose(){
  faces=dressStates.filter(s=>s.pose===$('pose').value);
  opts($('face'),faces,x=>faces.indexOf(x),x=>x.face);debugChoice();
 }
 function sync(keep=false,{save=false,prefer=null}={}){
  const retained=keep?current?.id:null, oldPeriod=prefer??p.value;
  draw.cancel();++serial;asked=cursor=0;
  if(!keep)stop();
  dressStates=states.filter(s=>s.form===f.value&&s.dress===d.value);
  $('debug').hidden=m.value!=='debug';$('evidence').hidden=m.value!=='debug';
  $('period-control').hidden=m.value==='debug';
  if(m.value==='debug'){
   $('voice-picker').hidden=true;
   const poses=[...new Set(dressStates.map(s=>s.pose))].sort();
   opts($('pose'),poses,x=>x,x=>'姿势 '+x.slice(1));debugPose();return;
  }
  const allowed=Object.keys(periods).filter(key=>
   (pack.looks?.[f.value]?.[key]?.[d.value]?.length??0)>0 &&
   pack.lines.some(l=>l.period===key&&pack.states[l.state].form===f.value));
  opts(p,allowed,k=>k,k=>periods[k]);
  if(allowed.includes(oldPeriod))p.value=oldPeriod;
  p.disabled=!allowed.length;
  track=pack.lines.filter(l=>l.period===p.value&&pack.states[l.state].form===f.value&&lookFor(pack,l,d.value));
  $('voice-picker').hidden=m.value!=='original'||!track.length;
  if(m.value==='original')opts($('voice-choice'),track,x=>track.indexOf(x),x=>String(track.indexOf(x)+1).padStart(2,'0')+' · '+x.text+(x.language==='ja'?' [原作日文]':''));
  if(!track.length){
   const s=dressStates[0];if(!s)return;
   track=[{id:s.id,from:'debug',state:s.id,text:'这套造型没有入选原声，仅显示原作立绘。'}];
  }
  if(save&&track.some(line=>line.voice))setPortrait(f.value,p.value,d.value);
  const retainedIndex=track.findIndex(line=>line.id===retained);
  go(Math.max(0,retainedIndex));
 }
 function setForm(prefs=null,save=false){
  opts(d,Object.entries(pack.forms[f.value].dresses),x=>x[0],x=>x[1].label+(x[1].hasScene?'':'（仅定义）'));
  if(prefs&&pack.forms[f.value].dresses[prefs.dress])d.value=prefs.dress;
  sync(false,{save,prefer:prefs?.period});
 }
 f.onchange=()=>setForm(null,true);d.onchange=()=>sync(true,{save:true});m.onchange=()=>sync();p.onchange=()=>sync(false,{save:true});$('pose').onchange=debugPose;$('face').onchange=debugChoice;
 $('voice-choice').onchange=()=>go(+$('voice-choice').value);
 $('next').onclick=$('advancePortrait').onclick=()=>go(asked+1);$('prev').onclick=()=>go(asked-1);
 $('listen').onclick=async()=>{
  const line=current;if(line?.from!=='original'||!line.voice)return;
  if(audio.getAttribute('src')!==assetPath+line.voice)audio.src=assetPath+line.voice;
  audio.currentTime=0;
  try{await audio.play();if(current===line)$('silence').hidden=false;}catch{if(current===line)status('语音未能播放。');}
 };
 $('silence').onclick=stop;audio.onended=()=>$('silence').hidden=true;
 window.addEventListener('pagehide',stop);
 const prefs=getPortrait();
 if(prefs&&pack.forms[prefs.form])f.value=prefs.form;
 setForm(prefs);
}
