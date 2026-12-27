// A THIRD SEASON FOR THE PLAYER MODEL - trial runner (Target T1 NEXT 2, v13.38, Dec 27). Sports robot, right after scripts/prob_trial.mjs.
// Rule + reasons: scripts/prob_third_lib.mjs. Every run: (1) grade the saved days whose box scores are in, (2) take the verdict (fixed rule,
// fixed checkpoints), (3) start the trial once when the past test (data/sports/prob_third.json) says the older season passed, (4) while it
// runs: fit the model once more on 3 seasons and save, for today's players, the live model's numbers (copied from the engine's frozen
// ledger day) next to the 3-season numbers. Nothing here changes a chance the app shows: the engine reads the older season only after
// the trial ended 'on' (scripts/prob_rows.mjs modelRows).
// Run: node scripts/prob_third.mjs   Output: data/sports/prob_third_trial.json   (about 20 s more per run while the trial is open)
import { readJSON, writeJSON } from './lib.mjs';
import { allRows3, olderRows, gameOdds } from './prob_rows.mjs';
import { buildSamples, fit, predict, KEYS, STAT, OPT, XTRA } from './prob_model.mjs';
import { onList, gradeDay, verdict } from './prob_trial_lib.mjs';
import { ID, startOlder, olderOn } from './prob_third_lib.mjs';
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const r3 = x => +x.toFixed(3);
const T = readJSON('data/sports/prob_third_trial.json', { trial: null, open: {} }); T.open = T.open || {};
const older = olderRows().length, P = readJSON('data/sports/prob_third.json', null);
if (!T.trial && !(P && P.passedA)) { console.log('third season: no trial (past test', P ? 'did not pass' : 'not run yet', ')'); process.exit(0); }
const rows = allRows3(); const rowOf = new Map(); for (const r of rows) rowOf.set(r.d + '|' + r.p, r); const haveDay = new Set(rows.map(r => r.d));
// 1. grade
for (const [d, D] of Object.entries(T.open)) { if (d >= today || !haveDay.has(d)) continue; const tr = T.trial;
  if (tr && tr.status === 'trial') { const val = (p, k) => { const r = rowOf.get(d + '|' + p); return !r || r.dnp || !(r.min > 0) ? null : STAT[k](r); }; const g = gradeDay(D, val);
    if (g.n > 0) { tr.days[d] = g; console.log('third season: graded', d, g.n, 'lines | squared error live', (g.sqB / g.n).toFixed(5), 'with 3 seasons', (g.sqC / g.n).toFixed(5)); } }
  delete T.open[d]; }
// 2. verdict
if (T.trial && T.trial.status === 'trial') { const v = verdict(T.trial); T.trial.verdict = v; if (v.status !== 'trial') { T.trial.status = v.status; T.trial.ended = today; console.log('third season:', v.status === 'on' ? 'PASSED on new days -> the live model reads 3 seasons from the next run' : 'dropped (no pass by day ' + v.at + ')'); } }
// 3. start (once)
if (startOlder(T, P, today, older)) console.log('third season: trial started on', today);
// 4. today's numbers: live model vs the same model that also learned from 2024-25
const tr = T.trial && T.trial.status === 'trial' ? T.trial : null, L = readJSON('data/sports/prob_ledger.json', null), H = readJSON('data/sports/h2h.json', null), LD = L && L.days && L.days[today];
// only before the first game of the day starts (the engine's ledger day is frozen then; a later look would know more than the live model did),
// and the 3-season model learns from games BEFORE today only
const firstTip = H && Array.isArray(H.games) ? Math.min(...H.games.map(g => Date.parse(g.time)).filter(isFinite)) : NaN, early = isFinite(firstTip) && Date.now() < firstTip;
if (tr && older >= 20000 && LD && H && H.date === today && early && (!T.open[today] || T.open[today].at !== LD.at)) {
  OPT.x = Object.fromEntries(onList(readJSON('data/sports/prob_trial.json', null)).filter(n => XTRA.includes(n)).map(n => [n, true])); // the live model's own inputs, nothing else
  const { samples, state } = buildSamples(rows.filter(r => r.d < today), gameOdds()); const M = fit(samples); const cand = new Map();
  for (const g of H.games) for (const Tm of g.teams) { const O = g.teams.find(x => x !== Tm); // same player loop as the engine
    const ok = new Set(Tm.players.filter(p => !/out|doubtful/i.test(p.status || '')).map(p => p.name)), miss = state.missing(Tm.abbr, n => !ok.has(n));
    const okO = new Set(O.players.filter(p => !/out|doubtful/i.test(p.status || '')).map(p => p.name)), oppMiss = state.missing(O.abbr, n => !okO.has(n));
    const ln = g.odds && g.odds.total > 0 ? { sp: ((g.odds.fav === 'home') === !!Tm.home ? -1 : 1) * (+g.odds.spread || 0), ou: +g.odds.total } : null;
    for (const p of Tm.players) { if (!ok.has(p.name)) continue; const f = state.features(p.name, Tm.abbr, O.abbr, !!Tm.home, today, miss, p.pos, oppMiss, ln); if (!f) continue; const pr = predict(M, f);
      cand.set(p.name + '|' + Tm.abbr, { c: Object.fromEntries(KEYS.map(k => [k, r3(pr[k].mu)])), ...(OPT.x.boom ? { dvC: f.dv } : {}) }); } }
  const players = []; for (const pl of LD.players) { const c = cand.get(pl.p + '|' + pl.tm); if (c) players.push({ p: pl.p, b: Object.fromEntries(KEYS.map(k => [k, pl.mu[k]])), ...(pl.dv ? { dvB: pl.dv } : {}), ...c }); }
  const pick = o => Object.fromEntries(KEYS.map(k => [k, o[k]]));
  T.open[today] = { id: ID, at: LD.at, base: { k: pick(LD.k), cal: pick(LD.cal) }, cand: { k: pick(M.k), cal: pick(M.cal) }, players, learned: samples.length };
  console.log('third season: saved', players.length, 'of', LD.players.length, 'players for', today, '| learned from', samples.length, 'player-games'); }
T.updated = new Date().toISOString(); T.live = olderOn(T);
T.note = 'New-days trial of the 2024-25 season as extra learning material. Past-test pass first, then the same fixed rule as the input trials on new days. The live model reads the older season only when status is on.';
writeJSON('data/sports/prob_third_trial.json', T);
