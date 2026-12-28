// PRACTICE ROBOT (v9.4, Dec 4): trades the app's two tested Bitcoin signals with FAKE money, around the clock on GitHub,
// and practice-bets Kalshi's 15-minute Bitcoin markets at real Kalshi prices. No account, no keys, no real money.
//  - ZONE signal: first touch of a strong demand (LONG) / supply (SHORT) zone; limit at the zone edge, stop 0.25 hourly moves past
//    the zone, target half an hourly move, max 24h. 6-month test: 78-83% won, +$50-73 a trade per BTC after $30 cost.
//  - CROWD signal: 15-min trend flip taken only when funding shows the crowd on the other side; stop 1.5 hourly moves, exit on the
//    next flip or 24h. 6-month test: 34% won, +$86 a trade (lost in the choppy summer).
//  - Size: risk 1% of the practice balance per trade (Salim, Dec 7: "use the useful ones"; every lesson said 1-2%, and at 5% a normal
//    7-8 loss streak halved the account in the backtests: team board, lesson #13). B grade = half. Cost $30 per BTC.
//  - Kalshi practice: when a Zone signal fires and the open 15-min market still has 4+ minutes left, buy the zone's side
//    (UP = yes, DOWN = no) for $5 if it costs 60c or less; settled from Kalshi's own result. Kalshi fee 7% x p x (1-p) a contract.
// Same rules as the app (index.html crowdCalc / zoneCalc). Results: data/robot.json, shown on the app's Robot card.
import crypto from 'crypto'; import { demoGet } from './combo15_demo.mjs'; import { createRequire } from 'module'; import { getJSON, sleep, readJSON, writeJSON } from './lib.mjs'; import * as TOOLS from './tools.mjs'; import { settleOpen } from './zone_exit.mjs'; import { readyMeter } from './ready_lib.mjs'; import { feedState, feedRecord } from './feed_guard.mjs';
const E = createRequire(import.meta.url)('../engine.js');
// RISK 2% (v12.16, Salim Dec 12: "invest more and more in each Coinbase trade"): each practice trade already holds $300-$1,600 of Bitcoin
// (more than the whole $500 on tight-stop Zone trades); what changes is how much is lost if the stop hits: 1% -> 2% of the balance (~$12).
// 2% is the top of the 1-2% range every lesson gave; at 5% (Dec 6) a normal losing streak halved the account. Zone 6-month test at 2%: worst drop ~13%.
const FILE = process.env.ROBOT_FILE || 'data/robot.json', COST = 30, RISK = 0.02, KSTAKE = 15, LAB_STAKE = 20; // Kalshi practice/demo stakes (Salim, Dec 5: $10-20 a bet; demo money only)
const now = Date.now(), Tn = Math.floor(now / 1000);
const L = readJSON(FILE, null) || { started: now, note: 'Practice money only', balance: 500, start: 500, open: [], closed: [], seen: {}, kalshi: { balance: 100, open: [], closed: [] } };

async function cb(g, need, prod = 'BTC') { let all = [], end = now; for (let p = 0; p < Math.ceil(need / 300); p++) { const start = end - g * 300 * 1000; const j = await getJSON(`https://api.exchange.coinbase.com/products/${prod}-USD/candles?granularity=${g}&start=${new Date(start).toISOString()}&end=${new Date(end).toISOString()}`); all = all.concat(j.map(r => ({ t: r[0], l: +r[1], h: +r[2], o: +r[3], c: +r[4], v: +r[5] }))); end = start; await sleep(150); }
  const m = new Map(); for (const b of all) m.set(b.t, b); return [...m.values()].sort((a, b) => a.t - b.t); }
async function funding() { let st = now - 32 * 86400e3; const out = []; for (let k = 0; k < 4; k++) { const r = await fetch('https://api.hyperliquid.xyz/info', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'fundingHistory', coin: 'BTC', startTime: st }) }); const a = await r.json(); if (!a.length) break; for (const x of a) out.push({ t: Math.floor(x.time / 1000), f: +x.fundingRate }); if (a.length < 500) break; st = a.at(-1).time + 1; } return out; }

const c15 = E.closedSlice(await cb(900, 2100), Tn, 900, 2100), c60 = E.closedSlice(await cb(3600, 300), Tn, 3600, 300), H = await funding();
const TICK = await getJSON('https://api.exchange.coinbase.com/products/BTC-USD/ticker'), live = TICK.price * 1;
const lb = (arr, t, g = 0) => { let lo = 0, hi = arr.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m].t + g <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
// APPROACH VOLUME (v12.01, Dec 11, research/zone_volume_retest.mjs): volume of the 3 closed 15-min candles before a Zone touch vs the 20 before them.
// Heavy approach (>= 2x) won 93% (+0.41R) on Jun-Dec 2026 but only +0.26R with one flat third on Dec 2025-Jun 2026, so it is LOGGED for a forward test, not traded on.
const approachVol = t => { const j = lb(c15, t, 900) + 1; if (j < 23) return null; const m = a => a.reduce((s, c) => s + (c.v || 0), 0) / a.length, b = m(c15.slice(j - 23, j - 3)); return b ? +(m(c15.slice(j - 3, j)) / b).toFixed(2) : null; };
// funding: 8h average vs the last 30 days (share of hours with lower funding)
const avg8 = H.map((x, i) => { let s = 0, n = 0; for (let k = Math.max(0, i - 7); k <= i; k++) { s += H[k].f; n++; } return s / n; });
const pctAt = t => { const i = lb(H, t); if (i < 0) return null; const w = avg8.slice(Math.max(0, i - 720), i + 1); if (w.length < 168) return null; return w.filter(x => x < avg8[i]).length / w.length; };
const atrW = []; { let v = 0; c60.forEach((b, i) => { const p = c60[i - 1]; const tr = p ? Math.max(b.h - b.l, Math.abs(b.h - p.c), Math.abs(b.l - p.c)) : b.h - b.l; v = i ? (v * 13 + tr) / 14 : tr; atrW.push({ t: b.t + 3600, v }); }); }
const atrWilder = t => { const i = lb(atrW, t); return i >= 0 ? atrW[i].v : 0; };
const atrMean = t => { const i = lb(c60, t, 3600); const c = c60.slice(Math.max(0, i - 14), i + 1); return c.length ? c.reduce((s, b) => s + b.h - b.l, 0) / c.length : 0; };

// ---- CROWD signal trades (same as app crowdCalc) ----
const crowd = []; { const st = E.supertrend(c15).dir; let busy = 0;
  for (let i = 40; i < c15.length; i++) { if (st[i] === st[i - 1]) continue; const d = st[i], tc = c15[i].t + 900; if (tc < busy) continue; const a = atrWilder(tc); if (!a) continue; const p = pctAt(tc); if (p == null) continue; if (d > 0 ? !(p < 0.5) : !(p > 0.5)) continue;
    const e = c15[i].c, stop = e - d * 1.5 * a; const T = { sig: 'crowd', t: tc, d, e, stop, tp: null, how: null };
    for (let j = i + 1; j < c15.length; j++) { const x = c15[j]; if (d > 0 ? x.l <= stop : x.h >= stop) { Object.assign(T, { how: 'stop', exitT: x.t + 900, exitPx: stop }); break; } if (st[j] === -d) { Object.assign(T, { how: 'trend flip', exitT: x.t + 900, exitPx: x.c }); break; } if (x.t + 900 - tc >= 86400) { Object.assign(T, { how: '24 hours', exitT: x.t + 900, exitPx: x.c }); break; } }
    crowd.push(T); if (!T.how) break; busy = T.exitT; } }

// ---- ZONE signal trades (same as app zoneCalc) ----
// FILL = how far price must trade THROUGH the zone edge for a resting limit order to count as filled (0.05 hourly moves).
// Vision's audit (Dec 4): a candle merely touching the edge doesn't prove a fill. Retest: touch-only +$50/+$73/+$73 a trade;
// trade-through 0.05 => 73-77% won, +$28/+$50/+$50; random timing -$28 to -$35.
const FILL = 0.05, zoneWait = [];
let ZK = null; const zoneT = []; { const st60 = E.supertrend(c60).dir; const zones = new Map();
  for (let i = Math.max(120, c60.length - 24 * 7); i < c60.length; i++) { const t = c60[i].t + 3600, i15 = lb(c15, t, 900); if (i15 < 119) continue;
    const K = E.keyZones(c15.slice(i15 - 119, i15 + 1), c60.slice(i - 119, i + 1), c60[i].c, null, null); ZK = K;
    for (const s of ['sup', 'dem']) for (const k of ['near', 'strong']) { const z = K[s][k]; if (!z) continue; const key = s + Math.round(z.top) + '|' + Math.round(z.bot); if (!zones.has(key)) zones.set(key, { ...z, side: s, seen: t, strong: k === 'strong' || z.score >= 6 }); } }
  for (const z of zones.values()) { if (!z.strong) continue; const d = z.side === 'dem' ? 1 : -1, edge = d > 0 ? z.top : z.bot, far = d > 0 ? z.bot : z.top, j0 = lb(c15, z.seen, 900) + 1;
    let done = false;
    for (let j = j0; j < c15.length; j++) { const b = c15[j]; if (j > j0 + 96 * 4) { done = true; break; } if (d > 0 ? b.c < far : b.c > far) { done = true; break; }
      if (d > 0 ? b.l <= edge - FILL * atrMean(b.t) : b.h >= edge + FILL * atrMean(b.t)) { done = true; const a = atrMean(b.t), stop = far - d * 0.25 * a, tp = edge + d * 0.5 * a; const T = { sig: 'zone', t: b.t, d, e: edge, stop, tp, how: null, grade: st60[lb(c60, b.t, 3600)] === d ? 'A' : 'B' };
        for (let k = j; k < c15.length; k++) { const x = c15[k]; if (d > 0 ? x.l <= stop : x.h >= stop) { Object.assign(T, { how: 'stop', exitT: x.t + 900, exitPx: stop }); break; } if ((d > 0 ? x.h >= tp : x.l <= tp) && (k > j || (d > 0 ? x.c >= tp : x.c <= tp))) /* v12.60: a target inside the fill candle counts only when that candle closes past it (its high / low can be from before the fill) */ { Object.assign(T, { how: 'target', exitT: x.t + 900, exitPx: tp }); break; } if (x.t + 900 - b.t >= 86400) { Object.assign(T, { how: '24 hours', exitT: x.t + 900, exitPx: x.c }); break; } }
        zoneT.push(T); break; } }
    if (!done && Tn - z.seen < 4 * 86400) zoneWait.push({ d, edge, far }); }
  // LIVE FILL (same as the app): a waiting zone traded through by the live price fills now; keyed to the 15-min bar it happens in,
  // so the closed-candle check later produces the SAME trade (same key) instead of a second one.
  const tb = Math.floor(Tn / 900) * 900; for (const w of zoneWait) { const a = atrMean(tb); if (a && (w.d > 0 ? live <= w.edge - FILL * a : live >= w.edge + FILL * a)) zoneT.push({ sig: 'zone', t: tb, d: w.d, e: w.edge, stop: w.far - w.d * 0.25 * a, tp: w.edge + w.d * 0.5 * a, how: null, live: 1, grade: st60[lb(c60, tb, 3600)] === w.d ? 'A' : 'B' }); }
  zoneT.sort((a, b) => a.t - b.t); const last = { 1: -Infinity, '-1': -Infinity }; for (let i = 0; i < zoneT.length; i++) { const T = zoneT[i]; if (T.t < last[T.d] + 4 * 3600) { zoneT.splice(i--, 1); continue; } last[T.d] = T.t; }
  // ONE ZONE TRADE AT A TIME (v11.0, Dec 6; research/zone_one_open.mjs, Jun 4-Dec 6, strict fill, $30/BTC): no new Zone trade while
  // another Zone trade (either direction) is still open. Trades taken while one was open won 50% and lost -$70 each (16 trades);
  // the rule made +$20,032 vs +$18,911 per BTC, better in 2 of 3 periods (-$31 in the first), and a real futures account nets a
  // long against a short anyway. Trades the robot already opened are kept (so their exits still count).
  { let busy = 0; for (let i = 0; i < zoneT.length; i++) { const T = zoneT[i]; if (T.t < busy && L.seen[T.sig + ':' + T.d + ':' + T.t] !== 1) { zoneT.splice(i--, 1); continue; } busy = Math.max(busy, T.exitT || Infinity); } } }

// ---- practice ledger: open new signals that appeared after the robot started, close finished ones ----
const key = T => T.sig + ':' + T.d + ':' + T.t;
// SAFETY (Vision's audit, Dec 4): risk includes the $30/BTC cost; at most MAX_OPEN positions at once; no new entries when the
// price data is stale (last closed 15-min candle older than 30 minutes).
// v12.76 STALE-FEED GUARD (scripts/feed_guard.mjs): also stale when Coinbase's last trade is over 3 minutes old (exchange halt: the candles keep
// coming, flat, with zero volume, so the candle-age check alone never fired on Dec 19) and until 3 full candles of real trading after it.
const MAX_OPEN = 2, FEED = feedState({ now, tickerTime: TICK.time, c15 }), stale = !FEED.ok; feedRecord(L, FEED, now, live);
// NEWS PAUSE (Dec 5, Salim: trade with the news in mind). The market-watch task (Claude, a few times a day) writes
// data/market_brief.json; it sets pauseUntil only around big scheduled events (CPI, Fed decision, jobs report) or a major shock,
// for at most ~2 hours. While paused the robot opens no NEW trades (open trades keep their stops/targets). Skips are counted
// (L.newsSkipped) so we can check later whether pausing helped.
// v12.56 FIX (Ultron Dec 16): with no pauseFrom, the pause starts 2 hours before pauseUntil (not at once). The 4:47 AM brief wrote only
// pauseUntil 14:45Z for an 8:00-9:45 AM ET pause, so every Kalshi lab bet stopped from 09:47Z: 5 hours instead of 1 h 45 min.
const BRIEF = readJSON('data/market_brief.json', {}), pauseStart = BRIEF.pauseFrom ? Date.parse(BRIEF.pauseFrom) : Date.parse(BRIEF.pauseUntil) - 2 * 3600e3,
  newsPause = BRIEF.pauseUntil && Date.parse(BRIEF.pauseUntil) > now && Date.parse(BRIEF.pauseUntil) - now < 6 * 3600e3
  && !(pauseStart > now); // optional pauseFrom (Dec 9): the pause starts there; without it, 2 hours before pauseUntil
