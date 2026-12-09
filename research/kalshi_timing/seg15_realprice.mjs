// Real-Kalshi-price test of segment layouts (Salim Dec 9: 13-11/11-9/8-6, 13-11/10-8/7-5, 4 segments, decide 5:00/4:00). Run in a folder with
// btc1m.json (cb1m.mjs), markets.json (list.mjs) and candles.json (candles.mjs). Outcome = Kalshi result, line = Kalshi strike, buy at Kalshi ask at the decision minute, $5 stake, fee rounded up.
import fs from 'fs'; import { createRequire } from 'module'; const E = createRequire(import.meta.url)('../../engine.js');
const B = JSON.parse(fs.readFileSync('btc1m.json')), at = new Map(B.map(r => [r[0], r]));
const M = JSON.parse(fs.readFileSync('markets.json')), C = JSON.parse(fs.readFileSync('candles.json'));
// segment = [fromLeft, toLeft] minutes left -> minute indexes 15-from .. 15-to-1
const D = {
 'NOW  13-12/10-9/8-7, decide 6:00': { segs: [[13,12],[10,9],[8,7]], dec: 6 },
 'S1   13-11/10-8/7-5, decide 5:00': { segs: [[13,11],[10,8],[7,5]], dec: 5 },
 'S2   13-11/11-9/8-6, decide 5:00': { segs: [[13,11],[11,9],[8,6]], dec: 5 },
 'S2b  13-11/11-9/8-6, decide 4:00': { segs: [[13,11],[11,9],[8,6]], dec: 4 },
 'S3   13-10/10-7/7-5, decide 5:00': { segs: [[13,10],[10,7],[7,5]], dec: 5 },
 'Q4   13-11/11-9/9-7/7-5, decide 5:00': { segs: [[13,11],[11,9],[9,7],[7,5]], dec: 5 },
 'Q4b  13-11/11-9/9-7/7-5, decide 4:00': { segs: [[13,11],[11,9],[9,7],[7,5]], dec: 4 },
 'PRICE ONLY (side at 5:00, no segments)': { segs: [], dec: 5 },
};
function askAt(tk, ts) { const c = C[tk]; if (!c || !c.length) return null; let best = null; for (const x of c) { if (x[0] <= ts) best = x; else break; } if (!best || ts - best[0] > 120) return null; return { ya: best[1], yb: best[2] }; }
const rows = {}; for (const k in D) rows[k] = [];
for (const m of M) { if (m.res !== 'yes' && m.res !== 'no') continue; const o = Date.parse(m.o) / 1000, k = +m.k; if (!(k > 0)) continue; const res = m.res === 'yes' ? 1 : -1;
  const mm = []; let ok = true; for (let i = 0; i < 15; i++) { const x = at.get(o + 60 * i); if (!x) { ok = false; break; } mm.push(x); } if (!ok) continue;
  for (const [nm, d] of Object.entries(D)) { const decIdx = 15 - d.dec - 1, px = mm[decIdx][4], side = px >= k ? 1 : -1;
    const segs = d.segs.map(([f, t]) => { let u = 0, dist = 0, n = 0, last; for (let i = 15 - f; i <= 15 - t - 1; i++) { const q = E.minuteShare(mm[i][1], mm[i][2], mm[i][3], mm[i][4], k); u += q.up; dist += q.dist; last = q.last; n++; } return E.ktSeg(u, n - u, dist, last, k); });
    let dir, cls;
    if (!segs.length) { dir = side; cls = 'all'; }
    else { const sum = segs.reduce((s, x) => s + x.d, 0), N = segs.length; if (sum === 0) continue; dir = Math.sign(sum); const agree = Math.abs(sum) === N ? 'all' : 'lean';
      const nA = segs.filter(x => x.d === dir && x.g === 'A').length; cls = agree === 'all' ? (side === dir ? (nA === N ? 'A' : 'B') : 'C') : (side === dir ? 'lean-same' : 'lean-other'); }
    const q = askAt(m.t, o + 60 * (15 - d.dec)); if (!q || !q.ya || !q.yb) continue; const ask = dir > 0 ? q.ya : +(1 - q.yb).toFixed(2);
    rows[nm].push({ t: o, cls, won: dir === res, ask }); } }
const all = Object.values(rows)[0], t0 = Math.min(...all.map(r => r.t)), t1 = Math.max(...all.map(r => r.t)), cut1 = t0 + (t1 - t0) / 3, cut2 = t0 + 2 * (t1 - t0) / 3;
// money per $5 bet at ask 15-92c, fee ceil per bet
const pnl = r => { const n = Math.max(1, Math.floor(5 / r.ask)), fee = Math.ceil(0.07 * n * r.ask * (1 - r.ask) * 100) / 100; return (r.won ? n * (1 - r.ask) : -n * r.ask) - fee; };
const stat = a => { a = a.filter(r => r.ask >= 0.15 && r.ask <= 0.92); if (!a.length) return '   -'; const w = a.filter(r => r.won).length / a.length, p = a.reduce((s, r) => s + pnl(r), 0) / a.length, ak = a.reduce((s, r) => s + r.ask, 0) / a.length; return `${String(a.length).padStart(4)} ${(100 * w).toFixed(0).padStart(3)}% @${(100 * ak).toFixed(0)}c ${p >= 0 ? '+' : ''}${p.toFixed(2)}`; };
console.log(new Date(t0 * 1000).toISOString().slice(0, 10), '->', new Date(t1 * 1000).toISOString().slice(0, 10), '| cols: bets win% @avg ask, $/bet ($5 stake, fees) | ALL then thirds');
for (const nm in rows) { console.log('\n' + nm); const R = rows[nm]; for (const cls of ['A', 'B', 'C', 'lean-same', 'lean-other', 'all']) { const a = R.filter(r => r.cls === cls); if (!a.length) continue;
  console.log('  ' + cls.padEnd(11), stat(a).padEnd(24), '|', stat(a.filter(r => r.t < cut1)).padEnd(22), stat(a.filter(r => r.t >= cut1 && r.t < cut2)).padEnd(22), stat(a.filter(r => r.t >= cut2))); } }
fs.writeFileSync('seg15_rows.json', JSON.stringify(rows));
