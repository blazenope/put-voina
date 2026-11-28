// Синхронизация через приватный GitHub Gist — та же, что в старой версии (те же ключи и формат файла):
// телефон, ПК и обе версии видят одни данные. Слияние — дословно из старой версии (mg/mergeO).
import { OLD, load } from './data.js';
const SK = OLD + '_sync', BK = OLD + '_base', PK = OLD + '_plan_', GF = 'put-voina.json', GH = 'https://api.github.com/gists';
let SY = {}; try { SY = JSON.parse(localStorage.getItem(SK) || '{}') || {}; } catch (e) { }
const sySave = () => { try { localStorage.setItem(SK, JSON.stringify(SY)); } catch (e) { } };
export const gs = { on: () => !!(SY.tok && SY.gist), at: () => SY.at || 0, err: '', applied: null, ask: null };

function dumpO() {
  let s = {}; try { s = JSON.parse(localStorage.getItem(OLD) || '{}') || {}; } catch (e) { }
  const all = { s, plans: {} };
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(PK)) try { all.plans[k] = JSON.parse(localStorage.getItem(k)); } catch (e) { } }
  return all;
}
function normO(o) { const p = {}; for (const [k, v] of Object.entries(o.plans || {})) try { p[k] = typeof v === 'string' ? JSON.parse(v) : v; } catch (e) { } return { s: JSON.parse(JSON.stringify(o.s || {})), plans: p }; }
function packO(o) { const p = {}; for (const [k, v] of Object.entries(o.plans || {})) p[k] = JSON.stringify(v); return { s: o.s, plans: p }; }
const getBase = () => { try { return JSON.parse(localStorage.getItem(BK) || 'null'); } catch (e) { return null; } };
const setBase = o => { try { localStorage.setItem(BK, JSON.stringify(o)); } catch (e) { } };
async function gh(url, opt) {
  const r = await fetch(url, Object.assign({ cache: 'no-store' }, opt || {}, { headers: { Authorization: 'Bearer ' + SY.tok, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' } }));
  if (r.status === 401) throw new Error('токен не подошёл'); if (!r.ok) throw new Error('GitHub ' + r.status); return r.json();
}
async function syRead() { const g = await gh(GH + '/' + SY.gist), f = g.files && g.files[GF]; if (!f) return null; let c = f.content; if (f.truncated) c = await (await fetch(f.raw_url, { cache: 'no-store' })).text(); return JSON.parse(c); }
const syWrite = o => gh(GH + '/' + SY.gist, { method: 'PATCH', body: JSON.stringify({ files: { [GF]: { content: JSON.stringify(packO(o)) } } }) });

/* ---- слияние: счётчики складывают прибавку обоих устройств, списки объединяются, остальное — новее побеждает ---- */
const stab=x=>JSON.stringify(x,(k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.keys(v).sort().reduce((o,q)=>(o[q]=v[q],o),{}):v);
const same=(a,b)=>stab(a)===stab(b);
const MDELTA=/^(xp|gold|goldTotal|kg|mw|enN|wf\.g|wf\.pats|wf\.pts|wins|quests|perfect|phoenix|urges|storms|st\.\w+|love\.(rej|dates|d\.\w+)|sx\.n\.\w+|rep|ctOk|ctRisk|chOpen|parTot|surfSteps|surfFull|cmWon|cmLost|cmTot|ringN|pet\.pets|camp\.hp|xpd\.[\d-]+)$/,MMAX=/^(ts|best|bestMs|loginStreak|forge\.\w+|ci\.at|hab\..+\.(n|b)|sk\.\w+\.(x|n)|lv0|rk0|rkMax|fellAt|comboBest|actBest|art\.\w+\.l|chs\.n)$/;
const idOf=x=>x&&typeof x==='object'?(x.id!=null?'i'+x.id:typeof x.t==='string'&&x.d==null?'t'+x.t:'j'+stab(x)):'p'+stab(x);
function mg(b,m,t,p,mn){if(same(m,t))return m;if(b!==undefined&&same(m,b))return t;if(b!==undefined&&same(t,b))return m;
 if(typeof m==='number'&&typeof t==='number'){if(MDELTA.test(p))return Math.max(0,typeof b==='number'?Math.round((t+m-b)*100)/100:Math.max(m,t));if(MMAX.test(p))return Math.max(m,t);return mn?m:t}
 if(Array.isArray(m)&&Array.isArray(t)){const bm=new Map((Array.isArray(b)?b:[]).map(x=>[idOf(x),x])),mm=new Map(m.map(x=>[idOf(x),x])),tm=new Map(t.map(x=>[idOf(x),x])),out=[];
  for(const k of new Set([...tm.keys(),...mm.keys()])){const bx=bm.get(k),mx=mm.get(k),tx=tm.get(k);
   if(mx===undefined){if(bx===undefined||!same(tx,bx))out.push(tx);continue}if(tx===undefined){if(bx===undefined||!same(mx,bx))out.push(mx);continue}out.push(mg(bx,mx,tx,p+'[]',mn))}return out}
 if(m&&t&&typeof m==='object'&&typeof t==='object'&&!Array.isArray(m)&&!Array.isArray(t)){const bo=b&&typeof b==='object'?b:{},o={};
  for(const k of new Set([...Object.keys(t),...Object.keys(m)])){const q=p?p+'.'+k:k;
   if(!(k in m)){if(!(k in bo)||!same(t[k],bo[k]))o[k]=t[k];continue}if(!(k in t)){if(!(k in bo)||!same(m[k],bo[k]))o[k]=m[k];continue}o[k]=mg(bo[k],m[k],t[k],q,mn)}return o}
 return mn?m:t}
function mergeO(B,L,T){B=B||{s:{},plans:{}};const mn=(L.s.ts||0)>=(T.s.ts||0),s=mg(B.s,L.s,T.s,'',mn);
 if(L.s.camp&&T.s.camp&&L.s.camp.ch!==T.s.camp.ch)s.camp=L.s.camp.ch>T.s.camp.ch?L.s.camp:T.s.camp;else if(s.camp&&s.camp.mx)s.camp.hp=Math.max(1,Math.min(s.camp.hp,s.camp.mx));
 if(L.s.qDay!==T.s.qDay){const w=(L.s.qDay||'')>(T.s.qDay||'')?L.s:T.s;for(const k of ['qDay','qList','qDone','hAw','hLoot'])s[k]=w[k]}
 if(Array.isArray(s.log))s.log=s.log.sort((a,b)=>String(b.d).localeCompare(String(a.d))).slice(0,200);
 s.ts=Date.now();return{s,plans:mg(B.plans||{},L.plans,T.plans,'plans',mn)}}


function applyO(o) { try { localStorage.setItem(OLD, JSON.stringify(o.s)); for (const [k, v] of Object.entries(o.plans || {})) localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } setBase(dumpO()); load(); if (gs.applied) gs.applied(); }
const ck = o => stab({ s: Object.assign({}, o.s, { ts: 0 }), plans: o.plans });
let busy = false, dirty = false, T = 0;
export async function gsRun() {
  if (!gs.on()) return; if (busy) { dirty = true; return; }
  busy = true; clearTimeout(T); T = 0;
  try {
    const raw = await syRead(), L = dumpO(), B = getBase();
    if (!raw || !raw.s) { await syWrite(L); setBase(L); }
    else {
      const R = normO(raw), lc = ck(L), tc = ck(R);
      if (lc === tc) setBase(L);
      else if (!B) {
        if (!L.s.xp) applyO(R);
        else if (R.s.xp !== L.s.xp || R.s.gold !== L.s.gold) { busy = false; if (gs.ask) gs.ask(L, R); return; }
        else if ((R.s.ts || 0) > (L.s.ts || 0)) applyO(R); else { await syWrite(L); setBase(L); }
      } else {
        const bc = ck(B), mine = lc !== bc, theirs = tc !== bc;
        if (!mine) applyO(R); else if (!theirs) { await syWrite(L); setBase(L); }
        else { const M = mergeO(B, L, R); applyO(M); await syWrite(M); }
      }
    }
    SY.at = Date.now(); gs.err = ''; sySave();
  } catch (e) { gs.err = e.message; }
  finally { busy = false; if (dirty) { dirty = false; setTimeout(gsRun, 500); } }
}
// ответ на «два разных прогресса»: m — объединить, t — взять из облака, l — оставить этот
export async function gsChoose(c, L, R) {
  try {
    if (c === 'm') { const M = mergeO(null, L, R); applyO(M); await syWrite(M); }
    else if (c === 't') applyO(R);
    else { await syWrite(L); setBase(L); }
    SY.at = Date.now(); gs.err = ''; sySave();
  } catch (e) { gs.err = e.message; }
}
export function gsLater() { if (!gs.on()) return; clearTimeout(T); T = setTimeout(() => { T = 0; gsRun(); }, 2500); }
export function gsFlush() { if (T) { clearTimeout(T); T = 0; gsRun(); } }
// код PV1.… из старой версии («Код для второго устройства») или токен GitHub с правом gist
export async function gsConnect(code) {
  let t = String(code || '').trim(), gid = '';
  if (/^PV1\./.test(t)) { try { [t, gid] = atob(t.slice(4)).split('|'); } catch (e) { throw new Error('код не подошёл'); } }
  if (!t) throw new Error('пустой код');
  SY = { tok: t };
  if (!gid) { const list = await gh(GH + '?per_page=100'), g = list.find(x => x.files && x.files[GF]); gid = g ? g.id : ''; }
  if (gid) { SY.gist = gid; sySave(); localStorage.removeItem(BK); await gsRun(); }
  else { const n = await gh(GH, { method: 'POST', body: JSON.stringify({ description: 'Путь Воина — сохранение', public: false, files: { [GF]: { content: JSON.stringify(packO(dumpO())) } } }) }); SY.gist = n.id; SY.at = Date.now(); sySave(); setBase(dumpO()); }
}
export function gsOff() { SY = {}; sySave(); localStorage.removeItem(BK); }
