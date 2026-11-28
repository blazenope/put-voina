// Данные: хранение на телефоне (общее со старой версией), уровень, план, путь без срыва.
export const OLD = 'putvoina_v1', DAY = 864e5;

/* ---------- даты и мелочи ---------- */
export const pad = n => String(n).padStart(2, '0');
export const dkey = (d = new Date()) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
export const today = () => dkey();
export const parseD = k => { const [a, b, c] = k.split('-').map(Number); return new Date(a, b - 1, c); };
export const shift = (k, n) => { const d = parseD(k); d.setDate(d.getDate() + n); return dkey(d); };
export const isDay = k => typeof k === 'string' && /^\d{4}-\d\d-\d\d$/.test(k);
export const hm = (d = new Date()) => pad(d.getHours()) + ':' + pad(d.getMinutes());
export const fmt = n => Math.round(n).toLocaleString('ru-RU');
// id квеста — из даты и названия: не меняется при перечитывании данных (синхронизация, другая вкладка)
export const tid = (d, t) => { let h = 5381; for (const ch of d + '|' + t) h = (h * 33 ^ ch.charCodeAt(0)) >>> 0; return h.toString(36); };
export function plural(n, a, b, c) { n = Math.abs(n) % 100; const m = n % 10; if (n > 10 && n < 20) return c; if (m > 1 && m < 5) return b; if (m === 1) return a; return c; }
export const clampXp = x => { x = Math.round(+x || 0); return x ? Math.max(5, Math.min(200, x)) : 0; };

/* ---------- уровень: та же формула, что в старой версии (всего до ур. L ≈ 111·(L−1)²) ---------- */
export const needOf = l => Math.round(111 * (2 * l - 1) / 10) * 10;
export function lvlInfo(xp) { let l = 1, acc = 0; while (xp >= acc + needOf(l)) { acc += needOf(l); l++; } return { l, cur: xp - acc, need: needOf(l) }; }

export const VIDT = 'Видео на канал: снять, смонтировать, выложить';
export const FIRSTS = ['Фото/замеры себя', 'Трогал себя «просто так»', 'Телефон в кровати', 'Рилсы/соцсети', '«Просто посмотреть» картинки', 'Лежал без дела', 'Один дома вечером', 'Не спал допоздна', 'Алкоголь', 'Другое'];
const STEPG = [[4000, 10], [7000, 20], [10000, 35], [14000, 50]];
export const stepsXp = n => STEPG.filter(g => n >= g[0]).reduce((t, g) => t + g[1], 0);

// цена дела по названию, если Claude не указал XP (шкала: мелочь 10–15, обычное 20–30, важное 40–60, подвиг 80+)
export function xpGuess(t) {
  const L = String(t || '').toLowerCase();
  if (/собеседован|vorstellungsgespr|подписал|договор|vertrag/.test(L)) return 80;
  if (/видео на канал|заявк|bewerb|заявлен|jobcenter|arbeitsagentur|antrag/.test(L)) return 40;
  if (/позвон.*(фирм|компан|работ|jobcenter)|звонок в/.test(L)) return 30;
  const mm = L.match(/(\d+)\s*(мин|minuten|min)/), hh = L.match(/(\d+(?:[.,]\d)?)\s*(час|ч\b)/);
  const mn = mm ? +mm[1] : hh ? parseFloat(hh[1].replace(',', '.')) * 60 : 0;
  if (mn) return mn <= 10 ? 10 : mn <= 20 ? 15 : mn <= 30 ? 20 : mn <= 60 ? 30 : 40;
  if (/тренировк|\bзал\b|пробеж|бег\b|бассейн|плаван/.test(L)) return 30;
  if (/lebenslauf|резюме|анкет|документ|бумаг|письмо|e-?mail|формуляр/.test(L)) return 25;
  if (/немец|deutsch|граммат|b2|урок|учёб|учеб|курс/.test(L)) return 20;
  if (/отжим|присед|подтяг|планк|пресс|растяж|зарядк/.test(L)) return 15;
  if (/вод[аыу]|стакан|витамин|зуб|заправ|душ|умыл|таблетк/.test(L)) return 10;
  return 20;
}

/* ---------- состояние ----------
   Общие данные лежат в формате старой версии: `putvoina_v1` (объект S) и `putvoina_v1_plan_ДАТА`.
   Обе версии читают и пишут одно и то же: отметил в любой — видно в другой. `pv2x` — только то, что нужно v2. */
