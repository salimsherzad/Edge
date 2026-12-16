// FAR-FROM-THE-LINE TEST (Salim's rule, Dec 16): "if the sportsbook's line is 20 points, say YES to 10; if its line is 5 assists, say NO to 10".
// Question: how often do such legs really hit, by how far the target sits from the player's expected number?
// Past sportsbook lines are not saved anywhere, so the stand-in for "the book's line" is the robot's own expected number for that player
// that night (fitted ONLY on games before that day, walk-forward, refit every 7 days), which is what a book line is: a middle number.
// Targets are Kalshi's grid. For each player (18+ expected minutes) and stat: YES = the highest target at or below A x expected,
// NO = the lowest target at or above B x expected. Graded from the box scores. Run: node research/nba_prob/far_line_test.mjs
import fs from 'node:fs';
import { buildSamples, fit, predict } from '../../scripts/prob_model.mjs';
import { allRows, gameOdds } from '../../scripts/prob_rows.mjs';
const START = process.env.START || '2025-12-01', REFIT = 7, NP = 6;
const GRID = { pts: [5, 10, 15, 20, 25, 30, 35, 40, 45, 50], reb: [2, 4, 6, 8, 10, 12, 14, 16, 18, 20], ast: [2, 4, 6, 8, 10, 12, 14, 16], pra: [10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70], tpm: [1, 2, 3, 4, 5, 6, 7, 8] };
const AS = [0.25, 0.33, 0.4, 0.5, 0.6, 0.7, 0.8], BS = [1.4, 1.6, 1.8, 2, 2.5, 3, 4];
const rows = allRows(), { samples } = buildSamples(rows, gameOdds()), rowOf = new Map(); for (const r of rows) rowOf.set(r.d + '|' + r.p, r);
const byDay = new Map(); for (const s of samples) { if (!byDay.has(s.d)) byDay.set(s.d, []); byDay.get(s.d).push(s); }
const days = [...byDay.keys()].sort().filter(d => d >= START), per = i => Math.min(NP - 1, Math.floor(i * NP / days.length));
const T = {}, add = (k, hit) => { const a = T[k] ||= [0, 0]; a[0]++; a[1] += hit; }, yv = (y, k) => k === 'pra' ? y.pts + y.reb + y.ast : y[k];
const C = {}; // combo sims: key -> [pairs, all hit, legs, pairs with 25+]
let M, at = -1e9;
days.forEach((d, i) => { if (i - at >= REFIT) { M = fit(samples.filter(s => s.d < d)); at = i; }
  const gm = new Map(); for (const s of byDay.get(d)) { const r = rowOf.get(d + '|' + s.p); if (!r || !(s.em >= 18)) continue; if (!gm.has(r.g)) gm.set(r.g, []); gm.get(r.g).push(s); }
  const games = [...gm.keys()].sort().map(id => { const legs = []; for (const s of gm.get(id)) { const pr = predict(M, s);
      for (const k of Object.keys(GRID)) { if (!pr[k]) continue; const mu = pr[k].mu, got = yv(s.y, k);
        for (const a of AS) { const L = [...GRID[k]].reverse().find(x => x <= a * mu); if (L == null) continue; const hit = got >= L ? 1 : 0; add(`YES ${a} all`, hit); add(`YES ${a} ${k}`, hit); add(`YES ${a} p${per(i)}`, hit); legs.push({ side: 'yes', r: a, k, hit }); }
        for (const b of BS) { const L = GRID[k].find(x => x >= b * mu); if (L == null) continue; const hit = got < L ? 1 : 0; add(`NO  ${b} all`, hit); add(`NO  ${b} ${k}`, hit); add(`NO  ${b} p${per(i)}`, hit); legs.push({ side: 'no', r: b, k, hit }); } } }
    return legs; });
  for (let j = 0; j < games.length; j += 2) { const pool = games.slice(j, j + 2).flat();
    for (const [nm, f] of [['YES<=0.5 + NO>=2', l => (l.side === 'yes' && l.r === 0.5) || (l.side === 'no' && l.r === 2)], ['YES<=0.6 + NO>=1.8', l => (l.side === 'yes' && l.r === 0.6) || (l.side === 'no' && l.r === 1.8)], ['YES<=0.5 + NO>=2.5', l => (l.side === 'yes' && l.r === 0.5) || (l.side === 'no' && l.r === 2.5)], ['YES<=0.4 + NO>=2.5', l => (l.side === 'yes' && l.r === 0.4) || (l.side === 'no' && l.r === 2.5)]]) {
      const L = pool.filter(f); if (L.length < 2) continue; const c = C[nm] ||= { pairs: 0, legs: 0, big: 0, all: 0, miss1: 0, p: Array.from({ length: NP }, () => [0, 0]) }; c.pairs++; c.legs += L.length; if (L.length >= 25) c.big++; const miss = L.filter(l => !l.hit).length; if (!miss) c.all++; if (miss === 1) c.miss1++; c.p[per(i)][0]++; c.p[per(i)][1] += miss ? 0 : 1; } } });
