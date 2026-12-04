import { defineConfig } from 'astro/config';
import {fileURLToPath} from 'node:url';
import fs from 'node:fs/promises';
import path from 'node:path';
import live from './astro.live.config.mjs';
const out=fileURLToPath(new URL('./dist-dialogue/',import.meta.url));
const pack=process.env.GINKA_DIALOGUE_PACK;
if(!pack||!path.isAbsolute(pack))throw Error('Set GINKA_DIALOGUE_PACK to an absolute private pack path.');
export default defineConfig({
 ...live,outDir:out,server:{host:'127.0.0.1'},
 integrations:[...live.integrations,{
  name:'ginka-private-dialogue',
  hooks:{
   'astro:config:setup':({injectRoute})=>injectRoute({pattern:'/ginka/',entrypoint:fileURLToPath(new URL('./src-dialogue/Scene.astro',import.meta.url))}),
   'astro:build:done':async()=>{
    const dst=path.join(out,'ginka-pack');
    for(const item of ['manifest.json','art','voice'])await fs.cp(path.join(pack,item),path.join(dst,item),{recursive:true});
    const pages=await fs.readdir(out,{recursive:true});
    for(const rel of pages){
     const file=rel.replaceAll('\\','/');
     const from=/^\d{4}\/\d{2}\/\d{2}\/[^/]+\/index\.html$/.test(file)?'article':file==='index.html'?'':file==='archives/index.html'?'navigate':null;
     if(from===null)continue;
     const target=path.join(out,rel),html=await fs.readFile(target,'utf8');
     if(!html.includes('</body>'))throw Error('Unable to add a private dialogue entrance.');
     const href='/ginka/'+(from?'?from='+from:'');
     await fs.writeFile(target,html.replace('</body>','<aside style="max-width:66rem;margin:1rem auto;padding-inline:1rem"><a href="'+href+'">银花对白</a></aside></body>'));
    }
   }
  }
 }]
});