// STOP WHAT LOSES (Salim, Dec 6: "stop applying strategies that fail; only do what makes you win"). A signal opens no new practice trades once
// its LIVE record is losing after 10+ finished trades, or has lost $100+ (20% of the $500) at any count. Its record is kept; it restarts
// only when the daily upgrade re-tests it on fresh data and turns it back on (L.stopped[sig] deleted). Applies to Zone, Crowd and Rules.
// RETIRED (Dec 10, research/rules_session_test.mjs): the Rules signal replayed on 150 days of Coinbase 1-min candles (Jul 13-Dec 10, same checks,
// stop/target/4h exit, $30/BTC) reproduced 26 of 26 live trades but LOST overall: 1,184 trades, 41% won, -82R, negative in every third and every
// session (order-flow check on / off / proxied: -80 to -92R). Its live +$59 was a good week (replay since Dec 6: +4.6R). So the robot keeps
// computing and logging it (watch only) but opens no new Rules trades. The app shows it as WATCH ONLY.
// RETIRED (v12.62, Dec 17, research/zone_coins/oos_prev_year.mjs): Zone counted honestly (fill candle replayed on 1-minute candles, $30/BTC)
// loses in two SEPARATE years: Dec 2024-Dec 2025 834 trades, 57% won, -$38 a trade (1 of 6 periods up; before cost -$8) and Dec 2025-Dec 2026
// 890 trades, 61%, -$15 (data/zone_coins_test.json). Live since the Dec 10 resume: 14 trades, -$2.54 (auto-stopped Dec 16). Watch only, same as Rules:
// the app still shows the calls, the robot opens no new Zone practice trades. Kalshi Zone bets were a separate rule until v12.89 (see KZONE_WATCH).
const RETIRED = { rules: 'Dec 10: 150-day replay loses (1,184 trades, 41% won, -82R, every third negative)', zone: 'Dec 17: honest count loses in two separate years (834 trades -$38 a trade; 890 trades -$15 a trade, $30/BTC cost)' };
// RESUMED (Dec 10): Zone was auto-stopped at -$64.93 after 10 trades, but 3 of its 4 losses were the old 5%-risk size (Dec 6, -$30 each).
// Re-test on fresh data (research/zone_session_shorts.mjs, Jun 8-Dec 10): 438 trades, 75% won, +$19,056 per BTC, thirds +3,350 / +9,377 / +6,330.
// It restarts with a fresh live count: only trades opened after the resume count toward the next stop.
const RESUME = { zone: '2026-12-10T10:00:00Z' };
for (const [sg, at] of Object.entries(RESUME)) { const S0 = (L.stopped ||= {})[sg]; if (S0 && Date.parse(S0.at) < Date.parse(at)) { delete L.stopped[sg]; ((L.resumed ||= {})[sg]) = { at: new Date().toISOString(), why: 'fresh re-test passed', before: S0 }; } }
const KILL = sig => { if (RETIRED[sig]) return true; if ((L.stopped ||= {})[sig]) return true; const since = L.resumed && L.resumed[sig] ? Date.parse(L.resumed[sig].at) : 0, c = L.closed.filter(x => x.sig === sig && (x.opened || x.t * 1000) >= since), p = c.reduce((s, x) => s + (x.pnl || 0), 0);
  if ((c.length >= 10 && p < 0) || p <= -100) { L.stopped[sig] = { at: new Date().toISOString(), trades: c.length, pnl: +p.toFixed(2), why: c.length >= 10 ? 'losing after 10+ live trades' : 'lost $100+ live' }; return true; } return false; };
const lookup = new Map([...crowd, ...zoneT].map(x => [key(x), x]));
const openAt = (t, noZone) => [...L.open, ...L.closed].filter(P => (!noZone || P.sig !== 'zone') && P.t <= t && (() => { const x = lookup.get(P.k); const end = P.exitT || (x && x.exitT); return !end || end > t; })()).length;
for (const T of [...crowd, ...zoneT].sort((a, b) => a.t - b.t)) { if (T.t * 1000 < L.started || L.seen[key(T)]) continue;
  if (newsPause) { L.seen[key(T)] = 'news pause'; L.newsSkipped = (L.newsSkipped || 0) + 1; L.lastNewsSkip = { t: T.t, sig: T.sig, d: T.d, why: BRIEF.pauseWhy || '' }; continue; }
  if (KILL(T.sig)) { L.seen[key(T)] = 'stopped (losing live)'; continue; }
  // LATE SIGNAL GUARD (v11.55, Dec 8; Vision's audit): a signal older than 2 hours is never opened. Zone history is rebuilt from a rolling
  // 7-day window, so an old (Dec 4) zone fill reappeared on Dec 8 and was opened AND closed at once with its 4-day-old exit (+$6.35 credited,
  // exit 91h before opening). Live fills open within ~15 min of their bar (max seen 0.2h), so 2h never drops a real one.
  if (Tn - T.t > 2 * 3600) { L.seen[key(T)] = 'late (not opened)'; L.lateSkipped = (L.lateSkipped || 0) + 1; continue; }
  // ALREADY-FINISHED GUARD (v11.57, Dec 8; Vision's "no exit before the recorded open"): a closed-candle signal whose stop/target was
  // already hit before this run (fill and exit inside the same 15-min bar, e.g. zone:-1:1796757300 filled 19:15Z, target by 19:30Z,
  // opened 19:30:24Z, +$2.66 credited) was never really tradable by the robot. Never open it; count it (L.finishedSkipped).
  if (T.how && T.exitT * 1000 <= now) { L.seen[key(T)] = 'finished before open'; L.finishedSkipped = (L.finishedSkipped || 0) + 1; continue; }
  // ZONE OWN SLOT (v11.70, Dec 9; research/zone_session_shorts.mjs PARITY=1): 3 of the 4 Zone fills the backtest took Dec 6-9 that the
  // robot missed were skipped only because a Crowd + Rules trade already filled the 2 slots. The tested Zone rule (75% won, 437 trades) has
  // no such cap, only one Zone trade at a time (the gate above). So Zone ignores the Crowd/Rules cap; at most 3 open (1% risk each).
  if (stale || (T.sig === 'zone' ? L.open.length >= MAX_OPEN + 1 : openAt(T.t, true) >= MAX_OPEN)) { L.seen[key(T)] = 'skipped'; L.skipped = (L.skipped || 0) + 1; continue; } L.seen[key(T)] = 1;
  // v12.24: Zone fills in the Friday after-expiry window (E.expiryWin, Fri 08-16 UTC) get 1.5x risk; tagged xp:1 for the forward test.
  const xp = T.sig === 'zone' && E.expiryWin(T.t), rk = L.balance * RISK * (xp ? E.EXPIRY_SIZE : 1);
  const size = rk / (Math.abs(T.e - T.stop) + COST); L.open.push({ ...T, k: key(T), size: +size.toFixed(5), riskUsd: +rk.toFixed(2), opened: now, ...(T.sig === 'zone' ? { vr: approachVol(T.t), ...(xp ? { xp: 1 } : {}) } : {}) }); }
// OWN LEVELS (v12.08, Dec 12; Vision's audit of zone:1:1796958000): a live Zone fill records its stop/target from the hourly move at
// fill time; the closed-candle rebuild can compute slightly different levels (the newest hourly candle was not in Coinbase's data yet),
// and the trade was then closed at the REBUILT target ($46,638) instead of its own ($46,775): +$0.99 instead of +$2.27. Now a Zone
// position is always judged against the stop and target it was opened with (same bars, same order: stop first, 24h limit).
// v12.39 (Dec 15): the own-level check now runs for EVERY open Zone position, also when the rebuild no longer lists the trade
// (scripts/zone_exit.mjs; zone:1:1797307200 sat open 2.5x past its stop because a broken demand zone is not rebuilt). A trade that
// still cannot be judged and vanished for 3 days is dropped as before, but now it is written to L.dropped instead of disappearing.
// v12.40 (Dec 15): a Crowd trade that vanished from the rebuild is judged on its own stop / trend flip / 24 hours (crowdOwnExit).
const st15 = E.supertrend(c15).dir;
// v12.60: 1-minute candles for a Zone trade whose fill candle is recent, so a target inside that candle is only booked when it came AFTER the fill.
let zm1 = null; if (L.open.some(P => P.sig === 'zone' && Tn - P.t < 2 * 3600)) { try { zm1 = (await cb(60, 150)).filter(b => b.t + 60 <= Tn); } catch (e) { zm1 = null; } }
for (const P of [...L.open]) { const T = [...crowd, ...zoneT].find(x => key(x) === P.k), r = settleOpen(P, T, c15, Tn, now, st15, zm1);
  if (r.close) { const X = r.close, pnl = (X.exitPx - P.e) * P.d * P.size - COST * P.size; L.balance = +(L.balance + pnl).toFixed(2); L.closed.push({ ...P, how: X.how, exitT: X.exitT, exitPx: X.exitPx, pnl: +pnl.toFixed(2), balanceAfter: L.balance, ...(T ? {} : { gone: 1 }) }); L.open = L.open.filter(x => x.k !== P.k); }
  else if (r.drop) { (L.dropped ||= []).push({ k: P.k, sig: P.sig, d: P.d, e: P.e, stop: P.stop, size: P.size, opened: P.opened, at: now, last: P.now ?? null }); L.dropped = L.dropped.slice(-50); L.open = L.open.filter(x => x.k !== P.k); } }
// ---- RULES SIGNAL (Salim, Dec 6: all trader rules as ONE signal, A and B grades shown in the app and followed by the robot) ----
// 11 checks per direction on the live 1-minute data + real order flow. A break of the last 10 minutes' range, momentum and continuation are required,
// then B = 7+ checks, A = 9+ checks. Paper only. The robot follows A and B: B at half risk, A at full risk, stop 1.2x and target 2x the 15-min ATR, time exit 4h,
// one rules trade open at a time, news pause and stale-data rules apply, 20 minutes between signals of the same direction.
const RS = L.rules ||= { sig: null, hist: [] };
try {
  const m1 = (await cb(60, 150)).filter(b => b.t + 60 <= Tn), j = m1.length - 1;
  // manage open rules trades first (stop, target, 4h time exit) using the 1-minute candles since entry
  for (const P of [...L.open].filter(x => x.sig === 'rules')) { let how = null, px = null, et = null;
    for (const x of m1) { if (x.t * 1000 + 60000 <= P.opened) continue; if (P.d > 0 ? x.l <= P.stop : x.h >= P.stop) { how = 'stop'; px = P.stop; et = x.t + 60; break; } if (P.d > 0 ? x.h >= P.tp : x.l <= P.tp) { how = 'target'; px = P.tp; et = x.t + 60; break; } }
    if (!how && now - P.opened > 4 * 3600e3) { how = 'time'; px = live; et = Tn; }
    if (how) { const pnl = (px - P.e) * P.d * P.size - COST * P.size; L.balance = +(L.balance + pnl).toFixed(2); L.closed.push({ ...P, how, exitT: et, exitPx: px, pnl: +pnl.toFixed(2), balanceAfter: L.balance }); L.open = L.open.filter(x => x.k !== P.k); } }
  if (j >= 30 && !stale) {
    const tape = await TOOLS.tradeTape(now), a15 = atrMean(Tn) || 0, stc = E.supertrend(c15).dir.at(-1), st6 = E.supertrend(c60).dir.at(-1);
    let hi = -1e9, lo = 1e9; for (let q = j - 10; q < j; q++) { hi = Math.max(hi, m1[q].h); lo = Math.min(lo, m1[q].l); } let ar = 0, va = 0; for (let q = j - 14; q < j; q++) { ar += (m1[q].h - m1[q].l) / 14; va += (m1[q].v || 0) / 14; }
    let pv = 0, vv = 0; for (const b of m1.slice(-5)) { pv += (b.v || 0) * Math.sign(b.c - b.o); vv += b.v || 0; } const press = vv ? pv / vv : 0;
    const mvs = c15.slice(-680).map(b => Math.abs(b.c - b.o)), med = [...mvs].sort((x, y) => x - y)[Math.floor(mvs.length / 2)], wild = mvs.slice(-8).reduce((x, y) => x + y, 0) / 8 > 1.5 * med;
    const c = m1[j].c, o1 = m1[j].o, ev = {};
    for (const d of [1, -1]) { const zOpp = ZK && (d > 0 ? ZK.sup : ZK.dem), zz = zOpp && (zOpp.strong || zOpp.near), into = zz && live >= zz.bot - 0.25 * a15 && live <= zz.top + 0.25 * a15;
      const ck = { 'Range break (10 min)': d > 0 ? c > hi + 0.3 * ar : c < lo - 0.3 * ar, 'Momentum (3 min)': d * (c - m1[j - 3].c) > 0, 'Continuation (2 candles)': d * (c - m1[j - 1].c) > 0 && d * (m1[j - 1].c - m1[j - 2].c) > 0,
        'Buy/sell pressure agrees': d * press > 0, 'Real order flow 1.5x': d > 0 ? tape.ratio >= 1.5 : tape.ratio > 0 && tape.ratio <= 1 / 1.5, 'Strong candle': Math.abs(c - o1) >= 0.6 * ar, 'Volume above average': (m1[j].v || 0) > va,
        '15m trend agrees': d * stc > 0, '1h trend agrees': d * st6 > 0, 'Calm market': !wild, 'Not into a zone': !into };
      const n = Object.values(ck).filter(Boolean).length, core = ck['Range break (10 min)'] && ck['Momentum (3 min)'] && ck['Continuation (2 candles)'];
      ev[d] = { d, n, ck, grade: core && n >= 9 ? 'A' : core && n >= 7 ? 'B' : null }; }
    const best = ev[1].n >= ev[-1].n ? ev[1] : ev[-1]; RS.sig = { t: Tn, price: Math.round(live), d: best.d, n: best.n, grade: best.grade, checks: best.ck, long: ev[1].n, short: ev[-1].n, retired: RETIRED.rules || null };
    if (best.grade) { const last = RS.hist.filter(x => x.d === best.d).at(-1);
      if (!last || Tn - last.t > 20 * 60) { const sg = { t: Tn, d: best.d, grade: best.grade, n: best.n, price: Math.round(live), why: Object.entries(best.ck).filter(([, v]) => v).map(([k]) => k) }; RS.hist.push(sg); RS.hist = RS.hist.slice(-60);
        const open = L.open.filter(x => x.sig === 'rules').length;
        if (!newsPause && !KILL('rules') && open < 1 && L.open.filter(x => x.sig !== 'zone').length < MAX_OPEN && a15) { const risk = L.balance * RISK * (best.grade === 'A' ? 1 : 0.5), stop = live - best.d * 1.2 * a15, tp = live + best.d * 2 * a15, size = risk / (Math.abs(live - stop) + COST);
          L.open.push({ sig: 'rules', k: 'rules:' + best.d + ':' + Tn, t: Tn, d: best.d, e: live, stop, tp, how: null, grade: best.grade, score: best.n, size: +size.toFixed(5), riskUsd: +risk.toFixed(2), opened: now }); sg.followed = true; } } } }
} catch (e) { console.log('rules signal error', e.message); }
for (const P of L.open) P.now = +(((live - P.e) * P.d - COST) * P.size).toFixed(2);
L.closed.sort((a, b) => (a.exitT || 0) - (b.exitT || 0)); L.closed = L.closed.slice(-400);

