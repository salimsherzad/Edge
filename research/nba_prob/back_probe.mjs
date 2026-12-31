// TEAMMATES-BACK PROBE (Dec 31, Ultron, answers Fable's Theory 1 in the v13.66 alarm entry). Run: node research/nba_prob/back_probe.mjs
// Out-of-sample: for each month the model is fitted on games BEFORE that month, then every player-game of the month is put in a bin by
// the size of the 'teammates out' part (term 7) of his PRA forecast. Per bin: got / forecast (PRA sums). If the model takes too much
// off when teammates return, the negative bins should come in above 1.00. Reads only; writes nothing.
import { buildSamples, fit, predict } from '../../scripts/prob_model.mjs';
import { allRows, gameOdds } from '../../scripts/prob_rows.mjs';
const { samples } = buildSamples(allRows(), gameOdds());
const months = [...new Set(samples.map(s => s.d.slice(0, 7)))].sort();
const BINS = [[-9, -0.03], [-0.03, -0.01], [-0.01, 0.01], [0.01, 0.03], [0.03, 9]], name = b => `${b[0] < -1 ? '<' : b[0]}..${b[1] > 1 ? '>' : b[1]}`;
const tot = BINS.map(() => ({ n: 0, mu: 0, y: 0, per: {} }));
for (const m of months) { const train = samples.filter(s => s.d < m + '-01'); if (train.length < 5000) continue; const M = fit(train);
  for (const s of samples) { if (s.d.slice(0, 7) !== m) continue; const c7 = M.beta.pra[7] * s.X.pra[7], mu = predict(M, s).pra.mu, i = BINS.findIndex(b => c7 >= b[0] && c7 < b[1]); if (i < 0) continue;
    const t = tot[i]; t.n++; t.mu += mu; t.y += s.y.pra; const p = t.per[m] || (t.per[m] = { n: 0, mu: 0, y: 0 }); p.n++; p.mu += mu; p.y += s.y.pra; } }
for (let i = 0; i < BINS.length; i++) { const t = tot[i], per = Object.entries(t.per).filter(([, p]) => p.n >= 50);
  console.log(name(BINS[i]).padEnd(14), 'n', String(t.n).padStart(6), '| got/forecast', (t.y / t.mu).toFixed(3), '| months above 1:', per.filter(([, p]) => p.y > p.mu).length, 'of', per.length, '|', per.map(([m, p]) => m.slice(2) + ' ' + (p.y / p.mu).toFixed(2)).join(' ')); }
