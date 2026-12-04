import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {chromium} from 'playwright';

const base = process.env.EDITORIAL_TEST_URL || 'http://127.0.0.1:4357';
const path = '/2025/11/05/' + encodeURIComponent('[NSSCTF 2025 秋招赛]CodeRunner') + '/';
const dir = process.env.EDITORIAL_TEST_SHOTS || 'artifacts';
const browser = await chromium.launch({executablePath:process.env.EDITORIAL_TEST_CHROME,headless:true,args:['--mute-audio','--disable-background-networking']});
await fs.mkdir(dir,{recursive:true});
const routeLocal = route => new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort();
try {
  for (const width of [360,390,768,1024,1440,2560]) {
    const desktop = width >= 800;
    const page = await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce',hasTouch:width<400});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*',routeLocal);
    await page.goto(base+path);
    const toc=page.locator('[data-reader-directory]'), summary=toc.locator('summary'), body=page.locator('[data-reader-body]');
    const links=toc.locator('a'), chosen=links.nth(4);
    const fit=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);
    const shots=async label=>{
      if (width===390||width===1440||width===2560) await page.screenshot({path:dir+'/'+width+'-'+label+'.jpg',type:'jpeg',quality:89});
    };
    await toc.waitFor();
    if(desktop)await toc.locator('a').first().waitFor();
    assert.equal(await toc.evaluate(e=>e.open),desktop);
    assert.ok((await links.count())>=10);
    assert.ok(await fit(),'Global horizontal overflow '+width);
    assert.ok((await body.boundingBox()).y<460,'Text starts too low '+width);
    assert.equal(await toc.evaluate(e=>e.compareDocumentPosition(document.querySelector('[data-reader-body]'))&Node.DOCUMENT_POSITION_FOLLOWING),4);
    await shots('reader-day');
    if(!desktop) await summary.press('Enter');
    await chosen.waitFor();
    if(!desktop)assert.ok((await chosen.boundingBox()).height>=44);
    await page.locator('[data-theme-cycle]').click();
    await page.locator('html[data-theme=night]').waitFor();
    await shots('directory-night');
    const hash=await chosen.getAttribute('href');
    const id=decodeURIComponent(hash.slice(1));
    await chosen.press('Enter');
    await page.waitForFunction(({id,hash})=>{
      const node=document.getElementById(id);
      return location.hash===hash&&node===document.activeElement&&node.getBoundingClientRect().top>=0&&node.getBoundingClientRect().top<100;
    },{id,hash});
    await page.waitForFunction(hash=>document.querySelector('[data-reader-directory] a[aria-current=location]')?.hash===hash,hash);
    assert.equal(await toc.evaluate(e=>e.open),desktop);
    assert.ok(Number(await page.locator('.reading-meter i').evaluate(e=>e.style.getPropertyValue('--progress')))>0);
    assert.ok(await fit());
    await shots('heading-night');
    await page.goBack();
    assert.equal(new URL(page.url()).hash,'');
    await page.goto(base+path+hash);
    await page.waitForFunction(id=>{
      const y=document.getElementById(id)?.getBoundingClientRect().top;
      return y>=0&&y<105;
    },id);
    if(!desktop){
      await page.locator('[data-back-directory]').click();
      assert.equal(await summary.evaluate(e=>e===document.activeElement),true);
      assert.equal(await toc.evaluate(e=>e.open),true);
    }
    await summary.press('Escape');
    assert.equal(await toc.evaluate(e=>e.open),false);
    assert.equal(await summary.evaluate(e=>e===document.activeElement),true);
    await summary.press('Enter');
    await page.locator('[data-pref=wide]').click();
    if(width>=1440)assert.ok((await body.boundingBox()).width>850);
    await page.locator('[data-pref=focus]').click();
    assert.equal(await toc.isVisible(),false);
    assert.ok(await fit());
    await page.locator('[data-pref=focus]').click();
    await page.setViewportSize({width:desktop?390:1440,height:900});
    await page.waitForFunction(wasDesktop=>document.querySelector('[data-reader-directory]').open!==wasDesktop,desktop);
    assert.deepEqual(errors,[]);
    await page.close();
    console.log('Directory, keyboard/scroll, anchors, wide/focus and resize passed at '+width);
  }
  const plain=await browser.newPage({viewport:{width:390,height:840},javaScriptEnabled:false});
  await plain.route('**/*',routeLocal);
  await plain.goto(base+path);
  const fallback=plain.locator('[data-reader-directory]');
  assert.equal(await fallback.evaluate(e=>e.open),false);
  assert.ok((await plain.locator('[data-reader-body]').boundingBox()).y<460);
  await fallback.locator('summary').press('Enter');
  const first=fallback.locator('a').first();
  assert.equal(await first.isVisible(),true);
  const hash=await first.getAttribute('href');
  await first.click();
  assert.equal(new URL(plain.url()).hash,hash);
  assert.ok(await plain.locator('[data-reader-body]').isVisible());
  console.log('No-script: body remains first-screen; native disclosure and anchors work.');
} finally {
  await browser.close();
}
