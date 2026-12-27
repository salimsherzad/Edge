// PLAYER-PROBABILITY ENGINE (Target T1, v12.02, Dec 11) - runs by itself in the sports robot after the tracker and the head-to-head.
// Every run it: (1) re-learns the model from every finished game so far (scripts/prob_model.mjs), (2) grades its own earlier
// predictions from the tracker box scores, (3) writes tonight's chances for every player and every line to data/sports/prob.json.
// SHADOW MODE: it only records and grades itself. The board rules stay in charge until the engine has beaten them on fresh days
// (the running comparison is in data/sports/prob_ledger.json and shown in the app).
// Walk-forward test (research/nba_prob/walkforward.mjs, Nov 12 - Dec 10, 3,465 player-games the model never saw when it predicted them):
// legs it called 80-90% hit 84.6%, 70-80% hit 76.0%, 60-70% hit 65.8%, 90%+ hit 93.8% (said 94.9%: a little too sure at the very top).
// On the board's own legs (level reached in 7 of his last 10) the model's best 20% hit 81.2% vs 74.9% for the board rule's best 20%,
// ahead in all three thirds (79.6/81.3/82.2 vs 73.1/74.8/75.6); a random 20% never matched it in 2,000 tries. Honest limits: 7 weeks of
// one season; on those hand-picked board lines its "85%" legs hit 81.6%; no sportsbook prices yet, so this is hit rate, not profit.
// Run: node scripts/prob_engine.mjs   Output: data/sports/prob.json + data/sports/prob_ledger.json. Free ESPN data, no key.
import { readJSON, writeJSON } from './lib.mjs';
import { movesOf } from './h2h_factors_lib.mjs';
import { modelRows, gameOdds } from './prob_rows.mjs';
import { thirdSummary } from './prob_third_lib.mjs';
import { stageOf } from './prob_stage_lib.mjs';
import { buildSamples, fit, predict, lineChance, recal, chance, kOf, KEYS, LINES, STAT, NAMES, OPT, XTRA, XNAME, xOn, xAll } from './prob_model.mjs';
import { onList, summary as trialSummary } from './prob_trial_lib.mjs';
import { PAIRS as PAIRS_A, PKEYS, PLINES, fitPairs, pairChance, pairVal } from './prob_pairs_lib.mjs';
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const r3 = x => +x.toFixed(3), r1 = x => +x.toFixed(1);
// Dec 12 (v12.14): the model also learns from last season's 1,300+ games (data/sports/tracker/history_2025.json.gz, ESPN). Test
// research/nba_prob/history_test.mjs: on the same days and legs it is more accurate in every third than learning from this season
// only, and over a full season and more (Dec 2025 -> Dec 2026, 6 periods) its best 20% of the board's legs hit 83.0% vs 73.9% for
// the board rule, ahead in every period. "Vs this team" now reads his last 5 meetings across seasons (any team he was on).
// Dec 13 (v12.29): six more inputs were built and tested one by one (research/nba_prob/inputs_test.mjs, 219 days, 6 periods). None lowered
// the error in EVERY period (layoff and last-game were better in 5 of 6), so all stay OFF. The test re-runs every night (learn.yml) and
// writes data/sports/prob_inputs.json; the engine switches an input on by itself only when that file says the rule passed.
// Dec 14 (v12.36): three more inputs from the sportsbook's REAL game lines (spread + total, scripts/game_odds.mjs) go through the same test.
// Dec 23 (v13.04): a past-test pass no longer switches an input on. 16 inputs are re-tested every night, so sooner or later one passes by
// luck ('last1' sat at 5 of 6 periods for 8 nights, then 6 of 6 on Dec 22 as the period borders moved). A pass now starts a NEW-DAYS TRIAL
// (scripts/prob_trial.mjs + prob_trial_lib.mjs, the step right after this one): live model vs model + input, saved before the games, graded
// after. The engine uses an input only when its trial ended 'on' (data/sports/prob_trial.json).
const INP = readJSON('data/sports/prob_inputs.json', null), TRIAL = readJSON('data/sports/prob_trial.json', null);
for (const n of onList(TRIAL)) if (XTRA.includes(n)) OPT.x[n] = true;
// Dec 27 (v13.38): a THIRD season (2024-25, data/sports/tracker/history_2024.json.gz) passed the past test (research/nba_prob/third_season_test.mjs:
// more accurate in 6 of 6 periods). Like an input it is NOT used until its new-days trial ends 'on' (scripts/prob_third.mjs); modelRows() decides.
const rows = modelRows(), THIRD = thirdSummary(readJSON('data/sports/prob_third_trial.json', null), readJSON('data/sports/prob_third.json', null));
if (rows.length < 3000) { console.log('prob engine: not enough tracker games yet', rows.length); process.exit(0); }
const { samples, state } = buildSamples(rows, gameOdds()); const M = fit(samples);
// two-stat targets (v12.99): spread + correction of pts+reb / pts+ast / reb+ast, fitted on the same earlier games (scripts/prob_pairs_lib.mjs)
const PM = fitPairs(M, samples); const through = rows.reduce((m, r) => r.d > m ? r.d : m, '');
console.log('prob engine: learned from', samples.length, 'player-games through', through, '| extra inputs on:', xAll().join(', ') || 'none');
// BACK FROM TIME OFF (v12.29): what players really did in their first game back after missing team games, compared with their usual level
// (and with players who did not miss a game). Measured again every run from all games; shown as a red warning next to the player.
// Dec 13: missed 1 game -5%, 2 games -7%, 3-5 games -11%, 6+ games -16% (minutes 93 / 89 / 85 / 79% of usual); same direction in both halves.
const BACKB = [[1, 1, '1 game'], [2, 2, '2 games'], [3, 5, '3-5 games'], [6, 999, '6+ games']];
const backTab = (() => { const acc = (lo, hi) => { let y = 0, b = 0, mn = 0, em = 0, n = 0; for (const x of samples) if (x.missed >= lo && x.missed <= hi) { y += x.y.pra; b += x.base.pra; mn += x.min; em += x.em; n++; } return { n, r: b ? y / b : 1, m: em ? mn / em : 1 }; };
  const z = acc(0, 0); return BACKB.map(([lo, hi, label]) => { const a = acc(lo, hi); return { lo, hi, label, n: a.n, less: r3(1 - a.r / z.r), min: r3(a.m / z.m) }; }); })();
