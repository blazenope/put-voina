// Запуск: данные → экран → дела из чата → обновление приложения без перезагрузки посреди дела.
import { loadLocal, readOld, fromOld, setD, save } from './data.js';
import { UI, bind, go, render, ensureDay, sync, firstRun, toast, isBusy } from './ui.js';

let first = false, moved = false;
if (!loadLocal()) {
  const o = readOld();                       // та же память, что у старой версии (открыто из неё или в том же Safari)
  if (o) { setD(fromOld(o.s, o.plans)); save(); moved = true; }
  else first = true;
}
ensureDay(); bind(); go('now');
if (first) firstRun();
else if (moved) { toast('Прогресс перенесён из старой версии', 3000); setTimeout(() => sync(true), 3200); }
else sync(true);

/* возврат в приложение: дела из чата, свежий экран; после паузы дольше 10 с — снова «Сейчас» */
let hidAt = 0, UPD = false, REG = null, chk = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hidAt = Date.now(); return; }
  const away = Date.now() - hidAt;
  if (UPD && away > 2000 && !isBusy()) { location.reload(); return; }
  ensureDay();
  if (!isBusy()) { if (away > 10000) { UI.open = false; go('now'); } else render(); }
  sync();
  if (REG && Date.now() - chk > 3e5) { chk = Date.now(); REG.update().catch(() => { }); }
});
setInterval(() => { if (!document.hidden && !isBusy()) { ensureDay(); render(); } }, 60000);

/* service worker: запуск из кэша; новая версия ставится в фоне и включается при следующем возврате в приложение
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
