// DOES LAST SEASON HELP? + FULL-SEASON WALK-FORWARD of the player-probability model (Target T1, Dec 12).
// Run: node research/nba_prob/history_test.mjs            Output: research/nba_prob/history_results.json
// Part 1 (same days, same legs, Nov 12 2026 -> now): model learned from THIS season only  vs  model that also learned from
//         last season's 1,300+ games (scripts/history_backfill.mjs). Fitted fresh before every test day on earlier games only.
// Part 2 (full season+): Dec 1 2025 -> now, model refitted every 7 days on earlier games only, split in 6 periods:
//         calibration, and on the board rule's own legs (level reached in 7 of his last 10 this season) the model's best 20% vs
//         the board rule's best 20%, plus a luck check. Nothing is tuned on test days.
import fs from 'node:fs';
import { buildSamples, fit, predict, lineChance, KEYS, LINES, STAT, OPT } from '../../scripts/prob_model.mjs';
import { allRows, seasonRows } from '../../scripts/prob_rows.mjs';
const MIN_AVG = { pts: 8, reb: 4, ast: 3, tpm: 1.5, pra: 15 };
const avg = a => a.reduce((s, x) => s + x, 0) / (a.length || 1), r3 = x => +x.toFixed(3), r4 = x => +x.toFixed(4);
const brier = a => avg(a.map(x => (x.p - x.y) ** 2)), ll = a => -avg(a.map(x => Math.log(Math.max(1e-6, x.y ? x.p : 1 - x.p))));
function run(rows, start, refit, end) { const { samples } = buildSamples(rows); const days = [...new Set(samples.map(s => s.d))].sort().filter(d => d >= start && (!end || d <= end));
  const grid = new Map(), board = new Map(); let M, at = -1e9;
  days.forEach((d, i) => { if (i - at >= refit) { M = fit(samples.filter(s => s.d < d)); at = i; }
    for (const s of samples) { if (s.d !== d) continue; const pr = predict(M, s), n = s.l10.length;
      for (const k of KEYS) { const vals = s.l10.map(STAT[k]);
        for (const L of LINES[k]) { if (L < 0.35 * s.base[k] || L > 1.9 * s.base[k]) continue; grid.set(`${d}|${s.p}|${k}|${L}`, { d, k, p: pr[k].lines[L], y: s.y[k] >= L ? 1 : 0 }); }
        if (n >= 6) { const sv = vals.slice().sort((a, b) => a - b); if (avg(sv) >= MIN_AVG[k]) { const tg = sv[Math.floor(0.3 * n)]; if (tg > 0) board.set(`${d}|${s.p}|${k}|${tg}`, { d, key: s.p + k, pm: lineChance(M, s, k, tg), hb: vals.filter(v => v >= tg).length / n, y: s.y[k] >= tg ? 1 : 0 }); } } } } });
  return { days, grid, board, n: samples.length, tested: samples.filter(x => x.d >= days[0] && x.d <= days[days.length - 1]).length }; }
const topHit = (a, key, f) => avg(a.slice().sort((x, y) => y[key] - x[key] || (x.d + x.key < y.d + y.key ? -1 : 1)).slice(0, Math.round(a.length * f)).map(x => x.y));
const boardRow = a => ({ legs: a.length, all: r3(avg(a.map(x => x.y))), model20: r3(topHit(a, 'pm', 0.2)), board20: r3(topHit(a, 'hb', 0.2)), model10: r3(topHit(a, 'pm', 0.1)), board10: r3(topHit(a, 'hb', 0.1)),
  model80: (h => ({ n: h.length, said: r3(avg(h.map(x => x.pm))), hit: r3(avg(h.map(x => x.y))) }))(a.filter(x => x.pm >= 0.8)) });
const R = { ran: new Date().toISOString().slice(0, 10), opt: { ...OPT } };
const all = allRows(), now = seasonRows(); console.log('rows: last season + this', all.length, '| this season only', now.length);

