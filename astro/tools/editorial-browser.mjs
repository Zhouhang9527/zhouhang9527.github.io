import assert from 'node:assert/strict';
import fs from 'node:fs';
import {chromium} from 'playwright';
const base=process.env.EDITORIAL_TEST_URL||'http://127.0.0.1:4356';
const live=process.env.EDITORIAL_TEST_BUILT==='1';
const original=process.env.EDITORIAL_TEST_ORIGINAL==='1';
const folder=process.env.EDITORIAL_TEST_SHOTS??'artifacts';
fs.mkdirSync(folder,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.EDITORIAL_TEST_CHROME,headless:true,args:['--mute-audio','--disable-background-networking']});
try{
 for(const width of [360,390,768,1024,1440,1920,2560]){
  const height=width<=390?844:width===768?940:900;
  const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
  const exceptions=[];page.on('pageerror',e=>exceptions.push(e.message));
  await page.route('**/*',r=>new URL(r.request().url()).origin===new URL(base).origin?r.continue():r.abort());
  const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Horizontal overflow at '+width+' '+page.url());
  const photo=async label=>{if(![390,1440].includes(width))return;await page.evaluate(async()=>await document.fonts.ready);await page.screenshot({path:folder+'/'+(original?'native':'public')+'-'+width+'-'+label+'.jpg',type:'jpeg',quality:90});};
  await page.goto(base+'/');await page.locator('#home-title').waitFor();await fit();
  const first=page.locator('.post-entry h3 a').first();assert.ok((await first.boundingBox()).y<height);
  assert.equal(await page.locator('[data-vn-title]').count(),0);
  let bg=await page.locator('.feature-image').evaluate(e=>getComputedStyle(e).backgroundImage);
  assert.ok(bg.includes(original?'__editorial_private__':'/covers/'));
  await photo('home-day');await page.locator('[data-theme-cycle]').click();await page.locator('html[data-theme=night]').waitFor();
  assert.notEqual(bg,await page.locator('.feature-image').evaluate(e=>getComputedStyle(e).backgroundImage));
  await photo('home-night');await first.click();await page.locator('[data-reader-body]').waitFor();await fit();await photo('article-night');
  assert.equal(await page.locator('html').getAttribute('data-theme'),'night');
  const code=page.locator('.code-block').first();await code.waitFor();
  await code.locator('summary').first().click({position:{x:22,y:12}});assert.equal(await code.locator('details').getAttribute('open'),null);
  await code.locator('summary').first().click({position:{x:22,y:12}});
  await page.locator('[data-pref=wide]').click();await page.locator('html[data-wide=true]').waitFor();await fit();
  await page.locator('[data-pref=focus]').click();assert.equal(await page.locator('.toc').isVisible(),false);
  await page.locator('[data-pref=focus]').click();await page.locator('[data-pref=wide]').click();
  await page.locator('[data-theme-cycle]').click();await page.evaluate(()=>scrollTo(0,0));await photo('article-day');
  for(const route of ['/articles/','/archives/','/categories/','/tags/','/about/','/links/','/settings/','/gallery/','/search/','/404.html']){
   const res=await page.goto(base+route,{waitUntil:'domcontentloaded'});assert.ok(res,'No response for '+route);
   if(route!=='/404.html')assert.equal(res.status(),200,route);
   await page.locator('h1').first().waitFor();await fit();
   if(width===1440&&['/archives/','/settings/','/gallery/'].includes(route))await photo(route.split('/')[1]);
  }
  if(live){await page.goto(base+'/search/?q=attachBaseContext');await page.locator('[data-results] li').first().waitFor({timeout:7000});await photo('search');}
  assert.deepEqual(exceptions,[],String(width));await page.close();console.log('PASS responsive width '+width);
 }
 const req=await browser.newContext({javaScriptEnabled:false});const p=await req.newPage();await p.goto(base+'/');await p.locator('.post-entry a').first().click();await p.locator('[data-reader-body]').waitFor();assert.ok((await p.locator('[data-reader-body]').innerText()).length>100);console.log('PASS article with JavaScript disabled');
}finally{await browser.close();}
