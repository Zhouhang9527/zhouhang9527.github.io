import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {chromium} from 'playwright';

const base = process.env.EDITORIAL_TEST_URL || 'http://127.0.0.1:4357';
const out = process.env.EDITORIAL_TEST_SHOTS || 'artifacts';
const post = '/2025/11/05/' + encodeURIComponent('[NSSCTF 2025 秋招赛]CodeRunner') + '/';
const reports = {};
const browser=await chromium.launch({headless:true,executablePath:process.env.EDITORIAL_TEST_CHROME,args:['--mute-audio','--disable-background-networking']});
await fs.mkdir(out,{recursive:true});
try {
 for (const [label,path] of [['home','/'],['post',post],['search','/search/'],['gallery','/gallery/']]) {
  const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  await page.goto(base+path);
  await page.waitForTimeout(300);
  const summary=await page.evaluate(()=>{
   const all=[...performance.getEntriesByType('navigation'),...performance.getEntriesByType('resource')];
   return {
    count:all.length,
    payload:all.reduce((sum,e)=>sum+e.encodedBodySize,0),
    css:all.filter(e=>new URL(e.name).pathname.endsWith('.css')).map(e=>[new URL(e.name).pathname,e.encodedBodySize]),
    imageRequests:all.filter(e=>e.initiatorType==='img').length,
    requested:all.map(e=>e.name),
   };
  });
  assert.equal(await page.locator('[data-math-styles]').count(),0);
  assert.ok(summary.requested.every(name=>new URL(name).origin===new URL(base).origin),'Unexpected third-party request');
  assert.ok(summary.requested.every(name=>!/(katex|mermaid|pagefind|\/api\/)/i.test(new URL(name).pathname)), 'Optional features should not load on initial view');
  if(label==='post'){
   const images=page.locator('[data-reader-body] img[src]');
   const total=await images.count();
   assert.ok(total>10);
   assert.ok(summary.imageRequests<total,'Images outside the reading area should not all load');
   assert.notEqual(await images.first().getAttribute('loading'),'lazy');
   assert.equal(await images.last().getAttribute('loading'),'lazy');
   assert.ok(await images.last().evaluate(img=>img.width>0&&img.height>0&&!img.complete),'Late illustration should reserve space even before fetching');
   assert.equal(await images.first().evaluate(img=>img.naturalWidth>0),true);
   await page.screenshot({path:out+'/first-screen-390.jpg',type:'jpeg',quality:89});
   const last=images.last();
   await last.scrollIntoViewIfNeeded();
   await page.waitForFunction(()=>[...document.querySelectorAll('[data-reader-body] img[src]')].at(-1)?.naturalWidth>0);
   await last.click();
   await page.getByRole('dialog',{name:'图片预览'}).waitFor();
   const same=await last.evaluate(img=>img.src);
   assert.equal(await page.getByRole('link',{name:'打开原图'}).getAttribute('href'),same);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  }
  delete summary.requested;
  reports[label]=summary;
  await page.close();
 }
 const plain=await browser.newPage({javaScriptEnabled:false});
 await plain.goto(base+post);
 const img=plain.locator('[data-reader-body] img[src]').first();
 assert.ok(await img.isVisible());
 assert.ok(await img.getAttribute('width'));
 assert.equal(await plain.locator('[data-math-styles]').count(),0);
 await fs.writeFile(out+'/optimized.json',JSON.stringify(reports,null,2));
 console.log(JSON.stringify(reports));
} finally { await browser.close(); }
