const doc=document.documentElement;
const memory=new Map<string,string>();
const media=matchMedia('(prefers-color-scheme: dark)');
type Theme='day'|'night'|'system'|'auto';
const data=(key:string)=>{try{return localStorage.getItem('ginka.editorial.'+key);}catch{return memory.get(key)??null;}};
function save(key:string,value:string){memory.set(key,value);try{localStorage.setItem('ginka.editorial.'+key,value);}catch{}}
function repaint(){
 const pref=data('theme')??'system',hour=new Date().getHours();
 doc.dataset.themePref=pref;
 const theme=(pref==='night'||pref==='system'&&media.matches||pref==='auto'&&(hour<6||hour>=19))?'night':'day';
 if(doc.dataset.theme!==theme)doc.dataset.theme=theme;
 const size=Number(data('font')??'17');
 if(size>=14&&size<=24)doc.style.setProperty('--read-size',size+'px');
 for(const key of ['wide','focus','reduceMotion','portraitHidden'] as const){
  const value=String(data(key)==='true');
  if(doc.dataset[key]!==value)doc.dataset[key]=value;
 }
 for(const el of document.querySelectorAll<HTMLInputElement>('input[data-choice]')){
  const key=el.dataset.choice||'';
  el.checked=el.type==='radio'?el.value===pref:data(key)==='true';
 }
 for(const el of document.querySelectorAll<HTMLButtonElement>('button[data-pref]'))el.setAttribute('aria-pressed',String(data(el.dataset.pref||'')==='true'));
 const switcher=document.querySelector<HTMLButtonElement>('[data-theme-cycle]');
 if(switcher){const target=doc.dataset.theme==='night'?'切换为日间':'切换为夜间';switcher.title=target;switcher.setAttribute('aria-label',target);}
 const level=document.querySelector<HTMLInputElement>('[data-voice-volume]');if(level){level.value=data('voiceVolume')??'80';const label=document.querySelector<HTMLOutputElement>('[data-voice-level]');if(label)label.value=level.value;}
 const font=document.querySelector<HTMLInputElement>('[data-font]');if(font)font.value=String(size);
 const output=document.querySelector<HTMLOutputElement>('[data-font-value]');if(output)output.value=String(size);
 font?.setAttribute('aria-valuetext',size+' 像素');
 level?.setAttribute('aria-valuetext',level.value+'%');
}
function controls(){
 document.querySelectorAll<HTMLButtonElement>('[data-theme-cycle],[data-pref],[data-music-open],[data-settings]').forEach(x=>x.hidden=false);
 repaint();
}
document.addEventListener('astro:before-swap',event=>{
 const next=(event as Event&{newDocument:Document}).newDocument.documentElement;
 for(const key of ['theme','themePref','wide','focus','reduceMotion','portraitHidden'])if(doc.dataset[key])next.dataset[key]=doc.dataset[key];
 const value=doc.style.getPropertyValue('--read-size');if(value)next.style.setProperty('--read-size',value);
});
document.addEventListener('astro:page-load',controls);
controls();
document.addEventListener('click',event=>{
 const b=(event.target as Element|null)?.closest<HTMLButtonElement>('button[data-pref],button[data-theme-cycle]');
 if(!b)return;
 if(b.hasAttribute('data-theme-cycle'))save('theme',doc.dataset.theme==='day'?'night':'day');
 else if(b.dataset.pref){const k=b.dataset.pref;save(k,String(data(k)!=='true'));}
 repaint();
});
document.addEventListener('input',event=>{
 const e=event.target;if(!(e instanceof HTMLInputElement))return;
 if(e.matches('[data-choice=theme]')&&e.checked)save('theme',e.value as Theme);
 else if(e.matches('[data-choice]')&&e.dataset.choice)save(e.dataset.choice,String(e.checked));
 else if(e.hasAttribute('data-font'))save('font',e.value);
 else if(e.hasAttribute('data-voice-volume'))save('voiceVolume',e.value);
 else return;
 repaint();
});
media.addEventListener('change',repaint);
window.setInterval(()=>{if(!document.hidden&&data('theme')==='auto')repaint();},60000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)repaint();});
repaint();
