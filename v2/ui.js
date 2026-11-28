// Экран: «Сейчас» (одно главное дело), «Путь» (без срыва), «Я» (уровень, настройки, копия).
import {
  D, save, hasData, startFresh, backupObj, restoreObj, today, shift, parseD, dkey, hm, pad, plural, fmt, lvlInfo, plan, byTime, addTask, complete, undo,
  VIDT, FIRSTS, cleanMs, bestDays, clean30, totalClean, autoClean, relapse, setSteps, DAY,
} from './data.js';
import { pullRemote } from './remote.js';
import { GAMES, CAP } from './games.js';
import { gs, gsRun, gsChoose, gsConnect, gsOff } from './sync.js';

const $ = id => document.getElementById(id);
const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const CHECK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"/></svg>';
export const UI = { tab: 'now', open: false, skip: [], skipDay: '', cal: '', first: false, pending: null, lp: null };

/* ---------- отклик: звук, вибрация, тост, новый уровень ---------- */
let AC = null;
function tone(seq) {
  if (!D.sound) return;
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'ambient'; // беззвучный режим iPhone — тишина
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const t0 = AC.currentTime;
    for (const [f, at, dur] of seq) {
      const o = AC.createOscillator(), g = AC.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0, t0 + at); g.gain.linearRampToValueAtTime(.15, t0 + at + .01); g.gain.exponentialRampToValueAtTime(.0001, t0 + at + dur);
      o.connect(g).connect(AC.destination); o.start(t0 + at); o.stop(t0 + at + dur + .02);
    }
  } catch (e) { }
}
const SND = { ok: [[880, 0, .08], [1320, .05, .12]], bad: [[200, 0, .2]], tick: [[700, 0, .04]], done: [[660, 0, .16], [990, .08, .3]], level: [[523, 0, .22], [659, .12, .22], [784, .24, .22], [1047, .36, .55]], soft: [[440, 0, .2], [330, .12, .35]] };
const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) { } };

let tT = 0;
export function toast(t, ms = 2400) { const el = $('toast'); el.textContent = t; el.classList.add('show'); clearTimeout(tT); tT = setTimeout(() => el.classList.remove('show'), ms); }

function levelFx(l) {
  const el = $('lvlup'); $('lvN').textContent = l; el.hidden = false;
  requestAnimationFrame(() => el.classList.add('show')); tone(SND.level); buzz([20, 40, 20]);
  clearTimeout(el._t); el._t = setTimeout(hideLevel, 2000);
}
function hideLevel() { const el = $('lvlup'); el.classList.remove('show'); setTimeout(() => { el.hidden = true; }, 250); }
// любое изменение XP: сохранить и показать новый уровень, если он наступил
function gain(fn, delay = 700) {
  const l0 = lvlInfo(D.xp).l, r = fn(); save();
  const l1 = lvlInfo(D.xp).l; if (l1 > l0) setTimeout(() => levelFx(l1), delay);
  return r;
}

/* ---------- лист снизу ---------- */
let shT = 0;
function sheet(html, lock) { clearTimeout(shT); const bg = $('sheet'); $('sheetIn').innerHTML = html; bg.dataset.lock = lock ? '1' : ''; bg.hidden = false; requestAnimationFrame(() => bg.classList.add('show')); }
function closeSheet() { const bg = $('sheet'); bg.classList.remove('show'); shT = setTimeout(() => { bg.hidden = true; $('sheetIn').innerHTML = ''; }, 220); }
export const isBusy = () => !$('sheet').hidden || !$('game').hidden || /INPUT|TEXTAREA/.test((document.activeElement || {}).tagName || '');

/* ---------- день, ночь ---------- */
const toMin = s => { const [a, b] = String(s || '23:30').split(':').map(Number); return a * 60 + b; };
const abs = m => m < 300 ? m + 1440 : m;                  // минуты от полуночи, ночь после 0:00 — «продолжение» вечера
const nowMin = (d = new Date()) => d.getHours() * 60 + d.getMinutes();
const nightKey = (d = new Date()) => d.getHours() < 5 ? shift(dkey(d), -1) : dkey(d);
const bedWindow = (d = new Date()) => abs(nowMin(d)) >= abs(toMin(D.bedT)) - 30;
const fmtH = v => { const h = Math.floor(v), m = Math.round((v - h) * 60); return m ? h + ' ч ' + pad(m) : h + ' ч'; };

export function ensureDay() {
  const d = today();
  if (UI.skipDay !== d) { UI.skip = []; UI.skipDay = d; }
  if (!D.open[d]) D.open[d] = Date.now();
  if (!D.vid[d]) {                                          // видео на канал — каждый будний день
    D.vid[d] = 1; const wd = new Date().getDay();
    if (wd > 0 && wd < 6 && !plan(d).some(x => /видео/i.test(x.t))) addTask(d, VIDT, { xp: 40, c: 'int' });
  }
  const old = shift(d, -30);
  for (const k of ['open', 'vid']) for (const x of Object.keys(D[k])) if (x < old) delete D[k][x];
  autoClean(); if (!UI.first) save();   // пока не выбран источник данных — ничего не пишем
}

