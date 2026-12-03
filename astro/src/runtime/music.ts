type Online={enabled:boolean;api_base:string;platform:string;type:string;playlist_id:string;timeout_ms:number};
type Track={id:string;title:string;artist:string;src:string;cover?:string;lrc?:string};
type Mode='list'|'single'|'shuffle';
const node=document.querySelector<HTMLElement>('[data-music-panel]');
if(node){
 const root:HTMLElement=node;
 const audio=root.querySelector<HTMLAudioElement>('[data-music-audio]')!;
 const cfg=(JSON.parse(root.dataset.source||'{}') as {online:Online}).online;
 const storeKey='ginka.editorial.music', modes:Mode[]=['list','single','shuffle'];
 const labels:Record<Mode,string>={list:'顺序',single:'单曲循环',shuffle:'随机'};
 let state:{volume:number;mode:Mode;id?:string}={volume:65,mode:'list'};
 try{const v=JSON.parse(localStorage.getItem(storeKey)||'null');if(v){if(typeof v.volume==='number'&&v.volume>=0&&v.volume<=100)state.volume=v.volume;if(modes.includes(v.mode))state.mode=v.mode;if(typeof v.id==='string')state.id=v.id;}}catch{}
 let ducked=false;
 const mix=()=>{audio.volume=state.volume/100*(ducked ? 0.45 : 1);};
 document.addEventListener('editorial:voice',e=>{ducked=(e as CustomEvent<boolean>).detail===true;mix();});
 let playlist:Track[]=[], index=-1, pending:Promise<void>|null=null, lyrics:Array<{at:number;text:string}>=[], lyricAbort:AbortController|null=null;
 const q=<T extends HTMLElement=HTMLElement>(s:string)=>root.querySelector<T>(s);
 const status=(msg='')=>{const e=q('[data-music-status]');if(e){e.textContent=msg;e.hidden=!msg;}};
 function save(){try{localStorage.setItem(storeKey,JSON.stringify(state));}catch{}}
 function endpoint(type:string,id:string){const u=new URL(cfg.api_base);u.searchParams.set('server',cfg.platform);u.searchParams.set('type',type);u.searchParams.set('id',id);return u.href;}
 const authorized=(src:unknown,type:string,id:string)=>{
  try{const u=new URL(String(src)),base=new URL(cfg.api_base);return u.protocol==='https:'&&u.origin===base.origin&&u.pathname===base.pathname&&u.searchParams.get('type')===type?u.href:endpoint(type,id);}
  catch{return endpoint(type,id);}
 };
 const time=(s:number)=>{if(!Number.isFinite(s)||s<0)return '0:00';return Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');};
 function actions(){
  document.querySelectorAll('[data-music-open]').forEach(b=>b.setAttribute('aria-expanded',String(!root.hidden)));
  const play=q<HTMLButtonElement>('[data-music-action=toggle]');if(play){play.textContent=audio.paused?'播放':'暂停';play.setAttribute('aria-pressed',String(!audio.paused));}
  const mode=q('[data-music-action=mode]');if(mode)mode.textContent=labels[state.mode];
  const volume=q<HTMLInputElement>('[data-music-volume]');if(volume)volume.value=String(state.volume);
  const value=q<HTMLOutputElement>('[data-music-volume-value]');if(value)value.value=String(state.volume);
 }
 function timeline(){
  const seek=q<HTMLInputElement>('[data-music-seek]');if(!seek)return;
  const valid=Number.isFinite(audio.duration)&&audio.duration>0;seek.disabled=!valid;
  if(!seek.matches(':active'))seek.value=String(valid?Math.round(1000*audio.currentTime/audio.duration):0);
  const clock=q('[data-music-clock]'), set=q('[data-music-duration]');if(clock)clock.textContent=time(audio.currentTime);if(set)set.textContent=time(audio.duration);
  const line=q('[data-music-lyric]');if(line&&lyrics.length){
   const current=lyrics.findLast(l=>l.at<=audio.currentTime);const text=current?.text??'♪';
   if(line.textContent!==text)line.textContent=text;
  }
 }
 function list(){
  const items=q('[data-music-list]');if(!items)return;
  items.replaceChildren(...playlist.map((track,i)=>{const li=document.createElement('li'),b=document.createElement('button');b.type='button';b.dataset.musicTrack=String(i);b.textContent=track.title+' · '+track.artist;b.setAttribute('aria-current',i===index?'true':'false');li.append(b);return li;}));
 }
 function paintTrack(){
  const track=playlist[index];if(!track)return;
  const title=q('[data-music-title]'),artist=q('[data-music-artist]'),art=q<HTMLImageElement>('[data-music-art]');
  if(title)title.textContent=track.title;if(artist)artist.textContent=track.artist;
  if(art){art.hidden=true;if(track.cover&&art.src!==track.cover)art.src=track.cover;else if(art.complete&&art.naturalWidth)art.hidden=false;}
  q('[data-music-list]')?.querySelectorAll<HTMLElement>('[data-music-track]').forEach(b=>b.setAttribute('aria-current',String(Number(b.dataset.musicTrack)===index)));
 }
 const parse=(row:unknown):Track|undefined=>{
  if(!row||typeof row!=='object')return;
  const t=row as Record<string,unknown>,id=String(t.id||t.url_id||t.mid||t.title||t.name||'').slice(0,160);
  if(!id)return;
  return {id,title:String(t.title||t.name||'未知曲目').slice(0,160),artist:String(t.artist||t.author||'').slice(0,160),src:authorized(t.url,'url',id),cover:authorized(t.pic||t.cover,'pic',id),lrc:authorized(t.lrc,'lrc',id)};
 };
 function load(){
  if(playlist.length)return Promise.resolve();
  if(pending)return pending;
  if(!cfg?.enabled)return Promise.resolve();
  status('正在加载歌单…');
  pending=(async()=>{try{
   const response=await fetch(endpoint(cfg.type,cfg.playlist_id),{signal:AbortSignal.timeout(cfg.timeout_ms||8000),credentials:'omit'});
   if(!response.ok)throw Error('Playlist unavailable');
   const json=await response.json(), raw=Array.isArray(json)?json:json.data;
   if(!Array.isArray(raw))throw Error('Bad playlist');
   playlist=raw.slice(0,800).map(parse).filter((t):t is Track=>Boolean(t));
   if(!playlist.length)throw Error('Empty playlist');
   index=Math.max(0,playlist.findIndex(p=>p.id===state.id));list();paintTrack();status();
  }catch{status('暂时无法加载歌单。按「播放」重试，文章浏览不受影响。');}
  finally{pending=null;}})();
  return pending;
 }
 async function readLyrics(){
  const selected=playlist[index], line=q('[data-music-lyric]');
  lyricAbort?.abort();lyrics=[];if(!selected?.lrc||!line)return;
  line.textContent='正在读取歌词…';
  const ac=new AbortController();lyricAbort=ac;
  try{
   const response=await fetch(selected.lrc,{signal:AbortSignal.any([ac.signal,AbortSignal.timeout(6500)]),credentials:'omit'});
   if(!response.ok)throw Error('Lyrics unavailable');
   const raw=await response.text();if(ac.signal.aborted)return;
   for(const row of raw.split(/\r?\n/).slice(0,2000)){
    const times=[...row.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)], text=row.replace(/\[[^\]]+\]/g,'').trim();
    if(text)for(const [,m,s] of times)lyrics.push({at:Number(m)*60+Number(s),text});
   }
   lyrics.sort((a,b)=>a.at-b.at);line.textContent=lyrics.length?'♪':'此曲没有可用的同步歌词。';timeline();
  }catch{if(!ac.signal.aborted)line.textContent='暂时无法读取歌词。';}
 }
 async function select(i:number){
  const track=playlist[i];if(!track)return;
  index=i;state.id=track.id;save();
  if(audio.src!==track.src){audio.src=track.src;lyrics=[];lyricAbort?.abort();const detail=q<HTMLDetailsElement>('[data-music-lyrics]');if(detail?.open)void readLyrics();else{const line=q('[data-music-lyric]');if(line)line.textContent='展开后读取歌词。';}}
  paintTrack();status();
  try{await audio.play();}catch{status('此曲暂时无法播放，可重试或换一首。');}
 }
 function step(dir:number){if(playlist.length===0)return;const len=playlist.length;let next=(index+dir+len)%len;
  if(state.mode==='shuffle'&&len>1)next=(index+1+Math.floor(Math.random()*(len-1)))%len;
  void select(next);
 }
 function panel(open:boolean){root.hidden=!open;actions();if(open)void load();}
 document.addEventListener('click',event=>{
  const b=(event.target as Element|null)?.closest<HTMLElement>('[data-music-open],[data-music-close],[data-music-action],[data-music-track]');
  if(!b)return;
  if(b.hasAttribute('data-music-open')){panel(root.hidden);return;}
  if(b.hasAttribute('data-music-close')){panel(false);document.querySelector<HTMLElement>('[data-music-open]')?.focus();return;}
  if(b.dataset.musicTrack!==undefined){void select(Number(b.dataset.musicTrack));return;}
  if(b.dataset.musicAction==='mode'){state.mode=modes[(modes.indexOf(state.mode)+1)%modes.length];save();actions();return;}
  if(b.dataset.musicAction==='toggle'&&!audio.paused){audio.pause();return;}
  void (async()=>{if(!playlist.length)await load();if(b.dataset.musicAction==='toggle')await select(index);else step(b.dataset.musicAction==='previous'?-1:1);})();
 });
 q<HTMLInputElement>('[data-music-volume]')?.addEventListener('input',event=>{state.volume=Number((event.target as HTMLInputElement).value);mix();save();actions();});
 q<HTMLInputElement>('[data-music-seek]')?.addEventListener('change',event=>{if(Number.isFinite(audio.duration)&&audio.duration>0)audio.currentTime=Number((event.target as HTMLInputElement).value)/1000*audio.duration;});
 q<HTMLDetailsElement>('[data-music-lyrics]')?.addEventListener('toggle',event=>{if((event.target as HTMLDetailsElement).open)void readLyrics();});
 for(const name of ['play','pause','timeupdate','loadedmetadata','durationchange'])audio.addEventListener(name,()=>{actions();timeline();});
 audio.addEventListener('ended',()=>{if(state.mode==='single'){audio.currentTime=0;void audio.play().catch(()=>{});}else step(1);});
 audio.addEventListener('error',()=>{status('此曲暂时无法播放，可重试或换一首。');actions();});
 q<HTMLImageElement>('[data-music-art]')?.addEventListener('load',e=>{(e.target as HTMLImageElement).hidden=false;});
 q<HTMLImageElement>('[data-music-art]')?.addEventListener('error',e=>{(e.target as HTMLImageElement).hidden=true;});
 mix();
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!root.hidden)panel(false);});
 document.addEventListener('astro:page-load',actions);
 actions();
}
export {};
