// ZONE + PRIOR-DAY HIGH/LOW SWEEP (Ultron, world idea Dec 14): smart-money traders say a move that takes out yesterday's high (or low)
// grabs the stops parked there and then reverses ("liquidity sweep", e.g. tradingview.com/chart/BTCUSD/Ir02S54N). Zone is a fade, so:
// do Zone shorts that fill on a candle above the prior UTC day's HIGH (longs below the prior day's LOW) win more? Tested as 1.5x size on
// top of the live rule (which already has 1.5x Fri 08-16 UTC), and as a skip of non-sweep trades. Control: 1.5x on the same number of
// random trades (500 draws). Same trades, gate, strict fill and $30/BTC cost as zone_expiry.mjs.
// Run: node research/fetch_data.mjs; node research/zone_prior_day_sweep.mjs  (out of sample: node research/fetch_old.mjs; DATA=data_old.json node research/zone_prior_day_sweep.mjs)
import fs from 'fs'; import vm from 'node:vm';
const PEN = 0.05, TPM = 0.5, COST = 30;
const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL('../engine.js', import.meta.url), 'utf8'), ctx); const E = ctx.window.E;
const { c15, c60 } = JSON.parse(fs.readFileSync(new URL(process.env.DATA || 'data.json', import.meta.url)));
const lb = (arr, t, g = 0) => { let lo = 0, hi = arr.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m].t + g <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
const atrAt = t => { const i = lb(c60, t, 3600); const c = c60.slice(Math.max(0, i - 14), i + 1); return c.reduce((s, b) => s + b.h - b.l, 0) / c.length; };
const zones = new Map();
for (let i = 140; i < c60.length; i++) { const t = c60[i].t + 3600; const i15 = lb(c15, t, 900); const K = E.keyZones(c15.slice(i15 - 119, i15 + 1), c60.slice(i - 119, i + 1), c60[i].c, null, null);
  for (const s of ['sup', 'dem']) for (const k of ['near', 'strong']) { const z = K[s][k]; if (!z) continue; const key = s + Math.round(z.top) + '|' + Math.round(z.bot); if (!zones.has(key)) zones.set(key, { ...z, side: s, seen: t, strong: k === 'strong' || z.score >= 6 }); } }
const sim = (j, d, e, stop, tp) => { let k; for (k = j; k < Math.min(c15.length, j + 96); k++) { const x = c15[k]; if (d > 0 ? x.l <= stop : x.h >= stop) return { pnl: -Math.abs(e - stop), exitT: x.t + 900 }; if (d > 0 ? x.h >= tp : x.l <= tp) return { pnl: Math.abs(tp - e), exitT: x.t + 900 }; }
  const x = c15[Math.min(c15.length - 1, k)]; return { pnl: (x.c - e) * d, exitT: x.t + 900 }; };
let T = [];
for (const z of zones.values()) { if (!z.strong) continue; const j0 = lb(c15, z.seen, 900) + 1, d = z.side === 'dem' ? 1 : -1, edge = d > 0 ? z.top : z.bot, far = d > 0 ? z.bot : z.top;
  for (let j = j0; j < c15.length && j <= j0 + 96 * 4; j++) { const b = c15[j]; if (d > 0 ? b.c < far : b.c > far) break;
    if (d > 0 ? b.l <= edge - PEN * atrAt(b.t) : b.h >= edge + PEN * atrAt(b.t)) { const a = atrAt(b.t), stop = far - d * 0.25 * a, tp = edge + d * TPM * a, r = sim(j, d, edge, stop, tp);
      T.push({ t: b.t, d, R: Math.abs(edge - stop), tpD: TPM * a, pnl: r.pnl - COST, exitT: r.exitT }); break; } } }
T.sort((a, b) => a.t - b.t); { const seen = new Set(); T = T.filter(x => { const k = x.d + ':' + x.t; if (seen.has(k)) return false; seen.add(k); return true; }); }
const last = { 1: -Infinity, '-1': -Infinity }; const cur = T.filter(x => { if (x.t < last[x.d] + 4 * 3600) return false; last[x.d] = x.t; return true; });
const gate = xs => { let busy = 0; return xs.filter(x => { if (x.t < busy) return false; busy = Math.max(busy, x.exitT); return true; }); };

const thirds = [0, 1, 2].map(k => c15[Math.floor(k * c15.length / 3)].t).concat(Infinity);
const tot = xs => xs.reduce((a, x) => a + x.pnl, 0);
const s = xs => xs.length ? `${String(xs.length).padStart(3)}tr ${String(Math.round(xs.filter(x => x.pnl > 0).length / xs.length * 100)).padStart(3)}% avg $${String(Math.round(tot(xs) / xs.length)).padStart(4)} tot $${String(Math.round(tot(xs))).padStart(6)}` : '  0';
const by3 = xs => [0, 1, 2].map(k => xs.filter(x => x.t >= thirds[k] && x.t < thirds[k + 1]));
const rep = (nm, xs) => console.log(nm.padEnd(30), '|', by3(xs).map(s).join(' || '), '|| ALL', s(xs));
const wd = t => new Date(t * 1000).getUTCDay(), hh = t => new Date(t * 1000).getUTCHours(), rel = t => wd(t) === 5 && hh(t) >= 8 && hh(t) < 16;
const base = gate(cur).map(x => ({ ...x, pnl: x.pnl * (rel(x.t) ? 1.5 : 1), raw: x.pnl })); rep('CURRENT (live rule, 1.5x Fri 08-16)', base);
// prior UTC day high/low from 15-min candles; sweep = the fill candle trades beyond it on the Zone's side
const dayHL = new Map(); for (const b of c15) { const d = Math.floor(b.t / 86400); const v = dayHL.get(d) || { h: -Infinity, l: Infinity }; v.h = Math.max(v.h, b.h); v.l = Math.min(v.l, b.l); dayHL.set(d, v); }
const sweep = x => { const p = dayHL.get(Math.floor(x.t / 86400) - 1); if (!p) return false; const b = c15[lb(c15, x.t)]; return x.d > 0 ? b.l < p.l : b.h > p.h; };
const sw = base.filter(sweep), ns = base.filter(x => !sweep(x));
rep('  fill sweeps prior-day high/low', sw); rep('  no sweep', ns);
const v = base.map(x => sweep(x) ? { ...x, pnl: x.pnl * 1.5 } : x); rep('1.5x on sweep trades', v);
const d3 = by3(v).map((a, k) => Math.round(tot(a) - tot(by3(base)[k]))); console.log('   extra by third', d3, 'ALL', Math.round(tot(v) - tot(base)));
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; let beat = 0; const extra = tot(v) - tot(base);
for (let i = 0; i < 500; i++) { const idx = new Set(); while (idx.size < sw.length) idx.add(Math.floor(rnd() * base.length)); const e = [...idx].reduce((a, j) => a + base[j].pnl * 0.5, 0); if (e >= extra) beat++; }
console.log(`   random 1.5x on ${sw.length} trades beats it ${(beat / 5).toFixed(1)}% of the time`);
const sk = gate(cur.filter(x => sweep(x))).map(x => ({ ...x, pnl: x.pnl * (rel(x.t) ? 1.5 : 1) })); rep('skip non-sweep trades', sk);
