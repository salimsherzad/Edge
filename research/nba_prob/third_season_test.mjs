// A THIRD SEASON + THE MODEL'S WEAK SPOT (Target T1 NEXT 2, Dec 27): playoffs and the first two weeks of a season.
// Run: node research/nba_prob/third_season_test.mjs   (about 8 minutes; variants side by side)
// Output: research/nba_prob/third_season_results.json + data/sports/prob_third.json (short, for the app). Weekly in learn.yml.
//
// WHY: over a full season the model's "80-90%" lines hit 85%, but in the playoffs they hit 84% (bench players 80%) and in a team's first
// 5 games of a new season 81% (said 85%). With two seasons of box scores the model had never SEEN a season start or a playoff run before it
// had to predict one, so nothing could be learned about either. New data: every 2024-25 game (scripts/history_backfill.mjs with FILE / FROM /
// TO -> data/sports/tracker/history_2024.json.gz, 1,318 games, free ESPN box scores). With it the model has one earlier playoff run and one
// earlier season start to learn from before the ones it is tested on.
//
// EVERYTHING BELOW WAS FIXED BEFORE THE FIRST RUN (do not tune after seeing the numbers):
// PART A - does the older season help at all? Same days, same lines (Dec 1 2025 -> now, only lines both models priced), model refitted every
//   7 days on earlier games only, 6 periods. A = the model as it runs (2 seasons), B = the same model that also learned from 2024-25.
//   RULE A: B is used only if BOTH error measures are lower than A in EVERY one of the 6 periods and its best 20% of board legs is not worse
//   by more than half a point in any period.
// PART B - two new inputs (scripts/prob_model.mjs XTRA), each alone and both together, compared with B (3 seasons) on the same days and lines:
//   po = a playoff game for a bench player (share of his last 5 games he did NOT start) | ss = season start, plain level (1 at his team's
//   first game of the season, 0 from the 10th). RULE B = the inputs rule (research/nba_prob/inputs_test.mjs): kept only if both errors are
//   lower in every period and best 20% not worse by more than half a point. Also shown (NOT part of the rule): the weak spots themselves
//   (playoff lines, lines in a team's first 10 games of the 2026-27 season).
// A pass here is a PAST-TEST pass only. Since Dec 23 nothing switches on from a past test alone: see the 'next' field in the output.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { buildSamples, fit, predict, lineChance, KEYS, LINES, STAT, OPT } from '../../scripts/prob_model.mjs';
import { allRows, allRows3, olderRows, gameOdds } from '../../scripts/prob_rows.mjs';
export const MIN_AVG = { pts: 8, reb: 4, ast: 3, tpm: 1.5, pra: 15 }, NP = 6, REFIT = 7, START = '2025-12-01', EARLY_N = 10;
export const VARIANTS = { base2: { rows: 2, x: [] }, base3: { rows: 3, x: [] }, po: { rows: 3, x: ['po'] }, ss: { rows: 3, x: ['ss'] }, 'po+ss': { rows: 3, x: ['po', 'ss'] } };
const TMP = path.join(os.tmpdir(), 'edge_third_season');
const avg = a => a.reduce((s, x) => s + x, 0) / (a.length || 1), r3 = x => +x.toFixed(3), r5 = x => +x.toFixed(5);
// how many games each team had played this season before each day (a new season = 60+ days without games, like the model)
export function seasonGameNo(rows) { const days = [...new Set(rows.map(r => r.d))].sort(), byDay = new Map(); for (const r of rows) { if (!byDay.has(r.d)) byDay.set(r.d, new Set()); byDay.get(r.d).add(r.tm); }
  const no = new Map(), cnt = new Map(); let prev = null, season = 0; for (const d of days) { if (prev && (Date.parse(d) - Date.parse(prev)) / 864e5 > 60) { cnt.clear(); season++; } prev = d; for (const t of byDay.get(d)) { no.set(d + '|' + t, [cnt.get(t) || 0, season]); cnt.set(t, (cnt.get(t) || 0) + 1); } } return no; }