// ---- Kalshi practice bets on the 15-minute market ----
// DEMO MIRROR (v10.6, Dec 4): when the Railway server has Salim's Kalshi DEMO keys, every practice bet is also placed as a
// real order on the Kalshi DEMO account (fake money, demo-api.kalshi.co ONLY - this code can never reach the real exchange).
// A limit buy at the practice price that rests until the market closes; Kalshi demo settles it, so the demo balance moves.
const DEMO = 'https://demo-api.kalshi.co', DKEY = process.env.KALSHI_DEMO_KEY_ID, DPEM = process.env.KALSHI_DEMO_PRIVATE_KEY;
// v13.48 (Dec 28): Kalshi retired the old demo address external-api.demo.kalshi.co (every call 410 Gone from ~14:12 UTC); same demo account at demo-api.kalshi.co (what the connection check already uses).
const pemFix = s => { let t = String(s || '').replace(/\\n/g, '\n').trim();
  { const a = t.search(/[-\u2010-\u2015\u2212]*\s*BEGIN\s+[A-Z ]*?PRIVATE KEY/), e = t.match(/END\s+[A-Z ]*?PRIVATE KEY\s*[-\u2010-\u2015\u2212]*/); if (a > 0 || (e && e.index + e[0].length < t.length)) t = t.slice(Math.max(0, a), e ? e.index + e[0].length : undefined); } /* v13.06: only BEGIN..END (text pasted in front / behind made the key unreadable) */
  const lab = (t.match(/BEGIN\s+([A-Z ]*?PRIVATE KEY)/) || [])[1];
  const body = t.replace(/[-\u2010-\u2015\u2212]*\s*(BEGIN|END)\s+[A-Z ]*?PRIVATE KEY\s*[-\u2010-\u2015\u2212]*/g, '').replace(/[^A-Za-z0-9+/=]/g, ''); const wrap = (body.match(/.{1,64}/g) || []).join('\n');
  for (const Lb of [lab, 'PRIVATE KEY', 'RSA PRIVATE KEY'].filter(Boolean)) { const k = `-----BEGIN ${Lb}-----\n${wrap}\n-----END ${Lb}-----\n`; try { crypto.createPrivateKey(k); return k; } catch (e) { } } return t; };
