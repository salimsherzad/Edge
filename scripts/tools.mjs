// Robot tools (Salim, Dec 6: "give the robot tools"). Pure helpers, practice only.
import { getJSON } from './lib.mjs';
// 1) Real order flow: Coinbase taker buy vs sell dollars over the last `sec` seconds, plus 10-second candles built from the same trades.
export async function tradeTape(now, sec = 120) {
  try {
    const tr = await getJSON('https://api.exchange.coinbase.com/products/BTC-USD/trades?limit=1000'); let buy = 0, sell = 0; const c10 = {};
    for (const x of tr) { const t = Date.parse(x.time); if (now - t > sec * 1000) continue; const px = +x.price, usd = +x.size * px, b = Math.floor(t / 10000) * 10;
      if (now - t <= 60000) { if (x.side === 'buy') buy += usd; else sell += usd; }
      const k = c10[b] ||= { t: b, o: px, h: px, l: px, c: px, v: 0, ft: t, lt: t }; k.h = Math.max(k.h, px); k.l = Math.min(k.l, px); k.v += usd; if (t < k.ft) { k.ft = t; k.o = px; } if (t >= k.lt) { k.lt = t; k.c = px; } }
    return { buy, sell, ratio: buy > 0 && sell > 0 ? buy / sell : 0, c10: Object.values(c10).sort((a, b) => a.t - b.t) };
  } catch { return { buy: 0, sell: 0, ratio: 0, c10: [] }; }
}
// 2) Fair value gap: 3 candles where candle 1 and 3 do not overlap. +1 = bullish gap, -1 = bearish gap in the last 8 candles
export function fvg(c) { for (let i = c.length - 1; i >= Math.max(2, c.length - 8); i--) { if (c[i].l > c[i - 2].h) return 1; if (c[i].h < c[i - 2].l) return -1; } return 0; }
// 3) Rejection: last candle has a wick over 60% of its range that closes back inside. +1 = rejected a low (bounce), -1 = rejected a high
export function rejection(c) { const x = c[c.length - 1]; if (!x) return 0; const r = x.h - x.l; if (r <= 0) return 0; const up = x.h - Math.max(x.o, x.c), dn = Math.min(x.o, x.c) - x.l; return dn / r > 0.6 ? 1 : up / r > 0.6 ? -1 : 0; }
// 4) Zone touches: how many of the last 60 candles touched within 0.15 ATR of a level (zones weaken with every test)
export function touches(c, level, atr) { let n = 0; for (const x of c.slice(-60)) if (x.l <= level + 0.15 * atr && x.h >= level - 0.15 * atr) n++; return n; }
// 5) Confluence score (11 checks, Rules 43/44): the grade A >= 9, B 6-8, C 3-5, below 3 no trade
export function confluence(checks) { const n = Object.values(checks).filter(Boolean).length; return { n, grade: n >= 9 ? 'A' : n >= 6 ? 'B' : n >= 3 ? 'C' : '-' }; }
// 6) Exit watcher: our side's bid for an open market bet, so we can record when it touched 85/90/95c (paper only, no real sell)
export function sideBid(m, side) { return side === 'yes' ? +m.yes_bid_dollars || 0 : +(1 - (+m.yes_ask_dollars || 1)).toFixed(2); }
// 7) DEMO FILL ACCOUNTING (Dec 7, Vision: refused demo orders were settled as if filled). The paper ledger counts every bet at the
//    quoted ask (a simulation); this settles ONLY what Kalshi demo confirms as filled. order = Kalshi's order object (or null when
//    the lookup failed), bet = our bet (price = our side's price, n = contracts asked for), placed = what demoOrder() returned.
export function demoFill(placed, order, bet, won) {
  if (!placed) return { status: 'no demo order', filled: 0, pnl: 0 };
  if (!placed.id) return { status: 'not executed: ' + String(placed.status || 'unknown').slice(0, 60), filled: 0, pnl: 0 };
  const num = v => v == null || v === '' ? null : +v;
  let filled = order ? num(order.fill_count_fp ?? order.fill_count) : null, src = 'order lookup';
  if (filled == null) { filled = num(placed.filled) || 0; src = 'fill at placement (lookup failed)'; }
  const N = placed.n > 0 ? placed.n : bet.n; // v13.05: a demo order can have its own size (BRK demo = 10% of the demo balance, not the paper stake)
  filled = Math.max(0, Math.min(N, filled));
  const st = order && order.status ? String(order.status) : 'unknown';
  if (!filled) return { status: `no fill (${st}, ${src})`, filled: 0, pnl: 0 };
  const fee = Math.ceil(0.07 * filled * bet.price * (1 - bet.price) * 100) / 100, pnl = +((won ? filled : 0) - filled * bet.price - fee).toFixed(2);
  return { status: `${filled < N ? 'partial' : 'full'} fill ${filled}/${N} (${st}, ${src})`, filled, pnl };
}
// 8) BRK DEMO BANKROLL (v13.05, Salim Dec 23: BRK on the Kalshi demo account at 10% of the demo balance). bets = the lab's open + closed bets,
//    D = { start: demo balance when the test began, since, gonePnl: results of bets already trimmed off the list }.
//    Bankroll = start + confirmed demo results (demoFill.pnl: only what Kalshi demo really filled) - stakes of demo orders still open.
export function brkDemoBal(bets, D) { const dm = bets.filter(b => b.rule === 'BRK' && b.demo && b.demo.n > 0 && b.t >= D.since);
  return D.start + (D.gonePnl || 0) + (D.adoptPnl || 0) + dm.reduce((a, b) => a + (b.demoFill ? b.demoFill.pnl : 0), 0) - dm.filter(b => b.pnl == null && b.demo.id).reduce((a, b) => a + b.demo.n * b.price + (b.demo.fee || 0), 0); }
