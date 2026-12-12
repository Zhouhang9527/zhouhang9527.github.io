// The legacy controls own the drawer's aria and focus state. Use their events.
const desktop=matchMedia('(min-width: 768px) and (hover: hover) and (pointer: fine)');
let timer=0, mode='', atEdge=false, pointedInside=false, autoShow=false;
const drawer=()=>document.querySelector('#journal-sidebar')??document.querySelector('.sidebar');
const opened=()=>document.body.classList.contains('sidebar-active');
const clear=()=>{clearTimeout(timer);timer=0;};
function show(kind){
 if(!drawer()||opened())return;
 mode=kind;autoShow=true;
 try{window.dispatchEvent(new CustomEvent('sidebar:show',{detail:kind}));}finally{autoShow=false;}
}
function hide(){
 clear();mode='';
 if(opened())window.dispatchEvent(new Event('sidebar:hide'));
}
function leaveSoon(){
 clear();
 timer=setTimeout(()=>{
  if(mode==='edge'&&!pointedInside&&!drawer()?.contains(document.activeElement))hide();
 },240);
}
function welcome(){
 if(!desktop.matches||document.hidden||!drawer()||opened()||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 show('welcome');
 timer=setTimeout(()=>{if(mode==='welcome')hide();},1500);
}
// Wait until the inherited, deferred controls have registered show/hide.
if(document.readyState==='complete')setTimeout(welcome,0);
else document.addEventListener('DOMContentLoaded',()=>setTimeout(welcome,0),{once:true});

document.addEventListener('pointermove',event=>{
 if(!desktop.matches||document.hidden||event.pointerType!=='mouse'||document.body.classList.contains('search-active'))return;
 if(event.clientX>14&&!atEdge&&mode!=='edge')return;
 const edge=event.clientX<=14;
 const enteredEdge=edge&&!atEdge;
 atEdge=edge;
 const panel=drawer();
 const inside=edge||Boolean(panel?.contains(event.target))||Boolean(mode==='edge'&&panel&&event.clientX<panel.offsetWidth);
 if(enteredEdge&&!opened())show('edge');
 if(mode==='edge'){
  if(inside)clear();
  else if(pointedInside&&!drawer()?.contains(document.activeElement))leaveSoon();
 }
 pointedInside=inside;
},{passive:true});
document.documentElement.addEventListener('pointerleave',()=>{
 atEdge=false;pointedInside=false;
 if(mode==='edge')leaveSoon();
});
function takeControl(event){
 if(mode&&drawer()?.contains(event.target)){
  clear();
  if(mode==='welcome'){
   mode='';
   window.GINKA_LOAD_MUSIC?.().catch(()=>{});
  }
  else if(event.type==='pointerdown')mode='';
 }
}
document.addEventListener('pointerdown',takeControl);
document.addEventListener('focusin',event=>{
 takeControl(event);
 if(mode==='edge'&&!pointedInside&&!drawer()?.contains(event.target))leaveSoon();
});
document.addEventListener('focusout',()=>{
 if(mode==='edge'&&!pointedInside)leaveSoon();
});
window.addEventListener('sidebar:show',()=>{if(!autoShow&&mode){clear();mode='';}});
window.addEventListener('sidebar:hide',()=>{clear();mode='';});
document.addEventListener('pjax:send',()=>{if(desktop.matches)hide();});
desktop.addEventListener('change',()=>{atEdge=false;pointedInside=false;if(mode)hide();});
document.addEventListener('visibilitychange',()=>{
 if(!document.hidden)return;
 atEdge=false;pointedInside=false;
 if(mode)hide();
});
window.addEventListener('pagehide',()=>{atEdge=false;pointedInside=false;if(mode)hide();else clear();});