async function demoReq(method, path, body) { const ts = String(Date.now());
  const sig = crypto.sign('sha256', Buffer.from(ts + method + path), { key: pemFix(DPEM), padding: crypto.constants.RSA_PKCS1_PSS_PADDING, saltLength: crypto.constants.RSA_PSS_SALTLEN_DIGEST }).toString('base64');
  const r = await fetch(DEMO + path, { method, headers: { 'KALSHI-ACCESS-KEY': DKEY, 'KALSHI-ACCESS-TIMESTAMP': ts, 'KALSHI-ACCESS-SIGNATURE': sig, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return { r, j: await r.json().catch(() => ({})) }; }
// DEMO SHARD FUNDING (v10.8, Dec 4): Kalshi now splits an account into "shards"; crypto markets trade on shard 2 and API orders
// are NOT funded automatically, so every demo order was refused ("insufficient shard balance"). On that error we move $50 of
// DEMO money from shard 0 to the market's shard and retry once. Demo host only (DEMO constant).
// v10.93 (Dec 5): $50 ran out after 3 bets and every demo order from 10:30 UTC was refused with plain "insufficient_balance",
// which did not trigger a top-up. Now either error tops up $100 of DEMO money, at most once an hour.
// v11.52: move what the account actually has (Salim topped up ~$50; the fixed $100 transfer was refused) and retry every 10 min, not hourly.
async function demoFund(b) { const F = (L.kalshi.demoFund ||= {}); if (F.t && Date.now() - F.t < 600e3) return false; F.t = Date.now();
  const have = await demoBalance(true), amt = have != null && have >= 100 ? Math.floor(have * 0.98) * 100 : 100 * 10000; // cents -> 1/10000 dollars
  try { const { r, j } = await demoReq('POST', '/trade-api/v2/portfolio/intra_exchange_instance_transfer', { source: 'event_contract', destination: 'event_contract', amount: amt, client_transfer_id: crypto.randomUUID(), source_exchange_shard: 0, destination_exchange_shard: b.shard ?? 2 });
    F.status = r.ok ? `moved $${(amt / 10000).toFixed(2)} demo money to shard ` + (b.shard ?? 2) : 'transfer refused (' + r.status + '): ' + JSON.stringify(j).slice(0, 200); return r.ok;
  } catch (e) { F.status = 'transfer error: ' + e.message.slice(0, 80); return false; } }
// DEMO BALANCE (v11.44, Salim Dec 8: "I don't see any change in the Kalshi demo account"): every refused order was "insufficient
// balance" (the demo account is out of play money). Read the real demo balance (GET /portfolio/balance, cents) so the app can show
// it, and when an order is too big for what's left, shrink it to what the account can pay instead of giving up.
async function demoBalance(force) { const B = (L.kalshi.demoBal ||= {}); if (!force && B.t && Date.now() - B.t < 5 * 60e3) return B.cents ?? null;
  try { const { r, j } = await demoReq('GET', '/trade-api/v2/portfolio/balance'); B.t = Date.now(); if (r.ok) { B.cents = +j.balance || 0; B.status = 'ok'; B.okT = B.t; } else B.status = 'balance read refused (' + r.status + ')'; return B.cents ?? null; }
  catch (e) { B.status = 'balance error: ' + e.message.slice(0, 60); return null; } }
const brkDemoBal = (LB, D) => TOOLS.brkDemoBal(LB.open.concat(LB.closed), D); // BRK demo bankroll (v13.05, scripts/tools.mjs)
async function demoOrder(b, again) {
  if (!DKEY || !DPEM) return { status: 'no demo keys here' };
  // v13.05 (Salim, Dec 23): the demo account runs ONE test, BRK at 10% of the demo balance. Every other stream stays paper only, so the
  // demo balance shows the BRK result alone (they had sent nothing since Dec 8 anyway: the account was empty).
  if (b.demoFor !== 'BRK') return { status: 'not sent: demo account is kept for the BRK test' };
  // EMPTY DEMO ACCOUNT (v11.70, Dec 9): the demo balance has been $0.62 since Dec 8 and 237 orders were refused for "insufficient balance".
  // When a fresh balance read (< 5 min old) can't pay even one contract, don't send the order; label it plainly instead.
  // v11.90 (Dec 10, Vision: 350 demo tries "not executed"): when the newest balance read was refused for rate limit (429), the last GOOD
  // read (< 1 h old, $0.62 since Dec 8) still counts, so the robot stops sending orders Kalshi refuses for insufficient balance (41 today).
  // v11.91 (Dec 10, Vision: counters still rise after v11.90): 12 more 1-contract orders costing $0.42-$0.84 were sent with $0.62 and ALL refused
  // (insufficient_balance); no order has filled below $1 since Dec 8. Treat under $1.00 as empty, and don't resend a shrunk order below $1.
  // v12.01 (Dec 11, Vision: attempts still not all "held back"): 5 more MAX orders were sent and refused after v11.91 (19:33Z-09:04Z), when the
  // last good balance read was older than the 5-min / 1-h window. A good read of under $1 now counts for 24 h (the balance is re-read every
  // 5 min, so a refill un-blocks within minutes).
  { const B = L.kalshi.demoBal || {}, okT = B.status === 'ok' ? B.t : B.okT; if (!again && okT && Date.now() - okT < 24 * 3600e3 && B.cents != null && B.cents < Math.max(100, 100 * (b.price + 0.02))) return { status: 'not sent: demo account empty ($' + (B.cents / 100).toFixed(2) + ')', demoBalance: +(B.cents / 100).toFixed(2) }; }
  try { const path = '/trade-api/v2/portfolio/events/orders';
    // new Kalshi order API trades the YES leg only: buying NO = selling YES at (1 - NO price).
    // v13.23 (Ultron Dec 25, research/kalshi_lab/brk_strict_fill.mjs): a limit that WAITS at the shown price only fills when the market comes
    // back against us. On Kalshi's real prices (813 live BRK bets Dec 13-25) the waiting order would have lost -3.1c a contract (all 3 thirds
    // negative) and every bet it missed won (138 of 138). Paying 1c more and taking the price at once kept +2.1c (all 3 thirds positive).
    // So BRK demo orders now TAKE: shown price + b.take, alive b.ttl seconds; what is not filled by then is dropped (no bet), never left resting.
    const take = b.take || 0, cl = v => Math.min(0.99, Math.max(0.01, v));
    const yesPx = cl(b.side === 'yes' ? b.price + take : 1 - b.price - take), exp = b.ttl ? Math.min(Math.floor(Date.now() / 1000) + b.ttl, Math.floor(Date.parse(b.close) / 1000)) : Math.floor(Date.parse(b.close) / 1000);
    const body = { ticker: b.ticker, client_order_id: crypto.randomUUID(), side: b.side === 'yes' ? 'bid' : 'ask', count: b.n.toFixed(2), price: yesPx.toFixed(4), time_in_force: 'good_till_canceled', expiration_time: exp, self_trade_prevention_type: 'taker_at_cross' };
    const { r, j } = await demoReq('POST', path, body);
    if (!r.ok && !again && /insufficient_(shard_)?balance/.test(JSON.stringify(j))) {
      if (await demoFund(b)) { await new Promise(res => setTimeout(res, 3000)); return demoOrder(b, true); }
      const c = await demoBalance(true), n2 = c != null ? Math.floor((c / 100) * 0.95 / b.price) : 0; // shrink to what's left
      if (c >= 100 && n2 >= 1 && n2 < b.n) { const r2 = await demoOrder({ ...b, n: n2 }, true); return { ...r2, shrunk: `${b.n} -> ${n2} contracts (demo balance $${(c / 100).toFixed(2)})` }; }
      return { status: 'demo order refused (400)', why: JSON.stringify(j).slice(0, 300), demoBalance: c != null ? +(c / 100).toFixed(2) : null }; }
    if (!r.ok) return { status: 'demo order refused (' + r.status + ')', why: JSON.stringify(j).slice(0, 400) };
    return { status: 'placed on Kalshi demo', id: j.order_id, filled: +j.fill_count || 0, waiting: +j.remaining_count || 0, ...(take ? { take, limit: +(b.side === 'yes' ? yesPx : 1 - yesPx).toFixed(2), ttl: b.ttl || null } : {}) };
  } catch (e) { return { status: 'demo order error: ' + e.message.slice(0, 80) }; } }
// DEMO FILL LEDGER (Dec 7, Vision): the Kalshi balances below are a PAPER simulation (every bet counted at the quoted ask). Real demo
// results are settled separately from Kalshi's own order record: only confirmed filled contracts count (TOOLS.demoFill, tested on
// refused / zero / partial / full / cancelled orders).
async function demoLookup(id) { if (!id || !DKEY || !DPEM) return null; for (const path of ['/trade-api/v2/portfolio/orders/' + id, '/trade-api/v2/portfolio/events/orders/' + id]) {
  try { const { r, j } = await demoReq('GET', path); if (r.ok) return j.order || j; } catch (e) { } } return null; }
const demoSettle = async (b, won) => TOOLS.demoFill(b.demo, b.demo && b.demo.id ? await demoLookup(b.demo.id) : null, b, won);
// KALSHI SWITCH: false = no NEW Kalshi bets (main or lab); open ones still settle.
// The hourly research forward test (research/kalshi_lab) keeps running so a winning rule can be switched back on later.
// KZONE_WATCH (v12.89, Dec 21, research/kalshi_zone_bet.mjs): the main Kalshi bet (buy the Zone side when a Zone order fills) is WATCH ONLY. Its
// past test priced the bet at the END of the fill minute: 18.0c on the live bets' own minutes, while the robot really paid 25.3c (the quote before
// was 25.2c). At a fair price the +$986 past profit becomes +$70 (45% chance it loses; -$214 without its best bet) and live is 10 of 32, -$143.17.
// The price it would have paid is still written down, so it can be graded later. The lab streams are not touched.
const KZONE_WATCH = true;
const KALSHI_BETS = true; // back on (Salim, Dec 5: keep experimenting on demo, it's a lab)
const K = L.kalshi; const KAPI = 'https://api.elections.kalshi.com/trade-api/v2';
const demoAgg = arr => { const x = arr.filter(b => b.pnl != null && b.demoFill); return { bets: x.length, notExecuted: x.filter(b => /^not executed|^no demo/.test(b.demoFill.status)).length, notSent: x.filter(b => /not sent/.test(b.demoFill.status)).length, noFill: x.filter(b => /^no fill/.test(b.demoFill.status)).length, filled: x.filter(b => b.demoFill.filled > 0).length, contracts: x.reduce((s, b) => s + b.demoFill.filled, 0), pnl: +x.reduce((s, b) => s + b.demoFill.pnl, 0).toFixed(2) }; };
try {
  for (const T of zoneT) { if (!KALSHI_BETS) break; if (T.t * 1000 < L.started || now / 1000 - T.t > 20 * 60 || K.open.concat(K.closed).some(b => b.k === key(T))) continue;
    // v12.34 (Ultron, Dec 14): bet only on a fill seen AS IT HAPPENS. A fill first seen after its 15-min candle closed used to buy the NEXT
    // window (~50c), a bet the replay never tested: research/kalshi_zone_parity.mjs, 123 next-window bets Sep 28-Dec 13, -$1.17 a bet,
    // random same side +$0.31. The tested bet (kalshi_zone_bet.mjs) is the window the fill is in (or the next one if under 4 min are left).
    if (now / 1000 >= T.t + 900) { K.closed.push({ k: key(T), side: T.d > 0 ? 'yes' : 'no', skipped: 'seen late (after its 15-min candle closed): the next window has no tested edge', t: now }); continue; }
    const mk = ((await getJSON(`${KAPI}/markets?series_ticker=KXBTC15M&status=open&limit=5`)).markets || []).filter(m => Date.parse(m.close_time) - now >= 4 * 60e3).sort((a, b) => Date.parse(a.close_time) - Date.parse(b.close_time))[0]; if (!mk) continue;
    const yesAsk = +mk.yes_ask_dollars || (mk.yes_ask != null ? mk.yes_ask / 100 : null), yesBid = +mk.yes_bid_dollars || (mk.yes_bid != null ? mk.yes_bid / 100 : null); if (!yesAsk || !yesBid) continue;
    const side = T.d > 0 ? 'yes' : 'no', price = side === 'yes' ? yesAsk : +(1 - yesBid).toFixed(2);
    if (price > 0.6 || price <= 0.02) { K.closed.push({ k: key(T), ticker: mk.ticker, side, price, skipped: 'price ' + Math.round(price * 100) + 'c is ' + (price > 0.6 ? 'over 60c' : '2c or under (no real chance)'), t: now }); continue; }
    if (KZONE_WATCH) { K.closed.push({ k: key(T), ticker: mk.ticker, side, price, skipped: `watch only at ${Math.round(price * 100)}c: this bet has no edge at fair prices`, watch: 1, close: mk.close_time, t: now }); continue; }
    const n = Math.floor(KSTAKE / price), fee = +(0.07 * n * price * (1 - price)).toFixed(2); K.balance = +(K.balance - n * price - fee).toFixed(2);
    const bet = { k: key(T), ticker: mk.ticker, side, price, n, fee, strike: mk.floor_strike, close: mk.close_time, grade: T.grade, t: now, shard: mk.exchange_index ?? 2 };
    bet.demo = await demoOrder(bet); K.open.push(bet); }
  for (const b of [...K.open]) { if (Date.parse(b.close) > now) continue; const m = (await getJSON(`${KAPI}/markets/${b.ticker}`)).market || {}; if (!m.result) continue;
    const won = m.result === b.side, pay = won ? b.n : 0; K.balance = +(K.balance + pay).toFixed(2);
    K.closed.push({ ...b, result: m.result, won, pnl: +(pay - b.n * b.price - b.fee).toFixed(2), balanceAfter: K.balance, demoFill: await demoSettle(b, won) }); K.open = K.open.filter(x => x.ticker !== b.ticker || x.k !== b.k); }
  // KALSHI LAB (v10.7, Dec 4, Salim: "bet more on Kalshi, price plays between supply and demand"). Test on 6 months
  // (research/kalshi15_test.mjs): guessing every 15 min = coin flip (48-52%, loses to fees); price opening NEAR a zone
  // (inside or within 0.25 hourly moves) and betting the bounce: 57% / 52% / 51% right by thirds, ~10 a day; breakeven ~53.5%.
  // Promising but not proven, so it runs as a separate LAB stream: $2 bets, Kalshi DEMO + its own ledger, never real money
  // until live results beat 55% over 100+ bets.
  const LB = (K.lab ||= { open: [], closed: [] }), tb15 = Math.floor(Tn / 900) * 900, a15 = atrMean(tb15);
  const ZONE_BOUNCE = false; // OFF Dec 6 (Salim: winners only): near-zone bounce bets won 5 of 19, -$98.7 live, and the break+momentum replay says bounces lose
  if (ZONE_BOUNCE && KALSHI_BETS && ZK && a15 && !stale && !newsPause && Tn - tb15 <= 180) {
    const dem = ZK.dem.strong || ZK.dem.near, sup = ZK.sup.strong || ZK.sup.near;
    const nd = dem && live >= dem.bot && live <= dem.top + 0.25 * a15, ns = sup && live <= sup.top && live >= sup.bot - 0.25 * a15;
    const d = nd && !ns ? 1 : ns && !nd ? -1 : 0;
    if (d) { const mk = ((await getJSON(`${KAPI}/markets?series_ticker=KXBTC15M&status=open&limit=5`)).markets || []).filter(m => Date.parse(m.close_time) - now >= 10 * 60e3).sort((a, b) => Date.parse(a.close_time) - Date.parse(b.close_time))[0];
      if (mk && !LB.open.concat(LB.closed).some(b => b.ticker === mk.ticker)) {
        const yesAsk = +mk.yes_ask_dollars || null, yesBid = +mk.yes_bid_dollars || null;
        if (yesAsk && yesBid) { const side = d > 0 ? 'yes' : 'no', price = side === 'yes' ? yesAsk : +(1 - yesBid).toFixed(2);
          if (price > 0.6 || price <= 0.02) LB.closed.push({ k: 'lab:' + mk.ticker, ticker: mk.ticker, side, price, skipped: price > 0.6 ? 'price ' + Math.round(price * 100) + 'c is over 60c' : 'no real price yet', t: now });
          else { const n = Math.max(1, Math.floor(LAB_STAKE / price)), fee = +(0.07 * n * price * (1 - price)).toFixed(2);
            const bet = { k: 'lab:' + mk.ticker, why: d > 0 ? 'near demand zone' : 'near supply zone', ticker: mk.ticker, side, price, n, fee, close: mk.close_time, t: now, shard: mk.exchange_index ?? 2 };
            bet.demo = await demoOrder(bet); LB.open.push(bet); } } } } }
  // KALSHI RULE STREAMS (Dec 5, Salim: bet a lot on demo, many ways, bigger stakes). The best rules from the Kalshi research search
  // (research/kalshi_lab: ~22,000 rules on real prices; K1-K6 frozen Dec 4) run LIVE here, each as its own stream with its own record
  // (lab bets keyed 'K#:'+ticker; summary.kalshiRules). Same rule language as the research (rules.mjs); live features are built the same
  // way: 15-min/1-hour trend at the window open, last-5-min buying/selling, 3-min momentum, distance model, zone at the open, session,
  // wild market. They HOLD to the result (the research's 85/90c cash-out isn't wired yet). $20 a bet on the demo account.
  if (KALSHI_BETS && !stale && !newsPause) { try {
    const RULES = [['K1', { side: 'tr15', filt: 'press agree', mins: '11-12', minP: 0.3, maxP: 0.6, edge: -1 }], 
      ['K4', { side: 'under', filt: 'press agree', mins: '11-12', minP: 0.3, maxP: 0.6, edge: 0.05 }],
      ['K5', { side: 'mom', filt: 'wild', mins: '5-7', minP: 0.3, maxP: 0.6, edge: 0.05 }], ['K6', { side: 'tr15', filt: 'press, ET 4pm-12am', mins: '11-12', minP: 0.3, maxP: 0.6, edge: -1 }],
      
      // K9/K10 (Dec 6, Salim: buy 60-75c, pick the side around minute 9-10, hold to the end): ~3.4 bets/day each in the Oct-Dec replay, +3c/bet, positive in 4-5 of 5 periods
      ['K9', { side: 'tr15', filt: 'press, ET 4pm-12am', mins: '9-10', minP: 0.6, maxP: 0.75, edge: -1 }], ['K10', { side: 'press', filt: 'Eve', mins: '9-10', minP: 0.6, maxP: 0.75, edge: -1 }]];
    const KR = await import('../research/kalshi_lab/rules.mjs'); const STAKE = 20;
    const mkts = ((await getJSON(`${KAPI}/markets?series_ticker=KXBTC15M&status=open&limit=5`)).markets || []).filter(m => Date.parse(m.close_time) > now).sort((a, b) => Date.parse(a.close_time) - Date.parse(b.close_time));
    const m = mkts[0]; const o = m ? Math.floor(Date.parse(m.close_time) / 1000) - 900 : 0, mm = m ? Math.floor((Tn - o) / 60) : -1;
    // KTH (v11.69, Salim Dec 9: the 1-hour Kalshi favors box): segments 40-35 / 30-25 / 20-15 min left (1-min time-share estimate, engine.js
    // minuteShare/ktSeg), decided at 15:00 left; bet ONLY 3/3 (grade from ktCall + KTH_RATES: A 90%, B 80%, C 38% in the 2,879-hour test). Kalshi's
    // hourly market is a ladder ("BTC above $X at the hour"), so it buys YES (UP) / NO (DOWN) on the rung nearest the 1-hour line (within $60).
    // $10 demo/paper stake, ask 15-92c, hold; 6/hour, 25/day, the day lock, and stop-what-loses after 8+ settled bets.
    { const h0 = Math.floor(Tn / 3600) * 3600, el = Tn - h0, k = 'KTH:' + h0;
      if (el >= 2700 && el <= 2790 && !LB.open.concat(LB.closed).some(b => b.k === k)) { try {
        const all = LB.open.concat(LB.closed).filter(b => b.rule === 'KTH'), st = all.filter(b => b.pnl != null), pnl = st.reduce((q, b) => q + b.pnl, 0), d24 = all.filter(b => now - b.t < 86400000 && b.pnl != null).reduce((q, b) => q + b.pnl, 0);
        const stopped = (st.length >= 8 && pnl < 0) || pnl <= -60; if (stopped) (L.kalshiStopped ||= {}).KTH = { trades: st.length, pnl: +pnl.toFixed(2) };
        if (!stopped && all.filter(b => now - b.t < 86400000).length < 25 && d24 < 40 && d24 > -30) {
          const h1 = (await cb(60, 300)).filter(b => b.t + 60 <= Tn), W = new Map(h1.map(b => [b.t, b])), pv = W.get(h0 - 60), f0 = W.get(h0), line = pv ? (pv.o + pv.h + pv.l + pv.c) / 4 : f0 ? f0.o : null;
          const segs = line == null ? [] : [1200, 1800, 2400].map(a => { let u = 0, dist = 0, last = null, n = 0; for (let t = h0 + a; t < h0 + a + 300; t += 60) { const b = W.get(t); if (!b) continue; const q = E.minuteShare(b.o, b.h, b.l, b.c, line); u += q.up; dist += q.dist; last = q.last; n++; } return n >= 4 ? E.ktSeg(u, n - u, dist, last, line) : null; });
          const b15 = W.get(h0 + 2640);
          if (segs.length === 3 && segs.every(Boolean) && b15) { const pre = E.ktCall(segs, true, E.KTH_RATES), same = (b15.c >= line ? 1 : -1) === pre.d, kc = E.ktCall(segs, same, E.KTH_RATES);
            if (kc.agree === 3 && kc.grade !== 'C') { const hm =  // v11.73: grade C (price on the other side at 15:00 left, 38%) skipped, as in the 15-min KT
              ((await getJSON(`${KAPI}/markets?series_ticker=KXBTCD&status=open&limit=400`)).markets || []).filter(x => Date.parse(x.close_time) === (h0 + 3600) * 1000 && x.floor_strike != null);
              const rung = hm.sort((x, y) => Math.abs(x.floor_strike - line) - Math.abs(y.floor_strike - line))[0];
              if (rung && Math.abs(rung.floor_strike - line) <= 60) { const ya2 = +rung.yes_ask_dollars || 0, yb2 = +rung.yes_bid_dollars || 0, side = kc.d > 0 ? 'yes' : 'no', ask = side === 'yes' ? ya2 : +(1 - yb2).toFixed(2);
                if (ask >= 0.15 && ask <= 0.92) { const n = Math.max(1, Math.floor(10 / ask)), fee = +(Math.ceil(0.07 * n * ask * (1 - ask) * 100) / 100).toFixed(2);
                  const bet = { k, rule: 'KTH', grade: kc.grade, rate: kc.rate, nA: kc.nA, nowAgree: same, line: +line.toFixed(2), strike: rung.floor_strike, why: `KTH: 1-hour Kalshi favors ${kc.d > 0 ? 'UP' : 'DOWN'} | 3/3 segments (${segs.map(x => (x.d > 0 ? 'above ' : 'below ') + x.g).join(', ')}) | price at 15:00 left ${same ? 'same side' : 'OTHER side'} | grade ${kc.grade} (tested ${kc.rate}%) | rung $${rung.floor_strike} vs line $${Math.round(line)} | hold | forward test`, ticker: rung.ticker, side, price: ask, n, fee, close: rung.close_time, t: now, minute: Math.floor(el / 60), shard: rung.exchange_index ?? 2 };
                  bet.demo = await demoOrder(bet); LB.open.push(bet); console.log('kalshi KTH bet', side, ask, kc.grade); } } } } } } catch (e) { console.log('kalshi KTH error', e.message); } } }
    if (m && mm >= 1 && mm <= 12) {
      const m1 = (await cb(60, 300)).filter(b => b.t + 60 <= Tn), px = live; const j = m1.length - 1;
      let ss = 0; for (let q = Math.max(1, j - 59); q <= j; q++) { const r = Math.log(m1[q].c / m1[q - 1].c); ss += r * r; } const sd = Math.sqrt(ss / 60) * px;
      const Phi = x => { const t = 1 / (1 + 0.2316419 * Math.abs(x)), d = 0.3989423 * Math.exp(-x * x / 2), p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; };
      let pv = 0, vv = 0; for (const b of m1.slice(-5)) { pv += (b.v || 0) * Math.sign(b.c - b.o); vv += b.v || 0; }
      const ya = +m.yes_ask_dollars || 0, yb = +m.yes_bid_dollars || 0;
      const snap = { ya, yb, pUp: Phi((px - +m.floor_strike) / (sd * Math.sqrt(Math.max(1, 15 - mm)) + 1e-9)), press: vv ? pv / vv : 0, mom: m1.length > 3 ? Math.sign(px - m1[j - 3].c) : 0, kmom: 0 };
      const st15 = E.supertrend(c15).dir, st60 = E.supertrend(c60).dir, i15 = lb(c15, o - 900), i60 = lb(c60, o - 3600);
      const mv = c15.slice(-680).map(b => Math.abs(b.c - b.o)), med = [...mv].sort((a, b) => a - b)[Math.floor(mv.length / 2)];
      const h = +new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }).format(new Date(o * 1000));
      const p0 = (m1.find(b => b.t === o) || {}).o || px, dem = ZK && (ZK.dem.strong || ZK.dem.near), sup = ZK && (ZK.sup.strong || ZK.sup.near), a15 = atrMean(o);
      const nd = dem && p0 >= dem.bot && p0 <= dem.top + 0.25 * a15, ns = sup && p0 <= sup.top && p0 >= sup.bot - 0.25 * a15;
      const row = { t: o, tr15: i15 >= 0 ? st15[i15] : 0, tr60: i60 >= 0 ? st60[i60] : 0, z: nd && !ns ? 1 : ns && !nd ? -1 : 0, wild: mv.slice(-8).reduce((a, b) => a + b, 0) / 8 > 1.5 * med,
        sess: h < 3 || h >= 20 ? 'Asia' : h < 8 ? 'London' : h < 16 ? 'NY' : 'Eve', lead: {} };
      // Rules 19/21 (Salim): anti-overtrading cap, a hard limit of bets per hour and per day across all Kalshi rule streams (paper/demo)
      // Rule 42: no ping pong, one side per market. + TIME/DISTANCE (v11.36, Salim Dec 8: "all tools consider how much time is left"):
      // no bet on a side the clock can't make: distance to the strike vs the normal move in the minutes left (snap.pUp) under 35% = blocked.
      const flipped = (side) => LB.open.concat(LB.closed).some(b => b.ticker === m.ticker && b.rule && b.side !== side) || (side === 'yes' ? snap.pUp < 0.35 : snap.pUp > 0.65);
      // Rule 53: daily lock, stop betting after +$40 (log off after a win) or -$30 in the last 24h (paper/demo)
      const dayLock = all => { const d = all.filter(b => now - b.t < 86400000 && b.pnl != null).reduce((a, b) => a + b.pnl, 0); return d >= 40 || d <= -30; };
      // CAPS PER STREAM (Dec 6, Salim: "keep betting on Kalshi"): the 6/hour, 25/day and +$40/-$30 day lock now apply to EACH rule stream on its
      // own. Shared across all ~14 streams, 25 bets were used up by ~1 AM and every forward test sat idle for the rest of the day.
      // STOP WHAT LOSES (Salim, Dec 6): a Kalshi rule stream stops betting once it is losing after 8+ settled bets, or is down $60+.
      const kStop = id => { const st = LB.closed.filter(b => b.rule === id && b.pnl != null), p = st.reduce((a, b) => a + b.pnl, 0); if ((st.length >= 8 && p < 0) || p <= -60) { (L.kalshiStopped ||= {})[id] = { trades: st.length, pnl: +p.toFixed(2) }; return true; } return false; };
      const capHit = id => { if (kStop(id)) return true; const all = LB.open.concat(LB.closed).filter(b => b.rule && b.rule === id); return all.filter(b => now - b.t < 3600000).length >= 6 || all.filter(b => now - b.t < 86400000).length >= 25 || dayLock(all); };
      for (const [id, u] of RULES) { if (capHit(id)) continue; if (!KR.MINS[u.mins].includes(mm)) continue; const k = id + ':' + m.ticker; if (LB.open.concat(LB.closed).some(b => b.k === k)) continue;
        const d = KR.SIDES[u.side](row, snap, mm); if (!d) continue; const ask = d > 0 ? ya : +(1 - yb).toFixed(2);
        if (!(ask > 0.03 && ask >= u.minP && ask <= u.maxP)) continue; if (flipped(d > 0 ? 'yes' : 'no')) continue; if ((d > 0 ? snap.pUp : 1 - snap.pUp) - ask < u.edge) continue; if (!KR.FILTS[u.filt](row, snap, d, mm)) continue;
        const side = d > 0 ? 'yes' : 'no', n = Math.max(1, Math.floor(STAKE / ask)), fee = +(Math.ceil(0.07 * n * ask * (1 - ask) * 100) / 100).toFixed(2);
        const bet = { k, rule: id, why: `${id}: ${KR.name({ ...u, co: 0 })}`, ticker: m.ticker, side, price: ask, n, fee, close: m.close_time, t: now, minute: mm, shard: m.exchange_index ?? 2 };
        bet.demo = await demoOrder(bet); LB.open.push(bet); console.log('kalshi rule bet', id, side, ask); }
      // K11 / K12 (Dec 6, Salim: every decision uses ALL rules together). Research: research/kalshi_lab/combined_rules_test.mjs (Oct 5-Dec 6, 66 days):
      // a 1-minute close breaks the last 10 minutes' range + momentum (3 min) + continuation (2 closes in a row) + the last 5 minutes' buy/sell pressure agree,
      // 4pm-midnight ET only, price 60-75c, HOLD to the result. K11 (break 0.5 ATR): 32 bets, 90% won, +17c/bet. K12 (break 0.3 ATR): 56 bets, 80% won, +7.6c/bet.
      // Both positive in 5 of 5 periods but TOO FEW BETS to be proven: they run live on paper/demo as a forward test, never real money.
      // Rules 22/27/30/38: REAL order flow = Coinbase taker buy vs sell volume (dollars) over the last 60 seconds, logged on every combo bet
      const tape = await TOOLS.tradeTape(now), flowRatio = tape.ratio, c10 = tape.c10; // Tool 1: real order flow and 10-second candles
      if ([5, 7, 9, 10].includes(mm) && j >= 15) for (const [id, kk, eve] of [['K11', 0.5, true], ['K12', 0.3, true], ['K13', 0.5, false], ['K14', 0.3, true]]) { if (capHit(id)) continue; if (eve && h < 16) continue; const k = id + ':' + m.ticker; // K13/K14 = same rules at ANY hour (Salim, Dec 6: bet whenever sure, 24h); the replay says anytime is ~breakeven, so they run as separate forward tests if (LB.open.concat(LB.closed).some(b => b.k === k)) continue;
        let hi = -1e9, lo = 1e9; for (let q = j - 10; q < j; q++) { hi = Math.max(hi, m1[q].h); lo = Math.min(lo, m1[q].l); } let ar = 0; for (let q = j - 14; q < j; q++) ar += (m1[q].h - m1[q].l) / 14;
        const c = m1[j].c, dn = c < lo - kk * ar && c < m1[j - 3].c && c < m1[j - 1].c && m1[j - 1].c < m1[j - 2].c && snap.press < 0, up = c > hi + kk * ar && c > m1[j - 3].c && c > m1[j - 1].c && m1[j - 1].c > m1[j - 2].c && snap.press > 0;
        const d = dn ? -1 : up ? 1 : 0; if (!d) continue; const ask = d > 0 ? ya : +(1 - yb).toFixed(2); if (!(ask >= 0.6 && ask <= 0.75)) continue; if (id === 'K14' && !(d > 0 ? flowRatio >= 1.5 : flowRatio > 0 && flowRatio <= 1 / 1.5)) continue; if (flipped(d > 0 ? 'yes' : 'no')) continue;
        const side = d > 0 ? 'yes' : 'no', n = Math.max(1, Math.floor(STAKE / ask)), fee = +(Math.ceil(0.07 * n * ask * (1 - ask) * 100) / 100).toFixed(2);
        const conf = TOOLS.confluence({ brk: true, mom: d * (c - m1[j - 3].c) > 0, cont: d * (c - m1[j - 1].c) > 0, flow: d * snap.press > 0, flowStrong: d * snap.press > 0.3, real: d > 0 ? flowRatio >= 1.5 : flowRatio > 0 && flowRatio <= 1 / 1.5, t15: d * row.tr15 > 0, t60: d * row.tr60 > 0, strong: Math.abs(c - m1[j].o) >= 0.6 * ar, calm: !row.wild, fvg: TOOLS.fvg(c10.length > 8 ? c10 : m1) === d }), rej = TOOLS.rejection(c10.length ? c10 : m1);
        const bet = { k, rule: id, flow: +flowRatio.toFixed(2), score: conf.n, grade: conf.grade, rej, why: `${id}: 1-min break ${kk} ATR + momentum + continuation + pressure${id === 'K14' ? ' + real order flow 1.5x' : ''} | ET 4pm-12am | 60-75c | hold`, ticker: m.ticker, side, price: ask, n, fee, close: m.close_time, t: now, minute: mm, shard: m.exchange_index ?? 2 };
        bet.demo = await demoOrder(bet); LB.open.push(bet); console.log('kalshi combo bet', id, side, ask); }
      // CREATIVE STREAMS G1-G4 (Salim, Dec 6: "create your own rules, thousands of ways"). From research/kalshi_lab/creative_search.mjs: 31,104 rules tried,
      // chosen on the first 60% of 62 days and positive on the unseen last 40% (29-35 bets each, 88-91% won). Honest number: the AVERAGE of all rules picked
      // that way was -7c on the unseen part, so these are forward tests on paper/demo, never proven. All hold to the result, price band 65-80c, stake 20.
      // KA (Dec 7, Salim: "when the app shows LONG A 10/11 the robot should bet it"): bet the side of a FRESH Rules A call (9+/11, same
      // checks as the app) on the open 15-min market, minutes 1-12, ask 50-92c, $5 demo stake, hold. Paper/demo FORWARD TEST ONLY:
      // research/kalshi_lab/a_call_test.mjs (6,421 markets) says A calls won 82% at an 82c average ask = -1.4c a bet (mixed periods),
      // so it is expected to lose slightly; the stop-what-loses rule (capHit) ends it if it does.
      { const lastA = (RS.hist || []).filter(x => x.grade === 'A').at(-1);
        if (lastA && Tn - lastA.t <= 90 && !capHit('KA')) { const k = 'KA:' + m.ticker, side = lastA.d > 0 ? 'yes' : 'no', ask = side === 'yes' ? ya : +(1 - yb).toFixed(2);
          if (!LB.open.concat(LB.closed).some(b => b.k === k) && ask >= 0.5 && ask <= 0.92 && !flipped(side)) { const n = Math.max(1, Math.floor(5 / ask)), fee = +(Math.ceil(0.07 * n * ask * (1 - ask) * 100) / 100).toFixed(2);
            const bet = { k, rule: 'KA', score: lastA.n, grade: 'A', why: `KA: app/robot Rules call ${lastA.d > 0 ? 'LONG' : 'SHORT'} A ${lastA.n}/11 at ${lastA.price} | minutes 1-12 | 50-92c | hold | forward test`, ticker: m.ticker, side, price: ask, n, fee, close: m.close_time, t: now, minute: mm, shard: m.exchange_index ?? 2 };
            bet.demo = await demoOrder(bet); LB.open.push(bet); console.log('kalshi KA bet', side, ask); } } }
      // ZB (Dec 7, Salim: "as soon as it properly rejects or breaks a supply/demand zone on the 10s chart, with buy/sell pressure and order
      // flow agreeing, bet up / bet down"). Same rule as the app's BET UP/DOWN calls (engine.js zoneBet): near zones from 1-min candles (as on the
      // app's 1m/10s charts), 2 closed 10-second candles (Coinbase trade list) confirm, pressure + real order flow agree. Minutes 1-12, ask 30-80c,
      // $5 paper/demo stake, one side per market, hold. FORWARD TEST ONLY: research/kalshi_lab/zone_reject_break_test.mjs found 1-min zone
      // breaks/rejections win about as often as the Kalshi price (-2c a bet); the order-flow confirm has no history to test. capHit stops it if it loses.
      if (!capHit('ZB') && !LB.open.concat(LB.closed).some(b => b.k === 'ZB:' + m.ticker)) { try {
        const ZK1 = E.keyZones(c15.slice(-120), c60.slice(-120), px, null, null, { c1: m1.slice(-240) }), full = []; // same 1-min near zones as the app's 1m/10s charts
        for (const b of c10.filter(x => x.t + 10 <= Tn)) { const P = full.at(-1); if (P) for (let t = P.t + 10; t < b.t; t += 10) full.push({ t, o: P.c, h: P.c, l: P.c, c: P.c, v: 0 }); full.push(b); }
        if (full.length >= 8 && Tn - full.at(-1).t <= 40) { const last = full.slice(-20); let pv = 0, vv = 0; for (const b of last.slice(-6)) { pv += b.v * Math.sign(b.c - b.o); vv += b.v; }
          // v11.30 TIME + DISTANCE (Salim Dec 8): same check as the app: can price be past the strike at the close? else bet the other way.
          const zb = E.betReach(E.zoneBet(last, ZK1.sup.near, ZK1.dem.near, vv ? pv / vv : 0, flowRatio), { price: px, strike: +m.floor_strike, secs: (Date.parse(m.close_time) - now) / 1000, sig10: E.sigma1(full.slice(-60), 59), mom: full.length > 18 ? (full.at(-1).c - full.at(-19).c) / 18 : 0 });
          if (zb) { const side = zb.d > 0 ? 'yes' : 'no', ask = side === 'yes' ? ya : +(1 - yb).toFixed(2);
            if (ask >= 0.3 && ask <= 0.8 && !flipped(side)) { const n = Math.max(1, Math.floor(5 / ask)), fee = +(Math.ceil(0.07 * n * ask * (1 - ask) * 100) / 100).toFixed(2);
              const bet = { k: 'ZB:' + m.ticker, rule: 'ZB', kind: zb.kind, flow: +flowRatio.toFixed(2), p: zb.p ?? null, flipped: !!zb.flipped, kSide: ya >= 0.5 ? 1 : -1, kAgree: (ya >= 0.5 ? 1 : -1) === zb.d, why: `ZB: ${zb.why} | Kalshi favors ${ya >= 0.5 ? 'UP' : 'DOWN'} (${(ya >= 0.5 ? 1 : -1) === zb.d ? 'agrees' : 'against'}) | 1-min zones, 10-s confirm | minutes 1-12 | 30-80c | hold | forward test`, ticker: m.ticker, side, price: ask, n, fee, close: m.close_time, t: now, minute: mm, shard: m.exchange_index ?? 2 };
              bet.demo = await demoOrder(bet); LB.open.push(bet); console.log('kalshi ZB bet', side, ask, zb.kind); } } } } catch (e) { console.log('kalshi ZB error', e.message); } }
      // CALLS (v11.65, Salim Dec 9: "trade on the Kalshi demo or paper the same way, following the same confluences"): the app's chart calls
      // (turn + demand/supply reject, NOT zone breaks: they tested under 50%) on the robot's closed 1-MINUTE candles (scripts/calls.mjs; the
      // server runs fresh every ~30 s and can't keep the 15+ min of 10-s candles the app uses). A fresh call (its candle closed in the last
      // 60 s) with grade A or B (5+ of the 11 checks incl. real order flow) buys that side of the open window if the ask is <= 60c and more
      // than 3 min remain (minutes 1-11). $20 demo/paper stake, same caps and stop-what-loses as the other streams, hold.
      // HONEST TEST (research/kalshi_lab/calls_test.mjs, 68 days, real asks + fee): ~49 bets a day, won 37% at a 37c average ask,
      // -1.7c a bet (-$4,780 at $20 a bet over 68 days without caps); only supply rejects were about even (+0.4c). Expected to lose:
      // a forward test on demo only, and capHit stops it once it is losing after 8 bets.
      if (mm <= 11 && j >= 30 && !capHit('CALLS') && !LB.open.concat(LB.closed).some(b => b.k === 'CALL:' + m.ticker) && Tn - (m1[j].t + 60) <= 60) { try {
        const CL = await import('./calls.mjs'); let call = CL.turn(m1, j);
        if (!call) { const c5 = (await cb(300, 300)).filter(b => b.t + 300 <= m1[j - 4].t + 60); call = CL.zoneReject(m1, j, CL.chartZones(E, m1, j - 4, c5, c15.filter(b => b.t + 900 <= m1[j - 4].t + 60), c60.filter(b => b.t + 3600 <= m1[j - 4].t + 60))); }
        if (call) { const n = CL.checks11(E, m1, j, c15, c60, px, flowRatio)[call.d].n, g = CL.gradeOf(n), side = call.d > 0 ? 'yes' : 'no', ask = side === 'yes' ? ya : +(1 - yb).toFixed(2);
          if (n >= 5 && ask > 0.02 && ask <= 0.6 && !flipped(side)) { const nn = Math.max(1, Math.floor(STAKE / ask)), fee = +(Math.ceil(0.07 * nn * ask * (1 - ask) * 100) / 100).toFixed(2);
            const bet = { k: 'CALL:' + m.ticker, rule: 'CALLS', kind: call.kind, score: n, grade: g, why: `CALLS: chart call ${call.d > 0 ? 'LONG' : 'SHORT'} ${g} · ${n}/11 · ${call.kind} at ${Math.round(m1[j].c)} | 1-min | ask <= 60c | minutes 1-11 | hold | demo forward test`, ticker: m.ticker, side, price: ask, n: nn, fee, close: m.close_time, t: now, minute: mm, shard: m.exchange_index ?? 2 };
            bet.demo = await demoOrder(bet); LB.open.push(bet); console.log('kalshi CALLS bet', side, ask, call.kind, n); } } } catch (e) { console.log('kalshi CALLS error', e.message); } }
      // FADE5 (v11.66, Salim Dec 9: "bet against the side the crowd/house favors"). Test on 1,200 settled KXBTC15M markets (Nov 26-Dec 9, mid + 1c):
      // with ~5 min left and one side priced 80-90c, the cheap side (10-20c) won 56/244 = 23% vs ~15% priced, about +7c per $1 contract and positive
      // in both halves; at 3 min left the edge is gone. Between 5:30 and 4:30 left: favorite ask 80-90c and underdog ask <= 21c -> buy the underdog,
      // $10 demo/paper stake, one bet per window, hold. Same hourly/daily caps; the stop-what-loses rule only applies after its first 30 settled bets.
      { const left = (Date.parse(m.close_time) - now) / 1000, k = 'FADE5:' + m.ticker;
        if (left <= 330 && left >= 270 && !LB.open.concat(LB.closed).some(b => b.k === k)) { const all = LB.open.concat(LB.closed).filter(b => b.rule === 'FADE5'), settled = all.filter(b => b.pnl != null).length;
          const capped = all.filter(b => now - b.t < 3600000).length >= 6 || all.filter(b => now - b.t < 86400000).length >= 25 || dayLock(all) || (settled >= 30 && kStop('FADE5'));
          const na = +(1 - yb).toFixed(2), favYes = ya >= 0.8 && ya <= 0.9 && na <= 0.21, favNo = na >= 0.8 && na <= 0.9 && ya <= 0.21;
          if (!capped && (favYes || favNo) && ya > 0 && yb > 0) { const side = favYes ? 'no' : 'yes', ask = side === 'yes' ? ya : na, n = Math.max(1, Math.floor(10 / ask)), fee = +(Math.ceil(0.07 * n * ask * (1 - ask) * 100) / 100).toFixed(2);
            const bet = { k, rule: 'FADE5', why: `FADE5: crowd ${favYes ? 'UP' : 'DOWN'} ${Math.round((favYes ? ya : na) * 100)}c with ${Math.round(left)} s left -> buy the cheap side at ${Math.round(ask * 100)}c | paper test`, ticker: m.ticker, side, price: ask, n, fee, close: m.close_time, t: now, minute: mm, shard: m.exchange_index ?? 2 };
            bet.demo = await demoOrder(bet); LB.open.push(bet); console.log('kalshi FADE5 bet', side, ask); } } }
      // KT (v11.53, Salim Dec 8: "KALSHI FAVORS = the side the market spent more time on"): read the window at 13-12, 10-9 and 8-7 min left,
      // decide at 6:00 left: the side of the strike where BTC spent most of the FIRST 8 MINUTES (1-min closes 0-7; a 4-4 tie goes to where price
      // is at 6:00 left). Ignores every other signal (no distance model, no flipped check), as Salim asked. $5 paper/demo stake, ask 15-92c, hold.
      // 120-day Coinbase replay (11,520 windows, Aug-Dec 2026): right 73.2% (73.6/73.6/72.6% in thirds) vs 78.8% for "where price is at 6:00 left";
      // when the two disagree (16% of windows) the time side was right only 32%. Accuracy only: Kalshi prices of the past aren't stored, so the
      // money result is unknown. FORWARD TEST; capHit (stop what loses) applies.
      if ((mm === 9 || mm === 10) && !capHit('KT') && !LB.open.concat(LB.closed).some(b => b.k === 'KT:' + m.ticker)) { try {
        // v11.68 (Salim Dec 9: grades, and "after the third confirmation bet the Kalshi-favored side"): the 3 segments (v11.84, Salim Dec 9: 2-minute segments 13-11, 10-8
        // and 8-6 left = minutes 2-3, 5-6, 7-8; were 11-9, 9-7, 8-6) each say above/below with a grade (time share in the 1-min candle, engine.js minuteShare / ktSeg); bet ONLY when 3/3 agree,
        // the grade is engine.js ktCall (A 86%, B 76%, C 36% in the 120-day test). 2/3 = lean only, no bet. Grade and rate recorded per bet.
        const strike = +m.floor_strike, W1 = new Map(m1.map(b => [b.t, b])), segs = E.KT_SEGS.map(ix => { if (!(strike > 0)) return null; let u = 0, dist = 0, last = null; for (const i of ix) { const b = W1.get(o + 60 * i); if (!b) return null; const q = E.minuteShare(b.o, b.h, b.l, b.c, strike); u += q.up; dist += q.dist; last = q.last; } return E.ktSeg(u, ix.length - u, dist, last, strike); });
        const b8 = W1.get(o + 480);
        if (segs.every(Boolean) && b8) { const pre = E.ktCall(segs, true), same6 = (b8.c >= strike ? 1 : -1) === pre.d, kc = E.ktCall(segs, same6);
          // v11.73 (Salim Dec 9, yes): skip grade C (3/3 but price on the OTHER side at 6:00 left). Real Kalshi prices, 6,421 markets: C won 35-37%
          // and lost 4-8c a bet (new 11-9/9-7/8-6 segments: 316 bets, -8.1c); A+B only lose less (-2.7c vs -2.8c all, fewer bad bets).
          if (kc.agree === 3 && kc.grade !== 'C') { const d = kc.d, side = d > 0 ? 'yes' : 'no', ask = side === 'yes' ? ya : +(1 - yb).toFixed(2);
            if (ask >= 0.15 && ask <= 0.92) { const n = Math.max(1, Math.floor(5 / ask)), fee = +(Math.ceil(0.07 * n * ask * (1 - ask) * 100) / 100).toFixed(2);
              const bet = { k: 'KT:' + m.ticker, rule: 'KT', grade: kc.grade, rate: kc.rate, nA: kc.nA, segs: segs.map(x => (x.d > 0 ? 'A' : 'B') + x.g), nowAgree: same6, why: `KT: Kalshi favors ${d > 0 ? 'UP' : 'DOWN'} | 3/3 segments agree (${segs.map(x => (x.d > 0 ? 'above ' : 'below ') + x.g).join(', ')}) | price at 6:00 left ${same6 ? 'same side' : 'OTHER side'} | grade ${kc.grade} (tested ${kc.rate}%) | 15-92c | hold | forward test`, ticker: m.ticker, side, price: ask, n, fee, close: m.close_time, t: now, minute: mm, shard: m.exchange_index ?? 2 };
              bet.demo = await demoOrder(bet); LB.open.push(bet); console.log('kalshi KT bet', side, ask, kc.grade); } } } } catch (e) { console.log('kalshi KT error', e.message); } }
      // BRK (v12.16, Salim Dec 12: "for the next 24 hours bet the 15-min Kalshi market almost every window, at least 50 of the 96, on the side
      // where a supply zone (UP) or demand zone (DOWN) breaks, when pressure, continuation, trend and time agree; skip coin flips; start from
      // $100 and show me where it goes"). PAPER ONLY (no demo order), its own $100 balance, 10% of it a bet, minutes 2-10, one bet a window.
      // Zone break = price now 0.05 hourly moves past a zone's far edge (zones from now AND from 2 hours ago), having closed inside or on the
      // other side of it in the last 45 minutes. Confluences for that side: 5-min volume pressure or the live trade tape, the last 3 1-min
      // candles + 3-min momentum (continuation), the 15m Supertrend, price already on that side of the line. Grade A = break + 3-4 of 4,
      // B = no break and all 4 agree (break + 2 of 4 skipped since v13.32), C = no break and 3 of 4 (from minute 6). Anything less = coin flip, skipped.
      // NOT TESTED on past data yet (Fable asked on the team board); every window's decision is logged in L.brkLog.
      if (mm >= 2 && mm <= 10 && !LB.open.concat(LB.closed).some(b => b.k === 'BRK:' + m.ticker)) { try {
        const BR = (L.brkRun ||= { since: now }), mine = LB.open.concat(LB.closed).filter(b => b.rule === 'BRK' && b.t >= BR.since), opB = LB.open.filter(b => b.rule === 'BRK');
        const bal = 100 + (BR.gonePnl || 0) + mine.filter(b => b.pnl != null).reduce((a, b) => a + b.pnl, 0) - opB.reduce((a, b) => a + b.n * b.price + b.fee, 0); // v12.22: gonePnl = settled bets already trimmed off the list
        const aZ = atrMean(Tn) || a15 || 1, strike = +m.floor_strike, zs = [];
        if (ZK) zs.push(ZK.dem.near, ZK.dem.strong, ZK.sup.near, ZK.sup.strong);
        { const t2 = Tn - 7200, j15 = lb(c15, t2, 900), j60 = lb(c60, t2, 3600); if (j15 >= 119 && j60 >= 119) { try { const K2 = E.keyZones(c15.slice(j15 - 119, j15 + 1), c60.slice(j60 - 119, j60 + 1), c60[j60].c, null, null); zs.push(K2.dem.near, K2.dem.strong, K2.sup.near, K2.sup.strong); } catch (e) { } } }
        const rec45 = m1.filter(b => b.t >= Tn - 2700); let brk = 0, bz = null;
        for (const z of zs) { if (!z) continue; if (px < z.bot - 0.05 * aZ && rec45.some(b => b.c >= z.bot)) { if (brk > 0) { brk = 9; break; } brk = -1; bz = z; } else if (px > z.top + 0.05 * aZ && rec45.some(b => b.c <= z.top)) { if (brk < 0) { brk = 9; break; } brk = 1; bz = z; } }
        if (brk === 9) brk = 0; // both a demand and a supply broke: mixed, no break
        const lean = brk || (px >= strike ? 1 : -1), last3 = m1.slice(-3), st15n = st15.at(-1);
        const ck = { pressure: snap.press * lean > 0.1 || (flowRatio > 0 && (lean > 0 ? flowRatio >= 1.3 : flowRatio <= 1 / 1.3)), continuation: last3.filter(b => Math.sign(b.c - b.o) === lean).length >= 2 && snap.mom === lean, trend: st15n === lean, line: (px - strike) * lean > 0 };
        const nOk = Object.values(ck).filter(Boolean).length, active = row.sess === 'London' || row.sess === 'NY';
        // v12.54 STALE BREAK (Ultron Dec 16, research/kalshi_lab/brk_stale.mjs): a zone-break bet is skipped when price has already bounced more than
        // 0.5 hourly moves back off the last 45 minutes' extreme against the bet (the Dec 15 chop: DOWN on a broken demand after a 400-650 bounce).
        // 5,465 past windows: 327 such bets won 55.7% at -4.5c a contract vs -1.6c for the rest; better in 2 of 3 periods, beats 91% of random skips.
        const bnc = brk && rec45.length ? (lean > 0 ? Math.max(...rec45.map(b => b.h)) - px : px - Math.min(...rec45.map(b => b.l))) / aZ : 0, stale = brk && bnc > 0.5;
        // v13.32 WEAK BREAK (Ultron Dec 26, research/kalshi_lab/brk_agree.mjs): a zone break with only 2 of 4 checks is skipped. Past replay Oct 1-Dec 4
        // (5,317 bets): those 950 won 53% at -3.2c a contract; skipping them is better in all 3 thirds (flat $10: -1,247 -> -724), random skips as good 7%.
        // Live Dec 13-25 (new days): grade B with a break 122 bets, 55% won, -0.2c, the only losing kind (others +1.7c to +5.1c).
        const weak = brk && nOk === 2;
        const gr = stale || weak ? null : brk ? (nOk >= 3 ? 'A' : null) : nOk === 4 ? 'B' : nOk === 3 && mm >= 6 ? 'C' : null;
        const side = lean > 0 ? 'yes' : 'no', ask = side === 'yes' ? ya : +(1 - yb).toFixed(2), why = `BRK: ${lean > 0 ? 'UP' : 'DOWN'}${brk ? ` | ${brk > 0 ? 'supply' : 'demand'} $${Math.round(bz.bot).toLocaleString()}-$${Math.round(bz.top).toLocaleString()} broken` : ' | no zone break'} | ${nOk}/4: ${Object.entries(ck).map(([k2, v]) => (v ? '+' : '-') + k2).join(' ')} | ${row.sess}${active ? ' (active hours)' : ''} | minute ${mm} | 10% of $${bal.toFixed(2)}`;
        const LOG = (L.brkLog ||= []), lg = LOG.find(x => x.ticker === m.ticker);
        if (gr && bal >= 1 && ask >= 0.1 && ask <= 0.88 && !flipped(side)) { const n = Math.max(1, Math.floor(0.1 * bal / ask)), fee = +(Math.ceil(0.07 * n * ask * (1 - ask) * 100) / 100).toFixed(2);
          const bet = { k: 'BRK:' + m.ticker, rule: 'BRK', grade: gr, brk, checks: ck, balBefore: +bal.toFixed(2), why, ticker: m.ticker, side, price: ask, n, fee, close: m.close_time, t: now, minute: mm, shard: m.exchange_index ?? 2 };
          // BRK ON THE KALSHI DEMO ACCOUNT (v13.05, Salim Dec 23: "demo account: same rules and sizing as the BRK paper test, 10% of the demo
          // balance per bet"; he put $100 of DEMO money in). Same bet, same moment, same price; size = 10% of the demo bankroll, NOT the paper
          // stake (paper is at ~$2,900, so ~$300 a bet). Demo bankroll = the balance Kalshi showed when this started + what Kalshi confirmed as
          // filled and settled since (TOOLS.demoFill) - stakes still open: it grows and shrinks like the paper one, but only real demo fills count.
          // Fake money, demo host only (DEMO constant above). The demo account is kept for this one test: other streams no longer send demo orders.
          try { const D = (L.brkDemo ||= {}), c = await demoBalance(true); if (D.start == null && c != null && c >= 500) { D.start = +(c / 100).toFixed(2); D.since = now; }
            if (D.start != null) { const dbal = brkDemoBal(LB, D), nd = Math.floor(0.1 * dbal / ask);
              // v13.18: never a second order on one market (TOOLS.priorOrder): an order a run sent but never saved is kept, not sent again
              const pr = nd >= 1 && DKEY && DPEM ? await (async () => { const x = await demoGet('/portfolio/orders?ticker=' + encodeURIComponent(m.ticker) + '&limit=100'); return x.ok ? TOOLS.priorOrder(x.j.orders, m.ticker, side) : null; })() : null;
              bet.demo = pr && pr.adopt ? { status: 'placed on Kalshi demo', found: 'order already on Kalshi from a run that was not saved; kept, none sent', id: pr.adopt.id, filled: pr.adopt.filled, waiting: pr.adopt.waiting, n: pr.adopt.n, fee: +(Math.ceil(0.07 * pr.adopt.n * ask * (1 - ask) * 100) / 100).toFixed(2), balBefore: +dbal.toFixed(2) }
                : pr && pr.other ? { status: 'not sent: the demo account already holds an order on this market (' + pr.other + ')', n: 0, balBefore: +dbal.toFixed(2) }
                : nd >= 1 ? { ...(await demoOrder({ ...bet, n: nd, demoFor: 'BRK', take: 0.01, ttl: 20 })), n: nd, fee: +(Math.ceil(0.07 * nd * ask * (1 - ask) * 100) / 100).toFixed(2), balBefore: +dbal.toFixed(2) } : { status: 'not sent: 10% of the demo balance ($' + dbal.toFixed(2) + ') buys no contract', n: 0, balBefore: +dbal.toFixed(2) }; }
          } catch (e) { bet.demo = { status: 'demo order error: ' + e.message.slice(0, 80), n: 0 }; }
          LB.open.push(bet);
          if (bet.demo && bet.demo.id) try { writeJSON(FILE, L); } catch (e) { } // v13.18: save at once; a later error in this run must not lose a sent order
          if (lg) Object.assign(lg, { bet: side, grade: gr, why }); else LOG.push({ ticker: m.ticker, t: now, bet: side, grade: gr, why }); console.log('kalshi BRK bet', side, ask, gr); }
        // v12.58 (Ultron Dec 16): the skip names the real reason; all 13 "clock can't make it" skips Dec 14-16 were another rule (MAX) already on the other side.
        else if (mm === 10) { const reason = stale ? 'stale break (bounced ' + bnc.toFixed(1) + ' hourly moves)' : weak ? 'weak break (only 2/4 checks, skipped since v13.32)' : !gr ? 'coin flip (' + nOk + '/4' + (brk ? ', break' : '') + ')' : ask < 0.1 || ask > 0.88 ? 'price ' + Math.round(ask * 100) + 'c' : bal < 1 ? 'balance under $1' : (() => { const o = LB.open.concat(LB.closed).find(b => b.ticker === m.ticker && b.rule && b.side !== side); return o ? o.rule + ' already bet ' + (o.side === 'yes' ? 'UP' : 'DOWN') : 'clock can\'t make it'; })(); if (!lg) LOG.push({ ticker: m.ticker, t: now, bet: null, skip: reason, why }); }
        L.brkLog = LOG.slice(-200); L.brkNow = { bal: +bal.toFixed(2), bets: mine.length + (BR.goneN || 0), since: BR.since, last: { ticker: m.ticker, minute: mm, grade: gr, ask, why, t: now } }; // t (v13.26): the 15-minute board shows the lean of THIS round only
      } catch (e) { console.log('kalshi BRK error', e.message); } }
      // MAX (v11.39, Salim Dec 8: "why is the balance stuck? I want it to go to 0 or 100 within a day, just keep betting"): an all-out
      // PAPER/DEMO stream with NO stop rule and NO caps. Every 15-min window, between 12:00 and 8:00 left, it bets ONE side: where price
      // sits vs the strike with the time left (distance model snap.pUp), tilted by buy/sell pressure; ask 15-92c (v11.46). Stake = 25% of its own
      // balance (one continuous run, v11.43). Expect it to swing hard either way.
      if (mm >= 3 && mm <= 7 && !LB.open.concat(LB.closed).some(b => b.k === 'MAX:' + m.ticker)) { try {
        // v11.43 (Salim: "don't stop, no reset"): ONE continuous balance per run (no daily reset). Broke (under $1, nothing open) = the run
        // is logged in L.maxRuns and a new $100 run starts at once. L.maxDays only logs each day's balance.
        const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(now)), MR = (L.maxRun ||= { run: 1, since: now });
        let mine = LB.open.concat(LB.closed).filter(b => b.rule === 'MAX' && b.t >= MR.since), openM = LB.open.filter(b => b.rule === 'MAX' && b.t >= MR.since);
        let bal = 100 + (MR.gonePnl || 0) + mine.filter(b => b.pnl != null).reduce((a, b) => a + b.pnl, 0) - openM.reduce((a, b) => a + b.n * b.price + b.fee, 0);
        if (bal < 1 && !openM.length) { (L.maxRuns ||= []).push({ run: MR.run, from: MR.since, to: now, bets: mine.length + (MR.goneN || 0), end: +bal.toFixed(2) }); MR.run++; MR.since = now; MR.goneN = 0; MR.goneWon = 0; MR.gonePnl = 0; mine = []; bal = 100; }
        const lean = (snap.pUp - 0.5) + 0.1 * Math.sign(snap.press || 0), d = lean >= 0 ? 1 : -1, side = d > 0 ? 'yes' : 'no', ask = side === 'yes' ? ya : +(1 - yb).toFixed(2);
        // v11.46: 15-92c (was 25-85c) so it bets nearly every window. v11.52 FIX: that comment had swallowed the stake line (no MAX bet since 5:30 AM Dec 8).
        if (bal >= 1 && ask >= 0.15 && ask <= 0.92 && !flipped(side)) { const n = Math.max(1, Math.floor(0.25 * bal / ask)), fee = +(Math.ceil(0.07 * n * ask * (1 - ask) * 100) / 100).toFixed(2);
          const bet = { k: 'MAX:' + m.ticker, rule: 'MAX', day, balBefore: +bal.toFixed(2), why: `MAX: ${d > 0 ? 'UP' : 'DOWN'} | distance model ${Math.round(snap.pUp * 100)}% up, pressure ${snap.press > 0 ? 'buying' : 'selling'} | Kalshi favors ${ya >= 0.5 ? 'UP' : 'DOWN'} | 25% of $${bal.toFixed(2)}`, ticker: m.ticker, side, price: ask, n, fee, close: m.close_time, t: now, minute: mm, shard: m.exchange_index ?? 2 };
          bet.demo = await demoOrder(bet); LB.open.push(bet); console.log('kalshi MAX bet', side, ask, n); }
        const days = (L.maxDays ||= {}); days[day] = +bal.toFixed(2); L.maxNow = { run: MR.run, bal: +bal.toFixed(2), bets: mine.length + (MR.goneN || 0), since: MR.since }; } catch (e) { console.log('kalshi MAX error', e.message); } }
      if ([5, 7, 9, 10].includes(mm) && j >= 22) for (const [id, N, kk, cont, needVol, win] of [['G1', 10, 0.3, 1, 0, 'eve'], ['G2', 5, 0.6, 1, 0, 'eve'], ['G3', 5, 0.6, 0, 1, 'nonmorn'], ['G4', 5, 0.6, 1, 1, 'nonmorn']]) {
        if (capHit(id)) continue; if (win === 'eve' ? h < 16 : !(h >= 16 || h < 3)) continue; const k = id + ':' + m.ticker; if (LB.open.concat(LB.closed).some(b => b.k === k)) continue;
        let hi = -1e9, lo = 1e9; for (let q = j - N; q < j; q++) { hi = Math.max(hi, m1[q].h); lo = Math.min(lo, m1[q].l); } let ar = 0, va = 0; for (let q = j - 14; q < j; q++) { ar += (m1[q].h - m1[q].l) / 14; va += (m1[q].v || 0) / 14; }
        const c = m1[j].c, ct = x => cont ? x : true, dnG = c < lo - kk * ar && c < m1[j - 3].c && ct(c < m1[j - 1].c && m1[j - 1].c < m1[j - 2].c), upG = c > hi + kk * ar && c > m1[j - 3].c && ct(c > m1[j - 1].c && m1[j - 1].c > m1[j - 2].c);
        const d = dnG ? -1 : upG ? 1 : 0; if (!d || d * snap.press <= 0) continue; if (needVol && !((m1[j].v || 0) > va)) continue; const ask = d > 0 ? ya : +(1 - yb).toFixed(2); if (!(ask >= 0.65 && ask <= 0.8)) continue; if (flipped(d > 0 ? 'yes' : 'no')) continue;
        const side = d > 0 ? 'yes' : 'no', n = Math.max(1, Math.floor(STAKE / ask)), fee = +(Math.ceil(0.07 * n * ask * (1 - ask) * 100) / 100).toFixed(2);
        const bet = { k, rule: id, why: `${id}: ${N}-min break ${kk} ATR${cont ? ' + continuation' : ''}${needVol ? ' + volume' : ''} + pressure | ${win === 'eve' ? 'ET 4pm-12am' : 'not 3am-4pm ET'} | 65-80c | hold`, ticker: m.ticker, side, price: ask, n, fee, close: m.close_time, t: now, minute: mm, shard: m.exchange_index ?? 2 };
        bet.demo = await demoOrder(bet); LB.open.push(bet); console.log('kalshi creative bet', id, side, ask); } } } catch (e) { console.log('kalshi rules error', e.message); } }
  // APP SETUP STREAM "A+" (Dec 5, Salim: train the robot on what the app's Bets tab shows). Replay at REAL Kalshi prices
  // (research/kalshi_lab/app_setups.mjs, Sep 27-Dec 5): all A/A+ setups 2,410 bets, 63% won, -2.3c/bet (the price already knows);
  // A+ only: +2.5 / +9.3 / +1.4 c/bet by thirds, best at 50-70c. So only A+ setups at 50-95c, $20 on demo, tracked as rule 'A+'.
  if (KALSHI_BETS && !stale && !newsPause) { try {
    const m = ((await getJSON(`${KAPI}/markets?series_ticker=KXBTC15M&status=open&limit=5`)).markets || []).filter(x => Date.parse(x.close_time) > now).sort((a, b) => Date.parse(a.close_time) - Date.parse(b.close_time))[0];
    const o = m ? Math.floor(Date.parse(m.close_time) / 1000) - 900 : 0, mm = m ? Math.floor((Tn - o) / 60) : -1;
    if (m && mm >= 1 && mm <= 11 && !LB.open.concat(LB.closed).some(b => b.k === 'A+:' + m.ticker)) {
      const cl = (a, g, n) => a.filter(b => b.t + g <= Tn).slice(-n);
      const [b1, b5, b6, e1, e15, s15] = await Promise.all([cb(60, 300), cb(300, 300), cb(21600, 300), cb(60, 300, 'ETH'), cb(900, 300, 'ETH'), cb(900, 300, 'SOL')]);
      const su = E.setup({ c1: cl(b1, 60, 300), c5: cl(b5, 300, 150), c60: c60.slice(-250), c6h: cl(b6, 21600, 120), eth1: cl(e1, 60, 300), btc15: c15.slice(-120), eth15: cl(e15, 900, 120), sol15: cl(s15, 900, 120), flowDir: 0, nowMs: Tn * 1000 });
      if (su && su.sweepT !== LB.lastSweep) { LB.lastSweep = su.sweepT;
        if (su.grade === 'A+') { const ya = +m.yes_ask_dollars || 0, yb = +m.yes_bid_dollars || 0, side = su.dir > 0 ? 'yes' : 'no', ask = side === 'yes' ? ya : +(1 - yb).toFixed(2);
          if (ya && yb && ask >= 0.5 && ask <= 0.95) { const n = Math.max(1, Math.floor(20 / ask)), fee = +(Math.ceil(0.07 * n * ask * (1 - ask) * 100) / 100).toFixed(2);
            const bet = { k: 'A+:' + m.ticker, rule: 'A+', why: `app A+ setup ${su.dir > 0 ? 'LONG' : 'SHORT'} (${(su.reasons || []).slice(0, 2).join('; ')})`, ticker: m.ticker, side, price: ask, n, fee, close: m.close_time, t: now, minute: mm, shard: m.exchange_index ?? 2 };
            bet.demo = await demoOrder(bet); LB.open.push(bet); console.log('kalshi A+ bet', side, ask); } } } } } catch (e) { console.log('A+ stream error', e.message); } }
  // Tool 6: exit watcher. Records the best bid our side reached and when it first touched 85/90/95c, so hold vs limit-sell can be compared on real bets (no real sell)
  for (const b of LB.open) { if (Date.parse(b.close) <= now) continue; try { const mk = (await getJSON(`${KAPI}/markets/${b.ticker}`)).market || {}, bid = TOOLS.sideBid(mk, b.side); b.peak = Math.max(b.peak || 0, bid); for (const lv of [0.85, 0.9, 0.95]) if (bid >= lv && !b['hit' + lv * 100]) b['hit' + lv * 100] = now; } catch (e) { /* skip */ } }
  for (const b of [...LB.open]) { if (Date.parse(b.close) > now) continue; const m = (await getJSON(`${KAPI}/markets/${b.ticker}`)).market || {}; if (!m.result) continue;
    const won = m.result === b.side; const cashPnl = lv => b['hit' + lv * 100] ? +((lv - b.price) * b.n - b.fee - Math.ceil(0.07 * b.n * lv * (1 - lv) * 100) / 100).toFixed(2) : null; LB.closed.push({ ...b, result: m.result, won, pnl: +((won ? b.n : 0) - b.n * b.price - b.fee).toFixed(2), cash85: cashPnl(0.85), cash90: cashPnl(0.9), cash95: cashPnl(0.95), demoFill: await demoSettle(b, won) }); LB.open = LB.open.filter(x => x.k !== b.k); }
  // backfill settled bets from before Dec 7: refused orders need no lookup; placed ones are looked up a few per run
  { let looks = 0; for (const b of [...K.closed, ...LB.closed]) { if (b.pnl == null || b.demoFill) continue; if (!b.demo || !b.demo.id) { b.demoFill = TOOLS.demoFill(b.demo, null, b, b.won); continue; } if (looks++ < 8) b.demoFill = await demoSettle(b, b.won); } }
  // v13.20: once Kalshi has paid a BRK demo market, the bet's money in the books becomes Kalshi's own number (real fill price, real fee, every
  // order on that market), read from the audit file the server wrote (data/demo_audit.json 'mk'). Bookkeeping only (TOOLS.demoTrue).
  try { const D = L.brkDemo, DA = D && D.start != null ? readJSON('data/demo_audit.json', null) : null; if (DA && DA.mk) { const x = TOOLS.demoTrue(LB.open.concat(LB.closed), DA.mk, D); if (x.fixed || x.adopted) console.log(`BRK demo books: ${x.fixed} bets set to Kalshi's own numbers, ${x.adopted} lost orders taken in, $${x.usd}`); } } catch (e) { console.log('demo books error', e.message); }
  // v12.19: settled bets that fall off the end of the list are added to a running demo tally first, so the demo fill count never goes backwards
  { const gone = [...LB.closed.slice(0, Math.max(0, LB.closed.length - 600)), ...K.closed.slice(0, Math.max(0, K.closed.length - 400))], g = demoAgg(gone), T = (K.demoGone ||= { bets: 0, notExecuted: 0, notSent: 0, noFill: 0, filled: 0, contracts: 0, pnl: 0, since: new Date(now).toISOString() });
    for (const k of ['bets', 'notExecuted', 'notSent', 'noFill', 'filled', 'contracts', 'pnl']) T[k] = +(T[k] + g[k]).toFixed(2); }
  // v12.22: MAX and BRK work out their balance from their bets on this list, so a settled bet that falls off the end (only the last 600
  // are kept, about 6 days) would silently change the balance and the next stake. Its result is added to that run's running total first.
  for (const b of LB.closed.slice(0, Math.max(0, LB.closed.length - 600))) { const R = b.rule === 'MAX' ? L.maxRun : b.rule === 'BRK' ? L.brkRun : null;
    { const D = L.brkDemo; if (D && D.start != null && b.rule === 'BRK' && b.demo && b.demo.n > 0 && b.t >= D.since && b.demoFill) { D.goneSent = (D.goneSent || 0) + 1; D.goneFilled = (D.goneFilled || 0) + (b.demoFill.filled > 0 ? 1 : 0); D.goneWon = (D.goneWon || 0) + (b.demoFill.pnl > 0 ? 1 : 0); D.gonePnl = +((D.gonePnl || 0) + b.demoFill.pnl).toFixed(2); D.goneCheck = TOOLS.brkDemoAdd(D.goneCheck, TOOLS.brkDemoRow(b)); } }
    if (R && b.t >= R.since && b.pnl != null) { R.goneN = (R.goneN || 0) + 1; R.goneWon = (R.goneWon || 0) + (b.pnl > 0 ? 1 : 0); R.gonePnl = +((R.gonePnl || 0) + b.pnl).toFixed(2); } }
  LB.closed = LB.closed.slice(-600);
  K.closed = K.closed.slice(-400);
} catch (e) { console.log('kalshi practice error', e.message); }

