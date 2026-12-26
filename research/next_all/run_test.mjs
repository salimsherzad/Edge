// PRICE TEST OF "THE REVERSE CALL DURING A MARKET-WIDE RUN" (v13.37, Dec 26). Salim's screenshots (Dec 26): the board called UP on 7 of 9 coins
// while every coin kept sliding. A one-off count that day (Coinbase candles, no prices) said the reverse call was right 57.7% after a BIG move
// when the whole market was in a run. A hit rate means nothing until it is paid for at Kalshi's real price, so this is that test.
// EVERYTHING BELOW WAS FIXED BEFORE THE FIRST RESULT (do not tune it afterwards):
//   reading time   1:00 before the round opens, only candles closed by then (same replay as test.mjs, the exact callOf the server runs)
//   a coin's run   the round now ending AND the two rounds before it all went the same way (3 rounds in a row)
//   market run     at least 7 of the 9 coins are in a run the same way (also shown: 8, 9; and 5-6 as "half the market")
//   the bet        grade A call (this round moved more than 1x its normal size) on a coin that is IN the run, during a market run:
//                  buy the REVERSE side (what the board already calls) at Kalshi's price at the end of the next round's first minute + fee
//   next to it     grade B in a run, grade A with no market run (what grade A does the rest of the time), and FOLLOWING the run instead
//   bar            500+ bets, +1.0c or more per $1 contract after the fee, above zero in all 3 thirds of the days, and t >= 3 where t is counted
//                  PER ROUND (the 7-9 coins of one round move together, so one round is one draw, not nine)
// Nothing here changes a bet, size or signal rule. Data: the same per-coin folders as test.mjs (fetch_coin.mjs, not committed).
// Run: node research/next_all/run_test.mjs <folder>   -> data/next_run_test.json
import fs from 'fs'; import { callOf, COINS, runDir, marketRun, runFee as fee, RUN_LEN, RUN_COINS } from '../../scripts/next_all.mjs'; // the run rule lives in the server's file: test and live use the same code
export const BAR = { bets: 500, per: 0.01, thirds: 3, t: 3 };
if (process.argv[1] && process.argv[1].endsWith('run_test.mjs')) {
  const D = process.argv[2] + '/', r3 = v => v == null ? null : +(+v).toFixed(3), r4 = v => v == null ? null : +(+v).toFixed(4);
  const ub = (a, t) => { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m].t <= t) lo = m + 1; else hi = m; } return lo; };
  const agg = (m1, g) => { const out = []; let cur = null; for (const b of m1) { const k = Math.floor(b.t / g) * g; if (!cur || cur.t !== k) { if (cur) out.push(cur); cur = { t: k, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v }; } else { cur.h = Math.max(cur.h, b.h); cur.l = Math.min(cur.l, b.l); cur.c = b.c; cur.v += b.v; } } if (cur) out.push(cur); return out; };
  const rows = []; // { k, s, d (reverse call), g, mv, rd (coin's run side), up, ask, bid }
  for (const x of COINS) { const dir = D + x.k + '/'; if (!fs.existsSync(dir + 'markets.json')) { console.log(x.k, 'no data'); continue; }
    const M = JSON.parse(fs.readFileSync(dir + 'markets.json', 'utf8')), C = JSON.parse(fs.readFileSync(dir + 'candles.json', 'utf8'));
    const m1 = JSON.parse(fs.readFileSync(dir + 'btc1m.json', 'utf8')).map(r => ({ t: r[0], o: r[1], h: r[2], l: r[3], c: r[4], v: r[5] })).sort((a, b) => a.t - b.t), c15 = agg(m1, 900), c60 = agg(m1, 3600); let n = 0;
    for (const mk of M) { const s = Math.round(Date.parse(mk.o) / 1000), e = Math.round(Date.parse(mk.c) / 1000); if (e - s !== 900 || s % 900) continue; const nowS = s - 60;
      const i1 = ub(m1, s - 120), i15 = ub(c15, s - 1800), i60 = ub(c60, nowS - 3600); if (i1 < 200 || i15 < 60 || i60 < 40) continue;
      const R = callOf(c15.slice(Math.max(0, i15 - 300), i15), c60.slice(Math.max(0, i60 - 300), i60), m1.slice(i1 - 150, i1), nowS); if (!R || R.w !== s) continue;
      const prev = c15.slice(i15 - 2, i15), okPrev = prev.length === 2 && prev[1].t === s - 1800 && prev[0].t === s - 2700; // the two closed rounds right before the one now ending
      const ks = (C[mk.t] || []).find(c => c[0] >= s + 60 && c[0] <= s + 120), ask = ks && ks[1], bid = ks && ks[2], okP = ask > 0.02 && ask < 0.98 && bid > 0.02 && bid < 0.98 && ask >= bid;
      rows.push({ k: x.k, s, d: R.d, g: R.g, mv: R.mv, rd: okPrev ? runDir(R.mv, prev) : 0, up: mk.res === 'yes' ? 1 : -1, ask: okP ? ask : null, bid: okP ? bid : null }); n++; }
    console.log(x.k.padEnd(5), 'rounds', n); }
  rows.sort((a, b) => a.s - b.s); const byS = new Map(); for (const r of rows) (byS.get(r.s) || byS.set(r.s, []).get(r.s)).push(r);
  for (const g of byS.values()) { const full = g.length === COINS.length, m = full ? marketRun(g.map(r => r.rd)) : { d: 0, n: 0, side: 0 }; for (const r of g) { r.full = full; r.mn = m.n; r.ms = m.side; } }
  const days = [...new Set(rows.map(r => Math.floor(r.s / 86400)))].sort((a, b) => a - b), cut = [days[Math.floor(days.length / 3)], days[Math.floor(2 * days.length / 3)]], third = r => { const d = Math.floor(r.s / 86400); return d < cut[0] ? 0 : d < cut[1] ? 1 : 2; };
  const mean = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : null;
  // side = r => +1 / -1 to buy. pnl per $1 contract after the fee at Kalshi's real price; t counted per round
  function stat(R, side) { const B = R.map(r => { const d = side(r), hit = r.up === d ? 1 : 0, price = r.ask == null ? null : d > 0 ? r.ask : 1 - r.bid; return { s: r.s, th: third(r), hit, price, pnl: price == null ? null : hit - price - fee(price) }; }), P = B.filter(b => b.pnl != null);
    const per = mean(P.map(b => b.pnl)), rs = new Map(); for (const b of P) (rs.get(b.s) || rs.set(b.s, []).get(b.s)).push(b.pnl); const rm = [...rs.values()].map(mean), m = mean(rm), sd = rm.length > 1 ? Math.sqrt(rm.reduce((s, v) => s + (v - m) ** 2, 0) / (rm.length - 1)) : null;
    const th = [0, 1, 2].map(i => ({ hit: r3(mean(B.filter(b => b.th === i).map(b => b.hit))), per: r4(mean(P.filter(b => b.th === i).map(b => b.pnl))), n: P.filter(b => b.th === i).length }));
    const o = { n: B.length, hit: r3(mean(B.map(b => b.hit))), hitThirds: th.map(t => t.hit), bets: P.length, rounds: rm.length, price: r3(mean(P.map(b => b.price))), perRound: r4(m), need: r3(mean(P.map(b => b.price + fee(b.price)))), per: r4(per), perThirds: th.map(t => t.per), nThirds: th.map(t => t.n), t: sd ? +(m / (sd / Math.sqrt(rm.length))).toFixed(1) : null };
    o.pass = !!(o.bets >= BAR.bets && o.per >= BAR.per && o.perThirds.every(v => v > 0) && o.t >= BAR.t); return o; }
  const inRun = (r, need, max = 9) => r.full && r.mn >= need && r.mn <= max && r.rd && r.rd === r.ms, rev = r => r.d, fol = r => r.rd;
  const A = r => r.g === 'A' && Math.sign(r.mv) === r.rd, Bm = r => r.g === 'B' && Math.abs(r.mv) > 0.5 && Math.sign(r.mv) === r.rd;
  const G = { // name -> [rows, side]
    'run 7+ · big move · reverse': [rows.filter(r => inRun(r, 7) && A(r)), rev],
    'run 8+ · big move · reverse': [rows.filter(r => inRun(r, 8) && A(r)), rev],
    'run 9 · big move · reverse': [rows.filter(r => inRun(r, 9) && A(r)), rev],
    'half the market (5-6) · big move · reverse': [rows.filter(r => inRun(r, 5, 6) && A(r)), rev],
    'run 7+ · medium move · reverse': [rows.filter(r => inRun(r, 7) && Bm(r)), rev],
    'run 7+ · any move · reverse': [rows.filter(r => inRun(r, 7)), r => -r.rd],
    'run 7+ · big move · FOLLOW the run': [rows.filter(r => inRun(r, 7) && A(r)), fol],
    'run 7+ · any move · FOLLOW the run': [rows.filter(r => inRun(r, 7)), fol],
    'no market run · big move · reverse (grade A the rest of the time)': [rows.filter(r => r.g === 'A' && !inRun(r, 7)), rev],
    'every grade A call': [rows.filter(r => r.g === 'A'), rev] };
  const out = { updated: new Date().toISOString(), from: new Date(rows[0].s * 1000).toISOString().slice(0, 10), to: new Date(rows.at(-1).s * 1000).toISOString().slice(0, 10), days: days.length, rounds: byS.size, calls: rows.length, bar: BAR, runLen: RUN_LEN, runCoins: RUN_COINS,
    rule: 'a coin is in a run when the round now ending and the two before it went the same way; a market run = 7+ of 9 coins in a run the same way; bet = the reverse side on a coin in the run whose round moved more than 1x its normal size; paid = Kalshi\'s real price after the next round\'s first minute + fee; t counted per round',
    marketRunRounds: [...byS.values()].filter(g => g[0].full && g[0].mn >= RUN_COINS).length, groups: Object.fromEntries(Object.entries(G).map(([k, [R, sd]]) => [k, stat(R, sd)])) };
  out.main = out.groups['run 7+ · big move · reverse']; out.follow = out.groups['run 7+ · any move · FOLLOW the run']; out.pass = Object.entries(out.groups).filter(x => x[1].pass).map(x => x[0]);
  out.verdict = out.main.pass ? 'PASSED the bar on past rounds: runs as a practice stream next, never real money by itself' : out.main.per > 0 && out.main.perRound > 0 && out.main.perThirds.every(v => v > 0) ? 'ahead on past rounds but NOT past the bar: a lead only' : 'NOT PROVEN: the reverse call is right more often in a market run, but after Kalshi\'s price and fee it is not ahead in every period or round by round; going WITH the run is clearly worse';
  fs.writeFileSync(new URL('../../data/next_run_test.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
  for (const [k, s] of Object.entries(out.groups)) console.log(k.padEnd(62), 'n', String(s.n).padStart(6), 'right', (s.hit * 100).toFixed(1) + '%', '(' + s.hitThirds.map(v => v == null ? '-' : (v * 100).toFixed(1)).join(' / ') + ')', '| bets', s.bets, 'rounds', s.rounds, 'paid', s.price, 'need', s.need, 'per', s.per == null ? '-' : (s.per * 100).toFixed(2) + 'c', '(' + s.perThirds.map(v => v == null ? '-' : (v * 100).toFixed(2)).join(' / ') + ')', 'per round', s.perRound == null ? '-' : (s.perRound * 100).toFixed(2) + 'c', 't', s.t, s.pass ? 'PASS' : '');
  console.log('market-run rounds', out.marketRunRounds, 'of', out.rounds, '|', out.verdict); }
