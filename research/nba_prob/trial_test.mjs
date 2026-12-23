// NEW-DAYS TRIAL: WHAT WOULD THE RULE HAVE DONE IN THE PAST? (Target T1, v13.04, Dec 23)
// Run: node research/nba_prob/trial_test.mjs   (about 15 minutes on 2 cores; REUSE=1 reads the saved runs again)   Output: research/nba_prob/trial_results.json
// The rule in scripts/prob_trial_lib.mjs (RULE, check, verdict) was written BEFORE this file was run. This replay does not tune it; it shows
// what it does: every one of the model's 14 extra inputs is walked forward next to the model as it runs (same code as inputs_test.mjs: fitted
// on earlier games only, refit every 7 days, Dec 1 2025 -> now), each day's lines are scored for both, and a trial is started on EVERY
// possible day. For each input: how many of those trials would have switched it on (at which checkpoint) and how many dropped it.
// Reading: inputs the past test calls useless (better in 0-2 of 6 periods) show how often plain luck gets through the rule; the inputs
// that are better in 5-6 of 6 periods show how often a small real gain gets through. Starts overlap, so the shares are a guide, not a count
// of separate trials. Limits: the replay refits weekly (live: every run) and takes lines near his season level (live: near the model's number).
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { XTRA, XNAME } from '../../scripts/prob_model.mjs';
import { RULE, verdict, check } from '../../scripts/prob_trial_lib.mjs';
const TMP = path.join(os.tmpdir(), 'edge_inputs_test'), IT = fileURLToPath(new URL('./inputs_test.mjs', import.meta.url));
const runV = name => new Promise((ok, no) => { const c = spawn(process.execPath, [IT], { env: { ...process.env, VARIANT: name, BASE: '' }, stdio: 'inherit' }); c.on('exit', code => code ? no(new Error(name + ' failed')) : ok()); });
async function pool(names, n = Math.max(1, Math.min(4, os.cpus().length))) { const q = names.slice(); await Promise.all(Array.from({ length: n }, async () => { while (q.length) { const v = q.shift(); await runV(v); process.stdout.write(v + ' done. '); } })); }
const load = name => JSON.parse(fs.readFileSync(path.join(TMP, name + '.json')));
if (!process.env.REUSE) await pool(['base', ...XTRA]);
const B = load('base'), { days, g } = B.meta, lg = (p, y) => -Math.log(Math.max(1e-6, y ? p : 1 - p)), last = RULE.checkAt[RULE.checkAt.length - 1];
const R = { ran: new Date().toISOString().slice(0, 10), from: days[0], to: days[days.length - 1], days: days.length, lines: g.length, rule: RULE, starts: days.length - last + 1, rows: [] };
for (const name of XTRA) { const V = load(name); if (V.grid.length !== B.grid.length) throw new Error('lines differ: ' + name);
  const D = days.map(() => ({ n: 0, sqB: 0, sqC: 0, lgB: 0, lgC: 0 })); g.forEach(([i, y], j) => { const d = D[i]; d.n++; d.sqB += (B.grid[j] - y) ** 2; d.sqC += (V.grid[j] - y) ** 2; d.lgB += lg(B.grid[j], y); d.lgC += lg(V.grid[j], y); });
  const whole = check(D), at = Object.fromEntries(RULE.checkAt.map(c => [c, 0])); let on = 0, dropped = 0;
  for (let s = 0; s + last <= days.length; s++) { const v = verdict({ days: Object.fromEntries(D.slice(s, s + last).map((d, i) => [String(1000 + i), d])) }); if (v.status === 'on') { on++; at[v.at]++; } else dropped++; }
  // periods as in the past test (6 equal parts): in how many is the squared AND log error lower
  const NP = 6, per = [...Array(NP).keys()].filter(t => { const a = D.filter((d, i) => Math.min(NP - 1, Math.floor(i * NP / days.length)) === t).reduce((x, d) => [x[0] + d.sqB - d.sqC, x[1] + d.lgB - d.lgC], [0, 0]); return a[0] > 0 && a[1] > 0; }).length;
  R.rows.push({ name, label: XNAME[name], pastPeriods: per, errBase: whole.sqB, err: whole.sqC, tAllDays: whole.t, betterDays: whole.betterDays, trials: on + dropped, switchedOn: on, share: +(on / (on + dropped)).toFixed(3), at });
  console.log(`${name.padEnd(7)} past ${per}/6 | whole season t ${whole.t} | trials switched on ${on} of ${on + dropped} (${(100 * on / (on + dropped)).toFixed(0)}%) at ${JSON.stringify(at)}`); }
const weak = R.rows.filter(r => r.pastPeriods <= 2), strong = R.rows.filter(r => r.pastPeriods >= 5), sh = a => a.length ? +(a.reduce((s, r) => s + r.switchedOn, 0) / a.reduce((s, r) => s + r.trials, 0)).toFixed(3) : null;
R.luck = { inputs: weak.map(r => r.name), share: sh(weak) }; R.real = { inputs: strong.map(r => r.name), share: sh(strong) };
console.log('\nuseless inputs (0-2 of 6 periods) switched on in', R.luck.share, 'of trials | 5-6 of 6 inputs in', R.real.share);
if (!process.env.NOSAVE) fs.writeFileSync(new URL('./trial_results.json', import.meta.url), JSON.stringify(R, null, 1) + '\n');