// ---- LEARNING MEMORY (v9.7): the robot keeps the same kind of memory as the app. Every finished trade is tagged with its
// situation (signal, grade, side, market session in New York time, how it ended) and the robot keeps win rates per situation.
// The daily upgrade task reads this (plus data/learning.json) and only changes rules that pass a months-long test.
const sess = t => { const h = +new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }).format(new Date(t * 1000)); return h < 3 ? 'Asia (8pm-3am ET)' : h < 8 ? 'London (3-8am ET)' : h < 16 ? 'New York (8am-4pm ET)' : h < 20 ? 'Evening (4-8pm ET)' : 'Asia (8pm-3am ET)'; };
for (const P of L.closed) if (!P.tag) P.tag = { sig: P.sig, grade: P.grade || '-', side: P.d > 0 ? 'LONG' : 'SHORT', session: sess(P.t), how: P.how };
{ const grp = f => { const m = {}; for (const P of L.closed) { const k = f(P); if (!k) continue; (m[k] ||= { n: 0, won: 0, pnl: 0 }); m[k].n++; if (P.pnl > 0) m[k].won++; m[k].pnl = +(m[k].pnl + P.pnl).toFixed(2); } for (const v of Object.values(m)) v.rate = +(v.won / v.n).toFixed(2); return m; };
  const losses = L.closed.filter(P => P.pnl <= 0).slice(-20).map(P => ({ when: new Date(P.t * 1000).toISOString(), ...P.tag, pnl: P.pnl }));
  const by = { signalGrade: grp(P => P.sig + ' ' + (P.grade || '')), side: grp(P => P.sig + ' ' + (P.d > 0 ? 'LONG' : 'SHORT')), session: grp(P => P.sig + ' · ' + sess(P.t)), exit: grp(P => P.sig + ' · ' + P.how) };
  const notes = []; for (const [k, v] of Object.entries({ ...by.signalGrade, ...by.side, ...by.session })) if (v.n >= 8 && v.rate < 0.5 && v.pnl < 0) notes.push(`${k}: losing so far (${v.won}/${v.n} won, ${v.pnl}) - needs a months-long test before any rule change`);
  L.learn = { updated: new Date().toISOString(), by, recentLosses: losses, notes }; }

