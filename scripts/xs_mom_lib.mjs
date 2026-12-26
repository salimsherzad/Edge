// COIN STRENGTH (cross-sectional momentum) - pure maths, shared by research/xs_momentum/test.mjs and the selftest. No orders, no keys.
// Idea from outside: Liu, Tsyvinski & Wu, "Common Risk Factors in Cryptocurrency" (NBER w25882, Journal of Finance 2022): each week sort coins by
// their return of the last 1 / 2 / 3 / 4 weeks, hold the strongest fifth, sell short the weakest fifth for one week. Their sample: 2014-2018,
// strongest for 3 weeks (4.1% a week before costs) and only among LARGE coins.
// RULES FIXED BEFORE THE FIRST RUN (Dec 26 2026), nothing tuned:
//   coins = the 10 large Coinbase coins already on file since Dec 7 (research/daily_crypto.json); week = Monday 00:00 UTC (open of Monday's daily candle);
//   a coin counts in a week when it has the 5 Monday prices before and the one after; 6+ coins needed; q = fifth of the coins (at least 1);
//   long the q strongest, short the q weakest, equal money, half the money each side; held one week; cost 0.10% of everything traded.
//   VERDICT RULE = the 3-week version (the paper's strongest). 1 / 2 / 4 weeks are shown, they decide nothing.
//   PASS = profit after cost in all 3 thirds AND in the last 104 weeks AND t >= 2 AND ahead of 95% of random picks (same count, same weeks, before cost).
//   Forward record = weeks that START on or after FORWARD_FROM (never seen when the rule was written).
export const COINS = ['BTC-USD', 'ETH-USD', 'SOL-USD', 'LTC-USD', 'BCH-USD', 'LINK-USD', 'XRP-USD', 'DOGE-USD', 'ADA-USD', 'AVAX-USD'];
export const LOOKS = [1, 2, 3, 4], VERDICT_K = 3, COST = 0.001, MIN_COINS = 6, HIST = 4, FORWARD_FROM = '2026-12-28';
export const BAR = { thirds: 3, lastWeeks: 104, t: 2, random: 95 };
const WEEK = 7 * 86400;
export const isMonday = t => t % 86400 === 0 && new Date(t * 1000).getUTCDay() === 1;
export const day = t => new Date(t * 1000).toISOString().slice(0, 10);
// Monday 00:00 UTC prices per coin: Map(mondayTime -> price)
export function mondays(D, coins = COINS) { const P = {}; for (const c of coins) { P[c] = new Map(); for (const b of D[c] || []) if (isMonday(b.t) && b.o > 0) P[c].set(b.t, b.o); } return P; }
// every week that can be traded: { t, coins: [{ c, look: {1:..,2:..,3:..,4:..}, next }] }; openWeek = true adds the newest Monday (no result yet)
export function weeksOf(P, openWeek = false) { const all = new Set(); for (const c in P) for (const t of P[c].keys()) all.add(t); const out = [];
  for (const t of [...all].sort((a, b) => a - b)) { const rows = [];
    for (const c in P) { const p = P[c].get(t), nx = P[c].get(t + WEEK); if (!(p > 0)) continue; if (!(nx > 0) && !openWeek) continue; let ok = true; const look = {};
      for (let k = 1; k <= HIST; k++) { const b = P[c].get(t - k * WEEK); if (!(b > 0)) { ok = false; break; } look[k] = p / b - 1; }
      if (ok) rows.push({ c, look, next: nx > 0 ? nx / p - 1 : null }); }
    if (rows.length >= MIN_COINS) out.push({ t, coins: rows, open: rows.some(r => r.next == null) }); }
  return out.filter(w => openWeek || !w.open); }
