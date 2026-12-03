import {enhanceDiagrams} from './diagrams';
import {enhanceCode,enhanceImages} from './reader-tools';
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
 cleanup=()=>{listeners.abort();observer.disconnect();cancelAnimationFrame(frame);closeImages?.();closeDiagrams?.();};
 request();
 if(innerWidth<800)document.querySelector('.toc details')?.removeAttribute('open');
 enhanceCode(article);
 const closeImages=enhanceImages(article);
 const closeDiagrams=enhanceDiagrams(article);
}
}
document.addEventListener('astro:before-preparation',()=>{cleanup?.();cleanup=undefined;});
document.addEventListener('astro:page-load',mountReader);
export {};
