// remote.json — дела и правки из чата с Claude. Каждое обновление применяется один раз (по id).
// Файл общий со старой версией: понимаем её поля, незнакомые пропускаем.
// applyRemote: null — уже применено, строка (может быть пустой) — применено сейчас.
import { D, today, isDay, plan, byTime, addTask, complete, clampXp, xpGuess, relapse, setSteps, plural, parseD, tid } from './data.js';

const V1 = ['sx', 'love', 'loveSet', 'kegel', 'oath', 'oathEdit', 'flags', 'wetUndo', 'bodyClear'];
const when = s => { const t = Date.parse(s); return t && t <= Date.now() + 6e4 ? t : 0; };
const dayName = d => parseD(d).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });

export function applyRemote(o) {
  if (!o || !o.id || D.applied.includes(o.id) || D.a2.includes(o.id)) return null;
  // обновление с полями только для старой версии: свою часть применяем, а id оставляем старой — она доприменит остальное
  // (её повтор общих полей ничего не удваивает: сделанные квесты и записанный срыв она пропускает)
  if (V1.some(k => o[k] != null)) D.a2.push(o.id); else D.applied.push(o.id);
  const msgs = [], d = isDay(o.date) ? o.date : today();

  if (o.cleanSince) { const t = when(o.cleanSince); if (t) D.cleanSince = t; }

  if (o.relapse && typeof o.relapse === 'object') {
    const r = o.relapse, t = r.at ? when(r.at) : Date.now();
    if (t && relapse(t, r)) msgs.push('Срыв записан, отсчёт заново');
  }

  if (o.chain && typeof o.chain === 'object') {
    const c = o.chain, t = c.at ? Date.parse(c.at) : (D.lapses[0] || {}).at;
    const L = t && D.lapses.find(x => Math.abs(x.at - t) < 6 * 36e5);
    if (L) {
      for (const k of ['first', 'trig', 'lesson']) if (c[k]) L[k] = String(c[k]);
      if (Array.isArray(c.halt)) L.halt = c.halt;
      if (c.dd != null) L.dd = +c.dd || 0;
      if (L.lesson && L.first && L.first !== 'Другое') D.rules[L.first] = L.lesson;
    }
  }

  if (o.days && typeof o.days === 'object') for (const [k, v] of Object.entries(o.days)) if (isDay(k) && (v === 'c' || v === 'f')) D.days[k] = v;

  if (Array.isArray(o.grants)) {
    const p = plan(d); let sum = 0, n = 0;
    for (const g of o.grants) {
      if (!g || !g.t) continue;
      const t = String(g.t).slice(0, 140); let q = p.find(x => x.t === t);
      if (q && q.done) continue;
      const xp = clampXp(g.xp) || xpGuess(t);
      if (!q) { q = { id: tid(d, t), t, time: /^\d\d:\d\d$/.test(g.time || '') ? g.time : '', xp, c: g.c || '', done: false, pin: 0 }; p.push(q); }
      sum += complete(q, xp); n++;
    }
    p.sort(byTime);
    if (n) msgs.push('+' + sum + ' XP за ' + n + ' ' + plural(n, 'дело', 'дела', 'дел'));
  }

  if (Array.isArray(o.remove)) for (const r of o.remove) {
    if (!r || !r.t) continue;
    const k = isDay(r.date) ? r.date : d;
    if (D.plans[k]) D.plans[k] = D.plans[k].filter(x => x.done || x.t !== r.t);
  }

  if (Array.isArray(o.tasks)) {
    let n = 0;
    for (const x of o.tasks) if (x && x.t && addTask(d, x.t, x)) n++;
    if (n) msgs.push('Новые дела на ' + (d === today() ? 'сегодня' : dayName(d)) + ': ' + n);
  }

  if (o.focus && o.focus.t) D.focus[d] = { t: String(o.focus.t), why: String(o.focus.why || '') };

  if (o.steps && typeof o.steps === 'object') {
    let x = 0;
    for (const [k, v] of Object.entries(o.steps)) { const n = Math.round(+v || 0); if (isDay(k) && k <= today() && n > 0) x += setSteps(k, n); }
    if (x) msgs.push('Шаги: +' + x + ' XP');
  }

  if (typeof o.bedT === 'string' && /^\d\d:\d\d$/.test(o.bedT)) D.bedT = o.bedT;
  if (o.body && typeof o.body === 'object') for (const k of ['len', 'gir', 'fl', 'fg', 'h', 'w']) { const v = +o.body[k]; if (v > 0) D.body[k] = Math.round(v * 10) / 10; }
  if (o.note) msgs.unshift(String(o.note));
  return msgs.join(' · ');
}

let last = 0;
export async function pullRemote(force) {
  if (!force && Date.now() - last < 6e4) return null;
  last = Date.now();
  try {
    const r = await fetch('../remote.json?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) return null;
    const j = await r.json(), out = []; let n = 0;
    for (const u of Array.isArray(j.updates) ? j.updates : [j]) { const m = applyRemote(u); if (m !== null) { n++; if (m) out.push(m); } }
    return n ? { n, msg: out.join('. ') } : null;
  } catch (e) { return null; }
}
