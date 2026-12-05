import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = process.argv[2];
if (!base) throw Error('Usage: node scripts/test-mascot-switch.mjs <published-pack preview URL>');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--mute-audio'] });
try {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const page = await browser.newPage({ viewport, isMobile: viewport.width < 500, hasTouch: viewport.width < 500, reducedMotion: 'reduce', serviceWorkers: 'block' });
    await page.addInitScript(() => {
      const OriginalAudio = window.Audio;
      window.Audio = new Proxy(OriginalAudio, { construct(target,args) {
        const a = new target(...args);
        if (!args.length) (window.testAudio ??= []).push(a);
        return a;
      } });
    });
    let adultRequests = 0, voiceRequests = 0;
    page.on('request', r => {
      if (r.url().includes('/portraits/adult-')) adultRequests++;
      if (/\/voice\/clip-\d+\.ogg/.test(r.url())) voiceRequests++;
    });
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    await page.locator('[data-ginka-toggle]').click();
    const mount = page.locator('[data-ginka-mascot]'), canvas = mount.locator('canvas');
    const bubble = page.locator('[data-ginka-bubble]'), talk = page.locator('[data-ginka-talk]');
    const dress = page.locator('[data-ginka-dress]'), role = page.locator('[data-ginka-form]');
    const state = (f,d) => page.waitForFunction(([form,dress]) => document.querySelector('canvas[data-state]')?.dataset.state.startsWith(form+'_'+dress+'_'), [f,d]);
    const pack = async (f,d) => (await page.request.get(new URL('/ginka/portraits/'+f+'-main-'+d+'.json',base).href)).json();
    const child = await pack('child','d1'), adult = await pack('adult','d1'), adult2 = await pack('adult','d2');
    assert.equal(adult.lines.length, 35);
    assert.equal(child.lines.length, 54);
    assert.deepEqual(adult.wardrobe.map(x=>x.dress).sort(), ['d1','d2']);
    const voices = p => p.lines.map(x=>[x.id,x.voice]);
    assert.deepEqual(voices(adult), voices(adult2));
    assert.ok(adult.lines.every(x=>!child.lines.some(y=>x.voice===y.voice)));
    const play = async (line,pool,expectNetwork=true) => {
      const sound = expectNetwork&&page.waitForResponse(r=>r.ok()&&r.url()===new URL((pool.voiceBase??'/ginka-pack/')+line.voice,base).href);
      await talk.click();
      if(sound)await sound;
      await page.waitForFunction(name=>window.testAudio.some(a=>a.src.endsWith(name)&&a.currentTime>0),line.voice);
      assert.equal(await mount.getAttribute('data-clip'), line.id);
      assert.ok(await bubble.isVisible());
    };
    await state('child','d1');
    assert.equal(adultRequests, 0);
    assert.equal(voiceRequests, 0);
    assert.equal(await role.getAttribute('aria-label'), '切换到大银花');
    await play(child.lines[0],child);
    await role.click();
    await state('adult','d1');
    assert.equal(await role.getAttribute('aria-label'), '切换到小银花');
    const coverage = await canvas.evaluate(c => {
      const scale = c.height / 1936;
      const {data}=c.getContext('2d').getImageData(0,Math.ceil(1721*scale),c.width,Math.floor(180*scale));
      return data.some((channel,i)=>i%4===3&&channel>12);
    });
    assert.ok(coverage,'the original art below the old 1720px crop should be visible');
    assert.equal(await mount.getAttribute('data-clip'), null);
    assert.ok(await bubble.isHidden());
    assert.ok(await page.evaluate(() => window.testAudio.some(a=>a.preload==='none') && window.testAudio.every(a=>!a.src.includes('/voice/clip-'))));
    await play(adult.lines[0],adult);
    const clip = await mount.getAttribute('data-clip');
    await dress.click();
    await state('adult','d2');
    assert.equal(await mount.getAttribute('data-clip'),clip);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('[data-ginka-toggle]').click();
    await state('adult','d2');
    await role.click();
    await state('child','d1');
    await play(child.lines[0],child,false);
    assert.equal(await canvas.count(),1);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    console.log(viewport.width,'both forms, voices, wardrobe, and reload pass');
    if (viewport.width===1440&&process.env.GINKA_SWITCH_SCREENSHOT) { await role.click(); await state('adult','d1'); await page.screenshot({path:process.env.GINKA_SWITCH_SCREENSHOT}); }
    await page.close();
  }
} finally { await browser.close(); }
