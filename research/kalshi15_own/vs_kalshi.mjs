// OUR OWN 15-MINUTE READ vs KALSHI'S PRICE, on the past (Dec 21). Question: does our read know anything Kalshi's price does not?
// Fixed before the first run:
//   A. Error (Brier) of our read and of Kalshi's middle price at 10 / 5 / 2 minutes left, same Bitcoin rounds, paired by round (t score).
//   B. Mix: logit(Kalshi) + w x (logit(own) - logit(Kalshi)); w chosen on the first half (0 .. 1 in steps of 0.05), judged on the second half only.
//   C. Bet: our read says 5+ (or 10+) points more than the asked price -> buy that side, hold to the result. Fee 7% x p x (1-p) rounded up to
//      a cent on 100 contracts. Paid two ways: the ask at the moment of the read, and the ask one minute later (a late fill).
//      PASS = profit after fees in all 3 thirds with BOTH prices, and t of 2 or more.
// Same moment on both sides: Coinbase 1-minute close and Kalshi 1-minute quote that end at the same second.
// Data: research/kalshi_lab/fetch.mjs (data/markets.json, candles.json, btc1m.json). Run: node research/kalshi15_own/vs_kalshi.mjs [data folder] [COIN=BTC]
// Other coins (fixed before their first run): same rule, data from fetch_coin.mjs; seven more tries, so the bet bar there is t of 3 or more.
import fs from 'fs'; import zlib from 'zlib';
import { ownUp, volOf } from '../../scripts/kalshi15_own.mjs';
const D = (process.argv[2] || new URL('../kalshi_lab/data', import.meta.url).pathname) + '/';
const COIN = process.argv[3] || 'BTC';
const load = n => JSON.parse(fs.existsSync(D + n) ? fs.readFileSync(D + n) : zlib.gunzipSync(fs.readFileSync(D + n + '.gz')));
const M = load('markets.json').sort((a, b) => Date.parse(a.c) - Date.parse(b.c)), K = load('candles.json'), P = new Map(load('btc1m.json').map(b => [b[0], b[4]]));
const mean = a => a.reduce((s, x) => s + x, 0) / a.length, tOf = a => { const m = mean(a), sd = Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); return m / (sd / Math.sqrt(a.length)); };
const clip = p => Math.min(0.99, Math.max(0.01, p)), lg = p => Math.log(clip(p) / (1 - clip(p))), sg = x => 1 / (1 + Math.exp(-x)), r4 = x => +x.toFixed(4), fee = p => Math.ceil(7 * p * (1 - p)) / 100;
const out = { coin: COIN, updated: new Date().toISOString(), from: null, to: null, left: {} };
for (const L of [10, 5, 2]) { const R = [];
  for (const m of M) { const c = Date.parse(m.c) / 1000, t = c - L * 60, q = K[m.t]; if (!q || !(m.k > 0)) continue; const at = s => q.find(x => x[0] === s), q0 = at(t), q1 = at(t + 60); if (!q0 || !(q0[1] > 0) || !(q0[2] > 0) || q0[1] <= q0[2]) continue;
    const a = []; for (let i = 61; i >= 1; i--) { const v = P.get(t - i * 60); if (v != null) a.push(v); } if (a.length < 50 || P.get(t - 60) == null) continue; // the last closed price must be the one at the read
    const o = ownUp(a.at(-1), m.k, volOf(a), L); if (o == null) continue; R.push({ c, o: clip(o), k: (q0[1] + q0[2]) / 2, ask: q0[1], bid: q0[2], q1, up: m.res === 'yes' ? 1 : 0 }); }
  const B = (A, f) => mean(A.map(x => (f(x) - x.up) ** 2)), h = R.length >> 1, A1 = R.slice(0, h), A2 = R.slice(h), mix = w => x => sg(lg(x.k) + w * (lg(x.o) - lg(x.k)));
  let w = 0, bb = 9; for (let i = 0; i <= 20; i++) { const v = B(A1, mix(i / 20)); if (v < bb) { bb = v; w = i / 20; } }
  const bets = {}; for (const E of [0.05, 0.10]) for (const late of [0, 1]) { const T = [];
    for (const x of R) { const no = 1 - x.bid, side = x.o - x.ask >= E ? 1 : (1 - x.o) - no >= E ? -1 : 0; if (!side) continue; let p = side > 0 ? x.ask : no; if (late) { if (!x.q1 || !(x.q1[1] > 0) || !(x.q1[2] > 0)) continue; p = side > 0 ? x.q1[1] : 1 - x.q1[2]; } if (!(p > 0 && p < 1)) continue; T.push({ c: x.c, p, pnl: ((side > 0) === (x.up === 1) ? 1 : 0) - p - fee(p) }); }
    if (T.length < 30) { bets[`${E * 100}pts ${late ? 'a minute later' : 'at the read'}`] = { n: T.length }; continue; }
    const c0 = R[0].c, span = (R.at(-1).c - c0) / 3 + 1, th = [0, 1, 2].map(i => T.filter(x => Math.floor((x.c - c0) / span) === i));
    bets[`${E * 100}pts ${late ? 'a minute later' : 'at the read'}`] = { n: T.length, won: r4(T.filter(x => x.pnl > 0).length / T.length), avgPrice: r4(mean(T.map(x => x.p))), centsPerContract: +(mean(T.map(x => x.pnl)) * 100).toFixed(2), t: +tOf(T.map(x => x.pnl)).toFixed(2), thirds: th.map(a => a.length ? +(mean(a.map(x => x.pnl)) * 100).toFixed(2) : null) }; }
  const d = A => A.map(x => (x.o - x.up) ** 2 - (x.k - x.up) ** 2), right = f => +(R.filter(x => (f(x) >= 0.5) === (x.up === 1)).length / R.length * 100).toFixed(1);
  out.from ||= new Date(R[0].c * 1000).toISOString().slice(0, 10); out.to = new Date(R.at(-1).c * 1000).toISOString().slice(0, 10);
  out.left[L] = { rounds: R.length, own: { right: right(x => x.o), brier: r4(B(R, x => x.o)) }, kalshi: { right: right(x => x.k), brier: r4(B(R, x => x.k)) }, ownMinusKalshi: { all: r4(mean(d(R))), t: +tOf(d(R)).toFixed(2), halves: [r4(mean(d(A1))), r4(mean(d(A2)))] },
    mix: { ownWeight: w, secondHalf: { mix: r4(B(A2, mix(w))), kalshi: r4(B(A2, x => x.k)), t: w === 0 ? null : +tOf(A2.map(x => (mix(w)(x) - x.up) ** 2 - (x.k - x.up) ** 2)).toFixed(2) } }, bets }; }
const RF = new URL('vs_kalshi_results.json', import.meta.url), all = fs.existsSync(RF) ? JSON.parse(fs.readFileSync(RF)) : {}; all[COIN] = out;
fs.writeFileSync(RF, JSON.stringify(all, null, 1));
for (const L of [10, 5, 2]) { const x = out.left[L]; console.log(COIN, L + ' min', x.rounds, 'right', x.own.right, 'vs', x.kalshi.right, '| error', x.own.brier, 'vs', x.kalshi.brier, 't', x.ownMinusKalshi.t, '| mix w', x.mix.ownWeight, 't', x.mix.secondHalf.t, '|', Object.entries(x.bets).map(([k, b]) => `${k}: ${b.n} ${b.centsPerContract}c t${b.t} [${b.thirds}]`).join(' ; ')); }
