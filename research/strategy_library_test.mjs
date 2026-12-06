// STRATEGY LIBRARY TEST (Dec 5, Salim: "hundreds, thousands of strategies ... keep the winners, put away the losers").
// Runs every rule in scripts/strategy_lib.mjs on ~6 months of Coinbase BTC-USD 5-min / 15-min / 1-hour candles.
// Honest-test rules (team board rule 3):
//  - signals use CLOSED candles only; market orders fill at the signal candle's close; limit orders must trade THROUGH the
//    price by 0.03% to count as filled; stop orders fill at their price.
//  - stops/targets checked on 5-min candles; a candle that hits both = STOP (worst case); $30 per BTC cost every trade.
//  - one trade at a time per strategy. Results in R = profit / (risk + cost), which is what 2%-risk sizing turns into money.
//  - PASS = 40+ trades, 10+ in each third of the period, profitable in ALL three thirds, and better than the same trades
//    placed at random times (same side, stop and target) in every third.
//  - LUCK CHECK: the same test is run on 400 RANDOM fake strategies; their pass rate tells how many of our passes are luck.
// Run: gunzip -k research/data5.json.gz && node research/strategy_library_test.mjs   (writes research/strategy_library_results.json
//      and data/strategy_library.json for the app and the lab)
import fs from 'fs';
import { buildContext, LIB, exitRule, lb, et } from '../scripts/strategy_lib.mjs';
const D = JSON.parse(fs.readFileSync(new URL('data5.json', import.meta.url)));
const COST = 30, PEN = 0.0003;
const C = { 300: D.c5, 900: D.c15, 3600: D.c60 }; const X = buildContext(C); const c5 = D.c5;
const T0 = c5[300 * 0 + 2000].t, T1 = c5.at(-1).t; // skip ~1 week of warm-up
const cut = [T0, T0 + (T1 - T0) / 3, T0 + 2 * (T1 - T0) / 3, T1 + 1];
const per = t => t < cut[1] ? 0 : t < cut[2] ? 1 : 2;

// walk an open trade on 5-min candles from time t (entry time) -> {exitT, exitPx, how}
function walk(o, t, g) { let j = lb(c5, t - 1) + 1;
  for (; j < c5.length; j++) { const b = c5[j], end = b.t + 300;
    const hs = o.d > 0 ? b.l <= o.stop : b.h >= o.stop, ht = o.tp != null && (o.d > 0 ? b.h >= o.tp : b.l <= o.tp);
    if (hs) return { exitT: end, exitPx: o.stop, how: 'stop' }; if (ht) return { exitT: end, exitPx: o.tp, how: 'target' };
    if (o.exit && end % g === 0) { const k = lb(X.tf[g].c, end - g); if (exitRule(X, g, k, o.d, o.exit)) return { exitT: end, exitPx: b.c, how: 'rule' }; }
    if (end - t >= o.maxH * 3600) return { exitT: end, exitPx: b.c, how: 'time' }; }
  return null; }
// pending limit/stop order -> fill time or null
function fill(o, t, g) { const until = t + o.ttl * g; let j = lb(c5, t - 1) + 1;
  for (; j < c5.length && c5[j].t < until; j++) { const b = c5[j];
    const hit = o.type === 'limit' ? (o.d > 0 ? b.l <= o.px * (1 - PEN) : b.h >= o.px * (1 + PEN)) : (o.d > 0 ? b.h >= o.px : b.l <= o.px);
    const stopFirst = o.d > 0 ? b.l <= o.stop : b.h >= o.stop, tpFirst = o.tp != null && (o.d > 0 ? b.h >= o.tp : b.l <= o.tp);
    if (hit) { if (stopFirst) return { t: b.t + 300, stopNow: true }; return { t: b.t + 300 }; } // same candle fill+stop = stop (worst case)
    if (o.type === 'limit' ? tpFirst : stopFirst) return null; } // price left without us
  return null; }

