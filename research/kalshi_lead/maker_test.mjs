// RESTING-ORDER TEST on past data (Fable builder, Dec 13, T3): does WAITING AT THE BID on Kalshi's 15-min Bitcoin market beat paying the ask?
// Data: every public trade of the sampled windows (fetch_ticks.mjs). Rules = scripts/rest_lab.mjs (same code as the live lab).
// Every minute from 2:00 into the window to 2:00 left: rest one YES order at the YES bid and one NO order at the NO bid for 60 seconds.
//  bid / ask = the prices real takers just sold / bought at (last 3 seconds; lowest sale / highest buy of that second); orders only at
//  10-90c with a 1-5c gap.
//  Fill versions: THROUGH = a trade went below our price (sure fill); QUEUE = through, or more contracts sold at our price than a typical
//  queue (Q, env QUEUE, default 400); TOUCH = any trade at our price (too kind). Filled orders are held to the close, no fee (maker).
//  Next to it: paying the ask at the same moments with Kalshi's taker fee, and "every order filled at the bid" (what the bid is worth
//  before the "only losers fill" effect).
// Run: DIR=<fetch_ticks OUT dir> node research/kalshi_lead/maker_test.mjs [out.json]
import fs from 'node:fs';
import { applyTrade, LIVE } from '../../scripts/rest_lab.mjs';
import { fee } from '../../scripts/lead_lab.mjs';
const DIR = process.env.DIR || new URL('./data/ticks', import.meta.url).pathname, Q = +(process.env.QUEUE || 400);
const mk = JSON.parse(fs.readFileSync(DIR + '/markets.json')).filter(m => fs.existsSync(`${DIR}/tr/${m.t}.json`));
const days = [...new Set(mk.map(m => new Date(m.o * 1000).toISOString().slice(0, 10)))].sort(), blockOf = d => Math.min(2, Math.floor(days.indexOf(d) / Math.ceil(days.length / 3)));
const A = () => ({ o: 0, n: 0, w: 0, p: 0, pnl: 0, W: new Map() });
const add = (a, w, win, p, cost) => { a.n++; a.w += win; a.p += p; const x = win - p - cost; a.pnl += x; const g = a.W.get(w) || [0, 0]; g[0] += x; g[1]++; a.W.set(w, g); };
const fin = a => { const ev = a.n ? a.pnl / a.n : 0; let res = 0; for (const [s, k] of a.W.values()) res += (s - ev * k) ** 2; const G = a.W.size, se = G > 1 && a.n ? Math.sqrt(G / (G - 1) * res) / a.n : 0;
  return { orders: a.o, fills: a.n, fill: a.o ? +(a.n / a.o).toFixed(3) : null, won: a.n ? +(a.w / a.n).toFixed(3) : null, price: a.n ? +(a.p / a.n).toFixed(3) : null, ev_c: +(ev * 100).toFixed(2), per_order_c: a.o ? +(a.pnl / a.o * 100).toFixed(2) : null, windows: G, t: se ? +(ev / se).toFixed(2) : 0 }; };
const R = {}; const get = k => R[k] || (R[k] = A());
let moments = 0;
for (const m of mk) { const rows = JSON.parse(fs.readFileSync(`${DIR}/tr/${m.t}.json`)), bySec = new Map(); for (const r of rows) { let a = bySec.get(r[0]); if (!a) bySec.set(r[0], a = []); a.push(r); }
  const quote = s0 => { let yb = null, ya = null; for (let s = s0 - 1; s >= s0 - 3 && (yb == null || ya == null); s--) for (const r of bySec.get(s) || []) { if (r[1] < 0 && yb == null) yb = -1; if (r[1] > 0 && ya == null) ya = -1; }
    // latest second that has each side: our bid = the LOWEST price sellers got (never above the real bid, so the order is always possible),
    // the ask = the HIGHEST price buyers paid (the cautious reading for both the resting and the paying version)
    for (let s = s0 - 1; s >= s0 - 3; s--) { const rs = bySec.get(s) || []; if (yb === -1 && rs.some(r => r[1] < 0)) yb = Math.min(...rs.filter(r => r[1] < 0).map(r => r[2])); if (ya === -1 && rs.some(r => r[1] > 0)) ya = Math.max(...rs.filter(r => r[1] > 0).map(r => r[2])); }
    return yb > 0 && ya > 0 ? { yb, ya, mid: (yb + ya) / 2 } : null; };
  const d = new Date(m.o * 1000).toISOString().slice(0, 10), blk = 'block' + (blockOf(d) + 1);
  for (let s0 = 120; s0 <= 900 - 60 - LIVE; s0 += 60) { const q = quote(s0); if (!q) continue; const gap = q.ya - q.yb; if (gap < 0.0099 || gap > 0.0501) continue; const q1 = quote(s0 - 60), mv = q1 ? q.mid - q1.mid : 0; moments++;
    for (const side of ['yes', 'no']) { const p = side === 'yes' ? q.yb : +(1 - q.ya).toFixed(4), pa = side === 'yes' ? q.ya : +(1 - q.yb).toFixed(4); if (p < 0.0999 || p > 0.9001) continue;
      const oT = { side, p, q0: Infinity, t: s0, until: s0 + LIVE, cum: 0, s: 0, e: 0 }, oQ = { ...oT, q0: Q };
      for (let s = s0 + 1; s <= s0 + LIVE; s++) for (const r of bySec.get(s) || []) { const tr = { t: s, taker: r[1] > 0 ? 'yes' : 'no', yp: r[2], n: r[3] }; applyTrade(oT, tr); applyTrade(oQ, tr); }
      const win = side === m.res ? 1 : 0, dirSide = mv >= 0.03 ? 'yes' : mv <= -0.03 ? 'no' : null, mom = dirSide == null ? 'flat' : dirSide === side ? 'with' : 'against', band = p < 0.35 ? '10-35c' : p < 0.65 ? '35-65c' : '65-90c';
      for (const key of ['all', blk, 'move:' + mom, 'price:' + band, 'move:' + mom + ' ' + blk]) {
        for (const [nm, hit] of [['through', oT.s], ['queue', oQ.s], ['touch', oT.e], ['everyBid', 1]]) { const a = get(nm + '|' + key); a.o++; if (hit) add(a, m.t, win, p, 0); }
        const a = get('takeAsk|' + key); a.o++; add(a, m.t, win, pa, fee(pa)); } } } }
const out = { made: new Date().toISOString(), windows: mk.length, days, moments, queue: Q, rows: {} }; for (const k of Object.keys(R).sort()) out.rows[k] = fin(R[k]);
const show = k => { const r = out.rows[k]; return r ? `${k.padEnd(26)} orders ${String(r.orders).padStart(5)} fill ${String(Math.round(r.fill * 100)).padStart(3)}% won ${(r.won * 100).toFixed(1)}% at ${(r.price * 100).toFixed(1)}c  ${r.ev_c >= 0 ? '+' : ''}${r.ev_c}c a fill  ${r.per_order_c}c an order  t ${r.t} (${r.windows} windows)` : k; };
console.log(`${mk.length} windows, ${days.join(' ')}, ${moments} minute marks, queue ${Q}`);
for (const key of ['all', 'block1', 'block2', 'block3', 'move:with', 'move:against', 'move:flat', 'price:10-35c', 'price:35-65c', 'price:65-90c', 'move:with block1', 'move:with block2', 'move:with block3']) { console.log(''); for (const nm of ['takeAsk', 'everyBid', 'touch', 'queue', 'through']) console.log(show(nm + '|' + key)); }
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(out, null, 1));
