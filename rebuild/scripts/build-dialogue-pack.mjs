import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const [source,dest]=process.argv.slice(2);
if(!source||!dest)throw Error('Usage: node scripts/build-dialogue-pack.mjs <private-assets-checkout> <new-private-pack-folder>');
const root=fs.realpathSync(source), output=path.resolve(dest), repo=path.resolve('..');
const within=(parent,child)=>{const r=path.relative(parent,child);return r===''||(!r.startsWith('..'+path.sep)&&r!=='..'&&!path.isAbsolute(r))};
const parent=fs.realpathSync(path.dirname(output));
if(within(repo,path.join(parent,path.basename(output)))||within(root,path.join(parent,path.basename(output))))throw Error('Pack must be outside both repositories.');
if(fs.existsSync(output))throw Error('Pack target exists; choose a new folder.');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,'reference/mascot',p),'utf8'));
const {characters}=read('catalog/stand-catalog.json'), observed=read('catalog/stand-observed.json').characters, original=read('manifest.json');
const names={child:['便服','室内服','泳装','巫女服'],adult:['常服','装备','持械','室内服','室内服·持械','诅咒·常服','诅咒·装备','诅咒·持械']};
const forms={},players={},states={},layers={},lines=[],files=new Map(), gaps=[];
const blob=buf=>createHash('sha1').update('blob '+buf.length+'\0').update(buf).digest('hex');
function safe(root0,rel){const file=fs.realpathSync(path.join(root0,rel));assert.ok(within(root,file));return file}
function install(ch,row){
 const id=ch+'-'+row.id,url='art/'+id+'.png';
 if(!layers[id]){
  const b=fs.readFileSync(safe(root,row.path));
  assert.equal(blob(b),row.blob); assert.equal(b.subarray(1,4).toString(),'PNG');
  assert.deepEqual([b.readUInt32BE(16),b.readUInt32BE(20)],row.rect.slice(2));
  layers[id]={url,rect:row.rect,order:row.order,blob:row.blob}; files.set(url,b);
 }return id;
}
function put(ch,dress,pose,face,candidates,source){
 const ids=candidates.sort((a,b)=>b.order-a.order).map(r=>install(ch,r));
 const key=[ch,dress,pose,...ids].join('_');
 if(!states[key])states[key]={id:key,form:ch,dress,pose,face,eye:face.split(':').find(x=>x.startsWith('目'))??null,mouth:face.split(':').find(x=>x.startsWith('口'))??null,layers:ids,source};
 return key;
}
for(const [ch,c] of Object.entries(characters)){
 forms[ch]={label:ch==='child'?'小银花':'大银花',canvas:c.scales.m.canvas,dresses:{}};
 for(const [d,outfit] of Object.entries(c.dresses)){
  const stored=Object.entries(outfit.poses).map(([tag,p])=>[tag,c.scales.m.layers[p.storage]?.id]);
  forms[ch].dresses[d]={label:names[ch][+d.slice(1)-1],definedPoses:stored.map(([p])=>p),hasScene:false};
 }
 for(const s of observed[ch]){
  const d=c.dresses[s.dress], p=d.poses[s.pose];
  const rowKeys=[d.base?.storage,p.storage,...s.face.split(':').map(k=>c.parts[k].storage)].filter(k=>k&&k!=='dummy');
  const rows=rowKeys.map(k=>c.scales.m.layers[k]);assert.ok(rows.every(Boolean));
  const a=s.sources.find(x=>x.scenario)??s.sources[0];
  put(ch,s.dress,s.pose,s.face,rows,{kind:'snapshot',scene:a.scenario??null,record:a.record,count:s.count});
  forms[ch].dresses[s.dress].hasScene=true;
 }
 for(const [dress,meta] of Object.entries(forms[ch].dresses)){
  const known=new Set(Object.values(states).filter(s=>s.form===ch&&s.dress===dress).map(s=>s.pose));
  if(!meta.hasScene)gaps.push(ch+' '+dress+': no scene snapshot');
  const d=c.dresses[dress];
  // Engine-defined dress/pose plus named neutral alias, never used in dialogue.
  for(const [pose,p] of Object.entries(d.poses)){
   if(known.has(pose))continue;
   const face=c.aliases.f1.parts;
   const rows=[d.base?.storage,p.storage,...face.map(k=>c.parts[k].storage)].filter(k=>k&&k!=='dummy').map(k=>c.scales.m.layers[k]);
   assert.ok(rows.every(Boolean));put(ch,dress,pose,face.join(':'),rows,{kind:'definition'});
  }
 }
}
let exactVoice=0;
for(const line of original.lines){
 const p=original.poses[line.pose]; if(!p?.verified||!line.verified)continue;
 const ch=p.character,c=characters[ch],dress=p.outfit.split('_').at(-1);
 const id=s=>+path.basename(s,'.png'),ids=[id(p.base),...p.layers.map(l=>id(l.image))];
 const rows=Object.values(c.scales.m.layers).filter(r=>ids.includes(r.id));assert.equal(rows.length,ids.length);
 const state=put(ch,dress,p.gesture,p.expression,rows,{kind:'paired',record:line.id});
 let voice=null;
 if(line.voice&&/^(?:resolved\/voice\/)[A-Za-z0-9_]+\.ogg$/.test(line.voice)){
  const buf=fs.readFileSync(safe(path.join(root,'reference/mascot'),line.voice));
  assert.equal(buf.subarray(0,4).toString(),'OggS');
  const match=/ -> ([^;]+\.ogg); HXV4 ([a-f0-9]{64})$/i.exec(line.voiceSource);
  if(!match||!path.basename(match[1]).toLowerCase().endsWith(match[2].toLowerCase()+'.ogg'))throw Error('Unverified voice: '+line.id);
  assert.deepEqual(buf,fs.readFileSync(safe(root,match[1])),line.id+' original OGG mismatch');
  voice='voice/'+line.id+'.ogg';files.set(voice,buf);exactVoice++;
 }
 const scene=/scn\d{3}/.exec(line.id)?.[0]??null;
 lines.push({id:line.id,from:'original',speaker:line.speaker,text:line.text,state,scene,voice});
}
lines.sort((a,b)=>a.id.localeCompare(b.id,'en'));
const sceneStates=Object.values(states).filter(s=>s.source.kind==='snapshot');
assert.ok(sceneStates.length>600);assert.equal(exactVoice,20);
const events=[
 ['first','第一次来吗？先随便看看吧。'],['return','你回来啦。上次看到哪儿了？'],
 ['click','嗯？找我有什么事？'],['repeat','连续叫我，我也只回答一次呀。'],
 ['article','这篇可以慢慢读，不用急。'],['navigate','换一页看看吧。'],
 ['idle','歇一歇也可以。'],['day','天亮了，今天想看哪一篇？'],
 ['night','天黑了，屏幕别开得太亮。'],['date','新的一年，想从哪一篇开始？'],
 ['dress','这一套怎么样？'],['form','那就这样打个招呼吧。'],
];
for(const ch of Object.keys(forms))for(const dress of Object.keys(forms[ch].dresses)){
 const pool=sceneStates.filter(s=>s.form===ch&&s.dress===dress).sort((a,b)=>b.source.count-a.source.count||a.id.localeCompare(b.id));
 if(!pool.length)continue;
 let last; players[ch+'-'+dress]=events.map(([event,text],i)=>{
  const choices=pool.filter(s=>s.pose!==last?.pose);
  const s=(choices.length?choices:pool)[i%(choices.length||pool.length)];last=s;
  return {id:ch+'-'+dress+'-'+event,from:'blog',event,speaker:'银花',text,state:s.id,voice:null};
 });
}
fs.mkdirSync(output);for(const [name,b] of files){const f=path.join(output,name);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,b);}
fs.writeFileSync(path.join(output,'manifest.json'),JSON.stringify({version:1,forms,players,states,layers,lines,gaps,coverage:{observed:Object.values(observed).reduce((n,x)=>n+x.length,0),states:Object.keys(states).length,voice:exactVoice}}));
console.log(JSON.stringify({files:files.size,definedOutfits:Object.values(forms).reduce((n,x)=>n+Object.keys(x.dresses).length,0),states:Object.keys(states).length,voice:exactVoice,blogTracks:Object.keys(players).length}));
