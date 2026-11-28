// Мини-игры. Немецкий: «Слова» (с повторением по интервалам), «Пары», «der · die · das», «Фраза».
// Отвлечься: «Шульте», «Счёт». Каждая игра получает el (поле игры) и api (звук, голос, таймеры, итог).
import { WORDS, NOUNS, PHRASES } from './de.js';
import { parseD, DAY } from './data.js';

export const CAP = { de: 60, fun: 15 };   // XP из игр в день: немецкий / отвлечься
const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = (a, n) => shuffle(a).slice(0, n);
const sec = ms => (ms / 1000).toFixed(1).replace('.', ',') + ' с';
const CATS = [['all', 'Все'], ['s', 'Улица'], ['r', 'Разговор'], ['a', 'Бюро']];
const GAP = [0, 1, 2, 4, 7, 15];           // через сколько дней повторить слово в «коробке» 0…5
export const learned = G => WORDS.filter(w => ((G.box || {})[w[0]] || [0])[0] >= 3).length;

/* ---------- Слова: 10 карточек, немецкий ↔ русский, пример и голос после ответа ---------- */
function words(el, api) {
  const G = api.G; G.box = G.box || {};
  let cat = G.cat || 'all', round = [], i = 0, ok = 0, combo = 0;
  const pool = () => WORDS.filter(w => cat === 'all' || w[3] === cat);
  const box = w => G.box[w[0]] || [0, ''];
  const due = w => { const b = box(w); return !b[1] || (parseD(api.today) - parseD(b[1])) / DAY >= GAP[Math.min(b[0], 5)]; };
  function start() {
    const p = pool(), d = shuffle(p.filter(due)).sort((a, b) => box(a)[0] - box(b)[0]);
    round = d.slice(0, 10);
    if (round.length < 10) round = round.concat(pick(p.filter(w => !round.includes(w)), 10 - round.length));
    i = 0; ok = 0; combo = 0; card();
  }
  function card() {
    if (i >= round.length) return api.done({ score: ok + ' из ' + round.length, line: 'Выучено: ' + learned(G) + ' из ' + WORDS.length, xp: ok + (ok === round.length ? 3 : 0) });
    const w = round[i], de = Math.random() < .5, opts = shuffle([w, ...pick(pool().filter(x => x !== w), 3)]);
    let locked = false;
    el.innerHTML = `<div class="gchips">${CATS.map(c => `<button data-c="${c[0]}" aria-pressed="${cat === c[0]}">${c[1]}</button>`).join('')}</div>
      <div class="gprog"><i style="width:${i / round.length * 100}%"></i></div>
      <div class="gq"><b>${esc(de ? w[0] : w[1])}</b>${de ? '<button class="gsay" data-say aria-label="Произнести">▶</button>' : ''}</div>
      <div class="gopts">${opts.map((x, j) => `<button class="gopt" data-o="${j}">${esc(de ? x[1] : x[0])}</button>`).join('')}</div>
      <div class="gex" id="gex"></div>`;
    api.hud(combo > 1 ? 'серия ' + combo : (i + 1) + ' / ' + round.length);
    if (de) api.say(w[0]);
    el.onclick = e => {
      const c = e.target.closest('[data-c]'); if (c) { cat = G.cat = c.dataset.c; api.save(); start(); return; }
      if (e.target.closest('[data-say]')) { api.say(w[0]); return; }
      if (e.target.closest('[data-next]')) { i++; card(); return; }
      const b = e.target.closest('[data-o]'); if (!b || locked) return; locked = true;
      const right = opts[+b.dataset.o] === w;
      el.querySelectorAll('.gopt').forEach((n, j) => { if (opts[j] === w) n.classList.add('ok'); });
      if (right) { ok++; combo++; api.ok(); G.box[w[0]] = [Math.min(box(w)[0] + 1, 5), api.today]; }
      else { combo = 0; b.classList.add('bad'); api.bad(); G.box[w[0]] = [0, api.today]; }
      el.querySelector('#gex').innerHTML = `<p><b>${esc(w[0])}</b> — ${esc(w[1])}</p><p class="gsub">${esc(w[2])}</p>` + (right ? '' : '<button class="btn" data-next>Дальше</button>');
      if (!de) api.say(w[0]);
      api.save(); api.hud(combo > 1 ? 'серия ' + combo : (i + 1) + ' / ' + round.length);
      if (right) api.after(() => { i++; card(); }, 1400);
    };
  }
  start();
}

