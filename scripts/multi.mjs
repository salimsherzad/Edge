// MULTIPLIER ROBOT (v11.47, Dec 8, Salim): "open a section for the 30-45x multiplier markets (EUR/USD, USD/JPY, USD/CAD, GBP/USD,
// AUD/USD, gold, crypto), put the same supply/demand zones and confluences on them, and set a robot for 5-minute trades; whatever is in
// good form shows green, then yellow..." PRACTICE MONEY ONLY: nothing here places a real order on any app.
//
// Every 60 s (server/run.mjs): Kraken public 1-min candles per market (15-min every 5 min, 1-hour every 15 min) -> engine.js multiRead:
// zones, the BET UP/DOWN zone call (reject/break + buy/sell pressure) and confluences (15-min trend, 1-hour trend, 5-min momentum).
//  ENTRY: a call with at least one confluence agreeing and none against (call.ok), no open trade on that market.
//  STOP: just past the zone the call came from (+0.25 x the 1-min average range). TARGET: edge of the next zone that way, else 1.5x the risk.
//  Skips when the target is closer than the risk. EXIT: stop, target, an opposite call, or 5 minutes (Salim: 5-minute trades).
//  SIZE: $10 margin x the market's multiplier (the numbers from Salim's screenshot). A loss can't exceed the $10 margin (wiped = -$10).
//  COST: a spread charge per trade (FX 1 bp, gold 4 bp, crypto 3 bp of the position) since the app's real fees aren't known.
//  Each market has its own $100 practice balance; under $10 = that run is logged and a new $100 run starts (never stops).
//  FORM (the color): last 20 trades: green = 5+ trades, 55%+ won and in profit; red = 5+ trades, under 45% won and losing; else yellow.
import { createRequire } from 'module';
import { getJSON, readJSON, writeJSON } from './lib.mjs';
const E = createRequire(import.meta.url)('../engine.js');
export const MARKETS = [
  { id: 'EURUSD', name: 'EUR/USD', k: 'EURUSD', mult: 43.7, bp: 1, dp: 5 }, { id: 'USDJPY', name: 'USD/JPY', k: 'USDJPY', mult: 34.3, bp: 1, dp: 3 },
  { id: 'USDCAD', name: 'USD/CAD', k: 'USDCAD', mult: 45.4, bp: 1, dp: 5 }, { id: 'GBPUSD', name: 'GBP/USD', k: 'GBPUSD', mult: 33.5, bp: 1, dp: 5 },
  { id: 'AUDUSD', name: 'AUD/USD', k: 'AUDUSD', mult: 33.2, bp: 1, dp: 5 }, { id: 'GOLD', name: 'Gold (PAXG)', k: 'PAXGUSD', mult: 14, bp: 4, dp: 2 },
  { id: 'ETH', name: 'Ethereum', k: 'ETHUSD', mult: 4.7, bp: 3, dp: 2 }, { id: 'BTC', name: 'Bitcoin', k: 'XBTUSD', mult: 5, bp: 3, dp: 2 }];
export const MCFG = { MARGIN: 10, MAX_HOLD: 300, START: 100 };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function ohlc(pair, iv) { const j = await getJSON(`https://api.kraken.com/0/public/OHLC?pair=${pair}&interval=${iv}`); const k = Object.keys(j.result || {}).find(x => x !== 'last');
  return k ? j.result[k].map(r => ({ t: r[0], o: +r[1], h: +r[2], l: +r[3], c: +r[4], v: +r[6] })) : []; }
export function form(closed) { const L = closed.slice(-20), w = L.filter(x => x.pnl > 0).length, p = L.reduce((a, x) => a + x.pnl, 0), wr = L.length ? w / L.length : 0;
  return { n: L.length, won: w, pnl: +p.toFixed(2), color: L.length >= 5 && wr >= 0.55 && p > 0 ? 'green' : L.length >= 5 && wr < 0.45 && p < 0 ? 'red' : 'yellow' }; }
