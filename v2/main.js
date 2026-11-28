// Запуск: общие данные → экран → дела из чата и синхронизация → обновление приложения без перезагрузки посреди дела.
import { load, hooks, changedOutside } from './data.js';
import { UI, bind, go, render, ensureDay, sync, firstRun, toast, isBusy, gsAsk } from './ui.js';
import { gs, gsRun, gsLater, gsFlush } from './sync.js';

try { localStorage.setItem('pv_ver', '2'); } catch (e) { }   // иконка приложения теперь открывает новую версию
hooks.saved = gsLater;
gs.applied = () => { ensureDay(); if (!isBusy()) render(); };
gs.ask = gsAsk;

const has = load();
if (!has) UI.first = true;
ensureDay(); bind(); go('now'); document.body.classList.add('ok');
if (has) gsRun().then(() => sync(true));  // сначала облако, потом дела из чата — как в старой версии
else if (gs.on()) gsRun().then(() => { if (load()) { UI.first = false; ensureDay(); render(); sync(true); } else firstRun(); });
else firstRun();

/* возврат в приложение: свежие данные, дела из чата; после паузы дольше 10 с — снова «Сейчас» */
let hidAt = 0, UPD = false, REG = null, chk = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hidAt = Date.now(); gsFlush(); return; }
  const away = Date.now() - hidAt;
  if (UPD && away > 2000 && !isBusy()) { location.reload(); return; }
  if (changedOutside()) load();                // данные поменяла старая версия в другой вкладке
  ensureDay();
  if (!isBusy()) { if (away > 10000) { UI.open = false; go('now'); } else render(); }
  gsRun().then(() => sync());
  if (REG && Date.now() - chk > 3e5) { chk = Date.now(); REG.update().catch(() => { }); }
});
addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
setInterval(() => { if (!document.hidden && !isBusy()) { ensureDay(); render(); } }, 60000);
setInterval(() => { if (!document.hidden) gsRun(); }, 120000);

/* service worker: запуск из кэша; новая сборка ставится в фоне и включается при следующем возврате в приложение
   (сразу — только если приложение открыто меньше 2,5 с и его ещё не трогали) */
if ('serviceWorker' in navigator) {
  const T0 = Date.now(); let touched = false;
  addEventListener('pointerdown', () => { touched = true; }, { capture: true, once: true });
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!had) return;
    UPD = true; if (!touched && Date.now() - T0 < 2500) location.reload();
  });
  navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' }).then(r => { REG = r; }).catch(() => { });
}
