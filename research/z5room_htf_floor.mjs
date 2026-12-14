// z5room + higher-timeframe floor/ceiling filter (Dec 14, from the market-watch note: 5 straight z5room shorts stopped inside the
// 6-hour demand 46,158-46,674 held 7x). Rule tested: no SHORT when the entry is inside or within 0.3 x ATR(1h) above an unbroken
// 6-hour or daily DEMAND zone that has held >= MINT times (mirror: no LONG inside/just under strong 6h/1d SUPPLY).
// Same z5room rule as scripts/lab.mjs (variant C of zone5_room_test.mjs: room >= 2R, target before next zone, out after 60 min),
// Coinbase 5-min BTC, $30/BTC, closed candles only. Control: drop the same number of trades at random (500 draws).
// Run: node research/z5room_htf_floor.mjs   (MINT=3 BUF=0.3 by default)
import fs from 'fs'; import zlib from 'zlib'; import { createRequire } from 'module';
const E = createRequire(import.meta.url)('../engine.js');
const { c5, c15, c60 } = JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL('./data5.json.gz', import.meta.url))));
const COST = 30, MINT = +(process.env.MINT ?? 3), BUF = +(process.env.BUF ?? 0.3);
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const agg = (c, s) => { const m = new Map(); for (const b of c) { const k = Math.floor(b.t / s) * s; const x = m.get(k); if (!x) m.set(k, { t: k, o: b.o, h: b.h, l: b.l, c: b.c, n: 1 }); else { x.h = Math.max(x.h, b.h); x.l = Math.min(x.l, b.l); x.c = b.c; x.n++; } } return [...m.values()].filter(x => x.n === s / 3600); };
const c6 = agg(c60, 21600), cD = agg(c60, 86400);
const atrAt = (j, n = 14) => { let a = 0; for (let q = j - n; q < j; q++) a += (c5[q].h - c5[q].l) / n; return a; };
function pivots(c, len = 3) { const hi = [], lo = []; for (let i = len; i < c.length - len; i++) { let H = true, L = true; for (let j = i - len; j <= i + len; j++) { if (j === i) continue; if (c[j].h >= c[i].h) H = false; if (c[j].l <= c[i].l) L = false; } if (H) hi.push(i); if (L) lo.push(i); } return { hi, lo }; }
// same pivot zones + touch count as engine.js keyZones build() (6h / daily)
function htf(c) { const a = E.atr(c), out = []; if (c.length < 20 || !a) return out; const { hi, lo } = pivots(c, 3);
  for (const i of hi) { const b = c[i], top = b.h, bot = Math.max(Math.min(Math.max(b.o, b.c), top - 0.15 * a), top - 0.6 * a); let br = false, t = 0; for (let k = i + 4; k < c.length; k++) { if (c[k].c > top) { br = true; break; } if (c[k].h >= bot && c[k].c < bot) t++; } if (!br) out.push({ side: 'sup', top, bot, t }); }
  for (const i of lo) { const b = c[i], bot = b.l, top = Math.min(Math.max(Math.min(b.o, b.c), bot + 0.15 * a), bot + 0.6 * a); let br = false, t = 0; for (let k = i + 4; k < c.length; k++) { if (c[k].c < bot) { br = true; break; } if (c[k].l <= top && c[k].c > top) t++; } if (!br) out.push({ side: 'dem', top, bot, t }); }
  return out; }
