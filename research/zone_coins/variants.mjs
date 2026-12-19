// ZONE VERSION SEARCH, COUNTED HONESTLY (Dec 19). research/trade_search.mjs (Dec 4) tried 5,400 versions of the Zone limit-order trade
// and said 1,129 made money in all periods; three of them became the Strategy lab's "zone limit scalps" (zl15a / zl15b / zl15c in
// scripts/lab.mjs, shown with "won 82-89% in every period"). That search has the counting error found on Dec 16: its exit check starts
// on the candle that FILLED the order, so a target touched BEFORE the fill counted as a win. This re-runs the same search honestly:
//   old   : the Dec 4 count (a target anywhere in the fill candle counts)
//   sure  : a target in the fill candle counts only when that candle also CLOSES past it (certain; can miss a few real wins)
//   exact : the fill candle replayed on its 1-minute candles (only for versions whose fill candles are in the 1-minute cache:
//           strong zones, order filled 0.05 hourly moves through the edge = the robot's own fills; 1 in 6 versions)
// Bitcoin, one year of Coinbase 15-min + 1-hour candles, 6 two-month periods, $30 per coin cost, same candle hits stop and target = stop.
// The 'crowd' filter of the Dec 4 search needs funding history and is left out (4,320 versions instead of 5,400).
// RULES FIXED BEFORE THE FIRST RUN:
//   a version is a LEAD only when the honest count ('exact' where it exists, else 'sure') shows 15+ trades and a profit after cost in
//   EVERY one of the 6 periods AND it beats the same trades taken at random times (same side, stop and target distance) in every
//   period. A lead still needs a live practice record; nothing is switched on from here.
// Run: node research/zone_coins/fetch.mjs 370 && node research/zone_coins/fetch_m1.mjs && node research/zone_coins/variants.mjs -> data/zone_variants.json
import fs from 'fs'; import zlib from 'zlib';
import { exitOf, lb, atrAt, E } from '../../scripts/zone_coins_lib.mjs';
const P = 6, COST = 30, MIN = 15, r0 = x => Math.round(x), r2 = x => Math.round(x * 100) / 100;
const D = JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL('data/BTC.json.gz', import.meta.url)))), c15 = D.c15, c60 = D.c60;
const m1 = new Map(); for (const [t, a] of Object.entries(JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL('data/BTC_m1.json.gz', import.meta.url)))))) m1.set(+t, a.map(([tt, o, h, l, c]) => ({ t: tt, o, h, l, c })));
const t0 = c15[0].t, t1 = c15.at(-1).t + 900, per = t => Math.min(P - 1, Math.floor((t - t0) / (t1 - t0) * P));
const st15 = E.supertrend(c15).dir, st60 = E.supertrend(c60).dir;

// zones exactly as the robot sees them (rebuilt every closed hour from closed candles) - same as trade_search.mjs / zone_coins_lib.mjs
const zones = new Map();
for (let i = 140; i < c60.length; i++) { const t = c60[i].t + 3600, i15 = lb(c15, t, 900); if (i15 < 119) continue;
  const K = E.keyZones(c15.slice(i15 - 119, i15 + 1), c60.slice(i - 119, i + 1), c60[i].c, null, null);
  for (const s of ['sup', 'dem']) for (const k of ['near', 'strong']) { const z = K[s][k]; if (!z) continue; const key = s + Math.round(z.top) + '|' + Math.round(z.bot); if (!zones.has(key)) zones.set(key, { top: z.top, bot: z.bot, side: s, seen: t, strong: k === 'strong' || z.score >= 6 }); } }
const Z = [...zones.values()];

