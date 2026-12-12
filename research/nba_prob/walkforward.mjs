// WALK-FORWARD TEST of the player-probability model (scripts/prob_model.mjs). Run: node research/nba_prob/walkforward.mjs
// For every test day the model is fitted ONLY on games before that day, then predicts that day's games. Nothing is tuned on the test days.
// Compares with the current board rule (the tracker target = the level he reached in 7 of his last 10; "about 70% by design") and with
// the plain last-10 hit rate as a probability. Output: research/nba_prob/results.json
import fs from 'node:fs';
import { buildSamples, fit, predict, lineChance, KEYS, LINES, STAT } from '../../scripts/prob_model.mjs';
import { allRows, seasonRows } from '../../scripts/prob_rows.mjs';
const rows = process.env.SEASON_ONLY ? seasonRows() : allRows(); // Dec 12: the model also learns from last season (history_test.mjs shows it is better); SEASON_ONLY=1 = the old way
const START = process.env.START || '2026-11-12', DROP = (process.env.DROP || '').split(',').filter(Boolean).map(Number);
const { samples } = buildSamples(rows);
if (DROP.length) for (const s of samples) for (const k of KEYS) for (const i of DROP) s.X[k][i] = 0; // ablation: switch features off
const days = [...new Set(samples.map(s => s.d))].sort().filter(d => d >= START);
const third = d => Math.min(2, Math.floor(days.indexOf(d) * 3 / days.length));
const MIN_AVG = { pts: 8, reb: 4, ast: 3, tpm: 1.5, pra: 15 };
const grid = [], board = []; let lastM;
for (const d of days) { const train = samples.filter(s => s.d < d); const M = fit(train); lastM = M;
  for (const s of samples) { if (s.d !== d) continue; const pr = predict(M, s), n = s.l10.length;
    for (const k of KEYS) { const f = STAT[k], vals = s.l10.map(f);
      for (const L of LINES[k]) { if (L < 0.35 * s.base[k] || L > 1.9 * s.base[k]) continue; const h = vals.filter(v => v >= L).length;
        grid.push({ d, k, L, p: pr[k].lines[L], pb: (h + 1) / (n + 2), y: s.y[k] >= L ? 1 : 0 }); }
      if (n >= 6) { const sv = vals.slice().sort((a, b) => a - b), avg = sv.reduce((a, b) => a + b, 0) / n; if (avg >= MIN_AVG[k]) { const tg = sv[Math.floor(0.3 * n)]; if (tg > 0)
        board.push({ d, p: s.p, k, tg, pm: lineChance(M, s, k, tg), hb: vals.filter(v => v >= tg).length / n, y: s.y[k] >= tg ? 1 : 0 }); } } } } }
