// UNLISTED-PLAYER PROBE (Ultron, Dec 31 3 PM; follow-up to Fable's level_test.mjs "listed or not" result). Counting only, no rule.
// Run: node research/nba_prob/unlisted_probe.mjs   (about 1 minute)   Output: research/nba_prob/unlisted_probe.json
// Question: the model is too HIGH on players Kalshi does not list (C). Is that the list itself (Kalshi knows who has a real role),
// or only that unlisted players are bench players? Match on minutes known BEFORE the game: his average minutes over his last 10.
// Model = scripts/prob_model.mjs as it runs, fitted on games before Dec 1 2026 and refitted every 7 days on earlier games only
// (same walk-forward as level_test.mjs, shorter run). Lines 0.35x..1.9x his level, as there. Groups: listed (A+B) vs not (C).
import fs from 'node:fs'; import zlib from 'node:zlib';
import { nk } from '../../scripts/prob_gap_lib.mjs';
import { buildSamples, fit, mean, pLine, KEYS, LINES, OPT } from '../../scripts/prob_model.mjs';
import { allRows, gameOdds } from '../../scripts/prob_rows.mjs';
OPT.x = {};
const PDIR = 'data/sports/prob_prices';
const listed = d => { try { const j = JSON.parse(zlib.gunzipSync(fs.readFileSync(`${PDIR}/${d}.json.gz`))); return j.legs && j.legs.length ? new Set(j.legs.map(r => nk(r[0]))) : null; } catch { return null; } };
const { samples } = buildSamples(allRows(), gameOdds());
const days = [...new Set(samples.map(s => s.d))].sort().filter(d => d >= '2026-12-01');
const BK = [[0, 15], [15, 22], [22, 28], [28, 99]], bk = m => BK.findIndex(([a, b]) => m >= a && m < b);
const cell = () => ({ lines: 0, said: 0, hit: 0, players: 0, minNow: 0 });
const R = { listed: BK.map(cell), notListed: BK.map(cell), days: 0 };
let M, at = -1e9;
days.forEach((d, i) => { if (i - at >= 7) { M = fit(samples.filter(s => s.d < d)); at = i; }
  const KL = listed(d); if (!KL) return; if (process.env.HALF === '1' && d >= '2026-12-22') return; if (process.env.HALF === '2' && d < '2026-12-22') return; R.days++;
  for (const s of samples.filter(x => x.d === d)) { if (!s.l10.length) continue;
    const um = s.l10.reduce((a, r) => a + (r.min || 0), 0) / s.l10.length, c = (KL.has(nk(s.p)) ? R.listed : R.notListed)[bk(um)];
    c.players++; c.minNow += s.min || 0;
    for (const k of KEYS) { const mu = mean(M.beta[k], s.X[k]);
      for (const L of LINES[k]) { if (L < 0.35 * s.base[k] || L > 1.9 * s.base[k]) continue;
        c.lines++; c.said += pLine(M, k, mu, s.em, L, s.dv && s.dv[k]); c.hit += s.y[k] >= L ? 1 : 0; } } } });
const out = { id: 'UL1', ran: new Date().toISOString(), days: R.days, buckets: BK.map(([a, b]) => `${a}-${b === 99 ? '+' : b} min`) };
for (const g of ['listed', 'notListed']) out[g] = R[g].map((c, j) => ({ bucket: out.buckets[j], players: c.players, lines: c.lines,
  said: +(c.said / (c.lines || 1)).toFixed(3), hit: +(c.hit / (c.lines || 1)).toFixed(3), diff: +((c.said - c.hit) / (c.lines || 1)).toFixed(3),
  minTonight: +(c.minNow / (c.players || 1)).toFixed(1) }));
fs.writeFileSync('research/nba_prob/unlisted_probe.json', JSON.stringify(out, null, 1));
console.log(out.days, 'price days'); for (const g of ['listed', 'notListed']) for (const r of out[g]) console.log(g.padEnd(10), JSON.stringify(r));
