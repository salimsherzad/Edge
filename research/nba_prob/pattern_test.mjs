// SALIM'S LOW-GAME PATTERN RULE (Dec 16), tested on real box scores. Run: node research/nba_prob/pattern_test.mjs
// Rule as Salim said it: for a "safe" target (a points line he reached in 7-9 of his last 10), look at how he got there.
//   - ONE low game (missed the target last game, made it the game before) -> he bounces back: MORE confidence in YES.
//   - LOW IN A ROW (missed the last 2+) -> it can keep going down: LESS confidence.
//   - and the other side for NO on high targets (line he reached in only 1-3 of his last 10): one big game after lows is a fluke
//     ("more likely to go down"), unless there is a reason (role change).
// Groups and targets were written down BEFORE looking at any result. Questions:
//   (1) raw: does tonight's hit rate differ by pattern, with the same last-10 rate?
//   (2) does the pattern add anything to the app's model? Model fitted ONCE on last season only, then predicts this season (no leak).
// Split: last season (2025-26) and this season in thirds, so a result has to hold in every part.
import fs from 'node:fs';
import { buildSamples, fit, lineChance } from '../../scripts/prob_model.mjs';
import { allRows } from '../../scripts/prob_rows.mjs';
const { samples } = buildSamples(allRows());
// STAT=pts|reb|ast|pra (default pts). Output: pattern_results.json for points, pattern_results_<stat>.json for the others.
const K = process.env.STAT || 'pts', SPLIT = '2026-08-01', LINES = { pts: [5, 8, 10, 12, 15, 18, 20, 25, 30, 35], reb: [2, 3, 4, 5, 6, 8, 10, 12, 14], ast: [2, 3, 4, 5, 6, 8, 10], pra: [10, 15, 20, 25, 30, 35, 40, 45, 50] }[K];
const F = { pts: r => r.pts, reb: r => r.reb, ast: r => r.ast, pra: r => r.pts + r.reb + r.ast }[K], OUTF = K === 'pts' ? './pattern_results.json' : `./pattern_results_${K}.json`;
const train = samples.filter(s => s.d < SPLIT), M = fit(train);
const testDays = [...new Set(samples.filter(s => s.d >= SPLIT).map(s => s.d))].sort();
const part = d => d < SPLIT ? 'last season' : ['this season 1/3', 'this season 2/3', 'this season 3/3'][Math.min(2, Math.floor(testDays.indexOf(d) * 3 / testDays.length))];
const legs = [];
for (const s of samples) { const v = s.l10.map(F); if (v.length < 8 || s.em < 20) continue; const n = v.length;
  for (const L of LINES) { const hit = v.map(x => x >= L), h = hit.filter(Boolean).length, r = h / n, last = hit[n - 1], prev = hit[n - 2], prev2 = hit[n - 3];
    let side = null, grp = null;
    if (r >= 0.7 && r < 1) { side = 'YES'; grp = !last && prev ? 'one low, then?' : !last && !prev ? 'low 2+ in a row' : last && prev && prev2 ? 'good 3+ in a row' : 'good 1-2 in a row'; }
    else if (r > 0 && r <= 0.3) { side = 'NO'; grp = last && !prev ? 'one big game after lows' : last && prev ? 'big 2+ in a row' : 'last game low'; }
    if (!side) continue;
    legs.push({ part: part(s.d), side, grp, r, y: s.y[K] >= L ? 1 : 0, pm: s.d >= SPLIT ? lineChance(M, s, K, L) : null }); } }
const avg = a => a.reduce((x, y) => x + y, 0) / (a.length || 1), pc = x => (100 * x).toFixed(1);
const out = { ran: new Date().toISOString(), split: SPLIT, note: 'YES side: chance he reaches the line. NO side: chance he stays UNDER it. edge = real - expected.', rows: [] };
for (const side of ['YES', 'NO']) { console.log(`\n=== ${side} side (${side === 'YES' ? 'line reached in 7-9 of last 10' : 'line reached in 1-3 of last 10'}) ===`);
  const groups = [...new Set(legs.filter(l => l.side === side).map(l => l.grp))];
  for (const g of groups) { console.log(`\n  ${g}`);
    for (const p of ['last season', 'this season 1/3', 'this season 2/3', 'this season 3/3']) { const a = legs.filter(l => l.side === side && l.grp === g && l.part === p); if (!a.length) continue;
      const win = x => side === 'YES' ? x.y : 1 - x.y, real = avg(a.map(win)), l10 = avg(a.map(l => side === 'YES' ? l.r : 1 - l.r)), m = a[0].pm == null ? null : avg(a.map(l => side === 'YES' ? l.pm : 1 - l.pm));
      const row = { side, grp: g, part: p, n: a.length, real: +pc(real), last10: +pc(l10), model: m == null ? null : +pc(m) }; out.rows.push(row);
      console.log(`    ${p.padEnd(16)} n ${String(a.length).padStart(6)}  real ${pc(real)}%  last-10 said ${pc(l10)}%` + (m == null ? '' : `  model said ${pc(m)}%  (real - model ${(100 * (real - m)).toFixed(1)})`)); } } }
fs.writeFileSync(new URL(OUTF, import.meta.url), JSON.stringify(out, null, 1));
// (3) on the legs a robot would actually pick (model 80%+ for its side, this season): does the pattern still matter?
console.log('\n=== legs the model puts at 80%+ (this season) ===');
out.pick = [];
for (const side of ['YES', 'NO']) for (const g of [...new Set(legs.filter(l => l.side === side).map(l => l.grp))]) {
  const a = legs.filter(l => l.side === side && l.grp === g && l.pm != null && (side === 'YES' ? l.pm : 1 - l.pm) >= 0.8); if (!a.length) continue;
  const real = avg(a.map(x => side === 'YES' ? x.y : 1 - x.y)), m = avg(a.map(l => side === 'YES' ? l.pm : 1 - l.pm));
  out.pick.push({ side, grp: g, n: a.length, real: +pc(real), model: +pc(m) }); console.log(`  ${side} ${g.padEnd(24)} n ${String(a.length).padStart(5)}  real ${pc(real)}%  model said ${pc(m)}%`); }
fs.writeFileSync(new URL(OUTF, import.meta.url), JSON.stringify(out, null, 1));
