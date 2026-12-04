import {execFileSync} from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';

const publicDirs=/^(?:css|images|js|live2d|vendor)\//;
const articleAttachment=/^20\d\d\/[^/]+\/[^/]+\/[^/]+\/[^/]+\.(?:png|jpe?g|webp|gif|svg|pdf|zip|ico)$/i;
const rootFiles=new Set(['.nojekyll','CNAME','manifest.webmanifest','music.json','sw.js','voice-config-updated.json','voice-config.json']);
const text=/\.(?:cfg|css|js|json|map|md|svg|txt|webmanifest|xml)$/i;

export async function copyLiveAssets(root,dir,{exclude=()=>false}={}){
  const list=execFileSync('git',['ls-files','-z'],{cwd:root,encoding:'utf8',windowsHide:true}).split('\0');
  const selected=[...new Set(list.filter(file=>!exclude(file)&&(rootFiles.has(file)||publicDirs.test(file)||articleAttachment.test(file))))].sort();
  const canonical=await fs.realpath(root);
  for(const file of selected){
    if(file.split('/').some(part=>!part||part==='..'||part.includes('\\')||(part.startsWith('.')&&file!=='.nojekyll')))throw new Error('Unexpected public file: '+file);
    if(/(?:^|\/)(?:node_modules|\.env)(?:\/|$)/.test(file)||/\.(?:pem|key|pfx|p12)$/i.test(file))throw new Error('Unexpected private file: '+file);
    const source=path.join(canonical,...file.split('/'));
    const resolved=await fs.realpath(source);
    if(path.relative(canonical,resolved).startsWith('..')||!(await fs.lstat(source)).isFile())throw new Error('Unexpected asset input: '+file);
    const dest=path.join(dir,...file.split('/'));
    await fs.mkdir(path.dirname(dest),{recursive:true});
    if(text.test(file)||/(^|\/)LICENSE$/i.test(file))await fs.writeFile(dest,(await fs.readFile(source,'utf8')).replace(/\r\n/g,'\n'));
    else await fs.copyFile(source,dest);
  }
  return selected;
}
