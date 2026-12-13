// TOP-END TEST (Target T1 step "top-end correction", Dec 12). Run: node research/nba_prob/short_test.mjs
// Output: research/nba_prob/short_results.json     Other pairs: A=plain B=cut+iso node research/nba_prob/short_test.mjs (NOSAVE=1)
// Problem: the model's "90%+" lines hit 93.5% when it said 94.8% (history_test part 2). Two fixes were tried, alone and together:
//   minutes mix ('cut' = cut-short nights only, 'full' = the whole spread of minutes played vs expected), and
//   '+iso' = a step-by-step final correction read off earlier legs (the two-number correction cannot bend the top end).
// Default pair: A = plain (the model before Dec 12) vs B = plain+iso (what runs now). Same days, same legs: Dec 1 2025 -> now, both
// refitted every 7 days on earlier games only, 6 periods. Checks: error lower in every period (two measures), 90%+ lines closer to
// what they said, the model's best 20% of board legs not worse and still ahead of the board rule in every period.
// Dec 12 results (546,872 legs, 219 days), 90%+ lines said -> hit:  plain 95.0 -> 93.4 | cut 94.5 -> 93.5 | full 94.7 -> 93.6 |
//   plain+iso 94.4 -> 94.2 | cut+iso 94.3 -> 94.2 | full+iso 94.4 -> 94.2.  The step correction does the work; the minutes mix adds
//   almost nothing once it is there (squared error 0.1703 vs 0.1704), so the simpler plain+iso runs and the mix stays switched off.
import fs from 'node:fs';
import { buildSamples, fit, predict, lineChance, KEYS, LINES, STAT, OPT } from '../../scripts/prob_model.mjs';
import { allRows } from '../../scripts/prob_rows.mjs';
const MIN_AVG = { pts: 8, reb: 4, ast: 3, tpm: 1.5, pra: 15 }, NP = 6, REFIT = 7, START = '2025-12-01';
const avg = a => a.reduce((s, x) => s + x, 0) / (a.length || 1), r3 = x => +x.toFixed(3), r4 = x => +x.toFixed(4);
const { samples } = buildSamples(allRows()); const days = [...new Set(samples.map(s => s.d))].sort().filter(d => d >= START); const per = d => Math.min(NP - 1, Math.floor(days.indexOf(d) * NP / days.length));
const byDay = new Map(); for (const s of samples) { if (!byDay.has(s.d)) byDay.set(s.d, []); byDay.get(s.d).push(s); }
// variants: plain | cut | full | plain+iso | cut+iso | full+iso  (minutes mix, then '+iso' = step-by-step final correction)
const set = v => { const [m, i] = v.split('+'); OPT.short = m === 'plain' ? false : m; OPT.iso = i === 'iso'; };
const grid = [], board = []; let MA, MB, at = -1e9;
days.forEach((d, i) => { if (i - at >= REFIT) { const tr = samples.filter(s => s.d < d); set(process.env.A || 'plain'); MA = fit(tr); set(process.env.B || 'plain+iso'); MB = fit(tr); at = i; process.stdout.write('.'); }
  for (const s of byDay.get(d)) { const a = predict(MA, s), b = predict(MB, s), n = s.l10.length;
    for (const k of KEYS) { const vals = s.l10.map(STAT[k]);
      for (const L of LINES[k]) { if (L < 0.35 * s.base[k] || L > 1.9 * s.base[k]) continue; grid.push({ d, k, em: s.em, a: a[k].lines[L], b: b[k].lines[L], y: s.y[k] >= L ? 1 : 0 }); }
      if (n >= 6) { const sv = vals.slice().sort((x, y) => x - y); if (avg(sv) >= MIN_AVG[k]) { const tg = sv[Math.floor(0.3 * n)]; if (tg > 0) board.push({ d, key: s.p + k, a: lineChance(MA, s, k, tg), b: lineChance(MB, s, k, tg), hb: vals.filter(v => v >= tg).length / n, y: s.y[k] >= tg ? 1 : 0 }); } } } } });
