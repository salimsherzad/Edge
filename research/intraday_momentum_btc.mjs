// OUTSIDE IDEA (Dec 17): "Bitcoin intraday time-series momentum" (Shen, Urquhart & Wang, Financial Review 2022; after Gao et al.'s
// "first half-hour predicts the last half-hour" in stocks). Claim: Bitcoin's return earlier in the UTC day predicts the LAST half-hour
// (23:30-24:00 UTC). Tested here on two separate years of Coinbase 15-min candles (Dec 2024 - Dec 2026), nothing fitted.
// RULES FIXED BEFORE THE FIRST RUN (two plain versions, both from the paper's idea, no thresholds):
//   A: at 23:30 UTC trade in the direction of the FIRST half-hour (00:00-00:30), exit 00:00.  B: same with the day so far (00:00-23:30).
//   Futures: $30 per BTC cost. Kalshi view: hit rate of the 23:30 and 23:45 15-min windows (a 50c bet needs about 54%+ to beat the fee).
//   PASS = profit after cost in BOTH years, in 8+ of 12 two-month periods, and ahead of 95% of random directions. Otherwise rejected.
// Data: research/zone_coins/data/BTC_prev.json.gz (oos_prev_year.mjs) + BTC.json.gz (zone_coins/fetch.mjs). Output: intraday_momentum_results.json
import fs from 'fs'; import zlib from 'zlib';
const rd = f => JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL('zone_coins/data/' + f, import.meta.url)))).c15;
const m = new Map(); for (const b of [...rd('BTC_prev.json.gz'), ...rd('BTC.json.gz')]) m.set(b.t, b);
const C = [...m.values()].sort((a, b) => a.t - b.t), at = new Map(C.map(b => [b.t, b]));
const days = [...new Set(C.map(b => b.t - b.t % 86400))];
const COST = 30, rows = [];
for (const d of days) { const o0 = at.get(d), h1 = at.get(d + 1800 - 900), e = at.get(d + 84600), e2 = at.get(d + 85500), x = at.get(d + 85500);
  if (!o0 || !h1 || !e || !e2 || !x) continue;
  const first = h1.c - o0.o, sofar = e.o - o0.o, last = x.c - e.o, w1 = e.c - e.o, w2 = x.c - x.o;
  rows.push({ d, first: Math.sign(first), sofar: Math.sign(sofar), last, w1, w2, px: e.o }); }
const P = 12, t0 = rows[0].d, t1 = rows.at(-1).d + 86400, per = t => Math.min(P - 1, Math.floor((t - t0) / (t1 - t0) * P)), yr = t => t < Date.UTC(2025, 11, 12) / 1000 ? 0 : 1;
let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const test = k => { const T = rows.filter(r => r[k]), usd = T.map(r => r[k] * r.last - COST), tot = usd.reduce((a, b) => a + b, 0);
  const byP = Array.from({ length: P }, (_, p) => Math.round(T.reduce((a, r, i) => a + (per(r.d) === p ? usd[i] : 0), 0)));
  const byY = [0, 1].map(y => Math.round(T.reduce((a, r, i) => a + (yr(r.d) === y ? usd[i] : 0), 0)));
  let b = 0; for (let i = 0; i < 2000; i++) { let s = 0; for (const r of T) s += (rnd() < 0.5 ? 1 : -1) * r.last - COST; if (s < tot) b++; }
  const hit = (w) => Math.round(T.filter(r => Math.sign(r[w]) === r[k]).length / T.length * 1000) / 10;
  const res = { n: T.length, perTrade: Math.round(tot / T.length), beforeCost: Math.round(tot / T.length + COST), years: byY, periodsUp: byP.filter(v => v > 0).length, periods: byP, aheadOfRandom: b / 2000, kalshiHit2330: hit('w1'), kalshiHit2345: hit('w2') };
  res.pass = byY.every(v => v > 0) && res.periodsUp >= 8 && res.aheadOfRandom >= 0.95; return res; };
const out = { updated: new Date().toISOString(), from: new Date(t0 * 1000).toISOString().slice(0, 10), to: new Date(t1 * 1000).toISOString().slice(0, 10), days: rows.length, A_firstHalfHour: test('first'), B_daySoFar: test('sofar') };
out.verdict = out.A_firstHalfHour.pass || out.B_daySoFar.pass ? 'PASS: queue for the robot' : 'REJECTED: no edge after cost on Coinbase 2024-2026';
fs.writeFileSync(new URL('intraday_momentum_results.json', import.meta.url), JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
