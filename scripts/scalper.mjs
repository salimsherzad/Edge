// ZONE SCALPER (v11.27, Dec 7, Salim): "the robot should be scalping between supply and demand on the 10-second chart, the way
// the bet calls do: as soon as it reaches a demand or supply zone, get out. If it rejects (confirmed), go the opposite way. If it
// just continues, open another trade up to the next zone, with the confluences, structure and buy/sell pressure. Every 5 seconds."
// PRACTICE MONEY ONLY (its own fake $500). Nothing here places a real order.
//
// Every 5 s (server/run.mjs): new Coinbase trades -> 10-second candles + real order flow (taker buy vs sell $, last 60 s).
// Every 60 s: 1-min / 15-min / 1-hour candles -> the same near zones as the app's 1m/10s charts (engine.js keyZones with c1).
//  ENTRY = the app's BET UP / BET DOWN call (engine.js zoneBet) on CLOSED 10-s candles:
//    reject supply -> SHORT, reject demand -> LONG (confirmed: 2 closes back outside, pressure + order flow agree)
//    break supply -> LONG, break demand -> SHORT (2 closes held beyond the zone, pressure + flow agree) - breaks only WITH the 15-min trend (structure)
//  TARGET = the edge of the NEXT zone in the trade's direction (long: bottom of the next supply above; short: top of the next demand below).
//    It gets out as soon as price touches that zone; the next call there (reject = reverse, break = keep going) opens the next trade.
//  STOP = just past the zone the trade came from (0.15 x the 1-min average range, at least $15).
//  Also out: an opposite call (flip), or 30 minutes without reaching either.
//  Skips: target closer than the risk (reward/risk < 1) or under $60 (2x the cost), same zone + same call within 2 minutes.
//  Size: risk 1% of the practice balance, at most 10x the balance in notional. Cost $30 per BTC round trip (same as the robot).
import { createRequire } from 'module';
import { getJSON, readJSON, writeJSON } from './lib.mjs';
const E = createRequire(import.meta.url)('../engine.js');
const API = 'https://api.exchange.coinbase.com/products/BTC-USD';
export const CFG = { RISK: 0.01, LEV: 10, COST: 30, MIN_RR: 1, MIN_REWARD: 60, MAX_HOLD: 30 * 60, COOL: 20, SAME_ZONE: 120 };

