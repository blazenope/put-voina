const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');

function functionSource(name) {
  const start = html.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `missing function ${name}`);
  const open = html.indexOf('{', start);
  let depth = 0;
  let quote = '';
  let escaped = false;
  for (let i = open; i < html.length; i++) {
    const c = html[i];
    if (quote) {
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === quote) quote = '';
      continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      quote = c;
      continue;
    }
    if (c === '{') depth++;
    if (c === '}' && --depth === 0) return html.slice(start, i + 1);
  }
  throw new Error(`unterminated function ${name}`);
}

test('mergeO combines both-device gains and preserves best values and list entries', () => {
  const block = html.slice(html.indexOf('const MDELTA='), html.indexOf('/* снимок «как было»'));
  const context = {
    same: (a, b) => JSON.stringify(a) === JSON.stringify(b),
    stab: value => JSON.stringify(value, (key, item) =>
      item && typeof item === 'object' && !Array.isArray(item)
        ? Object.keys(item).sort().reduce((out, k) => (out[k] = item[k], out), {})
        : item),
    Date,
  };
  vm.runInNewContext(`${block};globalThis.merge=mergeO`, context);
  const base = {s: {ts: 10, xp: 100, gold: 100, quests: 10, best: 5, inv: [{id: 'base'}]}, plans: {}};
  const local = {s: {ts: 11, xp: 120, gold: 110, quests: 12, best: 6, inv: [{id: 'base'}, {id: 'local'}]}, plans: {}};
  const remote = {s: {ts: 12, xp: 115, gold: 130, quests: 13, best: 7, inv: [{id: 'base'}, {id: 'remote'}]}, plans: {}};

  const merged = context.merge(base, local, remote);
  assert.equal(merged.s.xp, 135);
  assert.equal(merged.s.gold, 140);
  assert.equal(merged.s.quests, 15);
  assert.equal(merged.s.best, 7);
  assert.deepEqual(Array.from(merged.s.inv, item => item.id).sort(), ['base', 'local', 'remote']);
});

test('mergeO adds dojo reps from both devices and keeps the best set', () => {
  const block = html.slice(html.indexOf('const MDELTA='), html.indexOf('/* снимок «как было»'));
  const context = {
    same: (a, b) => JSON.stringify(a) === JSON.stringify(b),
    stab: value => JSON.stringify(value),
    Date,
  };
  vm.runInNewContext(`${block};globalThis.merge=mergeO`, context);
  const base = {s: {ts: 1, wo: {pu: {tot: 10, best: 20}, h: {'2026-12-01': {pu: 10, sq: 0}}}}, plans: {}};
  const local = {s: {ts: 3, wo: {pu: {tot: 40, best: 25}, h: {'2026-12-01': {pu: 25, sq: 0}}}}, plans: {}};
  const remote = {s: {ts: 2, wo: {pu: {tot: 30, best: 30}, h: {'2026-12-01': {pu: 30, sq: 0}}}}, plans: {}};
  const merged = context.merge(base, local, remote).s.wo;
  assert.equal(merged.pu.tot, 60);
  assert.equal(merged.pu.best, 30);
  assert.equal(merged.h['2026-12-01'].pu, 45);
});

test('plan writes report quota failures and quest completion snapshots before mutation', () => {
  const putPlan = functionSource('putPlan');
  let message = '';
  const storageContext = {
    KEY: 'putvoina_v1',
    planKey: day => `putvoina_v1_plan_${day}`,
    localStorage: {setItem() { throw new Error('quota'); }},
    toast: text => { message = text; },
  };
  vm.runInNewContext(`${putPlan};globalThis.put=putPlan`, storageContext);
  assert.equal(storageContext.put('2026-01-01', {tasks: []}), false);
  assert.match(message, /Не удалось сохранить план/);

  const toggle = functionSource('togglePlan');
  assert.ok(toggle.indexOf("snapKeep('отметки квеста')") < toggle.indexOf('p.done=!p.done'));
  assert.match(toggle, /!putPlan\(SEL,P\)\|\|!save\(\)/);
});