export const qOf = n => Math.max(1, Math.floor(n / 5));
// the week's picks for lookback k: strongest q long, weakest q short (ties: name order, fixed)
export function pick(w, k) { const s = [...w.coins].sort((a, b) => b.look[k] - a.look[k] || (a.c < b.c ? -1 : 1)), q = qOf(s.length); return { long: s.slice(0, q).map(x => x.c), short: s.slice(-q).map(x => x.c), q }; }
// one week's result per $1 traded (half long, half short). prev = last week's weights (for the cost)
export function weekResult(w, sel, prev = {}) { const wt = {}; for (const c of sel.long) wt[c] = 0.5 / sel.long.length; for (const c of sel.short) wt[c] = (wt[c] || 0) - 0.5 / sel.short.length;
  const r = Object.fromEntries(w.coins.map(x => [x.c, x.next])); let gross = 0, lg = 0, sh = 0; for (const c of sel.long) lg += r[c] / sel.long.length; for (const c of sel.short) sh += r[c] / sel.short.length; gross = 0.5 * lg - 0.5 * sh;
  let turn = 0; for (const c of new Set([...Object.keys(wt), ...Object.keys(prev)])) turn += Math.abs((wt[c] || 0) - (prev[c] || 0));
  const basket = w.coins.reduce((a, x) => a + x.next, 0) / w.coins.length;
  return { gross, cost: COST * turn, net: gross - COST * turn, wt, long: lg, short: sh, basket }; }
export function stats(a) { const n = a.length; if (!n) return { n: 0, total: 0, mean: 0, t: 0, drop: 0, won: 0 }; const tot = a.reduce((x, y) => x + y, 0), m = tot / n, sd = n > 1 ? Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (n - 1)) : 0;
  let cum = 0, pk = 0, dd = 0; for (const r of a) { cum += r; pk = Math.max(pk, cum); dd = Math.max(dd, pk - cum); }
  const r1 = v => Math.round(v * 1000) / 10; return { n, total: r1(tot), mean: Math.round(m * 10000) / 100, t: sd > 0 ? Math.round(m / (sd / Math.sqrt(n)) * 100) / 100 : 0, drop: r1(dd), won: Math.round(a.filter(v => v > 0).length / n * 100) }; }
export function run(W, k) { let prev = {}; const rows = []; for (const w of W) { const sel = pick(w, k), x = weekResult(w, sel, prev); prev = x.wt; rows.push({ t: w.t, n: w.coins.length, ...sel, gross: x.gross, net: x.net, cost: x.cost, longR: x.long, shortR: x.short, basket: x.basket }); } return rows; }
// luck check: random coins instead of the ranked ones, same weeks, same count, before cost. Share of random runs our rule beats.
export function luck(W, grossTotal, reps = 2000, seed0 = 7) { let seed = seed0; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; let beat = 0;
  for (let i = 0; i < reps; i++) { let s = 0; for (const w of W) { const a = w.coins.map(x => x.next), q = qOf(a.length); for (let j = a.length - 1; j > 0; j--) { const z = Math.floor(rnd() * (j + 1)); [a[j], a[z]] = [a[z], a[j]]; }
      let lg = 0, sh = 0; for (let j = 0; j < q; j++) { lg += a[j]; sh += a[a.length - 1 - j]; } s += 0.5 * lg / q - 0.5 * sh / q; } if (grossTotal > s) beat++; }
  return Math.round(beat / reps * 1000) / 10; }
export function judge(rows, beats) { const net = rows.map(r => r.net), n = net.length, th = [0, 1, 2].map(i => stats(net.slice(Math.floor(i * n / 3), Math.floor((i + 1) * n / 3)))), all = stats(net), last = stats(net.slice(-BAR.lastWeeks));
  const checks = { thirds: th.every(x => x.total > 0), last: last.total > 0, t: all.t >= BAR.t, random: beats >= BAR.random };
  return { all, thirds: th, last, beatsRandom: beats, checks, pass: Object.values(checks).every(Boolean) }; }
// forward record: only weeks that start on or after FORWARD_FROM
export function forward(rows) { const f = rows.filter(r => day(r.t) >= FORWARD_FROM); return { from: FORWARD_FROM, ...stats(f.map(r => r.net)), weeks: f.slice(-12).map(r => ({ week: day(r.t), long: r.long, short: r.short, net: Math.round(r.net * 1000) / 10 })) }; }
