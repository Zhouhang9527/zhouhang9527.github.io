import {getPortrait,portraitKey} from './preference.mjs';
import {renderer} from './scene.mjs';
const widget=document.querySelector('[data-ginka-widget]');
if(widget){
 const toggle=widget.querySelector('[data-ginka-toggle]'),mount=widget.querySelector('[data-ginka-mascot]');
 const canvas=mount.querySelector('canvas'),bubble=widget.querySelector('[data-ginka-bubble]'),caption=bubble.firstElementChild,original=bubble.querySelector('[data-ginka-original]');
 const audio=new Audio();audio.preload='none';
 let ready=null,draw=null,index=-1,revision=0,open=false,timer=0,showTime=0;
 const hideBubble=()=>{clearTimeout(timer);bubble.hidden=true;caption.textContent='';original.textContent='';original.hidden=true;};
 const hideSoon=ms=>{clearTimeout(timer);timer=setTimeout(hideBubble,ms);};
 function stop(){audio.pause();audio.removeAttribute('src');audio.load();hideBubble();}
 function start(){
  if(!ready)ready=(async()=>{
   const prefs=getPortrait();
   let r=prefs?await fetch('/ginka/portraits/'+portraitKey(prefs)+'.json'):null;
   if(!r?.ok)r=await fetch('/ginka/mascot.json');
   if(!r.ok)throw Error('mascot data unavailable');
   const pack=await r.json();if(pack.version!==2||!pack.idle||!pack.lines?.length)throw Error('invalid mascot data');
   draw=renderer(canvas,pack.layers,pack.forms,{displayWidth:()=>widget.getBoundingClientRect().width});await draw.show(pack.idle);
   draw.preload(pack.lines[0].visual).catch(()=>{});return pack;
  })().catch(error=>{ready=null;throw error;});
  return ready;
 }
 function close(moveFocus=false){
  open=false;revision++;mount.hidden=true;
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
   mount.hidden=false;
  }catch{if(token===revision){close();toggle.setAttribute('aria-label','重新加载银花');}}
 };
 mount.onclick=async()=>{
  if(!open)return;
  const call=++revision;
  try{
   const pack=await start();
   if(!open||call!==revision)return;
   index=(index+1)%pack.lines.length;const line=pack.lines[index];
   stop();
   const changed=await draw.show(line.visual,()=>{
    mount.dataset.clip=line.id;caption.lang=line.language==='ja'?'ja':'zh-CN';
    original.textContent=line.language==='ja'?'':(line.originalJapanese??'');original.hidden=!original.textContent;
    caption.textContent=line.text.startsWith('"')&&line.text.endsWith('"')?line.text.slice(1,-1):line.text;bubble.hidden=false;showTime=Date.now();hideSoon(4500);
   });
   if(!changed||call!==revision||!open)return;
   audio.src='/ginka-pack/'+line.voice;void audio.play().catch(()=>{});
   draw.preload(pack.lines[(index+1)%pack.lines.length].visual).catch(()=>{});
  }catch{} // Missing private art must not disturb reading.
 };
 audio.onended=()=>{if(!bubble.hidden)hideSoon(Math.max(500,2400-(Date.now()-showTime)));};
 audio.onloadedmetadata=()=>{if(!bubble.hidden&&Number.isFinite(audio.duration))hideSoon(Math.min(11000,Math.max(2500,audio.duration*1000+650)));};
 window.addEventListener('pagehide',()=>close());
 // The existing blog keeps this dock mounted during PJAX page changes.
 document.addEventListener('pjax:send',()=>close());
 widget.addEventListener('keydown',e=>{if(e.key==='Escape'&&open){e.stopPropagation();close(true);}});
}
