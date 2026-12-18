// WHAT REALLY MOVES A PLAYER'S NUMBER (Target T0: "improve the 'what changed' notes with more real reasons ... only where a test shows
// they matter"; T1: the same reasons are the model's inputs). Dec 18.
// Run: node research/nba_h2h/factors_test.mjs   (about 1-2 minutes)   Output: data/sports/h2h_factors.json (nightly in learn.yml)
//
// The Head-to-head box tells Salim "back-to-back: tired legs", "big underdog: blowout risk", "teammate out: more shots". Are those real,
// and how big? This test asks it of every reason the player model reads (scripts/prob_model.mjs FEATS 2-13), for points, rebounds,
// assists, threes and pts+reb+ast, on every player-game of last season and this season. Every reason is known BEFORE the game.
//
// How (written before the first run, never changed after seeing results):
//   - all player-games in date order, cut into 6 equal periods;
//   - "on games it never saw": for each later period (2-6) the model is fitted on all EARLIER periods twice, with the reason and without
//     it, and both forecast that period. helps = in how many of the 5 later periods the forecast error (Poisson deviance) is lower WITH it;
//   - "same direction": the reason's effect is also fitted inside each period alone; dir = in how many of the 6 its sign is the same as
//     on all games together;
//   - PROVEN  = helps 5 of 5 AND same direction 6 of 6.   LEANS = helps 4+ of 5 AND same direction 5+ of 6.   Otherwise NOT SHOWN.
//   - size: what a usual "on" night does to his expected number (yes/no reasons: yes vs no; sliding reasons: a clearly low night, the
//     10th percentile of all games, and a clearly high night, the 90th), all else equal, from the fit on all games.
// The app and scripts/h2h.mjs only show a size for PROVEN / LEANS reasons; a NOT SHOWN reason is said to be unproven in plain words.
import fs from 'node:fs'; import path from 'node:path';
import { buildSamples, poisson, KEYS, NAMES, OPT } from '../../scripts/prob_model.mjs';
import { allRows, gameOdds } from '../../scripts/prob_rows.mjs';
import { ROOT } from '../../scripts/lib.mjs';
export const FACTORS = [
  { i: 2, id: 'def', name: 'Opponent defense vs his position', lo: 'tough defense vs his position', hi: 'weak defense vs his position' },
  { i: 3, id: 'pace', name: 'Game pace (how fast both teams play)', lo: 'slow game', hi: 'fast game' },
  { i: 4, id: 'home', name: 'Home game', bin: 1, hi: 'at home (vs away)' },
  { i: 5, id: 'b2b', name: 'Back-to-back (played yesterday)', bin: 1, hi: 'played yesterday' },
  { i: 6, id: 'blow', name: 'Blowout risk (teams far apart)', lo: 'even game', hi: 'lopsided game' },
  { i: 7, id: 'out', name: 'Teammates out', lo: 'teammates back', hi: 'teammates out' },
  { i: 8, id: 'outPos', name: 'Teammates out at his position', lo: 'back at his position', hi: 'out at his position' },
  { i: 9, id: 'form', name: 'Last 3 games vs his level', lo: 'cold last 3', hi: 'hot last 3' },
  { i: 10, id: 'mins', name: 'Minutes trend (last 3)', lo: 'minutes going down', hi: 'minutes going up' },
  { i: 11, id: 'start', name: 'Starter (vs bench, same minutes)', bin: 1, hi: 'starts' },
  { i: 12, id: 'rest', name: 'Long rest (3+ days off)', bin: 1, hi: '3+ days off' },
  { i: 13, id: 'vs', name: 'His games vs this team (last 5)', lo: 'played badly vs this team', hi: 'played well vs this team' }];