if (!process.env.SKIP1) { console.log('\nPART 1: same days and legs (Nov 12 2026 -> now), this season only (A) vs with last season (B)');
  const A = run(now, '2026-11-12', 1), B = run(all, '2026-11-12', 1); const third = d => Math.min(2, Math.floor(A.days.indexOf(d) * 3 / A.days.length));
  const gk = [...A.grid.keys()].filter(k => B.grid.has(k)), bk = [...A.board.keys()].filter(k => B.board.has(k)); R.part1 = { days: A.days.length, from: A.days[0], to: A.days[A.days.length - 1], gridLegs: gk.length, boardLegs: bk.length, trainA: A.n, trainB: B.n, parts: [] };
  for (const t of [0, 1, 2, 'all']) { const ga = gk.filter(k => t === 'all' || third(A.grid.get(k).d) === t), ba = bk.filter(k => t === 'all' || third(A.board.get(k).d) === t);
    const row = { part: t, legs: ga.length, brierA: r4(brier(ga.map(k => A.grid.get(k)))), brierB: r4(brier(ga.map(k => B.grid.get(k)))), logA: r4(ll(ga.map(k => A.grid.get(k)))), logB: r4(ll(ga.map(k => B.grid.get(k)))),
      boardA: boardRow(ba.map(k => A.board.get(k))), boardB: boardRow(ba.map(k => B.board.get(k))) }; R.part1.parts.push(row);
    console.log(`part ${t}: legs ${row.legs} | error (lower=better) A ${row.brierA} B ${row.brierB} | log A ${row.logA} B ${row.logB} | board legs ${row.boardA.legs}: model best 20% A ${row.boardA.model20} B ${row.boardB.model20} (board rule ${row.boardA.board20}) | 80%+ legs A said ${row.boardA.model80.said} hit ${row.boardA.model80.hit} (n${row.boardA.model80.n}) B said ${row.boardB.model80.said} hit ${row.boardB.model80.hit} (n${row.boardB.model80.n})`); }
  R.part1.better = R.part1.parts.every(p => p.brierB < p.brierA && p.logB < p.logA); console.log('B better in every part (both error measures):', R.part1.better); }

if (!process.env.SKIP2) { console.log('\nPART 2: full walk-forward, Dec 1 2025 -> now, refit every 7 days');
  const W = run(all, '2025-12-01', 7); const g = [...W.grid.values()], b = [...W.board.values()]; const NP = 6, per = d => Math.min(NP - 1, Math.floor(W.days.indexOf(d) * NP / W.days.length));
  R.part2 = { days: W.days.length, from: W.days[0], to: W.days[W.days.length - 1], playerGames: W.tested, gridLegs: g.length, boardLegs: b.length, calibration: [], periods: [] };
  for (let i = 0; i < 10; i++) { const a = g.filter(x => x.p >= i / 10 && x.p < (i + 1) / 10 + (i === 9 ? 1 : 0)); if (!a.length) continue; const row = { bucket: `${i * 10}-${i * 10 + 10}%`, n: a.length, said: r3(avg(a.map(x => x.p))), hit: r3(avg(a.map(x => x.y))) }; R.part2.calibration.push(row); console.log(row.bucket.padEnd(8), String(row.n).padStart(7), 'said', row.said, 'hit', row.hit); }
  for (const t of [...Array(NP).keys(), 'all']) { const a = b.filter(x => t === 'all' || per(x.d) === t), ds = W.days.filter(d => t === 'all' || per(d) === t); const ga = g.filter(x => t === 'all' || per(x.d) === t), hi = ga.filter(x => x.p >= 0.8 && x.p < 0.9), top = ga.filter(x => x.p >= 0.9);
    const row = { period: t, from: ds[0], to: ds[ds.length - 1], ...boardRow(a), grid80: { n: hi.length, said: r3(avg(hi.map(x => x.p))), hit: r3(avg(hi.map(x => x.y))) }, grid90: { n: top.length, said: r3(avg(top.map(x => x.p))), hit: r3(avg(top.map(x => x.y))) } }; R.part2.periods.push(row); console.log(JSON.stringify(row)); }
  R.part2.aheadEveryPeriod = R.part2.periods.every(p => p.model20 > p.board20);
  { const n = Math.round(b.length * 0.2), got = R.part2.periods[NP].model20; let better = 0; const N = 2000; for (let i = 0; i < N; i++) { let s = 0; for (let j = 0; j < n; j++) s += b[Math.floor(Math.random() * b.length)].y; if (s / n >= got) better++; } R.part2.luck = better / N; console.log('model ahead of the board rule in every period:', R.part2.aheadEveryPeriod, '| luck check: random 20% as good in', better, 'of', N); } }
if (!process.env.SKIP1 && !process.env.SKIP2 && !process.env.NOSAVE) fs.writeFileSync(new URL('./history_results.json', import.meta.url), JSON.stringify(R, null, 1) + '\n');