// one variant: walk forward, every chance it gave. seg: 1 = playoff game, 2 = team's first EARLY_N games of a season that is not the first in the data, 0 = other
function walk(v) { OPT.x = Object.fromEntries(v.x.map(n => [n, true])); const rows = v.rows === 3 ? allRows3() : allRows(); const po = new Set(rows.filter(r => r.po).map(r => r.g)), gOf = new Map(rows.map(r => [r.d + '|' + r.p, r.g])), no = seasonGameNo(allRows3());
  const { samples } = buildSamples(rows, gameOdds()); const days = [...new Set(samples.map(s => s.d))].sort().filter(d => d >= START);
  const byDay = new Map(); for (const s of samples) { if (!byDay.has(s.d)) byDay.set(s.d, []); byDay.get(s.d).push(s); }
  const G = {}, B = {}; let M, at = -1e9;
  days.forEach((d, i) => { if (i - at >= REFIT) { M = fit(samples.filter(s => s.d < d)); at = i; }
    for (const s of byDay.get(d)) { const pr = predict(M, s), n = s.l10.length, tn = no.get(d + '|' + s.tm) || [99, 0], seg = po.has(gOf.get(d + '|' + s.p)) ? 1 : tn[1] > 0 && tn[0] < EARLY_N ? 2 : 0, bench = s.X.pts[11] <= 0.2 ? 1 : 0;
      for (const k of KEYS) { const vals = s.l10.map(STAT[k]);
        for (const L of LINES[k]) { if (L < 0.35 * s.base[k] || L > 1.9 * s.base[k]) continue; G[`${d}|${s.p}|${k}|${L}`] = [r5(pr[k].lines[L]), s.y[k] >= L ? 1 : 0, seg, bench]; }
        if (n >= 6) { const sv = vals.slice().sort((x, y) => x - y); if (avg(sv) >= MIN_AVG[k]) { const tg = sv[Math.floor(0.3 * n)]; if (tg > 0) B[`${d}|${s.p}|${k}|${tg}`] = [r5(lineChance(M, s, k, tg)), s.y[k] >= tg ? 1 : 0, r3(vals.filter(x => x >= tg).length / n)]; } } } } });
  const cols = v.x, eff = Object.fromEntries(cols.map((n, j) => [n, Object.fromEntries(KEYS.map(k => [k, r3(M.beta[k][14 + j])]))]));
  return { days, G, B, eff, train: samples.length }; }
if (process.env.VARIANT != null) { const name = process.env.VARIANT, W = walk(VARIANTS[name]); fs.mkdirSync(TMP, { recursive: true }); fs.writeFileSync(path.join(TMP, name + '.json'), JSON.stringify(W)); process.exit(0); }

