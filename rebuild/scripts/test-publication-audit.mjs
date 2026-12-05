import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {verifyReader,verifyMusic,verifyMusicRestoreIsolation,verifyStaleMusicRetry} from './verify-live-interactions.mjs';

const origin=new URL(process.argv[2]).origin;
const inventory=JSON.parse(await readFile(new URL('../../site-source/pages.json',import.meta.url),'utf8'));
const urls=inventory.map(x=>'/'+x.output.replace(/index\.html$/,'').split('/').map(encodeURIComponent).join('/'));
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--mute-audio']});
try{
 const go=async(page,path)=>assert.equal((await page.goto(origin+path,{waitUntil:'load'})).status(),200,path);
 const local=page=>page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const matrix=[];
 for(const width of [360,1440])for(let slot=0;slot<2;slot++)matrix.push((async()=>{
  const page=await browser.newPage({viewport:{width,height:850},serviceWorkers:'block',reducedMotion:'reduce'});
  await local(page);
  try{
   for(const path of urls.filter((_,i)=>i%2===slot)){
    await go(page,path);
    await page.evaluate(()=>document.fonts.ready.then(()=>true));
    const faults=await page.evaluate(()=>{
     const ids=[...document.querySelectorAll('[id]')].map(el=>el.id);
     const style=[...document.querySelectorAll('link[rel=stylesheet]')].map(el=>el.href);
     const r=document.documentElement;
     return [r.scrollWidth>innerWidth+1,ids.length!==new Set(ids).size,style.length!==new Set(style).size,!document.title.trim(),Boolean(document.querySelector('#atri-live2d-widget'))];
    });
    assert.deepEqual(faults,[false,false,false,false,false],width+' '+path+' [overflow, IDs, styles, title, retired widget]');
   }
  }finally{await page.close();}
 })());
 await Promise.all(matrix);
 console.log(urls.length+' routes per viewport: unique IDs/styles, titles and no horizontal overflow');
 for(const width of [360,768,1440]){
  const page=await browser.newPage({viewport:{width,height:850},deviceScaleFactor:width===360?2:1,serviceWorkers:'block',reducedMotion:'reduce'});
  await local(page);
  const req=[];
  page.on('request',r=>{const u=new URL(r.url());if(u.origin===origin)req.push(u.pathname)});
  await go(page,'/');
  await page.locator('img.journal-hero-art').evaluate(img=>img.decode());
  assert.equal(req.filter(s=>s.includes('hero-silver')).length,1,width+' width should fetch a single cover variant');
  assert.equal(req.filter(s=>s==='/search.xml'||s.includes('/voice/')).length,0,'Interaction-only payloads loaded eagerly');
  await page.keyboard.press('Control+k');
  const field=page.locator('.search-input'),matches=page.locator('.search-result-title');
  const dialog=page.locator('.search-popup');
  await page.locator('.journal-search-suggestions').waitFor();
  const empty=await dialog.boundingBox();
  assert.ok(empty.height<250,'empty search should not fill the viewport: '+empty.height);
  await field.fill('Android');
  await field.dispatchEvent('compositionstart');
  await field.fill('notpresentdraft');
  await field.press('Enter');
  assert.equal(new URL(page.url()).pathname,'/');
  await field.fill('Android');
  await field.dispatchEvent('compositionend');
  await matches.first().waitFor();
  const small=await dialog.boundingBox();
  assert.ok(small.y>=0&&small.height<(width<500?500:460),'few results should use a compact dialog: '+small.height);
  assert.equal(await page.locator('.search-result-list > li').evaluateAll(rows=>rows.every(row=>row.querySelectorAll('.search-result').length<=1)),true);
  assert.equal(await page.locator('mark.search-keyword').first().evaluate(el=>getComputedStyle(el).borderBottomWidth),'0px');
  await field.fill('reverse');
  await page.waitForFunction(()=>document.querySelectorAll('.search-result-title').length>3);
  assert.ok(await dialog.evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight),'many results must remain inside the viewport');
  const results=dialog.locator('.search-result-container');
  assert.ok(await results.evaluate(el=>el.scrollHeight>el.clientHeight),'long results should scroll inside the dialog');
  await field.fill('Android');
  await page.waitForFunction(()=>document.querySelectorAll('.search-result-title').length===2);
  await field.press('ArrowDown');assert.ok(await matches.first().evaluate(a=>a===document.activeElement));
  await page.keyboard.press('ArrowUp');assert.ok(await field.evaluate(el=>el===document.activeElement));
  await page.keyboard.press('Escape');assert.equal(await page.locator('body.search-active').count(),0);
  await page.locator('.popup-trigger:visible').first().focus();
  await page.keyboard.press('Control+k');
  await field.fill('\u865a\u62df\u5730\u5740');await field.press('Enter');
  await page.waitForURL('**/va-to-pa-walk/?highlight=*');
  assert.equal(await page.locator('body.search-active').count(),0);
  await page.close();
 }
 const special=urls.find(x=>x.includes('CodeRunner'));
 await verifyReader(browser,origin,special);
 await verifyMusic(browser,origin);
 await verifyMusicRestoreIsolation(browser,origin);
 await verifyStaleMusicRetry(browser,origin);
 console.log('Responsive single cover request, Chinese and English keyboard search, no-JS reader, clipboard, and continuous player verified');
}finally{await browser.close();}
