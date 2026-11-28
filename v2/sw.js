// Путь Воина 2. Приложение — из кэша (мгновенный запуск без сети), remote.json — всегда из сети.
// При любой правке файлов в v2/ поднимать VER (и pv-build в index.html): так телефон скачает новую сборку целиком.
const VER = 'pv2-3', DATA = 'pv2-data';
const FILES = ['./index.html', './style.css', './main.js', './ui.js', './data.js', './remote.js', './sync.js', './games.js', './de.js', './manifest.webmanifest',
  '../icon-192.png?v=4', '../icon-512.png?v=4', '../apple-touch-icon.png?v=4'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VER).then(c => c.addAll(FILES.map(u => new Request(u, { cache: 'reload' })))));
  self.skipWaiting();
});
// удаляем только свои старые кэши: кэши старой версии (pv-v…, pv-static) не трогаем
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('pv2-') && k !== VER && k !== DATA).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function remote(req) {
  const c = await caches.open(DATA);
  try {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 8000);
    const r = await fetch(req.url, { cache: 'no-store', signal: ctl.signal }); clearTimeout(t);
    if (r.ok) { c.put('remote.json', r.clone()); return r; }
    throw 0;
  } catch (err) { return (await c.match('remote.json')) || Response.error(); }
}

self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const u = new URL(req.url); if (u.origin !== location.origin) return;
  if (u.pathname.endsWith('/remote.json')) { e.respondWith(remote(req)); return; }
  if (req.mode === 'navigate') { e.respondWith(caches.open(VER).then(c => c.match('./index.html')).then(r => r || fetch(req))); return; }
  e.respondWith(caches.open(VER).then(c => c.match(req)).then(r => r || fetch(req)));
});
