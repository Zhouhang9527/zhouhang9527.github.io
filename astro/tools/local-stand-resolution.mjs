// The private catalog links the exact same original stand layers across raster tiers.
// A resolution upgrade must preserve every face/voice binding and the small-tier
// stage footprint. No asset is accepted on matching filename or dimensions alone.
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
const originalImage=/^assets\/cr_data\/_hxv4_hash\/[A-F0-9]{16}\/[A-Fa-f0-9]{8}_[A-F0-9]{64}\.png$/;
const exactRect=(row,w,h)=>Array.isArray(row?.rect)&&row.rect.length===4&&row.rect.every(Number.isInteger)&&
 row.rect[0]>=0&&row.rect[1]>=0&&row.rect[2]>0&&row.rect[3]>0&&row.rect[0]+row.rect[2]<=w&&row.rect[1]+row.rect[3]<=h;
const oid=bytes=>createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
const same=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>v===b[i]);
function within(root,relative){
 const f=fs.realpathSync(path.join(root,relative)),r=path.relative(root,f);
 if(!r||r==='..'||r.startsWith('..'+path.sep)||path.isAbsolute(r)||!fs.statSync(f).isFile())throw Error('Raster file outside private root');
 return f;
}
export function makeStandUpgrade(catalogRoot,packRoot,imageCanvas){
 if(!catalogRoot)return ()=>null;
 const root=fs.realpathSync(catalogRoot);
 const ref=fs.realpathSync(packRoot);
 // Require the reference manifest to be from this same private installation.
 if(ref!==path.join(root,'reference','mascot'))return ()=>null;
 const pathname=path.join(ref,'catalog','stand-catalog.json');
 if(!fs.existsSync(pathname))return ()=>null;
 const catalog=JSON.parse(fs.readFileSync(within(ref,'catalog/stand-catalog.json'),'utf8'));
 const cache=new Map(),bad=new Set();
 function checked(scope,relative,hash,specBytes,w,h){
  if(typeof hash!=='string'||!/^[a-f0-9]{40}$/.test(hash))throw Error('Missing original stand Git blob');
  const file=within(scope,relative);
  const mark=file+':'+hash;
  if(!cache.has(mark)){
   const bytes=fs.readFileSync(file);
   if(bytes.length!==specBytes||oid(bytes)!==hash)throw Error('Original stand byte mismatch');
   const c=imageCanvas(file);if(c.width!==w||c.height!==h)throw Error('Original stand geometry mismatch');
   cache.set(mark,file);
  }
  return cache.get(mark);
 }
 return function upgrade(pose){
  if(pose?.verified!==true||!pose.canvas||!pose.baseRect||!Array.isArray(pose.layers)||pose.motion?.length||pose.blink||pose.mouth)return null;
  if(!['child','adult'].includes(pose.character))return null;
  const char=catalog.characters?.[pose.character],sm=char?.scales?.s,md=char?.scales?.m;
  if(!sm?.layers||!md?.layers||!sm.canvas||!md.canvas)return null;
  if(!same([pose.canvas.width,pose.canvas.height],[sm.canvas.width,sm.canvas.height]))return null;
  if(md.canvas.width<=sm.canvas.width||md.canvas.height<=sm.canvas.height||md.canvas.width*md.canvas.height>8000000)return null;
  const index=new Map();
  for(const [name,row] of Object.entries(sm.layers)){
   if(index.has(row.id))return null;
   index.set(row.id,name);
  }
  const map=(file,rect)=>{
   const m=new RegExp('^resolved/'+pose.character+'/s/(\\d+)\\.png$').exec(file);
   const key=m&&index.get(Number(m[1])),old=key&&sm.layers[key],next=key&&md.layers[key];
   if(!old||!next||old.id!==next.id||!same(old.rect,rect)||!exactRect(next,md.canvas.width,md.canvas.height)||!originalImage.test(next.path))throw Error('Unmapped original layer');
   checked(ref,file,old.blob,old.bytes,old.rect[2],old.rect[3]);
   const [x,y,width,height]=next.rect,resolved=checked(root,next.path,next.blob,next.bytes,width,height);
   return {resolved,x,y,width,height};
  };
  const layer=raw=>({...raw,...map(raw.image,[raw.x,raw.y,raw.width,raw.height])});
  try{
   const b=pose.baseRect,base=map(pose.base,[b.x,b.y,b.width,b.height]);
   return {base,canvas:md.canvas,stageCanvas:pose.canvas,layers:pose.layers.map(raw=>({...layer(raw),alternate:raw.alternate?layer(raw.alternate):null}))};
  }catch(error){
   // No mixed scales when one layer is unavailable; the already validated small pose is retained.
   if(!bad.has(error.message)){bad.add(error.message);console.warn('GINKA: original medium stand tier skipped: '+error.message);}
   return null;
  }
 };
}