/* ---------- Пары: 6 слов на время, промах +2 с ---------- */
function pairs(el, api) {
  const set = pick(WORDS.filter(w => w[0].length <= 20 && w[1].length <= 26), 6), t0 = Date.now();
  let sel = null, left = set.length, miss = 0;
  el.innerHTML = `<div class="gpairs"><div>${shuffle(set).map(w => `<button class="gp" data-l="${esc(w[0])}">${esc(w[0])}</button>`).join('')}</div>
    <div>${shuffle(set).map(w => `<button class="gp" data-r="${esc(w[0])}">${esc(w[1])}</button>`).join('')}</div></div>`;
  api.every(() => api.hud(sec(Date.now() - t0 + miss * 2000)), 100);
  const shake = n => { n.classList.remove('shake'); void n.offsetWidth; n.classList.add('shake'); };
  el.onclick = e => {
    const b = e.target.closest('.gp'); if (!b || b.disabled) return;
    if (b.dataset.l != null) { el.querySelectorAll('[data-l]').forEach(n => n.classList.remove('sel')); b.classList.add('sel'); sel = b; api.say(b.dataset.l); return; }
    if (!sel) { shake(b); return; }
    if (b.dataset.r === sel.dataset.l) {
      for (const n of [sel, b]) { n.classList.remove('sel'); n.classList.add('gone'); n.disabled = true; }
      sel = null; api.ok();
      if (--left === 0) {
        const t = Date.now() - t0 + miss * 2000, G = api.G, best = G.best.pairs, nb = !best || t < best;
        if (nb) G.best.pairs = t; api.save();
        api.done({ score: sec(t), isBest: nb && !!best, best: best ? sec(Math.min(best, t)) : '', line: miss ? 'Промахов: ' + miss + ' (+2 с за каждый)' : 'Без промахов', xp: 5 + (miss ? 0 : 2) });
      }
    } else { miss++; api.bad(); shake(b); shake(sel); }
  };
}

/* ---------- der · die · das: 60 секунд, серия умножает очки ---------- */
function art(el, api) {
  const all = shuffle(['der', 'die', 'das'].flatMap(a => NOUNS[a].map(w => [a, w])));
  let k = 0, score = 0, combo = 0, left = 60;
  el.innerHTML = `<div class="gart"><b id="aw"></b><p class="gsub" id="afb">&nbsp;</p><div class="g3">${['der', 'die', 'das'].map(a => `<button data-x="${a}">${a}</button>`).join('')}</div></div>`;
  const word = () => { el.querySelector('#aw').textContent = all[k % all.length][1]; };
  const hud = () => api.hud(left + ' с · ' + score + (combo >= 5 ? ' · ×' + (combo >= 10 ? 3 : 2) : ''));
  word(); hud();
  api.every(() => { left--; hud(); if (left <= 0) finish(); }, 1000);
  el.onclick = e => {
    const b = e.target.closest('[data-x]'); if (!b || left <= 0) return;
    const [a, w] = all[k % all.length], fb = el.querySelector('#afb');
    if (b.dataset.x === a) { combo++; score += combo >= 10 ? 3 : combo >= 5 ? 2 : 1; api.ok(); fb.textContent = a + ' ' + w; fb.className = 'gsub good'; }
    else { combo = 0; api.bad(); fb.textContent = a + ' ' + w; fb.className = 'gsub miss'; }
    k++; word(); hud();
  };
  function finish() {
    left = 0; const G = api.G, best = G.best.art || 0, nb = score > best;
    if (nb) G.best.art = score; api.save();
    api.done({ score: score, isBest: nb && best > 0, best: best ? Math.max(best, score) : '', line: 'Очки за 60 секунд', xp: Math.min(12, Math.floor(score / 4)) });
  }
}

/* ---------- Фраза: собрать предложение из слов ---------- */
function phrase(el, api) {
  const set = pick(PHRASES, 5); let i = 0, ok = 0, tiles = [], built = [];
  function card() {
    if (i >= set.length) { api.G.best.phrase = (api.G.best.phrase || 0) + ok; api.save(); return api.done({ score: ok + ' из ' + set.length, line: 'Собрано фраз всего: ' + api.G.best.phrase, xp: ok * 2 }); }
    tiles = shuffle(set[i][0].split(' ').map((w, j) => ({ w, j }))); built = []; draw();
  }
  function draw(done) {
    el.innerHTML = `<div class="gprog"><i style="width:${i / set.length * 100}%"></i></div><p class="gru">${esc(set[i][1])}</p>
      <div class="gline">${built.map((t, k) => `<button class="gt" data-b="${k}">${esc(t.w)}</button>`).join('')}</div>
      <div class="gtiles">${tiles.map((t, k) => `<button class="gt" data-t="${k}"${built.includes(t) ? ' disabled' : ''}>${esc(t.w)}</button>`).join('')}</div>
      <div class="gex" id="gex">${done || ''}</div>`;
    api.hud((i + 1) + ' / ' + set.length);
  }
  el.onclick = e => {
    if (e.target.closest('[data-next]')) { i++; card(); return; }
    const t = e.target.closest('[data-t]'), b = e.target.closest('[data-b]');
    if (b && built.length < tiles.length) { built.splice(+b.dataset.b, 1); draw(); return; }
    if (!t || t.disabled || built.length >= tiles.length) return;
    built.push(tiles[+t.dataset.t]); api.tick();
    if (built.length < tiles.length) { draw(); return; }
    const de = set[i][0], right = built.map(x => x.w).join(' ') === de;
    if (right) { ok++; api.ok(); draw(`<p class="good">${esc(de)}</p>`); api.say(de); api.after(() => { i++; card(); }, 1800); }
    else { api.bad(); draw(`<p class="miss">Правильно:</p><p><b>${esc(de)}</b></p><button class="btn" data-next>Дальше</button>`); api.say(de); }
  };
  card();
}