// ---------- comparing two saved runs on the lines both priced (exported for the selftest) ----------
export function compare(A, V, days) { const per = d => Math.min(NP - 1, Math.floor(days.indexOf(d) * NP / days.length)); const gk = Object.keys(A.G).filter(k => V.G[k]), bk = Object.keys(A.B).filter(k => V.B[k]); const rows = [];
  const err = (R, ks) => [avg(ks.map(k => (R.G[k][0] - R.G[k][1]) ** 2)), -avg(ks.map(k => Math.log(Math.max(1e-6, R.G[k][1] ? R.G[k][0] : 1 - R.G[k][0]))))];
  const top = (R, ks, col) => avg(ks.map(k => ({ v: R.B[k][col], y: R.B[k][1], k })).sort((x, y) => y.v - x.v || (x.k < y.k ? -1 : 1)).slice(0, Math.round(ks.length * 0.2)).map(x => x.y));
  const band = (R, ks, lo, hi) => { const h = ks.filter(k => R.G[k][0] >= lo && R.G[k][0] < hi); return { n: h.length, said: r3(avg(h.map(k => R.G[k][0]))), hit: r3(avg(h.map(k => R.G[k][1]))) }; };
  for (const t of [...Array(NP).keys(), 'all']) { const ks = gk.filter(k => t === 'all' || per(k.slice(0, 10)) === t), bs = bk.filter(k => t === 'all' || per(k.slice(0, 10)) === t), ds = days.filter(d => t === 'all' || per(d) === t), a = err(A, ks), b = err(V, ks);
    rows.push({ period: t, from: ds[0], to: ds[ds.length - 1], legs: ks.length, errBase: r5(a[0]), err: r5(b[0]), logBase: r5(a[1]), log: r5(b[1]), boardLegs: bs.length, best20Base: r3(top(A, bs, 0)), best20: r3(top(V, bs, 0)), boardRule20: r3(top(A, bs, 2)) }); }
  const P = rows.slice(0, NP), pass = { errLower: P.filter(p => p.err < p.errBase).length, logLower: P.filter(p => p.log < p.logBase).length, best20NotWorse: P.filter(p => p.best20 >= p.best20Base - 0.005).length, aheadOfBoardRule: P.filter(p => p.best20 > p.boardRule20).length };
  // the weak spots themselves (shown, not part of the rule)
  const spot = f => { const ks = gk.filter(k => f(A.G[k])); if (!ks.length) return null; const a = err(A, ks), b = err(V, ks); return { legs: ks.length, errBase: r5(a[0]), err: r5(b[0]), said80Base: band(A, ks, 0.8, 0.9), said80: band(V, ks, 0.8, 0.9), said90Base: band(A, ks, 0.9, 2), said90: band(V, ks, 0.9, 2) }; };
  return { kept: pass.errLower === NP && pass.logLower === NP && pass.best20NotWorse === NP, pass, periods: rows, spots: { playoffs: spot(g => g[2] === 1), playoffsBench: spot(g => g[2] === 1 && g[3] === 1), seasonStart: spot(g => g[2] === 2), rest: spot(g => g[2] === 0) } }; }

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  if (olderRows().length < 20000) { console.log('third season test: data/sports/tracker/history_2024.json.gz is missing or short, nothing run'); process.exit(0); }
  const runV = name => new Promise((ok, no) => { const c = spawn(process.execPath, [fileURLToPath(import.meta.url)], { env: { ...process.env, VARIANT: name }, stdio: 'inherit' }); c.on('exit', code => code ? no(new Error(name + ' failed')) : ok()); });
  if (!process.env.REUSE) { const q = Object.keys(VARIANTS); await Promise.all(Array.from({ length: Math.max(1, Math.min(4, os.cpus().length)) }, async () => { while (q.length) { const v = q.shift(); await runV(v); process.stdout.write(v + ' done. '); } })); }
  const load = name => JSON.parse(fs.readFileSync(path.join(TMP, name + '.json'))); const b2 = load('base2'), b3 = load('base3'), days = b2.days;
  const say = (name, c) => console.log(`\n${name}: error lower in ${c.pass.errLower}/${NP} (squared) ${c.pass.logLower}/${NP} (log) periods | best 20% not worse in ${c.pass.best20NotWorse}/${NP} | all: error ${c.periods[NP].errBase} -> ${c.periods[NP].err}, best 20% ${c.periods[NP].best20Base} -> ${c.periods[NP].best20} (board rule ${c.periods[NP].boardRule20}) | ${c.kept ? 'PASSED' : 'not passed'}\n  spots: ` + Object.entries(c.spots).map(([k, s]) => s ? `${k} ${s.legs} legs err ${s.errBase} -> ${s.err}, said 80-90 hit ${s.said80Base.hit} -> ${s.said80.hit}` : k + ' none').join(' | '));
  const A = compare(b2, b3, days); say('PART A: with the 2024-25 season', A);
  const inputs = ['po', 'ss', 'po+ss'].map(n => { const V = load(n), c = compare(b3, V, b3.days); say('PART B input ' + n, c); return { name: n, weights: V.eff, ...c }; });
  const keptB = inputs.filter(i => i.kept).map(i => i.name);
  const next = A.kept ? 'The older season passed the past test. It is NOT read by the live model yet: it first needs a new-days trial (live model vs the same model with 3 seasons, saved before the games), like every input since Dec 23.' : 'The older season did not pass in every period: the live model keeps learning from 2 seasons. The file stays for the head-to-head and for this test, which runs again every week.';
  const R = { ran: new Date().toISOString().slice(0, 10), updated: new Date().toISOString(), from: days[0], to: days[days.length - 1], days: days.length, older: { season: '2024-25', rows: olderRows().length, games: new Set(olderRows().map(r => r.g)).size }, train: { two: b2.train, three: b3.train },
    ruleA: 'used only if both errors are lower in every one of 6 periods and the best 20% of board legs is not worse by more than 0.5 pt in any period', ruleB: 'same rule, compared with the 3-season model', A, inputs, passedA: A.kept, keptB, next };
  if (!process.env.NOSAVE) { fs.writeFileSync(new URL('./third_season_results.json', import.meta.url), JSON.stringify(R, null, 1) + '\n');
    const short = c => ({ betterPeriods: Math.min(c.pass.errLower, c.pass.logLower), of: NP, best20NotWorse: c.pass.best20NotWorse, errBase: c.periods[NP].errBase, err: c.periods[NP].err, best20Base: c.periods[NP].best20Base, best20: c.periods[NP].best20, boardRule20: c.periods[NP].boardRule20, legs: c.periods[NP].legs, kept: c.kept, periods: c.periods.slice(0, NP).map(p => ({ from: p.from, to: p.to, errBase: p.errBase, err: p.err, best20Base: p.best20Base, best20: p.best20 })), spots: c.spots });
    const LAB = { po: 'playoff game for a bench player', ss: 'first games of a season', 'po+ss': 'both together' };
    fs.writeFileSync(new URL('../../data/sports/prob_third.json', import.meta.url), JSON.stringify({ ran: R.ran, updated: R.updated, from: R.from, to: R.to, days: R.days, older: R.older, train: R.train, rule: R.ruleA, A: short(A), inputs: inputs.map(i => ({ name: i.name, label: LAB[i.name], effectPra: i.name.includes('+') ? null : i.weights[i.name].pra, ...short(i) })), passedA: R.passedA, keptB, live: false, next,
      note: 'Past test only (games the model had not seen when it priced them). Nothing here changes a chance the app shows.' }, null, 1) + '\n'); }
}
