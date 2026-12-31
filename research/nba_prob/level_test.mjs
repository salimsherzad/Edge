// RECENT LEAGUE LEVEL TEST (Target T1, Dec 31, v13.68; item (c) of the level-alarm work list in data/fable_targets.md).
// Run: node research/nba_prob/level_test.mjs   (about 3 minutes)   Output: data/sports/prob_level_test.json
// Why: since Dec 25 the player model reads ~3 points under Kalshi's price and players got ~2% more than it forecast (alarm in
// data/sports/prob_gap.json). Idea: if the WHOLE league ran above / below the model's forecast over the last days, lift / lower
// tonight's forecast by that much ("recent league level"). This asks the past: would that have made the model more accurate?
//
// EVERYTHING BELOW WAS FIXED BEFORE THE FIRST RUN (id LV1). Do not add versions to make one pass (a new number = a new id):
//  - Base = the model as it runs (scripts/prob_model.mjs, no extra inputs), walked forward exactly like inputs_test.mjs: test days
//    Dec 1 2025 -> now, refitted every 7 test days on earlier games only, same lines (0.35x .. 1.9x his level), same board legs.
//  - Level for stat k on day d = (sum of what all players really got) / (sum of what the walk-forward model forecast for them)
//    over the W calendar days before d (never day d itself; forecasts are the ones made before those games). Needs 300+
//    player-games in the window, else 1. Kept inside 0.90 .. 1.10. Tonight's expected number is multiplied by level ^ S.
//  - Three versions: L7 (W 7, S 1) | L14 (W 14, S 1) | L7h (W 7, S 0.5: half of the gap).
//  - Rule (the same as for every input): KEPT only if both error measures are lower than base in EVERY one of 6 periods and the
//    best 20% of board legs is not worse by more than half a point in any period. A pass would only start a new-days trial.
//  - Also printed, no rule: does the last-7-days level say anything about the next day (slope of day level on prior level), and
//    what each version did on Dec 25-30 2026 (the alarm days; 6 days = an example, not a test).
//  - LISTED OR NOT (item (b), counting only, no rule): on every day with saved Kalshi prices (data/sports/prob_prices/DATE.json.gz) each
//    model line goes into A = Kalshi listed this exact player + stat + line | B = Kalshi listed the player, not this line | C = Kalshi
//    did not list the player. Per group: model said vs really hit. Asks: is the model low only where Kalshi lists (selection)?
import fs from 'node:fs'; import zlib from 'node:zlib';
import { nk } from '../../scripts/prob_gap_lib.mjs';
import { buildSamples, fit, mean, pLine, KEYS, LINES, STAT, OPT } from '../../scripts/prob_model.mjs';
import { allRows, gameOdds } from '../../scripts/prob_rows.mjs';
import { VERS, levelOf, MINN, LO, HI, ID } from '../../scripts/prob_level_lib.mjs';
const MIN_AVG = { pts: 8, reb: 4, ast: 3, tpm: 1.5, pra: 15 }, NP = 6, REFIT = 7, START = '2025-12-01';
const avg = a => a.reduce((s, x) => s + x, 0) / (a.length || 1), r3 = x => +x.toFixed(3), r5 = x => +x.toFixed(5);
OPT.x = {};
const { samples } = buildSamples(allRows(), gameOdds()); const days = [...new Set(samples.map(s => s.d))].sort().filter(d => d >= START);
const byDay = new Map(); for (const s of samples) { if (!byDay.has(s.d)) byDay.set(s.d, []); byDay.get(s.d).push(s); }
const names = ['base', ...Object.keys(VERS)], grid = Object.fromEntries(names.map(n => [n, []])), board = Object.fromEntries(names.map(n => [n, []])), g = [], b = [];
const tot = {}; // day -> { n, stat: [got, forecast] } from the walk-forward base forecasts (what the robot would have had on file)
const lvDay = []; let M, at = -1e9;
const PDIR = 'data/sports/prob_prices', listed = d => { try { const j = JSON.parse(zlib.gunzipSync(fs.readFileSync(`${PDIR}/${d}.json.gz`))); return j.legs && j.legs.length ? { A: new Set(j.legs.map(r => nk(r[0]) + '|' + r[1] + '|' + r[2])), P: new Set(j.legs.map(r => nk(r[0]))) } : null; } catch { return null; } };
const LG = {}; // day -> { A: [n, said, hit], B, C }
days.forEach((d, i) => { if (i - at >= REFIT) { M = fit(samples.filter(s => s.d < d)); at = i; }
  const lv = Object.fromEntries(Object.keys(VERS).map(v => [v, levelOf(tot, d, VERS[v])])); const T = { n: 0 }; for (const k of KEYS) T[k] = [0, 0]; const KL = listed(d), lg = KL && (LG[d] = { A: [0, 0, 0], B: [0, 0, 0], C: [0, 0, 0] });
  for (const s of byDay.get(d)) { const n = s.l10.length; T.n++;
    for (const k of KEYS) { const mu = mean(M.beta[k], s.X[k]), dv = s.dv && s.dv[k], vals = s.l10.map(STAT[k]); T[k][0] += s.y[k]; T[k][1] += mu;
      const ch = (name, L) => pLine(M, k, name === 'base' ? mu : mu * lv[name][k], s.em, L, dv);
      for (const L of LINES[k]) { if (L < 0.35 * s.base[k] || L > 1.9 * s.base[k]) continue; for (const nm of names) grid[nm].push(ch(nm, L)); g.push([i, s.y[k] >= L ? 1 : 0]);
        if (lg) { const nm = nk(s.p), a = lg[KL.A.has(nm + '|' + k + '|' + L) ? 'A' : KL.P.has(nm) ? 'B' : 'C']; a[0]++; a[1] += grid.base[grid.base.length - 1]; a[2] += s.y[k] >= L ? 1 : 0; } }
      if (n >= 6) { const sv = vals.slice().sort((x, y) => x - y); if (avg(sv) >= MIN_AVG[k]) { const tg = sv[Math.floor(0.3 * n)]; if (tg > 0) { for (const nm of names) board[nm].push(ch(nm, tg)); b.push([i, s.y[k] >= tg ? 1 : 0, vals.filter(v => v >= tg).length / n, s.p + k]); } } } } }
  tot[d] = T; lvDay.push({ d, n: T.n, day: T.pra[1] ? T.pra[0] / T.pra[1] : 1, prior: lv.L7.pra, lv }); if (i % 40 === 0) process.stdout.write(d + ' '); });
