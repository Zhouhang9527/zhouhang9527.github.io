import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {scenePeriod} from '../src-dialogue/period.mjs';
const [source,dest,evidence]=process.argv.slice(2);
if(!source||!dest||!evidence)throw Error('Usage: node scripts/build-dialogue-pack.mjs <private-assets-checkout> <new-private-pack-folder> <same-record-evidence.json>');
const root=fs.realpathSync(source), output=path.resolve(dest), repo=path.resolve('..');
const within=(parent,child)=>{const r=path.relative(parent,child);return r===''||(!r.startsWith('..'+path.sep)&&r!=='..'&&!path.isAbsolute(r))};
const parent=fs.realpathSync(path.dirname(output));
if(within(repo,path.join(parent,path.basename(output)))||within(root,path.join(parent,path.basename(output))))throw Error('Pack must be outside both repositories.');
if(fs.existsSync(output))throw Error('Pack target exists; choose a new folder.');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,'reference/mascot',p),'utf8'));
const {characters}=read('catalog/stand-catalog.json'), observed=read('catalog/stand-observed.json').characters;
// Manually curated context-light original clips. No subtitle or audio is written here.
const selection=new Set([
  "GINC_scn002_009",
  "GINC_scn002_011",
  "GINC_scn002_012",
  "GINC_scn002_013",
  "GINC_scn002_015",
  "GINC_scn002_016",
  "GINC_scn002_031",
  "GINC_scn004_019",
  "GINC_scn005_007",
  "GINC_scn005_019",
  "GINC_scn005_043",
  "GINC_scn005_058",
  "GINC_scn006_016",
  "GINC_scn010_008",
  "GINC_scn011_006",
  "GINC_scn105_074",
  "GINC_scn106_035",
  "GINC_scn005_014",
  "GINC_scn006_007",
  "GINC_scn008_021",
  "GINC_scn008_028",
  "GINC_scn008_031",
  "GINC_scn011_036",
  "GINC_scn011_060",
  "GINC_scn006_024",
  "GINC_scn006_025",
  "GINC_scn006_038",
  "GINC_scn006_050",
  "GINC_scn008_001",
  "GINC_scn008_002",
  "GINC_04５日前_008",
  "GINC_09_発売日_001",
  "GINC_09_発売日_002",
  "GINC_09_発売日_003",
  "GINC_09_発売日_004",
  "GINC_09_発売日_007",
  "GINA_scn102_037",
  "GINA_scn103_037",
  "GINA_scn103_065",
  "GINA_scn105_038",
  "GINA_scn106_016",
  "GINA_scn110_039",
  "GINA_scn111_003",
  "GINA_scn111_018",
  "GINA_scn005_060",
  "GINA_scn008_009",
  "GINA_scn008_022",
  "GINA_scn101_022",
  "GINA_scn102_002",
  "GINA_scn103_048",
  "GINA_scn106_033",
  "GINA_scn903_001",
  "GINA_scn903_014",
  "GINA_scn903_024",
  "GINA_scn007_040",
  "GINA_scn007_058",
  "GINA_scn011_077",
  "GINA_scn103_054",
  "GINA_scn103_060",
  "GINA_scn102_095",
  "GINA_scn102_098",
  "GINA_scn102_110",
  "GINA_scn102_118",
  "GINA_scn102_121",
  "GINA_scn102_145",
  "GINA_scn103_002",
  "GINA_scn102_122",
  "GINA_scn102_131",
  "GINA_scn005_002",
  "GINA_scn005_005",
  "GINA_scn005_015",
  "GINA_scn005_018",
  "GINA_scn005_020",
  "GINA_scn005_026",
  "GINA_scn005_046",
  "GINA_scn005_050",
  "GINA_scn007_016",
  "GINA_scn007_025",
  "GINA_scn007_048",
  "GINA_scn007_055",
  "GINA_scn008_010",
  "GINA_scn009_046",
  "GINA_scn009_048",
  "GINA_scn009_054",
  "GINA_scn009_056",
  "GINA_scn009_060",
  "GINA_scn009_066",
  "GINA_scn009_081",
  "GINA_scn010_026",
  "GINA_scn011_002",
  "GINA_scn011_011",
  "GINA_scn011_028",
  "GINA_scn011_032",
  "GINA_scn011_037",
  "GINA_scn011_044",
  "GINA_scn011_067",
  "GINA_scn011_072",
  "GINC_scn001_003",
  "GINC_scn002_032",
  "GINC_scn002_040",
  "GINC_scn002_067",
  "GINC_scn002_075",
  "GINC_scn004_032",
  "GINC_scn004_045",
  "GINC_scn004_056",
  "GINC_scn004_086",
  "GINC_scn005_002",
  "GINC_scn005_015",
  "GINC_scn005_024",
  "GINC_scn005_056",
  "GINC_scn006_011",
  "GINC_scn007_031",
  "GINC_scn008_020",
  "GINC_scn009_013",
  "GINC_scn011_033",
  "GINC_scn011_043",
  "GINC_scn011_066",
  "GINC_scn011_075",
  "GINC_scn012_041",
  "GINC_scn012_062",
  "GINC_scn014_011",
  "GINC_scn014_024",
  "GINC_scn015_008"
]);
const names={child:['便服','室内服','泳装','巫女服'],adult:['常服','装备','持械','室内服','室内服·持械','诅咒·常服','诅咒·装备','诅咒·持械']};
const forms={},states={},looks={},layers={},lines=[],files=new Map(), gaps=[];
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
  const stateId=put(ch,s.dress,s.pose,s.face,rows,{kind:'snapshot',scene:a.scenario??null,record:a.record,count:s.count});
  for(const source of s.sources){
   const period=scenePeriod(source.scenario);
   if(!period)continue;
   const byDress=((looks[ch]??={})[period]??={});
   (byDress[s.dress]??=new Set()).add(stateId);
  }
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
// The inputs are an offline same-record extraction and the original private audio pool.
const extracted=JSON.parse(fs.readFileSync(evidence,'utf8'));
assert.ok(Array.isArray(extracted.rows)&&extracted.errors.length===0);
const matched=new Map(), audioByHash=new Map(), checked=new Map();
for(const name of fs.readdirSync(path.join(root,'assets'),{recursive:true})){
 const hit=/(?:^|[\\/])[0-9a-f]{8}_([0-9a-f]{64})\.ogg$/i.exec(name);
 if(!hit)continue;
 const key=hit[1].toLowerCase(),paths=audioByHash.get(key)??[];
 paths.push(path.join('assets',name));audioByHash.set(key,paths);
}
const hash=name=>createHash('blake2s256').update(Buffer.from(name.toLowerCase()+'xp3hnp','utf16le')).digest('hex');
for(const r of extracted.rows){
 const id=r.voice?.voice;
 if(!selection.has(id)||!r.standBindingVerified||r.candidateCount!==1||r.stand?.displayCode!==2||r.voice?.name!==r.speaker)continue;
 const rows=matched.get(id)??[];rows.push(r);matched.set(id,rows);
}
assert.equal(matched.size,selection.size,'Some selected IDs lack a verified same-record pairing.');
for(const id of selection){
 const [r,...duplicates]=matched.get(id), {dress,pose,face}=r.stand;
 const jp=r.textVariants?.[0]?.[1], zh=r.textVariants?.[2]?.[1];
 assert.ok(typeof jp==='string'&&jp.trim(),id);
 for(const d of duplicates)assert.deepEqual([d.stand.dress,d.stand.pose,d.stand.face,d.textVariants],[dress,pose,face,r.textVariants],id+' ambiguous record');
 if(!checked.has(r.source))checked.set(r.source,createHash('sha256').update(fs.readFileSync(safe(root,r.source))).digest('hex'));
 assert.equal(checked.get(r.source),r.sha256,id+' source container mismatch');
 const ch=id.startsWith('GINC_')?'child':'adult';
 const c=characters[ch],d=c.dresses[dress];
 const keys=[d.base?.storage,d.poses[pose].storage,...face.split(':').map(k=>c.parts[k].storage)].filter(k=>k&&k!=='dummy');
 const rows=keys.map(k=>c.scales.m.layers[k]);assert.ok(rows.every(Boolean),id);
 const state=put(ch,dress,pose,face,rows,{kind:'paired',scene:r.scenario,record:r.record});
 const hits=audioByHash.get(hash(id+'.ogg'))??[];
 assert.equal(hits.length,1,id+' does not have a unique native OGG');
 const buf=fs.readFileSync(safe(root,hits[0]));assert.equal(buf.subarray(0,4).toString(),'OggS',id);
 const voice='voice/clip-'+String(lines.length+1).padStart(3,'0')+'.ogg';files.set(voice,buf);
 const period=scenePeriod(r.scenario);assert.ok(period,id+' unknown scene period: '+r.scenario);
 (((looks[ch]??={})[period]??={})[dress]??=new Set()).add(state);
 const text=typeof zh==='string'&&zh.trim()?zh:jp;
 lines.push({id,from:'original',speaker:r.textVariants?.[2]?.[0]||'银花',text,originalJapanese:jp,language:text===jp?'ja':'zh',state,scene:r.scenario,period,voice});
}
const exactVoice=lines.length;
const sceneStates=Object.values(states).filter(s=>s.source.kind==='snapshot');
assert.ok(sceneStates.length>600);assert.equal(exactVoice,selection.size);
for(const periods of Object.values(looks))for(const d of Object.values(periods))for(const key of Object.keys(d))d[key]=[...d[key]].sort((a,b)=>(states[b].source.count??0)-(states[a].source.count??0)||a.localeCompare(b));
fs.mkdirSync(output);for(const [name,b] of files){const f=path.join(output,name);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,b);}
fs.writeFileSync(path.join(output,'manifest.json'),JSON.stringify({version:3,forms,looks,states,layers,lines,gaps,coverage:{observed:Object.values(observed).reduce((n,x)=>n+x.length,0),states:Object.keys(states).length,voice:exactVoice}}));
console.log(JSON.stringify({files:files.size,definedOutfits:Object.values(forms).reduce((n,x)=>n+Object.keys(x.dresses).length,0),states:Object.keys(states).length,voice:exactVoice}));
