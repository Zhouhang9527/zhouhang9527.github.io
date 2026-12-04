import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {setTimeout as delay} from 'node:timers/promises';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';

const dist = path.resolve('dist');
const oldScript = process.env.EDITORIAL_TEST_LEGACY_SW
 ? await fs.readFile(process.env.EDITORIAL_TEST_LEGACY_SW)
 : Buffer.from(`
self.addEventListener('install', e => e.waitUntil(self.skipWaiting()));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
 if(e.request.mode !== 'navigate') return;
 e.respondWith(fetch(e.request).then(async response => response.status >= 500
   ? await (await caches.open('ginka-runtime-v5')).match(e.request) || response
   : response));
});`);
const legacyHtml = '<!doctype html><meta charset=utf-8><h1>Legacy cached homepage</h1>';
const missing = await fs.readFile(path.join(dist,'404.html'));
const mime = {'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript',
 '.css':'text/css','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png'};
let phase = 'old', failure = false, pending = 0, swRequests = 0;
const server = createServer(async (req,res) => {
 const send = (status,mime,body,cache='no-store') => {
  res.writeHead(status,{'Content-Type':mime,'Cache-Control':cache});
  res.end(body);
 };
 try {
  const url = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  if(url==='/sw.js') {
   swRequests++;
   if (phase==='old') return send(200,mime['.js'],oldScript,'no-cache');
   if (phase==='missing-worker') return send(404,mime['.html'],missing);
  }
  if(phase==='old') return send(200,mime['.html'],url==='/'?legacyHtml:'{}');
  if(failure && url==='/') return send(503,mime['.html'],'<h1>Temporarily unavailable</h1>');
  const file = path.resolve(dist,'.'+url+(url.endsWith('/')?'index.html':''));
  if(!file.startsWith(dist+path.sep)) return send(404,mime['.html'],missing);
  try {
   const body = await fs.readFile(file);
   return send(200,mime[path.extname(file)] || 'application/octet-stream',body);
  } catch {
   return send(404,mime['.html'],missing);
  }
 } catch {
  return send(400,'text/plain','Invalid path');
 }
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base = 'http://127.0.0.1:'+server.address().port;
const folder = process.env.EDITORIAL_TEST_SHOTS;
let browser;
try {
 browser=await chromium.launch({headless:true,executablePath:process.env.EDITORIAL_TEST_CHROME,
  args:['--mute-audio','--disable-background-networking']});
 async function legacyPage(){
  const context=await browser.newContext({viewport:{width:390,height:844},colorScheme:'light'});
  const page=await context.newPage();
  await page.goto(base);
  await page.evaluate(async cached=>{
   await navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'});
   await navigator.serviceWorker.ready;
   const old=await caches.open('ginka-runtime-v5');
   await old.put('/',new Response(cached,{headers:{'Content-Type':'text/html'}}));
   await caches.open('ginka-shell-v3');
   await caches.open('ginka-runtime-custom');
   await (await caches.open('unrelated-cache')).put('/keep.txt',new Response('not removed'));
   localStorage.setItem('ginka.editorial.theme','night');
  },legacyHtml);
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  return {context,page};
 }
 const baseline=await legacyPage();
 const before=baseline.page;
 phase='missing-worker';
 const missingWorkerFailed=await before.evaluate(async()=>{
  try {await (await navigator.serviceWorker.getRegistration()).update(); return false;}
  catch{return true;}
 });
 assert.equal(missingWorkerFailed,true);
 assert.ok(await before.evaluate(()=>!!navigator.serviceWorker.controller));
 failure=true;
 await before.reload();
 assert.equal(await before.locator('h1').textContent(),'Legacy cached homepage');
 console.log('Absent replacement: existing registration still serves the legacy cache after update 404.');
 await baseline.context.close();
 phase='old';
 failure=false;
 const {page}=await legacyPage();
 phase='new';
 failure=true;
 pending=swRequests;
 await page.evaluate(async()=>{await (await navigator.serviceWorker.getRegistration()).update();});
 const until=Date.now()+10000;
 let state;
 do {
  state=await page.evaluate(async()=>({
   registered:!!(await navigator.serviceWorker.getRegistration()),
   cacheNames:(await caches.keys()).sort(),
  }));
  if(!state.registered&&!state.cacheNames.includes('ginka-runtime-v5')) break;
  await delay(100);
 } while(Date.now()<until);
 assert.equal(state.registered,false,JSON.stringify(state));
 assert.ok(swRequests>pending);
 assert.deepEqual(await page.evaluate(async()=>(await caches.keys()).sort()),['ginka-runtime-custom','unrelated-cache']);
 assert.equal(await page.evaluate(async()=>await (await caches.match('/keep.txt')).text()),'not removed');
 assert.equal(await page.evaluate(()=>localStorage.getItem('ginka.editorial.theme')),'night');
 const out=await page.reload();
 assert.equal(out.status(),503,'Retired worker must not return the old cached homepage');
 failure=false;
 const good=await page.reload();
 assert.equal(good.status(),200);
 await page.locator('#home-title').waitFor();
 assert.equal(await page.evaluate(()=>navigator.serviceWorker.controller),null);
 assert.equal(await page.locator('html').getAttribute('data-theme'),'night');
 assert.equal((await page.goto(base+'/ginka-migration-404/')).status(),404);
 assert.equal(await page.locator('meta[name=robots]').getAttribute('content'),'noindex');
 const fresh=await browser.newPage({viewport:{width:1440,height:900},colorScheme:'light'});
 pending=swRequests;
 await fresh.goto(base);
 await fresh.locator('#home-title').waitFor();
 assert.equal((await fresh.evaluate(()=>navigator.serviceWorker.getRegistrations())).length,0);
 assert.equal(swRequests,pending,'Fresh visitors must not load the retired script');
 if(folder){
  await fs.mkdir(folder,{recursive:true});
  await page.screenshot({path:path.join(folder,'retired-404-mobile.png')});
  await fresh.screenshot({path:path.join(folder,'fresh-home.png')});
 }
 console.log('Replacement: old registration and versioned caches removed; unrelated cache, preferences, 503/404 and clean new visitor verified.');
} finally {
 await browser?.close();
 await new Promise(resolve=>server.close(resolve));
}