const PK = OLD + '_plan_', EXT = 'pv2x', LEGACY = 'pv2';   // pv2x: служебное v2 и игры (рекорды, слова)
export const fresh = () => ({
  xp: 0, done: 0, cleanSince: Date.now(), best: 0, bestMs: 0, fellAt: 0, days: {}, lapses: [], rules: {},
  plans: {}, focus: {}, hd: {}, body: {}, bedT: '23:30', nt: {}, applied: [],
  open: {}, vid: {}, a2: [], sound: true, bakAt: 0, g: { best: {}, box: {}, xp: {}, cat: 'all' },
});
const isObj = x => x && typeof x === 'object' && !Array.isArray(x);
const readJ = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
const CAT = { str: /спорт|трен|отжим|присед|бег|пробеж|прогул|зал|душ|плаван|растяж|вело|ходьб|фитнес|шаг/i, int: /немец|deutsch|учеб|учит|курс|чита|книг|слов|ausbild|\beq\b|заявк|урок|b2|экзам|резюме|lebenslauf|bewerb|job|джоб|изуч|монтаж|видео/i, cha: /позвон|напис|друг|мам|пап|встреч|свидан|знаком|гост|девуш|сестр|созвон|общ/i };
const catOf = t => ['str', 'int', 'cha'].find(k => CAT[k].test(t)) || 'wil';
export let D = fresh();
let META = {}, SNAP = {}, TS = 0;          // поля плана, которые v2 не трогает; снимки, чтобы писать только изменённые дни
export const hooks = { saved: null };
export const hasData = () => { const s = readJ(OLD); return !!(s && s.xp != null); };
export const changedOutside = () => { const s = readJ(OLD); return !!(s && s.ts && s.ts !== TS); };

function fromOld(s, plans) {
  const d = fresh(), num = x => +x || 0, obj = x => isObj(x) ? x : {};
  d.xp = num(s.xp); d.done = num(s.quests);
  d.cleanSince = num(s.cleanSince) || Date.now(); d.best = num(s.best); d.bestMs = num(s.bestMs); d.fellAt = num(s.fellAt);
  d.days = { ...obj(s.days) }; d.rules = { ...obj(s.ifthen) }; d.focus = { ...obj(s.focus) }; d.body = { ...obj(s.body) };
  d.hd = JSON.parse(JSON.stringify(obj(s.hd)));
  if (/^\d\d:\d\d$/.test(s.bedT || '')) d.bedT = s.bedT;
  d.lapses = (Array.isArray(s.lapses) ? s.lapses : []).filter(x => x && x.at).map(x => ({ at: +x.at, dd: num(x.dd), first: x.first || '', trig: x.trig || '', halt: Array.isArray(x.halt) ? x.halt : [], lesson: x.lesson || '' }));
  d.applied = Array.isArray(s.applied) ? s.applied.slice() : [];
  for (const [k, v] of Object.entries(obj(s.nt))) if (v && v.bed) d.nt[k] = { bed: +v.bed };
  if (isDay(s.vidA)) d.vid[s.vidA] = 1;
  META = {}; SNAP = {};
  for (const [k, raw] of Object.entries(plans || {})) {
    const day = k.slice(-10); if (!isDay(day)) continue;
    let v = raw; try { if (typeof v === 'string') v = JSON.parse(v); } catch (e) { continue; }
    const list = Array.isArray(v) ? v : (v && v.tasks) || [], out = [];
    if (isObj(v)) { const { tasks, ...m } = v; META[day] = m; }
    for (const x of list) {
      if (!x || !x.t || out.some(y => y.t === x.t)) continue;
      let xp = clampXp(x.xp) || 25; if (!x.done && !x.xs && xp === 25) xp = xpGuess(x.t);
      const t = String(x.t).slice(0, 140), q = { id: tid(day, t), t, time: x.time || '', xp, c: x.c || '', done: !!x.done, pin: x.pin ? 1 : 0, _o: x };
      if (x.xs) q.xs = 1;
      if (q.done) q.gx = (x.aw && +x.aw.xp) || xp;
      out.push(q);
    }
    d.plans[day] = out.sort(byTime);
    SNAP[day] = JSON.stringify(out.map(toOldTask));
  }
  return d;
}
function toOldTask(q) {
  const o = Object.assign({}, q._o || {}, { t: q.t, time: q.time || '', xp: q.xp, c: q.c || (q._o && q._o.c) || catOf(q.t), done: !!q.done, pin: q.pin ? 1 : 0 });
  if (q.xs) o.xs = 1; else delete o.xs;
  if (q.done) { if (!o.aw || +o.aw.xp !== (q.gx || q.xp)) o.aw = { xp: q.gx || q.xp, g: 0, c: o.c }; }
  else { o.aw = null; o.lt = false; }
  return o;
}

