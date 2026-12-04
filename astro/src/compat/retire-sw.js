// This exact root URL upgrades old Hexo registrations. The new site never registers it.
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    try {
      const oldCaches = (await caches.keys()).filter(name => /^ginka-(?:shell|runtime)-v\d+$/.test(name));
      await Promise.allSettled(oldCaches.map(name => caches.delete(name)));
    } finally {
      await self.registration.unregister();
    }
  })());
});
// Deliberately no fetch or message handler. Network and ordinary browser cache only.
