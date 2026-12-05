import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = process.argv[2];
if (!base) throw Error('Usage: node scripts/test-theme-parity.mjs <site URL>');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--mute-audio'] });
try {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const page = await browser.newPage({ viewport, reducedMotion: 'reduce', serviceWorkers: 'block' });
    for (const route of ['/', '/archives/', '/categories/', '/tags/', '/about/', '/links/', '/2026/03/20/va-to-pa-walk/', '/404.html']) {
      const response = await page.goto(new URL(route, base).href, { waitUntil: 'domcontentloaded' });
      assert.ok(response.ok() || (route === '/404.html' && response.status() === 404), route);
      if (route === '/') {
        await page.locator('[data-ginka-toggle]').click();
        await page.locator('[data-ginka-mascot] canvas[data-state]').waitFor();
        await page.locator('[data-ginka-talk]').click();
        await page.locator('[data-ginka-bubble]').waitFor();
      }
      const snapshot = async scheme => {
        await page.emulateMedia({ colorScheme: scheme });
        return page.evaluate(scheme => {
          if (matchMedia('(prefers-color-scheme: dark)').matches !== (scheme === 'dark')) throw Error('Emulation failed');
          const selector = 'html,body,.journal-cg-wall,.journal-masthead,.journal-archive-row:first-child,.post-block,.post-body,.journal-reader-back a,.journal-discussion,#music-player,[data-ginka-widget],[data-ginka-bubble]';
          const properties = ['color','backgroundColor','backgroundImage','borderColor','filter','colorScheme','--gk-paper','--player-list','--index-surface'];
          return [...document.querySelectorAll(selector)].flatMap(el => [el, ...(el.matches('.journal-cg-wall') ? ['::after'] : [])].map(node => {
            const computed = typeof node === 'string' ? getComputedStyle(el, node) : getComputedStyle(el);
            return properties.map(key => key.startsWith('--') ? computed.getPropertyValue(key) : computed[key]);
          }));
        }, scheme);
      };
      const normal = await snapshot('light');
      assert.deepEqual(await snapshot('dark'), normal, viewport.width+' '+route);
      if (route.includes('va-to-pa-walk')) {
        const iframe = page.locator('iframe.giscus-frame');
        await page.locator('.journal-discussion').scrollIntoViewIfNeeded();
        await iframe.waitFor({ timeout: 25000 });
        const params = new URL(await iframe.getAttribute('src')).searchParams;
        assert.equal(params.get('theme'), 'light');
        assert.equal(params.get('term'), '2026/03/20/va-to-pa-walk/');
      }
      await page.emulateMedia({ colorScheme: 'light' });
    }
    await page.close();
    console.log(viewport.width, 'light/dark match on eight routes');
  }
} finally {
  await browser.close();
}