// 9) DEMO BOOKS (v13.12): the BRK demo test and the 15-minute combo bets use the SAME Kalshi demo account, so its balance is not BRK's alone.
//    d = brkNow.demo { start, bal (BRK's share: start + results - stakes in open orders), pnl, kalshiBalance }, cb = data/combo15.json demoBets.
//    Where every dollar went: start + BRK results - BRK open stakes + combo results - combo open stakes = what Kalshi should show; gap = what
//    Kalshi really shows minus that (fees not counted yet, a fill not seen yet). null when the numbers are not there.
//    v13.16: late = stakes of BRK demo orders sent AFTER the Kalshi balance was read in the same run. Kalshi's number cannot contain them yet,
//    so they are not taken off here either (before, every run with a fresh order showed a "gap" the size of that order: +$4.44 of the +$10.32
//    at 11:05 UTC Dec 24). The order-by-order check against Kalshi's own records is scripts/demo_audit.mjs.
export function demoBooks(d, cb, late = 0) { if (!d || d.start == null || d.bal == null || d.pnl == null) return null; const r2 = x => +(+x).toFixed(2);
  const combos = r2((cb && cb.pnl) || 0), combosOpen = r2((cb && cb.openUsd) || 0), brkOpen = r2(Math.max(0, d.start + d.pnl - d.bal - (+late || 0))), expect = r2(d.start + d.pnl - brkOpen + combos - combosOpen);
  return { start: d.start, brk: r2(d.pnl), brkOpen, combos, combosOpen, comboBets: (cb && cb.settled) || 0, comboLeft: cb && cb.left != null ? cb.left : null, comboDiffer: (cb && cb.differ) || 0, expect, kalshi: d.kalshiBalance ?? null, gap: d.kalshiBalance != null ? r2(d.kalshiBalance - expect) : null }; }
// 10) BRK DEMO vs PAPER, THE SAME BETS (v13.13). The paper record counts every BRK bet as filled at the shown price. The demo order of the
//     same bet is only what Kalshi's demo exchange really filled. Per settled bet that had a demo order on the exchange:
//     cat = full / part / none (how much of the order filled), won = the bet's real result (same for paper and demo),
//     need = price + fee per contract (the win rate that breaks even), demo = what the demo really made, all = what the SAME order size
//     would have made had it filled in full at the shown price. Orders the exchange refused (no order id) are only counted.
export function brkDemoRow(b) { if (!b || b.rule !== 'BRK' || b.pnl == null || !b.demo || !(b.demo.n > 0) || !b.demoFill) return null;
  if (!b.demo.id) return { cat: 'refused' };
  const N = b.demo.n, p = b.price, f = b.demoFill.filled || 0, won = (b.won != null ? b.won : b.pnl > 0) ? 1 : 0, M = Math.max(N, f), fee = Math.ceil(0.07 * M * p * (1 - p) * 100) / 100; // v13.20: M = a second order taken in from Kalshi's record makes the real size bigger than N
  return { cat: f >= N ? 'full' : f > 0 ? 'part' : 'none', won, need: p + fee / M, demo: b.demoFill.pnl || 0, all: (won ? M : 0) - M * p - fee }; }
