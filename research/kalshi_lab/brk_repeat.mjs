// BRK "same broken zone again, against the 15-min trend" test (Ultron, Dec 21; idea = Dec 21 market watch on the team board).
// RULE, fixed before the run: skip a zone-break bet when (1) BRK already bet the same side on an overlapping broken zone in the last
// 2 hours AND (2) the 15-min trend is against the bet. Bets, asks, fees and grades = brk_replay.mjs itself (its code is loaded, not copied).
// PASS BAR, fixed before the run: better total in all 3 thirds AND better than 90% of same-count random skips of break bets.
// Run: node research/kalshi_lab/fetch.mjs && node research/kalshi_lab/brk_repeat.mjs   -> research/kalshi_lab/brk_repeat_results.json
import fs from 'fs'; import vm from 'node:vm'; import zlib from 'zlib';
const HERE = new URL('./', import.meta.url);
let src = fs.readFileSync(new URL('brk_replay.mjs', HERE), 'utf8');
const cut = src.indexOf('const nDays = days.size'); if (cut < 0) throw new Error('brk_replay.mjs changed: no nDays line');
src = src.slice(0, cut).replace(/^import .*$/gm, '').replaceAll('import.meta.url', '__url');
const rep = (a, b) => { if (!src.includes(a)) throw new Error('brk_replay.mjs changed, not found: ' + a); src = src.replaceAll(a, b); };
rep('brk = 9; break; } brk = -1; }', 'brk = 9; break; } brk = -1; bz.push(z); }'); rep('brk = 9; break; } brk = 1; }', 'brk = 9; break; } brk = 1; bz.push(z); }');
rep('let brk = 0; const r0', 'const bz = []; let brk = 0; const r0'); rep('return { gr, brk, nOk,', 'return { bz: bz.map(z => [z.bot, z.top]), gr, brk, nOk,'); rep('return { tag, tk: m.t,', 'return { tag, bz: r.bz, trend: r.ck.trend, tk: m.t,');
const { bets, days } = new Function('fs', 'vm', 'zlib', '__url', src + '\nreturn { bets, days };')(fs, vm, zlib, new URL('brk_replay.mjs', HERE).href);
const A = bets.filter(b => b.tag === 'brk').sort((a, b) => a.t - b.t), sum = a => a.reduce((x, b) => x + b.pnl, 0);
const over = (p, q) => p.some(([a, b]) => q.some(([c, d]) => a <= d && c <= b));
let hist = []; const nth = new Map(), skip = new Set();
for (const b of A) { if (!b.brk) continue; hist = hist.filter(h => b.t - h.t <= 7200); const n = 1 + hist.filter(h => h.side === b.side && over(h.bz, b.bz)).length; nth.set(b, n); if (n >= 2 && !b.trend) { skip.add(b); continue; } hist.push(b); }
const ts = [...days].sort(), c1 = ts[Math.floor(ts.length / 3)], c2 = ts[Math.floor(2 * ts.length / 3)], thr = a => [a.filter(b => b.day < c1), a.filter(b => b.day >= c1 && b.day < c2), a.filter(b => b.day >= c2)];
const st = a => ({ bets: a.length, winPct: +(100 * a.filter(b => b.win).length / (a.length || 1)).toFixed(1), avgPrice: +(100 * a.reduce((x, b) => x + b.ask, 0) / (a.length || 1)).toFixed(1), centsPerContract: +(a.reduce((x, b) => x + b.c, 0) / (a.length || 1)).toFixed(2), flat10: +sum(a).toFixed(2), thirds: thr(a).map(x => +(x.reduce((q, b) => q + b.c, 0) / (x.length || 1)).toFixed(2)) });
const keep = A.filter(b => !skip.has(b)), pool = A.filter(b => b.brk); let sd = 17, beat = 0; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
const gain = -sum([...skip]); for (let i = 0; i < 2000; i++) { const p = [...pool]; let s = 0; for (let k = 0; k < skip.size; k++) { const j = k + Math.floor(rnd() * (p.length - k)); [p[k], p[j]] = [p[j], p[k]]; s -= p[k].pnl; } if (gain > s) beat++; }
const g3 = thr([...skip]).map(a => +(-sum(a)).toFixed(2)), B = f => st(pool.filter(f));
const out = { from: ts[0], to: ts.at(-1), current: st(A), withRule: st(keep), skipped: st([...skip]), gainByThird: g3, beatsRandomPct: beat / 20, pass: g3.every(x => x > 0) && beat / 20 >= 90,
  split: { first: B(b => nth.get(b) === 1), firstAgainstTrend: B(b => nth.get(b) === 1 && !b.trend), second: B(b => nth.get(b) === 2), thirdPlus: B(b => nth.get(b) >= 3), repeatWithTrend: B(b => nth.get(b) >= 2 && b.trend) } };
fs.writeFileSync(new URL('brk_repeat_results.json', HERE), JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
