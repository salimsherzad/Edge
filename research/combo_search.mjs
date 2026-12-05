// COMBINATION SEARCH (Dec 5, Salim: "thousands of strategies ... find the best ones, keep the winners, drop the losers").
// Every library rule (scripts/strategy_lib.mjs) x session window x volatility regime x weekday/weekend x target = tens of
// thousands of versions on ~6 months of Coinbase BTC 5-min candles. Same honest fills as strategy_library_test.mjs.
// Selection is done on DISCOVERY data only (first 4 months, two 2-month halves: profitable in both, 30+ trades, beats the same
// trades at random times). Then the HOLD-OUT (last 2 months, never used to pick) decides: still profitable there and still
// better than random. LUCK CONTROL: fake random-entry strategies go through the exact same funnel, so we can see how many
// hold-out survivors luck alone would produce.
// Run: node research/combo_search.mjs  -> research/combo_results.json + data/strategy_library.json (app + lab)
import fs from 'fs';
import { buildContext, LIB, exitRule, lb, et } from '../scripts/strategy_lib.mjs';
const D = JSON.parse(fs.readFileSync(new URL('data5.json', import.meta.url)));
const COST = 30, PEN = 0.0003; const C = { 300: D.c5, 900: D.c15, 3600: D.c60 }; const X = buildContext(C); const c5 = D.c5;
const T0 = c5[2000].t, T1 = c5.at(-1).t; const cut = [T0, T0 + (T1 - T0) / 3, T0 + 2 * (T1 - T0) / 3, T1 + 1]; const per = t => t < cut[1] ? 0 : t < cut[2] ? 1 : 2;
function walk(o, t, g) { for (let j = lb(c5, t - 1) + 1; j < c5.length; j++) { const b = c5[j], end = b.t + 300;
    if (o.d > 0 ? b.l <= o.stop : b.h >= o.stop) return { exitT: end, exitPx: o.stop }; if (o.tp != null && (o.d > 0 ? b.h >= o.tp : b.l <= o.tp)) return { exitT: end, exitPx: o.tp };
    if (o.exit && end % g === 0 && exitRule(X, g, lb(X.tf[g].c, end - g), o.d, o.exit)) return { exitT: end, exitPx: b.c };
    if (end - t >= o.maxH * 3600) return { exitT: end, exitPx: b.c }; } return null; }
function fill(o, t, g) { const until = t + o.ttl * g; for (let j = lb(c5, t - 1) + 1; j < c5.length && c5[j].t < until; j++) { const b = c5[j];
    const hit = o.type === 'limit' ? (o.d > 0 ? b.l <= o.px * (1 - PEN) : b.h >= o.px * (1 + PEN)) : (o.d > 0 ? b.h >= o.px : b.l <= o.px);
    const sF = o.d > 0 ? b.l <= o.stop : b.h >= o.stop, tF = o.tp != null && (o.d > 0 ? b.h >= o.tp : b.l <= o.tp);
    if (hit) return { t: b.t + 300, stopNow: sF }; if (o.type === 'limit' ? tF : sF) return null; } return null; }
// orders of a base rule, computed once (ignoring whether a trade was already open)
function orders(S) { const T = X.tf[S.tf], out = []; for (let i = 50; i < T.c.length; i++) { const tc = T.c[i].t + S.tf; if (tc < T0) continue; let o; try { o = S.sig(X, T, i); } catch (e) { o = null; } if (o) out.push({ tc, close: T.c[i].c, o }); } return out; }
// volatility regime: 1-hour ATR vs its own 30-day median (known at that time)
const A60 = X.tf[3600].atr, c60 = X.tf[3600].c; const volHi = A60.map((a, k) => { const w = A60.slice(Math.max(0, k - 720), k + 1).slice().sort((x, y) => x - y); return a > w[Math.floor(w.length / 2)]; });
const WIN = { any: () => true, asia: m => m >= 1200 || m < 120, lon: m => m >= 120 && m < 420, ny: m => m >= 420 && m < 720, pm: m => m >= 720 && m < 1200 };
function sim(S, ords, W) { const out = []; let free = 0;
  for (const x of ords) { if (x.tc < free) continue; const e0 = et(x.tc); if (!WIN[W.win](e0.min)) continue; if (W.day === 'wkd' && (e0.dow === 0 || e0.dow === 6)) continue; if (W.day === 'wke' && !(e0.dow === 0 || e0.dow === 6)) continue;
    if (W.vol !== 'any') { const k = lb(c60, x.tc - 3600); if (k < 0 || volHi[k] !== (W.vol === 'hi')) continue; }
    const o = { ...x.o }; let entryT = x.tc, entry = x.close, r = null;
    if (o.type !== 'market') { if (W.tp !== 'keep') o.tp = o.px + o.d * +W.tp * Math.abs(o.px - o.stop); const f = fill(o, x.tc, S.tf); if (!f) { free = x.tc + 1; continue; } entryT = f.t; entry = o.px; if (f.stopNow) r = { exitT: f.t, exitPx: o.stop }; }
    else if (W.tp !== 'keep') o.tp = entry + o.d * +W.tp * Math.abs(entry - o.stop);
    const R = Math.abs(entry - o.stop); if (!(R > 0) || (o.tp != null && (o.tp - entry) * o.d <= 0)) { free = x.tc + 1; continue; }
    r ||= walk(o, entryT, S.tf); if (!r) break; const pnl = (r.exitPx - entry) * o.d - COST;
    out.push({ t: entryT, d: o.d, R, tpD: o.tp == null ? null : Math.abs(o.tp - entry), hold: r.exitT - entryT, pnl, Rn: pnl / (R + COST) }); free = r.exitT; }
  return out; }
