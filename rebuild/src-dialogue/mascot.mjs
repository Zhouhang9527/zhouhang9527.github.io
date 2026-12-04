import {renderer} from './scene.mjs';
const mount=document.querySelector('[data-ginka-mascot]');
if(mount){
 const canvas=mount.querySelector('canvas'),audio=new Audio();
 audio.preload='none';
 let ready=null,draw=null,index=-1,revision=0;
 const stop=()=>{audio.pause();audio.removeAttribute('src');audio.load();};
 function start(){
  return ready??=(async()=>{
   const r=await fetch('/ginka/mascot.json');if(!r.ok)throw Error('mascot data unavailable');
   const pack=await r.json();if(pack.version!==1||!pack.idle||!pack.lines?.length)throw Error('invalid mascot data');
   draw=renderer(canvas,pack.layers,pack.forms);
   await draw.show(pack.idle);
   mount.hidden=false;
   draw.preload(pack.lines[0].visual).catch(()=>{});
   return pack;
  })();
 }
 mount.onclick=async()=>{
  const call=++revision;
  try{
   const pack=await start();
   index=(index+1)%pack.lines.length;
   const line=pack.lines[index];
   stop();
   const changed=await draw.show(line.visual,()=>{mount.dataset.clip=line.id;});
   if(!changed||call!==revision)return;
   audio.src='/ginka-pack/'+line.voice;void audio.play().catch(()=>{});
   draw.preload(pack.lines[(index+1)%pack.lines.length].visual).catch(()=>{});
  }catch{} // Never break or alter blog content when private art is unavailable.
 };
 window.addEventListener('pagehide',()=>{revision++;draw?.cancel();stop();});
 window.addEventListener('pageshow',()=>{if(mount.hidden&&canvas.dataset.state)mount.hidden=false;});
 mount.addEventListener('keydown',e=>{
  if(e.key==='Escape'){revision++;draw?.cancel();stop();mount.hidden=true;}
 });
 const defer=()=>{if('requestIdleCallback' in window)requestIdleCallback(()=>void start().catch(()=>{}),{timeout:1200});else setTimeout(()=>void start().catch(()=>{}),300);};
 if(document.readyState==='complete')defer();else window.addEventListener('load',defer,{once:true});
}