function nextStep() {
  const now = new Date(), d = today();
  if (bedWindow(now)) { const n = D.nt[nightKey(now)]; return n && n.bed ? { k: 'slept', at: n.bed } : { k: 'bed' }; }
  const p = plan(d), open = p.filter(x => !x.done);
  if (!open.length) return { k: p.length ? 'closed' : 'empty' };
  const f = D.focus[d], t = hm(now);
  const rank = q => f && q.t === f.t ? 0 : q.time && q.time <= t ? 1 : q.pin ? 2 : q.time ? 3 : 4;
  const s = open.slice().sort((a, b) => rank(a) - rank(b) || (rank(a) === 4 ? b.xp - a.xp : byTime(a, b)));
  const q = s.find(x => !UI.skip.includes(x.id)) || s.find(x => x.id === UI.skip[0]) || s[0];
  return { k: 'task', q, r: rank(q), why: rank(q) === 0 ? f.why : '' };
}

/* ---------- «Сейчас» ---------- */
function pathShort() { const ms = cleanMs(), d = Math.floor(ms / DAY); return d >= 1 ? d + ' ' + plural(d, 'день', 'дня', 'дней') : Math.floor(ms / 36e5) + ' ч'; }

function cardHtml(s) {
  const body = (when, title, why, extra = '') => `<div class="cbody" id="cbody"><span class="when">${when}</span><h2 class="title">${title}</h2>${why ? `<p class="why">${why}</p>` : ''}${extra}</div>`;
  if (s.k === 'task') {
    const q = s.q, lb = s.r === 0 ? '★ Главное сейчас' : s.r === 1 ? 'Просрочено · ' + q.time : s.r === 2 ? '★ Важное' : q.time ? 'Следующее · ' + q.time : 'Следующее';
    return body(lb, esc(q.t), esc(s.why), `<div class="chips"><span class="chip xp">+${q.xp} XP</span>${q.time && s.r !== 1 && s.r !== 3 ? `<span class="chip">${q.time}</span>` : ''}</div>`) +
      `<div class="gain" id="gain" aria-hidden="true"></div><div class="acts"><button class="btn-main" data-a="done" data-id="${q.id}">Сделано</button><button class="btn-text" data-a="later" data-id="${q.id}">Потом</button></div>`;
  }
  if (s.k === 'bed') return body('Отбой · ' + D.bedT, 'Ложусь спать', 'Телефон — в другую комнату. Дыши медленно: вдох 4, выдох 6.') +
    `<div class="gain" id="gain" aria-hidden="true"></div><div class="acts"><button class="btn-main" data-a="bed">Ложусь спать</button></div>`;
  if (s.k === 'slept') return body('Ночь', 'Спокойной ночи', 'Отбой отмечен в ' + hm(new Date(s.at)) + '.');
  if (s.k === 'closed') {
    const ds = plan(today()).filter(x => x.done), sum = ds.reduce((t, x) => t + (x.gx || x.xp), 0);
    return body('Сегодня', 'День закрыт', ds.length + ' ' + plural(ds.length, 'дело', 'дела', 'дел') + ' · +' + fmt(sum) + ' XP. Отбой в ' + D.bedT + '.');
  }
  return body('Сегодня', 'Плана пока нет', 'Напиши Claude, что делаешь сегодня, — дела появятся здесь.');
}

function carryList() {
  const t = today(), have = new Set(plan(t).map(x => x.t)), out = [];
  for (let i = 1; i <= 7; i++) { const k = shift(t, -i); for (const q of D.plans[k] || []) if (!q.done && !have.has(q.t)) { have.add(q.t); out.push([k, q]); } }
  return out;
}

function listHtml() {
  const p = plan(today()).slice().sort((a, b) => a.done - b.done || byTime(a, b)), carry = carryList();
  return `<div class="list">${p.map(q => `<div class="it${q.done ? ' done' : ''}"><button class="ck" data-a="tog" data-id="${q.id}" aria-label="${q.done ? 'Вернуть в план' : 'Сделано'}"><i>${CHECK}</i></button><button class="tx" data-a="opt" data-id="${q.id}">${q.time ? `<span class="tm">${q.time}</span>` : ''}${q.pin ? '<span class="star">★</span> ' : ''}${esc(q.t)}</button><span class="xp">${q.xp}</span></div>`).join('')}
  ${carry.length ? `<button class="carry" data-a="carry">С прошлых дней: ${carry.length} — перенести на сегодня</button>` : ''}
  <form class="add" id="addF"><input id="newT" placeholder="Новое дело, напр. 14:00 звонок" enterkeyhint="done" autocomplete="off" aria-label="Новое дело"><button class="addb" aria-label="Добавить">+</button></form></div>`;
}

