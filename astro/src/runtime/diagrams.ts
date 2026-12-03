// Keep source visible until the local renderer has produced a usable image.
export function enhanceDiagrams(article:HTMLElement){
 const mounts:(()=>void)[]=[];
 const refreshers:(()=>void)[]=[];
 const diagramSources=new Set<HTMLPreElement>();
 for(const pre of article.querySelectorAll<HTMLPreElement>('pre[data-language="mermaid"]'))diagramSources.add(pre);
 for(const code of article.querySelectorAll('pre > code.language-mermaid')){
  const pre=code.closest('pre');if(pre)diagramSources.add(pre);
 }
 if(!diagramSources.size)return;
 let queue=Promise.resolve();
 const schedule=(render:()=>Promise<void>)=>{queue=queue.then(render,render);};
 for(const pre of diagramSources){
  const source=(pre.querySelector('code')?.textContent??pre.textContent??'').trim();
  if(!source)continue;
  const host=document.createElement('figure'), tools=document.createElement('figcaption');
  const toggle=document.createElement('button'), status=document.createElement('span');
  const image=document.createElement('img'), viewport=document.createElement('div');
  viewport.className='mermaid-viewport';viewport.hidden=true;viewport.tabIndex=0;
  viewport.setAttribute('role','region');viewport.setAttribute('aria-label','流程图，可横向滚动');
  host.className='mermaid-preview';tools.className='mermaid-tools';toggle.type='button';toggle.textContent='预览流程图';
  toggle.setAttribute('aria-pressed','false');status.setAttribute('role','status');
  image.alt='Mermaid 图表（完整源代码可以切换查看）';viewport.append(image);
  pre.before(host);tools.append(toggle,status);host.append(tools,pre,viewport);
  let shown=false, busy=false, disposed=false, activeUrl='', renderedTheme='';
  const show=(value:boolean)=>{
   shown=value;pre.hidden=value;viewport.hidden=!value;toggle.textContent=value?'显示源代码':'预览流程图';
   toggle.setAttribute('aria-pressed',String(value));
  };
  const render=(explicit:boolean)=>{
   if(busy||disposed)return;
   const theme=document.documentElement.dataset.theme==='night'?'dark':'neutral';
   if(activeUrl&&renderedTheme===theme){if(explicit)show(true);return;}
   busy=true;toggle.disabled=true;status.textContent='正在绘制…';
   schedule(async()=>{
    if(disposed)return;
    let fresh='';
    try{
     const {default:mermaid}=await import('mermaid');
     if(disposed)return;
     const night=theme==='dark';
     mermaid.initialize({startOnLoad:false,securityLevel:'strict',suppressErrorRendering:true,theme:'base',look:'classic',htmlLabels:false,maxTextSize:16000,maxEdges:400,themeVariables:{darkMode:night,background:night?'#172330':'#fffefa',primaryColor:night?'#243e50':'#e5eff1',primaryBorderColor:night?'#647c8f':'#7897a4',primaryTextColor:night?'#ecf1f1':'#17272e',lineColor:night?'#a9bbc6':'#526368'}});
     const result=await mermaid.render('editorial-diagram-'+crypto.randomUUID(),source);
     if(disposed)return;
     fresh=URL.createObjectURL(new Blob([result.svg],{type:'image/svg+xml'}));
     const next=new Image();next.src=fresh;await next.decode();
     if(disposed)return;
     image.width=next.naturalWidth;image.height=next.naturalHeight;image.src=fresh;
     const title=new DOMParser().parseFromString(result.svg,'image/svg+xml').querySelector('svg > title')?.textContent;
     if(title)image.alt=title+'（可切换查看源代码）';
     if(activeUrl)URL.revokeObjectURL(activeUrl);
     activeUrl=fresh;fresh='';renderedTheme=theme;
     if(explicit)show(true);
     status.textContent='';
    }catch{
     if(!disposed){show(false);status.textContent='图表无法绘制，仍可阅读源代码。';}
    }finally{
     if(fresh)URL.revokeObjectURL(fresh);
     busy=false;toggle.disabled=false;
     if(!disposed&&document.documentElement.dataset.theme!==(theme==='dark'?'night':'day')&&shown)render(false);
    }
   });
  };
  toggle.addEventListener('click',()=>shown?show(false):render(true));
  refreshers.push(()=>{if(shown)render(false);});
  mounts.push(()=>{disposed=true;if(activeUrl)URL.revokeObjectURL(activeUrl);});
 }
 const observer=new MutationObserver(()=>refreshers.forEach(refresh=>refresh()));
 observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
 return ()=>{observer.disconnect();mounts.forEach(unmount=>unmount());};
}