test('remote update IDs are validated and recorded only after processing', () => {
  const valid = functionSource('remoteUpdateValid');
  const remote = functionSource('applyRemote');
  let state = {applied: [], xp: 0};
  let snapshots = 0;
  let saves = 0;
  let saveOk = false;
  const context = {
    S: state,
    SEL: '2026-01-01',
    syT: 0,
    clearTimeout() {},
    dumpO: () => ({s: JSON.parse(JSON.stringify(state)), plans: {}}),
    snapKeep: () => (snapshots++, true),
    applyRemoteUnsafe: update => {
      if (state.applied.includes(update.id)) return null;
      state.applied.push(update.id);
      state.xp += 5;
      return '';
    },
    save: () => (saves++, saveOk),
    restoreO: old => { state = old.s; context.S = state; },
    loadPlan() {},
  };
  vm.runInNewContext(`${valid};${remote};globalThis.validate=remoteUpdateValid;globalThis.apply=applyRemote`, context);
  assert.equal(context.validate({id: 'unique-1'}), true);
  assert.equal(context.validate({id: ''}), false);
  assert.equal(context.validate({id: ' padded '}), false);
  assert.equal(context.validate({id: 42}), false);
  assert.throws(() => context.apply({id: 'unique-1'}), /не сохранено/);
  assert.deepEqual(state, {applied: [], xp: 0});
  saveOk = true;
  assert.equal(context.apply({id: 'unique-1'}), 'Удалённое обновление применено');
  assert.equal(context.apply({id: 'unique-1'}), null);
  assert.equal(state.xp, 5);
  assert.equal(snapshots, 2);
  assert.equal(saves, 2);
  assert.match(html, /S\.applied\.push\(o\.id\);return msgs\.join/);
  assert.match(html, /ids\.has\(u\.id\).*Повторяющийся id/s);
});

test('quest reward preview uses the same calculation as award', () => {
  const source = functionSource('rewardCalc');
  const context = {
    Math,
    S: {camp: {ch: 0}, ds: {}},
    today: () => '2026-01-01',
    bonus: () => ({xp: 0.1, gold: 0.2, dmg: 0.1}),
    actStreak: () => 2,
    weakOf: () => 'str',
    NB: 10,
    skOf: () => 'body',
    artMods: () => ({x: 0.25, g: 0.1, d: 0.2}),
    dayMods: () => ({m: 0.85, L: []}),
    dmgOf: () => 60,
    goldOf: xp => Math.max(1, Math.round(xp * 0.5)),
  };
  vm.runInNewContext(`${source};globalThis.calculate=rewardCalc`, context);
  const result = context.calculate(40, 'str', '', {t: 'training', manual: 1}, {str: 6});
  assert.equal(result.ax, 46);
  assert.equal(result.ag, 14);
  assert.equal(result.ad, 156);
  assert.match(functionSource('taskEl'), /rewardCalc\(x\.xp,x\.c,'',\{t:x\.t,manual:1\}\)/);
});

test('service worker serves the cached response when the network is unavailable', async () => {
  const start = sw.indexOf('async function fresh(');
  const end = sw.indexOf('\n// страница:', start);
  assert.notEqual(start, -1);
  const cached = {source: 'cache'};
  const context = {
    VER: 'pv-test',
    caches: {open: async () => ({match: async () => cached})},
    fetch: async () => { throw new Error('offline'); },
    AbortController: class { constructor() { this.signal = {}; } },
    setTimeout: () => 1,
    clearTimeout: () => {},
    Response: {error: () => ({error: true})},
  };
  vm.runInNewContext(`${sw.slice(start, end)};globalThis.load=fresh`, context);
  assert.equal(await context.load('./index.html', {}), cached);
});

test('remote data IDs are unique and the app tabs/cache version stay aligned', () => {
  const remote = JSON.parse(fs.readFileSync(path.join(root, 'remote.json'), 'utf8'));
  const ids = remote.updates.map(update => update.id);
  assert.equal(ids.length, new Set(ids).size);
  assert.ok(ids.every(id => typeof id === 'string' && id.trim() === id && id.length > 0));
  const build = html.match(/<meta name="pv-build" content="([^"]+)">/)[1];
  const version = sw.match(/const VER='([^']+)'/)[1];
  assert.ok(build);
  assert.match(version, /^pv-v\d+$/);
  for (const id of ['s-day', 's-path', 's-drg', 's-hero', 's-shop']) assert.ok(html.includes(`id="${id}"`));
  assert.match(html, /const TABS=\[\['day','Сегодня'\],\['path','Путь'\],\['drg','Дракон'\],\['hero','Герой'\],\['shop','Лавка'\]\]/);
  assert.match(html, /const SEGS=\{drg:\[\['drg','Дракон'\],\['hunt','Охота'\],\['sx','Постель'\]\],hero:\[\['me','Герой'\],\['boss','Босс'\]\]\}/);
});