const per = i => Math.min(NP - 1, Math.floor(i * NP / days.length));
const topHit = (pm, idx, f) => { const a = idx.map(j => ({ pm: pm[j], y: b[j][1], key: days[b[j][0]] + b[j][3] })); return avg(a.sort((x, y) => y.pm - x.pm || (x.key < y.key ? -1 : 1)).slice(0, Math.round(a.length * f)).map(x => x.y)); };
function compare(name, dayOk) { const rows = [], V = grid[name], B = grid.base;
  for (const t of dayOk ? ['sel'] : [...Array(NP).keys(), 'all']) { const ok = i => t === 'sel' ? dayOk(days[i]) : t === 'all' || per(i) === t, gi = [], bi = []; g.forEach((x, j) => { if (ok(x[0])) gi.push(j); }); b.forEach((x, j) => { if (ok(x[0])) bi.push(j); });
    const br = P => avg(gi.map(j => (P[j] - g[j][1]) ** 2)), ll = P => -avg(gi.map(j => Math.log(Math.max(1e-6, g[j][1] ? P[j] : 1 - P[j])))), ds = days.filter((d, i) => ok(i));
    rows.push({ period: t, from: ds[0], to: ds[ds.length - 1], legs: gi.length, brierBase: r5(br(B)), brier: r5(br(V)), logBase: r5(ll(B)), log: r5(ll(V)), saidBase: r3(avg(gi.map(j => B[j]))), said: r3(avg(gi.map(j => V[j]))), hit: r3(avg(gi.map(j => g[j][1]))),
      best20Base: r3(topHit(board.base, bi, 0.2)), best20: r3(topHit(board[name], bi, 0.2)) }); }
  return rows; }
const R = { id: ID, ran: new Date().toISOString().slice(0, 10), updated: new Date().toISOString(), from: days[0], to: days[days.length - 1], days: days.length, legs: g.length, boardLegs: b.length,
  rule: 'kept = both errors lower than the model as it runs in every one of 6 periods and best 20% of board legs not worse by more than 0.5 pt in any period', fixed: { minGames: MINN, lo: LO, hi: HI, versions: VERS }, rows: [] };
for (const v of Object.keys(VERS)) { const P = compare(v), six = P.slice(0, NP), pass = { brierLower: six.filter(p => p.brier < p.brierBase).length, logLower: six.filter(p => p.log < p.logBase).length, best20NotWorse: six.filter(p => p.best20 >= p.best20Base - 0.005).length };
  const kept = pass.brierLower === NP && pass.logLower === NP && pass.best20NotWorse === NP, A = P[NP];
  console.log(`\n${v}: error lower in ${pass.brierLower}/${NP} (squared) ${pass.logLower}/${NP} (log) | best-20% not worse in ${pass.best20NotWorse}/${NP} | all: ${A.brierBase} -> ${A.brier}, best 20% ${A.best20Base} -> ${A.best20} | ${kept ? 'KEPT' : 'not kept'}`);
  R.rows.push({ name: v, w: VERS[v].w, s: VERS[v].s, betterPeriods: Math.min(pass.brierLower, pass.logLower), of: NP, errBase: A.brierBase, err: A.brier, best20Base: A.best20Base, best20: A.best20, kept, pass, periods: P }); }
