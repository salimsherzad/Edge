// Weak-spot ranges (Salim, Dec 11): calibrate a "max" line (about 1 in 4 games) on the same mean/spread as the likely range, walk-forward,
// and check the good (elevated) and max lines when the opponent is weak vs his position for that stat. Run from repo root.
import fs from 'fs';
const rows = JSON.parse(fs.readFileSync('data/sports/tracker/games.json')).rows.filter(r => !r.dnp && r.min).sort((a, b) => a.d.localeCompare(b.d));
const pg = p => /C/.test(p) ? 'C' : /F/.test(p) ? 'F' : 'G', K = ['pts', 'reb', 'ast', 'tpm'];
const Z = { pts: [1.25, 0.45], reb: [1.0, 0.3], ast: [0.85, 0.15], tpm: [0.55, -0.05] };
const ZC = { pts: [-0.9], reb: [-1.0], ast: [-1.1], tpm: [-1.4] };
const dates = [...new Set(rows.map(r => r.d))].sort(), byP = new Map(), S = [];
for (const d of dates) { const prior = rows.filter(r => r.d < d), m = new Map();
  for (const r of prior) { if (r.min < 10) continue; for (const k of K) { const key = r.opp + '|' + pg(r.pos) + '|' + k; const a = m.get(key) || { s: 0, n: 0 }; a.s += r[k] * 36 / r.min; a.n++; m.set(key, a); } }
  const rank = {}; for (const P of ['G', 'F', 'C']) for (const k of K) { const L = [...m].filter(([key, a]) => key.endsWith('|' + P + '|' + k) && a.n >= 25).map(([key, a]) => [key.split('|')[0], a.s / a.n]).sort((x, y) => y[1] - x[1]); L.forEach(([t], i) => rank[t + '|' + P + '|' + k] = { r: i + 1, of: L.length }); }
  for (const r of rows.filter(x => x.d === d)) { const h = (byP.get(r.p) || []).slice(-10).reverse();
    if (h.length >= 5 && d >= '2026-11-12' && h.reduce((s, x) => s + x.min, 0) / h.length >= 12) for (const k of K) { const v = h.map(x => x[k]), m10 = v.reduce((a, b) => a + b, 0) / v.length, m5 = v.slice(0, 5).reduce((a, b) => a + b, 0) / 5, mu = 0.55 * m5 + 0.45 * m10;
      const sd = Math.max(Math.sqrt(v.reduce((a, b) => a + (b - m10) ** 2, 0) / v.length), 0.15 * mu, 0.5); const dr = rank[r.opp + '|' + pg(r.pos) + '|' + k];
      const elev = Math.max(0, Math.floor(mu - Z[k][1] * sd)), mx = Math.max(elev + 1, Math.floor(mu - ZC[k][0] * sd)); S.push({ d, k, x: r[k], mu, sd, m10, easy: dr && dr.of >= 20 && dr.r <= 8, elev, mx, hitM: v.filter(q => q >= mx).length }); }
    if (!byP.has(r.p)) byP.set(r.p, []); byP.get(r.p).push(r); } }
const VOL = process.argv[2] === 'low' ? { pts: 6, reb: 2.5, ast: 2, tpm: 1.0 } : { pts: 10, reb: 4, ast: 3, tpm: 1.2 }, half = '2026-11-27';
for (const k of K) { const A = S.filter(s => s.k === k && s.m10 >= VOL[k]);
  for (const z of ZC[k]) { const f = s => s.x >= Math.max(s.elev + 1, Math.floor(s.mu - z * s.sd)); const r = a => a.length ? (100 * a.filter(f).length / a.length).toFixed(1) : '-';
    console.log(k, 'z', z, 'max-line hit: 1st half', r(A.filter(s => s.d < half)), '2nd half', r(A.filter(s => s.d >= half)), 'weak-spot', r(A.filter(s => s.easy)), 'n weak', A.filter(s => s.easy).length); }
  const e = A.filter(s => s.easy), g = a => (100 * a.filter(s => s.x >= s.elev).length / a.length).toFixed(1);
  console.log(k, 'GOOD (elevated) line: all', g(A), 'weak-spot', g(e)); }

// selection check for the 'best max picks': weak spot AND he already reached the max 3+ times in his last 10
const A2 = S.filter(s => s.m10 >= VOL[s.k]), rt = a => a.length ? (100 * a.filter(s => s.x >= s.mx).length / a.length).toFixed(1) + '% of ' + a.length : '-';
console.log('MAX line, all', rt(A2), '| weak spot', rt(A2.filter(s => s.easy)), '| weak + hit max 3+ of 10', rt(A2.filter(s => s.easy && s.hitM >= 3)), '| weak + 4+ of 10', rt(A2.filter(s => s.easy && s.hitM >= 4)), '| not weak + 3+', rt(A2.filter(s => !s.easy && s.hitM >= 3)));
