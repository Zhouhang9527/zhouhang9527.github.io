import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';

const base = process.env.EDITORIAL_TEST_URL || 'http://127.0.0.1:4357';
const folder = process.env.EDITORIAL_TEST_SHOTS;
const browser = await chromium.launch({headless:true,executablePath:process.env.EDITORIAL_TEST_CHROME,
 args:['--mute-audio','--disable-background-networking']});
if(folder) await fs.mkdir(folder,{recursive:true});
const missing = '/ginka-404-verification/';
try {
 for(const width of [320,390,768,1440,2560]){
  for(const colorScheme of ['light','dark']){
   const page=await browser.newPage({viewport:{width,height:width<700?844:900},colorScheme,reducedMotion:'reduce'});
   const assets=[];
   page.on('request',req=>{if(req.url().includes('/covers/')) assets.push(req.url().split('/').pop());});
   const result=await page.goto(base+missing);
   assert.equal(result.status(),404);
   assert.equal(await page.locator('meta[name=robots]').getAttribute('content'),'noindex');
   assert.equal(await page.locator('link[rel=canonical]').count(),0);
   await page.locator('#lost-title').waitFor();
   const art=page.locator('.lost-art');
   const artwork=await art.evaluate(el=>getComputedStyle(el).backgroundImage);
   const theme=colorScheme==='light'?'day':'night';
   assert.ok(artwork.includes('/covers/'+theme+'.svg'));
   assert.deepEqual(assets,[theme+'.svg']);
   const fit=await page.evaluate(()=>({
    width:document.documentElement.scrollWidth<=innerWidth,
    bottom:document.querySelector('.site-footer').getBoundingClientRect().bottom>=innerHeight-1,
   }));
   assert.deepEqual(fit,{width:true,bottom:true});
   if(folder&&[390,1440].includes(width)) await page.screenshot({
    path:path.join(folder,'404-'+width+'-'+theme+'.png'),fullPage:true
   });
   const input=page.locator('#lost-query');
   await input.focus();
   await page.keyboard.press('Tab');
   const submit=page.locator('form[role=search] button');
   assert.equal(await submit.evaluate(el=>el===document.activeElement),true);
   if([390,1440].includes(width)){
    await input.fill('反调试');
    await input.press('Enter');
    await page.waitForURL(url=>url.pathname==='/search/'&&url.searchParams.get('q')==='反调试');
    const first=page.locator('[data-results] li').first();
    await first.waitFor({timeout:12000});
    assert.equal(await first.locator('a').count()>0,true);
    await page.goBack();
    assert.equal(new URL(page.url()).pathname,missing);
    await page.locator('.lost-links a[href="/archives/"]').click();
    await page.waitForURL('**/archives/');
   }
   await page.close();
  }
 }
 const nojs=await browser.newPage({javaScriptEnabled:false,viewport:{width:390,height:844}});
 assert.equal((await nojs.goto(base+missing)).status(),404);
 assert.equal(await nojs.locator('.lost-search').isVisible(),false);
 await nojs.locator('.lost-links a[href="/"]').click();
 await nojs.locator('#home-title').waitFor();
 assert.equal(new URL(nojs.url()).pathname,'/');
 const forced=await browser.newPage({forcedColors:'active'});
 await forced.goto(base+missing);
 assert.equal(await forced.locator('.lost-art').isVisible(),false);
 assert.equal(await forced.locator('#lost-query').isVisible(),true);
 console.log('True 404, both scenes at 5 widths, keyboard, CJK search, archives, no-JS and forced colors passed.');
} finally { await browser.close(); }