function sleepTxt() {
  const h = D.hd[today()] || {}; if (h.sleep) return fmtH(h.sleep);
  const n = D.nt[shift(today(), -1)], o = D.open[today()];
  if (n && n.bed && o) { const v = (o - n.bed) / 36e5; if (v >= 3 && v <= 14) return '≈ ' + fmtH(v); }
  return '—';
}

function renderNow(anim) {
  const L = lvlInfo(D.xp), s = nextStep(), p = plan(today()), open = p.filter(x => !x.done).length, rest = open - (s.k === 'task' ? 1 : 0);
  const date = cap(new Date().toLocaleDateString('ru-RU', { weekday: 'short', day: 'numeric', month: 'long' }));
  const h = D.hd[today()] || {};
  const more = rest > 0 ? 'Ещё ' + rest + ' ' + plural(rest, 'дело', 'дела', 'дел') + ' сегодня' : p.length ? 'Весь день' : 'Добавить дело';
  $('s-now').innerHTML = `
  <div class="top"><span class="date">${date}</span><button class="pill" data-a="path"><span class="k" lang="ja">道</span>${pathShort()}</button></div>
  <button class="lvl" data-a="go" data-t="me" aria-label="Уровень ${L.l}"><b>Ур. ${L.l}</b><span class="bar"><i id="lvBar" style="width:${L.cur / L.need * 100}%"></i></span><span class="num">${fmt(L.cur)} / ${fmt(L.need)}</span></button>
  <section class="card${s.k === 'task' || s.k === 'bed' ? '' : ' calm'}">${cardHtml(s)}</section>
  <button class="more" data-a="list" aria-expanded="${UI.open}"><span>${more}</span><span class="mute">${UI.open ? 'свернуть' : '›'}</span></button>
  ${UI.open ? listHtml() : ''}
  <div class="bodyrow"><span>Шаги <b class="num">${h.steps ? fmt(h.steps) : '—'}</b></span><span>Сон <b class="num">${sleepTxt()}</b></span><button class="sync" data-a="hp" aria-label="Шаги и сон из iPhone">⟳</button></div>`;
  const b = $('cbody');
  if (anim && b && !RM) { b.classList.add('in'); requestAnimationFrame(() => requestAnimationFrame(() => b.classList.remove('in'))); }
}

const findTask = id => plan(today()).find(x => x.id === id);

function doneMain(btn) {
  const q = findTask(btn.dataset.id); if (!q || q.done) return;
  btn.disabled = true;
  const l0 = lvlInfo(D.xp).l, xp = gain(() => complete(q), RM ? 200 : 850);
  tone(SND.done); buzz(15);
  const g = $('gain'); if (g) { g.textContent = '+' + xp + ' XP'; g.classList.add('show'); }
  const b = $('cbody'); if (b) b.classList.add('out');
  const L = lvlInfo(D.xp), bar = $('lvBar'); if (bar) bar.style.width = (L.l > l0 ? 100 : L.cur / L.need * 100) + '%';
  setTimeout(() => renderNow(true), RM ? 200 : 900);
}

function bed() {
  const k = nightKey(); if (D.nt[k] && D.nt[k].bed) return;
  const xp = abs(nowMin()) <= abs(toMin(D.bedT)) + 15 ? 20 : 10;
  gain(() => { D.nt[k] = { bed: Date.now() }; D.xp += xp; });
  for (const x of Object.keys(D.nt)) if (x < shift(today(), -60)) delete D.nt[x];
  save(); tone(SND.soft); toast('Отбой отмечен · +' + xp + ' XP'); renderNow(true);
}

function toggle(id) {
  const q = findTask(id); if (!q) return;
  if (q.done) { undo(q); save(); toast('Вернул в план'); }
  else { const xp = gain(() => complete(q), 300); tone(SND.done); buzz(15); toast('+' + xp + ' XP'); }
  renderNow();
}

function optSheet(id) {
  const q = findTask(id); if (!q) return;
  sheet(`<h3>${esc(q.t)}</h3><p class="mute">${q.time ? q.time + ' · ' : ''}${q.xp} XP</p><div class="col">${q.done
    ? `<button class="btn" data-a="undo" data-id="${id}">Вернуть в план (−${q.gx || q.xp} XP)</button>`
    : `<button class="btn" data-a="pin" data-id="${id}">${q.pin ? 'Снять ★' : '★ Важное'}</button><button class="btn" data-a="tmrw" data-id="${id}">Перенести на завтра</button><button class="btn danger" data-a="del" data-id="${id}">Удалить</button>`
    }<button class="btn-text" data-a="close">Закрыть</button></div>`);
}

function carry() {
  const t = today(), list = carryList();
  for (const [k, q] of list) { D.plans[k] = D.plans[k].filter(x => x !== q); plan(t).push(q); }
  plan(t).sort(byTime); save(); toast('Перенесено: ' + list.length); renderNow();
}

