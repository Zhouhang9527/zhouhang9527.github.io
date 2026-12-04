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
   const imgHome=page.locator('.cover-art');
   assert.ok(await imgHome.evaluate(img=>img.decode().then(()=>img.naturalWidth>0)));
   const candidates=art.filter(name=>name.startsWith('hero-silver-'));
   assert.equal(candidates.length,1,'One responsive hero source per viewport');
   assert.ok(await page.getByRole('heading',{name:/逆向工程.*与二进制安全/}).isVisible());
   const first=await page.locator('.recent li h3').first().boundingBox();
   assert.ok(first.y<(width<=640?925:1020),'First article visually buried '+width);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Homepage overflow at '+width);
   if(shots&&[390,1440].includes(width)){
     const prefix=path.join(shots,'implemented-'+width+'-'+colorScheme);
     await page.screenshot({path:prefix+'.jpg',quality:90});
     await page.screenshot({path:prefix+'-full.jpg',fullPage:true,quality:85});
   }
   await page.getByRole('link',{name:'开始阅读'}).click();
   assert.equal(new URL(page.url()).hash,'#latest');
   await page.evaluate(()=>scrollTo(0,0));
   if(width<=640){
     const more=page.locator('.mobile-more');
     await more.locator('summary').press('Enter');
     assert.ok(await more.getByRole('link',{name:'友链'}).isVisible());
     await more.locator('summary').press('Enter');
   }
   assert.equal(await page.locator('main ol > li').count(),10);
   assert.equal(await page.locator('.recent li h3 a').evaluateAll(elements=>new Set(elements.map(a=>a.pathname)).size),10);
   assert.equal(await page.locator('.pager a[rel=next]').getAttribute('href'),'/page/2/');
   await page.locator('.recent li h3 a').first().click();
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
 for(const [slug,artName] of [['about','sunset'],['links','reunion']])for(const width of [360,390,1440]){
   const page=await browser.newPage({javaScriptEnabled:false,viewport:{width,height:850}});
   await page.goto(base+'/'+slug+'/');
   assert.ok(await page.locator('.page-cover h1').isVisible());
   assert.ok(await page.locator('.page-cover img').evaluate((img,stem)=>img.decode().then(()=>img.currentSrc.includes('/'+stem+'-')),artName));
   const content=page.locator('.page-content');
   assert.equal(await content.locator('a[href^="mailto:"]').count(),1,'One contiguous contact link');
   const links=slug==='about'?content.locator('a[href="https://github.com/Zhouhang9527"]'):content.locator('a[href="https://www.nssctf.cn/"]');
   assert.ok(await links.isVisible());
   if(slug==='links'){
     assert.equal(await content.locator('table tbody tr').count(),4);
     assert.equal(await content.locator('a[href$="images/avatar.jpg"]').count(),1);
     assert.equal((await page.request.get(base+'/images/nssctf.ico')).status(),200);
   }
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),slug+' overflow at '+width);
   if(shots&&width!==360)await page.screenshot({path:path.join(shots,slug+'-'+width+'.jpg'),quality:90});
   await page.close();
 }
 for(const width of [390,1440])for(const colorScheme of ['light','dark']){
   const page=await browser.newPage({viewport:{width,height:850},colorScheme});
   await page.goto(base+'/archives/');
   const timeline=page.locator('.timeline');
   assert.equal(await timeline.locator('li a').count(),15);
   assert.deepEqual(await timeline.locator('h2').evaluateAll(x=>x.map(el=>el.id)),['archive-2026','archive-2025']);
   if(shots)await page.screenshot({path:path.join(shots,'archives-'+width+'-'+colorScheme+'.jpg'),quality:90});
   await page.locator('.collection-years [href="#archive-2025"]').click();
   assert.equal(new URL(page.url()).hash,'#archive-2025');
   await page.locator('.collection-nav [href="/tags/"]').click();
   const grid=page.locator('.topic-grid');
   const filter=page.getByRole('searchbox');
   await filter.waitFor();
   assert.equal(await grid.locator('a:visible').count(),32);
   assert.deepEqual(await grid.locator('a h2').evaluateAll(x=>x.slice(0,4).map(el=>el.textContent)),['AES','Android','Base64','CTF']);
   if(shots)await page.screenshot({path:path.join(shots,'tags-'+width+'-'+colorScheme+'.jpg'),quality:90});
   await filter.fill('android');
   assert.equal(await grid.locator('a:visible').count(),1);
   await filter.fill('zzyyxx');
   assert.ok(await page.locator('[data-topic-empty]').isVisible());
   await page.locator('[data-topic-controls] button').click();
   await filter.fill('\u53cd\u8c03\u8bd5');
   assert.equal(await grid.locator('a:visible').count(),2);
   await filter.fill('android');
   await grid.locator('a:visible').click();
   assert.ok(page.url().endsWith('/tags/android/'));
   assert.equal(await timeline.locator('li a').count(),2);
   await page.locator('.collection-nav [href="/categories/"]').click();
   if(shots&&colorScheme==='light')await page.screenshot({path:path.join(shots,'categories-'+width+'.jpg'),quality:90});
   await grid.locator('a').click();
   assert.equal(await timeline.locator('li a').count(),10);
   await page.locator('a[rel="next"]').click();
   assert.equal(await timeline.locator('li a').count(),5);
   await page.locator('a[rel="prev"]').click();
   assert.equal(await timeline.locator('li a').count(),10);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await page.close();
 }
 const staticTopics=await browser.newPage({javaScriptEnabled:false,viewport:{width:360,height:800}});
 await staticTopics.goto(base+'/tags/');
 assert.equal(await staticTopics.locator('.topic-grid a:visible').count(),32);
 assert.equal(await staticTopics.locator('[data-topic-controls]').isVisible(),false);
 await staticTopics.close();
 const search=await browser.newPage({viewport:{width:390,height:850},colorScheme:'light'});
 const indexed=[];
 search.on('request',req=>{if(req.url().includes('/pagefind/'))indexed.push(req.url());});
 await search.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
 await search.goto(base+'/');
 assert.deepEqual(indexed,[]);
 await search.getByRole('link',{name:'搜索',exact:true}).click();
 await search.waitForURL('**/search/');
 const field=search.getByRole('searchbox');
 await field.waitFor();
 assert.deepEqual(indexed,[]);
 await field.fill('反调试');
 const matches=search.locator('[data-search-results] li');
 await matches.first().waitFor();
 assert.ok(await matches.count()>0);
 assert.ok(await matches.locator('mark').count()>0);
 assert.ok(await matches.locator('small').count()>0);
 assert.equal(new URL(search.url()).searchParams.get('q'),'反调试');
 await field.press('ArrowDown');
 assert.equal(await matches.first().locator('a').evaluate(a=>a===document.activeElement),true);
 await search.keyboard.press('ArrowUp');
 assert.equal(await field.evaluate(el=>el===document.activeElement),true);
 if(shots)await search.screenshot({path:path.join(shots,'search-390-light.jpg'),quality:90});
 await field.fill('CodeRunner');
 await search.waitForFunction(()=>[...document.querySelectorAll('[data-search-results] mark')].some(mark=>mark.textContent.toLowerCase()==='coderunner'));
 await field.press('ArrowDown');await search.keyboard.press('Enter');
 await search.locator('article h1').waitFor();
 await search.goBack();
 assert.equal(new URL(search.url()).searchParams.get('q'),'CodeRunner');
 await search.locator('[data-search-results] li').first().waitFor();
 await field.dispatchEvent('compositionstart',{data:'unmatched'});
 await field.fill('"qxvpkjwnrfzbzz"');
 await search.waitForTimeout(220);
 assert.equal(new URL(search.url()).searchParams.get('q'),'CodeRunner');
 await field.dispatchEvent('compositionend',{data:'"qxvpkjwnrfzbzz"'});
 await search.waitForFunction(()=>document.querySelector('[data-search-status]')?.textContent.includes('没有找到'));
 assert.equal(await matches.count(),0);
 await search.close();

 const error=await browser.newPage({viewport:{width:1440,height:950},colorScheme:'dark'});
 await error.route('**/pagefind/**',r=>r.abort());
 await error.goto(base+'/search/?q=Android');
 await error.waitForFunction(()=>document.querySelector('[data-search-status]')?.textContent.includes('暂时无法加载'));
 assert.ok(await error.getByRole('link',{name:'文章归档'}).isVisible());
 await error.close();
 const desktopResults=await browser.newPage({viewport:{width:1440,height:950},colorScheme:'dark'});
 await desktopResults.goto(base+'/search/?q=Android');
 await desktopResults.locator('[data-search-results] li').first().waitFor();
 assert.ok(await desktopResults.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 if(shots)await desktopResults.screenshot({path:path.join(shots,'search-1440-dark.jpg'),quality:90});
 await desktopResults.close();
 const plain=await browser.newPage({javaScriptEnabled:false});
 await plain.goto(base+'/search/');
 assert.equal(await plain.locator('form').isVisible(),false);
 assert.ok(await plain.getByRole('link',{name:'文章归档'}).isVisible());
 await plain.close();

 const paths=['/atom.xml','/rss.xml','/sitemap.xml','/baidusitemap.xml','/robots.txt'];
 const pub={};
 for(const file of paths){const response=await fetch(base+file);assert.equal(response.status,200,file);pub[file]=await response.text();}
 const xmlProbe=await browser.newPage();
 const views=await xmlProbe.evaluate(p=>{
   const parse=txt=>{const d=new DOMParser().parseFromString(txt,'application/xml');if(d.querySelector('parsererror'))throw new Error('Invalid XML');return d;};
   const nodes=(d,tag)=>[...d.getElementsByTagNameNS('*',tag)];
   return {
     ids:nodes(parse(p['/atom.xml']),'entry').map(n=>nodes(n,'id')[0].textContent),
     atom:nodes(parse(p['/atom.xml']),'entry').map(n=>nodes(n,'link')[0].getAttribute('href')),
     rss:nodes(parse(p['/rss.xml']),'item').map(n=>nodes(n,'link')[0].textContent),
     baidu:nodes(parse(p['/baidusitemap.xml']),'loc').map(n=>n.textContent),
     sitemap:nodes(parse(p['/sitemap.xml']),'loc').map(n=>n.textContent),
   };
 },pub);
 assert.deepEqual(new Set(views.ids),new Set(Object.values(legacy.posts).map(p=>p.atomId)));
 assert.equal(views.atom.length,15);
 assert.deepEqual(new Set(views.rss),new Set(views.atom));
 assert.deepEqual(new Set(views.baidu),new Set(views.atom));
 assert.ok(views.atom.every(u=>views.sitemap.includes(u)));
 assert.ok(pub['/robots.txt'].includes('Sitemap: https://www.mm9527.top/sitemap.xml'));
 await xmlProbe.close();
 console.log('Verified all legacy URLs over HTTP, actual first and image-heavy posts, 7 widths without JS, exact old anchors, native mobile contents, code wrap/copy, real 404, Chinese/English full-text search, and exact Atom identities');
} finally{
 await browser?.close();
 server.kill();
}