export const NP = 6;
const r4 = x => +x.toFixed(4), pct = x => +(100 * (Math.exp(x) - 1)).toFixed(1);
const dev = (beta, X, y) => { let s = 0; for (let i = 0; i < X.length; i++) { let e = 0; const x = X[i]; for (let j = 0; j < beta.length; j++) e += beta[j] * x[j]; const mu = Math.exp(Math.max(-4, Math.min(5, e))); s += 2 * ((y[i] > 0 ? y[i] * Math.log(y[i] / mu) : 0) - (y[i] - mu)); } return s / X.length; };
const drop = (X, j) => X.map(x => x.filter((_, c) => c !== j));
export function verdictOf(helps, dir) { return helps === NP - 1 && dir === NP ? 'proven' : helps >= NP - 2 && dir >= NP - 1 ? 'leans' : 'no'; }
export function run() { OPT.x = {}; const { samples } = buildSamples(allRows(), gameOdds()); samples.sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
  const n = samples.length, cut = Array.from({ length: NP + 1 }, (_, p) => Math.floor(p * n / NP)), per = p => samples.slice(cut[p], cut[p + 1]);
  const out = { updated: new Date().toISOString(), ran: new Date().toISOString().slice(0, 10), games: n, from: samples[0].d, to: samples[n - 1].d, periods: NP,
    periodEnds: Array.from({ length: NP }, (_, p) => samples[cut[p + 1] - 1].d),
    rule: 'PROVEN = the forecast is better WITH the reason in all 5 later periods (fitted on earlier games only) and its direction is the same in all 6 periods. LEANS = 4+ of 5 and 5+ of 6. Otherwise NOT SHOWN.',
    factors: FACTORS.map(f => ({ id: f.id, i: f.i, name: f.name, bin: f.bin ? 1 : 0, lo: f.lo || null, hi: f.hi, stats: {} })) };
  for (const s of KEYS) { const X = samples.map(x => x.X[s]), y = samples.map(x => x.y[s]), all = poisson(X, y);
    const pb = Array.from({ length: NP }, (_, p) => poisson(X.slice(cut[p], cut[p + 1]), y.slice(cut[p], cut[p + 1])));
    // walk-forward: fit on periods before p, score period p, with and without each reason
    const helps = FACTORS.map(() => 0), gain = FACTORS.map(() => 0);
    for (let p = 1; p < NP; p++) { const Xa = X.slice(0, cut[p]), ya = y.slice(0, cut[p]), Xt = X.slice(cut[p], cut[p + 1]), yt = y.slice(cut[p], cut[p + 1]); const dWith = dev(poisson(Xa, ya), Xt, yt);
      FACTORS.forEach((f, fi) => { const dNo = dev(poisson(drop(Xa, f.i), ya), drop(Xt, f.i), yt); if (dWith < dNo) helps[fi]++; gain[fi] += (dNo - dWith) / dNo / (NP - 1); }); }
    FACTORS.forEach((f, fi) => { const b = all[f.i], dir = pb.filter(q => Math.sign(q[f.i]) === Math.sign(b)).length, col = X.map(x => x[f.i]).sort((a, c) => a - c), q = t => col[Math.floor(t * (n - 1))];
      const share = f.bin ? r4(col.filter(v => v > 0).length / n) : null;
      out.factors[fi].stats[s] = { b: r4(b), helps: helps[fi], of: NP - 1, dir, gain: +(100 * gain[fi]).toFixed(3), verdict: verdictOf(helps[fi], dir),
        ...(f.bin ? { hiPct: pct(b), share } : { loPct: pct(b * q(0.1)), hiPct: pct(b * q(0.9)), x10: r4(q(0.1)), x90: r4(q(0.9)) }) }; }); }
  for (const f of out.factors) { const v = KEYS.map(k => f.stats[k].verdict); f.best = v.includes('proven') ? 'proven' : v.includes('leans') ? 'leans' : 'no'; }
  out.names = NAMES; return out; }
if (import.meta.url === `file://${process.argv[1]}`) { const t = Date.now(), out = run(); fs.writeFileSync(path.join(ROOT, 'data/sports/h2h_factors.json'), JSON.stringify(out));
  console.log(`factors test: ${out.games} player-games ${out.from} -> ${out.to}, ${((Date.now() - t) / 1000).toFixed(0)} s`);
  for (const f of out.factors) console.log(f.name.padEnd(40), KEYS.map(k => { const s = f.stats[k]; return `${k} ${s.verdict === 'proven' ? 'PROVEN' : s.verdict === 'leans' ? 'leans ' : '  -   '} ${s.helps}/${s.of} ${s.dir}/${NP} ${f.bin ? (s.hiPct > 0 ? '+' : '') + s.hiPct : s.loPct + '/' + (s.hiPct > 0 ? '+' : '') + s.hiPct}%`; }).join(' | ')); }