export function simulate(S) { const T = X.tf[S.tf]; if (!T) return []; const out = []; let free = T0;
  for (let i = 50; i < T.c.length; i++) { const tc = T.c[i].t + S.tf; if (tc < free) continue; let o; try { o = S.sig(X, T, i); } catch (e) { o = null; } if (!o) continue;
    let entryT = tc, entry = T.c[i].c, r;
    if (o.type !== 'market') { const f = fill(o, tc, S.tf); if (!f) { free = tc + 1; continue; } entryT = f.t; entry = o.px; if (f.stopNow) { r = { exitT: f.t, exitPx: o.stop, how: 'stop' }; } }
    const R = Math.abs(entry - o.stop); if (!(R > 0) || (o.tp != null && (o.tp - entry) * o.d <= 0)) { free = tc + 1; continue; }
    r ||= walk(o, entryT, S.tf); if (!r) break;
    const pnl = (r.exitPx - entry) * o.d - COST; out.push({ t: entryT, d: o.d, e: entry, R, tpD: o.tp == null ? null : Math.abs(o.tp - entry), hold: r.exitT - entryT, pnl, Rn: pnl / (R + COST), how: r.how }); free = r.exitT; }
  return out; }
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function randomR(tr, reps = 3) { const out = [[], [], []];
  for (let rep = 0; rep < reps; rep++) for (const x of tr) { const p = per(x.t); const a = lb(c5, cut[p]), b = lb(c5, cut[p + 1] - 1) - 300; const j = a + Math.floor(rnd() * Math.max(1, b - a)); const e = c5[j].c, d = x.d;
    const o = { d, stop: e - d * x.R, tp: x.tpD == null ? null : e + d * x.tpD, maxH: x.hold / 3600 + 1 / 12 }; const r = walk(o, c5[j].t + 300, 300); if (!r) continue; out[p].push(((r.exitPx - e) * d - COST) / (x.R + COST)); }
  return out.map(a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0); }
const avg = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0;
function judge(tr) { const P = [0, 1, 2].map(k => tr.filter(x => per(x.t) === k)); const st = P.map(a => ({ n: a.length, R: avg(a.map(x => x.Rn)), win: a.length ? a.filter(x => x.pnl > 0).length / a.length : 0 }));
  const gw = tr.filter(x => x.Rn > 0).reduce((s, x) => s + x.Rn, 0), gl = -tr.filter(x => x.Rn < 0).reduce((s, x) => s + x.Rn, 0);
  let bal = 500; for (const x of tr) bal *= 1 + 0.02 * x.Rn; const last30 = tr.filter(x => x.t > T1 - 30 * 86400);
  const base = { n: tr.length, st, R: avg(tr.map(x => x.Rn)), gross: avg(tr.map(x => (x.pnl + COST) / (x.R + COST))), pf: gl ? gw / gl : gw ? 99 : 0, bal, last30: { n: last30.length, R: avg(last30.map(x => x.Rn)) } };
  base.prelim = tr.length >= 40 && st.every(s => s.n >= 10 && s.R > 0); if (base.prelim) { base.rand = randomR(tr); base.pass = st.every((s, k) => s.R > base.rand[k]); } else base.pass = false; return base; }

// ---- fake strategies for the luck check: random entries at the same kinds of frequency, stops and targets ----
function fakeStrats(n) { const out = []; for (let q = 0; q < n; q++) { const tf = [300, 900, 3600][q % 3], prob = [1 / 30, 1 / 80, 1 / 200][Math.floor(rnd() * 3)] * (tf === 3600 ? 6 : tf === 900 ? 2 : 1), sk = 0.8 + rnd() * 1.5, tpR = [1, 1.5, 2, 3][Math.floor(rnd() * 4)], s0 = Math.floor(rnd() * 1e9);
  out.push({ id: 'fake' + q, tf, sig: (X, T, i) => { const h = Math.sin((i + s0) * 12.9898) * 43758.5453; const u = h - Math.floor(h); if (u > prob) return null; const d = (u / prob) < 0.5 ? 1 : -1, c = T.c[i].c, a = T.atr[i]; return { d, type: 'market', stop: c - d * sk * a, tp: c + d * tpR * sk * a, maxH: 24 }; } }); } return out; }

