import fs from 'fs'; import vm from 'node:vm';
const TPM = +process.env.TPM; const PEN = +(process.env.PEN || 0); const SLIP = +(process.env.SLIP || 0);
const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL('../engine.js', import.meta.url), 'utf8'), ctx); const E = ctx.window.E;
const { c15, c60, fund } = JSON.parse(fs.readFileSync(new URL('data.json', import.meta.url))); const COST = 30;
const st15 = E.supertrend(c15).dir, st60 = E.supertrend(c60).dir;
const fT = fund.map(x => ({ t: x.t, f: x.f })); const avg8 = fT.map((x, i) => fT.slice(Math.max(0, i - 7), i + 1).reduce((a, y) => a + y.f, 0) / Math.min(8, i + 1));
const lb = (arr, t, g = 0) => { let lo = 0, hi = arr.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m].t + g <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
const fp = t => { const i = lb(fT, t); if (i < 720) return null; const w = avg8.slice(i - 720, i + 1); return w.filter(x => x < avg8[i]).length / w.length; };
const atrAt = (t) => { const i = lb(c60, t, 3600); const c = c60.slice(Math.max(0, i - 14), i + 1); return c.reduce((s, b) => s + b.h - b.l, 0) / c.length; };
const zones = new Map(); // key -> zone (first seen time)
for (let i = 140; i < c60.length; i++) { const t = c60[i].t + 3600; const i15 = lb(c15, t, 900); const K = E.keyZones(c15.slice(i15 - 119, i15 + 1), c60.slice(i - 119, i + 1), c60[i].c, null, null);
  for (const s of ['sup', 'dem']) for (const k of ['near', 'strong']) { const z = K[s][k]; if (!z) continue; const key = s + Math.round(z.top) + '|' + Math.round(z.bot); if (!zones.has(key)) zones.set(key, { ...z, side: s, seen: t, strong: k === 'strong' || z.score >= 6 }); } }
const trades = [];
for (const z of zones.values()) { const j0 = lb(c15, z.seen, 900) + 1; const d = z.side === 'dem' ? 1 : -1; const edge = d > 0 ? z.top : z.bot, far = d > 0 ? z.bot : z.top;
  for (let j = j0; j < c15.length; j++) { const b = c15[j]; if (j > j0 + 96 * 4) break; // 4 days to be touched
    if (d > 0 ? b.c < far : b.c > far) break; // closed through before a clean touch
    if (d > 0 ? b.l <= edge - PEN * atrAt(b.t) : b.h >= edge + PEN * atrAt(b.t)) { const t = b.t; const a = atrAt(t); const stop = far - d * 0.25 * a, tp = edge + d * TPM * a, e = edge; let pnl = null, k;
      for (k = j; k < Math.min(c15.length, j + 96); k++) { const x = c15[k]; if (d > 0 ? x.l <= stop : x.h >= stop) { pnl = -Math.abs(e - stop); break; } if (d > 0 ? x.h >= tp : x.l <= tp) { pnl = Math.abs(tp - e); break; } }
      if (pnl == null) { const x = c15[Math.min(c15.length - 1, k)]; pnl = (x.c - e) * d; }
      const h1 = c15[Math.min(c15.length - 1, j + 4)].c, m15 = c15[Math.min(c15.length - 1, j + 1)].c;
      const p = fp(t); trades.push({ t, d, strong: z.strong, tf: z.tf, pnl: pnl - COST - SLIP, R: Math.abs(e - stop), up1h: (h1 - e) * d > 0, up15: (m15 - e) * d > 0, trend15: st15[lb(c15, t, 900)] === d, trend60: st60[lb(c60, t, 3600)] === d, crowdAgainst: p == null ? null : d > 0 ? p < 0.5 : p > 0.5 }); break; } } }
trades.sort((a, b) => a.t - b.t);
const thirds = [0, 1, 2, 3].map(k => k === 3 ? Infinity : c15[Math.floor(k * c15.length / 3)].t);
const s = xs => { const n = xs.length; if (!n) return '0'; return `${n}tr win ${Math.round(xs.filter(x => x.pnl > 0).length / n * 100)}% $${Math.round(xs.reduce((a, x) => a + x.pnl, 0) / n)} | 1h right ${Math.round(xs.filter(x => x.up1h).length / n * 100)}% 15m ${Math.round(xs.filter(x => x.up15).length / n * 100)}%`; };
const rep = (nm, xs) => console.log(nm.padEnd(30), '|', [0, 1, 2].map(k => s(xs.filter(x => x.t >= thirds[k] && x.t < thirds[k + 1]))).join(' || '));
rep('all zone touches', trades); rep('strong zones', trades.filter(x => x.strong)); rep('normal zones', trades.filter(x => !x.strong));
rep('with 15m trend', trades.filter(x => x.trend15)); rep('against 15m trend', trades.filter(x => !x.trend15));
rep('with 1h trend', trades.filter(x => x.trend60)); rep('against 1h trend', trades.filter(x => !x.trend60));
rep('crowd against (trap)', trades.filter(x => x.crowdAgainst)); rep('crowd with', trades.filter(x => x.crowdAgainst === false));
rep('strong + 1h trend', trades.filter(x => x.strong && x.trend60)); rep('strong + crowd against', trades.filter(x => x.strong && x.crowdAgainst));
rep('demand (LONG)', trades.filter(x => x.d > 0)); rep('supply (SHORT)', trades.filter(x => x.d < 0));
// RANDOM BASELINE: same direction, same stop and target distances, random start time
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const base = [];
for (const tr of trades.filter(x => x.strong)) for (let rep = 0; rep < 3; rep++) { const j = 200 + Math.floor(rnd() * (c15.length - 400)); const e = c15[j].c; const a = atrAt(c15[j].t); const d = tr.d, R = tr.R, stop = e - d * R, tp = e + d * TPM * a; let pnl = null, k;
  for (k = j + 1; k < Math.min(c15.length, j + 97); k++) { const x = c15[k]; if (d > 0 ? x.l <= stop : x.h >= stop) { pnl = -R; break; } if (d > 0 ? x.h >= tp : x.l <= tp) { pnl = TPM * a; break; } }
  if (pnl == null) pnl = (c15[Math.min(c15.length - 1, k)].c - e) * d; base.push({ t: c15[j].t, pnl: pnl - COST, up1h: (c15[Math.min(c15.length - 1, j + 4)].c - e) * d > 0, up15: (c15[j + 1].c - e) * d > 0 }); }
