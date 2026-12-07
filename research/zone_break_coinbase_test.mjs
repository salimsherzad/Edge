// SALIM'S ZONE RULE ON COINBASE (Dec 7): the same 1-min zone breaks/rejections as research/kalshi_lab/zone_reject_break_test.mjs, but traded
// as a Coinbase position: enter at the signal close, stop just past the far side of the zone (or the touch extreme for rejections),
// target TP x risk, out after 60 min. $30 per BTC cost. 66 days of Coinbase 1-min candles (research/kalshi_lab/data/btc1m.json.gz).
import fs from 'fs'; import zlib from 'zlib'; import { createRequire } from 'module';
const E = createRequire(import.meta.url)('../engine.js');
const B = JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL('./kalshi_lab/data/btc1m.json.gz', import.meta.url)))).map(r => ({ t: r[0], o: r[1], h: r[2], l: r[3], c: r[4] }));
const COST = 30, TP = +(process.env.TP || 2), LB = 3; let seed = 4; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function run(random) { const tr = []; let free = 0;
  for (let j = 200; j < B.length - 61; j++) { if (j < free) continue; const b = B[j]; let d = 0, stop = 0, kind = '';
    if (random) { if (rnd() > 0.04) continue; d = rnd() < 0.5 ? 1 : -1; let a = 0; for (let q = j - 14; q <= j; q++) a += (B[q].h - B[q].l) / 15; stop = b.c - d * 2 * a; kind = 'random'; }
    else { const hist = B.slice(j - 119 - LB, j - LB + 1); let Z; try { Z = E.keyZones(hist, hist, hist.at(-1).c, null, null); } catch (e) { continue; } const dem = Z.dem.near, sup = Z.sup.near;
      const w = B.slice(j - LB + 1, j + 1), lo = Math.min(...w.map(x => x.l)), hi = Math.max(...w.map(x => x.h)), mom = s => s * (b.c - B[j - 3].c) > 0, cont = s => s * (b.c - B[j - 1].c) > 0 && s * (B[j - 1].c - B[j - 2].c) > 0;
      if (dem && lo <= dem.top && b.c > dem.top && b.c > b.o) { d = 1; stop = Math.min(lo, dem.bot) - 5; kind = 'reject demand'; }
      else if (sup && hi >= sup.bot && b.c < sup.bot && b.c < b.o) { d = -1; stop = Math.max(hi, sup.top) + 5; kind = 'reject supply'; }
      else if (sup && b.c > sup.top && mom(1) && cont(1)) { d = 1; stop = sup.bot - 5; kind = 'break supply'; }
      else if (dem && b.c < dem.bot && mom(-1) && cont(-1)) { d = -1; stop = dem.top + 5; kind = 'break demand'; } }
    if (!d) continue; const R = Math.abs(b.c - stop); if (R < 10 || R > 400) continue; const tp = b.c + d * TP * R; let px = null, k = j + 1;
    for (; k < Math.min(B.length, j + 61); k++) { const x = B[k]; if (d > 0 ? x.l <= stop : x.h >= stop) { px = stop; break; } if (d > 0 ? x.h >= tp : x.l <= tp) { px = tp; break; } } if (px == null) { k = j + 60; px = B[k].c; }
    tr.push({ t: b.t, kind, R: ((px - b.c) * d - COST) / (R + COST), won: (px - b.c) * d - COST > 0 }); free = k + 1; }
  return tr; }
const T = run(false), RND = run(true), T0 = B[200].t, T1 = B.at(-1).t, per = t => Math.min(2, Math.floor((t - T0) / ((T1 - T0) / 3)));
const show = (n, a) => { if (!a.length) return; const P = [0, 1, 2].map(k => a.filter(x => per(x.t) === k)); const m = x => x.length ? x.reduce((s, y) => s + y.R, 0) / x.length : 0;
  console.log(n.padEnd(16), String(a.length).padStart(5), 'tr', `won ${Math.round(100 * a.filter(x => x.won).length / a.length)}%`.padEnd(8), `${m(a) >= 0 ? '+' : ''}${m(a).toFixed(3)}R/trade`, '| thirds', P.map(p => (m(p) >= 0 ? '+' : '') + m(p).toFixed(2)).join(' ')); };
console.log(`Coinbase 1-min, ${new Date(T0 * 1000).toISOString().slice(0, 10)} to ${new Date(T1 * 1000).toISOString().slice(0, 10)}, target ${TP}R, $${COST}/BTC, one trade at a time`);
show('ALL', T); for (const k of ['reject demand', 'reject supply', 'break supply', 'break demand']) show(k, T.filter(x => x.kind === k)); show('RANDOM entries', RND);
