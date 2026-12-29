// NEW-DAYS TRIAL FOR A MODEL INPUT (Target T1, v13.04, Dec 23).
// Why: the nightly past test (research/nba_prob/inputs_test.mjs) tests 16 inputs again every night and the engine switched an input on
// the first night the file said "passed". 'last1' (last game vs his level) was better in 5 of 6 periods for 8 nights in a row and reached
// 6 of 6 on Dec 22 only because the period borders move by one day every night. Testing many inputs many times until one passes is luck
// hunting, and an input that sits on the line would switch on and off from night to night. So a past-test pass now only STARTS A TRIAL:
//   1. the input is frozen as a candidate (its id never changes, later past tests do not stop or restart it);
//   2. every day, before the games, the robot saves the live model's numbers AND the numbers with the candidate on, for the same players;
//   3. after the games both are graded on the same lines; the input is switched on only when the fixed RULE below is met on new days;
//   4. no pass by the last checkpoint = dropped for good (a new idea needs a new id).
// The live chances stay on the model as it was until then. Pure functions here (selftest runs them); the runner is scripts/prob_trial.mjs.
import { recal, chance, kOf, KEYS, LINES } from './prob_model.mjs';

// FIXED before any new day was seen. Do not change after looking at a trial (a new number = a new rule, every record from zero).
// checkAt: the only day counts at which a verdict is taken (few looks = little luck). Each check uses the trial's first N graded days.
// At a check ALL must hold: 20,000+ graded lines; squared AND log error lower than the live model overall and in both halves of the days;
// squared error lower on 60%+ of the days; and the day-by-day gain is 2+ luck units above zero (one day = one unit: lines of one night move together).
export const RULE = { checkAt: [10, 20, 30, 45, 60], minLines: 20000, dayShare: 0.6, t: 2 };
export const idOf = names => [...new Set(names)].sort().join('+');
// Dec 29 (v13.54): up to MAXRUN trials run SIDE BY SIDE, each one = the live model + that one candidate, graded on the same lines as the live
// model. Before, a second input had to wait until the first trial ended (up to 60 game days: 'last1' is on day 5 and behind, so the next
// input that passed would have waited until March). The bar (RULE) is the same for every trial and did not change; only the queue did.
export const MAXRUN = 3;
export const runningAll = T => Object.values((T && T.trials) || {}).filter(x => x.status === 'trial');
export const running = T => runningAll(T)[0] || null;
// the saved numbers of one day: a list, one entry per trial (files written before Dec 29 hold one entry, not a list)
export const dayList = X => !X ? [] : Array.isArray(X) ? X : [X];
// inputs the live engine uses: only the ones whose trial ended 'on'
export const onList = T => [...new Set(Object.values((T && T.trials) || {}).filter(x => x.status === 'on').flatMap(x => x.inputs))];

// Start ONE trial (call again for the next): for a candidate that passed the past test ALONE (row.kept, and ahead of the board rule in every
// period when the file says so: row.ahead), that was never tried before (same id = never again), while fewer than MAXRUN are running.
// Files without row.kept (before Dec 23) fall back to the old combined list (INP.switchOn when INP.passed).
// INP = data/sports/prob_inputs.json. known = the model's input names. Returns the new trial or null.
export function startTrial(T, INP, today, known) { T.trials = T.trials || {}; if (runningAll(T).length >= MAXRUN || !INP) return null; const on = onList(T), rows = (INP.rows || []).filter(r => r.name !== 'all');
  const sets = rows.some(r => 'kept' in r) ? rows.filter(r => r.kept && (r.ahead === true || (r.ahead == null && INP.passed))).map(r => ({ inputs: Array.isArray(r.inputs) ? r.inputs : [r.name], rows: [r] }))
    : INP.passed && Array.isArray(INP.switchOn) ? [{ inputs: INP.switchOn, rows: rows.filter(r => INP.switchOn.includes(r.name)) }] : [];
  for (const c of sets) { if (c.inputs.some(n => !known.includes(n))) continue; const inputs = [...new Set(c.inputs)].filter(n => !on.includes(n)).sort(); if (!inputs.length) continue; const id = idOf(inputs); if (T.trials[id]) continue;
    return T.trials[id] = { id, inputs, status: 'trial', since: today, pastTest: { ran: INP.ran || null, days: INP.days || null, rows: c.rows.map(r => ({ name: r.name, label: r.label, betterPeriods: r.betterPeriods, of: r.of, errBase: r.errBase, err: r.err })) }, days: {} }; }
  return null; }

