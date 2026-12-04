import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import routes from '../config/legacy-routes.json' with {type:'json'};
import {launchEditorialBrowser} from './launch-editorial-browser.mjs';

const base=new URL(process.env.EDITORIAL_TEST_URL||'http://127.0.0.1:4357');
assert.equal(base.hostname,'127.0.0.1','Only scan the local public preview.');
const axe=process.env.EDITORIAL_AXE_SCRIPT;
if(!axe) throw new Error('Set EDITORIAL_AXE_SCRIPT to a local axe-core/axe.min.js file');
const photos=process.env.EDITORIAL_TEST_SHOTS;
if(photos) await fs.mkdir(photos,{recursive:true});
const cases=[
 ['home','/'],
 ['article','/2025/11/05/'+encodeURIComponent('[NSSCTF 2025 秋招赛]CodeRunner')+'/'],
 ['settings','/settings/'],
 ['archive','/archives/'],
 ['search','/search/?q='+encodeURIComponent('反调试')],
 ['missing','/missing-a11y-check/'],
 ['gallery','/gallery/'],
 ['comparison','/gallery/',async p=>{
   await p.locator('[data-gallery-set] a[data-gallery-image]').first().click();
   await p.locator('dialog[open]').waitFor();
 }],
 ['music','/',async p=>{
   await p.locator('[data-music-open]').first().click();
   await p.locator('#site-music').waitFor();
 }],
];
const browser=await launchEditorialBrowser();
const found=[];
try{
 for(const width of [390,1440]){
  for(const colorScheme of ['light','dark']){
   const page=await browser.newPage({viewport:{width,height:900},colorScheme,reducedMotion:'reduce'});
   await page.route('**/*',r=>new URL(r.request().url()).origin===base.origin?r.continue():r.abort());
   for(const [name,route,open] of cases){
    const res=await page.goto(new URL(route,base).href);
    assert.equal(res.status(),name==='missing'?404:200);
    if(name==='search') await page.locator('[data-results] li').first().waitFor();
    if(open) await open(page);
    await page.addScriptTag({path:axe});
    const issues=await page.evaluate(async()=>{
     const res=await window.axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','best-practice']},
      resultTypes:['violations']});
     return res.violations.map(v=>({
      id:v.id,impact:v.impact,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary?.split('\n').slice(1).join(' ').trim()})),
     }));
    });
    if(photos&&['article','settings','comparison','music'].includes(name)){
      if(name==='article'){
        await page.locator('.code-block').first().evaluate(el=>el.scrollIntoView({block:'start'}));
      }
      await page.screenshot({path:path.join(photos,[name,width,colorScheme].join('-')+'.png')});
    }
    const block=issues;
    if(block.length)found.push({width,colorScheme,name,issues:block});
    console.log(name,width,colorScheme,block.map(v=>v.id+':'+v.nodes.length).join(', ')||'pass');
   }
   await page.close();
  }
 }
 // Axe samples visible nodes; check every syntax color, including offscreen lines.
 const articleRoutes=routes.filter(p=>/^20\d{2}\//.test(p)).map(p=>'/'+p.split('/').map(encodeURIComponent).join('/'));
 for(const colorScheme of ['light','dark']){
  const page=await browser.newPage({viewport:{width:390,height:844},colorScheme});
  await page.route('**/*',r=>new URL(r.request().url()).origin===base.origin?r.continue():r.abort());
  let pairs=0, min=Infinity;
  for(const route of articleRoutes){
   await page.goto(new URL(route,base).href);
   const measure=await page.evaluate(()=>{
    const colors=new Map();
    const luminance=rgb=>{
     const chan=rgb.match(/\d+(?:\.\d+)?/g)?.slice(0,3).map(Number).map(v=>v/255);
     if(chan?.length!==3) throw new Error('Unsupported code palette: '+rgb);
     const linear=chan.map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
     return .2126*linear[0]+.7152*linear[1]+.0722*linear[2];
    };
    for(const block of document.querySelectorAll('.prose pre')){
     const bg=getComputedStyle(block).backgroundColor;
     const base=luminance(bg);
     for(const el of [block,...block.querySelectorAll('code,span')]){
      if(![...el.childNodes].some(n=>n.nodeType===Node.TEXT_NODE&&n.textContent.trim())) continue;
      const fg=getComputedStyle(el).color;
      if(!colors.has(fg+bg)){
       const lum=luminance(fg);
       colors.set(fg+bg,{fg,bg,ratio:(Math.max(lum,base)+.05)/(Math.min(lum,base)+.05)});
      }
     }
    }
    return [...colors.values()];
   });
   pairs+=measure.length;
   min=Math.min(min,...measure.map(m=>m.ratio));
   const low=measure.filter(m=>m.ratio<4.5);
   if(low.length){
    console.error('Low syntax contrast:',colorScheme,decodeURIComponent(route),low);
    process.exitCode=1;
   }
  }
  assert.ok(pairs>0,'No rendered code inspected');
  console.log(colorScheme,articleRoutes.length+' articles',pairs+' code-color observations','min contrast',min.toFixed(2));
  await page.close();
 }
}finally{await browser.close();}
if(found.length) {
 const sampled=new Map();
 for(const scan of found)for(const issue of scan.issues){
   for(const node of issue.nodes){
    const key=JSON.stringify([scan.name,issue.id,node.target,node.summary]);
    if(!sampled.has(key)) sampled.set(key,{case:scan.name,rule:issue.id,...node});
   }
 }
 console.log(JSON.stringify([...sampled.values()],null,2));
 process.exitCode=1;
}