// ---- pure decision helpers (also used by the replay test, research/scalper_replay.mjs) ----
export function pressure(c10) { let pv = 0, vv = 0; for (const b of c10.slice(-6)) { pv += (b.v || 0) * Math.sign(b.c - b.o); vv += b.v || 0; } return vv ? pv / vv : 0; }
export function fillGaps(c10) { const out = []; for (const b of c10) { const P = out.at(-1); if (P && b.t - P.t > 10 && b.t - P.t <= 1800) for (let t = P.t + 10; t < b.t; t += 10) out.push({ t, o: P.c, h: P.c, l: P.c, c: P.c, v: 0 }); out.push(b); } return out; }
const avgRange = c1 => { const c = c1.slice(-14); return c.length ? c.reduce((s, b) => s + b.h - b.l, 0) / c.length : 30; };
// Next zone in the trade's direction, beyond a price: long -> supply whose bottom is above `from`; short -> demand whose top is below.
export function nextZone(Z, d, from) { const L = d > 0 ? (Z.sup.list || []).filter(z => z.bot > from).sort((a, b) => a.bot - b.bot) : (Z.dem.list || []).filter(z => z.top < from).sort((a, b) => b.top - a.top); return L[0] || null; }
// Decide a new trade from a zoneBet call. Returns { trade } or { skip }.
export function plan(call, Z, px, c1, trend15, t) {
  const d = call.d, buf = Math.max(15, 0.15 * avgRange(c1)), sup = Z.sup.near, dem = Z.dem.near; let stop, from;
  if (call.kind === 'reject demand') { stop = dem.bot - buf; from = dem; }
  else if (call.kind === 'reject supply') { stop = sup.top + buf; from = sup; }
  else if (call.kind === 'break supply') { if (trend15 !== 1) return { skip: 'break against the 15-min trend' }; stop = sup.bot - buf; from = sup; }
  else { if (trend15 !== -1) return { skip: 'break against the 15-min trend' }; stop = dem.top + buf; from = dem; }
  const to = nextZone(Z, d, d > 0 ? Math.max(px, from.top) : Math.min(px, from.bot)); if (!to) return { skip: 'no next zone to aim at' };
  const target = d > 0 ? to.bot : to.top, risk = d * (px - stop), reward = d * (target - px);
  if (!(risk > 0)) return { skip: 'price already past the stop' };
  if (reward < CFG.MIN_REWARD) return { skip: `next zone too close ($${Math.round(reward)})` };
  if (reward < CFG.MIN_RR * risk) return { skip: `reward $${Math.round(reward)} < risk $${Math.round(risk)}` };
  return { trade: { t, d, kind: call.kind, e: px, stop: +stop.toFixed(2), tp: +target.toFixed(2), why: call.why, zone: `${Math.round(from.bot)}-${Math.round(from.top)}`, toZone: `${Math.round(to.bot)}-${Math.round(to.top)}`, risk: +risk.toFixed(2), reward: +reward.toFixed(2) } };
}
// Walk an open trade through price ticks [{t, p}]: returns the exit or null.
export function manage(T, ticks) { for (const x of ticks) { if (x.t < T.t) continue;
    if (T.d > 0 ? x.p <= T.stop : x.p >= T.stop) return { how: 'stop', exitT: x.t, exitPx: T.stop };
    if (T.d > 0 ? x.p >= T.tp : x.p <= T.tp) return { how: 'target zone', exitT: x.t, exitPx: T.tp };
    if (x.t - T.t >= CFG.MAX_HOLD) return { how: '30 min', exitT: x.t, exitPx: x.p }; } return null; }
export function settle(T, X, bal) { const pnl = T.d * (X.exitPx - T.e) * T.qty - CFG.COST * T.qty; return Object.assign(T, X, { pnl: +pnl.toFixed(2), bal: +(bal + pnl).toFixed(2) }); }
export const sizeFor = (bal, T) => +Math.min(bal * CFG.RISK / T.risk, bal * CFG.LEV / T.e).toFixed(4);

// ---- 5-MINUTE STREAM (Dec 7, Salim: "the robot should be betting all the time on the 5-minute chart, only skip about 1 in 5,
// the coin flips; today it should have done at least 40"). At every 5-minute candle close it scores 7 votes (+1 long / -1 short):
// 5-min trend, 15-min trend, momentum (3 candles), last candle, buy/sell pressure (last 10 min), real order flow (60 s, live only),
// and room (more room to the next supply than to the next demand = long). |score| <= SKIP = coin flip -> no trade (and get flat).
// Otherwise trade that side: target = edge of the next zone that way (at least 0.6 x the 5-min average range, else 1.5x),
// stop = 2 x the 5-min average range (target fallback 3x). At the next close: same side or coin flip = hold, other side = reverse.
export const M5 = { SKIP: 1, STOP: 2, MIN_T: 0.6, ALT_T: 3, HOLD: 1 }; // Dec 7 replay (research/m5_replay.mjs, 5 days): this set = ~47 trades a day, -$8 after costs (+$59 before); skipping only ties = 73/day, -$103 // HOLD 1 = a coin-flip vote keeps an open trade (only a real flip, stop or target closes it)
export function m5Vote(c5, c15, c1, Z, px, flow) {
  const n = c5.length; if (n < 40) return null; const a5 = c5.slice(-14).reduce((q, b) => q + b.h - b.l, 0) / 14;
  let pv = 0, vv = 0; for (const b of c1.slice(-10)) { pv += (b.v || 0) * Math.sign(b.c - b.o); vv += b.v || 0; } const pr = vv ? pv / vv : 0;
  const ds = Z.sup.near ? Z.sup.near.bot - px : 1e9, dd = Z.dem.near ? px - Z.dem.near.top : 1e9;
  const v = { trend5: E.supertrend(c5).dir.at(-1), trend15: c15.length > 30 ? E.supertrend(c15).dir.at(-1) : 0, momentum: Math.sign(c5[n - 1].c - c5[n - 4].c), candle: Math.sign(c5[n - 1].c - c5[n - 1].o),
    pressure: Math.abs(pr) > 0.1 ? Math.sign(pr) : 0, flow: flow >= 1.1 ? 1 : flow > 0 && flow <= 1 / 1.1 ? -1 : 0, room: Math.abs(ds - dd) < 0.3 * a5 ? 0 : ds > dd ? 1 : -1 };
  const score = Object.values(v).reduce((q, x) => q + x, 0); return { v, score, d: Math.abs(score) <= M5.SKIP ? 0 : Math.sign(score), a5 }; }