function addFromInput() {
  const el = $('newT'), v = (el && el.value || '').trim(); if (!v) return;
  const m = v.match(/^(\d{1,2})[:.](\d\d)\s+(.+)$/), time = m && +m[1] < 24 ? pad(+m[1]) + ':' + m[2] : '';
  const q = addTask(today(), m && time ? m[3] : v, { time });
  if (!q) { toast('Такое дело уже есть'); return; }
  save(); renderNow(); const n = $('newT'); if (n) n.focus();
}

/* шаги и сон: команда iPhone кладёт в буфер «PV steps=8432 sleep=7,4» */
function hpParse(t) {
  t = String(t || ''); const o = {};
  const st = t.match(/(?:steps?|шаги)\s*[=:]\s*(\d[\d\s\u00a0.,']*)/i), sl = t.match(/(?:sleep|сон)\s*[=:]\s*(\d+(?:[.,]\d+)?)/i);
  if (st) o.steps = parseInt(st[1].replace(/\D/g, ''));
  else if (/^\s*\d[\d\s\u00a0.,']{2,}\s*$/.test(t)) o.steps = parseInt(t.replace(/\D/g, ''));
  if (sl) { let v = parseFloat(sl[1].replace(',', '.')); if (v > 24) v = v <= 1440 ? v / 60 : v / 3600; if (v >= 1 && v <= 16) o.sleep = Math.round(v * 10) / 10; }
  return o.steps > 0 || o.sleep ? o : null;
}
function hpApply(o) {
  const d = today(), got = [];
  const xp = gain(() => {
    let x = 0;
    if (o.steps > 0) { x = setSteps(d, o.steps); got.push('шаги ' + fmt(o.steps)); }
    if (o.sleep) { (D.hd[d] || (D.hd[d] = {})).sleep = o.sleep; got.push('сон ' + fmtH(o.sleep)); }
    return x;
  });
  closeSheet(); toast(cap(got.join(' · ')) + (xp ? ' · +' + xp + ' XP' : '')); render();
}
async function hpSync() {
  let t = ''; try { t = await navigator.clipboard.readText(); } catch (e) { }
  const o = hpParse(t);
  if (o) { hpApply(o); return; }
  sheet(`<h3>Шаги и сон</h3><textarea id="hpIn" rows="3" placeholder="PV steps=8432 sleep=7,4 — или число шагов"></textarea><button class="btn-main" data-a="hpGo">Сохранить</button><button class="btn-text" data-a="close">Отмена</button>`);
}

/* ---------- «Путь» ---------- */
function calHtml() {
  const m = UI.cal || today().slice(0, 7), [y, mo] = m.split('-').map(Number), t = today();
  const off = (new Date(y, mo - 1, 1).getDay() + 6) % 7, n = new Date(y, mo, 0).getDate();
  let cells = '<span></span>'.repeat(off);
  for (let i = 1; i <= n; i++) {
    const k = m + '-' + pad(i), v = D.days[k];
    cells += `<span class="${[v === 'c' ? 'c' : v === 'f' ? 'f' : '', k === t ? 't' : '', k > t ? 'fut' : ''].join(' ').trim()}">${i}</span>`;
  }
  return `<section class="cal"><div class="calh"><button data-a="cal" data-v="-1" aria-label="Прошлый месяц">‹</button><b>${MONTHS[mo - 1]} ${y}</b><button data-a="cal" data-v="1" aria-label="Следующий месяц">›</button></div>
  <div class="calg">${['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map(x => `<i>${x}</i>`).join('')}${cells}</div></section>`;
}

function pathHtml() {
  const ms = cleanMs(), dd = Math.floor(ms / DAY), hh = Math.floor(ms % DAY / 36e5), since = new Date(D.cleanSince);
  const rules = Object.entries(D.rules).filter(([, v]) => v);
  const dt = x => new Date(x).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }) + ', ' + hm(new Date(x));
  return `<section class="pathsec" id="pathSec"><h2 class="sech">Путь</h2>
  <div class="count"><b class="num">${dd}</b><span>${plural(dd, 'день', 'дня', 'дней')} ${hh} ч без срыва</span><small>с ${since.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}, ${hm(since)}</small></div>
  <div class="stats"><div><b class="num">${bestDays()}</b><span>рекорд</span></div><div><b class="num">${clean30()}/30</b><span>за 30 дней</span></div><div><b class="num">${totalClean()}</b><span>чистых всего</span></div></div>
  ${calHtml()}
  <section class="rule"><b>Без порно и без мастурбации.</b><p>Срыв — порно (в т.ч. «просто посмотреть»), мастурбация, оргазм рукой, «почти до конца».</p><p>Не срыв — поллюция во сне, утренняя эрекция, возбуждение без действий, секс и ласки с девушкой.</p></section>
  ${rules.length ? `<section class="rules"><h3>Мои правила</h3>${rules.map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</section>` : ''}
  <div class="pacts"><button class="btn-lapse" data-a="lapse">Был срыв</button><button class="btn-text" data-a="start">Изменить начало</button></div>
  ${D.lapses.length ? `<section class="lapses"><h3>Срывы</h3>${D.lapses.slice(0, 3).map(L => `<div><span class="mute">${dt(L.at)} · после ${L.dd} ${plural(L.dd, 'дня', 'дней', 'дней')}${L.first ? ' · ' + esc(L.first) : ''}</span>${L.lesson ? `<b>${esc(L.lesson)}</b>` : ''}</div>`).join('')}</section>` : ''}</section>`;
}

const localDT = d => dkey(d) + 'T' + hm(d);
function lapseRead() { const s = UI.lp, a = $('lpAt'), l = $('lpL'); if (a) s.at = a.value; if (l) s.lesson = l.value; }
function lapseSheet() {
  const s = UI.lp;
  sheet(`<h3>Был срыв</h3>
  <div class="seg"><button data-a="lpW" data-v="now" aria-pressed="${s.when === 'now'}">Сейчас</button><button data-a="lpW" data-v="earlier" aria-pressed="${s.when !== 'now'}">Раньше</button></div>
  ${s.when !== 'now' ? `<input type="datetime-local" id="lpAt" value="${s.at || localDT(new Date(Date.now() - 36e5))}" max="${localDT(new Date())}" aria-label="Когда">` : ''}
  <p class="lbl">С чего началось</p><div class="chips2">${FIRSTS.map(f => `<button data-a="lpF" data-v="${esc(f)}" aria-pressed="${s.first === f}">${esc(f)}</button>`).join('')}</div>
  <p class="lbl">Правило на это звено</p><input id="lpL" value="${esc(s.lesson != null ? s.lesson : D.rules[s.first] || '')}" placeholder="Если …, то сразу …" aria-label="Правило">
  <button class="btn-main lapse" data-a="lpGo">Записать</button><button class="btn-text" data-a="close">Отмена</button>`);
}
function lapseGo() {
  lapseRead(); const s = UI.lp, at = s.when === 'now' ? Date.now() : new Date(s.at).getTime();
  if (!at || at > Date.now() + 6e4) { toast('Проверь время'); return; }
  if (at <= D.cleanSince) { toast('Это раньше начала отсчёта'); return; }
  const best = bestDays();
  gain(() => relapse(at, { first: s.first, lesson: (s.lesson || '').trim() }));
  render(); tone(SND.soft);
  sheet(`<h3>Записано</h3><p>Отсчёт заново. За 30 дней: ${clean30()}/30 — один срыв эту цифру почти не двигает. Рекорд ${best} ${plural(best, 'день', 'дня', 'дней')} остаётся твоим.</p><p class="mute">+5 XP за честность.</p><button class="btn-main" data-a="close">Дальше</button>`);
}
function startSheet() {
  sheet(`<h3>Начало отсчёта</h3><input type="datetime-local" id="stAt" value="${localDT(new Date(D.cleanSince))}" max="${localDT(new Date())}" aria-label="Начало отсчёта"><button class="btn-main" data-a="stGo">Сохранить</button><button class="btn-text" data-a="close">Отмена</button>`);
}

/* ---------- «Я» ---------- */
function renderMe() {
  const L = lvlInfo(D.xp), t = today(), wk = [];
  for (let i = 6; i >= 0; i--) { const k = shift(t, -i), ds = (D.plans[k] || []).filter(x => x.done); const gx = D.g.xp[k] || {}; wk.push({ k, n: ds.length, xp: ds.reduce((s, x) => s + (x.gx || x.xp), 0) + (gx.de || 0) + (gx.fun || 0) }); }
  const mx = Math.max(1, ...wk.map(x => x.xp)), n7 = wk.reduce((s, x) => s + x.n, 0);
  const bak = D.bakAt ? Math.floor((Date.now() - D.bakAt) / DAY) : null;
  $('s-me').innerHTML = `
  <div class="lvbig"><span class="mute">Уровень</span><b class="num">${L.l}</b><span class="bar"><i style="width:${L.cur / L.need * 100}%"></i></span><span class="mute num">${fmt(L.cur)} / ${fmt(L.need)} XP до ${L.l + 1}-го</span></div>
  <div class="stats"><div><b class="num">${fmt(D.xp)}</b><span>XP всего</span></div><div><b class="num">${fmt(D.done)}</b><span>дел сделано</span></div><div><b class="num">${n7}</b><span>за 7 дней</span></div></div>
  <section class="week" aria-label="XP по дням недели">${wk.map(x => `<div><em class="num">${x.xp || ''}</em><i style="height:${Math.max(x.xp ? 6 : 2, x.xp / mx * 100)}%"></i><span>${cap(parseD(x.k).toLocaleDateString('ru-RU', { weekday: 'short' }))}</span></div>`).join('')}</section>
  ${pathHtml()}
  <section class="set">
    <label class="li"><span>Отбой</span><input type="time" id="bedT" value="${D.bedT}"></label>
    <label class="li"><span>Рост, см</span><input type="number" inputmode="decimal" id="bodyH" value="${D.body.h || ''}" placeholder="—"></label>
    <label class="li"><span>Вес, кг</span><input type="number" inputmode="decimal" id="bodyW" value="${D.body.w || ''}" placeholder="—"></label>
    <div class="li"><span>Звук</span><button class="sw${D.sound ? ' on' : ''}" data-a="snd" role="switch" aria-checked="${D.sound}" aria-label="Звук"><i></i></button></div>
  </section>
  <section class="set">
    <button class="li" data-a="bak"><span>Сохранить копию в файл</span><span class="mute">${bak == null ? 'ещё не было' : bak === 0 ? 'сегодня' : bak + ' дн. назад'}</span></button>
    <button class="li" data-a="res"><span>Восстановить из файла</span><span class="mute">›</span></button>
    <button class="li" data-a="gs"><span>Синхронизация с ПК</span><span class="mute">${gs.on() ? (gs.err ? 'ошибка: ' + esc(gs.err) : gs.at() ? 'вкл · ' + hm(new Date(gs.at())) : 'вкл') : 'выкл'}</span></button>
    <button class="li" data-a="toOld"><span>Открыть старую версию</span><span class="mute">›</span></button>
  </section>
  <p class="ver">Путь Воина 2 · ${document.querySelector('meta[name="pv-build"]').content}</p>`;
}

/* ---------- игры ---------- */
let GR = null, VOICE = null;     // текущая игра: { g, timers }
function renderGames() {
  const t = D.g.xp[today()] || {};
  const card = g => `<button class="gcard" data-a="game" data-g="${g.id}"><b>${g.name}</b><span>${g.sub}</span><em>${esc(g.stat(D.g) || '')}</em></button>`;
  const part = (k, title) => `<div class="gh"><h2>${title}</h2><span class="mute num">+${t[k] || 0} / ${CAP[k]} XP</span></div><div class="ggrid">${GAMES.filter(g => g.kind === k).map(card).join('')}</div>`;
  $('s-games').innerHTML = part('de', 'Немецкий') + part('fun', 'Отвлечься');
}
function say(text) {
  if (!D.sound || !window.speechSynthesis) return;
  try {
    const u = new SpeechSynthesisUtterance(text); u.lang = 'de-DE'; u.rate = .95;
    VOICE = VOICE || speechSynthesis.getVoices().find(v => /^de/i.test(v.lang)); if (VOICE) u.voice = VOICE;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  } catch (e) { }
}
function stopGame() { if (!GR) return; for (const t of GR.timers) { clearInterval(t); clearTimeout(t); } GR.timers = []; try { speechSynthesis.cancel(); } catch (e) { } }
function openGame(id) {
  const g = GAMES.find(x => x.id === id); if (!g) return;
  stopGame(); GR = { g, timers: [] };
  $('gName').textContent = g.name; $('gHud').textContent = ''; $('game').hidden = false;
  const body = $('gBody'); body.onclick = null; body.innerHTML = ''; body.scrollTop = 0;
  g.run(body, {
    G: D.g, today: today(), say, save,
    ok: () => { tone(SND.ok); buzz(10); }, bad: () => { tone(SND.bad); buzz([30, 40, 30]); }, tick: () => tone(SND.tick),
    hud: t => { $('gHud').textContent = t; },
    every: (f, ms) => GR.timers.push(setInterval(f, ms)), after: (f, ms) => GR.timers.push(setTimeout(f, ms)),
    done: r => gameDone(g, r),
  });
}
function gameDone(g, r) {
  stopGame();
  const t = D.g.xp[today()] || (D.g.xp[today()] = {}), left = Math.max(0, CAP[g.kind] - (t[g.kind] || 0)), xp = Math.min(Math.max(0, r.xp | 0), left);
  if (xp) gain(() => { t[g.kind] = (t[g.kind] || 0) + xp; D.xp += xp; }, 600); else save();
  tone(r.isBest ? SND.level : SND.done);
  $('gHud').textContent = '';
  const body = $('gBody'); body.onclick = null;
  body.innerHTML = `<div class="gres"><b class="num">${esc(r.score)}</b>${r.isBest ? '<em>Новый рекорд</em>' : r.best ? `<span class="mute">рекорд ${esc(r.best)}</span>` : ''}
    ${r.line ? `<p class="mute">${esc(r.line)}</p>` : ''}<p class="gxp">${xp ? '+' + xp + ' XP' : r.xp > 0 ? 'XP из игр на сегодня набран' : ''}</p>
    <button class="btn-main" data-a="gAgain">Ещё раз</button><button class="btn-text" data-a="gClose">Готово</button></div>`;
}
function closeGame() { stopGame(); GR = null; $('game').hidden = true; render(); }

/* ---------- копия файлом ---------- */
async function backupFile() {
  const name = 'put-voina-' + today() + '.json', blob = new Blob([JSON.stringify(backupObj())], { type: 'application/json' });
  const ok = () => { D.bakAt = Date.now(); save(); renderMe(); };
  try {
    const f = new File([blob], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f] }); ok(); toast('Копия сохранена'); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); ok(); toast('Файл копии скачан');
}
async function fileChosen(f) {
  let o; try { o = JSON.parse(await f.text()); } catch (e) { toast('Файл не подошёл'); return; }
  const s = o && (o.s || o), ok = (o && o.app === 'put-voina-v2' && o.d) || (s && s.xp != null);
  if (!ok) { toast('Файл не подошёл'); return; }
  const at = o.at || (s && s.ts), src = 'Копия';
  UI.pending = o;
  if (UI.first) { restoreGo(); return; }
  const when = at ? ' от ' + new Date(at).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : '';
  sheet(`<h3>Восстановить?</h3><p>${src}${when}. Данные на этом телефоне заменятся.</p><button class="btn-main" data-a="resGo">Заменить</button><button class="btn-text" data-a="close">Отмена</button>`);
}
function restoreGo() { if (!restoreObj(UI.pending)) { toast('Файл не подошёл'); return; } UI.pending = null; UI.first = false; ensureDay(); save(); closeSheet(); toast('Данные на месте'); sync(true); render(); }

export function firstRun() {
  UI.first = true;
  sheet(`<h3>Где твой прогресс?</h3><p class="mute">Удобнее всего открыть новую версию из старой: ⚙ → «Новая версия» — данные общие. Или:</p>
  <input id="gsCode" placeholder="Код синхронизации PV1.…" autocomplete="off" aria-label="Код синхронизации"><button class="btn" data-a="gsGo">Подключить синхронизацию</button>
  <button class="btn" data-a="res">Выбрать файл копии</button><button class="btn-text" data-a="new">Начать с нуля</button>`, true);
}

/* ---------- синхронизация: «два разных прогресса» ---------- */
let GSP = null;
export function gsAsk(L, R) {
  GSP = [L, R]; const lv = o => 'ур. ' + lvlInfo(+o.s.xp || 0).l + ' · ' + fmt(+o.s.quests || 0) + ' дел';
  sheet(`<h3>Два разных прогресса</h3><p>На этом телефоне: <b>${lv(L)}</b><br>В облаке: <b>${lv(R)}</b></p><button class="btn-main" data-a="gsM">Объединить</button><button class="btn" data-a="gsT">Взять из облака</button><button class="btn" data-a="gsL">Оставить этот</button>`, true);
}
async function gsPick(c) { if (!GSP) return; const [L, R] = GSP; GSP = null; closeSheet(); await gsChoose(c, L, R); UI.first = false; ensureDay(); save(); render(); toast(gs.err ? 'Ошибка: ' + gs.err : 'Готово'); }

/* ---------- данные из чата ---------- */
export async function sync(force) {
  if (UI.first) return;
  const l0 = lvlInfo(D.xp).l, x0 = D.xp, r = await pullRemote(force);
  if (!r) return;
  ensureDay(); save(); if (!isBusy()) render();
  const dx = D.xp - x0;
  if (r.n > 3) toast('От Claude: ' + r.n + ' обновлений' + (dx ? ' · +' + fmt(dx) + ' XP' : ''), 4000);
  else if (r.msg) toast('От Claude · ' + r.msg, 5000);
  const l1 = lvlInfo(D.xp).l; if (l1 > l0) setTimeout(() => levelFx(l1), 800);
}

/* ---------- навигация и события ---------- */
export function go(t) {
  UI.tab = t;
  for (const s of ['now', 'games', 'me']) $('s-' + s).hidden = s !== t;
  document.querySelectorAll('#tabs [data-t]').forEach(b => { b.classList.toggle('on', b.dataset.t === t); b.setAttribute('aria-current', b.dataset.t === t ? 'page' : 'false'); });
  render(); window.scrollTo(0, 0);
}
export function render() { ({ now: renderNow, games: renderGames, me: renderMe })[UI.tab](); }

const ACT = {
  go: a => go(a.dataset.t),
  path: () => { go('me'); const p = $('pathSec'); if (p) p.scrollIntoView({ block: 'start' }); },
  game: a => openGame(a.dataset.g), gAgain: () => { if (GR) openGame(GR.g.id); }, gClose: closeGame,
  done: a => doneMain(a),
  later: a => { UI.skip = UI.skip.filter(x => x !== a.dataset.id).concat(a.dataset.id); renderNow(true); },
  bed, list: () => { UI.open = !UI.open; renderNow(); }, tog: a => toggle(a.dataset.id), opt: a => optSheet(a.dataset.id), carry, hp: hpSync,
  hpGo: () => { const o = hpParse($('hpIn').value); if (o) hpApply(o); else toast('Не понял строку'); },
  undo: a => { const q = findTask(a.dataset.id); if (q) { undo(q); save(); } closeSheet(); renderNow(); },
  pin: a => { const q = findTask(a.dataset.id); if (q) { q.pin = q.pin ? 0 : 1; save(); } closeSheet(); renderNow(); },
  tmrw: a => { const t = today(), q = findTask(a.dataset.id); if (q) { D.plans[t] = plan(t).filter(x => x !== q); addTask(shift(t, 1), q.t, q); save(); toast('Перенесено на завтра'); } closeSheet(); renderNow(); },
  del: a => { const t = today(); D.plans[t] = plan(t).filter(x => x.id !== a.dataset.id); save(); closeSheet(); renderNow(); },
  cal: a => { const [y, m] = (UI.cal || today().slice(0, 7)).split('-').map(Number), d = new Date(y, m - 1 + +a.dataset.v, 1); UI.cal = d.getFullYear() + '-' + pad(d.getMonth() + 1); renderMe(); },
  lapse: () => { UI.lp = { when: 'now', first: '', lesson: null }; lapseSheet(); },
  lpW: a => { lapseRead(); UI.lp.when = a.dataset.v; lapseSheet(); },
  lpF: a => { lapseRead(); const was = UI.lp.first; UI.lp.first = was === a.dataset.v ? '' : a.dataset.v; if (!UI.lp.lesson || UI.lp.lesson === D.rules[was]) UI.lp.lesson = null; lapseSheet(); },
  lpGo: lapseGo,
  start: startSheet,
  stGo: () => { const t = new Date($('stAt').value).getTime(); if (!t || t > Date.now()) { toast('Проверь время'); return; } D.cleanSince = t; autoClean(); save(); closeSheet(); render(); toast('Начало отсчёта изменено'); },
  snd: () => { D.sound = !D.sound; save(); renderMe(); },
  bak: backupFile, res: () => $('fileIn').click(), resGo: restoreGo,
  new: () => { startFresh(); UI.first = false; ensureDay(); save(); closeSheet(); sync(true); render(); },
  toOld: () => { try { localStorage.setItem('pv_ver', '1'); } catch (e) { } location.href = '../'; },
  gs: () => gs.on()
    ? sheet(`<h3>Синхронизация с ПК</h3><p class="mute">${gs.err ? 'Ошибка: ' + esc(gs.err) : gs.at() ? 'Последняя: ' + new Date(gs.at()).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : ''}</p><button class="btn-main" data-a="gsNow">Синхронизировать</button><button class="btn danger" data-a="gsOff">Отключить</button><button class="btn-text" data-a="close">Закрыть</button>`)
    : sheet(`<h3>Синхронизация с ПК</h3><input id="gsCode" placeholder="Код PV1.… или токен GitHub" autocomplete="off" aria-label="Код синхронизации"><button class="btn-main" data-a="gsGo">Подключить</button><button class="btn-text" data-a="close">Отмена</button>`),
  gsGo: async () => {
    const v = ($('gsCode') || {}).value || ''; if (!v.trim()) { toast('Вставь код'); return; }
    toast('Подключаю…', 8000);
    try {
      await gsConnect(v); if (GSP) return;   // открыт выбор «два разных прогресса»
      if (!hasData()) { toast('В облаке пусто: ' + (gs.err || 'нет данных'), 4000); return; }
      UI.first = false; closeSheet(); ensureDay(); save(); render(); toast(gs.err ? 'Ошибка: ' + gs.err : 'Синхронизация включена'); sync(true);
    }
    catch (e) { toast('Не вышло: ' + e.message, 4000); }
  },
  gsNow: async () => { closeSheet(); toast('Синхронизирую…'); await gsRun(); render(); toast(gs.err ? 'Ошибка: ' + gs.err : 'Готово'); },
  gsOff: () => { gsOff(); closeSheet(); render(); toast('Синхронизация отключена'); },
  gsM: () => gsPick('m'), gsT: () => gsPick('t'), gsL: () => gsPick('l'),
  close: closeSheet,
};

export function bind() {
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-a]'); if (!a || !ACT[a.dataset.a]) return;
    e.preventDefault(); ACT[a.dataset.a](a);
  });
  document.addEventListener('submit', e => { if (e.target.id === 'addF') { e.preventDefault(); addFromInput(); } });
  document.addEventListener('change', e => {
    const id = e.target.id, v = e.target.value;
    if (id === 'bedT' && /^\d\d:\d\d$/.test(v)) { D.bedT = v; save(); toast('Отбой: ' + v); }
    if (id === 'bodyH' || id === 'bodyW') { const n = +String(v).replace(',', '.'); if (n > 0) D.body[id === 'bodyH' ? 'h' : 'w'] = Math.round(n * 10) / 10; else delete D.body[id === 'bodyH' ? 'h' : 'w']; save(); }
    if (id === 'fileIn') { const f = e.target.files[0]; e.target.value = ''; if (f) fileChosen(f); }
  });
  $('sheet').addEventListener('click', e => { if (e.target === $('sheet') && !$('sheet').dataset.lock) closeSheet(); });
  $('lvlup').addEventListener('click', hideLevel);
}