export function load() {
  const s = readJ(OLD); if (!s || s.xp == null) return false;
  const plans = {};
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(PK)) plans[k] = localStorage.getItem(k); }
  D = fromOld(s, plans); TS = s.ts || 0;
  const x = readJ(EXT) || {};
  for (const k of ['open', 'vid']) if (isObj(x[k])) Object.assign(D[k], x[k]);
  if (Array.isArray(x.a2)) D.a2 = x.a2;
  D.sound = x.sound !== false; D.bakAt = +x.bakAt || 0;
  if (isObj(x.g)) for (const k of ['best', 'box', 'xp']) if (isObj(x.g[k])) D.g[k] = x.g[k];
  if (x.g && x.g.cat) D.g.cat = x.g.cat;
  mergeLegacy();
  return true;
}

export function save() {
  try {
    const s = readJ(OLD) || { v: 3 };
    Object.assign(s, { xp: D.xp, quests: D.done, cleanSince: D.cleanSince, best: D.best, bestMs: D.bestMs, days: D.days, ifthen: D.rules, focus: D.focus, hd: D.hd, body: D.body, bedT: D.bedT, applied: D.applied, ts: Date.now() });
    if (D.fellAt > (s.fellAt || 0)) { s.fellAt = D.fellAt; s.fell = true; }
    const L = Array.isArray(s.lapses) ? s.lapses : [];
    for (const x of D.lapses) { const o = L.find(y => +y.at === x.at); if (o) Object.assign(o, x); else L.push(Object.assign({ id: x.at }, x)); }
    s.lapses = L.sort((a, b) => b.at - a.at).slice(0, 60);
    s.nt = isObj(s.nt) ? s.nt : {};
    for (const [k, v] of Object.entries(D.nt)) if (v.bed) s.nt[k] = Object.assign({}, s.nt[k], { bed: v.bed });
    if (D.vid[today()]) s.vidA = today();
    localStorage.setItem(OLD, JSON.stringify(s)); TS = s.ts;
    for (const [d, ts] of Object.entries(D.plans)) {
      const tasks = ts.map(toOldTask), j = JSON.stringify(tasks);
      if (j === SNAP[d] || (!ts.length && SNAP[d] == null)) continue;
      SNAP[d] = j; localStorage.setItem(PK + d, JSON.stringify(Object.assign({ note: '', best: '' }, META[d], { tasks })));
    }
    for (const k of Object.keys(D.g.xp)) if (k < shift(today(), -14)) delete D.g.xp[k];
    localStorage.setItem(EXT, JSON.stringify({ open: D.open, vid: D.vid, a2: D.a2.slice(-300), sound: D.sound, bakAt: D.bakAt, g: D.g }));
  } catch (e) { return false; }
  if (hooks.saved) hooks.saved();
  return true;
}
export function startFresh() { localStorage.setItem(OLD, JSON.stringify({ v: 3, xp: 0, quests: 0, cleanSince: Date.now(), best: 0, bestMs: 0, days: {}, applied: [], ts: Date.now() })); load(); }

// сборка 1 (28.11) хранила всё отдельно в `pv2`: переносим сделанное оттуда один раз, сам ключ сохраняем как `pv2_b1`
function mergeLegacy() {
  const raw = localStorage.getItem(LEGACY); if (!raw) return;
  try {
    const L = JSON.parse(raw);
    for (const [d, list] of Object.entries(L.plans || {})) for (const q of list || []) {
      if (!q || !q.done || !isDay(d)) continue;
      const x = plan(d).find(y => y.t === q.t) || addTask(d, q.t, q);
      if (x && !x.done) complete(x, q.gx || q.xp);
    }
    for (const r of L.lapses || []) if (!D.lapses.some(y => Math.abs(y.at - r.at) < 6 * 36e5)) relapse(r.at, r);
    for (const [d, h] of Object.entries(L.hd || {})) { const t = D.hd[d] || (D.hd[d] = {}); if (+h.steps > (+t.steps || 0)) t.steps = +h.steps; if (h.sleep && !t.sleep) t.sleep = h.sleep; }
    for (const [k, v] of Object.entries(L.nt || {})) if (v && v.bed && !D.nt[k]) D.nt[k] = { bed: v.bed };
    save();
  } catch (e) { }
  localStorage.setItem(LEGACY + '_b1', raw); localStorage.removeItem(LEGACY);
}

