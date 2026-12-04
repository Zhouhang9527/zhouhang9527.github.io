import { defineConfig } from 'astro/config';
import {fileURLToPath} from 'node:url';
import fs from 'node:fs/promises';
import path from 'node:path';
import live from './astro.live.config.mjs';
import {lookFor} from './src-dialogue/period.mjs';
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
    for(const name of ['mascot.mjs','mascot.css','scene.mjs','period.mjs']){
     await fs.copyFile(fileURLToPath(new URL('./src-dialogue/'+name,import.meta.url)),path.join(out,'ginka',name));
    }
    const data=JSON.parse(await fs.readFile(path.join(pack,'manifest.json'),'utf8'));
    const idle=Object.values(data.states).find(s=>s.form==='child'&&s.dress==='d1'&&s.pose==='p1'&&s.face==='眉1:目1:口1:頬0');
    if(!idle)throw Error('No original default portrait');
    const lines=data.lines.filter(l=>data.states[l.state].form==='child'&&l.period==='main').map(l=>({id:l.id,voice:l.voice,visual:lookFor(data,l,'d1')})).filter(l=>l.visual);
    if(!lines.length)throw Error('No original main-period voices for the portrait');
    const ids=new Set([idle,...lines.map(l=>l.visual)].flatMap(s=>s.layers));
    const layers=Object.fromEntries([...ids].map(id=>[id,data.layers[id]]));
    await fs.writeFile(path.join(out,'ginka','mascot.json'),JSON.stringify({version:1,idle,lines,layers,forms:{child:data.forms.child}}));
    const pages=await fs.readdir(out,{recursive:true});
    for(const rel of pages){
     const file=rel.replaceAll('\\','/');
     if(!file.endsWith('.html')||file.startsWith('ginka/')||file.startsWith('ginka-pack/'))continue;
     const target=path.join(out,rel),raw=await fs.readFile(target,'utf8');
     const hadLegacy=/<script\b(?=[^>]*\bsrc=["']\/js\/ginka-atri-loader\.js(?:\?[^"']*)?["'])[^>]*>\s*<\/script>/g;
     if(!hadLegacy.test(raw))continue;
     // Install in the old mascot's slot. There is no panel, iframe, or inserted reading content.
     const portrait='<link rel="stylesheet" href="/ginka/mascot.css"><button hidden type="button" data-ginka-mascot aria-label="点击银花播放原声"><canvas width="1142" height="1720" aria-hidden="true"></canvas></button><script type="module" src="/ginka/mascot.mjs"></script>';
     await fs.writeFile(target,raw.replace(hadLegacy,portrait));
    }
   }
  }
 }]
});
