// OUR 15-MINUTE CALL, past test (Dec 25, v13.26). Salim: "predict where the round closes from all the confluences, not where it is now".
// The call (call_lib.mjs): a chance of UP learned from the coin's own candles: price vs target, momentum of the last
// 1 / 3 / 5 / 15 minutes, the hour and 4-hour trend, how the last two rounds closed, volume burst, place in the hour's range. No Kalshi price in it.
// FIXED BEFORE THE FIRST RESULT:
//  - Walk-forward: Kalshi's Bitcoin rounds in time order, cut in 6 equal parts. Part 1 only teaches. For parts 2-6 the weights are fitted on
//    ALL earlier parts and the calls are made on the part itself (rounds the weights never saw). One fit per "minutes left" (14 / 12 / 10 / 7 / 5 / 3).
//  - Three forecasts are compared on the same rounds: OUR CALL, the OLD READ (position only) and KALSHI'S PRICE (middle of bid and ask).
//    Score = squared miss (lower is better) and "side right" (how often the side it leans to closed that way).
//  - The call REPLACES the old read on the board if its squared miss is lower in at least 4 of the 5 test parts at 14, 10 and 5 minutes left.
//  - MONEY TEST (the only thing that says "we can win"): whenever our call is 5+ points above the full cost of a side (Kalshi's ask + fee
//    rounded up, asks 10-90c), buy that side on paper, one bet a round per horizon; control = the other side. A horizon PASSES with 200+ bets,
//    +1.0c or more a contract, 4 of 5 test parts up, t >= 2 by day, and ahead of the control. Only a passing horizon may show "BET".
// Data: research/kalshi_lab/data (run research/kalshi_lab/fetch.mjs first for the newest rounds). Run: node research/kalshi15_own/call_test.mjs
import fs from 'fs'; import zlib from 'zlib';
import { featsOf, baseUp, callUp, fit, fee, FEATS, LEFTS } from './call_lib.mjs';
const D = (process.argv[2] || new URL('../kalshi_lab/data', import.meta.url).pathname) + '/';
const load = n => JSON.parse(fs.existsSync(D + n) ? fs.readFileSync(D + n) : zlib.gunzipSync(fs.readFileSync(D + n + '.gz')));
const M = load('markets.json').filter(m => m.k > 0 && (m.res === 'yes' || m.res === 'no')).sort((a, b) => Date.parse(a.c) - Date.parse(b.c)), K = load('candles.json'), P = new Map(load('btc1m.json').map(b => [b[0], b]));
const mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0, r4 = x => +(+x).toFixed(4), PARTS = 6, EDGE = 0.05;
const byClose = new Map(M.map(m => [Date.parse(m.c) / 1000, m])), sgn = m => m ? (m.res === 'yes' ? 1 : -1) : 0;
const c0 = Date.parse(M[0].c) / 1000, span = (Date.parse(M.at(-1).c) / 1000 - c0) / PARTS + 1, partOf = c => Math.floor((c - c0) / span);
const out = { updated: new Date().toISOString(), coin: 'BTC', from: M[0].c.slice(0, 10), to: M.at(-1).c.slice(0, 10), rounds: M.length, parts: PARTS, edge: EDGE, left: {}, models: {} };
let replaceOK = true; const tClus = d => { const v = Object.values(d), ss = Math.sqrt(v.reduce((a, x) => a + x * x, 0)); return ss ? +(v.reduce((a, x) => a + x, 0) / ss).toFixed(2) : 0; };
for (const L of LEFTS) { const R = [];
  for (const m of M) { const c = Date.parse(m.c) / 1000, o = c - 900, t = c - L * 60, f = featsOf(P, t, m.k, L, sgn(byClose.get(o)), sgn(byClose.get(o - 900))); if (!f) continue;
    const q = (K[m.t] || []).find(x => x[0] === t), ask = q && q[1] > 0 ? q[1] : null, bid = q && q[2] > 0 ? q[2] : null;
    R.push({ c, part: partOf(c), day: m.c.slice(0, 10), f, up: m.res === 'yes' ? 1 : 0, ask, bid, mid: ask && bid && ask > bid ? (ask + bid) / 2 : null }); }
  const T = []; for (let i = 1; i < PARTS; i++) { const model = fit(R.filter(x => x.part < i)); for (const x of R.filter(x => x.part === i)) { x.p = callUp(model, x.f); x.b = baseUp(x.f); T.push(x); } }
  const W = T.filter(x => x.mid != null), sq = (A, g) => mean(A.map(x => (g(x) - x.up) ** 2)), right = (A, g) => mean(A.map(x => ((g(x) >= 0.5) === (x.up === 1)) ? 1 : 0));
  const per = []; for (let i = 1; i < PARTS; i++) { const A = W.filter(x => x.part === i); per.push({ n: A.length, call: r4(sq(A, x => x.p)), old: r4(sq(A, x => x.b)), kalshi: r4(sq(A, x => x.mid)) }); }
  const ahead = per.filter(p => p.call < p.old).length, aheadK = per.filter(p => p.call < p.kalshi).length;
  // money test
  const bets = [], ctl = []; for (const x of W) { if (!(x.ask >= 0.10 && x.ask <= 0.90)) continue; const cy = x.ask + fee(x.ask), cn = (1 - x.bid) + fee(1 - x.bid);
    if (x.p - cy >= EDGE) { bets.push({ x, pnl: x.up - cy, side: 1 }); ctl.push((1 - x.up) - cn); } else if ((1 - x.p) - cn >= EDGE) { bets.push({ x, pnl: (1 - x.up) - cn, side: -1 }); ctl.push(x.up - cy); } }
  const bd = {}, bp = [0, 0, 0, 0, 0], bn = [0, 0, 0, 0, 0]; for (const b of bets) { bd[b.x.day] = (bd[b.x.day] || 0) + b.pnl; bp[b.x.part - 1] += b.pnl; bn[b.x.part - 1]++; }
  const ev = mean(bets.map(b => b.pnl)), up = bp.filter(v => v > 0).length, t = tClus(bd), pass = bets.length >= 200 && ev >= 0.01 && up >= 4 && t >= 2 && ev > mean(ctl);
  out.left[L] = { n: W.length, sq: { call: r4(sq(W, x => x.p)), old: r4(sq(W, x => x.b)), kalshi: r4(sq(W, x => x.mid)) }, right: { call: r4(right(W, x => x.p)), old: r4(right(W, x => x.b)), kalshi: r4(right(W, x => x.mid)) }, parts: per, ahead, aheadKalshi: aheadK,
    differ: (() => { const A = W.filter(x => (x.p >= 0.5) !== (x.mid >= 0.5)); return { n: A.length, callRight: r4(right(A, x => x.p)) }; })(),
    money: { bets: bets.length, won: r4(mean(bets.map(b => b.pnl > 0 ? 1 : 0))), ev: r4(ev), ctl: r4(mean(ctl)), parts: bp.map((v, i) => bn[i] ? r4(v / bn[i]) : 0), up, t, pass } };
  if ([14, 10, 5].includes(L) && ahead < 4) replaceOK = false;
  out.models[L] = fit(R); out.models[L].n = R.length; // the live weights: every round on file
  const o = out.left[L]; console.log(`${String(L).padStart(2)} min left  n ${o.n}  miss call ${o.sq.call} old ${o.sq.old} kalshi ${o.sq.kalshi}  ahead of old ${ahead}/5, of Kalshi ${aheadK}/5 | right call ${(o.right.call * 100).toFixed(1)} old ${(o.right.old * 100).toFixed(1)} kalshi ${(o.right.kalshi * 100).toFixed(1)} | differ ${o.differ.n}, call right ${(o.differ.callRight * 100).toFixed(1)} | money ${o.money.bets} bets ${(o.money.ev * 100).toFixed(2)}c ctl ${(o.money.ctl * 100).toFixed(2)}c parts ${o.money.parts.map(v => (v * 100).toFixed(1)).join(' / ')} t ${t} ${pass ? 'PASS' : 'no'}`); }
out.replace = replaceOK; out.pass = LEFTS.filter(L => out.left[L].money.pass);
console.log('weights (5 min left):', JSON.stringify(out.models[5].w)); console.log('weights (14 min left):', JSON.stringify(out.models[14].w)); console.log('replace old read:', replaceOK, '| money pass:', out.pass.join(',') || 'none', '|', out.from, '->', out.to, out.rounds);
fs.writeFileSync(new URL('./call_test_results.json', import.meta.url), JSON.stringify(out, null, 1));
