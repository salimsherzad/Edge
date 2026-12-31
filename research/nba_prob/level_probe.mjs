// LEVEL PROBE (Dec 31, v13.66): why is the live player model below Kalshi's price since Dec 25? Run: node research/nba_prob/level_probe.mjs (~90 s)
// For every graded price day (data/sports/prob_prices/DATE.json.gz) the model is fitted again on games BEFORE that day with the TRUE
// line-ups (who really sat), then compared on the same Kalshi lines with the chance the live robot saved, the price and the result.
// Also prints the average size of every part of the model's PRA forecast for the Kalshi-listed players (term 7 = teammates out / back).
// Reads only; writes nothing. Result Dec 31: live and after-the-fact model agree on every day (so no broken feed, and knowing who sat
// does not close the gap to the price); both sit ~3 points under the price from Dec 25; 'teammates out' turned negative on Dec 25 / 28 / 29.
import fs from 'node:fs'; import zlib from 'node:zlib';
import { buildSamples, fit, predict, FEATS } from '../../scripts/prob_model.mjs';
import { allRows, gameOdds } from '../../scripts/prob_rows.mjs';
import { sample } from '../../scripts/price_blend_lib.mjs';
import { nk } from '../../scripts/prob_gap_lib.mjs';
const { samples } = buildSamples(allRows(), gameOdds()), DIR = 'data/sports/prob_prices';
console.log('parts:', FEATS.map((f, i) => i + ' ' + f).join(' | '));
for (const f of fs.readdirSync(DIR).filter(x => x.endsWith('.json.gz')).sort()) { const j = JSON.parse(zlib.gunzipSync(fs.readFileSync(DIR + '/' + f))), d = j.date, M = fit(samples.filter(s => s.d < d)), H = new Map();
  for (const s of samples) if (s.d === d) H.set(nk(s.p), { pr: predict(M, s), s });
  let n = 0, live = 0, hind = 0, price = 0, y = 0, eL = 0, eH = 0, eP = 0;
  for (const r of j.legs) { const s = sample(d, r), h = s && H.get(nk(r[0])), p = h && h.pr[r[1]] && h.pr[r[1]].lines[r[2]]; if (p == null) continue; n++; live += s.m; hind += p; price += s.mid; y += s.y; eL += (s.m - s.y) ** 2; eH += (p - s.y) ** 2; eP += (s.mid - s.y) ** 2; }
  const K = new Set(j.legs.map(r => nk(r[0]))), S = samples.filter(s => s.d === d && K.has(nk(s.p))), c = FEATS.map(() => 0); let mu = 0, got = 0, base = 0;
  for (const s of S) { M.beta.pra.forEach((v, i) => { if (i < c.length) c[i] += v * s.X.pra[i]; }); mu += predict(M, s).pra.mu; got += s.y.pra; base += s.base.pra; }
  console.log(d, 'lines', n, '| said: live', (live / n).toFixed(3), 'after-the-fact', (hind / n).toFixed(3), 'price', (price / n).toFixed(3), 'hit', (y / n).toFixed(3), '| miss: live', (eL / n).toFixed(4), 'after-the-fact', (eH / n).toFixed(4), 'price', (eP / n).toFixed(4),
    '| PRA: forecast', (mu / S.length).toFixed(2), 'his level', (base / S.length).toFixed(2), 'got', (got / S.length).toFixed(2), '| parts 2-13', c.slice(2).map(v => (v / S.length).toFixed(3)).join(' ')); }