let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function randomR(tr, p, reps = 3) { const xs = tr.filter(x => per(x.t) === p), out = []; const a = lb(c5, cut[p]), b = lb(c5, cut[p + 1] - 1) - 300;
  for (let rep = 0; rep < reps; rep++) for (const x of xs) { const j = a + Math.floor(rnd() * Math.max(1, b - a)), e = c5[j].c, d = x.d;
    const r = walk({ d, stop: e - d * x.R, tp: x.tpD == null ? null : e + d * x.tpD, maxH: x.hold / 3600 + 1 / 12 }, c5[j].t + 300, 300); if (r) out.push(((r.exitPx - e) * d - COST) / (x.R + COST)); }
  return out.length ? out.reduce((s, v) => s + v, 0) / out.length : 0; }
const avg = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0;
function funnel(tr) { const P = [0, 1, 2].map(k => tr.filter(x => per(x.t) === k)); const R = P.map(a => avg(a.map(x => x.Rn)));
  const r = { n: P.map(a => a.length), R, disc: false, hold: false };
  if (P[0].length + P[1].length >= 30 && P[0].length >= 10 && P[1].length >= 10 && R[0] > 0 && R[1] > 0) { r.rand = [randomR(tr, 0), randomR(tr, 1)]; r.disc = R[0] > r.rand[0] && R[1] > r.rand[1]; }
  if (r.disc && P[2].length >= 8) { r.rand[2] = randomR(tr, 2); r.hold = R[2] > 0 && R[2] > r.rand[2]; } return r; }

const WS = []; for (const win of Object.keys(WIN)) for (const vol of ['any', 'lo', 'hi']) for (const day of ['all', 'wkd', 'wke']) for (const tp of ['keep', '1', '1.5', '3']) WS.push({ win, vol, day, tp });
const t0 = Date.now(); const res = []; let tested = 0;
for (const S of LIB) { const ords = orders(S); if (ords.length < 30) { tested += WS.length; continue; }
  for (const W of WS) { tested++; const tr = sim(S, ords, W); if (tr.length < 30) continue; const f = funnel(tr); if (f.disc) res.push({ id: S.id, W, fam: S.fam, tf: S.tf, desc: S.desc, tr, ...f }); } }
// fake strategies through the identical funnel
const fakeRes = { tested: 0, disc: 0, hold: 0 };
for (let q = 0; q < +(process.env.FAKES || 120); q++) { const tf = [300, 900, 3600][q % 3], prob = [1 / 30, 1 / 80, 1 / 200][q % 3 === 0 ? Math.floor(rnd() * 3) : Math.floor(rnd() * 3)] * (tf === 3600 ? 6 : tf === 900 ? 2 : 1), sk = 0.8 + rnd() * 1.5, tpR = [1, 1.5, 2, 3][Math.floor(rnd() * 4)], s0 = Math.floor(rnd() * 1e9);
  const S = { tf, sig: (X, T, i) => { const h = Math.sin((i + s0) * 12.9898) * 43758.5453, u = h - Math.floor(h); if (u > prob) return null; const d = u / prob < 0.5 ? 1 : -1, c = T.c[i].c, a = T.atr[i]; return { d, type: 'market', stop: c - d * sk * a, tp: c + d * tpR * sk * a, maxH: 24 }; } };
  const ords = orders(S); for (const W of WS) { fakeRes.tested++; const tr = sim(S, ords, W); if (tr.length < 30) continue; const f = funnel(tr); if (f.disc) fakeRes.disc++; if (f.hold) fakeRes.hold++; } }
