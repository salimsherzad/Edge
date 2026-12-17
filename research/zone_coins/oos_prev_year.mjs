// ZONE ON THE YEAR BEFORE (Dec 17). Every honest Zone study so far (studies.mjs, test.mjs) used Dec 2025 - Dec 2026, the same year the
// Friday 1.5x window and the "skip London / weekends" idea were found on. This runs the SAME live rule (scripts/zone_coins_lib.mjs,
// honest 1-minute replay of the fill candle, $30 per coin, robot gates) on the year BEFORE: about Dec 2024 - Dec 2025. No number here
// was fitted on this data. Bitcoin only.
// RULES FIXED BEFORE THE FIRST RUN:
//   (1) Friday 08-16 UTC 1.5x size keeps only if, on this year, those trades make money after cost AND beat 90% of random picks of the
//       same count. Otherwise the robot and the app go back to 1x.
//   (2) "Skip London (08-13 UTC) and weekends" becomes a rule only if the rest makes money after cost on this year AND does better than
//       all trades in 4+ of 6 periods AND beats 90% of random skips of the same count.
//   (3) If Zone as a whole loses after cost on this year too, it is reported as no edge in two separate years (no other conclusion).
// Run: node research/zone_coins/oos_prev_year.mjs [fetch]   (fetch = download candles first; cached in data/BTC_prev*.json.gz, not committed)
// Output: research/zone_coins/oos_prev_year_results.json
import fs from 'fs'; import zlib from 'zlib';
import { zoneTrades, SPACE, E } from '../../scripts/zone_coins_lib.mjs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const END = Date.UTC(2025, 11, 12) / 1000, DAYS = 372, START = END - DAYS * 86400;   // ends where the current year's data starts
const F = new URL('data/BTC_prev.json.gz', import.meta.url), FM = new URL('data/BTC_prev_m1.json.gz', import.meta.url);
async function get(url) { for (let k = 0; k < 5; k++) { try { const r = await fetch(url, { headers: { 'user-agent': 'edge-research' } }); const j = await r.json(); if (Array.isArray(j)) return j; } catch {} await sleep(1500 * (k + 1)); } return []; }
async function cb(g) { const out = new Map();
  for (let s = START; s < END; s += 300 * g) { const e = Math.min(END, s + 300 * g);
    for (const [t, l, h, o, c, v] of await get(`https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=${g}&start=${new Date(s * 1000).toISOString()}&end=${new Date(e * 1000).toISOString()}`)) out.set(t, { t, o, h, l, c, v });
    await sleep(120); }
  return [...out.values()].sort((a, b) => a.t - b.t); }
if (process.argv[2] === 'fetch' || !fs.existsSync(F)) { const c15 = await cb(900), c60 = await cb(3600); fs.writeFileSync(F, zlib.gzipSync(JSON.stringify({ c15, c60 }))); console.log('candles', c15.length, c60.length); }
const { c15, c60 } = JSON.parse(zlib.gunzipSync(fs.readFileSync(F)));
let M = {}; try { M = JSON.parse(zlib.gunzipSync(fs.readFileSync(FM))); } catch {}
{ const need = [...new Set(zoneTrades(c15, c60, { same: 'robot', gates: false }).map(x => x.t))].filter(t => !M[t]); let n = 0;
  for (const t of need) { const j = await get(`https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=60&start=${new Date(t * 1000).toISOString()}&end=${new Date((t + 840) * 1000).toISOString()}`);
    M[t] = j.map(([tt, l, h, o, cc]) => [tt, o, h, l, cc]).sort((a, b) => a[0] - b[0]); if (++n % 200 === 0) fs.writeFileSync(FM, zlib.gzipSync(JSON.stringify(M))); await sleep(110); }
  if (n) { fs.writeFileSync(FM, zlib.gzipSync(JSON.stringify(M))); console.log('fill candles fetched', n); } }
const m1 = new Map(Object.entries(M).map(([t, a]) => [+t, a.map(([tt, o, h, l, c]) => ({ t: tt, o, h, l, c }))]));

