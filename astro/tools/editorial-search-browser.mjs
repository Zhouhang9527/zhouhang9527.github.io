import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {launchEditorialBrowser} from './launch-editorial-browser.mjs';

const base = process.env.EDITORIAL_TEST_URL || 'http://127.0.0.1:4357';
const folder = process.env.EDITORIAL_TEST_SHOTS || 'artifacts';
await fs.mkdir(folder, {recursive: true});
const browser = await launchEditorialBrowser();
const status = page => page.getByRole('status').and(page.locator('[data-search-status]'));
const results = page => page.locator('[data-results] a');
const input = page => page.getByRole('searchbox');
const noThirdParty = route => new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort();
try {
  for (const width of [360, 390, 768, 1440, 2560]) {
    const page = await browser.newPage({viewport: {width, height: 880}, reducedMotion: 'reduce', hasTouch: width < 400});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', noThirdParty);
    await page.goto(base + '/search/');
    const field = input(page);
    await field.fill('反调试');
    await results(page).first().waitFor();
    assert.equal(new URL(page.url()).searchParams.get('q'), '反调试');
    const count = await results(page).count();
    assert.ok(count >= 2);
    assert.ok(await page.locator('[data-results] mark').count());
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    if ([390,1440].includes(width)) {
      await page.screenshot({path: folder + '/day-' + width + '.jpg', type: 'jpeg', quality: 89});
      await page.locator('[data-theme-cycle]').click();
      await page.locator('html[data-theme=night]').waitFor();
      await page.screenshot({path: folder + '/night-' + width + '.jpg', type: 'jpeg', quality: 89});
    }
    await page.reload();
    await results(page).first().waitFor();
    assert.equal(await field.inputValue(), '反调试');
    assert.equal(await results(page).count(), count);
    await field.press('ArrowDown');
    assert.equal(await results(page).nth(0).evaluate(e => e === document.activeElement), true);
    await page.keyboard.press('ArrowDown');
    assert.equal(await results(page).nth(1).evaluate(e => e === document.activeElement), true);
    await page.keyboard.press('Escape');
    assert.equal(await field.evaluate(e => e === document.activeElement), true);
    await field.fill('attachBaseContext');
    await page.waitForFunction(() => /attachbasecontext/i.test(document.querySelector('[data-results] mark')?.textContent ?? ''));
    await field.press('Enter');
    await page.locator('[data-reader-body]').waitFor();
    await page.goBack();
    await results(page).first().waitFor();
    assert.equal(await field.inputValue(), 'attachBaseContext');
    await page.getByRole('button', {name:'清除'}).click();
    assert.equal(new URL(page.url()).search, '');
    assert.equal(await results(page).count(), 0);
    assert.equal(await field.evaluate(e => e === document.activeElement), true);
    assert.deepEqual(errors, []);
    await page.close();
  }

  const page = await browser.newPage();
  await page.route('**/*', noThirdParty);
  let requests = 0;
  page.on('request', request => { if (request.url().includes('/pagefind/')) ++requests; });
  await page.goto(base + '/search/');
  await input(page).evaluate(e => {
    e.dispatchEvent(new CompositionEvent('compositionstart', {bubbles: true}));
    e.value = 'fan';
    e.dispatchEvent(new InputEvent('input', {bubbles: true, isComposing: true}));
  });
  await page.waitForTimeout(340);
  assert.equal(requests, 0);
  assert.equal(new URL(page.url()).search, '');
  await input(page).evaluate(e => {
    e.value = '反调试';
    e.dispatchEvent(new CompositionEvent('compositionend', {bubbles: true, data: e.value}));
    e.dispatchEvent(new InputEvent('input', {bubbles: true}));
  });
  await results(page).first().waitFor();
  assert.equal(new URL(page.url()).searchParams.get('q'), '反调试');
  assert.ok(requests);
  await input(page).fill('冰箱宇宙土豆宇航员');
  await page.getByText('没有找到相关文章，试试更短的关键词。', {exact:true}).waitFor();
  assert.equal(await results(page).count(), 0);
  await page.close();

  console.log('Responsive, navigation, keyboard and IME checks passed');
  const delayed = await browser.newPage();
  await delayed.route('**/*', noThirdParty);
  let release, started;
  const block = new Promise(resolve => {release = resolve;});
  const waiting = new Promise(resolve => {started = resolve;});
  await delayed.route('**/pagefind/pagefind.js', async route => {
    started();
    await block;
    await route.continue();
  });
  await delayed.goto(base + '/search/?q=attachBaseContext', {waitUntil:'commit'});
  await Promise.race([waiting, new Promise((_,reject) => {
    setTimeout(() => reject(new Error('Initial index request not observed')), 10000).unref();
  })]);
  await input(delayed).fill('反调试');
  release();
  await results(delayed).first().waitFor();
  assert.equal(new URL(delayed.url()).searchParams.get('q'), '反调试');
  assert.ok((await delayed.locator('[data-results] mark').allTextContents()).join(' ').includes('反调试'));
  await delayed.close();

  const offline = await browser.newPage();
  await offline.route('**/*', noThirdParty);
  await offline.route('**/pagefind/pagefind.js', route => route.abort());
  await offline.goto(base + '/search/?q=Android');
  await status(offline).filter({hasText:'全文索引暂不可用'}).waitFor();
  await offline.getByRole('link', {name:'时间归档',exact:true}).click();
  await offline.waitForURL('**/archives/');
  await offline.close();

  const examples = await browser.newPage();
  await examples.route('**/*', noThirdParty);
  for(const q of ['Android','CTF']){
    await examples.goto(base+'/search/');
    await examples.locator('.search-examples').getByRole('link',{name:q,exact:true}).click();
    await results(examples).first().waitFor();
    assert.equal(await input(examples).inputValue(),q);
  }
  await examples.close();

  const plain = await browser.newPage({javaScriptEnabled:false});
  await plain.route('**/*', noThirdParty);
  await plain.goto(base + '/search/');
  assert.equal(await plain.locator('noscript').isVisible(), true);
  assert.equal(await plain.locator('.search-column noscript').innerText(),'全文搜索需要 JavaScript。你仍可通过上方索引浏览文章。');
  assert.equal(await input(plain).isVisible(),false);
  await plain.getByRole('link', {name:'时间归档',exact:true}).click();
  await plain.waitForURL('**/archives/');
  console.log('Search: actual Pagefind CJK/code excerpts, keyboard, history, IME, latest query, offline and no-JS passed.');
} finally {
  await browser.close();
}