test('daily reward is saved with its chest before the reveal animation', () => {
  const claim = functionSource('dlyClaim');
  assert.ok(claim.indexOf("chGive(ch,'награда дня')") < claim.indexOf('if(!save())'));
  assert.ok(claim.indexOf('if(!save())') < claim.indexOf("setTimeout(()=>{if(cards.length||g)chReveal"));
  assert.match(claim, /restoreO\(before\)/);
});

test('partial replacement writes restore the previous save and plans', () => {
  const storage = new Map([
    ['putvoina_v1', JSON.stringify({xp: 10})],
    ['putvoina_v1_plan_old', JSON.stringify({tasks: [{t: 'old'}]})],
  ]);
  let failMainWrite = true;
  const localStorage = {
    get length() { return storage.size; },
    key(i) { return Array.from(storage.keys())[i] ?? null; },
    getItem(key) { return storage.has(key) ? storage.get(key) : null; },
    removeItem(key) { storage.delete(key); },
    setItem(key, value) {
      if (key === 'putvoina_v1' && failMainWrite) {
        failMainWrite = false;
        throw new Error('quota');
      }
      storage.set(key, String(value));
    },
  };
  const context = {
    KEY: 'putvoina_v1',
    S: {xp: 10},
    localStorage,
    hydrate: value => JSON.parse(JSON.stringify(value)),
    normO: value => ({s: value.s, plans: value.plans || {}}),
    dumpO: () => {
      const plans = {};
      for (const [key, value] of storage) {
        if (key.startsWith('putvoina_v1_plan_')) plans[key] = JSON.parse(value);
      }
      return {s: JSON.parse(storage.get('putvoina_v1')), plans};
    },
  };
  vm.runInNewContext(
    `${functionSource('writeO')};${functionSource('restoreO')};globalThis.restore=restoreO`,
    context,
  );
  assert.throws(() => context.restore({
    s: {xp: 999},
    plans: {'putvoina_v1_plan_new': {tasks: [{t: 'new'}]}},
  }), /quota/);
  assert.deepEqual(JSON.parse(storage.get('putvoina_v1')), {xp: 10});
  assert.deepEqual(JSON.parse(storage.get('putvoina_v1_plan_old')), {tasks: [{t: 'old'}]});
  assert.equal(storage.has('putvoina_v1_plan_new'), false);
});

