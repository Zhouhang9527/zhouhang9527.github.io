import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {chromium} from 'playwright';
import legacy from '../data/legacy.json' with {type:'json'};

const gate=createServer();
await new Promise(resolve=>gate.listen(0,'127.0.0.1',resolve));
const {port}=gate.address();
await new Promise(resolve=>gate.close(resolve));
const base='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['node_modules/astro/bin/astro.mjs','preview','--host','127.0.0.1','--port',String(port)],{windowsHide:true,stdio:['ignore','pipe','pipe']});
let browser;
let previewLog='';
for(const pipe of [server.stdout,server.stderr])pipe.on('data',chunk=>{previewLog=(previewLog+chunk).slice(-3000);});
const shots=process.env.GINKA_REBUILD_SHOTS;
if(shots)await fs.mkdir(shots,{recursive:true});
const target=legacy.posts['[NSSCTF 2025 秋招赛]CodeRunner'].route;
const oldAnchor='第三步：IL2CPP-反编译';
const route=rel=>base+'/'+rel.split('/').map(encodeURIComponent).join('/');
try {
 let status;
 for(let i=0;i<80;i++){
   if(server.exitCode!==null)throw new Error('Preview exited: '+previewLog);
   try{status=(await fetch(base)).status;}catch{}
   if(status===200)break;
   await new Promise(resolve=>setTimeout(resolve,125));
 }
 assert.equal(status,200,'Preview failed to start');
 for(const path of legacy.routes)assert.equal((await fetch(route(path))).status,200,path);
 assert.equal((await fetch(base+'/not-a-real-article/')).status,404);
 browser=await chromium.launch({executablePath:process.env.EDITORIAL_TEST_CHROME,headless:true,args:['--mute-audio','--disable-background-networking']});
 for(const width of [360,390,430,768,1024,1440,1920])for(const colorScheme of ([390,1440].includes(width)?['light','dark']:[width<500?'dark':'light'])){
   const page=await browser.newPage({javaScriptEnabled:false,viewport:{width,height:850},colorScheme});
   await page.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
   const art=[];
   page.on('request',req=>{if(req.url().startsWith(base+'/art/'))art.push(req.url().split('/').pop());});
   await page.goto(base+'/');
   const imgHome=page.locator('.island img');
   assert.ok(await imgHome.evaluate(img=>img.decode().then(()=>img.naturalWidth>=800)));
   const expected=colorScheme==='dark'?'night':'day';
   assert.deepEqual(art,['ginka-island-'+expected+'-small.webp']);
   const first=await page.locator('.recent li a').first().boundingBox();
   assert.ok(first.y<450,'First article visually buried '+width);
   if(shots&&[390,1440].includes(width)){
     const prefix=path.join(shots,'implemented-'+width+'-'+colorScheme);
     await page.screenshot({path:prefix+'.jpg',quality:90});
     await page.screenshot({path:prefix+'-full.jpg',fullPage:true,quality:85});
   }
   assert.equal(await page.locator('main ol > li').count(),10);
   await page.locator('main ol > li a').first().click();
   await page.locator('main article h1').waitFor();
   assert.ok(await page.locator('pre').count(),'Real first article lost code');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Article overflow at '+width);
   await page.goto(route(target));
   const toc=width>=1024?page.locator('.reader-sidebar'):page.locator('.reader-mobile-toc');
   assert.equal(await toc.isVisible(),true);
   if(width<1024){
     assert.equal(await toc.getAttribute('open'),null);
     await toc.locator('summary').press('Enter');
     assert.notEqual(await toc.getAttribute('open'),null);
   }
   await toc.locator('a[href="#'+encodeURIComponent(oldAnchor)+'"]').click();
   assert.equal(decodeURIComponent(new URL(page.url()).hash.slice(1)),oldAnchor);
   assert.ok(await page.evaluate(id=>Boolean(document.getElementById(id)?.matches(':target')),oldAnchor));
   if(width<1024)await toc.locator('summary').click();
   const img=page.locator('article img').first();
   assert.ok(Number(await img.getAttribute('width'))>0&&Number(await img.getAttribute('height'))>0);
   assert.equal(await page.locator('article img').last().getAttribute('loading'),'lazy');
   await img.scrollIntoViewIfNeeded();
   await page.waitForFunction(()=>document.querySelector('article img')?.naturalWidth>0);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Long article overflow at '+width);
   if(shots&&[390,1440].includes(width)){
     await page.evaluate(()=>scrollTo(0,0));
     const prefix=path.join(shots,(process.env.GINKA_READER_PHASE||'reader')+'-'+width+'-'+colorScheme);
     await page.screenshot({path:prefix+'.jpg',quality:90});
   }
   await page.getByRole('link',{name:'归档',exact:true}).click();
   assert.equal(await page.locator('main ol > li').count(),15);
   await page.close();
 }
 for(const [width,colorScheme] of [[390,'dark'],[1440,'light']]){
   const page=await browser.newPage({viewport:{width,height:900},colorScheme});
   await page.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
   await page.addInitScript(()=>{
     Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.testCopied=text;}}});
   });
   await page.goto(route(target));
   const bars=page.locator('.code-tools');
   await bars.first().waitFor();
   const choice=await page.locator('[data-reader-body] pre').evaluateAll(list=>list.findIndex(p=>p.scrollWidth>p.clientWidth+3));
   const index=choice>=0?choice:0;
   if(width===390)assert.ok(choice>=0,'A long line should use its own horizontal scroll');
   const bar=bars.nth(index);
   const pre=page.locator('[data-reader-body] pre').nth(index);
   const button=bar.getByRole('button',{name:'换行'});
   await button.click();
   assert.equal(await button.getAttribute('aria-pressed'),'true');
   assert.equal(await pre.evaluate(p=>getComputedStyle(p).whiteSpace),'pre-wrap');
   assert.ok(await pre.evaluate(p=>p.scrollWidth<=p.clientWidth+2));
   await button.click();
   assert.equal(await button.getAttribute('aria-pressed'),'false');
   const expected=await pre.locator('code').textContent();
   await bar.getByRole('button',{name:'复制'}).click();
   assert.equal(await page.evaluate(()=>window.testCopied),expected);
   await bar.getByText('已复制').waitFor();
   if(shots){
     await page.evaluate(()=>scrollTo(0,0));
     await page.screenshot({path:path.join(shots,'enhanced-'+width+'-'+colorScheme+'.jpg'),quality:90});
     await bar.evaluate(el=>el.scrollIntoView({block:'start'}));
     await page.screenshot({path:path.join(shots,'code-'+width+'-'+colorScheme+'.jpg'),quality:90});
   }
   await page.close();
 }
 console.log('Verified all legacy URLs over HTTP, actual first and image-heavy posts, 7 widths without JS, exact old anchors, native mobile contents, code wrap/copy, and real 404');
} finally{
 await browser?.close();
 server.kill();
}
