// OUR CALL FOR EVERY COIN (v13.28, Dec 25, Salim live: "predict the NEXT 15 minutes and the open round, and not only for Bitcoin").
// Until now the before-the-round call (engine.js nextCall: how far this round moved against its normal size, RSI, buyers' / sellers' zones,
// with the 15-minute and 1-hour trend, structure and volume pressure as confluences) ran for Bitcoin only, inside the robot. This runs the
// SAME rule on each coin's OWN Coinbase candles (free, no key) for all nine coins Kalshi lists a 15-minute market for:
//   - an early look at the next round about once a minute (display only, never graded),
//   - the call FROZEN at 1:00 left (the only one that counts),
//   - that frozen call shown as "this round" while the round runs,
//   - every frozen call graded against KALSHI'S OWN RESULT of that round (yes = UP), with a record per coin and per grade.
// Runs on the always-on server (server/run.mjs) and rides inside data/kalshi_flow.json ('board.nx') on the 'live' branch.
// Read only: no orders, no keys, no bet / size / signal rule touched. A call before the round opens is a LEAN (past test in
// research/next_all/test.mjs -> data/next_all_test.json), and the board says so.
import { createRequire } from 'node:module';
import { LIST, windowTag } from './kalshi15_board.mjs';
const E = createRequire(import.meta.url)('../engine.js');
const API = 'https://api.elections.kalshi.com/trade-api/v2', sleep = ms => new Promise(r => setTimeout(r, ms));
export const COINS = LIST.filter(x => x.cat === 'crypto');
export const FREEZE_FROM = 75, FREEZE_TO = 5, QUIET = 600; // frozen between 1:15 and 0:05 left; no call when the coin has not traded for 10 minutes
const r2 = v => +(+v).toFixed(2);
// MARKET-WIDE RUN (v13.37, Dec 26; past price test research/next_all/run_test.mjs -> data/next_run_test.json). A coin is in a run when the round
// now ending and the two rounds before it all went the same way; a market run = at least 7 of the 9 coins in a run the same way.
export const RUN_LEN = 3, RUN_COINS = 7, runFee = p => Math.ceil(0.07 * p * (1 - p) * 100 - 1e-9) / 100;
export const runDir = (mvNow, prev) => { const d = Math.sign(mvNow || 0); if (!d || !Array.isArray(prev) || prev.length < RUN_LEN - 1) return 0; return prev.slice(-(RUN_LEN - 1)).every(b => Math.sign(b.c - b.o) === d) ? d : 0; };
export const marketRun = dirs => { const u = dirs.filter(x => x > 0).length, dn = dirs.filter(x => x < 0).length, n = Math.max(u, dn); return { d: n >= RUN_COINS ? (u > dn ? 1 : -1) : 0, n, side: u > dn ? 1 : dn > u ? -1 : 0 }; };
// One coin, one moment. c15 / c60 / c1 = candles { t, o, h, l, c, v } oldest first (only the ones known at nowS are used).
// Returns the call for the round that starts at the next quarter hour, or null (too little data, or the coin is quiet).
export function callOf(c15, c60, c1, nowS) { const w0 = Math.floor(nowS / 900) * 900, m = (c1 || []).filter(b => b.t <= nowS); if (!m.length) return null;
  const lastB = m.at(-1); if (nowS - lastB.t > QUIET) return null; const px = lastB.c;
  const inR = m.find(b => b.t >= w0), before = m.filter(b => b.t < w0).at(-1), open = inR ? inR.o : before ? before.c : null; if (!(px > 0) || !(open > 0)) return null; // no trade yet this round: it opened where the last trade was
  let R = null; try { R = E.nextCall(c15.slice(-300), c60.slice(-300), m.slice(-150), px, open, nowS); } catch (e) { R = null; } if (!R || !R.d) return null;
  return { w: w0 + 900, d: R.d, g: R.gr, mv: r2(R.mv), rsi: Math.round(R.rsi), st15: R.st15 || 0, st60: R.st60 || 0, str: R.str || 0, vp: r2(R.vp), zone: R.zone || 0 }; }
