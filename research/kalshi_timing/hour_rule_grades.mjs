// KALSHI FAVORS, 1-HOUR (v11.69, Salim Dec 9): same idea as the 15-min box on the hour. Line = the app's 1-hour line (engine.js windowFc:
// the average of the last 1-min candle before the hour, else the hour's open); result = close at the end of the hour vs the line.
// Candidate designs = 3 five-minute segments + a decision time (minutes LEFT in the hour). Segment side/grade = engine.js minuteShare (time
// share inside each 1-min candle from its open/high/low/close path) summed over its 5 minutes, ktSeg; the call = ktCall-style:
// A = 3/3 agree, all A, price on that side at the decision; B = 3/3 + same side, not all A; C = 3/3, other side; 2/3 = lean.
// Usage: node hour_rule_grades.mjs <btc1m.json: [[t,o,h,l,c],...]>
import fs from 'fs'; import { createRequire } from 'module'; const E = createRequire(import.meta.url)('../../engine.js');
const B = JSON.parse(fs.readFileSync(process.argv[2])), at = new Map(B.map(r => [r[0], r]));
const DESIGNS = [['55-50 / 45-40 / 35-30, decide 30 left', [55, 45, 35], 30], ['55-50 / 45-40 / 35-30, decide 20 left', [55, 45, 35], 20], ['50-45 / 40-35 / 30-25, decide 20 left', [50, 40, 30], 20],
  ['45-40 / 35-30 / 25-20, decide 20 left', [45, 35, 25], 20], ['45-40 / 35-30 / 25-20, decide 15 left', [45, 35, 25], 15], ['40-35 / 30-25 / 20-15, decide 15 left', [40, 30, 20], 15], ['50-45 / 35-30 / 20-15, decide 15 left', [50, 35, 20], 15]];
const hours = []; for (const r of B) { const h0 = r[0]; if (h0 % 3600) continue; const m = []; let ok = true; for (let i = 0; i < 60; i++) { const x = at.get(h0 + 60 * i); if (!x) { ok = false; break; } m.push(x); } const pv = at.get(h0 - 60); if (!ok) continue;
  const line = pv ? (pv[1] + pv[2] + pv[3] + pv[4]) / 4 : m[0][1], res = m[59][4] >= line ? 1 : -1; if (m[59][4] === line) continue; hours.push({ h0, m, line, res }); }
const mid = hours[Math.floor(hours.length / 2)].h0; const OUT = {};
for (const [nm, segs, dec] of DESIGNS) { const rows = [];
  for (const H of hours) { const S = segs.map(L => { let u = 0, dist = 0, last = null; for (let i = 60 - L; i < 65 - L; i++) { const x = H.m[i], q = E.minuteShare(x[1], x[2], x[3], x[4], H.line); u += q.up; dist += q.dist; last = q.last; } return E.ktSeg(u, 5 - u, dist, last, H.line); });
    const pre = E.ktCall(S, true), pDec = H.m[60 - dec - 1][4], same = (pDec >= H.line ? 1 : -1) === pre.d, kc = E.ktCall(S, same); rows.push({ t: H.h0, ...kc, same, won: kc.d === H.res }); }
  const stat = f => { const a = rows.filter(f), h1 = a.filter(x => x.t < mid), h2 = a.filter(x => x.t >= mid), r = x => x.length ? +(100 * x.filter(y => y.won).length / x.length).toFixed(1) : null; return { n: a.length, share: +(100 * a.length / rows.length).toFixed(0), win: r(a), h1: r(h1), h2: r(h2) }; };
  OUT[nm] = { all: stat(() => true), agree3: stat(x => x.agree === 3), agree2: stat(x => x.agree === 2), A: stat(x => x.grade === 'A'), B: stat(x => x.grade === 'B'), C: stat(x => x.grade === 'C'), lean: stat(x => x.agree === 2 && x.same), leanOther: stat(x => x.agree === 2 && !x.same) }; }
console.log(`${hours.length} hours, ${new Date(hours[0].h0 * 1000).toISOString().slice(0, 10)} to ${new Date(hours.at(-1).h0 * 1000).toISOString().slice(0, 10)}`);
const f = s => s.n ? `${String(s.win).padStart(5)}% (${String(s.share).padStart(2)}%) ${s.h1}/${s.h2}` : '-';
for (const [nm, o] of Object.entries(OUT)) console.log(nm.padEnd(40), '| 3/3', f(o.agree3), '| 2/3', f(o.agree2), '| A', f(o.A), '| B', f(o.B), '| C', f(o.C), '| lean', f(o.lean), '| lean other', f(o.leanOther));
fs.writeFileSync(new URL('./hour_rule_grades_result.json', import.meta.url), JSON.stringify({ run: new Date().toISOString(), hours: hours.length, designs: OUT }, null, 1));
