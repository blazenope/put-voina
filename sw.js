const VER='pv-v111';
const FILES=['./','./index.html','./manifest.webmanifest?v=3','./icon-192.png?v=3','./icon-512.png?v=3','./apple-touch-icon.png?v=3'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(VER).then(c=>c.addAll(FILES.map(u=>new Request(u,{cache:'reload'})))));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==VER).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
// сеть с таймаутом, без сети — последняя копия из кэша
async function fresh(key,req,ms){const c=await caches.open(VER);
  try{const ctl=new AbortController();const t=setTimeout(()=>ctl.abort(),ms);
    const r=await fetch(req,{signal:ctl.signal});clearTimeout(t);
    if(r.ok){c.put(key,r.clone());return r}throw 0}
  catch(err){return (await c.match(key))||(key==='./index.html'&&await c.match('./'))||Response.error()}}
// страница: сразу из кэша (мгновенный запуск), свежая версия докачивается в фоне;
// если она изменилась — страница узнаёт об этом и перезапустится при следующем возврате в приложение
async function page(e){const c=await caches.open(VER),hit=(await c.match('./index.html'))||(await c.match('./'));
  const oldP=hit?hit.clone().text():Promise.resolve('');
  const upd=(async()=>{try{const r=await fetch(new Request('./index.html',{cache:'no-cache'}));if(!r.ok)return;
    const old=await oldP,txt=await r.clone().text();await c.put('./index.html',r);
    if(hit&&old!==txt){const cl=await self.clients.matchAll({type:'window'});cl.forEach(x=>x.postMessage({t:'pv-new'}))}}catch(err){}})();
  if(hit){e.waitUntil(upd);return hit}
  return fresh('./index.html',new Request('./index.html',{cache:'no-cache'}),8000)}
self.addEventListener('fetch',e=>{
  const req=e.request;if(req.method!=='GET')return;const u=new URL(req.url);if(u.origin!==location.origin)return;
  const isPage=req.mode==='navigate'||u.pathname.endsWith('/')||u.pathname.endsWith('.html');
  if(isPage){e.respondWith(page(e));return}
  // remote.json: начисления из чата — всегда из сети, кэш только как запасной вариант офлайн
  if(u.pathname.endsWith('/remote.json')){e.respondWith(fresh('./remote.json',new Request('./remote.json',{cache:'no-store'}),6000));return}
  e.respondWith(caches.open(VER).then(async c=>{const hit=await c.match(req,{ignoreSearch:true});if(hit)return hit;
    const r=await fetch(req);if(r.ok)c.put(req,r.clone());return r}));
});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(l=>{for(const c of l){if('focus' in c)return c.focus()}return clients.openWindow('./')}))});