// ---- summary ----
const st = xs => { const n = xs.length, w = xs.filter(x => x.pnl > 0).length; return { n, won: w, rate: n ? +(w / n).toFixed(2) : null, pnl: +xs.reduce((a, x) => a + x.pnl, 0).toFixed(2) }; };
try { if (DKEY && DPEM) await demoBalance(); } catch (e) { }
// NEXT-WINDOW CALL, SERVER COPY (v12.23, Salim Dec 13: "keep improving the next 15-min window call; whenever it's wrong, find out why and
// avoid it"). The app's call only existed on the phone when it was open at 1:00 left. Now the server makes the SAME call (engine.js
// E.nextCall) at 1:00 left of every window, grades it when the window closes (1-min close at 0:01 left vs the window's open, as the app does),
// and keeps a MISTAKE TABLE: hit rate by condition (grade, session, 1h trend / structure / pressure for or against the call, RSI, move size).
// Conditions that miss more than they hit over 30+ calls are listed in summary.nextCall.weak; the daily upgrade tests each one on the
// 14,097-window history (research/next_window/next_window_test.mjs) and only changes the rule (app + server together) if it passes there.
try { const left = 900 - (Tn % 900), NXL = (L.nxLog ||= []);
  const need = (left <= 75 && left >= 5 && !NXL.some(x => x.w === Math.floor(Tn / 900) * 900 + 900)) || NXL.some(x => x.r == null && Tn >= x.w + 960);
  if (need) { const c1 = (await cb(60, 150)).filter(b => b.t + 60 <= Tn), w0 = Math.floor(Tn / 900) * 900, ob = c1.find(b => b.t === w0);
    if (left <= 75 && left >= 5 && ob && !NXL.some(x => x.w === w0 + 900)) { const R = E.nextCall(c15, c60, c1, live, ob.o, Tn);
      if (R) { const h = +new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }).format(new Date(Tn * 1000));
        NXL.push({ w: w0 + 900, d: R.d, g: R.gr, mv: +R.mv.toFixed(2), rsi: Math.round(R.rsi), st15: R.st15, st60: R.st60, str: R.str, vp: +R.vp.toFixed(2), zone: R.zone, px: Math.round(live), sess: h < 3 || h >= 20 ? 'Asia' : h < 8 ? 'London' : h < 16 ? 'NY' : 'Evening', why: R.why, r: null }); } }
    for (const x of NXL) if (x.r == null && Tn >= x.w + 960) { const o = c1.find(b => b.t === x.w), c = c1.find(b => b.t === x.w + 840); if (o && c) x.r = c.c > o.o ? 1 : c.c < o.o ? -1 : 0; else if (Tn > x.w + 7200) x.r = 0; }
    L.nxLog = NXL.slice(-1500); }
  // EARLY LOOK (v13.27, Salim Dec 25: "the app must predict the NEXT 15 minutes all the time, from every confluence"): the same rule
  // (E.nextCall) worked out on every run of the round, so the board can show where the next round's call is heading long before 1:00 left.
  // Display only: NOT graded and NOT in the record (the graded call is still the one frozen at 1:00 left, above). final = 1 once frozen.
  try { const w0n = Math.floor(Tn / 900) * 900, fin = (L.nxLog || []).find(x => x.w === w0n + 900);
    if (fin) L.nxNow = { ...fin, t: now, final: 1 };
    else { const c1n = (await cb(60, 150)).filter(b => b.t + 60 <= Tn), obn = c1n.find(b => b.t === w0n), Rn = obn ? E.nextCall(c15, c60, c1n, live, obn.o, Tn) : null;
      if (Rn) L.nxNow = { w: w0n + 900, d: Rn.d, g: Rn.gr, mv: +Rn.mv.toFixed(2), rsi: Math.round(Rn.rsi), st15: Rn.st15, st60: Rn.st60, str: Rn.str, vp: +Rn.vp.toFixed(2), zone: Rn.zone, px: Math.round(live), why: Rn.why, t: now, final: 0 }; } } catch (e) { }
  const G = L.nxLog.filter(x => x.r), hit = x => x.r === x.d ? 1 : 0, rate = xs => xs.length ? +(xs.reduce((a, x) => a + hit(x), 0) / xs.length).toFixed(3) : null;
  const conds = {
    ['grade']: x => x.g, ['session']: x => x.sess, ['1h trend']: x => x.st60 === x.d ? 'with call' : 'against call', ['15m trend']: x => x.st15 === x.d ? 'with call' : 'against call',
    ['structure']: x => !x.str ? 'mixed' : x.str === x.d ? 'with call' : 'against call', ['pressure']: x => Math.abs(x.vp) < 0.1 ? 'even' : Math.sign(x.vp) === x.d ? 'with call' : 'against call',
    ['RSI']: x => x.rsi > 70 ? 'over 70' : x.rsi < 30 ? 'under 30' : '30-70', ['move']: x => Math.abs(x.mv) > 1 ? 'big' : Math.abs(x.mv) > 0.5 ? 'medium' : 'small', ['zone']: x => x.zone ? (x.zone === x.d ? 'with call' : 'against call') : 'none' };
  const table = []; for (const [nm, f] of Object.entries(conds)) { const by = {}; for (const x of G) (by[f(x)] ||= []).push(x); for (const [v, xs] of Object.entries(by)) table.push({ cond: nm + ': ' + v, n: xs.length, rate: rate(xs) }); }
  const byG = g => { const xs = G.filter(x => x.g === g); return { n: xs.length, won: xs.reduce((a, x) => a + hit(x), 0) }; };
  L.nextCallSum = { n: G.length, rate: rate(G), last50: rate(G.slice(-50)), A: byG('A'), B: byG('B'), C: byG('C'), weak: table.filter(t => t.n >= 30 && t.rate < 0.47).sort((a, b) => a.rate - b.rate).slice(0, 5), strong: table.filter(t => t.n >= 30 && t.rate > 0.55).sort((a, b) => b.rate - a.rate).slice(0, 5), table,
    misses: L.nxLog.filter(x => x.r && x.r !== x.d).slice(-6).map(x => ({ w: x.w, call: x.d > 0 ? 'UP' : 'DOWN', g: x.g, why: x.why, sess: x.sess })) };
} catch (e) { console.log('next call error', e.message); }
// MAX SNAPSHOT EVERY RUN (v12.08, Dec 12; Vision's "MAX accounting gap" reports): L.maxNow was written only when a new MAX bet was
// considered (minutes 3-7) and BEFORE that bet was placed or settled, so it lagged the summary by one bet (Dec 12: 120 vs 121 bets,
// $1,142.77 = the last bet's balance before, which then won +$51.20). Verified no bet is missing: 1 + 206 + 121 = 328 bets and
// $6.96 - $99.38 + $1,093.97 = $1,001.55. Now refreshed at the end of every run with settled, reserved (open stakes) and cash together.
if (L.maxRun && K.lab) { const MR = L.maxRun, mine = [...K.lab.open, ...K.lab.closed].filter(b => b.rule === 'MAX' && b.t >= MR.since), op = K.lab.open.filter(b => b.rule === 'MAX' && b.t >= MR.since);
  const settled = 100 + (MR.gonePnl || 0) + mine.filter(b => b.pnl != null).reduce((a, b) => a + b.pnl, 0), reserved = op.reduce((a, b) => a + b.n * b.price + b.fee, 0);
  L.maxNow = { run: MR.run, bal: +(settled - reserved).toFixed(2), settled: +settled.toFixed(2), reserved: +reserved.toFixed(2), bets: mine.length + (MR.goneN || 0), settledBets: mine.length - op.length + (MR.goneN || 0), since: MR.since, at: new Date(now).toISOString() }; }