const backOf = missed => { const b = missed >= 2 ? backTab.find(x => missed >= x.lo && missed <= x.hi) : null; return b && b.n >= 100 && b.less >= 0.03 ? { missed, less: b.less, min: b.min, n: b.n } : null; };

// ---------- 1. grade earlier days ----------
const MIN_AVG = { pts: 8, reb: 4, ast: 3, tpm: 1.5, pra: 15 };
const L = readJSON('data/sports/prob_ledger.json', { started: today, days: {}, done: {} });
const rowOf = new Map(); for (const r of rows) rowOf.set(r.d + '|' + r.p, r);
const haveDay = new Set(rows.map(r => r.d));
for (const [d, D] of Object.entries(L.days)) { if (d >= today || !haveDay.has(d)) continue; // box scores for that day are in
  const res = { cal: {}, model: [0, 0], board: [0, 0], m80: [0, 0], graded: 0, void: 0 }; const val = (p, k) => { const r = rowOf.get(d + '|' + p); return !r || r.dnp || !(r.min > 0) ? null : STAT[k](r); };
  for (const pl of D.players) { for (const k of KEYS) { const y = val(pl.p, k); if (y == null) { res.void++; continue; } const mu = pl.mu[k];
      for (const ln of LINES[k]) { if (ln < 0.35 * mu || ln > 1.9 * mu) continue; const p = recal(D.cal[k], chance(mu, kOf(D.k[k], mu, pl.dv && pl.dv[k]), ln)); const b = Math.min(9, Math.floor(p * 10)); const c = res.cal[b] || (res.cal[b] = [0, 0, 0]); c[0]++; c[1] += p; c[2] += y >= ln ? 1 : 0; res.graded++; } } }
  // two-stat targets: same grading, own buckets (res.pcal), only for days saved with the pair spread (from v12.99)
  if (D.k.pr) { res.pcal = {}; const P = { k: D.k, cal: D.cal }; for (const pl of D.players) { const r = rowOf.get(d + '|' + pl.p); if (!r || r.dnp || !(r.min > 0)) continue; for (const k of PKEYS) { const y = pairVal(k, r), m = pl.mu[PAIRS_A[k][0]] + pl.mu[PAIRS_A[k][1]];
      for (const ln of PLINES[k]) { if (ln < 0.35 * m || ln > 1.9 * m) continue; const p = pairChance(P, k, pl.mu, ln); if (p == null) continue; const b = Math.min(9, Math.floor(p * 10)), c = res.pcal[b] || (res.pcal[b] = [0, 0, 0]); c[0]++; c[1] += p; c[2] += y >= ln ? 1 : 0; } } } }
  // the board's own legs (level reached in 7 of his last 10): model's best 20 of the day vs the board rule's best 20 of the day
  const legs = D.legs.map(([p, k, tg, pm, hb]) => ({ p, k, tg, pm, hb, y: val(p, k) })).filter(x => x.y != null).map(x => ({ ...x, hit: x.y >= x.tg ? 1 : 0 }));
  const n = Math.min(20, Math.floor(legs.length / 3)); const top = key => legs.slice().sort((a, b) => b[key] - a[key] || (a.p + a.k < b.p + b.k ? -1 : 1)).slice(0, n);
  for (const x of top('pm')) { res.model[0]++; res.model[1] += x.hit; } for (const x of top('hb')) { res.board[0]++; res.board[1] += x.hit; } for (const x of legs) if (x.pm >= 0.8) { res.m80[0]++; res.m80[1] += x.hit; }
  res.all = [legs.length, legs.reduce((a, x) => a + x.hit, 0)];
  // matchup list grade: did the pick beat the model's fair half line (the number FanDuel's line usually sits near)?
  res.matchup = (D.matchup || []).map(m => { const y = val(m.p, m.k); return { ...m, got: y, hit: y == null ? null : (m.side === 'OVER' ? y > m.fair : y < m.fair) ? 1 : 0 }; });
  res.top = (D.top || []).map(t => { const y = val(t.p, t.k); return { ...t, got: y, hit: y == null ? null : y >= t.line ? 1 : 0 }; });
  L.done[d] = res; delete L.days[d]; console.log('prob engine: graded', d, 'model top', res.model.join('/'), 'board top', res.board.join('/')); }
