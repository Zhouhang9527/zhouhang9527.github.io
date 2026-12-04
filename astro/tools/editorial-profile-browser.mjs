import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {chromium} from 'playwright';

const base = process.env.EDITORIAL_TEST_URL || 'http://127.0.0.1:4357';
const out = process.env.EDITORIAL_TEST_SHOTS || 'artifacts';
await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.EDITORIAL_TEST_CHROME,headless:true,args:['--mute-audio','--disable-background-networking']});
const own = route => new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort();
try{
  const api = await browser.newContext();
  const picture = async path => {
    const response = await api.request.get(base + path);
    assert.equal(response.status(),200,path);
    return response.body();
  };
  const image = await picture('/images/avatar.png');
  assert.ok(image.equals(await picture('/images/avatar.jpg')));
  assert.ok(image.equals(await picture('/images/favicon.jpg')));
  const ico = await picture('/images/nssctf.ico');
  assert.equal(ico.readUInt16LE(2),1,'Legacy friend icon is a valid ICO');
  await api.close();

  for (const width of [360,390,430,768,1024,1440,1920,2560]) {
    for(const scheme of ['light','dark']){
      const p=await browser.newPage({viewport:{width,height:900},colorScheme:scheme,reducedMotion:'reduce'});
      const errors=[];p.on('pageerror',e=>errors.push(e.message));
      await p.route('**/*',own);
      const fit=()=>p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);
      const q=s=>p.locator(s);
      const shot=async label=>{
        if([390,1440].includes(width)) await p.screenshot({path:out+'/'+'public'+'-'+label+'-'+width+'-'+scheme+'.jpg',type:'jpeg',quality:89,fullPage:label!=='home'});
      };
      await p.goto(base+'/');
      await p.locator('html[data-theme='+(scheme==='light'?'day':'night')+']').waitFor();
      const background=await q('.feature-image').evaluate(e=>getComputedStyle(e).backgroundImage);
      assert.ok(background.includes('/covers/ginka-torii-'+(scheme==='light'?'day':'night')+(width<800?'-small':'')+'.webp'));
      const first=await q('.post-entry h3 a').first().boundingBox();
      assert.ok(first.y<620,'First article not immediately visible: '+width);
      const imageHeight=(await q('.feature-image').boundingBox()).height;
      if(width>=1440)assert.ok(imageHeight>=260&&imageHeight<=300,'Desktop panorama height');
      if(width<=430)assert.ok(imageHeight>=140&&imageHeight<=170,'Mobile panorama height');
      assert.ok(await fit());
      const layout=await q('.feature').evaluate(e=>{
        const title=e.querySelector('h1').getBoundingClientRect();
        const art=e.querySelector('.feature-image').getBoundingClientRect();
        return {titleBottom:title.bottom, artTop:art.top};
      });
      assert.ok(layout.titleBottom<layout.artTop,'Title overlaps illustration');
      assert.equal(await q('.feature-plate figcaption a').getAttribute('href'),'/gallery/#plate-torii');
      assert.equal(await q('.feature-author a').getAttribute('href'),'/about/');
      await shot('home');

      await q('.masthead nav a[href="/about/"]').click();
      await q('[data-profile-page=about]').waitFor();
      await p.waitForFunction(()=>document.querySelector('.page-identity img')?.naturalWidth===294);
      assert.equal(await q('main h1').innerText(),'关于');
      assert.equal(await q('.journal-contact-card').count(),2);
      assert.equal(await q('[data-comments]').count(),1);
      const config=JSON.parse(await q('[data-comments]').getAttribute('data-config'));
      assert.equal(config.repo,'Zhouhang9527/blog-comments');
      assert.equal(config.mapping,'pathname');
      assert.ok(await fit());
      await shot('about');

      await q('.masthead nav a[href="/links/"]').click();
      await q('[data-profile-page=links]').waitFor();
      assert.equal(await q('main h1').innerText(),'友情链接');
      await p.waitForFunction(()=>document.querySelector('.link-avatar img')?.naturalWidth>0);
      assert.equal(await q('.link-info a').getAttribute('href'),'https://www.nssctf.cn/');
      assert.equal(await q('[data-comments]').count(),0);
      assert.equal(await q('main table tbody tr').count(),4);
      assert.ok((await q('.journal-contact-card span').innerText()).includes('@'));
      assert.equal(await q('a[href^=mailto]').count(),1);
      assert.ok(await q('main table td').first().evaluate(e=>e.getBoundingClientRect().height<65),'Table first column wraps');
      assert.ok(await fit());
      await shot('links');
      assert.deepEqual(errors,[]);
      await p.close();
    }
    console.log('Homepage, About, Links day and night passed on '+width);
  }

  const plain=await browser.newPage({viewport:{width:390,height:840},javaScriptEnabled:false});
  await plain.route('**/*',own);
  await plain.goto(base+'/');
  await plain.locator('.feature-plate figcaption a').click();
  await plain.waitForURL('**/gallery/#plate-torii');
  await plain.goto(base+'/');
  await plain.locator('.post-entry h3 a').first().click();
  await plain.waitForSelector('[data-reader-body]');
  await plain.goto(base+'/links/');
  assert.equal(await plain.locator('.link-info a').isVisible(),true);
  assert.equal(await plain.locator('.journal-contact-card').isVisible(),true);
} finally { await browser.close(); }
