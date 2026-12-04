import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {launchEditorialBrowser} from './launch-editorial-browser.mjs';

const base = process.env.EDITORIAL_TEST_URL || 'http://127.0.0.1:4357';
const folder = process.env.EDITORIAL_TEST_SHOTS || 'artifacts';
await fs.mkdir(folder,{recursive:true});
const browser = await launchEditorialBrowser();
const own = route => new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort();
try {
  for (const width of [320,360,390,768,1440]) {
    const page = await browser.newPage({viewport:{width,height:880},colorScheme:'light',reducedMotion:width===1440?'no-preference':'reduce',timezoneId:'Asia/Shanghai',hasTouch:width<400});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', own);
    await page.clock.setFixedTime(new Date('2026-12-04T13:00:00+08:00'));
    await page.goto(base+'/settings/');
    await page.locator('[data-settings]').waitFor();
    const q=selector=>page.locator(selector);
    const snapshot=async name=>{
      await page.evaluate(async()=>{(document.activeElement instanceof HTMLElement)&&document.activeElement.blur();await document.fonts.ready;await new Promise(requestAnimationFrame);});
      if([390,1440].includes(width))await page.screenshot({path:folder+'/'+width+'-'+name+'.jpg',type:'jpeg',quality:89,fullPage:true});
    };
    const fit=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);
    assert.ok(await fit(), 'Settings horizontal overflow '+width);
    assert.equal(await q('.settings-link').getAttribute('aria-current'),'page');
    if(width<800){
      for (const target of await q('.masthead nav a,.head-tools a,.head-tools button').all()){
        const box=await target.boundingBox();
        const minimum=await target.evaluate(el=>{
          const style=getComputedStyle(el);
          return [parseFloat(style.minWidth),parseFloat(style.minHeight)];
        });
        assert.ok(minimum.every(size=>size>=44),'CSS must reserve a 44px target');
        // Gecko exposes the difference of two rounded subpixel positions.
        assert.ok(box&&box.width>=43.98&&box.height>=43.98,
          'Small target at '+width+': '+(await target.getAttribute('aria-label')||await target.textContent())+' '+JSON.stringify(box));
      }
    }
    await page.keyboard.press('Tab');
    assert.equal(await q('.skip').evaluate(e=>e===document.activeElement),true);
    await page.keyboard.press('Enter');
    assert.equal(await q('#main').evaluate(e=>e===document.activeElement),true);
    const theme=value=>q('[data-choice=theme][value='+value+']');
    assert.equal(await theme('system').isChecked(),true);
    await snapshot('day');
    await theme('night').check();await q('html[data-theme=night]').waitFor();
    await snapshot('night');
    assert.ok(await fit());
    await theme('auto').check();await q('html[data-theme=day]').waitFor();
    await page.clock.setFixedTime(new Date('2026-12-04T20:00:00+08:00'));
    await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
    await q('html[data-theme=night]').waitFor();
    await theme('system').check();await q('html[data-theme=day]').waitFor();
    await page.emulateMedia({colorScheme:'dark'});
    await q('html[data-theme=night]').waitFor();
    await theme('night').check();
    await q('[data-choice=reduceMotion]').check();await q('html[data-reduce-motion=true]').waitFor();
    await q('[data-font]').press('End');
    assert.equal(await q('[data-font-value]').textContent(),'24');
    assert.equal(await q('.reader-sample p').evaluate(e=>getComputedStyle(e).fontSize),'24px');
    await q('[data-choice=wide]').check();
    await q('[data-choice=focus]').check();
    await q('#setting-volume').press('Home');
    assert.equal(await q('#site-music [data-music-volume]').inputValue(),'0');
    assert.equal(await q('[data-music-audio]').evaluate(e=>[e.paused,e.volume,e.hasAttribute('src')].join(',')),'true,0,false');
    const open=q('main [data-music-open]'), close=q('[data-music-close]');
    await open.press('Enter');await q('#site-music').waitFor();
    assert.equal(await close.evaluate(e=>e===document.activeElement),true);
    await q('#site-music [data-music-volume]').press('End');
    assert.equal(await q('#setting-volume').inputValue(),'100');
    await close.press('Escape');
    assert.equal(await open.evaluate(e=>e===document.activeElement),true);
    assert.equal(await q('#site-music').isVisible(),false);
    await page.reload();
    await q('[data-settings]').waitFor();
    assert.equal(await theme('night').isChecked(),true);
    assert.equal(await q('[data-font]').inputValue(),'24');
    assert.equal(await q('#setting-volume').inputValue(),'100');
    assert.equal(await q('[data-choice=reduceMotion]').isChecked(),true);
    await q('[data-music-audio]').evaluate(el=>el.dataset.testNode='persisted');
    await q('.masthead nav a[href="/articles/"]').click();
    await q('h1').first().waitFor();
    const article=q('main .post-entry a').first();
    await article.click();
    await q('[data-reader-body]').waitFor();
    assert.equal(await q('.masthead nav a[href="/articles/"]').getAttribute('aria-current'),'location');
    assert.equal(await q('.toc').isVisible(),false);
    assert.equal(await q('.masthead [data-music-open]').isVisible(),false);
    assert.equal(await q('[data-reader-body]').evaluate(e=>getComputedStyle(e).fontSize),'24px');
    assert.equal(await q('html').getAttribute('data-reduce-motion'),'true');
    assert.ok(await fit(), 'Reading in wide/focus/24px overflows '+width);
    await q('.settings-link').click();await q('[data-settings]').waitFor();
    assert.equal(await q('.masthead [data-music-open]').isVisible(),true);
    assert.equal(await q('[data-choice=focus]').isChecked(),true);
    assert.equal(await q('[data-music-audio]').getAttribute('data-test-node'),'persisted');
    assert.deepEqual(errors, []);
    await page.close();
    console.log('Settings, music, focus, theme and touch targets passed on '+width);
  }
  const plain=await browser.newPage({javaScriptEnabled:false});
  await plain.goto(base+'/settings/');
  assert.equal(await plain.locator('noscript').isVisible(),true);
  assert.equal(await plain.locator('[data-settings]').isVisible(),false);
  await plain.locator('noscript a').click();await plain.waitForURL('**/articles/');
} finally {
  await browser.close();
}