// BRK SNAPSHOT EVERY RUN (v12.22, Dec 13; Vision: "BRK shows $78 after 45 bets, results say $86.36 after 46"): L.brkNow was written only
// while a window was still waiting for a bet (minutes 2-10) and before that bet settled, so the card lagged by one bet (the gap was exactly
// the last bet's payout, no money missing). Same fix as MAX: settled, reserved (open stake) and cash refreshed at the end of every run.
if (L.brkRun && K.lab) { const BR = L.brkRun, mine = [...K.lab.open, ...K.lab.closed].filter(b => b.rule === 'BRK' && b.t >= BR.since), op = K.lab.open.filter(b => b.rule === 'BRK' && b.t >= BR.since), done = mine.filter(b => b.pnl != null);
  const settled = 100 + (BR.gonePnl || 0) + done.reduce((a, b) => a + b.pnl, 0), reserved = op.reduce((a, b) => a + b.n * b.price + b.fee, 0);
  L.brkNow = { ...(L.brkNow || {}), bal: +(settled - reserved).toFixed(2), settled: +settled.toFixed(2), reserved: +reserved.toFixed(2), bets: mine.length + (BR.goneN || 0), settledBets: done.length + (BR.goneN || 0), won: done.filter(b => b.pnl > 0).length + (BR.goneWon || 0), since: BR.since, at: new Date(now).toISOString() };
  // demo side of the same test (v13.05): what Kalshi's demo exchange really filled and paid
  { const D = L.brkDemo, kb = L.kalshi.demoBal || {}; if (D && D.start != null) { const dm = mine.filter(b => b.demo && b.demo.n > 0 && b.t >= D.since), st = dm.filter(b => b.demoFill), last = dm[dm.length - 1];
      L.brkNow.demo = { start: D.start, since: D.since, bal: +brkDemoBal(K.lab, D).toFixed(2), kalshiBalance: kb.cents != null ? +(kb.cents / 100).toFixed(2) : null, sent: dm.length + (D.goneSent || 0), open: dm.filter(b => b.pnl == null && b.demo.id).length,
        settled: st.length + (D.goneSent || 0), filled: st.filter(b => b.demoFill.filled > 0).length + (D.goneFilled || 0), won: st.filter(b => b.demoFill.pnl > 0).length + (D.goneWon || 0), pnl: +(st.reduce((a, b) => a + b.demoFill.pnl, 0) + (D.gonePnl || 0) + (D.adoptPnl || 0)).toFixed(2), last: last ? { n: last.demo.n, price: last.price, status: String(last.demo.status || '').slice(0, 80), fill: last.demoFill ? last.demoFill.status : null } : null };
      try { let C = D.goneCheck ? JSON.parse(JSON.stringify(D.goneCheck)) : null; for (const b of st) C = TOOLS.brkDemoAdd(C, TOOLS.brkDemoRow(b)); L.brkNow.demo.check = TOOLS.brkDemoCheck(C); } catch (e) { } // v13.13: the same bets, paper vs demo fills (display only)
      try { /* v13.16: b.t = the start of the run that made the bet; the balance is read in that run just BEFORE the order goes out */ const readT = kb.status === 'ok' ? kb.t : kb.okT, late = readT ? dm.filter(b => b.pnl == null && b.demo.id && readT >= b.t && readT - b.t < 180e3).reduce((a, b) => a + b.demo.n * b.price + (b.demo.fee || 0), 0) : 0; L.brkNow.demo.books = TOOLS.demoBooks(L.brkNow.demo, (readJSON('data/combo15.json', null) || {}).demoBets || null, late); } catch (e) { } // v13.12: BRK + combos share the demo account
    } else L.brkNow.demo = { start: null, kalshiBalance: kb.cents != null ? +(kb.cents / 100).toFixed(2) : null }; } }
