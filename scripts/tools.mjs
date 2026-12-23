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
  return D.start + (D.gonePnl || 0) + dm.reduce((a, b) => a + (b.demoFill ? b.demoFill.pnl : 0), 0) - dm.filter(b => b.pnl == null && b.demo.id).reduce((a, b) => a + b.demo.n * b.price + (b.demo.fee || 0), 0); }
// 9) DEMO BOOKS (v13.12): the BRK demo test and the 15-minute combo bets use the SAME Kalshi demo account, so its balance is not BRK's alone.
//    d = brkNow.demo { start, bal (BRK's share: start + results - stakes in open orders), pnl, kalshiBalance }, cb = data/combo15.json demoBets.
//    Where every dollar went: start + BRK results - BRK open stakes + combo results - combo open stakes = what Kalshi should show; gap = what
//    Kalshi really shows minus that (fees not counted yet, a fill not seen yet). null when the numbers are not there.
export function demoBooks(d, cb) { if (!d || d.start == null || d.bal == null || d.pnl == null) return null; const r2 = x => +(+x).toFixed(2);
  const combos = r2((cb && cb.pnl) || 0), combosOpen = r2((cb && cb.openUsd) || 0), brkOpen = r2(Math.max(0, d.start + d.pnl - d.bal)), expect = r2(d.start + d.pnl - brkOpen + combos - combosOpen);
  return { start: d.start, brk: r2(d.pnl), brkOpen, combos, combosOpen, comboBets: (cb && cb.settled) || 0, comboLeft: cb && cb.left != null ? cb.left : null, expect, kalshi: d.kalshiBalance ?? null, gap: d.kalshiBalance != null ? r2(d.kalshiBalance - expect) : null }; }