const lb = (c, t, s) => { let lo = 0, hi = c.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (c[m].t + s <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
const cache = new Map();
function strongZones(t) { const k6 = lb(c6, t, 21600), kD = lb(cD, t, 86400), key = k6 + ':' + kD; if (cache.has(key)) return cache.get(key);
  const z = [...(k6 > 30 ? htf(c6.slice(Math.max(0, k6 - 119), k6 + 1)) : []), ...(kD > 30 ? htf(cD.slice(Math.max(0, kD - 299), kD + 1)) : [])].filter(z => z.t >= MINT); cache.set(key, z); return z; }
const a60At = t => { const k = lb(c60, t, 3600); return k > 15 ? E.atr(c60.slice(k - 15, k + 1)) : null; };
// z5room (same as lab.mjs)
const Z = new Array(c5.length); let k15 = 0;
for (let j = 300; j < c5.length; j++) { const t = c5[j].t; while (k15 < c15.length && c15[k15].t + 900 <= t) k15++;
  try { Z[j] = E.keyZones(c5.slice(j - 120, j), c15.slice(Math.max(0, k15 - 120), k15), c5[j - 1].c, null, null); } catch (e) { } }
function signal(j) { const z = Z[j]; if (!z) return null; const b = c5[j], a = atrAt(j); const dem = z.dem.near, sup = z.sup.near, body = Math.abs(b.c - b.o);
  if (dem && b.l <= dem.top && b.c > dem.top && b.c > b.o) return { d: 1, stop: Math.min(b.l, dem.bot) - 0.1 * a, kind: 'reject demand' };
  if (sup && b.h >= sup.bot && b.c < sup.bot && b.c < b.o) return { d: -1, stop: Math.max(b.h, sup.top) + 0.1 * a, kind: 'reject supply' };
  if (sup && b.c > sup.top && b.o < sup.top && body >= 0.6 * a) return { d: 1, stop: sup.bot - 0.1 * a, kind: 'break supply' };
  if (dem && b.c < dem.bot && b.o > dem.bot && body >= 0.6 * a) return { d: -1, stop: dem.top + 0.1 * a, kind: 'break demand' }; return null; }
function room(j, d, e) { const z = Z[j]; let best = null; for (const q of (d > 0 ? z.sup.list : z.dem.list) || []) { const dist = ((d > 0 ? q.bot : q.top) - e) * d; if (dist > 0 && (best == null || dist < best)) best = dist; } return best; }
function blocked(t, d, e, mode) { if (mode === 'none') return false; if (mode === 'short' && d > 0) return false; const a = a60At(t); if (!a) return false;
  return strongZones(t).some(z => d < 0 ? z.side === 'dem' && e >= z.bot && e <= z.top + BUF * a : z.side === 'sup' && e <= z.top && e >= z.bot - BUF * a); }
function run(mode) { const tr = []; let free = 0;
  for (let j = 300; j < c5.length - 13; j++) { if (j < free) continue; const b = c5[j], s = signal(j); if (!s) continue; const e = b.c, R = Math.abs(e - s.stop); if (R < 15) continue;
    const rm = room(j, s.d, e); let tp; if (rm == null) tp = e + s.d * 2 * R; else { if (rm - 0.1 * R < 2 * R) continue; tp = e + s.d * (rm - 0.1 * R); }
    if (blocked(b.t + 300, s.d, e, mode)) continue;
    let px = null, k = j + 1; for (; k <= j + 12; k++) { const x = c5[k]; if (s.d > 0 ? x.l <= s.stop : x.h >= s.stop) { px = s.stop; break; } if (s.d > 0 ? x.h >= tp : x.l <= tp) { px = tp; break; } }
    if (px == null) { k = j + 12; px = c5[k].c; } const usd = (px - e) * s.d - COST; tr.push({ t: b.t, d: s.d, R: usd / (R + COST), won: usd > 0 }); free = k + 1; }
  return tr; }
const T0 = c5[300].t, T1 = c5.at(-1).t, per = t => Math.min(2, Math.floor((t - T0) / ((T1 - T0) / 3)));
const m = x => x.length ? x.reduce((s, y) => s + y.R, 0) / x.length : 0, f = v => (v >= 0 ? '+' : '') + v.toFixed(3);
const show = (n, a) => { const P = [0, 1, 2].map(k => a.filter(x => per(x.t) === k)); const sh = a.filter(x => x.d < 0);
  console.log(n.padEnd(30), String(a.length).padStart(5), 'tr', `won ${Math.round(100 * a.filter(x => x.won).length / a.length)}%`, `${f(m(a))}R/tr`, `total ${f(a.reduce((s, x) => s + x.R, 0))}R`, '| thirds', P.map(p => f(m(p)) + ` (${p.length})`).join(' '), '| shorts', sh.length, f(m(sh))); return P.map(m); };
console.log(`Coinbase 5-min BTC ${new Date(T0 * 1000).toISOString().slice(0, 10)} to ${new Date(T1 * 1000).toISOString().slice(0, 10)}; strong = 6h/1d zone held >= ${MINT}x; buffer ${BUF} ATR(1h)`);
const base = run('none'), b3 = show('CURRENT z5room', base);
for (const mode of ['short', 'both']) { const T = run(mode), p3 = show(mode === 'short' ? 'no shorts on strong demand' : '+ no longs under strong supply', T);
  const keep = new Set(T.map(x => x.t)), cut = base.filter(x => !keep.has(x.t)); show('   the skipped trades', cut);
  let better = 0; for (let i = 0; i < 500; i++) { const drop = new Set(); const pool = base.filter(x => mode === 'both' || x.d < 0); while (drop.size < Math.min(cut.length, pool.length)) drop.add(pool[Math.floor(rnd() * pool.length)].t); if (m(base.filter(x => !drop.has(x.t))) >= m(T)) better++; }
  console.log('   thirds better:', p3.filter((v, i) => v > b3[i]).length, '/ 3; random skip of same count beats it', (better / 5).toFixed(1) + '%', '; kept', Math.round(100 * T.length / base.length) + '%'); }