test('expedition state is hydrated, merged and rollback-safe', () => {
  assert.match(html, /<div class="exp-map" id="expMap"/);
  assert.match(html, /exp:\{ch:0,node:0/);
  assert.ok(!html.includes('exp\\.(node|'), 'step position must not be summed by sync');
  assert.ok(html.includes('|exp\\.n)$/'));
  assert.match(functionSource('expMove'), /const before=dumpO\(\)/);
  assert.match(functionSource('expMove'), /if\(!save\(\)\)return restoreO\(before\)/);
  assert.match(functionSource('expEnsure'), /Math\.min\(EXPO\.length-1/);
});

test('backup parsing accepts only plan keys and both imports use rollback-safe replacement', () => {
  const normalize = functionSource('normO');
  const context = {
    KEY: 'putvoina_v1',
    hydrate: value => value,
  };
  vm.runInNewContext(`${normalize};globalThis.normalize=normO`, context);
  const parsed = context.normalize({
    s: {xp: 10},
    plans: {
      putvoina_v1_plan_2026_01_01: JSON.stringify({tasks: []}),
      putvoina_v1_sync: JSON.stringify({tok: 'must-not-be-written'}),
    },
  });
  assert.deepEqual(Object.keys(parsed.plans), ['putvoina_v1_plan_2026_01_01']);
  assert.match(html, /applyO\(o,'вставки кода'\)/);
  assert.match(html, /applyO\(o,'загрузки файла'\)/);
});

test('sync treats a cloud copy with fewer done quests, days or achievements as poorer', () => {
  const context = {};
  vm.runInNewContext(`${functionSource('poorer')};globalThis.poorer=poorer`, context);
  const plan = done => ({putvoina_v1_plan_2026_12_01: {tasks: Array.from({length: done}, (_, i) => ({t: 'q' + i, done: true}))}});
  const L = {s: {xp: 100, quests: 5, days: {a: 'c', b: 'c'}, ach: ['x']}, plans: plan(3)};
  assert.equal(context.poorer({s: {...L.s}, plans: plan(3)}, L), false);
  assert.equal(context.poorer({s: {...L.s}, plans: plan(2)}, L), true);
  assert.equal(context.poorer({s: {...L.s, days: {a: 'c'}}, plans: plan(3)}, L), true);
  assert.equal(context.poorer({s: {...L.s, ach: []}, plans: plan(3)}, L), true);
});

test('save guard snapshots the previous version when progress shrinks', () => {
  assert.match(html, /function save\(\)\{vGuard\(\);/);
  const context = {};
  vm.runInNewContext(`${functionSource('vShrink')};globalThis.vShrink=vShrink`, context);
  const a = {xp: 5000, q: 100, art: 3, gear: 2, keys: 100, days: 30, ach: 20};
  assert.equal(context.vShrink(a, {...a, xp: 4900}), false, 'unchecking one quest is not a loss');
  assert.equal(context.vShrink(a, {...a, art: 2}), true);
  assert.equal(context.vShrink(a, {...a, xp: 100}), true);
  assert.equal(context.vShrink(a, {...a, keys: 80}), true);
});

test('automatic sync never applies a merge or newer cloud copy that is poorer than this device', () => {
  const src = functionSource('syRun');
  assert.match(src, /const M=mergeO\(B,L,T\);if\(poorer\(M,L\)\)\{syAsk\(L,T\);return\}/);
  assert.match(src, /\(T\.s\.ts\|\|0\)>\(L\.s\.ts\|\|0\)\)\{if\(poorer\(T,L\)\)\{syAsk\(L,T\);return\}applyO\(T\)\}/);
});

test('control chapter: remote field known, best syncs as max, week closes on 5 days', () => {
  assert.match(html, /'restUndo','ctl','ctlWeek'(,'\w+')*\]\)/);
  assert.ok(html.includes('|ctl\\.best|'));
  const ctx = { S: { ctl: { st: '2026-11-01', cd: {}, aw: {}, n: [] } }, today: () => '2026-11-10',
    shift: (d, n) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); },
    dDiff: (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5),
    awards: [], award: (x, c, w, o) => { ctx.awards.push([x, o.t]); return 1; }, dpHas: () => false, kgDayOk: () => false, addLog() {}, save() {}, toast() {}, setTimeout() {}, chGive() {} };
  vm.createContext(ctx);
  const src = html.slice(html.indexOf('const CPH='), html.indexOf('/* параметры подхода Кегеля'));
  vm.runInContext(src + ';' + functionSource('ctlTick') + ';this.ctlS=ctlS;this.ctlW=ctlW;this.ctlTick=ctlTick;', ctx);
  ctx.CTLOFF = 0; // глава выключена 12.12.2026, механику недели проверяем как раньше
  ['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-06'].forEach(d => ctx.S.ctl.cd[d] = 1);
  assert.equal(ctx.ctlW(), 2);
  ctx.ctlTick();
  assert.equal(ctx.S.ctl.aw[1], 5);
  assert.equal(ctx.awards.filter(a => /неделя 1/.test(a[1])).length, 1);
  ctx.ctlTick();
  assert.equal(ctx.awards.filter(a => /неделя 1/.test(a[1])).length, 1);
});

test('ranks 2.0: clean-day trials follow level pace and do not wait on external flags', () => {
  const src = html.slice(html.indexOf('const TR=[null'), html.indexOf('const rankIdx=()'));
  const ctx = { S: { flags: {}, sk: { de: { n: 0 }, job: { n: 0 }, soc: { n: 0 } } }, clean: 16, RANKS: [[1], [3], [5], [8], [12], [16], [20], [25], [30], [40], [50]], SKILLS: { de: 1 }, skLvl: () => 1, skE: k => ctx.S.sk[k] || { n: 0 } };
  vm.createContext(ctx);
  vm.runInContext('const totalClean=()=>clean;' + src + ';this.rankIdxFor=rankIdxFor;this.TR=TR;', ctx);
  assert.equal(ctx.rankIdxFor(13), 3);
  ctx.clean = 21;
  assert.equal(ctx.rankIdxFor(13), 4);
  assert.ok(!JSON.stringify(ctx.TR).includes('f:'));
});

