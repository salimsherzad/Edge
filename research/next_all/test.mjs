// PAST TEST OF "OUR CALL FOR EVERY COIN" (v13.28, Dec 25). The before-the-round call (engine.js nextCall through scripts/next_all.mjs
// callOf: the exact function the server runs) replayed on every 15-minute Kalshi round of the nine coins, about 53 days.
// Reading time: 1:00 before the round opens, only candles that had CLOSED by then (the coin's own Coinbase 1-minute candles; 15-minute and
// 1-hour candles are built from them). Result: KALSHI'S OWN RESULT of the round (yes = UP). Money: buy our side at Kalshi's real price at
// the end of the round's FIRST minute (ask for UP, 1 - bid for DOWN) + Kalshi's fee; control = buying both sides at the same moment / 2.
// BAR, FIXED BEFORE THE FIRST RESULT: a group (a coin, a grade, "most coins agree") is worth its own paper stream only with 500+ bets,
// +1.0c or more per $1 contract after the fee, above zero in all 3 thirds of the days, and t >= 3. Anything else is a LEAN and the board
// says so. Nothing here changes a bet, size or signal rule.
// Data (not committed, ~3 min a coin): node research/kalshi15_own/fetch_coin.mjs <COIN> <folder>/<COIN> 62   for each coin
// Run: node research/next_all/test.mjs <folder>   -> data/next_all_test.json
import fs from 'fs'; import { callOf, COINS } from '../../scripts/next_all.mjs';
const D = process.argv[2] + '/', fee = p => Math.ceil(0.07 * p * (1 - p) * 100 - 1e-9) / 100, r3 = v => v == null ? null : +(+v).toFixed(3), r4 = v => v == null ? null : +(+v).toFixed(4);
const BAR = { bets: 500, per: 0.01, thirds: 3, t: 3 };
const ub = (a, t) => { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m].t <= t) lo = m + 1; else hi = m; } return lo; }; // number of bars with bar.t <= t
const agg = (m1, g) => { const out = []; let cur = null; for (const b of m1) { const k = Math.floor(b.t / g) * g; if (!cur || cur.t !== k) { if (cur) out.push(cur); cur = { t: k, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v }; } else { cur.h = Math.max(cur.h, b.h); cur.l = Math.min(cur.l, b.l); cur.c = b.c; cur.v += b.v; } } if (cur) out.push(cur); return out; };
const rows = []; // { k, s (round start), d, g, up, price, both }
for (const x of COINS) { const dir = D + x.k + '/'; if (!fs.existsSync(dir + 'markets.json')) { console.log(x.k, 'no data'); continue; }
  const M = JSON.parse(fs.readFileSync(dir + 'markets.json', 'utf8')), C = JSON.parse(fs.readFileSync(dir + 'candles.json', 'utf8'));
  const m1 = JSON.parse(fs.readFileSync(dir + 'btc1m.json', 'utf8')).map(r => ({ t: r[0], o: r[1], h: r[2], l: r[3], c: r[4], v: r[5] })).sort((a, b) => a.t - b.t), c15 = agg(m1, 900), c60 = agg(m1, 3600); let n = 0;
  for (const mk of M) { const s = Math.round(Date.parse(mk.o) / 1000), e = Math.round(Date.parse(mk.c) / 1000); if (e - s !== 900 || s % 900) continue; const nowS = s - 60;
    const i1 = ub(m1, s - 120), i15 = ub(c15, s - 1800), i60 = ub(c60, nowS - 3600); if (i1 < 200 || i15 < 60 || i60 < 40) continue; // only candles closed by the reading time
    const R = callOf(c15.slice(Math.max(0, i15 - 300), i15), c60.slice(Math.max(0, i60 - 300), i60), m1.slice(i1 - 150, i1), nowS); if (!R || R.w !== s) continue;
    const ks = (C[mk.t] || []).find(c => c[0] >= s + 60 && c[0] <= s + 120), ask = ks && ks[1], bid = ks && ks[2]; let price = null, both = null;
    if (ask > 0.02 && ask < 0.98 && bid > 0.02 && bid < 0.98 && ask >= bid) { price = R.d > 0 ? ask : 1 - bid; both = 0.5 * ((mk.res === 'yes' ? 1 : 0) - ask - fee(ask)) + 0.5 * ((mk.res === 'no' ? 1 : 0) - (1 - bid) - fee(1 - bid)); }
    rows.push({ k: x.k, s, d: R.d, g: R.g, up: mk.res === 'yes' ? 1 : -1, price, both }); n++; }
  console.log(x.k.padEnd(5), 'rounds', n); }
