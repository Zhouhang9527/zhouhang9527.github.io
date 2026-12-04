import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {launchEditorialBrowser} from './launch-editorial-browser.mjs';
const base=process.env.EDITORIAL_TEST_URL||'http://127.0.0.1:4357';
const shots=process.env.EDITORIAL_TEST_SHOTS;
if(shots)await fs.mkdir(shots,{recursive:true});
const still='ginka-still';
const routeLocal=p=>p.route('**/*',r=>new URL(r.request().url()).origin===new URL(base).origin?r.continue():r.abort());
const file=theme=>'ginka-portrait-'+theme+'.webp';
const record=page=>{
 const requests=[];
 page.on('request',r=>{
   if(r.url().includes('/covers/ginka-portrait-')||r.url().includes('/__editorial_portrait__/')||r.resourceType()==='media')requests.push(r.url().split('/').pop());
 });
 return requests;
};
const browser=await launchEditorialBrowser();
try{
 for(const width of [360,390,768,1024,1440,1920,2560])for(const colorScheme of ['light','dark']){
  const p=await browser.newPage({viewport:{width,height:width<490?844:950},colorScheme,reducedMotion:'reduce'});
  await routeLocal(p);const requests=record(p);
  const theme=colorScheme==='light'?'day':'night';
  await p.goto(base+'/');
  const details=p.locator(still+' details'),summary=details.locator('summary');
  const picture=details.getByRole('img',{name:'银花的原作立绘'});
  assert.equal(await details.getAttribute('open'),null);
  assert.deepEqual(requests,[]);
  await summary.focus();await summary.press('Enter');
  await picture.waitFor();
  await p.waitForFunction(name=>performance.getEntriesByType('resource').some(r=>r.name.endsWith(name)),file(theme));
  assert.deepEqual(requests,[file(theme)]);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  if(shots&&[390,1440].includes(width))await p.locator(still).screenshot({path:shots+'/public-'+width+'-'+theme+'.jpg',quality:92});
  await summary.press('Enter');assert.ok(!(await picture.isVisible()));
  await p.close();
 }
 const desktop=await browser.newPage({viewport:{width:1440,height:910},colorScheme:'light'});
 await routeLocal(desktop);const requests=record(desktop);
 await desktop.goto(base+'/');
 await desktop.locator(still+' summary').click();
 await desktop.locator(still+' figure').waitFor();
 await desktop.locator('[data-theme-cycle]').click();
 await desktop.waitForFunction(()=>performance.getEntriesByType('resource').some(r=>r.name.endsWith('ginka-portrait-night.webp')));
 assert.equal(await desktop.locator(still).getAttribute('hidden'),null);
 await desktop.locator('.settings-link').click();
 await desktop.getByRole('checkbox',{name:'隐藏首页银花'}).check();
 assert.equal(await desktop.locator('html').getAttribute('data-portrait-hidden'),'true');
 await desktop.getByRole('link',{name:'首页',exact:true}).click();
 assert.equal(await desktop.locator(still).isVisible(),false);
 await desktop.reload();
 assert.equal(await desktop.locator(still).isVisible(),false);
 await desktop.locator('.settings-link').click();
 const checkbox=desktop.getByRole('checkbox',{name:'隐藏首页银花'});
 assert.equal(await checkbox.isChecked(),true);
 await checkbox.uncheck();
 await desktop.getByRole('link',{name:'首页',exact:true}).click();
 await desktop.locator(still+' summary').click();
 await desktop.locator(still+' figure').waitFor();
 await desktop.locator('.post-entry a').first().click();
 await desktop.locator('[data-reader-body]').waitFor();
 assert.equal(await desktop.locator(still).count(),0);
 assert.ok(requests.every(name=>/^ginka-portrait-(day|night).webp$/.test(name)));
 await desktop.close();

 const plain=await browser.newPage({javaScriptEnabled:false,viewport:{width:390,height:844}});
 await routeLocal(plain);const noJS=record(plain);
 await plain.goto(base+'/');
 assert.deepEqual(noJS,[]);
 assert.equal(await plain.locator(still+' details').getAttribute('open'),null);
 await plain.locator(still+' summary').click();
 await plain.locator(still+' figure').waitFor();
 assert.equal(await plain.locator(still+' .character-image').evaluate(e=>getComputedStyle(e).backgroundImage.includes('ginka-portrait-day.webp')),true);
 await plain.close();
 console.log('Original public stills: both themes, seven widths, keyboard and no-JS disclosure, saved hide preference, no private or audio requests.');
}finally{await browser.close();}