/* ---------- Шульте: найти 1…25 по порядку ---------- */
function schulte(el, api) {
  const t0 = Date.now(); let next = 1;
  el.innerHTML = `<div class="gsch">${shuffle([...Array(25)].map((_, i) => i + 1)).map(n => `<button data-n="${n}">${n}</button>`).join('')}</div>`;
  api.every(() => api.hud('→ ' + next + ' · ' + sec(Date.now() - t0)), 100);
  el.onclick = e => {
    const b = e.target.closest('[data-n]'); if (!b || next > 25) return;
    if (+b.dataset.n !== next) { api.bad(); b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); return; }
    b.classList.add('done'); api.tick(); next++;
    if (next > 25) {
      const t = Date.now() - t0, G = api.G, best = G.best.schulte, nb = !best || t < best;
      if (nb) G.best.schulte = t; api.save();
      api.done({ score: sec(t), isBest: nb && !!best, best: best ? sec(Math.min(best, t)) : '', line: 'Таблица 5 × 5', xp: 3 });
    }
  };
}

/* ---------- Счёт: 60 секунд, ошибка −3 с ---------- */
function math(el, api) {
  let score = 0, left = 60, ans = 0;
  const r = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  el.innerHTML = `<div class="gart"><b id="mq"></b><p class="gsub" id="mfb">&nbsp;</p><div class="g3" id="m3"></div></div>`;
  function next() {
    const t = r(0, 2); let a, b, q;
    if (t === 0) { a = r(12, 89); b = r(5, 49); ans = a + b; q = a + ' + ' + b; }
    else if (t === 1) { a = r(20, 99); b = r(5, a - 5); ans = a - b; q = a + ' − ' + b; }
    else { a = r(3, 12); b = r(3, 9); ans = a * b; q = a + ' × ' + b; }
    const o = new Set([ans]); while (o.size < 3) { const d = ans + r(-10, 10); if (d >= 0 && d !== ans) o.add(d); }
    el.querySelector('#mq').textContent = q;
    el.querySelector('#m3').innerHTML = shuffle([...o]).map(v => `<button data-v="${v}">${v}</button>`).join('');
  }
  const hud = () => api.hud(left + ' с · ' + score);
  next(); hud();
  api.every(() => { left--; hud(); if (left <= 0) finish(); }, 1000);
  el.onclick = e => {
    const b = e.target.closest('[data-v]'); if (!b || left <= 0) return;
    const fb = el.querySelector('#mfb');
    if (+b.dataset.v === ans) { score++; api.ok(); fb.textContent = '+1'; fb.className = 'gsub good'; }
    else { left = Math.max(0, left - 3); api.bad(); fb.textContent = '−3 с'; fb.className = 'gsub miss'; }
    hud(); if (left <= 0) finish(); else next();
  };
  function finish() {
    left = 0; const G = api.G, best = G.best.math || 0, nb = score > best;
    if (nb) G.best.math = score; api.save();
    api.done({ score: score, isBest: nb && best > 0, best: best ? Math.max(best, score) : '', line: 'Примеров за 60 секунд', xp: Math.min(6, Math.floor(score / 4)) });
  }
}

export const GAMES = [
  { id: 'words', kind: 'de', name: 'Слова', sub: 'улица, разговор, бюро', run: words, stat: G => 'выучено ' + learned(G) + '/' + WORDS.length },
  { id: 'pairs', kind: 'de', name: 'Пары', sub: '6 пар на время', run: pairs, stat: G => G.best.pairs ? 'рекорд ' + sec(G.best.pairs) : '' },
  { id: 'art', kind: 'de', name: 'der · die · das', sub: '60 секунд', run: art, stat: G => G.best.art ? 'рекорд ' + G.best.art : '' },
  { id: 'phrase', kind: 'de', name: 'Фраза', sub: 'порядок слов', run: phrase, stat: G => G.best.phrase ? 'собрано ' + G.best.phrase : '' },
  { id: 'schulte', kind: 'fun', name: 'Шульте', sub: '1–25 по порядку', run: schulte, stat: G => G.best.schulte ? 'рекорд ' + sec(G.best.schulte) : '' },
  { id: 'math', kind: 'fun', name: 'Счёт', sub: '60 секунд', run: math, stat: G => G.best.math ? 'рекорд ' + G.best.math : '' },
];
