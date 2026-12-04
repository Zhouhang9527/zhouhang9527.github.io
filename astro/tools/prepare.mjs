import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import matter from 'gray-matter';
import paths from '../config/legacy-routes.json' with {type:'json'};
import refs from '../config/public-assets.json' with {type:'json'};
import {readPostDates,withPostDates,postRoute,legacyPostRoutes} from './post-frontmatter.mjs';
const root=path.resolve('..'), tracked=new Set(execFileSync('git',['ls-files','-z','source'],{cwd:root,encoding:'utf8'}).split('\0').filter(Boolean));
for(const output of ['.generated','public']){
 fs.rmSync(output,{recursive:true,force:true});fs.mkdirSync(output,{recursive:true});
}
for(const dir of ['.generated/posts','.generated/pages'])fs.mkdirSync(dir,{recursive:true});
function copy(source,dest,review=false){
 if(!tracked.has(source))throw Error('Untracked source '+source);
 const full=path.resolve(root,source);
 const relative=path.relative(root,fs.realpathSync(full));if(relative.startsWith('..')||path.isAbsolute(relative))throw Error('Source must stay inside checkout');
 const bytes=fs.readFileSync(full);
 if(review&&refs.files[source]?.sha256!==createHash('sha256').update(bytes).digest('hex'))throw Error('Unreviewed media '+source);
 fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,bytes);
}
for(const known of ['source/images/avatar.png','source/images/nssctf.ico','source/CNAME'])if(tracked.has(known))copy(known,'public/'+known.slice(7),known.startsWith('source/images/'));
// The legacy avatar source is already JPEG data, despite the original .png name.
for (const name of ['avatar.jpg','favicon.jpg']) copy('source/images/avatar.png','public/images/'+name,true);
for(const css of ['giscus-day.css','giscus-moonlit.css'])if(tracked.has('source/css/'+css))copy('source/css/'+css,'public/css/'+css);
const known=legacyPostRoutes(paths), seen=new Set(),dimensions={};
const pngSignature=Buffer.from([137,80,78,71,13,10,26,10]);
const encode=value=>value.split('/').map(encodeURIComponent).join('/');
const list=v=>Array.isArray(v)?v.flat(Infinity).map(String):v==null?[]:[String(v)];
for(const item of [...tracked].filter(s=>/^source\/_posts\/[^/]+\.md$/.test(s)).sort()){
 const stem=path.basename(item,'.md'),raw=fs.readFileSync(path.join(root,item),'utf8'),parsed=matter(raw,{});
 const dates=readPostDates(parsed,item),route=postRoute(stem,dates.dateOnly,known), attachments='source/_posts/'+stem+'/';
 const data={...withPostDates(parsed.data,dates),route,title:String(parsed.data.title||stem),tags:list(parsed.data.tags),categories:list(parsed.data.categories)};
 if(seen.has(route))throw Error('Duplicate post '+route);seen.add(route);
 for(const src of [...tracked].filter(s=>s.startsWith(attachments))){
  const asset=route+src.slice(attachments.length);
  const destination='public/'+asset;
  copy(src,destination,true);
  if(src.endsWith('.png')){
   const bytes=fs.readFileSync(destination);
   if(bytes.length>=24&&bytes.subarray(0,8).equals(pngSignature)&&bytes.toString('ascii',12,16)==='IHDR'){
    const width=bytes.readUInt32BE(16),height=bytes.readUInt32BE(20);
    if(width>0&&height>0)dimensions[encodeURI('/'+asset)]=[width,height];
   }
  }
 }
 const resolve=src=>{
  if(/^(?:[a-z]+:|\/|#)/i.test(src))return src;
  let name;try{name=decodeURIComponent(src.replace(/^\.\//,''));}catch{return src;}
  return tracked.has(attachments+name)?'/'+encode(route+name):src;
 };
 const body=parsed.content.replace(/(!\[[^\]\n]*\]\()([^\s)]+)([^\n)]*\))/g,(_all,open,src,tail)=>open+resolve(src)+tail)
 .replace(/(<img\b[^>]*?\bsrc=)(["'])([^"'\n]+)\2/gi,(_all,open,quote,src)=>open+quote+resolve(src)+quote);
 fs.writeFileSync('.generated/posts/'+stem+'.md',matter.stringify(body,data));
}
fs.writeFileSync('.generated/attachment-dimensions.json',JSON.stringify(dimensions));
for(const slug of ['about','links']){
 const parsed=matter(fs.readFileSync(path.join(root,'source',slug,'index.md'),'utf8'));
 fs.writeFileSync('.generated/pages/'+slug+'.md',matter.stringify(parsed.content,{title:String(parsed.data.title||slug)}));
}
const missing=paths.filter(route=>/^20\d\d\//.test(route)&&!seen.has(route));if(missing.length)throw Error('Missing post paths: '+missing.join(', '));
fs.mkdirSync('public/covers',{recursive:true}); for(const key of ['day','night'])fs.copyFileSync('src/art/'+key+'.svg','public/covers/'+key+'.svg');
for (const time of ['day','night']) for (const size of ['', '-small']) {
 const file='shore-'+time+size+'.webp';fs.copyFileSync('src/art/'+file,'public/covers/'+file);
}
// Explicit public selection; never copy from a game extraction or local preview directory.
for (const file of ['ginka-title.webp','ginka-title-small.webp','ginka-island-night.webp','ginka-island-night-small.webp','ginka-island-day.webp','ginka-island-day-small.webp','ginka-torii-day.webp','ginka-torii-day-small.webp','ginka-torii-night.webp','ginka-torii-night-small.webp','ginka-system.webp','ginka-sound.webp','ginka-portrait-day.webp','ginka-portrait-night.webp','ginka-backlog.webp']) {
 fs.copyFileSync('src/art/'+file,'public/covers/'+file);
}
fs.writeFileSync('public/.nojekyll','');
fs.copyFileSync('src/compat/retire-sw.js','public/sw.js');
console.log('Prepared '+seen.size+' original posts with reviewed attachments');