export function m5Plan(V, Z, px, t) { const d = V.d, a = V.a5; const to = nextZone(Z, d, px); let tp = to ? (d > 0 ? to.bot : to.top) : null;
  if (!tp || d * (tp - px) < M5.MIN_T * a) tp = px + d * M5.ALT_T * a;
  return { t, d, kind: '5-min ' + (d > 0 ? 'long' : 'short') + ' ' + Math.abs(V.score) + '/7', e: px, stop: +(px - d * M5.STOP * a).toFixed(2), tp: +tp.toFixed(2), risk: +(M5.STOP * a).toFixed(2), reward: +(d * (tp - px)).toFixed(2),
    why: Object.entries(V.v).filter(([, x]) => x === d).map(([k]) => k).join(' + '), toZone: to ? `${Math.round(to.bot)}-${Math.round(to.top)}` : 'none (1.5x range)' }; }

// ---- live scalper (server) ----
export function createScalper(file = 'data/scalper.json') {
  const S = readJSON(file, null) || { started: Date.now(), note: 'Practice money only. Zone scalper on 10-second candles (scripts/scalper.mjs).', balance: 500, start: 500, open: null, closed: [], skips: [] };
  const ZT = new Map(); const raw = new Map(); let lastId = 0, minT = 0, c1 = [], c15 = [], c60 = [], lastCandles = 0, Z = null, lastZ = 0, recent = []; let dirty = false;
  async function trades() { // newest pages until we reach what we already have (first run: ~20 minutes back)
    let after = null, fresh = []; for (let p = 0; p < (lastId ? 8 : 80); p++) { const r = await getJSON(`${API}/trades?limit=1000${after ? '&after=' + after : ''}`); if (!Array.isArray(r) || !r.length) break;
      let mn = Infinity; for (const x of r) { mn = Math.min(mn, x.trade_id); if (x.trade_id > lastId) { const v = { t: Date.parse(x.time) / 1000, p: +x.price, s: +x.size, buy: x.side === 'sell' }; raw.set(x.trade_id, v); fresh.push(v); } }
      if (lastId && mn <= lastId) break; if (!lastId && Date.now() / 1000 - Math.min(...r.map(x => Date.parse(x.time) / 1000)) > 50 * 60) break; after = mn; } // v11.67: ~50 min on start (the chart calls need 45+ min of 10-s candles, like the app)
    for (const k of raw.keys()) if (k > lastId) lastId = k; const cut = Date.now() / 1000 - 70 * 60; for (const [k, v] of raw) if (v.t < cut) raw.delete(k);
    return fresh.sort((a, b) => a.t - b.t); }
  let c5c = [], c5At = 0; const c5Bars = async () => { const T = Date.now() / 1000; if (T - c5At >= 20) { try { c5c = (await candles(300)).filter(b => b.t + 300 <= T); c5At = T; } catch { } } return c5c; };
  const candles = async g => (await getJSON(`${API}/candles?granularity=${g}`)).map(x => ({ t: x[0], l: x[1], h: x[2], o: x[3], c: x[4], v: x[5] })).sort((a, b) => a.t - b.t);
  async function tick() {
    const now = Date.now() / 1000, fresh = await trades(); if (!raw.size) return;
    if (now - lastCandles >= 60) { [c1, c15, c60] = await Promise.all([candles(60), candles(900), candles(3600)]); lastCandles = now; }
    const T = Math.floor(now), cl = a => a.filter(b => b.t + (a === c1 ? 60 : a === c15 ? 900 : 3600) <= T);
    const rows = [...raw.values()].sort((a, b) => a.t - b.t), px = rows.at(-1).p, m = new Map();
    for (const x of rows) { const b = Math.floor(x.t / 10) * 10, k = m.get(b); if (!k) m.set(b, { t: b, o: x.p, h: x.p, l: x.p, c: x.p, v: x.s * x.p }); else { k.h = Math.max(k.h, x.p); k.l = Math.min(k.l, x.p); k.c = x.p; k.v += x.s * x.p; } }
    const c10 = fillGaps([...m.values()].filter(b => b.t + 10 <= T)).slice(-40);
    let buy = 0, sell = 0; for (const x of rows) if (now - x.t <= 60) { if (x.buy) buy += x.s * x.p; else sell += x.s * x.p; } const flow = buy > 0 && sell > 0 ? buy / sell : 0;
    if (now - lastZ >= 15 || !Z) { Z = E.keyZones(cl(c15).slice(-120), cl(c60).slice(-120), px, null, null, { c1: cl(c1).slice(-240) }); lastZ = now; }
    const tr15 = cl(c15).length > 30 ? E.supertrend(cl(c15)).dir.at(-1) : 0, press = pressure(c10);
    const call = c10.length >= 8 && T - c10.at(-1).t <= 40 ? E.zoneBet(c10.slice(-20), Z.sup.near, Z.dem.near, press, flow) : null;
    if (call) S.lastCall = { d: call.d, t: T, kind: call.kind };
    S.live = { t: T, px, sup: Z.sup.near && [Math.round(Z.sup.near.bot), Math.round(Z.sup.near.top)], dem: Z.dem.near && [Math.round(Z.dem.near.bot), Math.round(Z.dem.near.top)], press: +press.toFixed(2), flow: +flow.toFixed(2), trend15: tr15, call: call ? call.kind : null };
    // 1) manage the open trade with every new trade price since the last check
    if (S.open) { let X = manage(S.open, fresh.length ? fresh : [{ t: T, p: px }]);
      if (!X && call && call.d === -S.open.d) X = { how: 'opposite call: ' + call.kind, exitT: T, exitPx: px };
      if (X) { settle(S.open, X, S.balance); S.balance = S.open.bal; S.closed.push(S.open); S.closed = S.closed.slice(-300); console.log('scalper closed', S.open.d > 0 ? 'LONG' : 'SHORT', S.open.how, S.open.pnl); S.open = null; dirty = true; } }
    // 2) a new call -> new trade (cool-down after an exit, no repeat of the same call at the same zone within 2 minutes)
    // PAUSED (v12.01, Dec 11, Ultron): live practice 257 trades, 86 won (33%), -$322.74 of $500, both call kinds losing (reject demand -$184,
    // reject supply -$139). No new 10-s scalper trades; calls are still logged as skips so it can be re-tested. Set to false to resume.
    const SCALP_PAUSED = true; if (SCALP_PAUSED) S.paused = 'Paused Dec 11: 257 practice trades, 33% won, -$322.74. Calls are still logged; no new trades.'; else delete S.paused;
    if (SCALP_PAUSED && !S.open && call) { S.skips.push({ t: T, kind: call.kind, why: 'paused (losing in practice)' }); S.skips = S.skips.slice(-30); }
    if (!SCALP_PAUSED && !S.open && call) { const last = S.closed.at(-1), key = call.kind + '@' + (call.d > 0 ? (Z.dem.near || Z.sup.near || {}).bot : (Z.sup.near || Z.dem.near || {}).top);
      recent = recent.filter(r => T - r.t < CFG.SAME_ZONE);
      if ((!last || T - last.exitT >= CFG.COOL || /opposite/.test(last.how)) && !recent.some(r => r.key === key)) { recent.push({ key, t: T });
        const P = plan(call, Z, px, cl(c1), tr15, T);
        if (P.trade) { P.trade.qty = sizeFor(S.balance, P.trade); P.trade.flow = +flow.toFixed(2); P.trade.press = +press.toFixed(2); P.trade.trend15 = tr15; S.open = P.trade; dirty = true; console.log('scalper opened', P.trade.d > 0 ? 'LONG' : 'SHORT', P.trade.kind, P.trade.e, '->', P.trade.tp, 'stop', P.trade.stop); }
        else { S.skips.push({ t: T, kind: call.kind, why: P.skip }); S.skips = S.skips.slice(-30); } } }
    // 3) 5-minute stream (its own fake $500): stops/targets on every new trade price, decisions at each 5-minute close
    const F = S.m5 ||= { balance: 500, start: 500, open: null, closed: [], skipped: 0, decisions: 0, lastBar: 0 };
    if (F.open) { const X = manage(F.open, fresh.length ? fresh : [{ t: T, p: px }]); if (X) { settle(F.open, X, F.balance); F.balance = F.open.bal; F.closed.push(F.open); F.closed = F.closed.slice(-400); console.log('5m closed', F.open.how, F.open.pnl); F.open = null; dirty = true; } }
    // v11.41 (Salim Dec 8: "the 5-minute robot should follow BET UP / BET DOWN on the 10-second chart, with all the confluences, every
    // time"): ENTRY = the same 10-s BET UP/DOWN call as the app (zone reject/break + buy/sell pressure + real order flow, engine.js zoneBet),
    // and it only goes when at least one more confluence agrees: the 5-minute vote (7 votes at the last 5-min close) or the 15-min trend,
    // and neither is against it. Breaks also need the 15-min trend (plan()). Target = the next zone that way, stop = past the zone it came
    // from (same as the zone scalper); also out on an opposite call, when the 5-min vote turns against it, or after 15 minutes.
    const c5 = await c5Bars(); const bar = c5.length ? c5.at(-1).t : 0;
    if (bar && bar > F.lastBar) { F.lastBar = bar; const V = m5Vote(c5, cl(c15), cl(c1), Z, px, flow);
      // B5 (v11.42, Salim Dec 8: "keep betting every 5 minutes on the robot, take it to zero or find a way out"): a PAPER UP/DOWN bet on
      // BTC's next 5 minutes at EVERY 5-min close (Kalshi has no 5-min BTC market, so it's priced like a 50c binary: win +$0.96 per $1,
      // lose $1, fee included). Side: the latest BET UP/DOWN call (last 5 min) unless the 5-min vote is against it; else the 5-min vote;
      // else the 15-min trend; else the last 5-min candle. Stake 20% of its balance; one continuous balance (v11.43, see below).
      { const B = S.b5 ||= { bal: 100, start: 100, open: null, closed: [], days: {} }, day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(T * 1000));
        if (B.open) { const o = B.open, won = o.d * (px - o.e) > 0, pnl = won ? o.stake * 0.965 : -o.stake * 1.035; Object.assign(o, { exitPx: px, exitT: T, won, pnl: +pnl.toFixed(2) }); B.bal = +(B.bal + o.stake + pnl).toFixed(2); B.closed.push(o); B.closed = B.closed.slice(-600); B.open = null; dirty = true; }
        // v11.43 (Salim: "don't stop, no reset; after a few days I want it at zero or all the way up"): ONE continuous balance, no daily
        // reset. B.days only logs each day's end. If it goes broke (under $1) the run is recorded in B.runs and a new $100 run starts
        // at once, so betting never stops.
        if (B.day !== day) { if (B.day) B.days[B.day] = +(B.bal + (B.open ? B.open.stake : 0)).toFixed(2); B.day = day; }
        B.run ||= 1; B.runStart ||= T; if (B.bal < 1 && !B.open) { (B.runs ||= []).push({ run: B.run, from: B.runStart, to: T, bets: B.closed.filter(x => x.t >= B.runStart).length, end: B.bal }); B.run++; B.runStart = T; B.bal = 100; }
        const lc = S.lastCall && T - S.lastCall.t <= 300 ? S.lastCall : null, vd = V ? V.d : 0, c5l = c5.at(-1);
        const pickD = lc && vd !== -lc.d ? [lc.d, 'BET ' + (lc.d > 0 ? 'UP' : 'DOWN') + ' call (' + lc.kind + ')'] : vd ? [vd, '5-min vote ' + V.score + '/7'] : tr15 ? [tr15, '15-min trend'] : [c5l && c5l.c >= c5l.o ? 1 : -1, 'last 5-min candle'];
        if (B.bal >= 1) { const stake = +(0.2 * B.bal).toFixed(2); B.bal = +(B.bal - stake).toFixed(2); B.open = { t: T, d: pickD[0], e: px, stake, why: pickD[1], day }; dirty = true; }
        const C = B.closed, w = C.filter(x => x.won).length, td = C.filter(x => x.day === day), rn = C.filter(x => x.t >= B.runStart); B.summary = { bets: C.length, won: w, winRate: C.length ? +(w / C.length).toFixed(3) : null, today: td.length, todayWon: td.filter(x => x.won).length, run: B.run, runBets: rn.length, runWon: rn.filter(x => x.won).length,
          byWhy: Object.fromEntries(['BET', '5-min vote', '15-min trend', 'last 5-min candle'].map(k => { const a = C.filter(x => x.why.startsWith(k)); return [k, { n: a.length, won: a.filter(x => x.won).length }]; })) }; }
      if (V) { F.decisions++; F.last = { t: T, score: V.score, d: V.d, votes: V.v }; F.lastV = { d: V.d, score: V.score, t: T };
        if (F.open && V.d === -F.open.d) { settle(F.open, { how: '5-min vote turned against it', exitT: T, exitPx: px }, F.balance); F.balance = F.open.bal; F.closed.push(F.open); F.open = null; dirty = true; } } }
    if (F.open && ((call && call.d === -F.open.d) || T - F.open.t >= 15 * 60)) { settle(F.open, { how: call && call.d === -F.open.d ? 'opposite call: ' + call.kind : '15 minutes up', exitT: T, exitPx: px }, F.balance); F.balance = F.open.bal; F.closed.push(F.open); F.open = null; dirty = true; }
    if (!F.open && call) { const v5 = F.lastV && T - F.lastV.t < 600 ? F.lastV.d : 0, agree = [v5 === call.d && '5-min vote ' + Math.abs(F.lastV.score) + '/7', tr15 === call.d && '15-min trend'].filter(Boolean), against = v5 === -call.d || tr15 === -call.d;
      const key = 'm5:' + call.kind + '@' + Math.round(call.d > 0 ? ((Z.dem.near || {}).bot || 0) : ((Z.sup.near || {}).top || 0)), lastC = F.closed.at(-1);
      if (!agree.length || against) { F.skipped++; F.skipNote = { t: T, call: call.kind, why: against ? 'a confluence is against it' : 'no second confluence (5-min vote / 15-min trend)' }; }
      else if ((!lastC || T - lastC.exitT >= CFG.COOL || /opposite/.test(lastC.how)) && F.lastKey !== key + ':' + Math.floor(T / CFG.SAME_ZONE)) { F.lastKey = key + ':' + Math.floor(T / CFG.SAME_ZONE);
        const P = plan(call, Z, px, cl(c1), tr15, T);
        if (P.trade) { const tr = P.trade; tr.kind = 'BET ' + (call.d > 0 ? 'UP' : 'DOWN') + ' · ' + call.kind; tr.why = call.why + ' + ' + agree.join(' + '); tr.qty = sizeFor(F.balance, tr); tr.flow = +flow.toFixed(2); tr.press = +press.toFixed(2); F.open = tr; dirty = true; console.log('5m opened', tr.kind, tr.e, '->', tr.tp); }
        else { F.skipped++; F.skipNote = { t: T, call: call.kind, why: P.skip }; } } }
    { const C5 = F.closed, w = C5.filter(x => x.pnl > 0).length, pp = C5.reduce((q, x) => q + x.pnl, 0), today = new Date().toISOString().slice(0, 10);
      F.summary = { trades: C5.length, won: w, winRate: C5.length ? +(w / C5.length).toFixed(3) : null, pnl: +pp.toFixed(2), takenShare: F.decisions ? +(1 - F.skipped / F.decisions).toFixed(2) : null, today: C5.filter(x => new Date(x.t * 1000).toISOString().slice(0, 10) === today).length }; }
    // 4) CALL FLIPPER (v11.67, Salim Dec 9: "scalp exactly like the 10s chart: on every LONG close any short and go long, on every SHORT
    // close any long and go short, every call, right now"). PRACTICE MONEY ONLY: its own fake $500, nothing here places a real order.
    // Calls = the app's 10-s chart calls from the SAME code (engine.js turnAt / trackZones / zoneEvents / checks11): turns, zone rejects and
    // zone breaks, all grades. Zones = what the app's 10s chart tracks: 10-s chart zones, 1-min chart zones, and the 15m/1h near + strong zones
    // (the server has no 6-hour/daily candles, so very old far zones can differ). Always in the market after the first call; a same-direction
    // call does nothing. Size = 1x the fake balance in BTC at entry. COST = $50 per BTC per round trip: Coinbase BTC futures taker fees
    // (~$20/BTC both sides) + ~$15 slippage each side. 12-hour 10-s replay (Dec 8-9): ~43 flips an hour, 43% won, +$0.8 a flip per BTC
    // before costs (break-even), -$49 a flip after costs = about -$24,000 per BTC traded in 12 hours (-$250 on the $500 practice size).
    { const F = S.flip ||= { balance: 500, start: 500, cost: 50, open: null, closed: [], tq: [], zq: [], lastT: 0, note: 'Practice money only. Stop-and-reverse on every 10s chart call (turn, zone reject, zone break). Cost $50 per BTC round trip.' };
      const all10 = fillGaps([...m.values()].filter(b => b.t + 10 <= T));
      if (all10.length > 60) { const pxNow = all10.at(-1).c, c1c = cl(c1), c15c = cl(c15), c60c = cl(c60), c5 = await c5Bars();
        try { const KZ = E.keyZones(c15c.slice(-120), c60c.slice(-120), pxNow, null, null, { flip: true, c5: c5.slice(-150) }), K1 = E.keyZones(c15c.slice(-120), c60c.slice(-120), pxNow, null, null, { c5: c5.slice(-150), c1: c1c.slice(-240), chart: true }), K10 = E.keyZones(c15c.slice(-120), c60c.slice(-120), pxNow, null, null, { c1: all10.slice(-240), chart: true });
          const nx = (K, side) => (K[side].list || []).find(z => z !== K[side].near && z !== KZ[side].strong && z.tf <= 5) || null;
          E.trackZones(ZT, [K10.sup.near, K10.dem.near, nx(K10, 'sup'), nx(K10, 'dem'), K1.sup.near, K1.dem.near, nx(K1, 'sup'), nx(K1, 'dem'), KZ.sup.near, KZ.dem.near, KZ.sup.strong, KZ.dem.strong], all10.at(-1).t + 10); } catch (e) { }
        if (!F.lastT || T - F.lastT > 120) F.lastT = all10.at(-2).t; // first start / after a restart: no trading on old candles
        const i0 = all10.findIndex(b => b.t > F.lastT); if (i0 >= 0) for (let i = Math.max(42, i0); i < all10.length; i++) { const b = all10[i], nw = [];
          for (const c of E.turnAt(all10, i, F.tq)) { c.kind = 'turn'; F.tq.push(c); nw.push(c); }
          for (const c of E.zoneEvents(ZT, all10, i, F.zq)) { F.zq.push(c); nw.push(c); }
          F.lastT = b.t;
          for (const c of nw) { let n = null; try { const j = c1c.findLastIndex(x => x.t + 60 <= c.t); if (j >= 30) n = E.checks11(c1c, j, c15c, c60c, b.c, T - c.t < 60 ? flow : 0)[c.d].n; } catch (e) { }
            const call = { t: c.t, d: c.d, kind: c.kind, n, g: n == null ? null : n >= 7 ? 'A' : n >= 5 ? 'B' : 'C', px: b.c }; F.last = call;
            if (F.open && F.open.d === c.d) continue; // same direction: nothing
            if (F.open) { const o = F.open, gross = o.d * (b.c - o.e) * o.qty, pnl = gross - F.cost * o.qty; Object.assign(o, { exitT: c.t, exitPx: b.c, closeCall: call, gross: +gross.toFixed(2), pnl: +pnl.toFixed(2) });
              F.balance = +(F.balance + pnl).toFixed(2); o.bal = F.balance; F.closed.push(o); F.closed = F.closed.slice(-500); console.log('flipper closed', o.d > 0 ? 'LONG' : 'SHORT', o.pnl); }
            if (F.balance < 10) { (F.runs ||= []).push({ to: c.t, end: F.balance }); F.balance = 500; } // broke: a new $500 practice run
            F.open = { t: c.t, d: c.d, e: b.c, qty: +(F.balance / b.c).toFixed(5), openCall: call }; dirty = true; console.log('flipper opened', c.d > 0 ? 'LONG' : 'SHORT', c.kind, b.c); }
          F.tq = F.tq.slice(-200); F.zq = F.zq.slice(-200); } }
      const C = F.closed, nowT = T, day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(nowT * 1000)), dayOf = x => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(x.exitT * 1000));
      const agg = a => ({ n: a.length, won: a.filter(x => x.pnl > 0).length, pnl: +a.reduce((q, x) => q + x.pnl, 0).toFixed(2), gross: +a.reduce((q, x) => q + (x.gross || 0), 0).toFixed(2) });
      F.summary = { today: agg(C.filter(x => dayOf(x) === day)), h24: agg(C.filter(x => nowT - x.exitT < 86400)), all: agg(C), openPnl: F.open ? +(F.open.d * (px - F.open.e) * F.open.qty - F.cost * F.open.qty).toFixed(2) : null, px }; }
    const C = S.closed, won = C.filter(x => x.pnl > 0).length, pnl = C.reduce((s, x) => s + x.pnl, 0);
    S.summary = { trades: C.length, won, winRate: C.length ? +(won / C.length).toFixed(3) : null, pnl: +pnl.toFixed(2), avg: C.length ? +(pnl / C.length).toFixed(2) : null,
      byKind: Object.fromEntries(['reject demand', 'reject supply', 'break supply', 'break demand'].map(k => { const a = C.filter(x => x.kind === k); return [k, { n: a.length, won: a.filter(x => x.pnl > 0).length, pnl: +a.reduce((s, x) => s + x.pnl, 0).toFixed(2) }]; })) };
    S.updated = new Date().toISOString(); writeJSON(file, S); }
  return { tick, get dirty() { return dirty; }, clean() { dirty = false; }, state: S };
}
