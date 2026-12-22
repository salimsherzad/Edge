// TWO-STAT TARGETS, walk-forward test (Target T1, Dec 22). Run: node research/nba_prob/pairs_test.mjs   (about 3 min)
// Output: research/nba_prob/pairs_results.json + data/sports/prob_pairs_test.json (short copy for the app).
// Question: is the model's chance for "points + rebounds", "points + assists" and "rebounds + assists" targets (scripts/prob_pairs_lib.mjs)
// honest and better than counting his last 10 games, on games it never saw?
// Same set-up as history_test.mjs part 2: Dec 1 2025 -> now (both seasons of box scores), the model AND the pair spread / correction
// refitted every 7 days on earlier games only, 6 periods. Nothing is tuned on test days.
// THE BAR (written before the first run; all must hold for the pair chance to be shown next to Claude's chance):
//   1. honest: lines the model puts at 80-90% hit within 3 points of what it said, 90%+ within 2 points (all pairs together);
//   2. closer than the plain last-10 hit rate (squared AND log error) in every one of the 6 periods;
//   3. on the board rule's own kind of leg (the level he reached in 7 of his last 10), the model's best 20% hit more often than the
//      last-10 rule's best 20%, overall and in at least 5 of 6 periods (20% of a period is only ~1,500 legs: one coin-flip period allowed).
// Passing this bar makes it a DISPLAY and a shadow record only. It does not change who ranks the board (that is board_check's fixed rule).
import fs from 'node:fs';
import { buildSamples, fit } from '../../scripts/prob_model.mjs';
import { PAIRS, PKEYS, PLINES, PNAMES, fitPairs, pairChance, pairVal } from '../../scripts/prob_pairs_lib.mjs';
import { allRows } from '../../scripts/prob_rows.mjs';
import { mean } from '../../scripts/prob_model.mjs';
const START = process.env.START || '2025-12-01', REFIT = 7, NP = 6, MIN_AVG = { pr: 12, pa: 11, ra: 7 };
const avg = a => a.reduce((s, x) => s + x, 0) / (a.length || 1), r3 = x => +x.toFixed(3), r4 = x => +x.toFixed(4);
const brier = (a, k) => avg(a.map(x => (x[k] - x.y) ** 2)), ll = (a, k) => -avg(a.map(x => Math.log(Math.max(1e-6, x.y ? x[k] : 1 - x[k]))));
const { samples } = buildSamples(allRows()); const days = [...new Set(samples.map(s => s.d))].sort().filter(d => d >= START);
const period = d => Math.min(NP - 1, Math.floor(days.indexOf(d) * NP / days.length));
const grid = [], board = []; let M, P, at = -1e9;
days.forEach((d, i) => { if (i - at >= REFIT) { const train = samples.filter(s => s.d < d); M = fit(train); P = fitPairs(M, train); at = i; }
  for (const s of samples) { if (s.d !== d) continue; const n = s.l10.length, mu = {}; for (const k of ['pts', 'reb', 'ast']) mu[k] = mean(M.beta[k], s.X[k]);
    for (const k of PKEYS) { const [a, b] = PAIRS[k], base = s.base[a] + s.base[b], y = s.y[a] + s.y[b], vals = s.l10.map(r => pairVal(k, r));
      for (const L of PLINES[k]) { if (L < 0.35 * base || L > 1.9 * base) continue; const p = pairChance(P, k, mu, L); if (p == null) continue; grid.push({ d, k, p, pb: (vals.filter(v => v >= L).length + 1) / (n + 2), y: y >= L ? 1 : 0 }); }
      if (n >= 6) { const sv = vals.slice().sort((x, z) => x - z); if (avg(sv) >= MIN_AVG[k]) { const tg = sv[Math.floor(0.3 * n)]; if (tg > 0) { const pm = pairChance(P, k, mu, tg); if (pm != null) board.push({ d, k, key: s.p + k, pm, hb: vals.filter(v => v >= tg).length / n, y: y >= tg ? 1 : 0 }); } } } } } });
