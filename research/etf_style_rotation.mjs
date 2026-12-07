// RAYNER'S MONTHLY MOMENTUM ROTATION, crypto version (Salim's lesson #25). His ETFs (SPY/TLT/GLD/DBC) can't be traded on Coinbase and
// Coinbase's gold token (PAXG) only has daily candles from May 2025, too short. So: assets = BTC and ETH (and optionally more coins),
// rule = on the first day of each month hold the top K above their 200-day MA ranked by 12-month change, 1/K of capital each,
// the rest in cash (0%). Cost 0.15% per switch. Compared with buy-and-hold.
import fs from 'fs'; const D = JSON.parse(fs.readFileSync(new URL('daily_crypto.json', import.meta.url)));
const COST = 0.0015, mon = t => { const d = new Date(t * 1000); return d.getUTCFullYear() * 12 + d.getUTCMonth(); };
function run(assets, K, L = 365, filter = true) { const days = [...new Set(assets.flatMap(p => D[p].map(b => b.t)))].sort((a, b) => a - b).filter(t => t >= D[assets[0]][Math.max(200, L)].t);
  const at = Object.fromEntries(assets.map(p => [p, new Map(D[p].map((b, i) => [b.t, i]))])); let hold = [], lastM = null, eq = 1, pk = 1, dd = 0; const yr = {};
  for (let di = 1; di < days.length; di++) { const t = days[di], tp = days[di - 1]; let r = 0; for (const p of hold) { const i = at[p].get(t), j = at[p].get(tp); if (i != null && j != null) r += (D[p][i].c / D[p][j].c - 1) / K; }
    eq *= 1 + r; const y = new Date(t * 1000).getUTCFullYear(); yr[y] = (yr[y] ?? 1) * (1 + r);
    const m = mon(t); if (m !== lastM) { lastM = m; const cand = []; for (const p of assets) { const i = at[p].get(t); if (i == null || i < Math.max(200, L)) continue; const c = D[p]; let s = 0; for (let k = i - 199; k <= i; k++) s += c[k].c; if (filter && c[i].c <= s / 200) continue; cand.push([p, c[i].c / c[i - L].c - 1]); }
      const nw = cand.sort((a, b) => b[1] - a[1]).slice(0, K).map(x => x[0]); const sw = nw.filter(p => !hold.includes(p)).length + hold.filter(p => !nw.includes(p)).length; eq *= 1 - COST / 2 * sw / K; hold = nw; }
    pk = Math.max(pk, eq); dd = Math.max(dd, 1 - eq / pk); }
  const yrs = (days.at(-1) - days[0]) / 31557600; return `x${eq.toFixed(1)} = ${(100 * (eq ** (1 / yrs) - 1)).toFixed(0)}%/yr, worst drop ${(100 * dd).toFixed(0)}%, losing years ${Object.values(yr).filter(v => v < 1).length}/${Object.keys(yr).length} | ${Object.entries(yr).map(([y, v]) => y.slice(2) + ':' + (100 * (v - 1)).toFixed(0) + '%').join(' ')}`; }
const B = ['BTC-USD'], BE = ['BTC-USD', 'ETH-USD'];
console.log('From mid-2016 (after the 12-month warm-up) to Dec 2026:');
console.log('BTC buy and hold         ', run(B, 1, 365, false).replace(/^/, ''));
console.log('BTC only, 200d MA filter ', run(B, 1));
console.log('BTC+ETH 50/50 hold       ', run(BE, 2, 365, false));
console.log('BTC+ETH top 2, MA filter ', run(BE, 2));
console.log('BTC+ETH top 1, MA filter ', run(BE, 1));