rows.sort((a, b) => a.s - b.s); const days = [...new Set(rows.map(r => Math.floor(r.s / 86400)))].sort((a, b) => a - b), cut = [days[Math.floor(days.length / 3)], days[Math.floor(2 * days.length / 3)]], third = r => { const d = Math.floor(r.s / 86400); return d < cut[0] ? 0 : d < cut[1] ? 1 : 2; };
const mean = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : null;
function stat(R) { const hit = R.map(r => r.up === r.d ? 1 : 0), P = R.filter(r => r.price != null), pnl = P.map(r => (r.up === r.d ? 1 : 0) - r.price - fee(r.price)), m = mean(pnl), sd = pnl.length > 1 ? Math.sqrt(pnl.reduce((s, v) => s + (v - m) ** 2, 0) / (pnl.length - 1)) : null;
  const th = [0, 1, 2].map(i => { const X = R.filter(r => third(r) === i), Y = P.filter(r => third(r) === i); return { n: X.length, hit: r3(mean(X.map(r => r.up === r.d ? 1 : 0))), per: r4(mean(Y.map(r => (r.up === r.d ? 1 : 0) - r.price - fee(r.price)))) }; });
  const o = { n: R.length, hit: r3(mean(hit)), thirds: th.map(t => t.hit), bets: P.length, price: r3(mean(P.map(r => r.price))), per: r4(m), perThirds: th.map(t => t.per), t: sd ? +(m / (sd / Math.sqrt(pnl.length))).toFixed(1) : null, ctl: r4(mean(P.map(r => r.both))) };
  o.pass = !!(o.bets >= BAR.bets && o.per >= BAR.per && o.perThirds.every(v => v > 0) && o.t >= BAR.t); return o; }
const out = { updated: new Date().toISOString(), from: new Date(rows[0].s * 1000).toISOString().slice(0, 10), to: new Date(rows.at(-1).s * 1000).toISOString().slice(0, 10), days: days.length, rounds: rows.length, bar: BAR,
  rule: 'engine.js nextCall on each coin\'s own Coinbase candles, read 1:00 before the round opens; result = Kalshi\'s result; money = our side at Kalshi\'s price after the first minute + fee',
  all: stat(rows), grades: Object.fromEntries(['A', 'B', 'C'].map(g => [g, stat(rows.filter(r => r.g === g))])), coins: {}, agree: {} };
for (const x of COINS) { const R = rows.filter(r => r.k === x.k); if (R.length) out.coins[x.k] = { ...stat(R), A: stat(R.filter(r => r.g === 'A')) }; }
// most coins agree: rounds where at least 7 / 8 / all 9 of the coins with a call say the same side (9 coins had to have a call)
const byS = new Map(); for (const r of rows) (byS.get(r.s) || byS.set(r.s, []).get(r.s)).push(r);
for (const need of [7, 8, 9]) { const R = []; for (const g of byS.values()) { if (g.length < COINS.length) continue; const u = g.filter(r => r.d > 0).length, side = u >= need ? 1 : g.length - u >= need ? -1 : 0; if (side) R.push(...g.filter(r => r.d === side)); } out.agree[need] = stat(R); }
out.pass = [['all', out.all], ...Object.entries(out.grades).map(([g, s]) => ['grade ' + g, s]), ...Object.entries(out.coins).flatMap(([k, s]) => [[k, s], [k + ' grade A', s.A]]), ...Object.entries(out.agree).map(([k, s]) => [k + ' of 9 agree', s])].filter(x => x[1].pass).map(x => x[0]);
fs.writeFileSync(new URL('../../data/next_all_test.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
const line = (nm, s) => console.log(nm.padEnd(16), 'rounds', String(s.n).padStart(6), 'right', (s.hit * 100).toFixed(1) + '%', 'thirds', s.thirds.map(v => v == null ? '-' : (v * 100).toFixed(1)).join(' / '), '| bets', s.bets, 'paid', s.price, 'per', s.per == null ? '-' : (s.per * 100).toFixed(2) + 'c', 'thirds', s.perThirds.map(v => v == null ? '-' : (v * 100).toFixed(2)).join(' / '), 't', s.t, 'ctl', s.ctl == null ? '-' : (s.ctl * 100).toFixed(2) + 'c', s.pass ? 'PASS' : '');
line('ALL', out.all); for (const g of ['A', 'B', 'C']) line('grade ' + g, out.grades[g]); for (const k of Object.keys(out.coins)) { line(k, out.coins[k]); line(k + ' A', out.coins[k].A); } for (const k of [7, 8, 9]) line(k + ' of 9 agree', out.agree[k]);
console.log('PASS:', out.pass.length ? out.pass.join(', ') : 'none');
