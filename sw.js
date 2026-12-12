/* Documents use the network first so returning visitors receive new posts. */
const CACHE_SHELL = 'ginka-shell-v7';
const CACHE_RUNTIME = 'ginka-runtime-v5';
const MAX_RUNTIME_ENTRIES = 150;
const NAVIGATION_FALLBACK_MS = 2500;
const SHELL_FILES = ['/', '/manifest.webmanifest', '/images/avatar.jpg', '/images/favicon.jpg'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_SHELL).then(cache => cache.addAll(SHELL_FILES)).then(() => self.skipWaiting()));
});

let preparation;
async function primeReadingCache(client, resources) {
  const paths = new Set(['/search.xml']);
  const url = new URL(client.url);
  if (url.origin === self.location.origin && /^\/(?:20\d\d|about|archives|categories|links|page|tags)\/(?:.*\/)?(?:index\.html)?$/.test(url.pathname)) {
    url.searchParams.delete('highlight');
    url.pathname = url.pathname.replace(/\/index\.html$/, '/');
    paths.add(url.pathname + url.search);
  }
  if (Array.isArray(resources)) {
    for (const path of resources.slice(0, 120)) {
      try {
        const asset = new URL(path, self.location.origin);
        if (asset.origin === self.location.origin && !/\/(?:live2d|live2d-libs)\//.test(asset.pathname)
          && /\.(?:js|css|woff2?|webp|png|jpe?g|svg|gif|avif)$/i.test(asset.pathname)) {
          paths.add(asset.pathname + asset.search);
        }
      } catch {}
    }
  }
  const queue = [...paths];
  async function warm() {
    while (queue.length) {
      const path = queue.shift();
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 6000);
      try {
        if (await caches.match(path, { cacheName: CACHE_RUNTIME }) || await caches.match(path, { cacheName: CACHE_SHELL })) continue;
        const response = await fetch(path, { cache: 'force-cache', signal: controller.signal });
        if (response.status === 200 && !response.redirected && !response.headers.get('Cache-Control')?.includes('no-store')) {
          await save(path, response);
        }
      } catch {} finally { clearTimeout(timeout); }
    }
  }
  await Promise.all(Array.from({ length: 4 }, warm));
}

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    await self.clients.claim();
    const stale = (await caches.keys()).filter(key =>
      /^ginka-(shell|runtime)-/.test(key) && key !== CACHE_SHELL && key !== CACHE_RUNTIME);
    await Promise.all(stale.map(key => caches.delete(key)));
  })());
});

async function save(request, response) {
  if (response.status !== 200 || response.type === 'opaque' || response.headers.get('Cache-Control')?.includes('no-store')) return;
  const cache = await caches.open(CACHE_RUNTIME);
  await cache.put(request, response);
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_RUNTIME_ENTRIES)).map(key => cache.delete(key)));
}

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.includes('/api/') || request.headers.has('Range')) return;
  const documentRequest = request.mode === 'navigate' || request.destination === 'document'
    || /(?:\/|\.html)$/.test(url.pathname) || request.headers.get('Accept')?.includes('text/html');
  const staticRequest = ['style', 'script', 'image', 'font'].includes(request.destination) || url.pathname === '/search.xml';
  // Model and voice assets are large and already have browser HTTP caching.
  if (!documentRequest && (!staticRequest || /\/(?:live2d|live2d-libs)\//.test(url.pathname))) return;

  const immutable = !documentRequest && (/^[a-f0-9]{10}$/.test(url.searchParams.get('v') || '')
    || (url.pathname.startsWith('/vendor/') && /\/\d+\.\d+\.\d+\//.test(url.pathname)));
  const cacheKey = new URL(url);
  if (documentRequest) {
    cacheKey.searchParams.delete('highlight');
    cacheKey.pathname = cacheKey.pathname.replace(/\/index\.html$/, '/');
  }
  const cachedResponse = caches.open(CACHE_RUNTIME)
    .then(cache => cache.match(cacheKey.href))
    .then(hit => hit || caches.match(cacheKey.href, { cacheName: CACHE_SHELL }))
    .catch(() => undefined);
  const update = cachedResponse.then(cached => {
    if (immutable && cached) return null;
    return fetch(request).then(response => ({ response, saved: save(cacheKey.href, response.clone()).catch(() => {}) }));
  });
  event.waitUntil(update.then(result => result?.saved).catch(() => {}));
  event.respondWith((async () => {
    const cached = await cachedResponse;
    if (!documentRequest && url.pathname !== '/search.xml' && cached) return cached;
    let timeout;
    try {
      const fresh = update.then(result => result.response.status >= 500 && cached ? cached : result.response);
      if (!cached) return await fresh;
      // A stalled connection must not block an already cached article indefinitely.
      return await Promise.race([fresh, new Promise(resolve => { timeout = setTimeout(() => resolve(cached), NAVIGATION_FALLBACK_MS); })]);
    }
    catch (_) {
      if (cached) return cached;
      // Never silently display the homepage at an uncached article's URL.
      if (documentRequest) return new Response('<!doctype html><html lang="zh-CN"><meta charset="UTF-8"><meta name="viewport" content="width=device-width"><title>暂时离线 · GINKA</title><body style="font:16px/1.8 system-ui;max-width:36rem;margin:15vh auto;padding:24px;color:#24364b;background:#eef0f5"><h1>这篇文章还没有离线缓存</h1><p>恢复网络后刷新即可继续阅读。</p><a href="/">返回 GINKA 首页</a></body></html>', { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      return Response.error();
    } finally { clearTimeout(timeout); }
  })());
});

self.addEventListener('message', event => {
  if (event.data?.type === 'PREPARE_READING' && event.source?.type === 'window') {
    const previous = preparation || Promise.resolve();
    preparation = previous.catch(() => {}).then(() => primeReadingCache(event.source, event.data.resources));
    event.waitUntil(preparation.catch(() => {}));
  }
  if (event.data?.type === 'SKIP_WAITING') event.waitUntil(self.skipWaiting());
  if (event.data?.type === 'CLEAR_CACHE') {
    event.waitUntil(caches.keys().then(keys => Promise.all(keys
      .filter(key => /^ginka-(shell|runtime)-/.test(key))
      .map(key => caches.delete(key)))).then(() => event.ports[0]?.postMessage({ success: true })));
  }
});
