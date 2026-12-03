type Cue={at:number;text:string};
const maxBytes=256*1024;

export function parseLrc(raw:string):Cue[]{
 const offsetTag=raw.match(/^\s*\[offset:\s*([+-]?\d{1,7})\s*\]/im);
 const offset=offsetTag?Number(offsetTag[1])/1000:0;
 const grouped=new Map<number,Set<string>>();
 for(const line of raw.replace(/^\uFEFF/,'').split(/\r?\n/,2000)){
  const times=/^(?:\s*\[\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?\])+/;
  const prefix=line.match(times)?.[0];if(!prefix)continue;
  const text=line.slice(prefix.length).trim().slice(0,500);if(!text)continue;
  for(const [,min,sec,frac] of prefix.matchAll(/\[(\d+):(\d+)(?:[.:](\d+))?\]/g)){
   if(Number(sec)>=60)continue;
   const at=Math.max(0,Math.round((Number(min)*60+Number(sec)+(frac?Number('0.'+frac):0)+offset)*1000)/1000);
   if(!grouped.has(at)&&grouped.size>=1200)break;
   const lines=grouped.get(at)??new Set<string>();
   if(lines.size<4)lines.add(text);grouped.set(at,lines);
  }
 }
 return [...grouped].sort(([a],[b])=>a-b).map(([at,lines])=>({at,text:[...lines].join('\n')}));
}

async function boundedText(response:Response){
 if(Number(response.headers.get('content-length'))>maxBytes)throw Error('Lyrics too large');
 if(!response.body)return '';
 const reader=response.body.getReader(),decoder=new TextDecoder();
 let count=0,raw='';
 try{
  for(;;){
   const {done,value}=await reader.read();if(done)return raw+decoder.decode();
   count+=value.byteLength;
   if(count>maxBytes){void reader.cancel().catch(()=>{});throw Error('Lyrics too large');}
   raw+=decoder.decode(value,{stream:true});
  }
 }finally{reader.releaseLock();}
}

export function mountLyrics(root:HTMLElement,audio:HTMLAudioElement,formatTime:(s:number)=>string){
 const details=root.querySelector<HTMLDetailsElement>('[data-music-lyrics]')!;
 const status=root.querySelector<HTMLElement>('[data-music-lyric]')!;
 const list=root.querySelector<HTMLOListElement>('[data-lyric-lines]')!;
 const tools=root.querySelector<HTMLElement>('[data-lyric-tools]')!;
 const follow=root.querySelector<HTMLInputElement>('[data-lyric-follow]')!;
 const retry=root.querySelector<HTMLButtonElement>('[data-lyric-retry]')!;
 const cache=new Map<string,Cue[]>();
 let url:string|undefined,ready=false,cues:Cue[]=[],rows:HTMLButtonElement[]=[],current=-1;
 let pending:AbortController|undefined, shown=false;
 const announce=(message:string,canRetry=false)=>{status.textContent=message;status.hidden=!message;retry.hidden=!canRetry;};
 const abort=()=>{pending?.abort();pending=undefined;};
 const clear=()=>{rows=[];cues=[];current=-1;list.replaceChildren();list.hidden=true;tools.hidden=true;};
 const canSeek=()=>Boolean(audio.currentSrc)&&Number.isFinite(audio.duration)&&audio.duration>0;
 const center=()=>{
  const row=rows[current];if(!row||list.hidden)return;
  const viewport=list.getBoundingClientRect(),line=row.getBoundingClientRect();
  if(viewport.height>0)list.scrollTop+=line.top-viewport.top+(line.height-viewport.height)/2;
 };
 function update(){
  const enabled=canSeek();
  if(list.dataset.seekable!==String(enabled)){
   list.dataset.seekable=String(enabled);for(const row of rows)row.disabled=!enabled;
  }
  if(!cues.length)return;
  let lo=0,hi=cues.length;
  while(lo<hi){const i=(lo+hi)>>1;if(cues[i].at<=audio.currentTime+.008)lo=i+1;else hi=i;}
  const next=lo-1;if(next===current)return;
  rows[current]?.removeAttribute('aria-current');current=next;rows[current]?.setAttribute('aria-current','true');
  if(follow.checked&&shown&&details.open)center();
 }
 function draw(data:Cue[]){
  clear();
  if(!data.length){announce('这首歌暂时没有同步歌词。');return;}
  cues=data;
  const fragment=document.createDocumentFragment();
  rows=data.map(({at,text},i)=>{
   const li=document.createElement('li'), button=document.createElement('button');
   const time=document.createElement('span'), words=document.createElement('span');
   button.type='button';button.dataset.lyricIndex=String(i);button.disabled=!canSeek();
   time.className='lyric-time';words.className='lyric-text';time.textContent=formatTime(at);words.textContent=text;
   button.append(time,words);li.append(button);fragment.append(li);return button;
  });
  list.append(fragment);list.hidden=false;tools.hidden=false;announce('');update();
 }
 async function refresh(){
  if(!shown||!details.open||pending)return;
  if(!ready){announce('歌单载入后可查看歌词。');return;}
  if(!url){announce('这首歌没有提供歌词。');return;}
  const key=url;const stored=cache.get(key);if(stored){if(!rows.length)draw(stored);else if(follow.checked)center();return;}
  announce('正在读取歌词…');
  const ac=new AbortController();pending=ac;
  try{
   const response=await fetch(key,{credentials:'omit',signal:AbortSignal.any([ac.signal,AbortSignal.timeout(6500)])});
   if(!response.ok)throw Error('Lyrics unavailable');
   const data=parseLrc(await boundedText(response));
   if(ac.signal.aborted||url!==key||pending!==ac)return;
   if(cache.size>=16){const oldest=cache.keys().next().value;if(oldest)cache.delete(oldest);}
   cache.set(key,data);draw(data);
  }catch{if(!ac.signal.aborted&&pending===ac)announce('歌词暂时无法读取。',true);}
  finally{if(pending===ac)pending=undefined;}
 }
 details.addEventListener('toggle',()=>{if(details.open)void refresh();else abort();});
 list.addEventListener('click',event=>{
  const button=(event.target as Element|null)?.closest<HTMLButtonElement>('[data-lyric-index]');
  const cue=button?cues[Number(button.dataset.lyricIndex)]:undefined;
  if(cue&&canSeek()){audio.currentTime=Math.min(cue.at,audio.duration);update();}
 });
 follow.addEventListener('change',()=>{if(follow.checked)center();});
 retry.addEventListener('click',()=>void refresh());
 return {
  update,
  select(next?:string){if(ready&&url===next)return;ready=true;url=next;abort();clear();announce('展开后可查看歌词。');void refresh();},
  visible(open:boolean){shown=open;if(open)void refresh();else abort();}
 };
}