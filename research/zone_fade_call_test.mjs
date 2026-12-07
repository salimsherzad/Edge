// BUCKO-STYLE CALLS (Dec 7, Salim's screenshots: Bucko's SHORT B 6/11, B 5/11, C 4/11 each fired as price bounced UP INTO a 1-min supply
// box during a drop; ours fires LONG after the bounce breaks out). Rule: price pokes into the nearest 1-min supply zone (zones from the
// last 120 closed 1-min candles) and the 1-min candle closes back below the zone bottom = SHORT; mirror at demand = LONG. Optional
// filters: with the 15-min trend, with the 5-min trend. One call per side per 5 min. Scored by price 5 and 15 min later (direction only)
// and as a trade: stop just past the zone, target 1.5R, out after 15 min, $30/BTC. 66 days Coinbase 1-min (Sep 27 - Dec 4).
import fs from 'fs'; import zlib from 'zlib'; import { createRequire } from 'module';
const E = createRequire(import.meta.url)('../engine.js');
const B = JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL('./kalshi_lab/data/btc1m.json.gz', import.meta.url)))).map(r => ({ t: r[0], o: r[1], h: r[2], l: r[3], c: r[4], v: r[5] }));
const agg = g => { const c = []; for (const b of B) { const k = Math.floor(b.t / g) * g, x = c[c.length - 1]; if (!x || x.t !== k) c.push({ t: k, o: b.o, h: b.h, l: b.l, c: b.c }); else { x.h = Math.max(x.h, b.h); x.l = Math.min(x.l, b.l); x.c = b.c; } } return c; };
const C5 = agg(300), C15 = agg(900), S5 = E.supertrend(C5).dir, S15 = E.supertrend(C15).dir;
const lastClosed = (C, g, t) => { let lo = 0, hi = C.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (C[m].t + g <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
const out = []; const lastT = { 1: 0, '-1': 0 };
for (let j = 700; j < B.length - 16; j++) { const b = B[j], t = b.t + 60; const h1 = B.slice(j - 120, j); let Z; try { Z = E.keyZones(h1, h1, B[j - 1].c, null, null); } catch (e) { continue; }
  let s = null; const sup = Z.sup.near, dem = Z.dem.near; let ar = 0; for (let q = j - 14; q < j; q++) ar += (B[q].h - B[q].l) / 14;
  if (sup && b.h >= sup.bot && b.c < sup.bot) s = { d: -1, stop: Math.max(b.h, sup.top) + 0.2 * ar };
  else if (dem && b.l <= dem.top && b.c > dem.top) s = { d: 1, stop: Math.min(b.l, dem.bot) - 0.2 * ar };
  if (!s || t - lastT[s.d] < 300) continue; lastT[s.d] = t;
  const k5 = lastClosed(C5, 300, t), k15 = lastClosed(C15, 900, t); const R = Math.abs(b.c - s.stop), tp = b.c + s.d * 1.5 * R; let px = null;
  for (let k = j + 1; k <= j + 15; k++) { const x = B[k]; if (s.d > 0 ? x.l <= s.stop : x.h >= s.stop) { px = s.stop; break; } if (s.d > 0 ? x.h >= tp : x.l <= tp) { px = tp; break; } } if (px == null) px = B[j + 15].c;
  out.push({ t, d: s.d, m5: (B[j + 5].c - b.c) * s.d, m15: (B[j + 15].c - b.c) * s.d, tr5: s.d * S5[k5], tr15: s.d * S15[k15], R: ((px - b.c) * s.d - 30) / (R + 30), usd0: (px - b.c) * s.d }); }
const T0 = out[0].t, T1 = out.at(-1).t + 1, per = t => Math.min(3, Math.floor((t - T0) / ((T1 - T0) / 4))), f = v => (v >= 0 ? '+' : '') + v.toFixed(2);
const sh = (n, a) => { if (a.length < 20) return console.log(n.padEnd(36), a.length); const w = k => Math.round(100 * a.filter(x => x[k] > 0).length / a.length), av = k => a.reduce((q, x) => q + x[k], 0) / a.length;
  console.log(n.padEnd(36), String(a.length).padStart(6), `right 5m ${w('m5')}% 15m ${w('m15')}% avg15 $${Math.round(av('m15'))}`.padEnd(36), `| trade ${f(av('R'))}R (no cost $${Math.round(av('usd0'))})`, '| quarters', [0, 1, 2, 3].map(k => f(av.call(null, 'R') && a.filter(x => per(x.t) === k).reduce((q, x) => q + x.R, 0) / Math.max(1, a.filter(x => per(x.t) === k).length))).join(' ')); };
console.log(`1-min zone rejection calls, ${new Date(T0 * 1000).toISOString().slice(0, 10)} to ${new Date(T1 * 1000).toISOString().slice(0, 10)}`);
sh('ALL zone rejections', out); sh('SHORT at supply', out.filter(x => x.d < 0)); sh('LONG at demand', out.filter(x => x.d > 0));
sh('with 15m trend', out.filter(x => x.tr15 > 0)); sh('against 15m trend', out.filter(x => x.tr15 < 0));
sh('with 5m AND 15m trend', out.filter(x => x.tr5 > 0 && x.tr15 > 0)); sh('with 15m, against 5m (pullback into zone)', out.filter(x => x.tr15 > 0 && x.tr5 < 0));
