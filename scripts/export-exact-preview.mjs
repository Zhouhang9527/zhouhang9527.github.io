import {execFileSync} from 'node:child_process';
import {readFileSync, mkdirSync, mkdtempSync, realpathSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const args=process.argv.slice(2);
if(args.length!==0)throw new Error('Run without arguments; a new temporary directory is created.');

const base='f86b0eca81fbb115ab5c572be425d5d884d945e5';
const git=(args,options={})=>execFileSync('git',args,{cwd:root,windowsHide:true,...options});
const exits=new Set([
  '.nojekyll','404.html','article-index.json','atom.xml','baidusitemap.xml','index.html',
  'manifest.webmanifest','music.json','robots.txt','search.xml','site-version.json',
  'sitemap.xml','sw.js','voice-config-updated.json','voice-config.json',
]);
const directories=/^(?:20\d\d|about|archives|categories|css|images|js|links|live2d|page|tags|vendor)\//;
const expected=JSON.parse(git(['show',base+':site-source/pages.json'],{encoding:'utf8'})).map(row=>row.output);
const files=git(['ls-tree','-rz','--full-tree',base],{encoding:'utf8'}).split('\0').filter(Boolean).flatMap(line=>{
  const tab=line.indexOf('\t');
  const name=line.slice(tab+1);
  if(!exits.has(name)&&!directories.test(name))return [];
  if(!/^100(?:644|755) blob [a-f0-9]{40}$/.test(line.slice(0,tab)))throw new Error('Non-regular public file: '+name);
  if(name.split('/').some(each=>!each||each==='..'||each.includes('\\')))throw new Error('Unexpected public file path');
  return [name];
});
const set=new Set(files);
if(!expected.every(file=>set.has(file)))throw new Error('Missing expected published page');
const target=mkdtempSync(path.join(realpathSync(tmpdir()),'ginka-exact-'));
for(const file of files){
  const dest=path.join(target,...file.split('/'));
  mkdirSync(path.dirname(dest),{recursive:true});
  writeFileSync(dest,git(['show',base+':'+file],{maxBuffer:48*1024*1024,env:{...process.env,GIT_OPTIONAL_LOCKS:'0'}}));
}
const version=JSON.parse(readFileSync(path.join(target,'site-version.json'),'utf8'));
if(expected.length!==version.pages)throw new Error('Unexpected published page count');
console.log(JSON.stringify({directory:target,snapshot:base,version:version.version,pages:version.pages,articles:version.articles,files:files.length}));
