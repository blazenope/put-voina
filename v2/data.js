// Данные: хранение на телефоне, уровень, путь без срыва, перенос из старой версии.
export const KEY = 'pv2', OLD = 'putvoina_v1', DAY = 864e5;

/* ---------- даты и мелочи ---------- */
export const pad = n => String(n).padStart(2, '0');
export const dkey = (d = new Date()) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
export const today = () => dkey();
export const parseD = k => { const [a, b, c] = k.split('-').map(Number); return new Date(a, b - 1, c); };
export const shift = (k, n) => { const d = parseD(k); d.setDate(d.getDate() + n); return dkey(d); };
export const isDay = k => typeof k === 'string' && /^\d{4}-\d\d-\d\d$/.test(k);
export const hm = (d = new Date()) => pad(d.getHours()) + ':' + pad(d.getMinutes());
export const fmt = n => Math.round(n).toLocaleString('ru-RU');
export const uid = () => Math.random().toString(36).slice(2, 9);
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

/* ---------- состояние ---------- */
export const fresh = () => ({
  v: 1, xp: 0, done: 0,
  cleanSince: Date.now(), best: 0, bestMs: 0, days: {}, lapses: [], rules: {},
  plans: {}, focus: {}, hd: {}, body: {}, bedT: '23:30', nt: {}, open: {}, vid: {},
  applied: [], sound: true, bakAt: 0, mig: null,
});
const isObj = x => x && typeof x === 'object' && !Array.isArray(x);
function norm(o) {
  const d = Object.assign(fresh(), isObj(o) ? o : {});
  for (const k of ['days', 'rules', 'plans', 'focus', 'hd', 'body', 'nt', 'open', 'vid']) if (!isObj(d[k])) d[k] = {};
  for (const k of ['lapses', 'applied']) if (!Array.isArray(d[k])) d[k] = [];
  d.xp = +d.xp || 0; d.done = +d.done || 0; d.cleanSince = +d.cleanSince || Date.now();
  return d;
}
export let D = fresh();
export const setD = o => { D = norm(o); };
export function save() { try { localStorage.setItem(KEY, JSON.stringify(D)); return true; } catch (e) { return false; } }
export function loadLocal() { try { const r = localStorage.getItem(KEY); if (r) { D = norm(JSON.parse(r)); return true; } } catch (e) { } return false; }

/* ---------- план дня ---------- */
export const plan = d => D.plans[d] || (D.plans[d] = []);
export const byTime = (a, b) => (a.time || '99').localeCompare(b.time || '99');
export function addTask(d, t, o = {}) {
  t = String(t || '').trim().slice(0, 140); if (!t) return null;
  const p = plan(d); if (p.some(x => x.t === t)) return null;
  const q = { id: uid(), t, time: /^\d\d:\d\d$/.test(o.time || '') ? o.time : '', xp: clampXp(o.xp) || xpGuess(t), c: o.c || '', done: false, pin: o.pin ? 1 : 0 };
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
  const r = { id: at, at, dd, first: x.first || '', trig: x.trig || '', halt: Array.isArray(x.halt) ? x.halt : [], lesson: x.lesson || '' };
  D.lapses.unshift(r); D.lapses.sort((a, b) => b.at - a.at); D.lapses = D.lapses.slice(0, 60);
  D.cleanSince = at; D.days[dkey(new Date(at))] = 'f';
  const link = r.first && r.first !== 'Другое' ? r.first : r.trig;
  if (r.lesson && link) D.rules[link] = r.lesson;
  D.xp += 5;
  return r;
}

/* ---------- перенос из старой версии (localStorage или файл копии) ---------- */
export function readOld() {
  try {
    const r = localStorage.getItem(OLD); if (!r) return null;
    const s = JSON.parse(r); if (!s || s.xp == null) return null;
    const plans = {};
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(OLD + '_plan_')) plans[k] = localStorage.getItem(k); }
    return { s, plans };
  } catch (e) { return null; }
}
export function fromOld(s, plans) {
  const d = fresh(), num = x => +x || 0, obj = x => isObj(x) ? x : {};
  d.xp = num(s.xp); d.done = num(s.quests);
  d.cleanSince = num(s.cleanSince) || Date.now(); d.best = num(s.best); d.bestMs = num(s.bestMs);
  d.days = { ...obj(s.days) }; d.rules = { ...obj(s.ifthen) }; d.focus = { ...obj(s.focus) }; d.body = { ...obj(s.body) };
  d.hd = JSON.parse(JSON.stringify(obj(s.hd)));
  if (/^\d\d:\d\d$/.test(s.bedT || '')) d.bedT = s.bedT;
  d.lapses = (Array.isArray(s.lapses) ? s.lapses : []).filter(x => x && x.at).map(x => ({ id: +x.at, at: +x.at, dd: num(x.dd), first: x.first || '', trig: x.trig || '', halt: Array.isArray(x.halt) ? x.halt : [], lesson: x.lesson || '' }));
  d.applied = Array.isArray(s.applied) ? s.applied.slice() : [];
  for (const [k, v] of Object.entries(obj(s.nt))) if (v && v.bed) d.nt[k] = { bed: +v.bed };
  if (isDay(s.vidA)) d.vid[s.vidA] = 1;
  for (const [k, raw] of Object.entries(plans || {})) {
    const day = k.slice(-10); if (!isDay(day)) continue;
    let v = raw; try { if (typeof v === 'string') v = JSON.parse(v); } catch (e) { continue; }
    const out = [];
    for (const x of (Array.isArray(v) ? v : (v && v.tasks) || [])) {
      if (!x || !x.t || out.some(y => y.t === x.t)) continue;
      let xp = clampXp(x.xp) || 25; if (!x.done && !x.xs && xp === 25) xp = xpGuess(x.t);
      const q = { id: uid(), t: String(x.t).slice(0, 140), time: x.time || '', xp, c: x.c || '', done: !!x.done, pin: x.pin ? 1 : 0 };
      if (x.xs) q.xs = 1;
      if (q.done) q.gx = (x.aw && +x.aw.xp) || xp;
      out.push(q);
    }
    if (out.length) d.plans[day] = out.sort(byTime);
  }
  d.sound = s.sound !== false;
  d.mig = { from: 'v1', at: Date.now(), ts: num(s.ts) };
  return norm(d);
}
