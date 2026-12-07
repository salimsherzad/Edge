// MEAN REVERSION on a basket of Coinbase coins, daily candles (Salim's lessons #14 and #18, Rayner Teo). No stop, no leverage.
//  A (#14): close > 200-day MA and a 15-day low (by the day's low); buy limit 2% under that close next day; sell at the first
//           higher close or after 10 days.
//  B (#18): close > 200-day MA and close below the lower Bollinger Band (20, 2.5 SD); buy limit 3% under that close next day;
//           sell when RSI(2) closes above 50 or after 10 days.
// Cost 0.15% round trip. Per coin: thirds of its own history, and random entries (same filter, same holds) as the luck check.
// Portfolio: his sizing, 20% of equity per position, at most 5 at once, across all coins, realized P&L.
// Run: PAIRS=... node research/fetch_daily.mjs (writes research/daily_crypto.json), then node research/mean_reversion_basket.mjs
import fs from 'fs'; const D = JSON.parse(fs.readFileSync(new URL('daily_crypto.json', import.meta.url)));
const COST = 0.0015; let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; const avg = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0;
function ind(c) { const n = c.length, ma200 = new Array(n).fill(null), m20 = new Array(n).fill(null), sd20 = new Array(n).fill(null), rsi2 = new Array(n).fill(50);
  for (let i = 0; i < n; i++) { if (i >= 199) { let s = 0; for (let k = i - 199; k <= i; k++) s += c[k].c; ma200[i] = s / 200; }
    if (i >= 19) { let s = 0; for (let k = i - 19; k <= i; k++) s += c[k].c; const m = s / 20; let v = 0; for (let k = i - 19; k <= i; k++) v += (c[k].c - m) ** 2; m20[i] = m; sd20[i] = Math.sqrt(v / 20); } }
  let g = 0, l = 0; for (let i = 1; i < n; i++) { const d = c[i].c - c[i - 1].c, up = Math.max(d, 0), dn = Math.max(-d, 0); if (i <= 2) { g += up / 2; l += dn / 2; } else { g = (g + up) / 2; l = (l + dn) / 2; } rsi2[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); }
  return { ma200, m20, sd20, rsi2 }; }
function run(c, sys) { const I = ind(c), out = []; let free = 0;
  for (let i = 200; i < c.length - 1; i++) { if (i < free || c[i].c <= I.ma200[i]) continue; let x;
    if (sys === 'A') { let mn = Infinity; for (let k = i - 14; k <= i; k++) mn = Math.min(mn, c[k].l); if (c[i].l > mn) continue; x = 0.02; }
    else { if (!(c[i].c < I.m20[i] - 2.5 * I.sd20[i])) continue; x = 0.03; }
    const lim = c[i].c * (1 - x), b = c[i + 1]; if (b.l > lim) continue; const e = Math.min(lim, b.o); let j = i + 1;
    for (; j < c.length - 1 && j < i + 10; j++) if (sys === 'A' ? c[j].c > c[j - 1].c : I.rsi2[j] > 50) break;
    out.push({ t: b.t, exitT: c[j].t, r: c[j].c / e - 1 - COST, hold: j - (i + 1), roc150: i >= 150 ? c[i].c / c[i - 150].c - 1 : 0 }); free = j + 1; }
  return out; }
function random(c, tr) { const I = ind(c), ok = []; for (let i = 200; i < c.length - 11; i++) if (c[i].c > I.ma200[i]) ok.push(i); const r = [];
  for (let rep = 0; rep < 20; rep++) for (const x of tr) { const i = ok[Math.floor(rnd() * ok.length)], j = Math.min(c.length - 1, i + 1 + x.hold); r.push(c[j].c / c[i + 1].o - 1 - COST); } return avg(r); }
const all = { A: [], B: [] };
for (const sys of ['A', 'B']) { console.log(`\n== System ${sys} ${sys === 'A' ? '(#14: 15-day low, 2% limit, first higher close)' : '(#18: lower Bollinger 20/2.5, 3% limit, RSI(2) > 50)'}`);
  for (const [pr, c] of Object.entries(D)) { if (c.length < 400) continue; const tr = run(c, sys); all[sys].push(...tr.map(x => ({ ...x, pr }))); if (!tr.length) { console.log(pr, 'no trades'); continue; }
    const T0 = c[200].t, T1 = c.at(-1).t, cut = [T0, T0 + (T1 - T0) / 3, T0 + 2 * (T1 - T0) / 3, T1 + 1]; const P = [0, 1, 2].map(k => tr.filter(q => q.t >= cut[k] && q.t < cut[k + 1]).map(q => q.r));
    console.log(`${pr.padEnd(9)} ${String(tr.length).padStart(3)} tr  won ${String(Math.round(100 * tr.filter(q => q.r > 0).length / tr.length)).padStart(3)}%  avg ${(100 * avg(tr.map(q => q.r))).toFixed(2).padStart(6)}%  thirds ${P.map(p => `${p.length}:${(100 * avg(p)).toFixed(1)}%`).join(' ').padEnd(28)} random ${(100 * random(c, tr)).toFixed(2)}%  worst ${(100 * Math.min(...tr.map(q => q.r))).toFixed(0)}%`); }
  const RK = process.env.RANK || 'none'; const tr = all[sys].sort((a, b) => a.t - b.t || (RK === 'top' ? b.roc150 - a.roc150 : RK === 'bottom' ? a.roc150 - b.roc150 : RK === 'rand' ? Math.sin(a.t * 7 + a.r * 1e5) - Math.sin(b.t * 7 + b.r * 1e5) : 0)); if (process.env.DUMP && sys === 'A') fs.writeFileSync(process.env.DUMP, JSON.stringify(tr.map(q => [q.t, q.exitT, q.r]))); console.log(`ALL coins ${tr.length} trades, won ${Math.round(100 * tr.filter(q => q.r > 0).length / tr.length)}%, avg ${(100 * avg(tr.map(q => q.r))).toFixed(2)}%`);
  const yr = {}; for (const q of tr) { const y = new Date(q.t * 1000).getUTCFullYear(); (yr[y] ||= []).push(q.r); } console.log('  by year (avg per trade):', Object.entries(yr).map(([y, v]) => `${y} ${v.length}:${(100 * avg(v)).toFixed(1)}%`).join('  '));
  // portfolio: 20% of equity per trade, max 5 open, realized at exit
  let eq = 1, pk = 1, dd = 0; const open = []; for (const q of tr) { for (let k = open.length - 1; k >= 0; k--) if (open[k].exitT <= q.t) { eq += open[k].amt * open[k].r; open.splice(k, 1); } pk = Math.max(pk, eq); dd = Math.max(dd, 1 - eq / pk);
    if (open.length >= 5) continue; open.push({ ...q, amt: 0.2 * eq }); } for (const o of open) eq += o.amt * o.r;
  const yrs = (tr.at(-1).t - tr[0].t) / 31557600; console.log(`  portfolio (20% per position, max 5): x${eq.toFixed(2)} in ${yrs.toFixed(1)} years = ${(100 * (eq ** (1 / yrs) - 1)).toFixed(1)}% a year, worst drop ${(100 * dd).toFixed(0)}%`); }
