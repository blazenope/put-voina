const VER='pv-v240', STATIC='pv-static';
// при обновлении качается только страница; иконки и манифест лежат в отдельном кэше и не перекачиваются
const PAGE=['./index.html'],STAT=['./manifest.webmanifest?v=4','./icon-192.png?v=4','./icon-512.png?v=4','./apple-touch-icon.png?v=4'];
self.addEventListener('install',e=>{e.waitUntil((async()=>{
  const c=await caches.open(VER);await c.addAll(PAGE.map(u=>new Request(u,{cache:'reload'})));
  const s=await caches.open(STATIC);for(const u of STAT){try{if(!(await s.match(u)))await s.add(u)}catch(err){}}})());self.skipWaiting()});
// удаляем только свои старые кэши (pv-v…): кэши новой версии pv2-… не трогать
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('pv-v240')&&k!==VER).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
// сеть с таймаутом, без сети — последняя копия из кэша
async function fresh(key,req,ms){const c=await caches.open(VER);
  try{const ctl=new AbortController();const t=setTimeout(()=>ctl.abort(),ms);
    const r=await fetch(req,{signal:ctl.signal});clearTimeout(t);
    if(r.ok){c.put(key,r.clone());return r}throw 0}
  catch(err){return (await c.match(key))||Response.error()}}
// страница: сразу из кэша (мгновенный запуск при любом интернете), свежая версия докачивается в фоне;
// если она изменилась — страница узнаёт об этом и перезапустится при следующем возврате в приложение
async function page(e){const c=await caches.open(VER),hit=await c.match('./index.html');
  const oldP=hit?hit.clone().text():Promise.resolve('');
  const upd=(async()=>{try{const r=await fetch(new Request('./index.html',{cache:'no-cache'}));if(!r.ok)return;
    const old=await oldP,txt=await r.clone().text();await c.put('./index.html',r);
    if(hit&&old!==txt){const cl=await self.clients.matchAll({type:'window'});cl.forEach(x=>x.postMessage({t:'pv-new'}))}}catch(err){}})();
  if(hit){e.waitUntil(upd);return hit}
  return fresh('./index.html',new Request('./index.html',{cache:'no-cache'}),15000)}
self.addEventListener('fetch',e=>{
  const req=e.request;if(req.method!=='GET')return;const u=new URL(req.url);if(u.origin!==location.origin)return;
  if(u.pathname.includes('/v2/'))return; // новая версия (папка v2) — со своим service worker, её не трогаем
  const isPage=req.mode==='navigate'||u.pathname.endsWith('/')||u.pathname.endsWith('.html');
  if(isPage){e.respondWith(page(e));return}
  // remote.json: начисления из чата — из сети, кэш только как запасной вариант офлайн
  if(u.pathname.endsWith('/remote.json')){e.respondWith(fresh('./remote.json',new Request('./remote.json',{cache:'no-store'}),8000));return}
  e.respondWith((async()=>{const hit=(await caches.match(req,{ignoreSearch:true}));if(hit)return hit;
    const r=await fetch(req);if(r.ok){const s=await caches.open(STATIC);s.put(req,r.clone())}return r})());
});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(l=>{for(const c of l){if('focus' in c)return c.focus()}return clients.openWindow('./')}))});
