import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';
import {verifyReader,verifyMusic} from './verify-live-interactions.mjs';
import manifest from '../../site-source/pages.json' with {type:'json'};

const [reference,...flags]=process.argv.slice(2);
const offline=flags.includes('--offline');
assert.ok(reference,'Pass the directory printed by export-exact-preview.mjs');
const out=process.env.GINKA_REBUILD_SHOTS;
if(out)await fs.mkdir(out,{recursive:true});
const gitVersion=JSON.parse(await fs.readFile(path.join(reference,'site-version.json'),'utf8'));
assert.equal(gitVersion.pages,manifest.length);
const gate=createServer();
await new Promise(resolve=>gate.listen(0,'127.0.0.1',resolve));
const port=gate.address().port;
await new Promise(resolve=>gate.close(resolve));
const host='http://127.0.0.1:'+port;
const live='https://www.mm9527.top';
const origins=offline?[host]:[live,host];
const server=spawn(process.env.PYTHON||'python',['-m','http.server',String(port),'--bind','127.0.0.1','--directory',reference],{windowsHide:true,stdio:'ignore'});
const full=url=>url.split('/').map(encodeURIComponent).join('/').replace(/index\.html$/,'');
const get=async url=>{const r=await fetch(url,{signal:AbortSignal.timeout(15000)});assert.equal(r.status,200,url);return Buffer.from(await r.arrayBuffer());};
let b;
try{
 let started=false;
 for(let n=0;n<60;n++){try{await get(host+'/site-version.json');started=true;break;}catch{} await new Promise(r=>setTimeout(r,100));}
 assert.ok(started,'Exact preview could not start');
 if(!offline)assert.deepEqual(gitVersion,JSON.parse(await get(live+'/site-version.json')));
 for(const {output} of manifest)await get(host+'/'+full(output));
 const missing=await fetch(host+'/not-a-real-ginka-page/');
 assert.equal(missing.status,404);
 await missing.arrayBuffer();
 if(!offline)for(const asset of ['css/ginka-editorial.css','js/ginka-runtime.js','images/ginka/responsive/hero-silver-960.webp','search.xml']){
  const [local,online]=await Promise.all([get(host+'/'+asset),get(live+'/'+asset)]);
  assert.deepEqual(local,online,asset);
 }
 b=await chromium.launch({headless:true,executablePath:process.env.EDITORIAL_TEST_CHROME,args:['--mute-audio']});
 const article=manifest.find(x=>x.output.includes('CodeRunner')).output;
 for(const [id,url,selectors] of [
  ['home','/',['.journal-hero','.journal-game-title','.journal-chapters','.journal-feed']],
  ['archive','/archives/',['.journal-masthead','.journal-year-links','.journal-archive-list']],
  ['about','/about/',['.journal-masthead','.journal-static-content']],
  ['reader','/'+full(article),['main h1','.post-body']]
 ])for(const width of offline?[360,390,430,768,1024,1440,1920]:[390,1440]){
  const geometries=[];
  for(const origin of origins){
    const page=await b.newPage({viewport:{width,height:850},colorScheme:'light',reducedMotion:'reduce'});
    await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
    await page.goto(origin+url,{waitUntil:'load',timeout:25000});
    await page.locator(selectors[0]).first().waitFor();
    await page.evaluate(()=>document.fonts.ready.then(()=>true));
    const measure=await page.evaluate(ss=>ss.map(sel=>{
      const el=document.querySelector(sel); if(!el)throw new Error('Missing '+sel);
      const r=el.getBoundingClientRect(),s=getComputedStyle(el);
      return {x:r.x,y:r.y,w:r.width,h:r.height,tag:el.tagName,font:s.fontSize,color:s.color};
    }),selectors);
    geometries.push(measure);
    if(out&&origin===host&&[390,1440].includes(width))await page.screenshot({path:path.join(out,'exact-'+id+'-'+width+'.jpg'),quality:90});
    await page.close();
  }
  if(!offline)assert.deepEqual(geometries[0],geometries[1],id+' '+width);
  console.log(id,width,offline?'renders':'matches');
 }
 const interactions=[];
 for(const origin of origins){
  const page=await b.newPage({viewport:{width:1440,height:850},serviceWorkers:'block'});
  await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  await page.goto(origin+'/',{waitUntil:'load'});
  const sidebar=page.locator('.sidebar-toggle');
  await sidebar.click();
  await page.waitForFunction(()=>document.querySelector('.sidebar-toggle')?.getAttribute('aria-expanded')==='true');
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>document.querySelector('.sidebar-toggle')?.getAttribute('aria-expanded')==='false');
  await page.keyboard.press('Control+k');
  await page.locator('.search-input').fill('Android');
  const results=page.locator('.search-result-title');
  await results.first().waitFor();
  interactions.push(await results.evaluateAll(items=>items.map(el=>[el.textContent,new URL(el.href).pathname])));
  await page.keyboard.press('Escape');
  await page.goto(origin+'/tags/',{waitUntil:'load'});
  await page.locator('#journal-topic-query').fill('ctf');
  assert.equal(await page.locator('.journal-taxonomy-item:not([hidden])').count(),1);
  await page.locator('.journal-topic-tools button').click();
  assert.equal(await page.locator('.journal-taxonomy-item:not([hidden])').count(),32);
  await page.close();
 }
 if(!offline)assert.deepEqual(interactions[0],interactions[1],'Search result parity');
 await verifyReader(b,host,'/'+full(article));
 await verifyMusic(b,host);
 console.log('Verified mobile no-script contents and image, code expansion/wrap/copy, and uninterrupted in-page music navigation using a silent fixture.');
 if(offline)console.log('Verified all local routes, desktop/mobile layouts, menu, search and tag filter.');
 else console.log('Matched 65 accessible local routes, live version, 4 live assets, 8 sets of browser measurements, menu, search and tag-filter interactions.');
}finally{await b?.close();server.kill();}
