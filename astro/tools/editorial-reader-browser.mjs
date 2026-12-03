import assert from 'node:assert/strict';
import fs from 'node:fs';
import {chromium} from 'playwright';
const base=process.env.EDITORIAL_TEST_URL??'http://127.0.0.1:4356';
const shots=process.env.EDITORIAL_TEST_SHOTS;
const browser=await chromium.launch({headless:true,executablePath:process.env.EDITORIAL_TEST_CHROME,args:['--mute-audio','--disable-background-networking']});
try {
 for(const width of [390,1440]){
  const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce',permissions:['clipboard-read','clipboard-write']});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>new URL(r.request().url()).origin===new URL(base).origin?r.continue():r.abort());
  const path='/2025/11/05/'+encodeURIComponent('[NSSCTF 2025 秋招赛]CodeRunner')+'/';
  await page.goto(base+path);
  const first=page.locator('.code-block').first();await first.waitFor();
  const block=await page.locator('.code-block').all();
  let long;
  for(const candidate of block){
   if(await candidate.locator('pre').evaluate(el=>el.scrollWidth>el.clientWidth+4)){long=candidate;break;}
  }
  const code=long??first;
  const pre=code.locator('pre');
  const original=await pre.locator('code').textContent();
  assert.ok(original?.length);
  if(width===390)assert.ok(long,'Real article contains horizontal code on mobile');
  const wrap=code.getByRole('button',{name:'换行'});
  await wrap.click();assert.equal(await wrap.getAttribute('aria-pressed'),'true');
  assert.ok(await pre.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await code.getByRole('button',{name:'复制',exact:true}).click();
  await code.getByRole('button',{name:'已复制'}).waitFor();
  assert.equal((await page.evaluate(()=>navigator.clipboard.readText())).replace(/\r\n/g,'\n'),original);
  await code.locator('summary').click({position:{x:20,y:15}});await wrap.waitFor({state:'hidden'});
  await code.locator('summary').press('Enter');await wrap.waitFor();
  await code.scrollIntoViewIfNeeded();
  if(shots){fs.mkdirSync(shots,{recursive:true});await page.screenshot({path:shots+'/code-'+width+'.jpg',quality:90});}
  const images=page.locator('a.article-image');assert.ok(await images.count()>3);
  await images.first().scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>document.querySelector('a.article-image img')?.naturalWidth>0);
  await images.first().click();
  const viewer=page.getByRole('dialog',{name:'图片预览'});await viewer.waitFor();
  assert.equal(await viewer.getByRole('button',{name:'上一张'}).isDisabled(),true);
  assert.ok(await viewer.getByRole('link',{name:'打开原图'}).getAttribute('href'));
  const before=await viewer.getByRole('link',{name:'打开原图'}).getAttribute('href');
  await page.keyboard.press('ArrowRight');
  assert.notEqual(await viewer.getByRole('link',{name:'打开原图'}).getAttribute('href'),before);
  await page.waitForFunction(()=>document.querySelector('dialog[open] img')?.naturalWidth>0);
  if(shots)await page.screenshot({path:shots+'/image-'+width+'.jpg',quality:90});
  await page.keyboard.press('Escape');await viewer.waitFor({state:'hidden'});
  assert.ok(await images.first().evaluate(el=>document.activeElement===el),'focus should return to the article');
  const toc=page.locator('.toc a').first();
  const href=await toc.getAttribute('href');
  assert.ok(href);
  const heading=decodeURIComponent(href.slice(1));
  await page.goto(base+path+href);
  assert.ok(await page.evaluate(id=>document.getElementById(id)?.getBoundingClientRect().top<160,heading));
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.deepEqual(errors,[]);
  await page.close();console.log('PASS actual article / clipboard / wrap / image / anchor '+width);
 }
}finally{await browser.close();}