const G = { tpm: [0.3, 0.5, 0.75, 1, 1.5], sb: [0.1, 0.25, 0.5], pen: [0.05, 0.1, 0.2], zones: ['strong', 'all'], filter: ['none', 'trend60', 'against60', 'trend15'], side: [0, 1, -1], hold: [8, 24], space: [1, 4] };
const MODES = ['old', 'sure', 'exact'], SAME = { old: 'robot', sure: 'close', exact: 'm1' };
// every fill of one (zones, pen) pair, with its result under every (target, stop, hold, count) - worked out once, reused by all versions
const fillSets = new Map();
function fillsOf(zn, pen) { const key = zn + '|' + pen; if (fillSets.has(key)) return fillSets.get(key); const F = [];
  for (const z of Z) { if (zn !== 'all' && !z.strong) continue; const d = z.side === 'dem' ? 1 : -1, edge = d > 0 ? z.top : z.bot, far = d > 0 ? z.bot : z.top, j0 = lb(c15, z.seen, 900) + 1;
    for (let j = j0; j < c15.length && j <= j0 + 384; j++) { const b = c15[j]; if (d > 0 ? b.c < far : b.c > far) break; const a = atrAt(c60, b.t); if (!a) continue;
      if (d > 0 ? b.l <= edge - pen * a : b.h >= edge + pen * a) { F.push({ j, t: b.t, d, edge, far, a, fillPx: edge - d * pen * a, p: per(b.t), tr60: st60[lb(c60, b.t, 3600)], tr15: st15[lb(c15, b.t, 900)], res: new Map() }); break; } } }
  F.sort((x, y) => x.t - y.t); fillSets.set(key, F); return F; }
// profit per coin after cost of one fill; null = still open at the end of the data
function result(f, tpm, sb, hold, mode) { const k = tpm + '|' + sb + '|' + hold + '|' + mode; if (f.res.has(k)) return f.res.get(k);
  const stop = f.far - f.d * sb * f.a, tp = f.edge + f.d * tpm * f.a, o = exitOf(c15, f.j, f.d, f.edge, stop, tp, f.t, SAME[mode], m1, f.fillPx, hold * 3600);
  const r = o.how ? { usd: (o.exitPx - f.edge) * f.d - COST, sameBar: o.how === 'target' && o.exitT === f.t + 900 } : null; f.res.set(k, r); return r; }
const hasExact = V => V.zones === 'strong' && V.pen === 0.05;
function trades(V, mode) { const last = { 1: -Infinity, '-1': -Infinity }, out = [];
  for (const f of fillsOf(V.zones, V.pen)) { if (V.side && V.side !== f.d) continue;
    if (V.filter === 'trend60' && f.tr60 !== f.d) continue; if (V.filter === 'against60' && f.tr60 === f.d) continue; if (V.filter === 'trend15' && f.tr15 !== f.d) continue;
    if (f.t < last[f.d] + V.space * 3600) continue; last[f.d] = f.t; const r = result(f, V.tpm, V.sb, V.hold, mode); if (r) out.push({ f, usd: r.usd, sameBar: r.sameBar }); }
  return out; }
const stat = T => { const n = T.length; if (!n) return { n: 0, win: null, usd: null }; return { n, win: r0(T.filter(x => x.usd > 0).length / n * 100), usd: r0(T.reduce((a, x) => a + x.usd, 0) / n) }; };
const byP = T => Array.from({ length: P }, (_, p) => stat(T.filter(x => x.f.p === p)));
const judge = T => { const ps = byP(T); return { ...stat(T), periods: ps.map(s => s.usd), periodsUp: ps.filter(s => s.n && s.usd > 0).length, worst: Math.min(...ps.map(s => s.n ? s.usd : -1e9)), allUp: ps.every(s => s.n >= MIN && s.usd > 0) }; };
// the same trades at random times inside the same period (same side, stop and target the same distance away, same longest hold)
function randomByP(V, T) { let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, R = Array.from({ length: P }, () => []);
  for (const x of T) for (let r = 0; r < 5; r++) { const p = x.f.p, lo = Math.floor(p * c15.length / P), hi = Math.floor((p + 1) * c15.length / P) - 100, j = Math.max(200, lo + Math.floor(rnd() * Math.max(1, hi - lo))), e = c15[j].c, f = x.f, d = f.d;
    const o = exitOf(c15, j + 1, d, e, e - d * Math.abs(f.edge - (f.far - d * V.sb * f.a)), e + d * V.tpm * f.a, c15[j].t + 900, 'robot', null, null, V.hold * 3600); if (o.how) R[p].push((o.exitPx - e) * d - COST); }
  return R.map(a => a.length ? r0(a.reduce((s, v) => s + v, 0) / a.length) : null); }

