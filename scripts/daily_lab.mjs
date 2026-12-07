// DAILY LAB STREAMS (Dec 7, Salim: "use the useful ones" from his trading lessons). Two daily systems on a 10-coin Coinbase basket,
// each with its own fake $500, FORWARD TEST only (nothing is ordered anywhere). Same rules as the 10-year tests:
//  - "Daily trend (Rayner)" = research/rayner_systems.mjs, lesson #26: LONG ONLY when a coin closes at its highest close of the
//    last 200 days; exit on a close below the Chandelier stop (highest high of 20 days - 6 x ATR(20), never loosens).
//    Size: 1% of the account at risk per trade (risk = 6 x ATR). Test: +1.39R a trade, 46% won, 11 years, 10/10 coins positive.
//  - "Daily mean reversion (Rayner)" = research/mean_reversion_basket.mjs system A, lessons #14/#18: coin closes above its 200-day MA
//    and makes a 15-day low -> buy limit 2% under that close for the next day only; sell at the first higher close or 10 days after
//    the signal. No stop. 20% of the account per position, max 5. Test: 320 trades, 71% won, +2.0% a trade, 12.8% a year.
// Candles are DAILY (UTC days, Coinbase), closed days only; each new closed day is processed once, in order, so missed runs catch up.
// Cost 0.15% of the traded amount per round trip. Both systems sit idle while coins are below their 200-day MA / far from highs.
import { getJSON, sleep } from './lib.mjs';
import fs from 'fs';
export const COINS = ['BTC-USD', 'ETH-USD', 'SOL-USD', 'LTC-USD', 'BCH-USD', 'LINK-USD', 'XRP-USD', 'DOGE-USD', 'ADA-USD', 'AVAX-USD'];
const COST = 0.0015, DAY = 86400;
async function daily(Tn) { const f = '/tmp/edge_daily.json'; let D = null; try { D = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { }
  const lastClosed = Math.floor(Tn / DAY) * DAY - DAY; if (D && D.last === lastClosed) return D.c;
  const c = {}; for (const p of COINS) { const a = await getJSON(`https://api.exchange.coinbase.com/products/${p}/candles?granularity=86400&start=${new Date((Tn - 299 * DAY) * 1000).toISOString()}&end=${new Date(Tn * 1000).toISOString()}`);
    c[p] = a.map(r => ({ t: r[0], l: +r[1], h: +r[2], o: +r[3], c: +r[4] })).sort((x, y) => x.t - y.t).filter(b => b.t + DAY <= Tn); await sleep(150); }
  try { fs.writeFileSync(f, JSON.stringify({ last: lastClosed, c })); } catch (e) { } return c; }
const atr20 = (c, i) => { let s = 0; for (let k = i - 19; k <= i; k++) s += Math.max(c[k].h - c[k].l, Math.abs(c[k].h - c[k - 1].c), Math.abs(c[k].l - c[k - 1].c)); return s / 20; };
const ma200 = (c, i) => { let s = 0; for (let k = i - 199; k <= i; k++) s += c[k].c; return s / 200; };
const stats = arr => { const n = arr.length, w = arr.filter(x => x.pnl > 0).length, p = arr.reduce((s, x) => s + x.pnl, 0); return { n, won: w, winRate: n ? +(w / n).toFixed(3) : null, pnl: +p.toFixed(2), avg: n ? +(p / n).toFixed(2) : null }; };
const fresh = (name, desc) => ({ name, desc, tf: DAY, balance: 500, start: 500, open: null, pending: null, closed: [], positions: [], orders: [], daily: 1, lastDay: null });

export async function dailyStreams(L, labStop, Tn, Cin) { let changed = 0; const C = Cin || await daily(Tn); /* Cin: candles for a replay check */ const at = {}; for (const p of COINS) at[p] = new Map((C[p] || []).map((b, i) => [b.t, i]));
  const days = [...new Set(COINS.flatMap(p => (C[p] || []).map(b => b.t)))].sort((a, b) => a - b); if (!days.length) return 0; const lastDay = days.at(-1);
  const TR = (L.strats.daily_trend ||= fresh('Daily trend, 10 coins (Rayner, lessons #22/#26)', 'Daily candles, 10 Coinbase coins: LONG ONLY when a coin closes at its highest close of the last 200 days; exit on a close below the Chandelier stop (20-day high - 6 ATR). 1% risk per trade. 11-year test: +1.39R a trade, 46% won.'));
  const MR = (L.strats.daily_meanrev ||= fresh('Daily mean reversion, 10 coins (Rayner, lessons #14/#18)', 'Daily candles, 10 Coinbase coins: above the 200-day MA and a 15-day low -> buy limit 2% under the close for the next day; sell at the first higher close or after 10 days; no stop; 20% per position, max 5. 10-year test: 71% won, +2.0% a trade.'));
  for (const A of [TR, MR]) { A.positions ||= []; A.orders ||= []; if (A.lastDay == null) { A.lastDay = lastDay; changed++; } } // forward test starts today: no back-filled trades
  const closeIt = (A, P, px, t, how) => { const T = { ...P, exitT: t + DAY, exitPx: px, how }; T.pnl = +(P.d * (px - P.e) * P.units - COST * P.e * P.units).toFixed(2); A.balance = +(A.balance + T.pnl).toFixed(2); A.closed.push(T); changed++; console.log(`lab ${A.name}: closed ${P.coin} (${how}) ${T.pnl >= 0 ? '+' : ''}$${T.pnl}`); };
  for (const t of days.filter(x => x > Math.min(TR.lastDay, MR.lastDay))) {
    // ---- trend ----
    if (t > TR.lastDay) { const stopped = labStop(TR);
      for (const p of COINS) { const i = at[p].get(t); if (i == null || i < 221) continue; const c = C[p], b = c[i]; const P = TR.positions.find(x => x.coin === p);
        if (P) { let hh = -Infinity; for (let k = i - 19; k <= i; k++) hh = Math.max(hh, c[k].h); P.cs = Math.max(P.cs, hh - 6 * atr20(c, i)); P.now = +((b.c - P.e) * P.units).toFixed(2);
          if (b.c <= P.cs) { closeIt(TR, P, b.c, t, 'Chandelier stop'); TR.positions = TR.positions.filter(x => x !== P); } continue; }
        if (stopped) continue; let hi = -Infinity; for (let k = i - 200; k < i; k++) hi = Math.max(hi, c[k].c); if (b.c <= hi) continue;
        const a = atr20(c, i), units = 0.01 * TR.balance / (6 * a); let hh = -Infinity; for (let k = i - 19; k <= i; k++) hh = Math.max(hh, c[k].h);
        TR.positions.push({ sig: 'daily_trend', k: 'daily_trend:' + p + ':' + t, coin: p, d: 1, t: t + DAY, e: b.c, units: +units.toPrecision(6), atr: +a.toPrecision(6), cs: hh - 6 * a, riskUsd: +(0.01 * TR.balance).toFixed(2), now: 0 }); changed++; console.log(`lab ${TR.name}: LONG ${p} at ${b.c}`); }
      TR.lastDay = t; }
    // ---- mean reversion ----
    if (t > MR.lastDay) { const stopped = labStop(MR);
      // 1) yesterday's limit orders: fill today if the low trades to the limit (max 5 positions), then the exit check below
      const ords = MR.orders; MR.orders = []; for (const o of ords) { const i = at[o.coin].get(t); if (i == null) continue; const b = C[o.coin][i]; if (b.l > o.lim || MR.positions.length >= 5) continue;
        const e = Math.min(o.lim, b.o), amt = 0.2 * MR.balance; MR.positions.push({ sig: 'daily_meanrev', k: 'daily_meanrev:' + o.coin + ':' + t, coin: o.coin, d: 1, t: t, e, units: +(amt / e).toPrecision(6), sigT: o.sigT, amt: +amt.toFixed(2), now: 0 }); changed++; console.log(`lab ${MR.name}: bought ${o.coin} at ${e}`); }
      // 2) exits: first close above the previous close, or 10 days after the signal day
      const exited = new Set(); for (const P of [...MR.positions]) { const c = C[P.coin], i = at[P.coin].get(t); if (i == null) continue; P.now = +((c[i].c - P.e) * P.units).toFixed(2);
        if (c[i].c > c[i - 1].c || t >= P.sigT + 10 * DAY) { exited.add(P.coin); closeIt(MR, P, c[i].c, t, c[i].c > c[i - 1].c ? 'higher close' : '10 days'); MR.positions = MR.positions.filter(x => x !== P); } }
      // 3) new signals: above the 200-day MA and a 15-day low -> limit 2% under the close, valid for the next day only
      if (!stopped) for (const p of COINS) { const i = at[p].get(t); if (i == null || i < 200) continue; const c = C[p], b = c[i]; if (MR.positions.some(x => x.coin === p) || exited.has(p)) continue; // as tested: no new signal on the exit day
        if (b.c <= ma200(c, i)) continue; let mn = Infinity; for (let k = i - 14; k <= i; k++) mn = Math.min(mn, c[k].l); if (b.l > mn) continue;
        MR.orders.push({ coin: p, lim: +(b.c * 0.98).toPrecision(8), sigT: t }); changed++; console.log(`lab ${MR.name}: limit buy ${p} at ${(b.c * 0.98).toPrecision(6)}`); }
      MR.lastDay = t; } }
  for (const A of [TR, MR]) { const n = A.positions.length; A.open = n ? { k: A.positions.map(x => x.coin).join('+'), d: 1, now: +A.positions.reduce((s, x) => s + (x.now || 0), 0).toFixed(2), n } : null;
    A.pending = !n && A.orders && A.orders.length ? { d: 1, px: A.orders[0].lim, n: A.orders.length } : null; A.closed = A.closed.slice(-300); A.summary = stats(A.closed);
    A.watch = COINS.map(p => { const c = C[p] || [], i = c.length - 1; if (i < 200) return null; const m = ma200(c, i); let hi = -Infinity; for (let k = i - 200; k < i; k++) hi = Math.max(hi, c[k].c); return { coin: p.replace('-USD', ''), vsMA200: +((c[i].c / m - 1) * 100).toFixed(1), vsHigh200: +((c[i].c / hi - 1) * 100).toFixed(1) }; }).filter(Boolean); }
  return changed; }
