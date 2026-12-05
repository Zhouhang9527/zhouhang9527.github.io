import {createHash} from 'node:crypto';
import { defineConfig } from 'astro/config';
import {fileURLToPath} from 'node:url';
import fs from 'node:fs/promises';
import path from 'node:path';
import live from './astro.live.config.mjs';
import {lookFor} from './src-dialogue/period.mjs';
import {copyLiveAssets} from './scripts/live-assets.mjs';
import {simplifyHomeFeed,simplifyHomeCover,simplifyHomeProfile,removePublicationBadge,removeSidebarCover,addInnerBackdrop,sectionBackdrops,refineArticleChrome,removeHomeGinkaIntro,removeLegacyPortrait} from './src-dialogue/home-feed.mjs';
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
    const availableBackdrops=new Set();
    const backdropOutput=path.join(out,'ginka','backdrops');
    for(const [name,width] of Object.values(sectionBackdrops)){
     const files=[960,width].map(size=>name+'-'+size+'.webp');
     const inputs=files.map(file=>path.join(pack,'backdrops',file));
     const info=await Promise.all(inputs.map(file=>fs.stat(file).catch(error=>{
      if(error.code!=='ENOENT')throw error;
      return null;
     })));
     if(!info.every(file=>file?.isFile()))continue;
     await fs.mkdir(backdropOutput,{recursive:true});
     for(let i=0;i<files.length;i++)await fs.copyFile(inputs[i],path.join(backdropOutput,files[i]));
     availableBackdrops.add(name);
    }
    const dst=path.join(out,'ginka-pack');
    for(const item of ['manifest.json','art','voice'])await fs.cp(path.join(pack,item),path.join(dst,item),{recursive:true});
    for(const name of ['mascot.mjs','mascot.css','scene.mjs','period.mjs','preference.mjs','sidebar-edge.mjs','music-surface.mjs']){
     await fs.copyFile(fileURLToPath(new URL('./src-dialogue/'+name,import.meta.url)),path.join(out,'ginka',name));
    }
    const data=JSON.parse(await fs.readFile(path.join(pack,'manifest.json'),'utf8'));
    const profiles=path.join(out,'ginka','portraits');
    await fs.mkdir(profiles,{recursive:true});
    let defaultProfile;
    const groups=new Map();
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
      const group=form+'-'+period;
      const profile={form,period,dress};
      if(!groups.has(group))groups.set(group,[]);
      groups.get(group).push({profile,label:data.forms[form].dresses[dress].label,idle,lines,layers,forms:{[form]:data.forms[form]}});
    }
    for(const members of groups.values()){
      const wardrobe=members.map(({profile,label})=>({dress:profile.dress,label}));
      for(const {label,profile,...entry} of members){
       const key=[profile.form,profile.period,profile.dress].join('-');
       const output=JSON.stringify({version:2,...entry,profile,wardrobe});
       await fs.writeFile(path.join(profiles,key+'.json'),output);
       if(key==='child-main-d1')defaultProfile=output;
      }
    }
    if(!defaultProfile)throw Error('No default GINKA portrait profile');
    await fs.writeFile(path.join(out,'ginka','mascot.json'),defaultProfile);
    const icon=shape=>'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+shape+'</svg>';
    const talk=icon('<path d="M5 4.5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H10l-5 4v-4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Z"/><path d="M7.5 10.5h.01m4.5 0h.01m4.5 0h.01" stroke-width="2.2"/>');
    const dress=icon('<path d="M8.5 4.5 5 6 2.5 9.5 6 12l1.5-1.5v9h9v-9L18 12l3.5-2.5L19 6l-3.5-1.5a3.5 3.5 0 0 1-7 0Z"/>');
    const switchForm=icon('<path d="M4 8h13l-3-3m3 3-3 3M20 16H7l3-3m-3 3 3 3"/>');
    const volume=icon('<path d="M3.5 9h4l4.5-4v14l-4.5-4h-4Z"/><path data-ginka-wave="inner" d="M15.5 9a4 4 0 0 1 0 6"/><path data-ginka-wave="outer" d="M18 6.5a7.5 7.5 0 0 1 0 11"/><path data-ginka-wave="mute" d="m16 10 4 4m0-4-4 4"/>');
    const tools='<div data-ginka-tools hidden role="group" aria-label="银花操作"><button type="button" data-ginka-talk title="播放下一句对白" aria-label="播放下一句对白">'+talk+'</button><button type="button" data-ginka-dress title="换衣服" aria-label="换衣服">'+dress+'</button><button type="button" data-ginka-form title="换人" aria-label="换人">'+switchForm+'</button><button type="button" data-ginka-volume title="银花语音音量" aria-label="银花语音音量">'+volume+'</button><span data-ginka-status class="ginka-sr" role="status"></span></div>';
    const mascotVersion=createHash('sha256').update(await fs.readFile(path.join(out,'ginka','mascot.css'))).digest('hex').slice(0,10);
    const mascotScriptVersion=createHash('sha256').update(await fs.readFile(path.join(out,'ginka','mascot.mjs'))).digest('hex').slice(0,10);
    const pages=await fs.readdir(out,{recursive:true});
    for(const rel of pages){
     const file=rel.replaceAll('\\','/');
     if(!file.endsWith('.html')||file.startsWith('ginka/')||file.startsWith('ginka-pack/'))continue;
     const target=path.join(out,rel),raw=await fs.readFile(target,'utf8');
     const hadLegacy=/<script\b(?=[^>]*\bsrc=["']\/js\/ginka-atri-loader\.js(?:\?[^"']*)?["'])[^>]*>\s*<\/script>/g;
     if(!hadLegacy.test(raw))continue;
     // Install in the old mascot's slot without inserting content into the reading flow.
     const portrait='<link rel="stylesheet" href="/ginka/mascot.css?v='+mascotVersion+'"><div data-ginka-widget><div data-ginka-dock><button hidden type="button" id="ginka-portrait" data-ginka-mascot aria-label="点击银花播放原声"><canvas width="1142" height="1936" aria-hidden="true"></canvas></button><div id="atri-message-box" data-ginka-bubble hidden role="status"><span class="atri-message-content"></span><span data-ginka-original lang="ja" hidden></span></div>'+tools+'</div><button type="button" data-ginka-toggle aria-label="展开银花" aria-controls="ginka-portrait" aria-expanded="false"><img src="/images/ginka/butterfly.png" width="38" height="38" alt="" decoding="async"></button></div><script data-cfasync="false" type="module" src="/ginka/mascot.mjs?v='+mascotScriptVersion+'"></script><script data-cfasync="false" type="module" src="/ginka/sidebar-edge.mjs"></script><script data-cfasync="false" type="module" src="/ginka/music-surface.mjs"></script>';
     let page=removeSidebarCover(removeLegacyPortrait(raw).replace(hadLegacy,portrait));
     if(file==='index.html'||/^page\/\d+\/index\.html$/.test(file))page=removePublicationBadge(simplifyHomeProfile(page));
     if(file==='about/index.html')page=page.replaceAll('，主要学习逆向工程与二进制安全。这个博客用来整理','。这个博客用来整理');
     if(/^20\d\d\/\d\d\/\d\d\//.test(file))page=refineArticleChrome(page);
     await fs.writeFile(target,file==='index.html'?removeHomeGinkaIntro(simplifyHomeCover(simplifyHomeFeed(page))):addInnerBackdrop(page,file,availableBackdrops));
    }
   }
  }
 }]
});