const versions = []; (function g(i, cur) { const ks = Object.keys(G); if (i === ks.length) { versions.push({ ...cur }); return; } for (const v of G[ks[i]]) g(i + 1, { ...cur, [ks[i]]: v }); })(0, {});
const idOf = V => `tp${V.tpm}-sb${V.sb}-pen${V.pen}-${V.zones}-${V.filter}-${V.side === 1 ? 'long' : V.side === -1 ? 'short' : 'both'}-h${V.hold}-sp${V.space}`;
const count = { old: { tried: 0, allUp: 0, profit: 0 }, sure: { tried: 0, allUp: 0, profit: 0 }, exact: { tried: 0, allUp: 0, profit: 0 } }, honestUp = [], near = [], rows = new Map();
let exactOldAllUp = 0, exactOldProfit = 0;
for (const V of versions) { const J = {}; for (const mode of MODES) { if (mode === 'exact' && !hasExact(V)) continue; const j = judge(trades(V, mode)); J[mode] = j; count[mode].tried++; if (j.allUp) count[mode].allUp++; if (j.n >= P * MIN && j.usd > 0) count[mode].profit++; }
  if (J.exact) { if (J.old.allUp) exactOldAllUp++; if (J.old.n >= P * MIN && J.old.usd > 0) exactOldProfit++; }
  const h = J.exact || J.sure; if (h.allUp) honestUp.push({ V, h, count: J.exact ? 'exact' : 'sure', old: J.old }); if (h.n >= P * MIN) near.push({ V, h, count: J.exact ? 'exact' : 'sure', old: J.old }); rows.set(idOf(V), J); }
honestUp.sort((a, b) => b.h.worst - a.h.worst);
const leads = []; for (const r of honestUp.slice(0, 60)) { const T = trades(r.V, r.count), rnd = randomByP(r.V, T), beats = r.h.periods.every((v, p) => rnd[p] == null || v > rnd[p]);
  const row = { id: idOf(r.V), count: r.count, n: r.h.n, win: r.h.win, usd: r.h.usd, periods: r.h.periods, random: rnd, beatsRandom: beats, old: { win: r.old.win, usd: r.old.usd } }; if (beats) leads.push(row); r.row = row; }

// the closest versions under the honest count (most periods up, then profit a trade): shown so "nothing passed" has numbers behind it
near.sort((a, b) => b.h.periodsUp - a.h.periodsUp || b.h.usd - a.h.usd);
const nearest = near.slice(0, 5).map(r => ({ id: idOf(r.V), V: r.V, count: r.count, n: r.h.n, win: r.h.win, usd: r.h.usd, periods: r.h.periods, periodsUp: r.h.periodsUp, random: randomByP(r.V, trades(r.V, r.count)), old: { win: r.old.win, usd: r.old.usd, periodsUp: r.old.periodsUp } }));
const upByPeriods = Array.from({ length: P + 1 }, (_, k) => near.filter(r => r.h.periodsUp === k).length); // how many versions were up in 0, 1, ... 6 periods (honest count, 90+ trades)
// the versions people see: the robot's own Zone rule and the three Strategy-lab streams built from the Dec 4 search
const SHOWN = [
  { key: 'robot', name: 'The robot\'s Zone rule (search count: no "one trade at a time" gate)', V: { tpm: 0.5, sb: 0.25, pen: 0.05, zones: 'strong', filter: 'none', side: 0, hold: 24, space: 4 } },
  { key: 'zl15a', name: '15-min zone scalp, more trades', said: 'profit in all 3 periods', V: { tpm: 0.5, sb: 0.25, pen: 0.05, zones: 'strong', filter: 'none', side: 0, hold: 24, space: 1 } },
  { key: 'zl15b', name: '15-min zone scalp with trend', said: '130 trades, won 82-89% in every period', V: { tpm: 0.5, sb: 0.5, pen: 0.05, zones: 'strong', filter: 'trend15', side: 0, hold: 24, space: 4 } },
  { key: 'zl15c', name: '15-min dip buy at demand', said: '147 trades, won 65-70% in every period', V: { tpm: 0.75, sb: 0.25, pen: 0.05, zones: 'strong', filter: 'against60', side: 1, hold: 24, space: 4 } } ];
