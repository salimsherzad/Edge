// SALIM'S LOOP (Dec 7): "confirm the direction, open the trade, cash out as soon as there is a little profit, wait (a few minutes /
// 15 min / an hour), confirm again, lock in again, cash out again" - trading between demand and supply.
// Test: 6 months Coinbase BTC 5-min candles (research/data5.json), $30 per BTC round trip, thirds, same trades at random times.
//  - direction: 15-min trend (Supertrend 10x3 on closed 15-min candles) or 1-hour trend, or both agreeing
//  - zone location (Salim: buy at demand, sell at supply): price in the lower part of the last 24 hours' range for longs, upper part
//    for shorts (z = 0.5 / 0.33 / off). (Full keyZones per bar is too slow for 50,000 bars; the range position is the same idea.)
//  - confirmation: a closed 5-min candle in the trend direction that closes beyond the previous 5-min candle's high (long) / low (short)
//  - take profit at +tp x 15-min ATR (small, "cash out"), stop at sl x 15-min ATR, also out if the trend flips; then wait W minutes.
import fs from 'fs'; import { buildContext, lb } from '../scripts/strategy_lib.mjs';
const D = JSON.parse(fs.readFileSync(new URL('data5.json', import.meta.url))); const X = buildContext({ 300: D.c5, 900: D.c15, 3600: D.c60 }); const c5 = D.c5;
const COST = 30, T0 = c5[2000].t, T1 = c5.at(-1).t, cut = [T0, T0 + (T1 - T0) / 3, T0 + 2 * (T1 - T0) / 3, T1 + 1], per = t => t < cut[1] ? 0 : t < cut[2] ? 1 : 2;
const A15 = X.tf[900].atr, C15 = X.tf[900].c; const atr15 = t => { const k = lb(C15, t - 900); return k < 0 ? 0 : A15[k]; };
const hi288 = (i) => X.hi5(Math.max(0, i - 288), i), lo288 = (i) => X.lo5(Math.max(0, i - 288), i);
function run(p, rand = null) { const tr = []; let free = T0;
  for (let i = 2000; i < c5.length - 1; i++) { const b = c5[i], t = b.t + 300; if (t < free) continue;
    let d; if (rand) { if (rand() > p.rate) continue; d = rand() < 0.5 ? 1 : -1; } else {
      const d15 = X.dir(900, t), d60 = X.dir(3600, t); d = p.dir === 'h1' ? d60 : p.dir === 'both' ? (d15 === d60 ? d15 : 0) : d15; if (!d) continue;
      if (!(d > 0 ? b.c > b.o && b.c > c5[i - 1].h : b.c < b.o && b.c < c5[i - 1].l)) continue;
      if (p.z) { const h = hi288(i), l = lo288(i), pos = (b.c - l) / ((h - l) || 1); if (d > 0 ? pos > p.z : pos < 1 - p.z) continue; } }
    const a = atr15(t); if (!a) continue; const e = b.c, tp = e + d * p.tp * a, sl = e - d * p.sl * a; let out = null;
    for (let j = i + 1; j < c5.length; j++) { const x = c5[j], end = x.t + 300;
      if (d > 0 ? x.l <= sl : x.h >= sl) { out = { px: sl, end }; break; } if (d > 0 ? x.h >= tp : x.l <= tp) { out = { px: tp, end }; break; }
      if (!rand && end % 900 === 0 && X.dir(900, end) === -d && p.dir !== 'h1') { out = { px: x.c, end }; break; } if (end - t >= 12 * 3600) { out = { px: x.c, end }; break; } }
    if (!out) break; tr.push({ t, pnl: (out.px - e) * d - COST, R: p.sl * a }); free = out.end + p.wait * 60; }
  return tr; }
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const sm = a => a.reduce((s, x) => s + x.pnl, 0);
const rows = []; for (const dir of ['m15', 'h1', 'both']) for (const z of [0, 0.5, 0.33]) for (const tp of [0.3, 0.5, 1]) for (const sl of [1, 1.5]) for (const wait of [5, 15, 60]) {
  const p = { dir, z, tp, sl, wait }; const tr = run(p); if (tr.length < 30) continue; const P = [0, 1, 2].map(k => tr.filter(x => per(x.t) === k));
  rows.push({ p, n: tr.length, won: tr.filter(x => x.pnl > 0).length / tr.length, avg: sm(tr) / tr.length, avgGross: (sm(tr) + COST * tr.length) / tr.length, thirds: P.map(a => a.length ? sm(a) / a.length : 0) }); }
const med = a => { const b = a.slice().sort((x, y) => x - y); return b[Math.floor(b.length / 2)]; };
console.log(`versions ${rows.length} | profitable in all 3 periods ${rows.filter(r => r.thirds.every(v => v > 0)).length} | median ${med(rows.map(r => r.avg)).toFixed(0)}$/trade after cost, ${med(rows.map(r => r.avgGross)).toFixed(0)}$/trade BEFORE cost | median win rate ${Math.round(100 * med(rows.map(r => r.won)))}% | median trades ${med(rows.map(r => r.n))}`);
for (const r of rows.sort((a, b) => b.avg - a.avg).slice(0, 8)) console.log(JSON.stringify(r.p).padEnd(52), `${r.n} tr, won ${Math.round(r.won * 100)}%, $${r.avg.toFixed(0)}/tr (before cost $${r.avgGross.toFixed(0)}), thirds ${r.thirds.map(v => v.toFixed(0)).join(' / ')}`);
// random baseline for the best: same rate of trades, same tp/sl/wait, random direction
{ const b = rows[0]; const n = run(b.p).length; const rr = []; for (let k = 0; k < 5; k++) { const tr = run({ ...b.p, rate: n / (c5.length - 2000) * 1.3 }, rnd); rr.push(sm(tr) / tr.length); } console.log('best at random times/directions: $' + (rr.reduce((a, b) => a + b, 0) / rr.length).toFixed(0) + '/trade'); }