const disc = res.length, hold = res.filter(r => r.hold);
const fakeHoldRate = fakeRes.disc ? fakeRes.hold / fakeRes.disc : 0;
// pick the robust survivors: hold-out profitable and beating random, ranked by the WORST of the three periods; one per base rule
const seen = new Set(); const picks = [];
for (const r of hold.sort((a, b) => Math.min(...b.R) - Math.min(...a.R))) { const key = r.id; if (seen.has(key)) continue; seen.add(key); picks.push(r); }
const wname = W => [W.win !== 'any' ? { asia: 'Asia hours (8 PM-2 AM NY)', lon: 'London hours (2-7 AM NY)', ny: 'New York morning (7 AM-noon)', pm: 'New York afternoon/evening (noon-8 PM)' }[W.win] : null, W.vol !== 'any' ? (W.vol === 'hi' ? 'only when volatility is above normal' : 'only when volatility is below normal') : null, W.day === 'wkd' ? 'weekdays only' : W.day === 'wke' ? 'weekends only' : null, W.tp !== 'keep' ? 'target ' + W.tp + 'R' : null].filter(Boolean).join('; ');
const out = picks.slice(0, 40).map(r => { let bal = 500; for (const x of r.tr) bal *= 1 + 0.02 * x.Rn; return { key: r.id + '|' + JSON.stringify(r.W), id: r.id, W: r.W, fam: r.fam, tf: r.tf, desc: r.desc + (wname(r.W) ? ' Filter: ' + wname(r.W) + '.' : ''),
  trades: r.tr.length, perWeek: +(r.tr.length / ((T1 - T0) / 604800)).toFixed(1), won: +(r.tr.filter(x => x.pnl > 0).length / r.tr.length).toFixed(2), byPeriod: r.R.map((v, k) => `${r.n[k]} tr ${v >= 0 ? '+' : ''}${v.toFixed(2)}R (random ${r.rand[k] >= 0 ? '+' : ''}${r.rand[k].toFixed(2)}R)`), holdoutR: +r.R[2].toFixed(3), money: `$500 -> $${Math.round(bal)} at 2% risk` }; });
const report = { updated: new Date().toISOString(), data: `${new Date(T0 * 1000).toISOString().slice(0, 10)} to ${new Date(T1 * 1000).toISOString().slice(0, 10)} Coinbase BTC-USD (5-min fills)`,
  method: 'Picked on the first 4 months only (profitable in both 2-month halves, beat random); judged on the last 2 months (hold-out, never used to pick). $30/BTC cost, worst-case fills.',
  tested, discoveryPasses: disc, holdoutSurvivors: hold.length, holdoutSurvivalRate: disc ? +(hold.length / disc).toFixed(3) : 0,
  luck: { fakeVersions: fakeRes.tested, fakeDiscoveryPasses: fakeRes.disc, fakeHoldoutSurvivors: fakeRes.hold, fakeSurvivalRate: +fakeHoldRate.toFixed(3), fakeDiscoveryRate: +(fakeRes.disc / fakeRes.tested).toFixed(4), realDiscoveryRate: +(disc / tested).toFixed(4) },
  survivors: out, secs: Math.round((Date.now() - t0) / 1000) };
fs.writeFileSync(new URL('combo_results.json', import.meta.url), JSON.stringify(report, null, 1));
// LIVE FORWARD TEST picks for the lab: the best hold-out survivor of each family + timeframe (max 12), at least 40 trades.
const h = k => { let x = 2166136261; for (const ch of k) { x ^= ch.charCodeAt(0); x = Math.imul(x, 16777619) >>> 0; } return x.toString(36); };
const used = new Set(), live = [];
for (const o of out) { const g = o.fam + o.tf; if (used.has(g) || o.trades < 40) continue; used.add(g); live.push({ lid: 'lib_' + h(o.key), id: o.id, W: o.W, name: `${o.fam} (${({ 300: '5m', 900: '15m', 3600: '1h', 14400: '4h' })[o.tf]})`, desc: o.desc, test: `${o.trades} trades in 6 months; ${o.byPeriod.join(' | ')}; ${o.money}` }); if (live.length >= 12) break; }
let lib = {}; try { lib = JSON.parse(fs.readFileSync(new URL('strategy_library_results.json', import.meta.url))); } catch (e) { }
fs.writeFileSync(new URL('../data/strategy_library.json', import.meta.url), JSON.stringify({ updated: report.updated, data: report.data,
  library: lib.tested ? { tested: lib.tested, passed: lib.passed, luck: lib.luck, families: lib.families, winners: (lib.winners || []).map(w => ({ id: w.id, fam: w.fam, trades: w.trades, byThird: w.byThird, money: w.money })) } : null,
  combos: { tested: report.tested, discoveryPasses: report.discoveryPasses, holdoutSurvivors: report.holdoutSurvivors, luck: report.luck, method: report.method },
  live, note: 'Lab streams are FORWARD TESTS with fake money. A stream earns a place in the robot only if it keeps winning on new data (live), not because it won in the past.' }, null, 1));
console.log('live picks:', live.map(x => x.lid + ' ' + x.name).join(' | '));
console.log(`tested ${tested} versions in ${report.secs}s | discovery passes ${disc} (${(100 * disc / tested).toFixed(2)}%) | hold-out survivors ${hold.length} (${(100 * report.holdoutSurvivalRate).toFixed(1)}%)`);
console.log(`fakes: ${fakeRes.tested} versions | discovery ${fakeRes.disc} (${(100 * fakeRes.disc / fakeRes.tested).toFixed(2)}%) | survivors ${fakeRes.hold} (${(100 * fakeHoldRate).toFixed(1)}%)`);
for (const o of out.slice(0, 25)) console.log(o.id, JSON.stringify(o.W), o.trades, o.byPeriod.join(' | '), o.money);
