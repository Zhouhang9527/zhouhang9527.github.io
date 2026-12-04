import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {spawnSync} from 'node:child_process';
import {chromium} from 'playwright';

const route='.generated/posts/reader-rendering-test-fixture.md';
const astroBin=path.join('node_modules','astro',JSON.parse(fs.readFileSync('node_modules/astro/package.json','utf8')).bin.astro);
fs.mkdirSync('.astro',{recursive:true});
const out=fs.mkdtempSync(path.resolve('.astro/reader-dist-'));
const routeMarkup=`---
title: 排版测试
date: "2099-01-01T00:00:00Z"
dateOnly: "2099-01-01"
route: reader-rendering-test-fixture/
comments: false
---
${fs.readFileSync('tools/fixtures/reader-rendering.md','utf8')}
`;
try{
 fs.writeFileSync(route,routeMarkup,{flag:'wx'});
 try{
  const build=spawnSync(process.execPath,[astroBin,'build','--outDir',out],{stdio:'inherit',windowsHide:true});
  assert.equal(build.status,0,'isolated Astro build');
 }finally{fs.unlinkSync(route);}
 const contentTypes={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.woff2':'font/woff2'};
 const server=http.createServer((req,res)=>{
  const request=new URL(req.url,'http://localhost');
  const file=path.resolve(out,'.'+decodeURIComponent(request.pathname)+(request.pathname.endsWith('/')?'index.html':''));
  if(!file.startsWith(out+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return;}
  res.writeHead(200,{'Content-Type':contentTypes[path.extname(file)]??'application/octet-stream'});fs.createReadStream(file).pipe(res);
 });
 try{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port, url=origin+'/reader-rendering-test-fixture/';
  const browser=await chromium.launch({headless:true,executablePath:process.env.EDITORIAL_TEST_CHROME,args:['--mute-audio','--disable-background-networking']});
  try{
   for(const width of [390,1440]){
    const context=await browser.newContext({viewport:{width,height:810},reducedMotion:'reduce'});
    const page=await context.newPage(), thirdParty=[], errors=[], scripts=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',r=>{
     const url=new URL(r.request().url());
     if(url.origin!==origin){thirdParty.push(url.hostname);return r.abort();}
     if(r.request().resourceType()==='script')scripts.push(url.pathname);
     return r.continue();
    });
    await page.goto(origin+'/');
    assert.equal(await page.locator('[data-math-styles]').count(),0);
    await page.locator('main .post-entry a[href="/reader-rendering-test-fixture/"]').first().click();
    await page.waitForURL(url);
    await page.getByRole('button',{name:'预览流程图'}).first().waitFor();
    const initial=scripts.length;
    assert.equal(await page.locator('.katex math').count(),2);
    assert.equal(await page.locator('[data-math-styles]').count(),1);
    await page.waitForFunction(()=>document.fonts.check('16px KaTeX_Main')&&[...document.fonts].some(f=>f.family==='KaTeX_Main'&&f.status==='loaded'));
    assert.ok(await page.locator('.katex-display').isVisible());
    await page.locator('[data-reader-body] details summary').click();
    assert.ok(await page.getByText('保留原始 HTML。').isVisible());
    const diagram=page.locator('.mermaid-preview').first(), source=diagram.locator('pre');
    assert.ok(await source.isVisible());
    await diagram.getByRole('button',{name:'预览流程图'}).click();
    const image=diagram.locator('img');await image.waitFor({timeout:15000});
    assert.ok(await image.evaluate(img=>img.naturalWidth>100));
    assert.ok(scripts.length>initial,'diagram parser must load only after request');
    assert.match(await image.getAttribute('alt'),/内容发布流程/);
    assert.equal(await source.isVisible(),false);
    const day=await image.getAttribute('src');
    await page.locator('[data-theme-cycle]').click();
    await page.waitForFunction(old=>document.querySelector('.mermaid-preview img').src!==old,day);
    assert.ok(await image.isVisible());
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'diagram must not overflow the page');
    const shots=process.env.EDITORIAL_TEST_SHOTS;
    if(shots){fs.mkdirSync(shots,{recursive:true});await page.screenshot({path:path.join(shots,'rendering-'+width+'.jpg'),quality:90});}
    await diagram.getByRole('button',{name:'显示源代码'}).click();
    assert.ok(await source.isVisible());
    const broken=page.locator('.mermaid-preview').last();
    await broken.getByRole('button',{name:'预览流程图'}).click();
    await broken.getByRole('status').filter({hasText:'图表无法绘制，仍可阅读源代码。'}).waitFor();
    assert.ok(await broken.locator('pre').isVisible());
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await page.locator('.masthead nav a[href="/about/"]').click();
    await page.waitForURL('**/about/');
    assert.equal(await page.locator('[data-math-styles]').count(),0);
    await page.goBack();
    await page.locator('.katex-display').waitFor();
    assert.equal(await page.locator('[data-math-styles]').count(),1);
    assert.deepEqual(thirdParty,[]);assert.deepEqual(errors,[]);
    await context.close();console.log('PASS local lazy diagram, HTML, KaTeX, dark switch and graceful failure at '+width);
   }
   const noScripts=await browser.newContext({javaScriptEnabled:false});
   const page=await noScripts.newPage();await page.goto(url);
   assert.equal(await page.locator('.katex math').count(),2);
   assert.equal(await page.locator('[data-math-styles]').count(),1);
   await page.waitForFunction(()=>[...document.fonts].some(f=>f.family==='KaTeX_Main'&&f.status==='loaded'));
   assert.ok(await page.locator('pre').first().isVisible());
   await noScripts.close();console.log('PASS no JavaScript: diagram source and MathML remain readable');
  }finally{await browser.close();}
 }finally{server.close();}
} finally{
 fs.rmSync(out,{recursive:true,force:true});
}