L.summary = { backfilled: (() => { const b = L.closed.filter(x => x.exitT && x.exitT * 1000 < x.opened); return { n: b.length, pnl: +b.reduce((s, x) => s + (x.pnl || 0), 0).toFixed(2), note: 'closed before opened (old signal replayed); count these out of go-live checks' }; })(), kalshiDemoBalance: L.kalshi.demoBal || null, kalshiDemo: (() => { const a = demoAgg([...K.closed, ...((K.lab || {}).closed || [])]), G = K.demoGone; if (G) for (const k of ['bets', 'notExecuted', 'notSent', 'noFill', 'filled', 'contracts', 'pnl']) a[k] = +(a[k] + G[k]).toFixed(2); a.countedSince = G ? G.since : null; return a; })(), kalshiPaperNote: 'Kalshi balances and win counts are a PAPER simulation at the quoted ask; kalshiDemo counts only confirmed demo fills', zone: st(L.closed.filter(x => x.sig === 'zone')), crowd: st(L.closed.filter(x => x.sig === 'crowd')), all: st(L.closed), kalshi: st(K.closed.filter(x => x.pnl != null)), kalshiSkipped: K.closed.filter(x => x.skipped).length, kalshiRules: (() => { const LC = ((K.lab || {}).closed || []).filter(x => x.pnl != null), ids = ['KT', 'MAX', 'K1', 'K4', 'K5', 'K6', 'K9', 'K10', 'K11', 'K12', 'K13', 'K14', 'G1', 'G2', 'G3', 'G4', 'A+', 'KA', 'ZB', 'CALLS', 'FADE5', 'KTH']; for (const x of LC) { const id = x.rule || 'zone bounce (old)'; if (!ids.includes(id)) ids.push(id); } return Object.fromEntries(ids.map(id => [id, st(LC.filter(x => (x.rule || 'zone bounce (old)') === id))])); })(), kalshiLive: ['KT', 'K1', 'K4', 'K5', 'K6', 'K9', 'K10', 'K11', 'K12', 'K13', 'K14', 'G1', 'G2', 'G3', 'G4', 'A+', 'CALLS', 'FADE5', 'KTH'].filter(id => !(L.kalshiStopped || {})[id]), kalshiStopped: L.kalshiStopped || {}, kalshiLab: st(((K.lab || {}).closed || []).filter(x => x.pnl != null)), kalshiMax: L.maxDays || {}, kalshiMaxNow: L.maxNow || null, kalshiMaxRuns: L.maxRuns || [] };
// READY METER (v12.43): the go-live list + the stricter honesty checks, worked out from this file's own record on every run (scripts/ready_lib.mjs).
// Display only (Trade tab); it can never open, size or close a trade, and a failure here must never stop the robot.
try { L.summary.ready = readyMeter(L, now, { risk: RISK, retired: RETIRED, zoneTest: readJSON('data/zone_coins_test.json', null), crowdYears: readJSON('data/crowd_years.json', null) }); } catch (e) { console.log('ready meter failed: ' + e.message); }
L.price = live; L.updated = new Date().toISOString();
// v11.70 (Dec 9): keep WHY a signal was not opened ('skipped', 'late (not opened)', 'finished before open', ...). Before, every value was
// reset to 1 here, so a skipped Zone fill looked "opened" to the one-at-a-time gate above and the record lost the reason.
const seenKeep = Object.keys(L.seen).slice(-2000); L.seen = Object.fromEntries(seenKeep.map(k => [k, L.seen[k]]));
if (L.nextCallSum && L.summary) L.summary.nextCall = L.nextCallSum;
if (L.brkNow && L.summary) L.summary.kalshiBrk = { ...L.brkNow, log: (L.brkLog || []).slice(-8) };
writeJSON(FILE, L);
console.log('robot: balance', L.balance, 'open', L.open.length, 'closed', L.closed.length, '| kalshi', K.balance, 'open', K.open.length, '| signals in history: zone', zoneT.length, 'crowd', crowd.length);
