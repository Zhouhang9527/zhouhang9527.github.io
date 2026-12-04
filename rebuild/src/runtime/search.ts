export {};

interface PagefindResultData {
 url:string;excerpt:string;meta:{title?:string;category?:string};
}
interface PagefindModule {
 search(query:string):Promise<{results:{data():Promise<PagefindResultData>}[]}>;
}
const form=document.querySelector<HTMLFormElement>('[data-search-form]');
const input=document.querySelector<HTMLInputElement>('#search-q');
const list=document.querySelector<HTMLOListElement>('[data-search-results]');
const status=document.querySelector<HTMLElement>('[data-search-status]');

function addExcerpt(parent:HTMLElement, html:string){
 // Read only text and mark elements. The template is inert; nothing from it is inserted as HTML.
 const safe=document.createElement('template');
 safe.innerHTML=html;
 function append(node:Node, into:HTMLElement){
  if(node.nodeType===Node.TEXT_NODE){into.append(node.textContent??'');return;}
  if(!(node instanceof HTMLElement))return;
  if(node.localName==='mark'){
   const target=document.createElement('mark');
   target.textContent=node.textContent??'';
   into.append(target);return;
  }
  if(node.localName==='script'||node.localName==='style')return;
  for(const child of node.childNodes)append(child,into);
 }
 for(const child of safe.content.childNodes)append(child,parent);
}
function renderHit(data:PagefindResultData){
 const url=new URL(data.url,location.origin);
 if(url.origin!==location.origin||!/^\/20\d\d\//.test(url.pathname))return null;
 const item=document.createElement('li');
 const heading=document.createElement('h2');
 const link=document.createElement('a');
 link.href=url.pathname+url.hash;
 link.textContent=data.meta.title||decodeURIComponent(url.pathname).split('/').filter(Boolean).at(-1)||'文章';
 heading.append(link); item.append(heading);
 if(data.meta.category){
  const category=document.createElement('small');category.textContent=data.meta.category;item.append(category);
 }
 if(data.excerpt){const excerpt=document.createElement('p');addExcerpt(excerpt,data.excerpt);item.append(excerpt);}
 return item;
}
if(form&&input&&list&&status){
 const path='/pagefind/pagefind.js';
 let module:Promise<PagefindModule>|undefined;
 let request=0;
 let inputTimer:ReturnType<typeof setTimeout>;
 let composing=false;
 form.hidden=false;
 function setQuery(query:string){
   const url=new URL(location.href);
   if(query)url.searchParams.set('q',query);else url.searchParams.delete('q');
   if(url.href!==location.href)history.replaceState(history.state,'',url);
 }
 async function search(){
   clearTimeout(inputTimer);
   if(composing)return;
   const query=input!.value.trim().slice(0,160);
   const id=++request;
   setQuery(query);
   list!.replaceChildren();
   if(!query){status!.textContent='';list!.removeAttribute('aria-busy');return;}
   status!.textContent='正在查找…';
   list!.setAttribute('aria-busy','true');
   try{
     module??=import(/* @vite-ignore */ path) as Promise<PagefindModule>;
     const {results}=await (await module).search(query);
     if(id!==request)return;
     const data=await Promise.all(results.slice(0,20).map(r=>r.data()));
     if(id!==request)return;
     const hits=data.map(renderHit).filter((hit):hit is HTMLLIElement=>hit!==null);
     list!.replaceChildren(...hits);
     status!.textContent=hits.length?(results.length>20?'显示前 20 条，共 '+results.length+' 条结果':'找到 '+hits.length+' 篇文章'):'没有找到匹配文章。可换个关键词或浏览归档。';
   }catch{
     if(id!==request)return;
     module=undefined;
     status!.textContent='暂时无法加载全文索引。可重试或浏览归档。';
   }finally{if(id===request)list!.removeAttribute('aria-busy');}
 }
 function schedule(){
  request++;
  clearTimeout(inputTimer);
  inputTimer=setTimeout(()=>void search(),160);
 }
 form.addEventListener('submit',e=>{e.preventDefault();void search()});
 input.addEventListener('compositionstart',()=>{composing=true;request++;clearTimeout(inputTimer)});
 input.addEventListener('compositionend',()=>{composing=false;schedule()});
 input.addEventListener('input',()=>{if(!composing)schedule()});
 input.addEventListener('keydown',e=>{
   const first=list.querySelector('a');
   if(e.key==='ArrowDown'&&first&&!e.isComposing){e.preventDefault();first.focus()}
 });
 list.addEventListener('keydown',e=>{
   if(e.key!=='ArrowUp'&&e.key!=='ArrowDown')return;
   const entries=[...list.querySelectorAll('a')];
   const i=entries.indexOf(e.target as HTMLAnchorElement),next=i+(e.key==='ArrowDown'?1:-1);
   if(i<0)return;
   if(next===-1){e.preventDefault();input.focus()}else if(entries[next]){e.preventDefault();entries[next].focus()}
 });
 input.value=new URL(location.href).searchParams.get('q')?.slice(0,160)??'';
 if(input.value.trim())void search();
}
