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
    for(const name of ['mascot.mjs','mascot.css','scene.mjs','period.mjs','preference.mjs']){
     await fs.copyFile(fileURLToPath(new URL('./src-dialogue/'+name,import.meta.url)),path.join(out,'ginka',name));
    }
    const data=JSON.parse(await fs.readFile(path.join(pack,'manifest.json'),'utf8'));
    const profiles=path.join(out,'ginka','portraits');
    await fs.mkdir(profiles,{recursive:true});
    let defaultProfile;
    for(const [form,periods] of Object.entries(data.looks))for(const [period,dresses] of Object.entries(periods))for(const [dress,poses] of Object.entries(dresses)){
      const source=data.lines.filter(l=>data.states[l.state].form===form&&l.period===period);
      if(!source.length||!poses.length)continue;
      const neutral='眉1:目1:口1:頬0';
      const available=poses.map(id=>data.states[id]);
      const idle=available.find(s=>s.pose==='p1'&&s.face===neutral)??available.find(s=>s.face===neutral)??available[0];
      const lines=source.map(l=>({id:l.id,text:l.text,language:l.language,voice:l.voice,visual:lookFor(data,l,dress)})).filter(l=>l.visual);
      if(!idle||!lines.length)continue;
      const ids=new Set([idle,...lines.map(l=>l.visual)].flatMap(s=>s.layers));
      const layers=Object.fromEntries([...ids].map(id=>[id,data.layers[id]]));
      const output=JSON.stringify({version:2,idle,lines,layers,forms:{[form]:data.forms[form]}});
      const key=form+'-'+period+'-'+dress;
      await fs.writeFile(path.join(profiles,key+'.json'),output);
      if(key==='child-main-d1')defaultProfile=output;
    }
    if(!defaultProfile)throw Error('No default GINKA portrait profile');
    await fs.writeFile(path.join(out,'ginka','mascot.json'),defaultProfile);
    const pages=await fs.readdir(out,{recursive:true});
    for(const rel of pages){
     const file=rel.replaceAll('\\','/');
     if(!file.endsWith('.html')||file.startsWith('ginka/')||file.startsWith('ginka-pack/'))continue;
     const target=path.join(out,rel),raw=await fs.readFile(target,'utf8');
     const hadLegacy=/<script\b(?=[^>]*\bsrc=["']\/js\/ginka-atri-loader\.js(?:\?[^"']*)?["'])[^>]*>\s*<\/script>/g;
     if(!hadLegacy.test(raw))continue;
     // Install in the old mascot's slot. There is no panel, iframe, or inserted reading content.
     const portrait='<link rel="stylesheet" href="/ginka/mascot.css"><div data-ginka-widget><div data-ginka-dock><button hidden type="button" id="ginka-portrait" data-ginka-mascot aria-label="点击银花播放原声"><canvas width="1142" height="1720" aria-hidden="true"></canvas></button><div id="atri-message-box" data-ginka-bubble hidden role="status"><span class="atri-message-content"></span></div></div><button type="button" data-ginka-toggle aria-label="展开银花" aria-controls="ginka-portrait" aria-expanded="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11.4 10C9.6 6 5.4 3.8 2.2 4.7c-.9.3-.9 1.6-.7 3 .6 3.6 2.6 5.8 5.8 6.3-2.6 1-3.1 2.7-2.1 4.3 1.3 2 4.5.7 5.8-1.6.7-1.2.9-3.2 1-4.8.1 1.6.3 3.6 1 4.8 1.3 2.3 4.5 3.6 5.8 1.6 1-1.6.5-3.3-2.1-4.3 3.2-.5 5.2-2.7 5.8-6.3.2-1.4.2-2.7-.7-3-3.2-.9-7.4 1.3-9.2 5.3l-.3-1.6a.32.32 0 0 0-.6 0Z"/></svg></button></div><script type="module" src="/ginka/mascot.mjs"></script>';
     await fs.writeFile(target,raw.replace(hadLegacy,portrait));
    }
   }
  }
 }]
});