export function brkDemoAdd(C, r) { C = C || { n: 0, won: 0, need: 0, demo: 0, all: 0, refused: 0, full: [0, 0], part: [0, 0], none: [0, 0] }; if (!r) return C;
  if (r.cat === 'refused') { C.refused++; return C; }
  C.n++; C.won += r.won; C.need += r.need; C.demo = +(C.demo + r.demo).toFixed(2); C.all = +(C.all + r.all).toFixed(2); C[r.cat][0]++; C[r.cat][1] += r.won; return C; }
// The rule, fixed before the first look (Dec 23): under 30 settled orders = early. Result: losing when the win rate is under the win rate
// the prices need. Fills: judged only with 10+ orders that did not fill in full; "picky" = those orders won 15+ points more often than the
// fully filled ones (the exchange fills us when we are wrong and leaves us out when we are right); else "fair".
export const BRK_DEMO_BAR = { n: 30, miss: 10, gap: 0.15 };
export function brkDemoCheck(C) { if (!C || !C.n) return null; const r3 = x => +x.toFixed(3), miss = [C.part[0] + C.none[0], C.part[1] + C.none[1]], wr = a => a[0] ? r3(a[1] / a[0]) : null;
  const wonPct = r3(C.won / C.n), need = r3(C.need / C.n), early = C.n < BRK_DEMO_BAR.n;
  return { n: C.n, won: C.won, wonPct, need, full: { n: C.full[0], won: C.full[1] }, part: { n: C.part[0], won: C.part[1] }, none: { n: C.none[0], won: C.none[1] }, miss: { n: miss[0], won: miss[1] }, refused: C.refused,
    demoPnl: C.demo, allPnl: C.all, missCost: +(C.all - C.demo).toFixed(2), result: early ? 'early' : wonPct < need ? 'losing' : 'winning',
    fills: early ? 'early' : miss[0] < BRK_DEMO_BAR.miss ? 'few' : wr(miss) - wr(C.full) >= BRK_DEMO_BAR.gap ? 'picky' : 'fair', bar: BRK_DEMO_BAR }; }
// 11) ORDER ALREADY ON KALSHI (v13.18, Dec 24 team board audit): 6 BRK demo markets were filled 2-2.5x the size in our books (10 vs 4, 14 vs 7,
//     38 vs 15): a run sent the order, then its robot.json was never written (a later step threw / the run was killed / the server restarted
//     before the save), and the next run bet the same market again. Before sending, the robot now asks the demo account for its orders on that
//     market. orders = Kalshi's list (GET /portfolio/orders?ticker=), side = 'yes' / 'no' (what we want to hold).
//     -> null (nothing there: send as usual) | { adopt: {id, n, filled, waiting} } (same side: keep THAT order, send none) | { other: side } (send none).
export function heldSide(o) { const s = String(o.side || '').toLowerCase(), a = String(o.action || 'buy').toLowerCase();
  if (s === 'bid') return 'yes'; if (s === 'ask') return 'no'; if (s === 'yes' || s === 'no') return a === 'sell' ? (s === 'yes' ? 'no' : 'yes') : s; return null; }
export function priorOrder(orders, ticker, side) { const num = v => v == null || v === '' ? 0 : +v || 0;
  const live = (orders || []).filter(o => o && (o.ticker || o.market_ticker) === ticker).map(o => { const filled = num(o.fill_count_fp ?? o.fill_count), waiting = num(o.remaining_count_fp ?? o.remaining_count);
    return { id: o.order_id, side: heldSide(o), filled, waiting, n: num(o.initial_count_fp ?? o.initial_count) || filled + waiting, st: String(o.status || '') }; })
    .filter(o => o.id && (o.filled > 0 || (o.waiting > 0 && !/cancel|expir/i.test(o.st))));
  if (!live.length) return null; const same = live.filter(o => o.side === side);
  if (!same.length) return { other: live[0].side || 'unknown' };
  const o = same.sort((a, b) => b.filled + b.waiting - a.filled - a.waiting)[0]; return { adopt: { id: o.id, n: o.n, filled: o.filled, waiting: o.waiting }, more: same.length - 1 }; }