const pct = a => a && a[0] ? (100 * a[1] / a[0]).toFixed(1) + '%' : '  -  ';
console.log(`far-line test: ${days.length} game days ${days[0]} .. ${days.at(-1)}\n`);
const out = { updated: new Date().toISOString(), from: days[0], to: days.at(-1), days: days.length, yes: {}, no: {}, combos: {} };
for (const a of AS) { const k = `YES ${a}`; out.yes[a] = { n: T[k + ' all'][0], hit: +(T[k + ' all'][1] / T[k + ' all'][0]).toFixed(4), stats: Object.fromEntries(Object.keys(GRID).map(s => [s, T[`${k} ${s}`] ? +(T[`${k} ${s}`][1] / T[`${k} ${s}`][0]).toFixed(4) : null])) };
  console.log(`YES target <= ${a} x expected: n ${T[k + ' all'][0]}  hit ${pct(T[k + ' all'])}  | ${Object.keys(GRID).map(s => s + ' ' + pct(T[`${k} ${s}`]) + ' (' + (T[`${k} ${s}`] || [0])[0] + ')').join('  ')} | periods ${[...Array(NP).keys()].map(p => pct(T[`${k} p${p}`])).join(' / ')}`); }
for (const b of BS) { const k = `NO  ${b}`; out.no[b] = { n: T[k + ' all'][0], hit: +(T[k + ' all'][1] / T[k + ' all'][0]).toFixed(4), stats: Object.fromEntries(Object.keys(GRID).map(s => [s, T[`${k} ${s}`] ? +(T[`${k} ${s}`][1] / T[`${k} ${s}`][0]).toFixed(4) : null])) };
  console.log(`NO  target >= ${b} x expected: n ${T[k + ' all'][0]}  hit ${pct(T[k + ' all'])}  | ${Object.keys(GRID).map(s => s + ' ' + pct(T[`${k} ${s}`]) + ' (' + (T[`${k} ${s}`] || [0])[0] + ')').join('  ')} | periods ${[...Array(NP).keys()].map(p => pct(T[`${k} p${p}`])).join(' / ')}`); }
console.log('\nCOMBOS of EVERY such leg from a pair of games (no size cap):');
for (const nm in C) { const c = C[nm]; out.combos[nm] = { pairs: c.pairs, legsAvg: +(c.legs / c.pairs).toFixed(1), with25: c.big, allHit: +(c.all / c.pairs).toFixed(4), oneMiss: +(c.miss1 / c.pairs).toFixed(4), periods: c.p.map(x => x[0] ? +(x[1] / x[0]).toFixed(3) : null) };
  console.log(nm.padEnd(20), `pairs ${c.pairs}  legs ${(c.legs / c.pairs).toFixed(1)}  25+ legs in ${c.big}  ALL HIT ${(100 * c.all / c.pairs).toFixed(1)}%  one miss ${(100 * c.miss1 / c.pairs).toFixed(1)}%  periods ${c.p.map(x => x[0] ? (100 * x[1] / x[0]).toFixed(0) + '%' : '-').join(' / ')}`); }
fs.writeFileSync(new URL('./far_line_result.json', import.meta.url), JSON.stringify(out, null, 1));
