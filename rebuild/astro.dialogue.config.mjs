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
    await fs.copyFile(fileURLToPath(new URL('./src-dialogue/embed.mjs',import.meta.url)),path.join(out,'ginka','embed.mjs'));
    const pages=await fs.readdir(out,{recursive:true});
    for(const rel of pages){
     const file=rel.replaceAll('\\','/');
     const from=/^\d{4}\/\d{2}\/\d{2}\/[^/]+\/index\.html$/.test(file)?'article':file==='index.html'?'':file==='archives/index.html'?'navigate':null;
     if(!file.endsWith('.html')||file.startsWith('ginka/')||file.startsWith('ginka-pack/'))continue;
     const target=path.join(out,rel),raw=await fs.readFile(target,'utf8');
     const html=raw.replace(/<script\b(?=[^>]*\bsrc=["']\/js\/ginka-atri-loader\.js(?:\?[^"']*)?["'])[^>]*>\s*<\/script>/g,'');
     if(from===null){if(html!==raw)await fs.writeFile(target,html);continue;}
     if(!html.includes('</body>'))throw Error('Unable to add a private dialogue entrance.');
     const href='/ginka/'+(from?'?from='+from:'');
     const panel='<aside aria-label="银花对白" style="max-width:56rem;margin:1.25rem auto;padding-inline:1rem"><details data-ginka-inline style="border:1px solid currentColor;border-radius:6px;padding:.55rem .9rem"><summary style="cursor:pointer">银花对白</summary><div data-ginka-mount></div><p style="margin:.35rem 0"><a href="'+href+'">独立演出页</a></p></details></aside><script type="module" src="/ginka/embed.mjs"></script>';
     await fs.writeFile(target,html.includes('<footer')?html.replace(/<footer\b/,panel+'<footer'):html.replace('</body>',panel+'</body>'));
    }
   }
  }
 }]
});