let LAB = {}; try { LAB = JSON.parse(fs.readFileSync(new URL('../../data/lab.json', import.meta.url))).strats || {}; } catch {}
const shown = SHOWN.map(s => { const J = rows.get(idOf(s.V)), To = trades(s.V, 'old'), Te = trades(s.V, 'exact'), ex = new Map(Te.map(x => [x.f.d + ':' + x.f.t, x]));
  const sb = To.filter(x => x.sameBar), notReal = sb.filter(x => { const y = ex.get(x.f.d + ':' + x.f.t); return !(y && y.sameBar); }).length;
  const A = LAB[s.key], live = A && A.summary ? { n: A.summary.n, won: A.summary.won, pnl: A.summary.pnl, stopped: /^Auto-stopped/.test(A.retired || '') ? A.retired : null } : null;
  const pick = j => ({ n: j.n, win: j.win, usd: j.usd, periods: j.periods, periodsUp: j.periodsUp });
  return { key: s.key, name: s.name, said: s.said || null, id: idOf(s.V), old: pick(J.old), exact: pick(J.exact), sure: pick(J.sure), sameCandleWins: sb.length, notReal, random: randomByP(s.V, Te), live }; });

const out = { updated: new Date().toISOString(), coin: 'BTC', from: new Date(t0 * 1000).toISOString().slice(0, 10), to: new Date(t1 * 1000).toISOString().slice(0, 10), costUsd: COST, periods: P, minPerPeriod: MIN,
  tried: versions.length, count, exactSubset: { tried: count.exact.tried, oldAllUp: exactOldAllUp, oldProfit: exactOldProfit, allUp: count.exact.allUp, profit: count.exact.profit },
  honestAllUp: honestUp.length, leads: leads.slice(0, 8), nearest, upByPeriods, shown,
  verdict: leads.length ? `${leads.length} version${leads.length > 1 ? 's' : ''} still pass with honest counting: a lead to watch on practice money, not a proven edge` : 'NO VERSION PASSES with honest counting',
  note: 'Honest = the fill candle replayed minute by minute where the 1-minute candles are saved (the robot\'s own fills), otherwise a target in the fill candle counts only when the candle closes past it. Many versions were tried, so a few passes by luck are expected.' };
console.log(`versions ${versions.length} | profit in all ${P} periods: old ${count.old.allUp}, sure ${count.sure.allUp} | exact subset (${count.exact.tried}): old ${exactOldAllUp} -> exact ${count.exact.allUp} | honest all-up ${honestUp.length}, beat random ${leads.length}`);
console.log(`overall profit (any periods): old ${count.old.profit}, sure ${count.sure.profit}; exact subset old ${exactOldProfit} -> ${count.exact.profit}`);
for (const s of shown) console.log(s.key.padEnd(6), `old ${s.old.n} tr ${s.old.win}% $${s.old.usd} [${s.old.periods}] | exact ${s.exact.n} tr ${s.exact.win}% $${s.exact.usd} [${s.exact.periods}] | sure $${s.sure.usd} | same-candle wins ${s.sameCandleWins}, not real ${s.notReal} | random [${s.random}] | live ${JSON.stringify(s.live)}`);
for (const r of out.nearest) console.log('near', r.id, r.count, r.n, r.win + '%', '$' + r.usd, JSON.stringify(r.periods), 'rnd', JSON.stringify(r.random), 'old', JSON.stringify(r.old));
console.log('versions up in 0..6 periods (honest):', JSON.stringify(upByPeriods));
console.log(out.verdict);
if (!process.env.NOWRITE) fs.writeFileSync(new URL('../../data/zone_variants.json', import.meta.url), JSON.stringify(out, null, 1));
