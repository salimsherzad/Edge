// OUR OWN 15-MINUTE READ: past test of the core formula (Dec 21). Salim: "do our own reading from the real price; Kalshi's price is only
// one confluence". The read: chance the coin finishes above Kalshi's target = how far the real price is from the target, measured in
// "normal moves for the time that is left" (z = ln(price / target) / (1-minute move size x sqrt(minutes left + 0.5))), turned into a chance
// with the bell curve. 1-minute move size = standard deviation of the last 60 one-minute moves. Nothing else is fitted.
// Checks on Kalshi's own targets and results (settled KX<coin>15M markets, ~64 days) with Coinbase 1-minute prices:
//   calibration (when it says 80%, does it happen ~80%?), right-side share and error (Brier) at 10 / 5 / 2 minutes left, two halves, and
//   whether the last 3 minutes' direction adds anything when the price sits near the target (|z| < 0.5).
// Run: node research/kalshi15_own/past_test.mjs [COIN=BTC] [days=64]  -> research/kalshi15_own/past_test_<COIN>.json
import fs from 'fs';
import { phi, ownUp, volOf } from '../../scripts/kalshi15_own.mjs';
const COIN = process.argv[2] || 'BTC', DAYS = +(process.argv[3] || 64), sleep = ms => new Promise(r => setTimeout(r, ms));
const API = 'https://api.elections.kalshi.com/trade-api/v2';
async function gj(u) { for (let a = 0; a < 6; a++) { try { const r = await fetch(u, { signal: AbortSignal.timeout(30000), headers: { 'user-agent': 'edge-research' } }); if (r.ok) return await r.json(); } catch (e) { } await sleep(2000 * (a + 1)); } return null; }
const since = Math.floor(Date.now() / 1000) - DAYS * 86400; let cur = '', mk = [];
for (let p = 0; p < 15; p++) { const j = await gj(`${API}/markets?series_ticker=KX${COIN}15M&status=settled&min_close_ts=${since}&limit=1000${cur ? '&cursor=' + cur : ''}`); if (!j) break; mk.push(...(j.markets || []).filter(m => m.result === 'yes' || m.result === 'no').map(m => ({ c: Date.parse(m.close_time) / 1000, k: +m.floor_strike, up: m.result === 'yes' ? 1 : 0 }))); cur = j.cursor; if (!cur || !(j.markets || []).length) break; await sleep(400); }
mk.sort((a, b) => a.c - b.c); const t0 = mk[0].c - 7200, t1 = mk.at(-1).c, C = new Map();
for (let s = t0; s < t1; s += 300 * 60) { const j = await gj(`https://api.exchange.coinbase.com/products/${COIN}-USD/candles?granularity=60&start=${new Date(s * 1000).toISOString()}&end=${new Date(Math.min(t1, s + 300 * 60) * 1000).toISOString()}`); for (const [t, l, h, o, c] of j || []) C.set(t, c); await sleep(140); }
console.log(COIN, 'markets', mk.length, 'candles', C.size);
const closes = (t, n) => { const a = []; for (let i = n; i >= 1; i--) { const v = C.get(t - i * 60); if (v != null) a.push(v); } return a; }; // n one-minute closes ending at time t
const LEFT = [10, 5, 2], out = { coin: COIN, updated: new Date().toISOString(), from: new Date(mk[0].c * 1000).toISOString().slice(0, 10), to: new Date(t1 * 1000).toISOString().slice(0, 10), markets: mk.length, left: {} };
for (const L of LEFT) { const R = [];
  for (const m of mk) { const t = m.c - L * 60, a = closes(t, 61); if (a.length < 50 || !(m.k > 0)) continue; const px = a.at(-1), vol = volOf(a), p = ownUp(px, m.k, vol, L); if (p == null) continue;
    const mom = a.length > 3 ? Math.sign(px - a.at(-4)) : 0, z = Math.log(px / m.k) / (vol * Math.sqrt(L + 0.5)); R.push({ p, up: m.up, mom, z, t: m.c }); }
  const stat = A => { const n = A.length; if (!n) return { n: 0 }; return { n, right: +(A.filter(x => (x.p >= 0.5) === (x.up === 1)).length / n * 100).toFixed(1), brier: +(A.reduce((s, x) => s + (x.p - x.up) ** 2, 0) / n).toFixed(4) }; };
  const h = Math.floor(R.length / 2), bins = [0, .1, .2, .3, .4, .5, .6, .7, .8, .9, 1.0001].slice(0, -1).map((lo, i) => { const A = R.filter(x => x.p >= lo && x.p < lo + 0.1 + (i === 9 ? 1e-9 : 0)); return { said: A.length ? +(A.reduce((s, x) => s + x.p, 0) / A.length * 100).toFixed(0) : null, was: A.length ? +(A.filter(x => x.up).length / A.length * 100).toFixed(0) : null, n: A.length }; });
  const near = R.filter(x => Math.abs(x.z) < 0.5 && x.mom !== 0), momRight = near.length ? +(near.filter(x => (x.mom > 0) === (x.up === 1)).length / near.length * 100).toFixed(1) : null, nearBase = near.length ? +(near.filter(x => (x.p >= 0.5) === (x.up === 1)).length / near.length * 100).toFixed(1) : null;
  const sure = R.filter(x => x.p >= 0.8 || x.p <= 0.2);
  out.left[L] = { ...stat(R), halves: [stat(R.slice(0, h)), stat(R.slice(h))], coinFlipBrier: 0.25, bins, sure: stat(sure), near: { n: near.length, readRight: nearBase, last3minRight: momRight } };
  console.log(`${L} min left: n ${R.length} right ${out.left[L].right}% (halves ${out.left[L].halves.map(x => x.right)}) brier ${out.left[L].brier} | sure (80%+) ${out.left[L].sure.n} right ${out.left[L].sure.right}% | near target ${near.length}: read ${nearBase}% vs last-3-min direction ${momRight}%`);
  console.log('   said -> was:', bins.map(b => `${b.said}->${b.was} (${b.n})`).join('  ')); }
fs.writeFileSync(new URL(`past_test_${COIN}.json`, import.meta.url), JSON.stringify(out, null, 1));
