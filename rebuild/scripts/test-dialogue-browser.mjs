import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';
import {lookFor} from '../src-dialogue/period.mjs';
const root=path.resolve('dist-dialogue'), pack=JSON.parse(await fs.readFile(path.join(root,'ginka-pack','manifest.json'),'utf8'));
const out=process.env.GINKA_TEST_OUT;
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.ogg':'audio/ogg'};
const serve=http.createServer(async(req,res)=>{
 try{const p=decodeURIComponent(new URL(req.url,'http://localhost').pathname); const file=path.resolve(root,'.'+p+(p.endsWith('/')?'index.html':''));
 if(!file.startsWith(root+path.sep))throw Error('bad path');
 res.setHeader('Content-Type',types[path.extname(file)]??'application/octet-stream');res.end(await fs.readFile(file));}
 catch{res.statusCode=404;res.end();}
});
await new Promise(resolve=>serve.listen(0,'127.0.0.1',resolve));
const url='http://127.0.0.1:'+serve.address().port;
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined,args:['--mute-audio']});
try{
 const page=await browser.newPage({viewport:{width:1280,height:940}}),error=[];
 page.on('pageerror',e=>error.push(String(e)));
 await page.addInitScript(()=>{const NativeAudio=window.Audio;window.Audio=function(...args){const a=new NativeAudio(...args);window.testAudio=a;return a;};});
 const requests=[];page.on('request',r=>requests.push(new URL(r.url()).pathname));
 await page.goto(url+'/');const portrait=page.locator('[data-ginka-mascot]');
 await portrait.locator('canvas[data-state]').waitFor();
 assert.equal(await portrait.count(),1);
 assert.equal(await page.locator('[data-ginka-inline],iframe[src*="/ginka/"],script[src*="ginka-atri-loader"]').count(),0);
 assert.equal(requests.filter(p=>p==='/ginka-pack/manifest.json'||p.startsWith('/ginka-pack/voice/')).length,0);
 const idle=await portrait.locator('canvas').getAttribute('data-state');
 if(out)await page.screenshot({path:path.join(out,'ginka-portrait-home.png')});
 await portrait.click();await page.waitForFunction(()=>window.testAudio.currentTime>0&&window.testAudio.duration>0);
 const firstClip=await portrait.getAttribute('data-clip');
 assert.notEqual(await portrait.locator('canvas').getAttribute('data-state'),idle);
 await portrait.click();await page.waitForFunction(id=>document.querySelector('[data-ginka-mascot]').dataset.clip!==id,firstClip);
 await portrait.press('Escape');assert.equal(await portrait.isHidden(),true);
 assert.equal(await page.evaluate(()=>window.testAudio.paused),true);
 await page.goto(url+'/ginka/');
 const get=s=>page.locator('#'+s), selected=async id=>page.waitForFunction(x=>document.querySelector('#stand').dataset.state===x,id);
 const mark=()=>get('stand').getAttribute('data-state');
 const pixels=()=>get('stand').evaluate(c=>c.toDataURL());
 assert.equal(pack.version,3);assert.equal(Object.hasOwn(pack,'players'),false);
 assert.ok(pack.lines.every(l=>l.from==='original'&&l.voice));
 const track=pack.lines.filter(l=>pack.states[l.state].form==='child'&&l.period==='main');
 await selected(track[0].state);
 assert.equal(await get('line').innerText(),track[0].text);
 assert.equal(await get('source').innerText(),'精选原作对白');
 const a=await pixels();await get('next').click();await selected(track[1].state);assert.notEqual(a,await pixels());
 await get('prev').click();await selected(track[0].state);assert.equal(a,await pixels());
 await page.waitForFunction(()=>window.testAudio.getAttribute('src')===null);
 await get('advancePortrait').click();await selected(track[1].state);
 await get('listen').click();
 await page.waitForFunction(()=>window.testAudio.currentTime>0);
 const stableVoice=await page.evaluate(()=>window.testAudio.getAttribute('src'));
 const stableText=await get('line').textContent();
 const stableCount=await get('voice-choice').locator('option').count();
 await get('dress').selectOption('d2');await selected(lookFor(pack,track[1],'d2').id);
 assert.equal(await get('line').textContent(),stableText);
 assert.equal(await get('voice-choice').locator('option').count(),stableCount);
 assert.equal(await get('voice-choice').inputValue(),'1');
 assert.equal(await page.evaluate(()=>window.testAudio.getAttribute('src')),stableVoice);
 assert.equal(await get('period').inputValue(),'main');
 await get('silence').click();
 await get('dress').selectOption('d1');
 await get('form').selectOption('adult');await get('dress').selectOption('d6');
 await page.waitForFunction(()=>document.querySelector('#line').textContent.includes('没有入选原声'));
 assert.equal(await get('listen').isHidden(),true);
 await get('form').selectOption('adult');await get('dress').selectOption('d2');
 await get('period').selectOption('after');
 const adult=pack.lines.find(l=>pack.states[l.state].form==='adult'&&l.period==='after');
 await selected(lookFor(pack,adult,'d2').id);assert.equal(await get('line').innerText(),adult.text);
 await get('listen').click();
 await page.waitForFunction(()=>window.testAudio&&window.testAudio.currentTime>0&&window.testAudio.duration>0);
 await get('silence').click();assert.equal(await page.evaluate(()=>window.testAudio.paused),true);
 // Decode every packaged original OGG in real Chromium, not only the played sample.
 const decoded=await page.evaluate(async urls=>{
  const audio=new AudioContext();
  try{return await Promise.all(urls.map(async u=>{const r=await fetch(u),d=await audio.decodeAudioData(await r.arrayBuffer());const raw=d.getChannelData(0);let peak=0;for(const sample of raw)peak=Math.max(Math.abs(sample),peak);return {duration:d.duration,peak};}));}
  finally{await audio.close();}
 },pack.lines.map(l=>'/ginka-pack/'+l.voice));
 assert.equal(decoded.length,68);assert.ok(decoded.every(x=>x.duration>0.15&&x.peak>0.01)); assert.deepEqual((await fs.readdir(path.join(root,'ginka-pack','voice'))).sort(),pack.lines.map(l=>path.basename(l.voice)).sort());
 await get('voice-choice').selectOption('3');
 const fourth=pack.lines.filter(l=>pack.states[l.state].form==='adult'&&l.period==='after')[3];
 await page.waitForFunction(text=>document.querySelector('#line').textContent===text,fourth.text);
 await get('form').selectOption('child');await get('dress').selectOption('d4');
 await get('period').selectOption('promo');
 await page.waitForFunction(()=>document.querySelector('#line').lang==='ja');
 await get('form').selectOption('adult');
 await get('mode').selectOption('debug');
 await get('dress').selectOption('d6');assert.equal(await get('pose').locator('option').count(),4);
 const defined=Object.values(pack.states).find(s=>s.form==='adult'&&s.dress==='d6');
 await selected(defined.id);assert.match(await get('source').innerText(),/未核实剧情/);
 await get('dress').selectOption('d4'); const variants=await get('face').locator('option').count();assert.ok(variants>1);
 await get('face').selectOption('1');await page.waitForFunction(()=>document.querySelector('#face').value==='1'&&document.querySelector('#stand').dataset.state?.startsWith('adult_d4'));
 await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 if(out)await page.screenshot({path:path.join(out,'ginka-curated-voice-mobile.png')});
 // Block the uncached alternate outfit layer to verify the previous completed frame stays intact.
 const before=await pixels(),previous=await mark();
 await page.evaluate(()=>{const decode=HTMLImageElement.prototype.decode;HTMLImageElement.prototype.decode=function(){return this.src.includes('/ginka-pack/art/')?Promise.reject(Error('QA unavailable')):decode.call(this);};});
 await get('dress').selectOption('d7');
 await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('\u4fdd\u7559\u4e0a\u4e00\u5e27'),null,{timeout:5000}).catch(async e=>{console.error(await get('status').textContent(),await mark(),await get('dress').inputValue());throw e;});
 assert.equal(await mark(),previous);assert.equal(await pixels(),before);
 const article='/2026/03/20/va-to-pa-walk/';
 await page.goto(url+article);
 const side=page.locator('[data-ginka-mascot]');
 await side.locator('canvas[data-state]').waitFor();
 assert.equal(new URL(page.url()).pathname,article);
 assert.equal(await page.locator('[data-ginka-inline],iframe[src*="/ginka/"]').count(),0);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 const hit=await side.boundingBox();
 assert.ok(hit.width<=90&&hit.x>240&&hit.y>550);
 if(out)await page.screenshot({path:path.join(out,'ginka-portrait-mobile.png')});
 await page.goto(url+'/archives/');
 await page.locator('[data-ginka-mascot] canvas[data-state]').waitFor();
 await page.goto(url+'/ginka/');await selected(track[0].state);
 const verifiedArt=await page.evaluate(async art=>{
  for(let t=0;t<art.length;t+=12)await Promise.all(art.slice(t,t+12).map(async({url,rect})=>{
   const i=new Image();i.src='/ginka-pack/'+url;await i.decode();
   if(i.naturalWidth!==rect[2]||i.naturalHeight!==rect[3])throw Error(url);
  }));
  return art.length;
 },Object.values(pack.layers));
 assert.equal(verifiedArt,Object.keys(pack.layers).length);
 assert.deepEqual(error,[]);
 console.log(JSON.stringify({realAssets:pack.coverage,voiceClipsDecoded:decoded.length,desktop:true,mobile:true,atomicMissingAssetFallback:true}));
}finally{await browser.close();await new Promise(r=>serve.close(r));}