// 12) KALSHI'S OWN NUMBERS INTO THE BOOKS (v13.20, Dec 24). demoFill above books a demo bet at the SHOWN price with a formula fee. The audit
//     (scripts/demo_audit_lib.mjs) found Kalshi often fills cheaper or charges no fee (64 bets, +$12.92 by 21:53 UTC Dec 24), 7 markets hold an
//     order the books lost (sent twice before v13.18) and 1 Bitcoin market is not in the books at all. So the demo result the app shows was
//     $9-10 worse than the account. Once Kalshi has paid a market, ITS record is the result: mk = demo_audit.json 'mk'
//     { ticker: { cls, side, n (contracts held), both (held both sides: left alone), cost, fee, k (dollars made, by fills + settlement), orders, t } }.
//     Changes the bets in place and returns what it did. Only settled BRK demo bets of this test, only when the side agrees:
//     - same order, other price / fee -> demoFill.pnl = k, filled = n; the old number stays in demoFill.shown
//     - an order the books do not have (a second order, or one the books call refused) -> the same, flagged adopted
//     - a Bitcoin 15-minute market with fills and NO bet in the books -> D.adopt[ticker] (its money counts in the demo bankroll: D.adoptPnl)
//     Bookkeeping only: no order, no bet rule, no size rule. A market it cannot place for sure is left for the audit's list.
export function demoTrue(bets, mk, D) { const out = { fixed: 0, adopted: 0, usd: 0 }; if (!mk || !D || D.start == null) return out; const r2 = x => +(+x || 0).toFixed(2), by = {};
  for (const b of bets || []) if (b && b.rule === 'BRK' && b.ticker && b.t >= D.since) (by[b.ticker] ||= []).push(b);
  for (const [ticker, m] of Object.entries(mk)) { if (!m || m.both || !(m.n > 0) || m.k == null || !isFinite(+m.k) || !/^KXBTC15M-/.test(ticker)) continue; const mine = (by[ticker] || []).filter(b => b.demo && b.demo.n > 0);
    if (!mine.length) { if (m.cls !== 'other' || (m.t || 0) < D.since) continue; const A = (D.adopt ||= {}); if (A[ticker] && Math.abs(A[ticker].pnl - m.k) < 0.005) continue;
      if (!A[ticker]) out.adopted++; out.usd = r2(out.usd + m.k - (A[ticker] ? A[ticker].pnl : 0)); A[ticker] = { pnl: r2(m.k), n: m.n, side: m.side, t: m.t || 0, ids: (m.orders || []).slice(0, 4) }; continue; }
    if (mine.length !== 1) continue; const b = mine[0], f = b.demoFill;
    if (b.pnl == null || !f || b.side !== m.side) continue; if (Math.abs((+f.pnl || 0) - m.k) < 0.005 && f.filled === m.n && (f.k || (b.demo.id && !(m.orders || []).some(o => o !== b.demo.id)))) continue; // already Kalshi's number
    const shown = f.k ? +f.shown || 0 : +f.pnl || 0, N = b.demo.n, lost = !b.demo.id || (m.orders || []).some(o => o !== b.demo.id);
    b.demoFill = { ...f, status: `${m.n < N ? 'partial' : 'full'} fill ${m.n}/${N} (Kalshi's fill record)`, filled: m.n, pnl: r2(m.k), k: 1, shown, cost: m.cost, fee: m.fee, ...(lost ? { adopted: 1 } : {}) };
    if (!b.demo.id && m.orders && m.orders[0]) { b.demo.id = m.orders[0]; b.demo.found = 'order found in Kalshi\'s fill record'; }
    out.fixed++; if (lost && !f.adopted) out.adopted++; out.usd = r2(out.usd + m.k - (+f.pnl || 0)); }
  if (D.adopt) D.adoptPnl = r2(Object.values(D.adopt).reduce((a, x) => a + (+x.pnl || 0), 0));
  return out; }
