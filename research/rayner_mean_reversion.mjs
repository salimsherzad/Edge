// Rayner Teo mean reversion (lesson #14) on daily crypto candles, as stated: close > 200-day MA, the day makes a 15-day low,
// buy limit x% below that close for the next day only, exit at the first close above the previous close or after 10 days.
// No stop (as in his system). Cost 0.15% round trip. Thirds of history + random entries (same filter, same holds) as the check.
import fs from 'fs'; const D = JSON.parse(fs.readFileSync(new URL('daily_crypto.json', import.meta.url)));
const COST = 0.0015; let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function run(c, { x = 0.02, lb = 15, ma = 200, maxD = 10, low = 'low' }) { const out = []; let free = 0;
  for (let i = ma; i < c.length - 1; i++) { if (i < free) continue; let s = 0; for (let k = i - ma + 1; k <= i; k++) s += c[k].c; if (c[i].c <= s / ma) continue;
    let mn = Infinity; for (let k = i - lb + 1; k <= i; k++) mn = Math.min(mn, low === 'low' ? c[k].l : c[k].c); if ((low === 'low' ? c[i].l : c[i].c) > mn) continue;
    const lim = c[i].c * (1 - x), b = c[i + 1]; if (b.l > lim) continue; const e = Math.min(lim, b.o); let j = i + 1;
    for (; j < c.length && j < i + 1 + maxD; j++) if (c[j].c > c[j - 1].c) break; j = Math.min(j, c.length - 1, i + maxD);
    out.push({ t: b.t, i: i + 1, r: c[j].c / e - 1 - COST, hold: j - (i + 1) }); free = j + 1; }
  return out; }
function randomBase(c, tr, ma = 200) { const ok = []; for (let i = ma; i < c.length - 11; i++) { let s = 0; for (let k = i - ma + 1; k <= i; k++) s += c[k].c; if (c[i].c > s / ma) ok.push(i); }
  const r = []; for (let rep = 0; rep < 20; rep++) for (const x of tr) { const i = ok[Math.floor(rnd() * ok.length)]; const j = Math.min(c.length - 1, i + 1 + x.hold); r.push(c[j].c / c[i + 1].o - 1 - COST); } return r; }
const avg = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0;
for (const pr of ['BTC-USD', 'ETH-USD']) { const c = D[pr]; const T0 = c[200].t, T1 = c.at(-1).t; const cut = [T0, T0 + (T1 - T0) / 3, T0 + 2 * (T1 - T0) / 3, T1 + 1];
  console.log(`\n${pr} ${new Date(c[0].t * 1000).toISOString().slice(0, 10)} to ${new Date(T1 * 1000).toISOString().slice(0, 10)}`);
  for (const x of [0.01, 0.02, 0.03]) for (const lb of [10, 15, 20]) for (const low of ['low', 'close']) { const tr = run(c, { x, lb, low }); if (!tr.length) continue;
    const P = [0, 1, 2].map(k => tr.filter(q => q.t >= cut[k] && q.t < cut[k + 1]).map(q => q.r)); const rb = randomBase(c, tr);
    let eq = 1, pk = 1, dd = 0; for (const q of tr) { eq *= 1 + q.r; pk = Math.max(pk, eq); dd = Math.max(dd, 1 - eq / pk); }
    const all = P.every(p => p.length >= 5 && avg(p) > 0);
    console.log(`x=${x * 100}% lb=${lb} ${low.padEnd(5)} trades ${String(tr.length).padStart(3)} won ${Math.round(100 * tr.filter(q => q.r > 0).length / tr.length)}% avg ${(100 * avg(tr.map(q => q.r))).toFixed(2)}%/trade  thirds ${P.map(p => `${p.length}:${(100 * avg(p)).toFixed(2)}%`).join(' ')}  random ${(100 * avg(rb)).toFixed(2)}%  worst trade ${(100 * Math.min(...tr.map(q => q.r))).toFixed(1)}%  all-in x${eq.toFixed(2)} maxDD ${(100 * dd).toFixed(0)}% ${all ? 'ALL3+' : ''}`); } }
