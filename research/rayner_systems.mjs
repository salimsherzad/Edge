// RAYNER'S THREE SYSTEMS on the 10-coin Coinbase daily basket (Salim's lesson #22). Data: research/daily_crypto.json.
//  MOMENTUM: on the first day of each month, of the coins above their 200-day MA, buy the top K by L-day rate of change, equal
//            weight; sell at the next rebalance if they drop out. Cost 0.15% per coin switched (in+out).
//  TREND:    long on the highest close of the last N days, short on the lowest close; exit on a trailing stop M x ATR(20) from the
//            best close since entry (checked on closes). Result per trade in R = move / (M x ATR at entry), minus 0.15% cost.
//            Portfolio: risk 1% of equity per trade, all coins, realized at exit.
//  MEAN REVERSION (system A of research/mean_reversion_basket.mjs) for the combination.
// Monthly returns of each, correlation between them, and the combined (equal 1/3 each) curve.
import fs from 'fs'; const D = JSON.parse(fs.readFileSync(new URL('daily_crypto.json', import.meta.url)));
const COST = 0.0015, avg = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0, mon = t => { const d = new Date(t * 1000); return d.getUTCFullYear() * 12 + d.getUTCMonth(); };
const coins = Object.keys(D); const days = [...new Set(coins.flatMap(p => D[p].map(b => b.t)))].sort((a, b) => a - b);
const at = {}; for (const p of coins) { at[p] = new Map(D[p].map((b, i) => [b.t, i])); }
const ma200 = (c, i) => { if (i < 199) return null; let s = 0; for (let k = i - 199; k <= i; k++) s += c[k].c; return s / 200; };
const atr = (c, i, n = 20) => { let s = 0; for (let k = i - n + 1; k <= i; k++) s += Math.max(c[k].h - c[k].l, Math.abs(c[k].h - c[k - 1].c), Math.abs(c[k].l - c[k - 1].c)); return s / n; };
const stats = (name, M) => { const ks = Object.keys(M).map(Number).sort((a, b) => a - b); let eq = 1, pk = 1, dd = 0; const yr = {}; for (const k of ks) { eq *= 1 + M[k]; pk = Math.max(pk, eq); dd = Math.max(dd, 1 - eq / pk); const y = Math.floor(k / 12); yr[y] = (yr[y] ?? 1) * (1 + M[k]); }
  const yrs = ks.length / 12; console.log(`${name.padEnd(34)} x${eq.toFixed(2)} over ${yrs.toFixed(1)}y = ${(100 * (eq ** (1 / yrs) - 1)).toFixed(1)}%/yr, worst drop ${(100 * dd).toFixed(0)}%, losing years ${Object.values(yr).filter(v => v < 1).length}/${Object.keys(yr).length}  | ${Object.entries(yr).map(([y, v]) => y + ' ' + (100 * (v - 1)).toFixed(0) + '%').join(' ')}`); return eq; };
// ---------- MOMENTUM ----------
function momentum(K = 2, L = 365) { const M = {}; let hold = []; let lastM = null;
  for (let di = 1; di < days.length; di++) { const t = days[di], tp = days[di - 1]; const m = mon(t);
    // daily return of holdings
    let r = 0; for (const p of hold) { const i = at[p].get(t), j = at[p].get(tp); if (i != null && j != null) r += (D[p][i].c / D[p][j].c - 1) / K; }
    M[m] = ((M[m] ?? 0) + 1) * (1 + r) - 1;
    if (m !== lastM) { lastM = m; const cand = []; for (const p of coins) { const i = at[p].get(t); if (i == null || i < Math.max(200, L)) continue; const c = D[p]; if (c[i].c <= ma200(c, i)) continue; cand.push([p, c[i].c / c[i - L].c - 1]); }
      const nw = cand.sort((a, b) => b[1] - a[1]).slice(0, K).map(x => x[0]); const sw = nw.filter(p => !hold.includes(p)).length + hold.filter(p => !nw.includes(p)).length; M[m] = (1 + M[m]) * (1 - COST / 2 * sw / K) - 1; hold = nw; } }
  return M; }