const topHit = (a, key, f) => avg(a.slice().sort((x, y) => y[key] - x[key] || (x.d + x.key < y.d + y.key ? -1 : 1)).slice(0, Math.round(a.length * f)).map(x => x.y));
const band = (a, lo, hi) => { const g = a.filter(x => x.p >= lo && x.p < hi); return { n: g.length, said: r3(avg(g.map(x => x.p))), hit: r3(avg(g.map(x => x.y))) }; };
const R = { ran: new Date().toISOString(), from: days[0], to: days[days.length - 1], days: days.length, lines: grid.length, legs: board.length, refitEvery: REFIT, spread: P.k };
R.calibration = []; for (let b = 0; b < 10; b++) { const row = band(grid, b / 10, b === 9 ? 1.01 : (b + 1) / 10); if (row.n) R.calibration.push({ bucket: `${b * 10}-${b * 10 + 10}%`, ...row }); }
R.byPair = Object.fromEntries(PKEYS.map(k => { const g = grid.filter(x => x.k === k), bd = board.filter(x => x.k === k); return [k, { name: PNAMES[k], lines: g.length, b90: band(g, 0.9, 1.01), b80: band(g, 0.8, 0.9), b70: band(g, 0.7, 0.8), sqModel: r4(brier(g, 'p')), sqLast10: r4(brier(g, 'pb')), legs: bd.length, legsHit: r3(avg(bd.map(x => x.y))), model20: r3(topHit(bd, 'pm', 0.2)), last10top20: r3(topHit(bd, 'hb', 0.2)) }]; }));
R.periods = []; for (let t = 0; t < NP; t++) { const g = grid.filter(x => period(x.d) === t), bd = board.filter(x => period(x.d) === t), ds = days.filter(d => period(d) === t);
  R.periods.push({ from: ds[0], to: ds[ds.length - 1], lines: g.length, sqModel: r4(brier(g, 'p')), sqLast10: r4(brier(g, 'pb')), logModel: r4(ll(g, 'p')), logLast10: r4(ll(g, 'pb')), b80: band(g, 0.8, 0.9), b90: band(g, 0.9, 1.01), legs: bd.length, legsHit: r3(avg(bd.map(x => x.y))), model20: r3(topHit(bd, 'pm', 0.2)), last10top20: r3(topHit(bd, 'hb', 0.2)) }); }
R.all = { sqModel: r4(brier(grid, 'p')), sqLast10: r4(brier(grid, 'pb')), logModel: r4(ll(grid, 'p')), logLast10: r4(ll(grid, 'pb')), b80: band(grid, 0.8, 0.9), b90: band(grid, 0.9, 1.01), legsHit: r3(avg(board.map(x => x.y))), model20: r3(topHit(board, 'pm', 0.2)), last10top20: r3(topHit(board, 'hb', 0.2)),
  model80: (h => ({ n: h.length, said: r3(avg(h.map(x => x.pm))), hit: r3(avg(h.map(x => x.y))) }))(board.filter(x => x.pm >= 0.8)) };
{ const n = Math.round(board.length * 0.2), got = R.all.model20; let better = 0; const N = 2000; let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let i = 0; i < N; i++) { let s = 0; for (let j = 0; j < n; j++) s += board[Math.floor(rnd() * board.length)].y; if (s / n >= got) better++; } R.randomAsGood = [better, N]; }
const c1 = Math.abs(R.all.b80.said - R.all.b80.hit) <= 0.03 && Math.abs(R.all.b90.said - R.all.b90.hit) <= 0.02,
  c2n = R.periods.filter(p => p.sqModel < p.sqLast10 && p.logModel < p.logLast10).length, c3n = R.periods.filter(p => p.model20 > p.last10top20).length;
R.checks = { honest: c1, closerEveryPeriod: c2n === NP, closerPeriods: c2n, topOverall: R.all.model20 > R.all.last10top20, topPeriods: c3n, top: R.all.model20 > R.all.last10top20 && c3n >= NP - 1 };
R.passed = R.checks.honest && R.checks.closerEveryPeriod && R.checks.top;
console.log(JSON.stringify(R, null, 1));
if (START === '2025-12-01') { fs.writeFileSync(new URL('./pairs_results.json', import.meta.url), JSON.stringify(R, null, 1) + '\n');
  fs.writeFileSync(new URL('../../data/sports/prob_pairs_test.json', import.meta.url), JSON.stringify({ updated: R.ran, from: R.from, to: R.to, days: R.days, lines: R.lines, legs: R.legs, all: R.all, byPair: R.byPair, periods: R.periods.map(p => ({ from: p.from, to: p.to, sqModel: p.sqModel, sqLast10: p.sqLast10, model20: p.model20, last10top20: p.last10top20, b80: p.b80 })), randomAsGood: R.randomAsGood, checks: R.checks, passed: R.passed }) + '\n'); }
