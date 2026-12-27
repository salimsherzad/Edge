// NEW-DAYS TRIAL RUNNER (Target T1, v13.04, Dec 23) - sports robot, right after scripts/prob_engine.mjs. Rule + reasons: scripts/prob_trial_lib.mjs.
// Every run: (1) grade the saved trial days whose box scores are in, (2) take the verdict (fixed rule, fixed checkpoints),
// (3) start a trial when the nightly past test says an input passed and nothing is on trial, (4) while a trial runs: fit the model once
// more WITH the candidate input and save, for today's players, the live model's numbers (copied from the engine's frozen ledger day) next
// to the candidate's. Nothing here changes a chance the app shows: the engine reads only trials that ended 'on'.
// Run: node scripts/prob_trial.mjs   Output: data/sports/prob_trial.json   (about 10 s more per run while a trial is open)
import { readJSON, writeJSON } from './lib.mjs';
import { modelRows, gameOdds } from './prob_rows.mjs';
import { buildSamples, fit, predict, KEYS, STAT, OPT, XTRA } from './prob_model.mjs';
import { RULE, running, onList, startTrial, gradeDay, verdict, summary } from './prob_trial_lib.mjs';
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const r3 = x => +x.toFixed(3);
const T = readJSON('data/sports/prob_trial.json', { trials: {}, open: {} }); T.trials = T.trials || {}; T.open = T.open || {};
const rows = modelRows(); if (rows.length < 3000) { console.log('prob trial: not enough tracker games yet'); process.exit(0); }
const rowOf = new Map(); for (const r of rows) rowOf.set(r.d + '|' + r.p, r); const haveDay = new Set(rows.map(r => r.d));

// 1. grade
for (const [d, D] of Object.entries(T.open)) { if (d >= today || !haveDay.has(d)) continue; const tr = T.trials[D.id];
  if (tr && tr.status === 'trial') { const val = (p, k) => { const r = rowOf.get(d + '|' + p); return !r || r.dnp || !(r.min > 0) ? null : STAT[k](r); }; const g = gradeDay(D, val);
    if (g.n > 0) { tr.days[d] = g; console.log('prob trial: graded', d, D.id, g.n, 'lines | squared error live', (g.sqB / g.n).toFixed(5), 'with input', (g.sqC / g.n).toFixed(5)); } }
  delete T.open[d]; }
// 2. verdict
for (const tr of Object.values(T.trials)) { if (tr.status !== 'trial') continue; const v = verdict(tr); tr.verdict = v;
  if (v.status !== 'trial') { tr.status = v.status; tr.ended = today; console.log('prob trial:', tr.id, v.status === 'on' ? 'PASSED on new days -> switched on' : 'dropped (no pass by day ' + v.at + ')'); } }
// 3. start
const started = startTrial(T, readJSON('data/sports/prob_inputs.json', null), today, XTRA); if (started) console.log('prob trial: started', started.id, 'on', today);
// 4. today's numbers, live model vs candidate
const tr = running(T), L = readJSON('data/sports/prob_ledger.json', null), H = readJSON('data/sports/h2h.json', null), LD = L && L.days && L.days[today];
if (tr && LD && H && H.date === today && (!T.open[today] || T.open[today].at !== LD.at || T.open[today].id !== tr.id)) {
  OPT.x = Object.fromEntries([...onList(T), ...tr.inputs].map(n => [n, true])); const { samples, state } = buildSamples(rows, gameOdds()); const M = fit(samples); const cand = new Map();
  for (const g of H.games) for (const Tm of g.teams) { const O = g.teams.find(x => x !== Tm); // same player loop as the engine
    const ok = new Set(Tm.players.filter(p => !/out|doubtful/i.test(p.status || '')).map(p => p.name)), miss = state.missing(Tm.abbr, n => !ok.has(n));
    const okO = new Set(O.players.filter(p => !/out|doubtful/i.test(p.status || '')).map(p => p.name)), oppMiss = state.missing(O.abbr, n => !okO.has(n));
    const ln = g.odds && g.odds.total > 0 ? { sp: ((g.odds.fav === 'home') === !!Tm.home ? -1 : 1) * (+g.odds.spread || 0), ou: +g.odds.total } : null;
    for (const p of Tm.players) { if (!ok.has(p.name)) continue; const f = state.features(p.name, Tm.abbr, O.abbr, !!Tm.home, today, miss, p.pos, oppMiss, ln); if (!f) continue; const pr = predict(M, f);
      cand.set(p.name + '|' + Tm.abbr, { c: Object.fromEntries(KEYS.map(k => [k, r3(pr[k].mu)])), ...(OPT.x.boom ? { dvC: f.dv } : {}) }); } }
  const players = []; for (const pl of LD.players) { const c = cand.get(pl.p + '|' + pl.tm); if (c) players.push({ p: pl.p, b: Object.fromEntries(KEYS.map(k => [k, pl.mu[k]])), ...(pl.dv ? { dvB: pl.dv } : {}), ...c }); }
  const pick = o => Object.fromEntries(KEYS.map(k => [k, o[k]]));
  T.open[today] = { id: tr.id, at: LD.at, base: { k: pick(LD.k), cal: pick(LD.cal) }, cand: { k: pick(M.k), cal: pick(M.cal) }, players };
  console.log('prob trial:', tr.id, 'saved', players.length, 'of', LD.players.length, 'players for', today); }
else console.log('prob trial:', tr ? 'day ' + today + ' kept as saved' + (LD ? '' : ' (no engine day)') : 'no trial running');
T.updated = new Date().toISOString(); T.rule = RULE; T.on = onList(T); T.summary = summary(T);
T.note = 'An input that passes the nightly past test is not switched on. It goes on trial: the model with it and the model without it are saved before the games and graded after, on the same lines. It is switched on only if it is more accurate on new days (fixed rule).';
writeJSON('data/sports/prob_trial.json', T);
