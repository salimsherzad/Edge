// MORE INPUTS TEST (Target T1 step "more inputs, keep only what improves the test", Dec 13).
// Run: node research/nba_prob/inputs_test.mjs   (about 10 minutes, runs the variants side by side)   Output: research/nba_prob/inputs_results.json
// Six new inputs, all read from box scores BEFORE the game (scripts/prob_model.mjs XTRA):
//   layoff (team games he just missed) | oppOut (opponent's regulars out vs its last 5 games) | blowSt (blowout risk for a starter) |
//   fav (how big a favorite his team is) | last1 (last game vs his level: due-down / bounce-back) | early (hot/cold last 3, first 10 games of a season)
// Each input ALONE is compared with the model as it runs today (base): same days, same legs, Dec 1 2025 -> now, both refitted every 7 days
// on earlier games only, 6 periods. The rule (written before the run): an input is KEPT only if both error measures are lower than base
// in EVERY period and the model's best 20% of board legs is not worse by more than half a point in any period. Then all kept inputs
// together ("keep") must pass the same rule and stay ahead of the board rule in every period. "all" (all six) is shown for comparison.
// Dec 14: three more, from the sportsbook's real game lines (scripts/game_odds.mjs -> data/sports/tracker/odds.json, ESPN closing lines):
//   tot (his team's expected points) | spr (real spread as blowout risk) | sprSt (real spread for a starter). Same rule.
// Dec 17: five more, from Salim's Dec 16 pattern rules (his normal day not his average, low / high two games in a row, boom-or-bust players):
//   med | floor | run2 | jumpy (move his expected number) and boom (makes HIS curve wider or narrower: the first input on the spread). Same rule.
// Dec 18: BUNDLE = a few inputs tested TOGETHER as one candidate (its own id, same rule). form3 = layoff + last1 + run2: each alone was better
//   in 5 of 6 periods and each lost a different period, so the three may pass as one "recent form" read where none passes alone. The bundle
//   was chosen after seeing those results (noted on the team board); it switches its three inputs on only if it passes the unchanged rule.
// Dec 24: two more, "back from time out": lay3 (yes / no: he just missed 3+ team games) | back (his 2nd / 3rd game after missing 3+).
//   BUNDLE ret = layoff + back (first game back AND the next two, one "coming back" read). Named before the first run. Same rule.
// Dec 29: one more, wo = HIS OWN record with / without the teammates who are out tonight (and the ones back tonight). Fixed before the first
//   run (prob_model.mjs XTRA notes). Same rule. ONLY=a,b env: run just those candidates against base (a first look; nothing is saved).
// Dec 30: three more, role and schedule: mix (in-between role: started some of his last 5) | rc (role just changed: last game vs the 9 before) |
//   g4 (crowded schedule: team games in the last 3 days). Fixed before the first run (prob_model.mjs XTRA notes). Same rule.
// Dec 30 (2nd): two more, from NEW data (shot attempts on every box-score row, scripts/shots_lib.mjs): shot (shooting luck: more or fewer
//   shots fell than his own usual accuracy over his last 10) | vol (shot volume: tries a minute in his last 5 vs his level). Fixed before the
//   first run (prob_model.mjs XTRA notes). Same rule.
//   First run (ONLY=shot,vol, 236 days, 600,656 lines): shot better in 5 of 6 periods, vol in 2 of 6, the two TOGETHER in 6 of 6.
//   BUNDLE shots = shot + vol: named AFTER seeing that first run (like form3), so its past result is a lead, not proof; it passes the
//   unchanged rule or not every night, and a pass only starts a trial on new days (scripts/prob_trial.mjs), which is the real test.
// BASE=a,b env: test against a base that already has inputs a,b switched on (used after a switch-over to re-check the rest).
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { buildSamples, fit, predict, lineChance, KEYS, LINES, STAT, OPT, XTRA, XNAME, SPREADX } from '../../scripts/prob_model.mjs';
import { allRows, gameOdds } from '../../scripts/prob_rows.mjs';
const MIN_AVG = { pts: 8, reb: 4, ast: 3, tpm: 1.5, pra: 15 }, NP = 6, REFIT = 7, START = '2025-12-01', TMP = path.join(os.tmpdir(), 'edge_inputs_test');
const avg = a => a.reduce((s, x) => s + x, 0) / (a.length || 1), r3 = x => +x.toFixed(3), r5 = x => +x.toFixed(5);
const BASE = (process.env.BASE || '').split(',').filter(Boolean);
const BUNDLE = { form3: ['layoff', 'last1', 'run2'], ret: ['layoff', 'back'], shots: ['shot', 'vol'] }, BNAME = { form3: 'recent form: games missed + last game + two in a row, together', ret: 'coming back: first game back + the next two, together', shots: 'his shots: shooting luck + shot volume, together' };
const expand = name => [...new Set(name.split('+').flatMap(n => BUNDLE[n] || [n]))];
// one variant: walk forward, save every chance it gave
function walk(list) { OPT.x = Object.fromEntries(list.map(n => [n, true])); const { samples } = buildSamples(allRows(), gameOdds()); const days = [...new Set(samples.map(s => s.d))].sort().filter(d => d >= START);
  const byDay = new Map(); for (const s of samples) { if (!byDay.has(s.d)) byDay.set(s.d, []); byDay.get(s.d).push(s); }
  const grid = [], board = [], meta = { days, g: [], b: [] }; let M, at = -1e9;
  days.forEach((d, i) => { if (i - at >= REFIT) { M = fit(samples.filter(s => s.d < d)); at = i; }
    for (const s of byDay.get(d)) { const pr = predict(M, s), n = s.l10.length;
      for (const k of KEYS) { const vals = s.l10.map(STAT[k]);
        for (const L of LINES[k]) { if (L < 0.35 * s.base[k] || L > 1.9 * s.base[k]) continue; grid.push(pr[k].lines[L]); meta.g.push([i, s.y[k] >= L ? 1 : 0]); }
        if (n >= 6) { const sv = vals.slice().sort((x, y) => x - y); if (avg(sv) >= MIN_AVG[k]) { const tg = sv[Math.floor(0.3 * n)]; if (tg > 0) { board.push(lineChance(M, s, k, tg)); meta.b.push([i, s.y[k] >= tg ? 1 : 0, vals.filter(v => v >= tg).length / n, s.p + k]); } } } } } });
  return { grid, board, meta, beta: M.beta, k: M.k }; }
