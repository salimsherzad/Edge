// KALSHI LAB, step 3: try every combination in the rule language. Honest scoring:
// split the history into 5 equal periods; a rule only counts if it makes money after fees in at least 4 of 5 periods, overall,
// AND on the newest 25% of days (which it is ranked on last). With ~23,000 tries some winners are luck, so a survivor only becomes a
// CANDIDATE; candidates are frozen in candidates.json and must then win on days AFTER they were frozen (forward.mjs) before any demo use.
import fs from 'fs'; import { SIDES, FILTS, MINS, sim, stat, name } from './rules.mjs';
const D = new URL('./data/', import.meta.url).pathname, R = JSON.parse(fs.readFileSync(D + 'feats.json')).sort((a, b) => a.t - b.t);
const P = [0, 1, 2, 3, 4].map(k => R[Math.floor(k * R.length / 5)].t).concat(Infinity), recent = R[Math.floor(R.length * 0.75)].t, days = (R.at(-1).t - R[0].t) / 86400;
const res = [];
for (const side of Object.keys(SIDES)) for (const filt of Object.keys(FILTS)) for (const mins of Object.keys(MINS)) for (const [minP, maxP] of [[0.03, 0.45], [0.3, 0.6], [0.5, 0.8], [0.75, 0.95], [0.03, 0.95]]) for (const edge of [-1, 0, 0.05, 0.1]) for (const co of [0, 0.85, 0.9]) {
  const u = { side, filt, mins, minP, maxP, edge, co }, xs = sim(R, u); if (xs.length < 100) continue;
  const per = [0, 1, 2, 3, 4].map(k => stat(xs.filter(x => x.t >= P[k] && x.t < P[k + 1]))), all = stat(xs), rec = stat(xs.filter(x => x.t >= recent));
  res.push({ u, name: name(u), all, rec, per, wins: per.filter(p => p.n >= 10 && p.avg > 0).length, perDay: +(xs.length / days).toFixed(1) }); }
const pass = res.filter(x => x.wins >= 4 && x.all.avg > 0 && x.rec.avg > 0).sort((a, b) => b.all.avg * Math.sqrt(b.all.n) - a.all.avg * Math.sqrt(a.all.n));
const out = { run: new Date().toISOString(), days: +days.toFixed(0), markets: R.length, tried: res.length, passed: pass.length, top: pass.slice(0, 25) };
fs.writeFileSync(new URL('./last_search.json', import.meta.url), JSON.stringify(out, null, 1));
console.log(`tried ${res.length} rules on ${R.length} markets (${days.toFixed(0)} days) | won in 4+ of 5 periods, overall and recently: ${pass.length}`);
for (const x of pass.slice(0, 15)) console.log(x.name.padEnd(80), `| ${(x.all.avg * 100).toFixed(1)}c/bet ${x.all.n} bets ${x.perDay}/day | periods ${x.per.map(p => (p.avg * 100).toFixed(1)).join(' ')}`);