// копия файлом в формате старой версии: её понимают обе
export function backupObj() {
  save(); const plans = {};
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(PK)) plans[k] = localStorage.getItem(k); }
  return { s: readJ(OLD), plans, v2x: readJ(EXT) };
}
export function restoreObj(o) {
  let s = o && (o.s || o), plans = (o && o.plans) || {};
  if (o && o.app === 'put-voina-v2' && o.d) { D = Object.assign(fresh(), o.d); META = {}; SNAP = {}; s = { v: 3 }; plans = {}; localStorage.setItem(OLD, JSON.stringify(s)); save(); return load(); }
  if (!s || s.xp == null) return false;
  localStorage.setItem(OLD, JSON.stringify(s));
  for (const [k, v] of Object.entries(plans)) if (k.startsWith(PK)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
  if (o.v2x) localStorage.setItem(EXT, JSON.stringify(o.v2x));
  return load();
}

/* ---------- план дня ---------- */
export const plan = d => D.plans[d] || (D.plans[d] = []);
export const byTime = (a, b) => (a.time || '99').localeCompare(b.time || '99');
export function addTask(d, t, o = {}) {
  t = String(t || '').trim().slice(0, 140); if (!t) return null;
  const p = plan(d); if (p.some(x => x.t === t)) return null;
  const q = { id: tid(d, t), t, time: /^\d\d:\d\d$/.test(o.time || '') ? o.time : '', xp: clampXp(o.xp) || xpGuess(t), c: o.c || '', done: false, pin: o.pin ? 1 : 0 };
  if (clampXp(o.xp)) q.xs = 1;
  p.push(q); p.sort(byTime); return q;
}
export function complete(q, xp) { if (q.done) return 0; if (xp) q.xp = xp; q.done = true; q.at = Date.now(); q.gx = q.xp; D.xp += q.xp; D.done++; return q.xp; }
export function undo(q) { if (!q.done) return; D.xp = Math.max(0, D.xp - (q.gx || q.xp)); D.done = Math.max(0, D.done - 1); q.done = false; delete q.at; delete q.gx; }

// «10 000 шагов», «10к шагов» в плане отмечаются сами, когда шагов хватает
export function stepsQuests(d, n) {
  let k = 0;
  for (const q of D.plans[d] || []) {
    if (q.done) continue;
    const m = q.t.toLowerCase().match(/(\d+(?:[\s\u00a0]\d{3})*)\s*(к|k|тыс\.?)?\s*шаг/);
    if (m && n >= parseInt(m[1].replace(/\D/g, '')) * (m[2] ? 1000 : 1)) { complete(q); k++; }
  }
  return k;
}
export function setSteps(d, n) {
  const h = D.hd[d] || (D.hd[d] = {}), old = +h.steps || 0;
  if (!(n > old)) return 0;
  h.steps = n; const x = stepsXp(n) - stepsXp(old); D.xp += x; stepsQuests(d, n); return x;
}

/* ---------- путь без срыва ---------- */
export const cleanMs = () => Math.max(0, Date.now() - D.cleanSince);
export const cleanDays = () => Math.floor(cleanMs() / DAY);
export const bestDays = () => Math.max(D.best || 0, Math.floor((D.bestMs || 0) / DAY), cleanDays());
export const totalClean = () => Object.values(D.days).filter(v => v === 'c').length;
export function autoClean() {
  const t = today(); let k = shift(dkey(new Date(D.cleanSince)), 1), n = 0;
  while (k < t && n++ < 400) { if (!D.days[k]) D.days[k] = 'c'; k = shift(k, 1); }
}
export function clean30() {
  const t = today(), start = dkey(new Date(D.cleanSince)); let n = 0;
  for (let i = 0; i < 30; i++) {
    const k = shift(t, -i);
    if (D.days[k] === 'c' || (k === t && D.days[k] !== 'f' && start < t)) n++;
  }
  return n;
}
export function relapse(at, x = {}) {
  if (!(at > D.cleanSince) || at > Date.now() + 6e4) return null;
  const ms = at - D.cleanSince, dd = Math.floor(ms / DAY);
  D.bestMs = Math.max(D.bestMs || 0, ms); D.best = Math.max(D.best || 0, dd);
  const r = { at, dd, first: x.first || '', trig: x.trig || '', halt: Array.isArray(x.halt) ? x.halt : [], lesson: x.lesson || '' };
  D.lapses.unshift(r); D.lapses.sort((a, b) => b.at - a.at); D.lapses = D.lapses.slice(0, 60);
  D.cleanSince = at; D.fellAt = at; D.days[dkey(new Date(at))] = 'f';
  const link = r.first && r.first !== 'Другое' ? r.first : r.trig;
  if (r.lesson && link) D.rules[link] = r.lesson;
  D.xp += 5;
  return r;
}