// Grade one saved day. day = { base: { k, cal }, cand: { k, cal }, players: [{ p, b: {stat: mu}, c: {stat: mu}, dvB?, dvC? }] }.
// valOf(player, stat) = what he really did (null = did not play). The same lines for both: the ones near the LIVE model's number.
export function gradeDay(day, valOf) { const r = { n: 0, pl: 0, sqB: 0, sqC: 0, lgB: 0, lgC: 0 }, lg = (p, y) => -Math.log(Math.max(1e-6, y ? p : 1 - p));
  for (const pl of day.players) { let any = false; for (const k of KEYS) { const y = valOf(pl.p, k); if (y == null) continue; const mb = pl.b[k], mc = pl.c[k]; if (!(mb > 0) || !(mc > 0)) continue;
      for (const ln of LINES[k]) { if (ln < 0.35 * mb || ln > 1.9 * mb) continue; const hit = y >= ln ? 1 : 0;
        const pb = recal(day.base.cal[k], chance(mb, kOf(day.base.k[k], mb, pl.dvB && pl.dvB[k]), ln)), pc = recal(day.cand.cal[k], chance(mc, kOf(day.cand.k[k], mc, pl.dvC && pl.dvC[k]), ln));
        r.n++; r.sqB += (pb - hit) ** 2; r.sqC += (pc - hit) ** 2; r.lgB += lg(pb, hit); r.lgC += lg(pc, hit); any = true; } }
    if (any) r.pl++; }
  for (const k of ['sqB', 'sqC', 'lgB', 'lgC']) r[k] = +r[k].toFixed(4); return r; }

const add = ds => ds.reduce((a, d) => ({ n: a.n + d.n, sqB: a.sqB + d.sqB, sqC: a.sqC + d.sqC, lgB: a.lgB + d.lgB, lgC: a.lgC + d.lgC }), { n: 0, sqB: 0, sqC: 0, lgB: 0, lgC: 0 });
const lower = s => s.n > 0 && s.sqC < s.sqB && s.lgC < s.lgB;
// one check on a list of graded days (oldest first)
export function check(ds) { const all = add(ds), h = ds.length >> 1, gain = ds.filter(d => d.n > 0).map(d => (d.sqB - d.sqC) / d.n), m = gain.reduce((a, b) => a + b, 0) / (gain.length || 1);
  const sd = Math.sqrt(gain.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, gain.length - 1)), t = sd > 0 ? m / (sd / Math.sqrt(gain.length)) : 0, better = gain.filter(x => x > 0).length;
  const c = { lines: all.n >= RULE.minLines, forecast: lower(all), halves: h > 0 && lower(add(ds.slice(0, h))) && lower(add(ds.slice(h))), days: gain.length > 0 && better / gain.length >= RULE.dayShare, luck: t >= RULE.t };
  return { days: ds.length, lines: all.n, sqB: all.n ? +(all.sqB / all.n).toFixed(5) : null, sqC: all.n ? +(all.sqC / all.n).toFixed(5) : null, lgB: all.n ? +(all.lgB / all.n).toFixed(5) : null, lgC: all.n ? +(all.lgC / all.n).toFixed(5) : null,
    betterDays: better, t: +t.toFixed(2), checks: c, passed: Object.values(c).every(Boolean) }; }
// The verdict is a pure function of the graded days: the first checkpoint that passes switches it on; none by the last one = dropped.
export function verdict(trial) { const ds = Object.keys(trial.days || {}).sort().map(d => trial.days[d]), n = ds.length, last = RULE.checkAt[RULE.checkAt.length - 1];
  for (const c of RULE.checkAt) { if (c > n) break; const r = check(ds.slice(0, c)); if (r.passed) return { status: 'on', at: c, now: r, next: null }; }
  const now = n ? check(ds.slice(0, Math.min(n, last))) : null; if (n >= last) return { status: 'dropped', at: last, now, next: null };
  return { status: 'trial', at: null, now, next: RULE.checkAt.find(c => c > n) }; }

// short version for the app (plain words are built there)
export function summary(T) { const list = Object.values((T && T.trials) || {}).sort((a, b) => (a.since < b.since ? 1 : -1)); return list.map(x => { const v = x.verdict || verdict(x);
  return { id: x.id, inputs: x.inputs, labels: (x.pastTest && x.pastTest.rows || []).map(r => r.label), status: x.status, since: x.since, ended: x.ended || null, pastRan: x.pastTest && x.pastTest.ran, days: Object.keys(x.days || {}).length, next: v.next, at: v.at, now: v.now }; }); }
