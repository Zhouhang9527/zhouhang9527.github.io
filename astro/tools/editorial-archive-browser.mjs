import assert from 'node:assert/strict';import {chromium} from 'playwright';
const b=await chromium.launch({executablePath:process.env.EDITORIAL_TEST_CHROME,args:['--mute-audio','--disable-background-networking']});
const base=process.env.EDITORIAL_TEST_URL||'http://127.0.0.1:4356';
try{
 for(const width of [390,1440]){
  const p=await b.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
  await p.goto(base+'/archives/');const form=p.locator('[data-archive-filters]');
  await form.waitFor();assert.equal(await p.locator('[data-archive-facet]:visible').count(),15);
  await form.locator('select[name=month]').selectOption('2026-09');assert.equal(await p.locator('[data-archive-facet]:visible').count(),1);
  assert.equal(await p.locator('[data-archive-year-count]:visible').allTextContents().then(t=>t.join()),'1 篇');
  assert.ok(p.url().endsWith('?month=2026-09'));await p.reload();await form.waitFor();assert.equal(await p.locator('[data-archive-facet]:visible').count(),1);
  await form.locator('select[name=tag]').selectOption('t:linux');assert.equal(await p.locator('[data-archive-facet]:visible').count(),0);
  await form.locator('button[type=reset]').click();await p.waitForFunction(()=>!location.search);assert.equal(await p.locator('[data-archive-facet]:visible').count(),15);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  if(process.env.EDITORIAL_ARCHIVE_SHOTS)await p.screenshot({path:process.env.EDITORIAL_ARCHIVE_SHOTS+'/archive-'+width+'.jpg',type:'jpeg',quality:90});
  await p.locator('.archive-links a[href="/archives/2025/"]').click();await p.locator('h1').filter({hasText:'2025'}).waitFor();assert.match(await p.locator('h1').innerText(),/2025/);await p.close();
 }
 const p=await b.newPage({javaScriptEnabled:false});await p.goto(base+'/archives/');assert.equal(await p.locator('[data-archive-facet]:visible').count(),15);assert.equal(await p.locator('.archive-links a').count(),2);
 console.log('PASS archive facets, URL restore, empty state, clear, responsive and no-JS years');
}finally{await b.close();}