if (process.env.VARIANT != null) { const name = process.env.VARIANT, list = name === 'base' ? BASE : [...new Set([...BASE, ...expand(name)])]; const W = walk(list);
  fs.mkdirSync(TMP, { recursive: true }); fs.writeFileSync(path.join(TMP, name + '.json'), JSON.stringify({ list, grid: W.grid.map(r5), board: W.board.map(r5), meta: name === 'base' ? W.meta : null, beta: W.beta, k: W.k })); process.exit(0); }
const runV = name => new Promise((ok, no) => { const c = spawn(process.execPath, [fileURLToPath(import.meta.url)], { env: { ...process.env, VARIANT: name }, stdio: 'inherit' }); c.on('exit', code => code ? no(new Error(name + ' failed')) : ok()); });
async function pool(names, n = Math.max(1, Math.min(4, os.cpus().length))) { const q = names.slice(); await Promise.all(Array.from({ length: n }, async () => { while (q.length) { const v = q.shift(); await runV(v); process.stdout.write(v + ' done. '); } })); }
const load = name => JSON.parse(fs.readFileSync(path.join(TMP, name + '.json')));
// Dec 27: po / ss (playoffs, season start) need an EARLIER playoff run and season start to learn from, so they are tested on 3 seasons in
// research/nba_prob/third_season_test.mjs (weekly) and left out here (one test per input, no second chance to pass by luck).
const ELSEWHERE = ['po', 'ss'];
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean); if (ONLY.length) process.env.NOSAVE = '1';
const cand = XTRA.filter(n => !BASE.includes(n) && !ELSEWHERE.includes(n) && (!ONLY.length || ONLY.includes(n))), bund = ONLY.length ? [] : Object.keys(BUNDLE).filter(b => BUNDLE[b].filter(n => !BASE.includes(n)).length >= 2);
if (!process.env.REUSE) await pool([...new Set(['base', ...cand, ...bund, cand.join('+')])]); // REUSE=1: read the saved runs in the temp folder again (no re-run)
const B = load('base'), { days, g, b } = B.meta, per = i => Math.min(NP - 1, Math.floor(i * NP / days.length));
const topHit = (pm, idx, f) => { const a = idx.map(j => ({ pm: pm[j], y: b[j][1], key: days[b[j][0]] + b[j][3] })); return avg(a.sort((x, y) => y.pm - x.pm || (x.key < y.key ? -1 : 1)).slice(0, Math.round(a.length * f)).map(x => x.y)); };
function compare(name) { const V = load(name), rows = []; if (V.grid.length !== B.grid.length || V.board.length !== B.board.length) throw new Error('legs differ: ' + name);
  for (const t of [...Array(NP).keys(), 'all']) { const gi = [], bi = []; g.forEach((x, j) => { if (t === 'all' || per(x[0]) === t) gi.push(j); }); b.forEach((x, j) => { if (t === 'all' || per(x[0]) === t) bi.push(j); });
    const br = P => avg(gi.map(j => (P[j] - g[j][1]) ** 2)), ll = P => -avg(gi.map(j => Math.log(Math.max(1e-6, g[j][1] ? P[j] : 1 - P[j]))));
    const band = (P, lo, hi) => { const h = gi.filter(j => P[j] >= lo && P[j] < hi); return { n: h.length, said: r3(avg(h.map(j => P[j]))), hit: r3(avg(h.map(j => g[j][1]))) }; };
    const ds = days.filter((d, i) => t === 'all' || per(i) === t);
    rows.push({ period: t, from: ds[0], to: ds[ds.length - 1], legs: gi.length, brierBase: r5(br(B.grid)), brier: r5(br(V.grid)), logBase: r5(ll(B.grid)), log: r5(ll(V.grid)), boardLegs: bi.length,
      best20Base: r3(topHit(B.board, bi, 0.2)), best20: r3(topHit(V.board, bi, 0.2)), boardRule20: r3(avg(bi.map(j => ({ hb: b[j][2], y: b[j][1], key: days[b[j][0]] + b[j][3] })).sort((x, y) => y.hb - x.hb || (x.key < y.key ? -1 : 1)).slice(0, Math.round(bi.length * 0.2)).map(x => x.y))),
      said80: band(V.grid, 0.8, 0.9), said90: band(V.grid, 0.9, 2) }); }
  const P = rows.slice(0, NP); const pass = { brierLower: P.filter(p => p.brier < p.brierBase).length, logLower: P.filter(p => p.log < p.logBase).length, best20NotWorse: P.filter(p => p.best20 >= p.best20Base - 0.005).length, aheadOfBoardRule: P.filter(p => p.best20 > p.boardRule20).length };
  const kept = pass.brierLower === NP && pass.logLower === NP && pass.best20NotWorse === NP;
  // size of each added input in the last fit (PRA): + means more, - means less
  // (a spread input has no column: its size is the fitted strength g, 0 = the fit chose no effect)
  const cols = V.list.filter(n => !SPREADX.includes(n)), eff = Object.fromEntries(V.list.map(n => [n, Object.fromEntries(KEYS.map(k => [k, r3(SPREADX.includes(n) ? (V.k && V.k[k].g) || 0 : V.beta[k][14 + cols.indexOf(n)])]))]));
  console.log(`\n${name}: error lower in ${pass.brierLower}/${NP} (squared) ${pass.logLower}/${NP} (log) periods | best-20% not worse in ${pass.best20NotWorse}/${NP} | all: error ${rows[NP].brierBase} -> ${rows[NP].brier}, best 20% ${rows[NP].best20Base} -> ${rows[NP].best20} (board rule ${rows[NP].boardRule20}) | ${kept ? 'KEPT' : 'not kept'}`);
  return { name, inputs: V.list, kept, pass, weights: eff, periods: rows }; }