test('kegel hold: one rule in and out of the Control course, never over 10 s, course never easier than level', () => {
  const kgl = html.match(/const KGL=(\[\[.*?\]\]);/)[1];
  const cph = html.slice(html.indexOf('const CPH='), html.indexOf(',\n KGCN='));
  const ctx = {S: {}, today: () => '2026-12-03', dDiff: () => 0, shift: d => d, Math};
  vm.runInNewContext(`const KGL=${kgl};${cph.replace('const CPH=', 'var CPH=')};let PH=null,LV=3;
    function kgLv(){return LV} function ctlPh(){return PH} function ctlW(){return 2} function kgMt(){return !!S.kgMt} function kgWkN(){return 0}
    ${functionSource('kgTst')}${functionSource('kgTH')}${functionSource('kgLH')}${functionSource('kgPar')}
    globalThis.run=(lv,test,ph)=>{LV=lv;S.kgT=test?{h:test}:null;PH=ph==null?null:CPH[ph];return kgPar()}`, ctx);
  // «Мастер» без теста — 8 с, как было; в курсе так же, не 5
  assert.equal(ctx.run(3, 0).H, 8);
  assert.equal(ctx.run(3, 0, 0).H, 8);
  // сильный тест не даёт больше 10 с, слабый — не меньше уровня
  for (const ph of [null, 0]) {
    assert.equal(ctx.run(3, 60, ph).H, 10);
    assert.equal(ctx.run(3, 6, ph).H, 8);
    assert.ok(ctx.run(3, 60, ph).R <= 10);
  }
  // долгое — не больше 15 с, быстрых в курсе не меньше уровня
  assert.ok(ctx.run(4, 60).LH <= 15);
  assert.equal(ctx.run(3, 0, 0).NF, 20);
  assert.equal(ctx.run(3, 0).NF, 15);
  // режим поддержания: 1 подход 10×3–5 с + 10 быстрых, без долгого
  ctx.S.kgMt = 1;
  for (const lv of [0, 3, 4]) { const P = ctx.run(lv, 60, 0); assert.ok(P.H >= 3 && P.H <= 5); assert.equal(P.NS, 10); assert.equal(P.NF, 10); assert.equal(P.LH, 0); assert.equal(P.RV, 0); }
  ctx.S.kgMt = 0;
});

test('build fingerprint follows the service worker version (otherwise phones do not notice updates)', () => {
  const ver = sw.match(/const VER='pv-v(\d+)'/)[1];
  const build = html.match(/name="pv-build" content="vol-(\d+)"/)[1];
  assert.equal(build, ver, 'bump <meta name="pv-build"> together with VER in sw.js');
});

test('level curve: old costs up to L13 kept, flatter from L14, level reward once per level', () => {
  const line = html.match(/const needOf=[^\n]+/)[0];
  const ctx = {};
  vm.runInNewContext(`${line};${functionSource('lvlInfo')};globalThis.n=needOf;globalThis.li=lvlInfo`, ctx);
  for (let l = 1; l < 14; l++) assert.equal(ctx.n(l), Math.round(111 * (2 * l - 1) / 10) * 10);
  assert.equal(ctx.n(14), 1800);
  assert.equal(ctx.n(20), 2100);
  let acc = 0; for (let l = 1; l < 14; l++) acc += ctx.n(l);
  const li = ctx.li(acc + 697);
  assert.equal(li.l, 14); assert.equal(li.cur, 697);
  const c = {S: {}, given: [], chGive: (t, src) => c.given.push(t)};
  vm.runInNewContext(`${functionSource('lvReward')};globalThis.r=lvReward`, c);
  c.r(14, 15); c.r(14, 15); c.r(15, 16); c.r(19, 20);
  assert.deepEqual(c.given, [3, 2, 3]);
});