export function createMulti(file = 'data/multi.json') {
  const S = readJSON(file, null) || { started: Date.now(), note: 'Practice money only. Multiplier markets robot (scripts/multi.mjs).', markets: {} };
  const C = {}; let dirty = false;
  async function tick() { const T = Math.floor(Date.now() / 1000), READ = {};
    for (const M of MARKETS) { try {
      const c = (C[M.id] ||= { c15: [], c60: [], t15: 0, t60: 0 }), A = (S.markets[M.id] ||= { bal: MCFG.START, run: 1, open: null, closed: [], runs: [] });
      const raw = await ohlc(M.k, 1); await sleep(400); if (raw.length < 80) continue;
      if (T - c.t15 >= 300) { c.c15 = (await ohlc(M.k, 15)).slice(0, -1); c.t15 = T; await sleep(400); }
      if (T - c.t60 >= 900) { c.c60 = (await ohlc(M.k, 60)).slice(0, -1); c.t60 = T; await sleep(400); }
      const c1 = raw.slice(0, -1), px = raw.at(-1).c, R = E.multiRead(c1, c.c15, c.c60, px); if (!R) continue; READ[M.id] = { M, R, px, raw };
      // manage the open trade: stop/target from the 1-min highs/lows since entry, liquidation cap, opposite call, 5-minute limit
      if (A.open) { const o = A.open, bars = raw.filter(b => b.t + 60 > o.t); let X = null;
        for (const b of bars) { const hitS = o.d > 0 ? b.l <= o.stop : b.h >= o.stop, hitT = o.d > 0 ? b.h >= o.tp : b.l <= o.tp; if (hitS) { X = { how: 'stop', px: o.stop }; break; } if (hitT) { X = { how: 'target zone', px: o.tp }; break; } }
        if (!X && R.call && R.call.d === -o.d) X = { how: 'opposite call: ' + R.call.kind, px };
        if (!X && T - o.t >= MCFG.MAX_HOLD) X = { how: '5 minutes up', px };
        if (X) { const pos = MCFG.MARGIN * M.mult, gross = pos * o.d * (X.px / o.e - 1), pnl = Math.max(-MCFG.MARGIN, gross - pos * M.bp / 1e4);
          Object.assign(o, { exitT: T, exitPx: X.px, how: X.how, pnl: +pnl.toFixed(2) }); A.bal = +(A.bal + o.pnl).toFixed(2); A.closed.push(o); A.closed = A.closed.slice(-300); A.open = null; dirty = true;
          if (A.bal < MCFG.MARGIN) { A.runs.push({ run: A.run, to: T, end: A.bal }); A.run++; A.bal = MCFG.START; } } }
      // new trade from a tradeable call
      if (!A.open && R.call && R.call.ok && A.lastCall !== R.call.kind + '@' + c1.at(-1).t) { A.lastCall = R.call.kind + '@' + c1.at(-1).t;
        const d = R.call.d, Z = R.Z, buf = 0.25 * R.a1, k = R.call.kind;
        const stop = k === 'reject demand' ? Z.dem.near.bot - buf : k === 'reject supply' ? Z.sup.near.top + buf : k === 'break supply' ? Z.sup.near.bot - buf : Z.dem.near.top + buf;
        const nxt = (d > 0 ? (Z.sup.list || []).filter(z => z.bot > px).sort((a, b) => a.bot - b.bot) : (Z.dem.list || []).filter(z => z.top < px).sort((a, b) => b.top - a.top))[0];
        const risk = d * (px - stop), tp = nxt ? (d > 0 ? nxt.bot : nxt.top) : px + d * 1.5 * risk, reward = d * (tp - px);
        if (risk > 0 && reward >= risk) { A.open = { t: T, d, e: px, stop: +stop.toFixed(M.dp + 1), tp: +tp.toFixed(M.dp + 1), kind: k, why: R.call.why + ' + ' + R.call.agree.join(' + ') }; dirty = true; }
        else A.skip = { t: T, kind: k, why: risk > 0 ? 'next zone closer than the risk' : 'price already past the stop' }; }
      const f = form(A.closed), all = A.closed, w = all.filter(x => x.pnl > 0).length;
      A.live = { t: T, px, lean: R.lean, tr15: R.tr15, tr60: R.tr60, press: R.press, mom: R.mom, sup: R.Z.sup.near && [R.Z.sup.near.bot, R.Z.sup.near.top], dem: R.Z.dem.near && [R.Z.dem.near.bot, R.Z.dem.near.top],
        call: R.call ? { d: R.call.d, kind: R.call.kind, ok: R.call.ok, agree: R.call.agree, against: R.call.against } : null };
      A.summary = { trades: all.length, won: w, pnl: +all.reduce((a, x) => a + x.pnl, 0).toFixed(2), form: f, name: M.name, mult: M.mult };
    } catch (e) { (S.errors ||= {})[M.id] = String(e && e.message || e).slice(0, 120); } }
    rotate(T, READ); S.updated = new Date().toISOString(); writeJSON(file, S); }
  // ROTATION ROBOT (v11.50, Salim Dec 8: "trade the multiplier markets long and short with $10/$15/$20, follow the trend with the most
  // confirmation, lock in the take profit, re-enter if the same one is still good, else jump to another; don't wait"). PRACTICE money.
  // Every minute: up to 3 open trades (one per market). A market qualifies when its next-5-min lean is 0.35+ and the 15-min trend agrees
  // and the 1-hour trend is not against it; confirmations = 15-min trend, 1-hour trend, 5-min momentum, buy/sell pressure, a zone call
  // that way. Best = most confirmations, then strongest lean. Stake $20 (4-5 confirmations), $15 (3) or $10 (2), x the multiplier.
  // AUTO-CLOSE like Kalshi: take profit at 2x the normal 5-minute move, stop at 1.5x; also out when the lean turns against it (0.3+)
  // or after 30 min. Cost: the market's spread charge. Own $300 balance, never resets; broke = logged run, fresh $300.
  function rotate(T, READ) { const Q = (S.rot ||= { bal: 300, start: 300, run: 1, open: [], closed: [], runs: [] });
    for (const o of [...Q.open]) { const X0 = READ[o.id]; if (!X0) continue; const { M, R, px, raw } = X0; let X = null;
      for (const b of raw.filter(b => b.t + 60 > o.t)) { if (o.d > 0 ? b.l <= o.sl : b.h >= o.sl) { X = { how: 'stop (auto-close)', px: o.sl }; break; } if (o.d > 0 ? b.h >= o.tp : b.l <= o.tp) { X = { how: 'take profit (auto-close)', px: o.tp }; break; } }
      if (!X && R.lean * o.d <= -0.3) X = { how: 'lean turned against it', px }; if (!X && T - o.t >= 1800) X = { how: '30 minutes up', px };
      if (X) { const pos = o.stake * M.mult, pnl = Math.max(-o.stake, pos * o.d * (X.px / o.e - 1) - pos * M.bp / 1e4); Object.assign(o, { exitT: T, exitPx: X.px, how: X.how, pnl: +pnl.toFixed(2) });
        Q.bal = +(Q.bal + o.stake + o.pnl).toFixed(2); Q.open = Q.open.filter(x => x !== o); Q.closed.push(o); Q.closed = Q.closed.slice(-500); dirty = true; } }
    const cand = Object.values(READ).map(({ M, R, px }) => { const d = R.lean >= 0 ? 1 : -1; if (Math.abs(R.lean) < 0.35 || R.tr15 !== d || R.tr60 === -d) return null;
      const conf = [R.tr15 === d && '15-min trend', R.tr60 === d && '1-hour trend', R.mom === d && '5-min momentum', R.press * d > 0.2 && (d > 0 ? 'buyers pressing' : 'sellers pressing'), R.call && R.call.ok && R.call.d === d && 'zone call ' + R.call.kind].filter(Boolean);
      return conf.length >= 2 ? { M, R, px, d, conf } : null; }).filter(Boolean).filter(c => !Q.open.some(o => o.id === c.M.id)).sort((a, b) => b.conf.length - a.conf.length || Math.abs(b.R.lean) - Math.abs(a.R.lean));
    for (const c of cand) { if (Q.open.length >= 3) break; const stake = c.conf.length >= 4 ? 20 : c.conf.length === 3 ? 15 : 10; if (Q.bal < stake) break;
      const mv = c.R.s1 * Math.sqrt(5), tp = c.px + c.d * 2 * mv, sl = c.px - c.d * 1.5 * mv, pos = stake * c.M.mult;
      Q.bal = +(Q.bal - stake).toFixed(2); Q.open.push({ id: c.M.id, name: c.M.name, mult: c.M.mult, t: T, d: c.d, e: c.px, tp: +tp.toFixed(c.M.dp + 1), sl: +sl.toFixed(c.M.dp + 1), stake,
        tpUsd: +(pos * 2 * mv / c.px).toFixed(2), slUsd: +(pos * 1.5 * mv / c.px).toFixed(2), why: c.conf.join(' + ') + ` · lean ${Math.round(c.R.lean * 100)}` }); dirty = true; }
    if (Q.bal + Q.open.reduce((a, o) => a + o.stake, 0) < 10 && !Q.open.length) { Q.runs.push({ run: Q.run, to: T, end: Q.bal }); Q.run++; Q.bal = 300; }
    const C = Q.closed, w = C.filter(x => x.pnl > 0).length, byM = {}; for (const x of C) { const b = (byM[x.id] ||= { n: 0, won: 0, pnl: 0 }); b.n++; if (x.pnl > 0) b.won++; b.pnl = +(b.pnl + x.pnl).toFixed(2); }
    Q.summary = { trades: C.length, won: w, pnl: +C.reduce((a, x) => a + x.pnl, 0).toFixed(2), equity: +(Q.bal + Q.open.reduce((a, o) => a + o.stake, 0)).toFixed(2), byMarket: byM }; }
  return { tick, get dirty() { return dirty; }, clean() { dirty = false; }, state: S };
}
