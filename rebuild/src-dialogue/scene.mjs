const assetPath='/ginka-pack/';
const lookup=(root,s)=>root.querySelector('#'+s);
export function renderer(canvas,layers,forms,{load}={}){
 const front=canvas.getContext('2d'),cache=new Map(), back=document.createElement('canvas');back.width=canvas.width;back.height=canvas.height;
 const scratch=back.getContext('2d'); if(!front||!scratch)throw Error('Canvas 2D unavailable');
 load??=(path=>{const i=new Image();i.src=path;return i.decode().then(()=>i)});
 let revision=0;
 function image(id){
  if(!layers[id])return Promise.reject(Error('missing layer '+id));
  if(!cache.has(id)){
   const p=load(assetPath+layers[id].url).catch(error=>{if(cache.get(id)===p)cache.delete(id);throw error});
   cache.set(id,p);
   if(cache.size>56)cache.delete(cache.keys().next().value);
  }
  return cache.get(id);
 }
 const prepare=state=>Promise.all(state.layers.map(image));
 return {
  preload(state){return state?prepare(state):Promise.resolve([])},
  cancel(){++revision},
  async show(state,commit){
   const token=++revision, images=await prepare(state);
   if(token!==revision)return false;
   scratch.clearRect(0,0,back.width,back.height);
   const dx=Math.floor((canvas.width-forms[state.form].canvas.width)/2);
   state.layers.forEach((id,i)=>{
    const [x,y,w,h]=layers[id].rect,bitmap=images[i];
    if(bitmap.naturalWidth!==w||bitmap.naturalHeight!==h)throw Error('invalid dimensions '+id);
    scratch.drawImage(bitmap,x+dx,y); // source coordinates and opacity, no resampling
   });
   // Copy the completed stage and update the text in the same JS task.
   front.globalCompositeOperation='copy';front.drawImage(back,0,0);front.globalCompositeOperation='source-over';
   canvas.dataset.state=state.id;commit?.();return true;
  },
 };
}
export async function mount(root){
 const $=s=>lookup(root,s), [f,d,m]=['form','dress','mode'].map($);
 const status=t=>$('status').textContent=t;
 let pack;
 try{
  const r=await fetch(assetPath+'manifest.json');if(!r.ok)throw Error('pack missing');pack=await r.json();if(pack.version!==1)throw Error('pack schema');
 }catch{ $('line').textContent='没有加载私有角色素材。阅读博客不受影响。';return; }
 const states=Object.values(pack.states),draw=renderer($('stand'),pack.layers,pack.forms),audio=new Audio();
 audio.preload='none';
 let track=[],clips=[],dressStates=[],poses=[],faces=[],cursor=0,asked=0,current=null,serial=0,clickAt=0,counts=0,idle=null,lastEvent=0;
 const opts=(select,rows,k,l)=>select.replaceChildren(...rows.map(item=>new Option(l(item),k(item))));
 const extras={source:'原作片段',snapshot:'原作场景记录',definition:'原作资源定义（未核实剧情）',paired:'原作同条对白配对'};
 const note=s=>[extras[s.source.kind],s.source.scene||'',s.source.record||''].filter(Boolean).join(' · ');
 function stop(){audio.pause();audio.removeAttribute('src');audio.load();$('silence').hidden=true;}
 const events=()=>{
  if(m.value!=='blog')return [];
  return pack.players[f.value+'-'+d.value]??[];
 };
 function display(){
  $('prev').disabled=asked<=0;$('next').disabled=asked>=track.length-1||m.value==='debug';
  $('advancePortrait').disabled=m.value==='debug'||track.length===0;
 }
 async function go(index){
  if(!track.length)return;
  if(index<0||index>=track.length)return;
  asked=index;display();
  const line=track[index],state=pack.states[line.state],call=++serial;
  if(!state){status('找不到立绘状态。');return;}
  if(current?.id!==line.id)stop();
  try{
   const done=await draw.show(state,()=>{
    cursor=index;current=line;$('speaker').textContent=line.speaker||'银花';
    $('line').textContent=line.text;$('source').textContent=line.from==='original'?'原作对白':line.from==='blog'?'博客原创 · 无原作配音':note(state);
    $('listen').hidden=!(line.from==='original'&&line.voice);$('details').textContent=[note(state),state.face,...state.layers.map(id=>id+'  ['+pack.layers[id].rect.join(', ')+']  '+pack.layers[id].blob)].join('\n');
    status(m.value==='debug'?'姿势 '+state.pose+' · '+(state.eye??'无眼部记录')+' / '+(state.mouth??'无嘴部记录'):(index+1)+' / '+track.length);
   });
   if(!done||call!==serial)return;
   for(const i of [index+1,index-1])if(track[i])draw.preload(pack.states[track[i].state]).catch(()=>{});
  }catch{
   if(call===serial){asked=cursor;display();status('当前素材未完整加载，保留上一帧，稍后可重试。');}
  }
 }
 function debugChoice(){
  draw.cancel();stop();const picked=faces[+$('face').value];
  if(!picked)return;
  track=[{id:picked.id,from:'debug',text:'原作立绘 · '+picked.face,state:picked.id}];go(0);
 }
 function debugPose(){
  faces=dressStates.filter(s=>s.pose===$('pose').value);
  opts($('face'),faces,x=>faces.indexOf(x),x=>x.face);debugChoice();
 }
 function clip(){
  const selected=clips[+$('clip').value];track=selected?.lines??[];go(0);
 }
 function sync(event='first'){
  draw.cancel();++serial;stop();asked=cursor=0;
  dressStates=states.filter(s=>s.form===f.value&&s.dress===d.value);
  $('debug').hidden=m.value!=='debug';$('evidence').hidden=m.value!=='debug';$('source-picker').hidden=m.value!=='original';
  if(m.value==='debug'){
   poses=[...new Set(dressStates.map(s=>s.pose))].sort();opts($('pose'),poses,x=>x,x=>'姿势 '+x.slice(1));debugPose();return;
  }
  if(m.value==='original'){
   const grouped=new Map();
   for(const l of pack.lines){
    const s=pack.states[l.state];if(s.form!==f.value||s.dress!==d.value)continue;
    if(!grouped.has(l.scene))grouped.set(l.scene,[]);grouped.get(l.scene).push(l);
   }
   clips=[...grouped].map(([scene,lines])=>({scene,lines}));
   opts($('clip'),clips,x=>clips.indexOf(x),x=>x.scene+' · '+x.lines.length+' 句');
   track=clips[0]?.lines??[];
  }else track=events();
  if(!track.length){
   const s=dressStates[0];if(!s)return;
   track=[{id:s.id,from:'debug',state:s.id,text:m.value==='original'?'这套造型没有已验证的原声对白。':'这套造型只有原作资源定义，未安排博客对白。'}];
  }
  const found=track.findIndex(l=>l.event===event);go(Math.max(0,found));display();
 }
 function setForm(event){
  opts(d,Object.entries(pack.forms[f.value].dresses),x=>x[0],x=>x[1].label+(x[1].hasScene?'':'（仅定义）'));sync(event);
 }
 f.onchange=()=>setForm('form');d.onchange=()=>sync('dress');m.onchange=()=>sync();$('clip').onchange=clip;$('pose').onchange=debugPose;$('face').onchange=debugChoice;
 $('next').onclick=()=>go(asked+1);$('prev').onclick=()=>go(asked-1);
 function maybe(event){
  if(m.value!=='blog')return;
  const i=track.findIndex(l=>l.event===event);
  if(i>=0&&i!==asked&&Date.now()-lastEvent>450){lastEvent=Date.now();go(i);}
 }
 $('advancePortrait').onclick=()=>{
  if(m.value==='blog'){
   const now=Date.now();counts=now-clickAt<900?counts+1:1;clickAt=now;maybe(counts>1?'repeat':'click');
  }else go(asked+1);
 };
 $('listen').onclick=async()=>{
  const line=current;if(line?.from!=='original'||!line.voice)return;
  if(audio.getAttribute('src')!==assetPath+line.voice)audio.src=assetPath+line.voice;
  audio.currentTime=0;
  try{await audio.play();if(current===line)$('silence').hidden=false;}catch{if(current===line)status('语音未能播放。');}
 };
 $('silence').onclick=stop;audio.onended=()=>$('silence').hidden=true;
 const reset=()=>{clearTimeout(idle);if(!document.hidden&&m.value==='blog')idle=setTimeout(()=>maybe('idle'),125000);};
 for(const type of ['pointerdown','keydown'])root.addEventListener(type,reset,{passive:true});
 function light(){return new Date().getHours()<6||new Date().getHours()>=18?'night':'day'}
 let phase=light();const tick=setInterval(()=>{if(document.hidden)return;const t=light();if(t!==phase){phase=t;maybe(t);}},60000);
 document.addEventListener('visibilitychange',reset);window.addEventListener('pagehide',e=>{stop();if(!e.persisted){clearInterval(tick);clearTimeout(idle);}});
 let event='first';
 try{if(localStorage.getItem('ginka-scenes-visited'))event='return';localStorage.setItem('ginka-scenes-visited','1');}catch{}
 const ref=new URLSearchParams(location.search).get('from');
 if(ref==='article'||ref==='navigate')event=ref;
 const now=new Date();if(event==='return'&&now.getMonth()===0&&now.getDate()===1)event='date';
 setForm(event);reset();
}
