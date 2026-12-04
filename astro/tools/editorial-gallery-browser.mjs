import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {chromium} from 'playwright';

const publicUrl=process.env.EDITORIAL_TEST_PUBLIC_URL??'http://127.0.0.1:4357';
const privateUrl=process.env.EDITORIAL_TEST_PRIVATE_URL;
const shots=process.env.EDITORIAL_TEST_SHOTS;
const browser=await chromium.launch({headless:true,executablePath:process.env.EDITORIAL_TEST_CHROME,args:['--mute-audio','--disable-background-networking']});
try{
 for(const [base,native] of [[publicUrl,false],...(privateUrl?[[privateUrl,true]]:[])]){
  for(const width of [360,390,768,1024,1440,1920,2560])for(const colorScheme of ([390,1440].includes(width)?['light','dark']:['light'])){
   const context=await browser.newContext({viewport:{width,height:width<=390?780:900},colorScheme,hasTouch:width<=390,reducedMotion:'reduce'});
   const page=await context.newPage(), errors=[];
   page.on('pageerror',err=>errors.push(err.message));
   await page.route('**/*',r=>new URL(r.request().url()).origin===new URL(base).origin?r.continue():r.abort());
   const response=await page.goto(base+'/gallery/');
   assert.equal(response?.status(),200);
   const groups=page.locator('[data-gallery-set]');
   await groups.first().waitFor();assert.equal(await groups.count(),2);
   const selected=groups.first(), day=selected.locator('[data-gallery-image=day]'), night=selected.locator('[data-gallery-image=night]');
   assert.equal(await day.getAttribute('href'),'/covers/ginka-island-day.webp');
   assert.equal(await groups.nth(1).locator('[data-gallery-image=night]').getAttribute('href'),'/covers/ginka-torii-night.webp');
   assert.equal(await page.locator('[data-gallery-original-art]').count(),3);
   assert.ok(!(await page.content()).includes('/covers/shore-'));
   const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await fit();
   const dialog=page.getByRole('dialog');
   assert.equal(await dialog.isVisible(),false);
   const photo=async label=>{
    if(!shots||![390,1440].includes(width))return;
    fs.mkdirSync(shots,{recursive:true});
    await page.screenshot({path:path.join(shots,(native?'native':'public')+'-'+width+'-'+colorScheme+'-'+label+'.jpg'),quality:90});
   };
   await page.waitForFunction(()=>[...document.querySelectorAll('[data-gallery-set]:first-of-type img')].every(i=>i.complete&&i.naturalWidth>0));
   await photo('collection');
   if(width<=390)await day.tap();else{await day.focus();await day.press('Enter');}
   await dialog.waitFor();
   const stage=dialog.locator('.gallery-stage');
   assert.equal(await stage.getAttribute('data-mode'),'day');
   await page.keyboard.press('ArrowRight');
   assert.equal(await stage.getAttribute('data-mode'),'night');
   assert.equal(await dialog.getByRole('link',{name:'打开原图'}).getAttribute('href'),base+(await night.getAttribute('href')));
   await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
   assert.ok(await day.evaluate(e=>document.activeElement===e));
   const compare=selected.getByRole('button',{name:'对照昼夜'});
   await compare.click();await dialog.waitFor();
   assert.equal(await stage.getAttribute('data-mode'),'compare');
   await page.waitForFunction(()=>[...document.querySelectorAll('.gallery-stage img')].every(i=>i.complete&&i.naturalWidth>0));
   const slider=dialog.getByRole('slider');
   await slider.focus();await slider.press('ArrowRight');
   assert.equal(await slider.inputValue(),'51');
   assert.equal(await stage.evaluate(el=>el.style.getPropertyValue('--gallery-split')),'51%');
   if(width<=390){
    const box=await slider.boundingBox();
    await page.touchscreen.tap(box.x+box.width*.77,box.y+box.height/2);
    assert.ok(Number(await slider.inputValue())>60);
   }
   await photo('compare');
   await dialog.getByRole('button',{name:'铺满窗口'}).click();
   assert.equal(await dialog.evaluate(d=>Math.round(d.getBoundingClientRect().width)),width);
   const aspect=await stage.evaluate(el=>{const r=el.getBoundingClientRect();return r.width/r.height;});
   assert.ok(Math.abs(aspect-(16/9))<.03,'split canvas must match the picture');
   await fit();await photo('window');
   await dialog.getByRole('button',{name:'退出铺满'}).click();
   await dialog.getByRole('button',{name:'关闭'}).click();await dialog.waitFor({state:'hidden'});
   assert.ok(await compare.evaluate(e=>document.activeElement===e));
   if([390,1440].includes(width)){
    for(const [id,title,ratio] of [['torii','海上鸟居',16/9]]){
     await page.locator('.gallery-contents a[href="#plate-'+id+'"]').click();
     assert.equal(new URL(page.url()).hash,'#plate-'+id);
     await page.locator('#plate-'+id+' [data-gallery-compare]').click();
     await dialog.waitFor();
     assert.equal(await dialog.locator('h2').textContent(),title);
     await page.waitForFunction(()=>[...document.querySelectorAll('.gallery-stage img')].every(i=>i.complete&&i.naturalWidth>0));
     const r=await stage.evaluate(el=>{const box=el.getBoundingClientRect();return box.width/box.height;});
     assert.ok(Math.abs(r-ratio)<.03);
     await photo(id+'-compare');
     await dialog.getByRole('button',{name:'关闭'}).click();
     await dialog.waitFor({state:'hidden'});
    }
   }
   if([390,1440].includes(width)){
    const cg=page.locator('#plate-title a[data-gallery-original-art]');
    await page.locator('.gallery-contents a[href="#plate-title"]').click();
    await cg.locator('img').scrollIntoViewIfNeeded();
    await page.waitForFunction(()=>document.querySelector('#plate-title img')?.naturalWidth>0);
    await photo('title');
    await cg.focus();await cg.press('Enter');await page.waitForURL('**/covers/ginka-title.webp');
    assert.equal((await page.request.get(page.url())).status(),200);
   }
   assert.deepEqual(errors,[]);
   await context.close();console.log('PASS gallery '+(native?'native':'public')+' '+width+' '+colorScheme);
  }
  const noJS=await browser.newContext({javaScriptEnabled:false});
  const page=await noJS.newPage();await page.goto(base+'/gallery/');
  assert.ok(await page.locator('[data-gallery-image]').first().isVisible());
  assert.equal(await page.locator('[data-gallery-compare]').first().isVisible(),false);
  for(const asset of await page.locator('[data-gallery-image]').evaluateAll(links=>links.map(el=>el.getAttribute('href')))){
   assert.equal((await page.request.get(base+asset)).status(),200);
  }
  assert.ok(!(await page.content()).includes('__editorial_private__'));
  if(native){
   const res=await page.request.get(base+'/__editorial_private__/day.webp',{headers:{Origin:'https://example.invalid','Sec-Fetch-Site':'cross-site'}});
   assert.equal(res.status(),403);
  }else{assert.equal((await page.request.get(base+'/__editorial_private__/day.webp')).status(),404);}
  await noJS.close();
 }
}finally{await browser.close();}