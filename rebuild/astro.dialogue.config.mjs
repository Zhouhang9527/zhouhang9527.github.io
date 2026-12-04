import { defineConfig } from 'astro/config';
import {fileURLToPath} from 'node:url';
import fs from 'node:fs/promises';
import path from 'node:path';
import live from './astro.live.config.mjs';
import {lookFor} from './src-dialogue/period.mjs';
import {copyLiveAssets} from './scripts/live-assets.mjs';
const out=fileURLToPath(new URL('./dist-dialogue/',import.meta.url));
const pack=process.env.GINKA_DIALOGUE_PACK;
if(!pack||!path.isAbsolute(pack))throw Error('Set GINKA_DIALOGUE_PACK to an absolute private pack path.');
export default defineConfig({
 ...live,outDir:out,server:{host:'127.0.0.1'},
 integrations:[...live.integrations.filter(x=>x.name!=='ginka-live-assets'),{
  name:'ginka-private-dialogue',
  hooks:{
   'astro:config:setup':({injectRoute})=>injectRoute({pattern:'/ginka/',entrypoint:fileURLToPath(new URL('./src-dialogue/Scene.astro',import.meta.url))}),
   'astro:build:done':async({logger})=>{
    const legacyATRI=f=>/^live2d\/ATRI\//i.test(f)||/^js\/(?:ginka-atri(?:-loader)?\.js|live2d-libs\/)/i.test(f)||/^(?:css\/live2d-atri\.css|voice-config(?:-updated)?\.json)$/i.test(f);
    const assets=await copyLiveAssets(fileURLToPath(new URL('../',import.meta.url)),out,{exclude:legacyATRI});
    logger.info('Copied '+assets.length+' blog assets without legacy ATRI resources.');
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
      const lines=source.map(l=>({id:l.id,text:l.text,language:l.language,originalJapanese:l.originalJapanese,voice:l.voice,visual:lookFor(data,l,dress)})).filter(l=>l.visual);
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
     const portrait='<link rel="stylesheet" href="/ginka/mascot.css"><div data-ginka-widget><div data-ginka-dock><button hidden type="button" id="ginka-portrait" data-ginka-mascot aria-label="点击银花播放原声"><canvas width="1142" height="1720" aria-hidden="true"></canvas></button><div id="atri-message-box" data-ginka-bubble hidden role="status"><span class="atri-message-content"></span><span data-ginka-original lang="ja" hidden></span></div></div><button type="button" data-ginka-toggle aria-label="展开银花" aria-controls="ginka-portrait" aria-expanded="false"><img src="/images/ginka/butterfly.png" width="24" height="24" alt="" decoding="async"></button></div><script type="module" src="/ginka/mascot.mjs"></script>';
     await fs.writeFile(target,raw.replace(hadLegacy,portrait));
    }
   }
  }
 }]
});
