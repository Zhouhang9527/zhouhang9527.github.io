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
   await page.goto(route(legacy.posts['[NSSCTF 2025 秋招赛]CodeRunner'].route));
   const img=page.locator('article img').first();
   await img.scrollIntoViewIfNeeded();
   await page.waitForFunction(()=>document.querySelector('article img')?.naturalWidth>0);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Long article overflow at '+width);
   await page.getByRole('link',{name:'归档',exact:true}).click();
   assert.equal(await page.locator('main ol > li').count(),15);
   await page.close();
 }
 console.log('Verified all legacy URLs over HTTP, actual first and image-heavy posts, 7 widths with no JavaScript, and real 404');
} finally{
 await browser?.close();
 server.kill();
}
