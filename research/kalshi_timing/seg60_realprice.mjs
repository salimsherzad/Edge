// 1-hour version: KXBTCD rung nearest the app line (hour_markets.mjs, hour_candles.mjs), $10 stake.
import fs from 'fs'; import { createRequire } from 'module'; const E = createRequire(import.meta.url)('../../engine.js');
const B = JSON.parse(fs.readFileSync('btc1m.json')), at = new Map(B.map(r => [r[0], r]));
const M = JSON.parse(fs.readFileSync('hour_markets.json')), C = JSON.parse(fs.readFileSync('hour_candles.json'));
const D = {
 'NOW  40-35/30-25/20-15, decide 15:00': { segs: [[40,35],[30,25],[20,15]], dec: 15 },
 'H1   52-44/44-36/32-24, decide 20:00': { segs: [[52,44],[44,36],[32,24]], dec: 20 },
 'H2   50-40/40-30/30-20, decide 20:00': { segs: [[50,40],[40,30],[30,20]], dec: 20 },
 'H3   45-35/35-25/25-15, decide 15:00': { segs: [[45,35],[35,25],[25,15]], dec: 15 },
 'HQ4  52-44/44-36/36-28/28-20, decide 20:00': { segs: [[52,44],[44,36],[36,28],[28,20]], dec: 20 },
 'PRICE ONLY decide 20:00': { segs: [], dec: 20 }, 'PRICE ONLY decide 15:00': { segs: [], dec: 15 },
};
function askAt(tk, ts) { const c = C[tk]; if (!c || !c.length) return null; let best = null; for (const x of c) { if (x[0] <= ts) best = x; else break; } if (!best || ts - best[0] > 300) return null; return { ya: best[1], yb: best[2] }; }
const rows = {}; for (const k in D) rows[k] = [];
for (const m of M) { const o = m.h0, k = m.k, res = m.res === 'yes' ? 1 : -1; const mm = []; let ok = true; for (let i = 0; i < 60; i++) { const x = at.get(o + 60 * i); if (!x) { ok = false; break; } mm.push(x); } if (!ok) continue;
  for (const [nm, d] of Object.entries(D)) { const px = mm[60 - d.dec - 1][4], side = px >= k ? 1 : -1;
    const segs = d.segs.map(([f, t]) => { let u = 0, dist = 0, n = 0, last; for (let i = 60 - f; i <= 60 - t - 1; i++) { const q = E.minuteShare(mm[i][1], mm[i][2], mm[i][3], mm[i][4], k); u += q.up; dist += q.dist; last = q.last; n++; } return E.ktSeg(u, n - u, dist, last, k); });
    let dir, cls; if (!segs.length) { dir = side; cls = 'all'; } else { const sum = segs.reduce((s, x) => s + x.d, 0), N = segs.length; if (sum === 0) continue; dir = Math.sign(sum);
      const nA = segs.filter(x => x.d === dir && x.g === 'A').length; cls = Math.abs(sum) === N ? (side === dir ? (nA === N ? 'A' : 'B') : 'C') : (side === dir ? 'lean-same' : 'lean-other'); }
    const q = askAt(m.t, o + 60 * (60 - d.dec)); if (!q || !q.ya || !q.yb) continue; rows[nm].push({ t: o, cls, won: dir === res, ask: dir > 0 ? q.ya : +(1 - q.yb).toFixed(2) }); } }
const all = Object.values(rows)[0], t0 = Math.min(...all.map(r => r.t)), t1 = Math.max(...all.map(r => r.t)), cut1 = t0 + (t1 - t0) / 3, cut2 = t0 + 2 * (t1 - t0) / 3;
const pnl = r => { const n = Math.max(1, Math.floor(10 / r.ask)), fee = Math.ceil(0.07 * n * r.ask * (1 - r.ask) * 100) / 100; return (r.won ? n * (1 - r.ask) : -n * r.ask) - fee; };
const stat = a => { a = a.filter(r => r.ask >= 0.15 && r.ask <= 0.92); if (!a.length) return '   -'; const w = a.filter(r => r.won).length / a.length, p = a.reduce((s, r) => s + pnl(r), 0) / a.length, ak = a.reduce((s, r) => s + r.ask, 0) / a.length; return `${String(a.length).padStart(4)} ${(100 * w).toFixed(0).padStart(3)}% @${(100 * ak).toFixed(0)}c ${p >= 0 ? '+' : ''}${p.toFixed(2)}`; };
console.log(new Date(t0 * 1000).toISOString().slice(0, 10), '->', new Date(t1 * 1000).toISOString().slice(0, 10), '| $10 stake');
for (const nm in rows) { console.log('\n' + nm); const R = rows[nm]; for (const cls of ['A', 'B', 'C', 'lean-same', 'lean-other', 'all']) { const a = R.filter(r => r.cls === cls); if (!a.length) continue;
  console.log('  ' + cls.padEnd(11), stat(a).padEnd(24), '|', stat(a.filter(r => r.t < cut1)).padEnd(22), stat(a.filter(r => r.t >= cut1 && r.t < cut2)).padEnd(22), stat(a.filter(r => r.t >= cut2))); } }