const newCoin = () => ({ rec: { n: 0, w: 0, A: [0, 0], B: [0, 0], C: [0, 0] }, last: '', pre: null, next: null, pend: [] });
// grade one frozen call with Kalshi's result (up = true / false) into a coin's record
export function addResult(C, call, up) { const hit = (up ? 1 : -1) === call.d ? 1 : 0, R = C.rec; R.n++; R.w += hit; const g = R[call.g] || (R[call.g] = [0, 0]); g[0]++; g[1] += hit; C.last = (C.last + (hit ? 'w' : 'l')).slice(-12); return hit; }
export function createNextAll(opt = {}) {
  const nowF = opt.now || (() => Date.now()), prev = opt.prev && opt.prev.coins ? opt.prev : null;
  const get = opt.get || (async u => { for (let a = 0; a < 2; a++) { try { const r = await fetch(u, { signal: AbortSignal.timeout(8000) }); if (r.ok) return await r.json(); if (r.status === 404) return null; } catch (e) { } await sleep(1500); } return null; });
  const getC = opt.getC || (async (k, gran) => { try { const r = await fetch(`https://api.exchange.coinbase.com/products/${k}-USD/candles?granularity=${gran}&t=${Date.now()}`, { signal: AbortSignal.timeout(7000), headers: { 'user-agent': 'edge-robot', 'cache-control': 'no-cache' } }); if (!r.ok) return null;
      const j = await r.json(); if (!Array.isArray(j) || j.length < 30) return null; return j.map(x => ({ t: x[0], l: x[1], h: x[2], o: x[3], c: x[4], v: x[5] })).sort((a, b) => a.t - b.t); } catch (e) { return null; } });
  const gap = opt.gap == null ? 120 : opt.gap, S = { since: (prev && prev.since) || new Date(nowF()).toISOString().slice(0, 10), coins: {} }, cache = {};
  for (const x of COINS) { const C = newCoin(), P = prev && prev.coins[x.k]; // a restart keeps the record, the open calls and the calls still waiting for Kalshi's result
    if (P && P.rec && P.rec.n >= 0) { C.rec = { n: P.rec.n || 0, w: P.rec.w || 0, A: P.rec.A || [0, 0], B: P.rec.B || [0, 0], C: P.rec.C || [0, 0] }; C.last = String(P.last || '').slice(-12); C.pre = P.pre || null; C.next = P.next || null; C.pend = Array.isArray(P.pend) ? P.pend.filter(p => p && p.w && p.d && p.g).slice(-4) : []; }
    S.coins[x.k] = C; }
  // market run (v13.37): S.run = the state of the round that is running ({ w, d, n }); S.runRec = live paper record of the tested group (grade A reverse
  // call on a coin in a market run): n / w = calls and hits, bets / cents = the ones with Kalshi's real price for our side read 60-150 s into the round
  // (+ fee, per $1 contract), rounds = different rounds, miss = no price read in time. A record only: nothing bets on it.
  const PR = prev && prev.runRec; S.run = (prev && prev.run && prev.run.w) ? { w: prev.run.w, d: prev.run.d || 0, n: prev.run.n || 0 } : null;
  S.runRec = { n: +(PR && PR.n) || 0, w: +(PR && PR.w) || 0, bets: +(PR && PR.bets) || 0, cents: +(PR && PR.cents) || 0, rounds: +(PR && PR.rounds) || 0, miss: +(PR && PR.miss) || 0, lastW: +(PR && PR.lastW) || 0, since: (PR && PR.since) || new Date(nowF()).toISOString().slice(0, 10) };
  let dirty = false, lastLook = 0, at = 0, lost = (prev && prev.lost) || 0;
  function roll(now) { const w0 = Math.floor(now / 900) * 900; let moved = false;
    for (const x of COINS) { const C = S.coins[x.k];
      if (C.next && C.next.w <= w0) { if (C.next.f && C.next.w === w0) { C.pre = C.next; moved = true; if (!C.pend.some(p => p.w === w0)) C.pend.push({ w: w0, d: C.next.d, g: C.next.g }); } C.next = null; dirty = true; } // only a FROZEN call becomes this round's call and is graded
      if (C.pre && C.pre.w !== w0) { C.pre = null; dirty = true; } }
    if (moved) { const pres = COINS.map(x => S.coins[x.k].pre).filter(c => c && c.w === w0), m = pres.length === COINS.length ? marketRun(pres.map(c => c.rd || 0)) : { d: 0, n: 0 }; S.run = { w: w0, d: m.d, n: m.n }; // all nine coins must have a frozen call, as in the past test
      if (m.d) for (const x of COINS) { const C = S.coins[x.k], c = C.pre, p = C.pend.find(q => q.w === w0); if (c && p && c.w === w0 && c.g === 'A' && c.rd === m.d && Math.sign(c.mv) === m.d && c.d === -m.d) p.run = 1; } }
    if (S.run && S.run.w !== w0) { S.run = null; dirty = true; } }
  // Kalshi's real price for our side of the tagged calls, once, 60-150 s into the round (the past test paid the price at the end of the first minute)
  async function priceRun(now) { const due = []; for (const x of COINS) for (const p of S.coins[x.k].pend) if (p.run === 1 && p.price == null && now >= p.w + 60 && now <= p.w + 150 && now - (p.pt || 0) > 20) due.push([x, p]); if (!due.length) return;
    const names = []; for (const [x, p] of due) { p.pt = now; const W = windowTag(p.w * 1000 + 1000); for (const e of ['00', '15', '30', '45']) names.push(`${x.s}-${W.ev}-${e}`); }
    const j = await get(`${API}/markets?limit=200&tickers=${names.slice(0, 180).join(',')}`);
    for (const y of (j && j.markets) || []) { const cl = Math.round(Date.parse(y.close_time) / 1000), hit = due.find(([x, p]) => p.price == null && String(y.ticker).startsWith(x.s + '-') && cl === p.w + 900); if (!hit) continue;
      const ask = +y.yes_ask_dollars, bid = +y.yes_bid_dollars; if (!(ask > 0.02 && ask < 0.98 && bid > 0.02 && bid < 0.98 && ask >= bid)) continue; hit[1].price = r2(hit[1].d > 0 ? ask : 1 - bid); dirty = true; } }
  function addRun(p, hit) { const R = S.runRec; R.n++; R.w += hit; if (p.w !== R.lastW) { R.rounds++; R.lastW = p.w; } if (p.price > 0) { R.bets++; R.cents = r2(R.cents + (hit - p.price - runFee(p.price)) * 100); } else R.miss++; }
  async function look(now) { const w0 = Math.floor(now / 900) * 900, left = w0 + 900 - now, fz = left <= FREEZE_FROM && left >= FREEZE_TO;
    const open = COINS.filter(x => !(S.coins[x.k].next && S.coins[x.k].next.f && S.coins[x.k].next.w === w0 + 900)); if (!open.length) return;
    if (!(now - lastLook >= 55 || (fz && now - lastLook >= 8))) return; lastLook = now;
    for (const x of open) { const K = (cache[x.k] ||= {}), C = S.coins[x.k];
      if (!K.c15 || K.w15 !== w0) { const c = await getC(x.k, 900); if (c && c.some(b => b.t === w0 - 900)) { K.c15 = c; K.w15 = w0; } else if (c && !K.c15) K.c15 = c; if (gap) await sleep(gap); } // the last finished 15-minute candle must be in before the cache is kept for the round
      if (!K.c60 || now - K.t60 > 600) { const c = await getC(x.k, 3600); if (c) { K.c60 = c; K.t60 = now; } if (gap) await sleep(gap); }
      const c1 = await getC(x.k, 60); if (gap) await sleep(gap); const t = nowF() / 1000; if (Math.floor(t / 900) * 900 !== w0) return; // the round ended while reading: stop, never file a call late
      const R = c1 && K.c15 && K.c60 ? callOf(K.c15, K.c60, c1, t) : null; if (R && K.w15 === w0) { const pv = K.c15.filter(b => b.t === w0 - 1800 || b.t === w0 - 900); R.rd = pv.length === 2 ? runDir(R.mv, pv) : 0; } const l2 = w0 + 900 - t, fz2 = l2 <= FREEZE_FROM && l2 >= FREEZE_TO;
      if (!R) { if (C.next && !C.next.f && t - (C.next.t || 0) > 300) { C.next = null; dirty = true; } continue; }
      C.next = { ...R, f: fz2 ? 1 : 0, t: Math.round(t) }; dirty = true; }
    at = Math.round(nowF() / 1000); }
  async function grade(now) { const due = []; for (const x of COINS) for (const p of S.coins[x.k].pend) if (now > p.w + 990 && now - (p.tried || 0) > 60) due.push([x, p]); if (!due.length) return;
    const names = []; for (const [x, p] of due) { p.tried = now; const W = windowTag(p.w * 1000 + 1000); for (const e of ['00', '15', '30', '45']) names.push(`${x.s}-${W.ev}-${e}`); }
    const j = await get(`${API}/markets?limit=200&tickers=${names.slice(0, 180).join(',')}`);
    for (const y of (j && j.markets) || []) { if (y.result !== 'yes' && y.result !== 'no') continue; const cl = Math.round(Date.parse(y.close_time) / 1000);
      const hit = due.find(([x, p]) => !p.done && String(y.ticker).startsWith(x.s + '-') && cl === p.w + 900); if (!hit) continue; const won = addResult(S.coins[hit[0].k], hit[1], y.result === 'yes'); if (hit[1].run === 1) addRun(hit[1], won); hit[1].done = 1; dirty = true; }
    for (const x of COINS) { const C = S.coins[x.k], n0 = C.pend.length; C.pend = C.pend.filter(p => !p.done && now <= p.w + 900 + 2700); const gone = n0 - C.pend.length - due.filter(([y, p]) => y === x && p.done).length; if (gone > 0) { lost += gone; dirty = true; } } } // no result from Kalshi in 45 minutes: dropped and counted as lost, never guessed
  let busy = false; // one tick at a time (the server gives up waiting after 90 s; a slow read must not run next to a new one)
  async function tick(nowMs) { if (busy) return; busy = true; try { const now = (nowMs == null ? nowF() : nowMs) / 1000; roll(now); try { await priceRun(now); } catch (e) { } try { await look(now); } catch (e) { } roll(nowF() / 1000); try { await priceRun(nowF() / 1000); } catch (e) { } try { await grade(nowF() / 1000); } catch (e) { } } finally { busy = false; } }
  const slim = c => c ? { w: c.w, d: c.d, g: c.g, mv: c.mv, rsi: c.rsi, st15: c.st15, st60: c.st60, str: c.str, vp: c.vp, zone: c.zone, rd: c.rd || 0, f: c.f, t: c.t } : null;
  return { tick, get dirty() { return dirty; }, clean() { dirty = false; },
    state() { return JSON.parse(JSON.stringify({ t: at, since: S.since, lost, run: S.run, runRec: S.runRec, coins: Object.fromEntries(COINS.map(x => { const C = S.coins[x.k]; return [x.k, { rec: C.rec, last: C.last, pre: slim(C.pre), next: slim(C.next), pend: C.pend.map(p => ({ w: p.w, d: p.d, g: p.g, ...(p.run ? { run: p.run } : {}), ...(p.price > 0 ? { price: p.price } : {}) })) }]; })) })); } }; } // a copy: later grades never change a state already handed out
// One look by hand: node scripts/next_all.mjs  (prints every coin's call for the next round; changes nothing)
const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop());
if (isMain) { const N = createNextAll({}); await N.tick(); const s = N.state(); for (const x of COINS) { const c = s.coins[x.k].next; console.log(x.k.padEnd(5), c ? (c.d > 0 ? 'UP  ' : 'DOWN') + ' grade ' + c.g + ' move ' + c.mv + 'x RSI ' + c.rsi + (c.f ? ' (frozen)' : ' (early look)') : 'no call (too little data or no trades)'); } }