R.passed = R.rows.some(r => r.kept);
// does the recent level carry over? day level (PRA got / forecast) against the level of the 7 days before, days with 60+ player-games and a usable window
{ const a = lvDay.filter(x => x.n >= 60 && x.prior !== 1), w = a.map(x => x.n), sw = w.reduce((s, x) => s + x, 0), mx = a.reduce((s, x, i) => s + w[i] * Math.log(x.prior), 0) / sw, my = a.reduce((s, x, i) => s + w[i] * Math.log(x.day), 0) / sw;
  let sxy = 0, sxx = 0, syy = 0; a.forEach((x, i) => { const dx = Math.log(x.prior) - mx, dy = Math.log(x.day) - my; sxy += w[i] * dx * dy; sxx += w[i] * dx * dx; syy += w[i] * dy * dy; });
  const hi = a.filter(x => x.prior >= 1.01), lo = a.filter(x => x.prior <= 0.99), wr = L => r3(L.reduce((s, x) => s + x.n * x.day, 0) / (L.reduce((s, x) => s + x.n, 0) || 1));
  R.carry = { days: a.length, slope: r3(sxy / sxx), corr: r3(sxy / Math.sqrt(sxx * syy)), sdPrior: r3(Math.sqrt(sxx / sw)), sdDay: r3(Math.sqrt(syy / sw)), after: { high: { days: hi.length, next: wr(hi) }, low: { days: lo.length, next: wr(lo) }, mid: { days: a.length - hi.length - lo.length, next: wr(a.filter(x => x.prior > 0.99 && x.prior < 1.01)) } } };
  console.log('\ncarry-over (PRA, by day):', JSON.stringify(R.carry)); }
// the alarm days, an example only
{ const ok = d => d >= '2026-12-25' && d <= '2026-12-30'; R.alarm = { from: '2026-12-25', to: '2026-12-30', level: lvDay.filter(x => ok(x.d)).map(x => ({ d: x.d, got: r3(x.day), L7: r3(x.lv.L7.pra), L14: r3(x.lv.L14.pra) })), rows: Object.keys(VERS).map(v => ({ name: v, ...compare(v, ok)[0] })) };
  for (const r of R.alarm.rows) console.log('Dec 25-30', r.name, 'said', r.saidBase, '->', r.said, 'hit', r.hit, '| error', r.brierBase, '->', r.brier); console.log(JSON.stringify(R.alarm.level)); }
// listed or not: all price days, and the alarm days apart
{ const ds = Object.keys(LG).sort(), sum = (L, G) => { const a = L.reduce((t, d) => [t[0] + LG[d][G][0], t[1] + LG[d][G][1], t[2] + LG[d][G][2]], [0, 0, 0]); return { lines: a[0], said: r3(a[1] / (a[0] || 1)), hit: r3(a[2] / (a[0] || 1)), diff: r3((a[1] - a[2]) / (a[0] || 1)) }; };
  const blk = L => ({ days: L.length, from: L[0] || null, to: L[L.length - 1] || null, A: sum(L, 'A'), B: sum(L, 'B'), C: sum(L, 'C') }), al = ds.filter(d => d >= '2026-12-25' && d <= '2026-12-30'), bf = ds.filter(d => d < '2026-12-25'), af = ds.filter(d => d > '2026-12-30');
  R.listed = { all: blk(ds), before: blk(bf), alarm: blk(al), after: blk(af), cHighDays: ds.filter(d => LG[d].C[0] >= 50 && LG[d].C[1] > LG[d].C[2]).length, cDays: ds.filter(d => LG[d].C[0] >= 50).length };
  for (const [nm, B] of [['before Dec 25', R.listed.before], ['Dec 25-30', R.listed.alarm], ['after', R.listed.after]]) console.log('listed or not,', nm, B.days, 'days | A', JSON.stringify(B.A), '| B', JSON.stringify(B.B), '| C', JSON.stringify(B.C)); console.log('C (not listed): model too high on', R.listed.cHighDays, 'of', R.listed.cDays, 'days'); }
R.note = 'Past test of a "recent league level" correction for the player model. Nothing in the model was changed.';
if (!process.env.NOSAVE) fs.writeFileSync(new URL('../../data/sports/prob_level_test.json', import.meta.url), JSON.stringify(R, null, 1) + '\n');
console.log('\npassed:', R.passed);
