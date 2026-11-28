// Версия 2 отключена 29.11: этот service worker убирает себя и свой кэш и возвращает открытые окна в старую версию.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('pv2-')) await caches.delete(k);
  await self.registration.unregister();
  for (const c of await self.clients.matchAll({ type: 'window' })) { try { await c.navigate('../'); } catch (err) { } }
})()));