// ---------- TREND ----------
function trendTrades(N = 200, Mx = 6, shorts = true, chand = false) { const out = [];
  for (const p of coins) { const c = D[p]; let pos = null;
    for (let i = N + 21; i < c.length; i++) { const b = c[i];
      if (pos) { pos.best = pos.d > 0 ? Math.max(pos.best, b.c) : Math.min(pos.best, b.c); let stop = pos.best - pos.d * Mx * pos.a;
        if (chand) { let ex = pos.d > 0 ? -Infinity : Infinity; for (let k = i - 19; k <= i; k++) ex = pos.d > 0 ? Math.max(ex, c[k].h) : Math.min(ex, c[k].l); const cs = ex - pos.d * Mx * atr(c, i); pos.cs = pos.cs == null ? cs : pos.d > 0 ? Math.max(pos.cs, cs) : Math.min(pos.cs, cs); stop = pos.cs; } // lesson #26: Chandelier exit (20-day extreme - 6 ATR(20)), never loosens
        if ((b.c - stop) * pos.d <= 0 || i === c.length - 1) { const mv = (b.c - pos.e) * pos.d; out.push({ p, t: pos.t, exitT: b.t, d: pos.d, R: mv / (Mx * pos.a) - COST * pos.e / (Mx * pos.a), pct: mv / pos.e - COST }); pos = null; } continue; }
      let hi = -Infinity, lo = Infinity; for (let k = i - N; k < i; k++) { hi = Math.max(hi, c[k].c); lo = Math.min(lo, c[k].c); }
      if (b.c > hi) pos = { d: 1, e: b.c, t: b.t, best: b.c, a: atr(c, i) }; else if (shorts && b.c < lo) pos = { d: -1, e: b.c, t: b.t, best: b.c, a: atr(c, i) }; } }
  return out.sort((a, b) => a.exitT - b.exitT); }
const monthlyFromTrades = (tr, key, risk) => { const M = {}; for (const m of new Set(days.map(mon))) M[m] = 0; let eq = 1; const byM = {}; for (const q of tr) (byM[mon(q.exitT)] ||= []).push(q);
  for (const m of Object.keys(M).map(Number).sort((a, b) => a - b)) { const st = eq; for (const q of byM[m] || []) eq *= 1 + risk * q[key]; M[m] = eq / st - 1; } return M; };
// ---------- MEAN REVERSION (system A) ----------
function mrTrades() { const out = []; for (const p of coins) { const c = D[p]; let free = 0;
  for (let i = 200; i < c.length - 1; i++) { if (i < free || c[i].c <= ma200(c, i)) continue; let mn = Infinity; for (let k = i - 14; k <= i; k++) mn = Math.min(mn, c[k].l); if (c[i].l > mn) continue;
    const lim = c[i].c * 0.98, b = c[i + 1]; if (b.l > lim) continue; const e = Math.min(lim, b.o); let j = i + 1; for (; j < c.length - 1 && j < i + 10; j++) if (c[j].c > c[j - 1].c) break;
    out.push({ p, t: b.t, exitT: c[j].t, r: c[j].c / e - 1 - COST }); free = j + 1; } } return out.sort((a, b) => a.t - b.t); }
function mrMonthly() { const tr = mrTrades(); const M = {}; for (const m of new Set(days.map(mon))) M[m] = 0; const byM = {}; let eq = 1; const open = [];
  const ev = []; for (const q of tr) ev.push(q); // 20% per position, max 5, realized at exit month
  const real = []; for (const q of tr) { for (let k = open.length - 1; k >= 0; k--) if (open[k].exitT <= q.t) { real.push(open[k]); open.splice(k, 1); } if (open.length < 5) open.push(q); } real.push(...open);
  for (const q of real) (byM[mon(q.exitT)] ||= []).push(q); for (const m of Object.keys(M).map(Number).sort((a, b) => a - b)) { const st = eq; for (const q of byM[m] || []) eq += 0.2 * eq * q.r; M[m] = eq / st - 1; } return M; }
// ---------- run ----------
const bh = {}; { const c = D['BTC-USD']; for (let i = 1; i < c.length; i++) { const m = mon(c[i].t); bh[m] = ((bh[m] ?? 0) + 1) * (c[i].c / c[i - 1].c) - 1; } }
console.log('-- reference --'); stats('BTC buy and hold', bh);
console.log('-- MOMENTUM (top K by L-day change, above 200d MA, monthly) --');
const MOM = {}; for (const K of [1, 2, 3]) for (const L of [90, 180, 365]) MOM[K + '/' + L] = stats(`momentum top ${K}, ${L}-day change`, momentum(K, L));
console.log('-- TREND (N-day highest/lowest close, M x ATR trailing stop) --');
for (const N of [100, 200]) for (const Mx of [4, 6]) for (const sh of [true, false]) { const tr = trendTrades(N, Mx, sh); const L = tr.filter(q => q.d > 0), S = tr.filter(q => q.d < 0);
  const T0 = Math.min(...tr.map(q => q.t)), T1 = Math.max(...tr.map(q => q.exitT)), cut = [T0, T0 + (T1 - T0) / 3, T0 + 2 * (T1 - T0) / 3, T1 + 1]; const P = [0, 1, 2].map(k => tr.filter(q => q.exitT >= cut[k] && q.exitT < cut[k + 1]).map(q => q.R));
  console.log(`N=${N} ${Mx}ATR ${sh ? 'long+short' : 'long only '}: ${tr.length} trades (long ${L.length} avg ${avg(L.map(q => q.R)).toFixed(2)}R, short ${S.length} avg ${avg(S.map(q => q.R)).toFixed(2)}R), won ${Math.round(100 * tr.filter(q => q.R > 0).length / tr.length)}%, avg ${avg(tr.map(q => q.R)).toFixed(2)}R, thirds ${P.map(p => p.length + ':' + avg(p).toFixed(2)).join(' ')}`);
  stats(`   1% risk per trade`, monthlyFromTrades(tr, 'R', 0.01)); }
