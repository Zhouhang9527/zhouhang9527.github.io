type Variant='day'|'night';
type Mode=Variant|'compare';
class ArtCatalog extends HTMLElement{
 #events?:AbortController;
 disconnectedCallback(){this.#events?.abort();this.#events=undefined;}
 connectedCallback(){
  if(this.#events)return;
  const dialog=this.querySelector<HTMLDialogElement>('dialog');
  if(!dialog||typeof dialog.showModal!=='function')return;
  const view={day:dialog.querySelector<HTMLImageElement>('[data-gallery-day]')!,night:dialog.querySelector<HTMLImageElement>('[data-gallery-night]')!};
  const slider=dialog.querySelector<HTMLInputElement>('[data-gallery-slider]')!,range=slider.parentElement!;
  const title=dialog.querySelector<HTMLElement>('h2')!, stage=dialog.querySelector<HTMLElement>('.gallery-stage')!;
  const expand=dialog.querySelector<HTMLButtonElement>('[data-gallery-expand]')!, close=dialog.querySelector<HTMLButtonElement>('[data-gallery-close]')!;
  const original=dialog.querySelector<HTMLAnchorElement>('[data-gallery-original]')!, state=dialog.querySelector<HTMLElement>('.gallery-state')!;
  const modes=[...dialog.querySelectorAll<HTMLButtonElement>('[data-gallery-mode]')];
  const {signal}=this.#events=new AbortController();
  const opts={signal};
  this.querySelectorAll<HTMLButtonElement>('[data-gallery-compare]').forEach(b=>b.hidden=false);
  let source:{day:HTMLAnchorElement;night:HTMLAnchorElement}|undefined,selected:Variant='day',mode:Mode='day',opener:HTMLElement|undefined;
  const updateSplit=()=>{
   const percent=Number(slider.value);
   stage.style.setProperty('--gallery-split',percent+'%');
   slider.setAttribute('aria-valuetext','左侧日间 '+percent+'%，右侧夜间 '+(100-percent)+'%');
  };
  const resetExpand=()=>{
   dialog.classList.remove('gallery-expanded');expand.setAttribute('aria-pressed','false');expand.textContent='铺满窗口';
  };
  const setMode=(next:Mode)=>{
   if(!source)return;
   mode=next;if(next!=='compare')selected=next;
   const text=next==='compare'?'昼夜对照':next==='day'?'日间':'夜间';
   for(const id of ['day','night'] as const){
    const shown=next==='compare'||next===id;
    view[id].hidden=!shown;
    view[id].setAttribute('aria-hidden',String(!shown));
    if(shown){view[id].alt=source[id].querySelector('img')?.alt??text;if(view[id].src!==source[id].href)view[id].src=source[id].href;}
   }
   stage.dataset.mode=next;range.hidden=next!=='compare';
   for(const button of modes)button.setAttribute('aria-pressed',String(button.dataset.galleryMode===next));
   original.href=source[selected].href;original.textContent=next==='compare'?(selected==='day'?'打开日间原图 ↗':'打开夜间原图 ↗'):'打开原图 ↗';
   state.textContent=text;
  };
  const modified=(event:MouseEvent)=>event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey;
  this.addEventListener('click',event=>{
   if(!(event instanceof MouseEvent)||modified(event)||!(event.target instanceof Element))return;
   const target=event.target.closest<HTMLElement>('[data-gallery-image],[data-gallery-compare]');
   const group=target?.closest<HTMLElement>('[data-gallery-set]');
   if(!group||!target)return;
   const day=group.querySelector<HTMLAnchorElement>('a[data-gallery-image=day]'), night=group.querySelector<HTMLAnchorElement>('a[data-gallery-image=night]');
   if(!day||!night)return;
   event.preventDefault();source={day,night};opener=target;title.textContent=group.dataset.title??'图像预览';
   selected=document.documentElement.dataset.theme==='night'?'night':'day';
   const aspect=Number(group.dataset.aspect);
   dialog.style.setProperty('--gallery-aspect',String(aspect>0?aspect:16/9));
   resetExpand();slider.value='50';updateSplit();setMode((target.dataset.galleryImage as Variant|undefined)??'compare');
   dialog.showModal();
  },opts);
  for(const button of modes)button.addEventListener('click',()=>setMode(button.dataset.galleryMode as Mode),opts);
  slider.addEventListener('input',updateSplit,opts);
  close.addEventListener('click',()=>dialog.close(),opts);
  expand.addEventListener('click',()=>{
   if(dialog.classList.contains('gallery-expanded')){resetExpand();return;}
   dialog.classList.add('gallery-expanded');expand.setAttribute('aria-pressed','true');expand.textContent='退出铺满';
  },opts);
  dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close();},opts);
  dialog.addEventListener('keydown',event=>{
   if(event.target===slider||mode==='compare')return;
   if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();setMode(event.key==='ArrowLeft'?'day':'night');}
  },opts);
  dialog.addEventListener('close',()=>{
   source=undefined;view.day.removeAttribute('src');view.night.removeAttribute('src');original.removeAttribute('href');
   resetExpand();opener?.focus({preventScroll:true});
  },opts);
 }
}
if(!customElements.get('art-catalog'))customElements.define('art-catalog',ArtCatalog);