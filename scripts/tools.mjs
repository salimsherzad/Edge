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