console.log('-- COMBINATION (equal thirds, rebalanced monthly) --');
const A = momentum(2, 365), B = monthlyFromTrades(trendTrades(200, 6, true), 'R', 0.01), C = mrMonthly(); stats('mean reversion basket (20%/pos)', C);
const ks = Object.keys(A).map(Number).filter(k => k in B && k in C).sort((a, b) => a - b); const corr = (x, y) => { const mx = avg(x), my = avg(y); let c = 0, vx = 0, vy = 0; for (let i = 0; i < x.length; i++) { c += (x[i] - mx) * (y[i] - my); vx += (x[i] - mx) ** 2; vy += (y[i] - my) ** 2; } return c / Math.sqrt(vx * vy); };
const a = ks.map(k => A[k]), b = ks.map(k => B[k]), cc = ks.map(k => C[k]); console.log(`monthly correlation: momentum-trend ${corr(a, b).toFixed(2)}, momentum-meanrev ${corr(a, cc).toFixed(2)}, trend-meanrev ${corr(b, cc).toFixed(2)}`);
const comb = {}; for (const k of ks) comb[k] = (A[k] + B[k] + C[k]) / 3; stats('ALL THREE (1/3 each)', comb); const two = {}; for (const k of ks) two[k] = (A[k] + C[k]) / 2; stats('momentum + mean reversion (1/2 each)', two);
for (const [N, Mx] of [[200, 6], [100, 4]]) { const T = monthlyFromTrades(trendTrades(N, Mx, false), 'R', 0.01); const k2 = Object.keys(C).map(Number).filter(k => k in T).sort((a, b) => a - b);
  console.log(`corr trend long-only ${N}/${Mx} vs meanrev ${corr(k2.map(k => T[k]), k2.map(k => C[k])).toFixed(2)}`);
  const mt = {}; for (const k of k2) mt[k] = (T[k] + C[k]) / 2; stats(`trend long ${N}d/${Mx}ATR + mean rev (1/2)`, mt);
  const both = {}; for (const k of k2) both[k] = T[k] + C[k]; stats(`trend long ${N}d/${Mx}ATR + mean rev (both full)`, both); }

console.log('-- lesson #26: his exact rules (200-day closing high/low, Chandelier 20/6 ATR, 2% risk) --');
for (const sh of [true, false]) { const tr = trendTrades(200, 6, sh, true); const W = tr.filter(q => q.R > 0), Lo = tr.filter(q => q.R <= 0);
  console.log(`${sh ? 'long+short' : 'long only '}: ${tr.length} trades, won ${Math.round(100 * W.length / tr.length)}%, payoff ${(avg(W.map(q => q.R)) / -avg(Lo.map(q => q.R))).toFixed(2)}, avg ${avg(tr.map(q => q.R)).toFixed(2)}R (long ${avg(tr.filter(q => q.d > 0).map(q => q.R)).toFixed(2)}R, short ${avg(tr.filter(q => q.d < 0).map(q => q.R)).toFixed(2)}R)`);
  for (const rk of [0.01, 0.02]) stats(`   ${rk * 100}% risk per trade`, monthlyFromTrades(tr, 'R', rk));
  // longest stretch without a new equity high (months)
  const M = monthlyFromTrades(tr, 'R', 0.02); let eq = 1, pk = 1, run = 0, mx = 0; for (const k of Object.keys(M).map(Number).sort((a, b) => a - b)) { eq *= 1 + M[k]; if (eq >= pk) { pk = eq; run = 0; } else mx = Math.max(mx, ++run); } console.log(`   longest time below a previous high: ${mx} months`); }
{ for (const [lab, ch] of [['close-trail', false], ['chandelier', true]]) for (const N of [100, 200]) for (const Mx of [4, 6]) { const tr = trendTrades(N, Mx, false, ch); const T0 = Math.min(...tr.map(q => q.t)), T1 = Math.max(...tr.map(q => q.exitT)), cut = [T0, T0 + (T1 - T0) / 3, T0 + 2 * (T1 - T0) / 3, T1 + 1];
  const P = [0, 1, 2].map(k => tr.filter(q => q.exitT >= cut[k] && q.exitT < cut[k + 1]).map(q => q.R)); const byCoin = {}; for (const q of tr) (byCoin[q.p] ||= []).push(q.R);
  console.log(`long-only ${lab.padEnd(11)} N=${N} ${Mx}ATR: ${tr.length} tr, ${avg(tr.map(q => q.R)).toFixed(2)}R, thirds ${P.map(p => p.length + ':' + avg(p).toFixed(2)).join(' ')}, coins positive ${Object.values(byCoin).filter(v => avg(v) > 0).length}/${Object.keys(byCoin).length}`); } }