const P = 6, COST = 30, r0 = x => Math.round(x), r2 = x => Math.round(x * 100) / 100;
const raw = zoneTrades(c15, c60, { same: 'm1', m1, gates: false }).filter(x => x.how);
const last = { 1: -Infinity, '-1': -Infinity }, spaced = raw.filter(x => { if (x.t < last[x.d] + SPACE) return false; last[x.d] = x.t; return true; });
let busy = 0; const T = spaced.filter(x => { if (x.t < busy) return false; busy = Math.max(busy, x.exitT || Infinity); return true; });
const t0 = c15[0].t, t1 = c15.at(-1).t + 900, per = t => Math.min(P - 1, Math.floor((t - t0) / (t1 - t0) * P));
const usd = x => (x.exitPx - x.e) * x.d - COST, sum = A => A.reduce((a, x) => a + usd(x), 0);
const stat = A => A.length ? { n: A.length, win: r0(A.filter(x => usd(x) > 0).length / A.length * 100), usd: r0(sum(A) / A.length), total: r0(sum(A)) } : { n: 0 };
const byP = A => Array.from({ length: P }, (_, p) => stat(A.filter(x => per(x.t) === p)));
const g = A => ({ ...stat(A), periods: byP(A).map(s => s.usd ?? null), periodsUp: byP(A).filter(s => s.n && s.usd > 0).length });
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, U = T.map(usd);
const aheadMean = (k, mean) => { let b = 0; for (let i = 0; i < 2000; i++) { let s = 0; for (let j = 0; j < k; j++) s += U[Math.floor(rnd() * U.length)]; if (s / k < mean) b++; } return r2(b / 2000); };
const hr = x => new Date(x.t * 1000).getUTCHours(), wd = x => new Date(x.t * 1000).getUTCDay();
const out = { updated: new Date().toISOString(), from: new Date(t0 * 1000).toISOString().slice(0, 10), to: new Date(t1 * 1000).toISOString().slice(0, 10),
  count: 'honest (1-minute replay of the fill candle), robot gates, $30 per coin', all: g(T), oldCount: stat(zoneTrades(c15, c60, { same: 'robot' }).filter(x => x.how)) };
// (1) Friday window
{ const inW = T.filter(x => E.expiryWin(x.t)), s = stat(inW); out.friday = { ...g(inW), aheadOfRandom: inW.length ? aheadMean(inW.length, s.usd) : null };
  out.friday.keep = s.n > 0 && s.usd > 0 && out.friday.aheadOfRandom >= 0.9; }
// (2) skip London + weekends
{ const keep = T.filter(x => !(hr(x) >= 8 && hr(x) < 13) && ![0, 6].includes(wd(x))), skip = T.length - keep.length, G = g(keep), A = byP(T);
  const better = byP(keep).filter((s, p) => s.n && (s.total ?? 0) > (A[p].total ?? 0)).length;
  let b = 0; for (let i = 0; i < 2000; i++) { const idx = new Set(); while (idx.size < skip) idx.add(Math.floor(rnd() * T.length)); let s = 0; T.forEach((x, k) => { if (!idx.has(k)) s += usd(x); }); if (s < sum(keep)) b++; }
  out.skipLondonWeekend = { ...G, skipped: skip, periodsBetterThanAll: better, aheadOfRandom: r2(b / 2000) }; out.skipLondonWeekend.pass = G.total > 0 && better >= 4 && b / 2000 >= 0.9;
  out.london = g(T.filter(x => hr(x) >= 8 && hr(x) < 13)); out.weekend = g(T.filter(x => [0, 6].includes(wd(x)))); out.newYork = g(T.filter(x => hr(x) >= 13 && hr(x) < 21)); }
out.verdict = [out.all.total > 0 ? 'Zone made money after cost on the year before' : 'Zone lost after cost on the year before too: no edge in two separate years',
  out.friday.keep ? 'Friday 1.5x holds on unseen data' : 'Friday 1.5x does NOT hold on unseen data: back to 1x',
  out.skipLondonWeekend.pass ? 'skip London + weekends passes' : 'skip London + weekends does not pass'].join('; ');
fs.writeFileSync(new URL('oos_prev_year_results.json', import.meta.url), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
