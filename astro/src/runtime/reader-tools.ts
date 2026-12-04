function button(label:string){
 const node=document.createElement('button');node.type='button';node.textContent=label;return node;
}

export function enhanceCode(article:HTMLElement){
 for(const pre of article.querySelectorAll<HTMLPreElement>('pre.astro-code:not([data-language="mermaid"])')){
  const original=pre.querySelector('code')?.textContent??pre.textContent??'';
  const shell=document.createElement('div'), details=document.createElement('details'), summary=document.createElement('summary');
  const actions=document.createElement('div'), status=document.createElement('span');
  shell.className='code-block';actions.className='code-actions';details.open=true;summary.textContent=pre.dataset.language||'代码';
  const copy=button('复制'), wrap=button('换行');
  status.setAttribute('role','status');status.className='code-status';wrap.setAttribute('aria-pressed','false');
  wrap.addEventListener('click',()=>{
   const next=wrap.getAttribute('aria-pressed')!=='true';
   wrap.setAttribute('aria-pressed',String(next));pre.classList.toggle('code-wrap',next);
   if(next)pre.scrollLeft=0;
  });
  let reset=0;
  copy.addEventListener('click',async()=>{
   try{await navigator.clipboard.writeText(original);status.textContent='代码已复制';copy.textContent='已复制';}
   catch{status.textContent='无法访问剪贴板，请手动选中代码。';copy.textContent='无法复制';}
   window.clearTimeout(reset);reset=window.setTimeout(()=>{status.textContent='';copy.textContent='复制';},2400);
  });
  pre.tabIndex=0;pre.setAttribute('role','region');pre.setAttribute('aria-label',summary.textContent+' 代码块');
  details.addEventListener('toggle',()=>{actions.hidden=!details.open;});
  pre.before(shell);actions.append(wrap,copy,status);details.append(summary,pre);shell.append(details,actions);
 }
}

export function enhanceImages(article:HTMLElement){
 const images=[...article.querySelectorAll<HTMLImageElement>('img')].filter(img=>!img.closest('a')&&img.hasAttribute('src'));
 if(!images.length)return;
 const dialog=document.createElement('dialog'), figure=document.createElement('figure'), view=document.createElement('img');
 const caption=document.createElement('figcaption'), toolbar=document.createElement('div'), close=button('关闭');
 const prev=button('上一张'), next=button('下一张'), full=document.createElement('a'), position=document.createElement('span');
 dialog.className='reader-image-viewer';dialog.setAttribute('aria-label','图片预览');
 toolbar.className='reader-image-tools';full.textContent='打开原图 ↗';full.target='_blank';full.rel='noopener';
 position.setAttribute('aria-live','polite');close.autofocus=true; view.addEventListener('load',()=>{view.style.width=Math.max(view.naturalWidth,Math.min(view.naturalWidth*2,540))+'px';});
 figure.append(view,caption);toolbar.append(prev,position,next,full,close);dialog.append(toolbar,figure);article.append(dialog);
 let index=0, opener:HTMLAnchorElement|undefined;
 const show=(i:number)=>{
  index=Math.max(0,Math.min(i,images.length-1));
  const source=images[index];view.src=source.currentSrc||source.src;view.alt=source.alt;
  caption.textContent=source.alt;caption.hidden=!source.alt;
  full.href=view.src;position.textContent=(index+1)+' / '+images.length;prev.disabled=index===0;next.disabled=index===images.length-1;
 };
 for(const [i,img] of images.entries()){
  const link=document.createElement('a');link.href=img.currentSrc||img.src;link.className='article-image';link.target='_blank';link.rel='noopener';
  link.setAttribute('aria-label',img.alt?'放大：'+img.alt:'放大图片 '+(i+1));img.before(link);link.append(img);if(!img.hasAttribute('loading')&&!img.hasAttribute('width'))img.loading='lazy';img.decoding||='async';
  link.addEventListener('click',event=>{
   if(event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||!img.naturalWidth||typeof dialog.showModal!=='function')return;
   event.preventDefault();opener=link;show(i);dialog.showModal();
  });
 }
 const turn=(delta:number,control:HTMLButtonElement)=>{show(index+delta);if(control.disabled)close.focus();};
 prev.addEventListener('click',()=>turn(-1,prev));next.addEventListener('click',()=>turn(1,next));close.addEventListener('click',()=>dialog.close());
 dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close();});
 dialog.addEventListener('keydown',event=>{
  if(event.key==='ArrowLeft'){event.preventDefault();turn(-1,prev);}
  if(event.key==='ArrowRight'){event.preventDefault();turn(1,next);}
 });
 dialog.addEventListener('close',()=>{view.removeAttribute('src');opener?.focus({preventScroll:true});});
 return ()=>{if(dialog.open)dialog.close();};
}