const R = { ran: new Date().toISOString().slice(0, 10), from: days[0], to: days[days.length - 1], days: days.length, legs: g.length, boardLegs: b.length, base: BASE, rule: 'kept = both errors lower than base in every one of 6 periods and best 20% of board legs not worse by more than 0.5 pt in any period', singles: [], keep: null, all: null };
for (const n of [...cand, ...bund]) R.singles.push(compare(n));
R.all = compare(cand.join('+'));
const keep = R.singles.filter(s => s.kept).map(s => s.name); R.keptAlone = keep;
if (keep.length > 1 && expand(keep.join('+')).length < cand.length) { if (!process.env.REUSE) await pool([keep.join('+')], 1); R.keep = compare(keep.join('+')); } else if (keep.length === 1) R.keep = R.singles.find(s => s.kept); else if (keep.length > 1) R.keep = R.all;
R.passed = !!(R.keep && R.keep.kept && R.keep.pass.aheadOfBoardRule === NP); R.switchOn = R.passed ? expand(keep.join('+')).filter(n => XTRA.includes(n)) : [];
console.log('\nkept alone:', keep.join(', ') || 'none', '| together passed:', R.passed);
if (!process.env.NOSAVE) { fs.writeFileSync(new URL('./inputs_results.json', import.meta.url), JSON.stringify(R, null, 1) + '\n');
  // short version for the robot and the app (data/ is what the nightly workflow saves): the engine switches on R.switchOn only when passed
  const row = c => ({ name: c.name, label: BNAME[c.name] || c.inputs.filter(n => !BASE.includes(n)).map(n => XNAME[n]).join(' + '), betterPeriods: Math.min(c.pass.brierLower, c.pass.logLower), of: NP, errBase: c.periods[NP].brierBase, err: c.periods[NP].brier, best20Base: c.periods[NP].best20Base, best20: c.periods[NP].best20, effectPra: c.inputs.length - BASE.length === 1 ? c.weights[c.name].pra : null, kept: c.kept, ahead: c.pass.aheadOfBoardRule === NP, inputs: c.inputs.filter(n => !BASE.includes(n)) });
  fs.writeFileSync(new URL('../../data/sports/prob_inputs.json', import.meta.url), JSON.stringify({ ran: R.ran, updated: new Date().toISOString(), from: R.from, to: R.to, days: R.days, legs: R.legs, base: BASE, rule: R.rule, rows: [...R.singles.map(row), { ...row(R.all), name: 'all', label: 'all together' }], keptAlone: R.keptAlone, passed: R.passed, switchOn: R.switchOn,
    note: 'Each new input tested alone against the model as it runs: same days and lines, earlier games only, 6 periods. An input is switched on only if it lowers the error in every period.' }, null, 1) + '\n'); }