const pct = x => (100 * x).toFixed(1) + '%', avg = a => a.reduce((s, x) => s + x, 0) / (a.length || 1);
const brier = (a, key) => avg(a.map(x => (x[key] - x.y) ** 2)), ll = (a, key) => -avg(a.map(x => Math.log(Math.max(1e-6, x.y ? x[key] : 1 - x[key]))));
const R = { start: START, days: days.length, from: days[0], to: days[days.length - 1], playerGames: samples.filter(s => s.d >= START).length, dropped: DROP, model: { k: lastM.k, cal: lastM.cal, beta: lastM.beta } };
console.log(`test days ${days.length} (${days[0]} .. ${days[days.length - 1]}), player-games ${R.playerGames}, grid legs ${grid.length}, board legs ${board.length}`);
console.log('\n1) CALIBRATION, all lines (model says X% -> how often it really hit)');
R.calibration = []; for (let b = 0; b < 10; b++) { const a = grid.filter(x => x.p >= b / 10 && x.p < (b + 1) / 10 + (b === 9 ? 1 : 0)); if (!a.length) continue; const row = { bucket: `${b * 10}-${b * 10 + 10}%`, n: a.length, said: +avg(a.map(x => x.p)).toFixed(3), hit: +avg(a.map(x => x.y)).toFixed(3) }; R.calibration.push(row); console.log(row.bucket.padEnd(8), String(row.n).padStart(6), 'said', pct(row.said), 'hit', pct(row.hit)); }
console.log('\n   by stat, legs the model puts at 80%+ / 70-80% / 60-70%');
R.calibStat = {}; for (const k of KEYS) { const o = {}; for (const [lo, hi] of [[0.9, 1.01], [0.8, 0.9], [0.7, 0.8], [0.6, 0.7]]) { const a = grid.filter(x => x.k === k && x.p >= lo && x.p < hi); o[`${lo * 100}+`] = { n: a.length, said: +avg(a.map(x => x.p)).toFixed(3), hit: +avg(a.map(x => x.y)).toFixed(3) }; } R.calibStat[k] = o; console.log(k.padEnd(4), Object.entries(o).map(([b, v]) => `${b}: n${v.n} said ${pct(v.said)} hit ${pct(v.hit)}`).join(' | ')); }
console.log('\n2) ACCURACY vs the plain last-10 hit rate (lower = better), all lines, by third of the test');
R.accuracy = []; for (const t of [0, 1, 2, 'all']) { const a = grid.filter(x => t === 'all' || third(x.d) === t); const row = { part: t, n: a.length, brierModel: +brier(a, 'p').toFixed(4), brierLast10: +brier(a, 'pb').toFixed(4), logModel: +ll(a, 'p').toFixed(4), logLast10: +ll(a, 'pb').toFixed(4) }; R.accuracy.push(row); console.log(row); }
console.log('\n3) BOARD LEGS (tracker target: reached in 7 of last 10). Same legs, two ways to pick the best 20% / 10%:');
R.board = []; for (const t of [0, 1, 2, 'all']) { const a = board.filter(x => t === 'all' || third(x.d) === t); const row = { part: t, n: a.length, all: +avg(a.map(x => x.y)).toFixed(3) };
  for (const f of [0.2, 0.1]) { const n = Math.round(a.length * f); const top = key => avg(a.slice().sort((x, y) => y[key] - x[key] || y.pm * 0 + (x.p < y.p ? -1 : 1)).slice(0, n).map(x => x.y));
    row['model' + f * 100] = +top('pm').toFixed(3); row['board' + f * 100] = +top('hb').toFixed(3); row['n' + f * 100] = n; }
  const hi = a.filter(x => x.pm >= 0.8), hb = a.filter(x => x.hb >= 0.9); row.model80 = { n: hi.length, said: +avg(hi.map(x => x.pm)).toFixed(3), hit: +avg(hi.map(x => x.y)).toFixed(3) }; row.board9of10 = { n: hb.length, hit: +avg(hb.map(x => x.y)).toFixed(3) };
  const lo = a.filter(x => x.pm < 0.6); row.modelUnder60 = { n: lo.length, hit: +avg(lo.map(x => x.y)).toFixed(3) };
  R.board.push(row); console.log(JSON.stringify(row)); }
// luck check: how often would a random 20% of the same legs do as well as the model's 20%?
{ const a = board, n = Math.round(a.length * 0.2), got = R.board[3].model20; let better = 0; const N = 2000; for (let i = 0; i < N; i++) { let s = 0; for (let j = 0; j < n; j++) s += a[Math.floor(Math.random() * a.length)].y; if (s / n >= got) better++; } R.luck = { random20AsGoodAsModel: better / N }; console.log('\nluck check: random 20% as good as the model in', better, 'of', N, 'tries'); }
console.log('\nspread k per stat', JSON.stringify(lastM.k)); for (const k of KEYS) console.log(k, lastM.beta[k].map(v => v.toFixed(3)).join(' '));
if (!DROP.length && START === '2026-11-12') fs.writeFileSync(new URL('./results.json', import.meta.url), JSON.stringify(R, null, 1) + '\n');