const t0 = Date.now(); const rows = [];
for (const S of LIB) { const tr = simulate(S); const j = judge(tr); rows.push({ id: S.id, fam: S.fam, tf: S.tf, desc: S.desc, ...j, tr }); }
const fakes = fakeStrats(+(process.env.FAKES || 400)).map(S => judge(simulate(S)));
const fakePass = fakes.filter(f => f.pass).length / fakes.length, fakePrelim = fakes.filter(f => f.prelim).length / fakes.length;
const passed = rows.filter(r => r.pass).sort((a, b) => Math.min(...b.st.map(s => s.R)) - Math.min(...a.st.map(s => s.R)));
const fmt = r => ({ id: r.id, fam: r.fam, tf: r.tf, desc: r.desc, trades: r.n, perWeek: +(r.n / ((T1 - T0) / 604800)).toFixed(1), avgR: +r.R.toFixed(3), pf: +r.pf.toFixed(2), byThird: r.st.map(s => `${s.n} tr, won ${Math.round(s.win * 100)}%, ${s.R >= 0 ? '+' : ''}${s.R.toFixed(2)}R`), randomR: r.rand && r.rand.map(x => +x.toFixed(2)), last30d: `${r.last30.n} tr, ${r.last30.R >= 0 ? '+' : ''}${r.last30.R.toFixed(2)}R`, money: `$500 -> $${Math.round(r.bal)} at 2% risk` });
// family scoreboard: best version of each family and how many versions passed
const fams = {}; for (const r of rows) { const f = (fams[r.fam] ||= { fam: r.fam, versions: 0, passed: 0, profitableAllThirds: 0, best: null }); f.versions++; if (r.pass) f.passed++; if (r.prelim) f.profitableAllThirds++; if (!f.best || r.R > f.best.R && r.n >= 20) f.best = r; }
const med = a => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : null; };
for (const f of Object.values(fams)) { const rs = rows.filter(r => r.fam === f.fam && r.n >= 20); f.medR = med(rs.map(r => r.R)); f.medGross = med(rs.map(r => r.gross)); f.medN = med(rs.map(r => r.n)); }
const famRows = Object.values(fams).map(f => ({ fam: f.fam, versions: f.versions, medianR: f.medR == null ? null : +f.medR.toFixed(3), medianBeforeCostR: f.medGross == null ? null : +f.medGross.toFixed(3), medianTrades: f.medN, passed: f.passed, profitableAllThirds: f.profitableAllThirds, best: f.best && { id: f.best.id, trades: f.best.n, avgR: +f.best.R.toFixed(3), money: `$500 -> $${Math.round(f.best.bal)}` } })).sort((a, b) => b.passed - a.passed || (b.best?.avgR ?? -9) - (a.best?.avgR ?? -9));
const span = `${new Date(T0 * 1000).toISOString().slice(0, 10)} to ${new Date(T1 * 1000).toISOString().slice(0, 10)}`;
const report = { updated: new Date().toISOString(), data: span + ' Coinbase BTC-USD 5m/15m/1h', tested: rows.length, passed: passed.length,
  luck: { fakeStrategies: fakes.length, fakePassRate: +fakePass.toFixed(3), expectedLuckyPasses: +(fakePass * rows.length).toFixed(1), fakeProfitableAllThirds: +fakePrelim.toFixed(3) },
  rules: 'Closed candles only; $30/BTC cost; worst case when a candle hits stop and target; pass = 40+ trades, profitable in all 3 periods (2 months each) and better than the same trades at random times.',
  families: famRows, winners: passed.map(fmt), nearMisses: rows.filter(r => r.prelim && !r.pass).sort((a, b) => b.R - a.R).slice(0, 20).map(fmt),
  worst: rows.filter(r => r.n >= 40).sort((a, b) => a.R - b.R).slice(0, 10).map(fmt), secs: Math.round((Date.now() - t0) / 1000) };
fs.writeFileSync(new URL('strategy_library_results.json', import.meta.url), JSON.stringify(report, null, 1));
fs.writeFileSync(new URL('strategy_library_trades.json', import.meta.url), JSON.stringify(Object.fromEntries(passed.map(r => [r.id, r.tr.map(x => [x.t, x.d, Math.round(x.e), +x.Rn.toFixed(3)])]))));
console.log(`tested ${rows.length} in ${report.secs}s | passed ${passed.length} | fake pass rate ${(fakePass * 100).toFixed(1)}% -> ~${report.luck.expectedLuckyPasses} lucky passes expected`);
for (const f of famRows) console.log(f.fam.padEnd(40), `${f.passed}/${f.versions} passed | median ${f.medianR}R (before cost ${f.medianBeforeCostR}R, ${f.medianTrades} tr) | best ${f.best?.avgR}R (${f.best?.trades} tr)`);
for (const w of report.winners.slice(0, 30)) console.log('WIN', w.id, w.trades, w.avgR, w.byThird.join(' | '), 'rand', w.randomR, w.last30d, w.money);