// running record over every graded day (all fresh: predicted before the games)
const doneDays = Object.keys(L.done).sort(); const sum = (f) => doneDays.reduce((a, d) => { const v = f(L.done[d]); return [a[0] + v[0], a[1] + v[1]]; }, [0, 0]);
const rec = { days: doneDays.length, from: doneDays[0] || null, to: doneDays[doneDays.length - 1] || null, model: sum(x => x.model), board: sum(x => x.board), m80: sum(x => x.m80), all: sum(x => x.all), cal: [], topPicks: [0, 0] };
for (let b = 0; b < 10; b++) { const c = doneDays.reduce((a, d) => { const v = L.done[d].cal[b] || [0, 0, 0]; return [a[0] + v[0], a[1] + v[1], a[2] + v[2]]; }, [0, 0, 0]); if (c[0]) rec.cal.push({ b: `${b * 10}-${b * 10 + 10}%`, n: c[0], said: r3(c[1] / c[0]), hit: r3(c[2] / c[0]) }); }
for (const d of doneDays) for (const t of L.done[d].top || []) if (t.hit != null) { rec.topPicks[0]++; rec.topPicks[1] += t.hit; }
// two-stat targets, fresh days only: said vs hit by bucket (days graded since v12.99)
{ const pd = doneDays.filter(d => L.done[d].pcal); rec.pairs = { days: pd.length, from: pd[0] || null, cal: [] }; for (let b = 0; b < 10; b++) { const c = pd.reduce((a, d) => { const v = L.done[d].pcal[b] || [0, 0, 0]; return [a[0] + v[0], a[1] + v[1], a[2] + v[2]]; }, [0, 0, 0]); if (c[0]) rec.pairs.cal.push({ b: `${b * 10}-${b * 10 + 10}%`, n: c[0], said: r3(c[1] / c[0]), hit: r3(c[2] / c[0]) }); } }
rec.matchup = [0, 0]; for (const d of doneDays) for (const t of L.done[d].matchup || []) if (t.hit != null) { rec.matchup[0]++; rec.matchup[1] += t.hit; }
// halves of the fresh days: the engine only "passes" when it is ahead of the board rule in BOTH halves, on 10+ days and 150+ legs
const half = doneDays.length >> 1, hs = ds => { const a = ds.reduce((s, d) => [s[0] + L.done[d].model[0], s[1] + L.done[d].model[1], s[2] + L.done[d].board[0], s[3] + L.done[d].board[1]], [0, 0, 0, 0]); return a[0] && a[2] ? a[1] / a[0] - a[3] / a[2] : 0; };
rec.passed = doneDays.length >= 10 && rec.model[0] >= 150 && rec.model[1] / rec.model[0] - rec.board[1] / rec.board[0] >= 0.03 && hs(doneDays.slice(0, half)) > 0 && hs(doneDays.slice(half)) > 0;
rec.verdict = !doneDays.length ? 'No graded days yet. The first results arrive after tonight\'s games.' : rec.passed ? 'Engine is ahead of the board rule on fresh days (10+ days, both halves).' : doneDays.length < 10 ? `In test: ${doneDays.length} of 10 fresh days graded.` : 'In test: not clearly ahead of the board rule yet.';
// where the engine stands in its tests, in plain words, with a luck check (v13.31; scripts/prob_stage_lib.mjs reads the same record and the same Dec 11 bar)
rec.stage = stageOf(L.done);
for (const d of doneDays.slice(0, -60)) delete L.done[d].top; // keep the files small

