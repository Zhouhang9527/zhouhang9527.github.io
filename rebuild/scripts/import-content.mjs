import liveArtwork from '../data/live-artwork.json' with {type:'json'};
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import matter from 'gray-matter';
import legacy from '../data/legacy.json' with {type:'json'};
import artwork from '../data/artwork.json' with {type:'json'};
import allowedMedia from '../data/media.json' with {type:'json'};

const source=path.resolve('../source/_posts');
const outputs={posts:path.resolve('.generated/posts'),pages:path.resolve('.generated/pages'),public:path.resolve('public')};
for(const folder of Object.values(outputs)) await fs.mkdir(folder,{recursive:true});
const list=value=>Array.isArray(value)?value.map(String):(value==null?[]:[String(value)]);
const encodePath=value=>value.split('/').map(encodeURIComponent).join('/');
const contained=(parent,target)=>{const rel=path.relative(parent,target);return !!rel&&!path.isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+path.sep);};
const dimensions=Object.create(null);
const files=await fs.readdir(source,{withFileTypes:true});
const markdown=files.filter(f=>f.isFile()&&f.name.endsWith('.md')).map(f=>f.name).sort();
if(markdown.length!==Object.keys(legacy.posts).length)throw new Error('Source and legacy post counts differ');
for(const [file,hash] of Object.entries(allowedMedia)){
  const split=file.indexOf('/');
  const stem=file.slice(0,split);
  const record=legacy.posts[stem];
  if(!record||!/\.png$/i.test(file))throw new Error('Unreviewed attachment classification: '+file);
  const input=await fs.realpath(path.join(source,file));
  const output=path.resolve(outputs.public,record.route,file.slice(split+1));
  if(!contained(source,input)||!contained(outputs.public,output))throw new Error('Unexpected attachment path: '+file);
  const bytes=await fs.readFile(input);
  if(createHash('sha256').update(bytes).digest('hex')!==hash)throw new Error('Original media bytes changed: '+file);
  await fs.mkdir(path.dirname(output),{recursive:true});
  await fs.writeFile(output,bytes);
  if(bytes.length>=24&&bytes.toString('ascii',12,16)==='IHDR'){
    dimensions['/'+record.route+file.slice(split+1)]=[bytes.readUInt32BE(16),bytes.readUInt32BE(20)];
  }
}
await fs.writeFile('.generated/images.json',JSON.stringify(dimensions));
for(const f of markdown){
  const stem=f.slice(0,-3), dates=legacy.posts[stem];
  if(!dates||!dates.published||!dates.updated)throw new Error('Missing historical entry: '+stem);
  const {content,data}=matter(await fs.readFile(path.join(source,f),'utf8'));
  const attachment=value=>{
    if(/^(?:[a-z]+:|\/|#)/i.test(value))return value;
    let name;try{name=decodeURIComponent(value.replace(/^\.\//,''));}catch{return value;}
    return Object.hasOwn(allowedMedia,stem+'/'+name)?'/'+encodePath(dates.route+name):value;
  };
  const mapped=content.replace(/(!\[[^\]\n]*\]\()([^\s)]+)([^\n)]*\))/g,(_,a,b,c)=>a+attachment(b)+c)
    .replace(/(<img\b[^>]*?\bsrc=)(["'])([^"'\n]+)\2/gi,(_,a,q,b)=>a+q+attachment(b)+q);
  await fs.writeFile(path.join(outputs.posts,f),matter.stringify(mapped,{...dates,title:String(data.title),...(data.description?{description:String(data.description)}:{}),tags:list(data.tags),categories:list(data.categories)}));
}
for(const slug of ['about','links']){
 const {content,data}=matter(await fs.readFile(path.resolve('../source',slug,'index.md'),'utf8'));
 // Use the current public avatar target, and keep the linked email as one HTML block.
 const body=slug==='links'?content.replace('/images/avatar.png','/images/avatar.jpg')
   .replace(/^(<a class="journal-contact-card" .*?<\/a>)$/m,'<div>$1</div>'):content;
 await fs.writeFile(path.join(outputs.pages,slug+'.md'),matter.stringify(body,{title:String(data.title)}));
}
for(const asset of ['CNAME','images/avatar.jpg','images/nssctf.ico']){
 try {
  const bytes=await fs.readFile(path.resolve('..',asset));
  if(!asset.includes('/')&&bytes.toString().trim()!=='www.mm9527.top')throw new Error('Unexpected domain');
  const dest=path.join(outputs.public,asset);
  await fs.mkdir(path.dirname(dest),{recursive:true});
  await fs.writeFile(dest,bytes);
 }catch(e){if(asset==='CNAME'||e.code!=='ENOENT')throw e;}
}
const artDir=path.resolve('artwork');
for(const item of artwork){
  if(!/^ginka-island-(day|night)-small\.webp$/.test(item.name))throw new Error('Unexpected artwork');
  const input=await fs.realpath(path.join(artDir,item.name));
  if(!contained(artDir,input))throw new Error('Artwork outside the approved directory');
  const bytes=await fs.readFile(input);
  if(createHash('sha256').update(bytes).digest('hex')!==item.sha256)throw new Error('Artwork hash differs');
  const dir=path.join(outputs.public,'art');
  await fs.mkdir(dir,{recursive:true});
  await fs.writeFile(path.join(dir,item.name),bytes);
}
const liveDir=path.resolve('../images/ginka');
for(const item of liveArtwork){
 const input=await fs.realpath(path.resolve('..',item.source));
 if(!contained(liveDir,input)||path.basename(input)!==item.name||!/^[-a-z0-9]+\.(webp|jpg|png)$/.test(item.name))throw new Error('Unexpected live artwork');
 const bytes=await fs.readFile(input);
 if(createHash('sha256').update(bytes).digest('hex')!==item.sha256)throw new Error('Live artwork hash differs: '+item.name);
 const dest=path.join(outputs.public,'art/live',item.name);
 await fs.mkdir(path.dirname(dest),{recursive:true});
 await fs.writeFile(dest,bytes);
}
console.log('Migrated '+markdown.length+' post sources and '+Object.keys(allowedMedia).length+' reviewed attachments');
