let cleanup:(()=>void)|undefined;
function mountReader(){
 cleanup?.();cleanup=undefined;
const article=document.querySelector<HTMLElement>('[data-reader-body]');
if(article){
 const outlines=[...document.querySelectorAll<HTMLAnchorElement>('.toc a[href^="#"]')];
 const headings=outlines.map(link=>document.getElementById(decodeURIComponent(link.hash.slice(1))));
 if(article.dataset.readerMounted)return;
 article.dataset.readerMounted='true';
 let queued=false,frame=0;
 const listeners=new AbortController();
 const update=()=>{
  queued=false;
  const r=article.getBoundingClientRect(), end=Math.max(1,r.height-innerHeight*.5);
  document.querySelector<HTMLElement>('.reading-meter i')?.style.setProperty('--progress',String(Math.max(0,Math.min(1,(72-r.top)/end))));
  let active=0; headings.forEach((h,i)=>{if(h&&h.getBoundingClientRect().top<126)active=i;});
  outlines.forEach((a,i)=>i===active?a.setAttribute('aria-current','location'):a.removeAttribute('aria-current'));
 };
 const request=()=>{if(!queued){queued=true;frame=requestAnimationFrame(update);}};
 addEventListener('scroll',request,{passive:true,signal:listeners.signal});addEventListener('resize',request,{passive:true,signal:listeners.signal});
 const observer=new ResizeObserver(request);observer.observe(article);
 cleanup=()=>{listeners.abort();observer.disconnect();cancelAnimationFrame(frame);};
 request();
 if(innerWidth<800)document.querySelector('.toc details')?.removeAttribute('open');
 for(const pre of article.querySelectorAll<HTMLPreElement>('pre.astro-code')){
  const original=pre.textContent??'', shell=document.createElement('details'),summary=document.createElement('summary');
  const cmd=document.createElement('button');
  shell.open=true;shell.className='code-block';summary.textContent=pre.dataset.language||'代码';
  cmd.type='button';cmd.textContent='复制';cmd.addEventListener('click',async(event)=>{event.preventDefault();event.stopPropagation();try{await navigator.clipboard.writeText(original);cmd.textContent='已复制';window.setTimeout(()=>cmd.textContent='复制',1400);}catch{cmd.textContent='无法复制';}});
  summary.append(cmd);pre.before(shell);shell.append(summary,pre);pre.tabIndex=0;
 }
 for(const img of article.querySelectorAll('img'))if(!img.closest('a')){
  const link=document.createElement('a');link.href=img.currentSrc||img.src;link.className='article-image';link.target='_blank';link.rel='noopener';link.title='打开原图';img.before(link);link.append(img);img.loading='lazy';
 }
 if(article.querySelector('code.language-mermaid')){
  const url='https://cdn.jsdelivr.net/npm/mermaid@11.12.2/dist/mermaid.esm.min.mjs';
  for(const block of article.querySelectorAll<HTMLElement>('code.language-mermaid')){
   const button=document.createElement('button');button.type='button';button.textContent='预览流程图';
   const host=block.closest('pre')!;host.before(button);
   button.addEventListener('click',async()=>{button.disabled=true;try{const {default:mermaid}=await import(/* @vite-ignore */ url);
    mermaid.initialize({startOnLoad:false,securityLevel:'strict',theme:document.documentElement.dataset.theme==='night'?'dark':'neutral'});
    const result=await mermaid.render('mermaid-'+crypto.randomUUID(),block.textContent??'');
    const diagram=document.createElement('figure');diagram.innerHTML=result.svg;host.before(diagram);button.remove();
   }catch{button.disabled=false;button.textContent='无法载入，重试';}});
  }
 }
}

}
document.addEventListener('astro:before-preparation',()=>{cleanup?.();cleanup=undefined;});
document.addEventListener('astro:page-load',mountReader);
export {};