// ---------- 2. tonight ----------
const H = readJSON('data/sports/h2h.json', null); const out = { updated: new Date().toISOString(), date: today, mode: 'shadow',
  note: 'Model chance that each player reaches each line TONIGHT. Learned again every run from every finished game of this season and last season (ESPN box scores). In test (shadow): it grades itself every day; the board rules stay in charge until it beats them on fresh days.',
  model: { games: samples.length, through, spread: M.k },
  test: (t => t && t.part2 ? { from: t.part2.from, to: t.part2.to, playerGames: t.part2.playerGames, calibration: t.part2.calibration, board: t.part2.periods.find(b => b.period === 'all'), periods: t.part2.periods.length - 1, aheadEveryPeriod: t.part2.aheadEveryPeriod } : null)(readJSON('research/nba_prob/history_results.json', null)),
  inputs: { on: xAll(), tested: INP ? { ran: INP.ran, days: INP.days, passed: !!INP.passed, rows: INP.rows || [] } : null, trials: TRIAL ? trialSummary(TRIAL) : [] }, third: THIRD, back: backTab, record: rec, top: [], games: [] };
const plain = { 2: v => `opponent ${v > 0 ? 'gives up a lot' : 'is tough'} vs his position`, 3: v => v > 0 ? 'fast game' : 'slow game', 4: v => 'home', 5: v => 'back-to-back', 6: v => 'blowout risk', 7: v => v > 0 ? 'teammates out (more for him)' : 'teammates back (less for him)', 8: v => v > 0 ? 'out at his position' : 'back at his position', 9: v => v > 0 ? 'hot last 3' : 'cold last 3', 10: v => v > 0 ? 'minutes going up' : 'minutes going down', 11: v => 'starter role', 12: v => 'long rest', 13: v => v > 0 ? 'played well vs this team' : 'played badly vs this team' };
xOn().forEach((n, i) => { plain[14 + i] = () => XNAME[n]; });
// MEASURED REASONS for the Head-to-head box (target T0, Dec 18): only reasons the nightly test proved, with tonight's size per stat (display only)
const FX = readJSON('data/sports/h2h_factors.json', null);
if (H && H.date === today && (H.games || []).length) { const ledPlayers = [], ledLegs = [], cands = [], mcands = [];
  for (const g of H.games) { const G = { id: g.id, name: g.name, time: g.time, odds: g.odds || null, teams: [] };
    for (const T of g.teams) { const O = g.teams.find(x => x !== T); const ok = new Set(T.players.filter(p => !/out|doubtful/i.test(p.status || '')).map(p => p.name));
      const miss = state.missing(T.abbr, n => !ok.has(n)); const okO = new Set(O.players.filter(p => !/out|doubtful/i.test(p.status || '')).map(p => p.name)), oppMiss = state.missing(O.abbr, n => !okO.has(n)); const side = { abbr: T.abbr, name: T.name, home: !!T.home, missing: miss.names, players: [] };
      // tonight's real line for his team (head-to-head file, ESPN): spread minus = his team is the favorite. Only read by the tot / spr inputs.
      const ln = g.odds && g.odds.total > 0 ? { sp: ((g.odds.fav === 'home') === !!T.home ? -1 : 1) * (+g.odds.spread || 0), ou: +g.odds.total } : null;
      for (const p of T.players) { if (!ok.has(p.name)) continue; const f = state.features(p.name, T.abbr, O.abbr, !!T.home, today, miss, p.pos, oppMiss, ln); if (!f) continue; const pr = predict(M, f); const back = backOf(f.missed);
        const st = {}; for (const k of KEYS) st[k] = { exp: r1(pr[k].mu), lines: Object.fromEntries(Object.entries(pr[k].lines).filter(([ln, v]) => v >= 0.03 && (v <= 0.995 || +ln >= 0.35 * pr[k].mu)).map(([ln, v]) => [ln, r3(v)])) };
        // reasons: what moves tonight's number away from his usual level (PRA model), in plain words, biggest first
        const why = M.beta.pra.map((b, i) => [i, b * f.X.pra[i]]).filter(([i, e]) => i >= 2 && i !== 11 && Math.abs(e) >= 0.02).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 3).map(([i, e]) => `${plain[i](i === 6 || i === 4 || i === 5 || i === 12 ? e : f.X.pra[i])} ${e > 0 ? '+' : ''}${Math.round(100 * (Math.exp(e) - 1))}%`);
        let moves = []; try { moves = movesOf(FX, M.beta, f.X); } catch { moves = []; }
        side.players.push({ name: p.name, pos: p.pos, status: p.status || null, min: Math.round(f.em), st, why, ...(moves.length ? { moves } : {}), ...(back ? { back } : {}) });
        // MATCHUP OVER/UNDER (v12.15, Salim Dec 12: "every day at the top, players with the best chance to go over or under, by what the opponent
        // gives up or takes away at his position"): the model's own opponent-vs-position effect per stat (log-linear: x(1+eff)), and the
        // FanDuel-style half lines where the over (or under) is a 58%+ chance. No FanDuel prices here: Salim compares with the app's line.
        if (f.em >= 22 && !p.status) for (const k of ['pts', 'reb', 'ast', 'pra', 'tpm']) { const eff = Math.exp(M.beta[k][2] * f.X[k][2]) - 1, mu = pr[k].mu;
          if (Math.abs(eff) < 0.04 || mu < MIN_AVG[k]) continue; const po = n => lineChance(M, f, k, n + 1); // chance of going OVER the half line n + 0.5
          let fair = null, over = null, under = null; for (let n = 0; n <= Math.ceil(mu * 2.5) + 3; n++) { const c = po(n); if (c >= 0.58) over = n + 0.5; if (fair == null && c < 0.5) fair = n + 0.5; if (under == null && c <= 0.42) under = n + 0.5; }
          const vals = f.l10.map(STAT[k]); mcands.push({ p: p.name, tm: T.abbr, vs: O.abbr, pos: p.pos, game: g.id, time: g.time, k, stat: NAMES[k], side: eff > 0 ? 'OVER' : 'UNDER', eff: r3(eff), exp: r1(mu), fair, over, under,
            l10avg: vals.length ? r1(vals.reduce((a, b) => a + b, 0) / vals.length) : null, l10: vals }); }
        ledPlayers.push({ p: p.name, tm: T.abbr, mu: Object.fromEntries(KEYS.map(k => [k, r3(pr[k].mu)])), ...(OPT.x.boom ? { dv: f.dv } : {}) }); // dv = his own last-10 spread, saved only when the boom input is on (every script that rebuilds a chance from mu passes it to kOf)
        const n = f.l10.length; for (const k of KEYS) { const vals = f.l10.map(STAT[k]);
          if (n >= 6) { const sv = vals.slice().sort((a, b) => a - b), av = sv.reduce((a, b) => a + b, 0) / n; if (av >= MIN_AVG[k]) { const tg = sv[Math.floor(0.3 * n)]; if (tg > 0) ledLegs.push([p.name, k, tg, r3(lineChance(M, f, k, tg)), r3(vals.filter(v => v >= tg).length / n)]); } }
          // "most likely tonight": the highest line the model puts at 80%+ (must be a real line: at least half of his expected number)
          if (f.em >= 18) { const ln = LINES[k].filter(x => pr[k].lines[x] >= 0.8 && x >= 0.5 * pr[k].mu).pop(); if (ln) cands.push({ p: p.name, tm: T.abbr, vs: O.abbr, pos: p.pos, status: p.status || null, k, stat: NAMES[k], line: ln, chance: r3(pr[k].lines[ln]), exp: r1(pr[k].mu), l10: vals.filter(v => v >= ln).length, of: n, why, ...(back ? { back } : {}) }); } } }
      side.players.sort((a, b) => b.min - a.min); G.teams.push(side); }
    out.games.push(G); }
  // top list: best chance first, at most 2 lines per player, players with an injury tag after the healthy ones
  // GAME BY GAME (Salim, Dec 12: "this list is very good; put it out every day with as many players as you can, arranged game by game so I can
  // pick players in one game, then the next"): every player's 80%+ lines (at most 2 each), per team, best chance first.
  for (const G of out.games) for (const side of G.teams) { const sn = {}; side.likely = cands.filter(c => c.tm === side.abbr).slice().sort((a, b) => (a.status || a.back ? 1 : 0) - (b.status || b.back ? 1 : 0) || b.chance - a.chance).filter(c => (sn[c.p] = (sn[c.p] || 0) + 1) <= 2); }
  // matchup list: per game the 3 biggest opponent effects (one stat per player), then all games by start time; 2+ overs and unders kept
  // OVERS ONLY (Salim, Dec 13: "give me only the over options so I can choose"): unders are dropped; up to 5 overs per game.
  // Graded Dec 11-12: overs 6/10, unders 7/10 (too few to matter), so dropping unders costs nothing measurable.
  { const per = {}, used = new Set(); out.matchup = mcands.filter(c => c.side === 'OVER').sort((a, b) => Math.abs(b.eff) - Math.abs(a.eff)).filter(c => { if (used.has(c.p) || (per[c.game] || 0) >= 5) return false; used.add(c.p); per[c.game] = (per[c.game] || 0) + 1; return true; })
      .sort((a, b) => (Date.parse(a.time) || 0) - (Date.parse(b.time) || 0) || a.game.localeCompare(b.game) || Math.abs(b.eff) - Math.abs(a.eff))
      .map(c => ({ ...c, l10hit: c.side === 'OVER' ? c.l10.filter(v => v > c.fair).length : c.l10.filter(v => v < c.fair).length, l10: undefined })); }
  const seen = {}; out.top = cands.sort((a, b) => (a.status || a.back ? 1 : 0) - (b.status || b.back ? 1 : 0) || b.chance - a.chance).filter(c => (seen[c.p] = (seen[c.p] || 0) + 1) <= 2).slice(0, 30);
  // ledger: predictions are frozen once the first game of the day has started
  const first = Math.min(...H.games.map(g => Date.parse(g.time) || Infinity));
  if (Date.now() < first || !L.days[today]) L.days[today] = { at: out.updated, k: { ...M.k, ...PM.k }, cal: { ...M.cal, ...PM.cal }, players: ledPlayers, legs: ledLegs, top: out.top.slice(0, 20).map(t => ({ p: t.p, k: t.k, line: t.line, chance: t.chance })), matchup: (out.matchup || []).map(m => ({ p: m.p, k: m.k, side: m.side, fair: m.fair, over: m.over, under: m.under })) };
  console.log('prob engine:', out.games.length, 'games,', ledPlayers.length, 'players,', out.top.length, 'top lines');
} else { out.note = (H && H.date === today ? 'No NBA games today. ' : 'Tonight\'s games are not loaded yet. ') + out.note; console.log('prob engine: no slate for', today); }
L.record = rec; writeJSON('data/sports/prob_ledger.json', L); writeJSON('data/sports/prob.json', out);