console.log('\nlegs', grid.length, 'board legs', board.length, 'days', days.length, days[0], '->', days[days.length - 1]);
const brier = (a, m) => avg(a.map(x => (x[m] - x.y) ** 2)), ll = (a, m) => -avg(a.map(x => Math.log(Math.max(1e-6, x.y ? x[m] : 1 - x[m]))));
const band = (a, m, lo, hi) => { const h = a.filter(x => x[m] >= lo && x[m] < hi); return { n: h.length, said: r3(avg(h.map(x => x[m]))), hit: r3(avg(h.map(x => x.y))) }; };
const topHit = (a, key, f) => avg(a.slice().sort((x, y) => y[key] - x[key] || (x.d + x.key < y.d + y.key ? -1 : 1)).slice(0, Math.round(a.length * f)).map(x => x.y));
const R = { ran: new Date().toISOString().slice(0, 10), from: days[0], to: days[days.length - 1], days: days.length, legs: grid.length, boardLegs: board.length, short: MB.short, periods: [], calibration: [], byStat: [], byMinutes: [] };
for (const t of [...Array(NP).keys(), 'all']) { const g = grid.filter(x => t === 'all' || per(x.d) === t), b = board.filter(x => t === 'all' || per(x.d) === t), ds = days.filter(d => t === 'all' || per(d) === t);
  const row = { period: t, from: ds[0], to: ds[ds.length - 1], legs: g.length, brierA: r4(brier(g, 'a')), brierB: r4(brier(g, 'b')), logA: r4(ll(g, 'a')), logB: r4(ll(g, 'b')), a90: band(g, 'a', 0.9, 2), b90: band(g, 'b', 0.9, 2), a80: band(g, 'a', 0.8, 0.9), b80: band(g, 'b', 0.8, 0.9),
    boardLegs: b.length, model20A: r3(topHit(b, 'a', 0.2)), model20B: r3(topHit(b, 'b', 0.2)), board20: r3(topHit(b, 'hb', 0.2)), board80A: band(b, 'a', 0.8, 2), board80B: band(b, 'b', 0.8, 2) }; R.periods.push(row); console.log(JSON.stringify(row)); }
for (let i = 0; i < 10; i++) { const row = { bucket: `${i * 10}-${i * 10 + 10}%`, A: band(grid, 'a', i / 10, i === 9 ? 2 : (i + 1) / 10), B: band(grid, 'b', i / 10, i === 9 ? 2 : (i + 1) / 10) }; R.calibration.push(row); console.log(row.bucket.padEnd(8), 'A', JSON.stringify(row.A), 'B', JSON.stringify(row.B)); }
for (const k of KEYS) { const g = grid.filter(x => x.k === k); const row = { stat: k, brierA: r4(brier(g, 'a')), brierB: r4(brier(g, 'b')), a90: band(g, 'a', 0.9, 2), b90: band(g, 'b', 0.9, 2) }; R.byStat.push(row); console.log(JSON.stringify(row)); }
for (const [nm, lo, hi] of [['under 18 min', 0, 18], ['18-26 min', 18, 26], ['26+ min', 26, 99]]) { const g = grid.filter(x => x.em >= lo && x.em < hi); const row = { minutes: nm, brierA: r4(brier(g, 'a')), brierB: r4(brier(g, 'b')), a90: band(g, 'a', 0.9, 2), b90: band(g, 'b', 0.9, 2) }; R.byMinutes.push(row); console.log(JSON.stringify(row)); }
const P = R.periods.slice(0, NP), gap = r => Math.abs(r.said - r.hit);
R.variants = [process.env.A || 'plain', process.env.B || 'plain+iso'];
R.pass = { logErrorLowerPeriods: P.filter(p => p.logB < p.logA).length, squaredErrorLowerPeriods: P.filter(p => p.brierB < p.brierA).length, squaredErrorWorsePeriods: P.filter(p => p.brierB > p.brierA).length, errorLowerEveryPeriod: P.every(p => p.brierB < p.brierA && p.logB < p.logA),
  top90CloserPeriods: P.filter(p => gap(p.b90) < gap(p.a90)).length, top90CloserOverall: gap(R.periods[NP].b90) < gap(R.periods[NP].a90),
  best20NotWorsePeriods: P.filter(p => p.model20B >= p.model20A - 0.005).length, aheadOfBoardEveryPeriod: P.every(p => p.model20B > p.board20) };
R.passed = R.pass.errorLowerEveryPeriod && R.pass.top90CloserOverall && R.pass.top90CloserPeriods >= 5 && R.pass.best20NotWorsePeriods === NP && R.pass.aheadOfBoardEveryPeriod;
console.log(JSON.stringify(R.pass), 'PASSED:', R.passed);
if (!process.env.NOSAVE) fs.writeFileSync(new URL('./short_results.json', import.meta.url), JSON.stringify(R, null, 1) + '\n');