rep('RANDOM same trades (x3)', base);
const days = (c15.at(-1).t - c15[0].t) / 86400; console.log('strong-zone touches per day', (trades.filter(x => x.strong).length / days).toFixed(1));
// DEDUPED: one trade per direction per 15-min bar, and only one open trade per direction at a time
{ const st = trades.filter(x => x.strong).sort((a, b) => a.t - b.t); const seen = new Set(); const dd = st.filter(x => { const k = x.d + ':' + x.t; if (seen.has(k)) return false; seen.add(k); return true; });
  rep('STRONG deduped (1 per bar)', dd);
  // one at a time per direction: need exit time; approximate with 24h max -> recompute quickly using pnl only is not possible, so use spacing of 4h
  const busy = { 1: 0, '-1': 0 }; const one = dd.filter(x => { if (x.t < busy[x.d]) return false; busy[x.d] = x.t + 4 * 3600; return true; });
  rep('STRONG, max 1 per dir per 4h', one); rep('  ...grade A (1h trend)', one.filter(x => x.trend60)); rep('  ...grade B', one.filter(x => !x.trend60));
  console.log('per day deduped', (dd.length / ((c15.at(-1).t - c15[0].t) / 86400)).toFixed(1), '| spaced', (one.length / ((c15.at(-1).t - c15[0].t) / 86400)).toFixed(1)); }
{ const st = trades.filter(x => x.strong).sort((a, b) => a.t - b.t); const seen = new Set(); const dd = st.filter(x => { const k = x.d + ':' + x.t; if (seen.has(k)) return false; seen.add(k); return true; });
  const busy = { 1: 0, '-1': 0 }; const one = dd.filter(x => { if (x.t < busy[x.d]) return false; busy[x.d] = x.t + 4 * 3600; return true; });
  const rs = one.map(x => x.pnl / x.R); const avgR = one.reduce((a, x) => a + x.R, 0) / one.length;
  console.log('trades', one.length, 'avg stop distance $' + Math.round(avgR), 'avg result per trade in R', (rs.reduce((a, b) => a + b, 0) / rs.length).toFixed(3), 'win', Math.round(one.filter(x => x.pnl > 0).length / one.length * 100) + '%');
  // Monte Carlo: 30 days, trades/day as tested, risk fraction of account per trade (Coinbase nano = 0.01 BTC; min size ignored here)
  const perDay = one.length / ((c15.at(-1).t - c15[0].t) / 86400); const N = Math.round(perDay * 30);
  let sd = 11; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (const risk of [0.02, 0.05, 0.10]) { const ends = []; let busted = 0; for (let s = 0; s < 4000; s++) { let bal = 100; for (let i = 0; i < N; i++) { bal += bal * risk * rs[Math.floor(rnd() * rs.length)]; if (bal < 10) { busted++; bal = Math.max(bal, 0); break; } } ends.push(bal); } ends.sort((a, b) => a - b); const q = p => Math.round(ends[Math.floor(p * ends.length)]);
    console.log(`risk ${risk * 100}% of account per trade, ${N} trades/month: worst 10% end at $${q(0.1)}, middle $${q(0.5)}, best 10% $${q(0.9)}, below $10: ${(busted / 40).toFixed(1)}%`); } }
{ const st = trades.filter(x => x.strong).sort((a, b) => a.t - b.t); const seen = new Set(); const dd = st.filter(x => { const k = x.d + ':' + x.t; if (seen.has(k)) return false; seen.add(k); return true; });
  const busy = { 1: 0, '-1': 0 }; const one = dd.filter(x => { if (x.t < busy[x.d]) return false; busy[x.d] = x.t + 4 * 3600; return true; });
  const rs0 = one.map(x => x.pnl / x.R); const mean = rs0.reduce((a, b) => a + b, 0) / rs0.length; const perM = Math.round(one.length / ((c15.at(-1).t - c15[0].t) / 86400) * 30);
  let sd = 5; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (const [nm, cut] of [['as tested', 0], ['live = half the edge', mean / 2]]) { const rs = rs0.map(r => r - cut);
    const res = {}; for (const m of [1, 3, 6]) res[m] = []; const inc6 = [];
    for (let s = 0; s < 3000; s++) { let bal = 500, b5 = 0; for (let m = 1; m <= 6; m++) { if (m === 6) b5 = bal; for (let i = 0; i < perM; i++) bal += bal * 0.05 * rs[Math.floor(rnd() * rs.length)]; if (res[m]) res[m].push(bal); } inc6.push(bal - b5); }
    const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return Math.round(s[Math.floor(p * s.length)]); };
    console.log(nm, '| end of month 1:', q(res[1], .1), q(res[1], .5), q(res[1], .9), '| month 3:', q(res[3], .1), q(res[3], .5), q(res[3], .9), '| month 6:', q(res[6], .1), q(res[6], .5), q(res[6], .9), '| made in month 6:', q(inc6, .5)); } }
