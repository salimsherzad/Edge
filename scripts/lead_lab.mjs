// LEAD LAB (v12.04, Dec 11, Fable builder, target T3): a self-grading FORWARD TEST of one question:
//   "When Bitcoin jumps on a big exchange in a few seconds, is Kalshi's 15-min price still stale enough to buy?"
// Why this one: every Kalshi idea tested so far lost because Kalshi's price already knew it (data/team.md, Dec 9 playbook).
// A jump that happened seconds ago is the one thing the price might not know yet.
// How it works (read-only, no keys, no orders, PAPER only, SHADOW mode: it never tells the robot to bet):
//  - every second: read the leader price (OKX BTC-USDT; Kraken if OKX is unreachable) and Coinbase BTC-USD.
//  - frozen signals: J<W>-<TH> = the leader moved TH/10000 or more in W seconds; G<TH> = the leader is TH/10000 ahead of Coinbase
//    compared with their usual gap over the last minute (Coinbase has not followed yet).
//  - when one fires (1:00 to 13:00 left, once a minute per signal per window): read Kalshi's real order book that moment and
//    paper-buy the jump's side at the real ask (only 10-90c). The other side's ask is stored too = the control bet.
//  - after the close: grade from Kalshi's own result, fee rounded up per contract. Record per signal per day.
//  - verdict per signal: PROVEN only with 150+ different 15-min windows on 7+ days, +1c or more a bet after fees, up in both halves
//    of the days, ahead of the control and clearly more than luck (t >= 2). Losing signals are marked DROPPED. Nothing proven = NO BET.
//  - v12.05 (Vision's Dec 11 finding): several bets inside ONE window share ONE result, so they are not separate proofs. The record now
//    counts WINDOWS, the luck check treats each window as one unit (cluster t), and every signal also keeps a "first bet of the window
//    only" record (one bet per window = truly separate bets). Days recorded before v12.05 carry no window split: each such day counts as
//    ONE window (the strictest reading), never as many.
// Used by server/run.mjs (1 s loop); state published to data/lead_lab.json on the 'live' branch for the app.
// Past-data test: research/kalshi_lead (numbers copied into TEST below).
// v12.26: RESTING ORDERS. The same moments are also tested as orders that WAIT at the bid (no 1c gap, no taker fee) and count only when
// real trades would have filled them: scripts/rest_lab.mjs (rules), streams MC / MJ / MJx / MG / MGx, same PROVEN bar, same SHADOW mode.
// v12.35: BOOK signals (T3 NEXT 2). Once a minute the lab reads the top of Kalshi's own order book and asks: are many more contracts waiting
// to buy one side than the other? B<L>-<TH> = the buyers waiting within the top L price steps are TH% or more heavier on one side. It
// paper-buys the heavier side at the real ask (the lighter side is the control) and also rests at the bid with / against it (MB / MBx).
// Kalshi keeps no old order books, so this cannot be tested on past data: the live record is the only test. Same PROVEN bar, SHADOW mode.
import { bidFromBook, applyTrade, addOrders, newRow, restVerdict, makerFee, gradeFill, STREAMS, LIVE, RACE, raceId, addRace, raceVerdict, addLink, linkVerdict, cxlId, cancelDue, cancelVerdict, CXLLAT, gtId, gtTag, addGt, gapVerdict, GTALIVE } from './rest_lab.mjs';
import { createCbFeed } from './cb_ws.mjs';
const API = 'https://api.elections.kalshi.com/trade-api/v2';
export const fee = p => Math.ceil(0.07 * p * (1 - p) * 100) / 100;
const r4 = v => +(+v).toFixed(4);
async function gj(u, ms = 2500) { try { const r = await fetch(u, { signal: AbortSignal.timeout(ms) }); if (!r.ok) return null; return await r.json(); } catch (e) { return null; } }

// The frozen signals. Changing a number here = a new signal with a new id (old records stay under the old id).
export const SIGNALS = [];
// Book signals [price steps, percent heavier]. The numbers were set from how OFTEN they happen (each on roughly a quarter to a third of
// the minutes in a live sample on Dec 14), never from results: there were no results to look at.
export const BOOKDEPTH = 10, BOOKSIG = [[1, 60], [3, 33], [10, 15]], MBSIG = 'B3-33'; // MBSIG = the one the resting streams MB / MBx follow
// The past-data test found no jump signal with an edge (all 12 between -0.0c and -2.5c a bet), so only the 4 least bad jumps stay on the
// live test (their real-ask record is the proof either way) next to the 2 gap signals, which past data could not test.
for (const [W, TH] of [[3, 8], [5, 8], [10, 5], [20, 5]]) SIGNALS.push({ id: `J${W}-${TH}`, kind: 'jump', W, TH });
for (const TH of [3, 5]) SIGNALS.push({ id: `G${TH}`, kind: 'gap', TH });
for (const [L, TH] of BOOKSIG) SIGNALS.push({ id: `B${L}-${TH}`, kind: 'book', L, TH });
// Plain labels in dollars (1/10000 of ~$46,500 is about $4.65); state() refreshes them with the live price.
const labelOf = (s, px) => { if (s.kind === 'book') return `Kalshi buyers waiting: one side ${s.TH}%+ heavier (${s.L === 1 ? 'best price' : 'top ' + s.L + ' prices'})`; const usd = Math.round(s.TH * (px || 46500) / 1e4); return s.kind === 'jump' ? `Jump of $${usd}+ in ${s.W} seconds` : `Leader $${usd}+ ahead of Coinbase`; };
// Result of the past-data test (research/kalshi_lead/test.mjs). Filled in by the builder, shown in the app next to the live record.
export const TEST = { markets: 593, days: 12, from: '2026-11-13', to: '2026-12-10', signals: 12, above0: 0, best: -0.0, worst: -2.5, moved: [6, 12],
  note: '593 windows on 12 days (Nov 13 - Dec 10): 0 of 12 jump signals made money after fees (0.0¢ to -2.5¢ a bet). One second after a jump, Kalshi\'s price had already moved 6-12¢. The signal that looked best on the early days lost 2.3¢ a bet on the later days. Betting only the first jump of each window (568 windows re-fetched): 2 of 12 above zero, best +1.0¢, no better than luck.' };

// Pure helpers (also used by the self-test).
export function retBps(buf, now, W) { // buf = [[t, px], ...] oldest first; move over the last W seconds in 1/10000s
  if (!buf.length) return null; const last = buf[buf.length - 1]; if (now - last[0] > 2.5) return null;
  let ref = null; for (let i = buf.length - 1; i >= 0; i--) { if (buf[i][0] <= last[0] - W) { ref = buf[i]; break; } }
  if (!ref || last[0] - ref[0] > W + 2.5) return null; return Math.log(last[1] / ref[1]) * 1e4; }
export function gapBps(lead, cb, now) { // leader vs Coinbase now, minus their median gap over the last 60 s
  if (lead.length < 20 || cb.length < 20) return null; const a = lead[lead.length - 1], b = cb[cb.length - 1]; if (now - a[0] > 2.5 || now - b[0] > 2.5) return null;
  const g = []; let j = 0; for (const [t, p] of lead) { if (t < now - 60 || t > now - 3) continue; while (j + 1 < cb.length && cb[j + 1][0] <= t) j++; if (Math.abs(cb[j][0] - t) <= 2.5) g.push(Math.log(p / cb[j][1]) * 1e4); }
  if (g.length < 15) return null; g.sort((x, y) => x - y); return Math.log(a[1] / b[1]) * 1e4 - g[g.length >> 1]; }
// Book imbalance: contracts waiting to buy YES vs NO within the top L price steps (1c each) of each side's best bid.
// +1 = only YES buyers, -1 = only NO buyers; null when a side is empty or the book is too thin to mean anything (under 200 contracts).
export function bookImb(ob, L) { const o = ob && (ob.orderbook_fp || ob.orderbook) || {};
  const side = A => { let b = null; for (const x of A || []) { const p = +x[0], q = +x[1]; if (q > 0 && (b == null || p > b)) b = p; } if (b == null) return null; let s = 0; for (const x of A) { const p = +x[0], q = +x[1]; if (q > 0 && p > b - L * 0.01 + 1e-6) s += q; } return s; };
  const y = side(o.yes_dollars), n = side(o.no_dollars); if (y == null || n == null || y + n < 200) return null; return r4((y - n) / (y + n)); }
export function askFromBook(ob) { // Kalshi book holds bids only: the YES ask is 1 - best NO bid, the NO ask is 1 - best YES bid
  const o = ob && (ob.orderbook_fp || ob.orderbook) || {}; const best = L => { let m = null; for (const x of L || []) { const p = +x[0], q = +x[1]; if (q > 0 && (m == null || p > m)) m = p; } return m; };
  const yb = best(o.yes_dollars), nb = best(o.no_dollars); return { yes: nb == null ? null : r4(1 - nb), no: yb == null ? null : r4(1 - yb) }; }
export function grade(bet, res) { const win = (bet.d > 0) === (res === 'yes') ? 1 : 0; return { win, pnl: r4(win - bet.p - fee(bet.p)), ctl: bet.po == null ? null : r4((1 - win) - bet.po - fee(bet.po)) }; }
// Day row per signal: {n,w,p,pnl,q,c,cn} over every bet, plus the window split {wn = windows, gs2 = sum of (window pnl)^2,
// gsn = sum of window pnl x window bets, gn2 = sum of (window bets)^2} and the first-bet-of-the-window record {fn,fw,fp,fpnl,fq,fc,fcn}.
// A day saved before v12.05 has no window split: it is read as ONE window (strictest), and it has no first-bet record.
export const MINWIN = 150, MINDAYS = 7;
export function splitOf(r) { return r.wn != null ? r : { ...r, wn: r.n ? 1 : 0, gs2: r.pnl * r.pnl, gsn: r.pnl * r.n, gn2: r.n * r.n }; }
// Add one graded window (all of one signal's bets in it, oldest first) to its day row.
export function addWindow(r, graded) { if (r.wn == null) Object.assign(r, splitOf(r)); let S = 0;
  graded.forEach((g, i) => { r.n++; r.w += g.win; r.p = r4(r.p + g.p); r.pnl = r4(r.pnl + g.pnl); r.q = r4(r.q + g.pnl * g.pnl); if (g.ctl != null) { r.c = r4(r.c + g.ctl); r.cn++; } S += g.pnl;
    if (i === 0) { r.fn = (r.fn || 0) + 1; r.fw = (r.fw || 0) + g.win; r.fp = r4((r.fp || 0) + g.p); r.fpnl = r4((r.fpnl || 0) + g.pnl); r.fq = r4((r.fq || 0) + g.pnl * g.pnl); if (g.ctl != null) { r.fc = r4((r.fc || 0) + g.ctl); r.fcn = (r.fcn || 0) + 1; } } });
  const k = graded.length; if (k) { r.wn++; r.gs2 = r4(r.gs2 + S * S); r.gsn = r4(r.gsn + S * k); r.gn2 += k * k; } return r; }
export const judge = (enough, ev, h, ctl, t) => enough && ev >= 0.01 && h[0] > 0 && h[1] > 0 && ev > ctl && t >= 2 ? 'proven' : enough && (ev <= 0 || ev <= ctl) ? 'dropped' : 'testing';
export function verdict(days) { const ds = Object.keys(days || {}).sort(); const T = { n: 0, w: 0, p: 0, pnl: 0, q: 0, c: 0, cn: 0, wn: 0, gs2: 0, gsn: 0, gn2: 0, fn: 0, fw: 0, fp: 0, fpnl: 0, fq: 0, fc: 0, fcn: 0 }; let old = 0;
  for (const d of ds) { const r = splitOf(days[d]); if (days[d].wn == null && days[d].n) old++; for (const k in T) T[k] += r[k] || 0; }
  const half = ds.length >> 1, H = [[0, 0], [0, 0]], F = [[0, 0], [0, 0]]; ds.forEach((d, i) => { const h = i < half ? 0 : 1; H[h][0] += days[d].n; H[h][1] += days[d].pnl; F[h][0] += days[d].fn || 0; F[h][1] += days[d].fpnl || 0; });
  // Luck check with the WINDOW as the unit: bets inside one window win or lose together, so they must not count as separate proofs.
  const ev = T.n ? T.pnl / T.n : 0, res = Math.max(0, T.gs2 - 2 * ev * T.gsn + ev * ev * T.gn2), se = T.wn > 1 && T.n ? Math.sqrt(T.wn / (T.wn - 1) * res) / T.n : 0, t = se > 0 ? ev / se : 0, ctl = T.cn ? T.c / T.cn : 0;
  const h = H.map(x => x[0] ? x[1] / x[0] : null), enough = T.wn >= MINWIN && ds.length >= MINDAYS;
  // First bet of each window only: one bet per window, so the plain luck check is fair here.
  const fev = T.fn ? T.fpnl / T.fn : 0, fsd = T.fn > 1 ? Math.sqrt(Math.max(0, T.fq / T.fn - fev * fev) * T.fn / (T.fn - 1)) : 0, ft = fsd > 0 ? fev / (fsd / Math.sqrt(T.fn)) : 0, fctl = T.fcn ? T.fc / T.fcn : 0, fh = F.map(x => x[0] ? x[1] / x[0] : null);
  const fdays = ds.filter(d => days[d].fn).length;
  return { n: T.n, wnd: T.wn, days: ds.length, won: T.n ? r4(T.w / T.n) : null, price: T.n ? r4(T.p / T.n) : null, ev: r4(ev), half: h.map(x => x == null ? null : r4(x)), ctl: r4(ctl), t: +t.toFixed(2), status: judge(enough, ev, h, ctl, t), old,
    first: { n: T.fn, days: fdays, won: T.fn ? r4(T.fw / T.fn) : null, price: T.fn ? r4(T.fp / T.fn) : null, ev: r4(fev), half: fh.map(x => x == null ? null : r4(x)), ctl: r4(fctl), t: +ft.toFixed(2), status: judge(T.fn >= MINWIN && fdays >= MINDAYS, fev, fh, fctl, ft) } }; }

// FOLLOW STAGE (v12.66, Dec 17, Fable builder, T3 "switch-over hook"). About 25 tests run side by side here (every signal twice + the resting
// streams), so one of them can pass the PROVEN bar by luck alone. So PROVEN is only the first gate: the moment a test passes it, the lab
// starts a SECOND record for it by itself, from zero, with only the bets made after that moment, plus a paper wallet ($5 a bet). That fresh
// record must pass the same bar again (150+ windows, 7+ days, +1c, both halves up, t >= 2) to be CONFIRMED; if it is at or below zero by
// then it has FAILED and is never called again. A follow record is never restarted or deleted (no second chances by re-rolling).
// Paper only, SHADOW mode: nothing here places an order. Real money stays Salim's call, and only for a CONFIRMED signal.
export const STAKE = 5, TESTS = () => SIGNALS.length * 2 + STREAMS.length;
// kind: 'all' (every bet of a taker signal), 'first' (only the first bet of each window), 'rest' (a resting stream's filled orders)
export const newFollow = (kind, at, now) => ({ since: new Date(now * 1000).toISOString(), t0: Math.round(now), kind, at, days: {}, usd: 0, peak: 0, dd: 0, bets: 0 });
// Start a follow record for every test that is PROVEN right now and has none yet. Returns the ids started.
export function followStart(follow, sigRows, restRows, now) { const out = [];
  for (const r of sigRows || []) { if (follow[r.id]) continue; const k = r.status === 'proven' ? 'all' : r.first && r.first.status === 'proven' ? 'first' : null; if (!k) continue; const x = k === 'all' ? r : r.first;
    follow[r.id] = newFollow(k, { n: x.n, wnd: k === 'all' ? r.wnd : x.n, days: x.days, ev: x.ev, t: x.t }, now); out.push(r.id); }
  for (const r of restRows || []) { if (follow[r.id] || r.status !== 'proven') continue; follow[r.id] = newFollow('rest', { n: r.n, wnd: r.wnd, days: r.days, ev: r.ev, t: r.t }, now); out.push(r.id); }
  return out; }
// Add one settled window's bets (already graded: {win, p, pnl} per contract, oldest first) to a follow record. $5 a bet, whole contracts.
export function followAdd(F, d, graded) { if (!graded.length) return F; const r = F.days[d] || (F.days[d] = { n: 0, w: 0, p: 0, pnl: 0, q: 0, c: 0, cn: 0, wn: 0, gs2: 0, gsn: 0, gn2: 0 }); addWindow(r, graded);
  for (const g of graded) { const k = Math.max(1, Math.floor(STAKE / g.p)); F.usd = +(F.usd + k * g.pnl).toFixed(2); F.bets++; if (F.usd > F.peak) F.peak = F.usd; if (F.peak - F.usd > F.dd) F.dd = +(F.peak - F.usd).toFixed(2); }
  return F; }
export function followVerdict(F) { const v = verdict(F.days), enough = v.wnd >= MINWIN && v.days >= MINDAYS, j = judge(enough, v.ev, v.half, -1, v.t);
  return { n: v.n, wnd: v.wnd, days: v.days, won: v.won, price: v.price, ev: v.ev, half: v.half, t: v.t, status: j === 'proven' ? 'confirmed' : j === 'dropped' ? 'failed' : 'confirming' }; }

// Result of the past-data resting-order test (research/kalshi_lead/maker_test.mjs). Filled in by the builder, shown next to the live record.
export const REST_TEST = { windows: 190, days: 6, orders: 3128, taker: -2.76, bid: 0.95, fills: [-0.57, -1.14], fillRate: [0.85, 0.91], blocks: [[-0.41, -0.81], [-0.23, -1.38], [-0.99, -1.22]],
  note: '190 windows on 6 days (Nov 18 - Dec 12), an order on each side every minute (3,128 orders): 85-91% were filled within the minute and lost 0.6¢ to 1.1¢ a fill, in all three date blocks. Paying the ask at the same moments lost 2.8¢. The bid would be worth +1.0¢ if every order filled, but the ones that fill are more often the losers. So waiting saves about 2¢ a bet and is still not a profit. One lead, found after the fact and not proven: resting only on the side the Kalshi price moved toward in the last minute, +0.7¢ to +1.4¢ a fill, but it lost in one of the three blocks.' };
export function createLead(prev, opts) {
  const S = Object.assign({ started: new Date().toISOString(), stats: {}, pending: [], recent: [], mstats: {}, mpend: [], mstarted: null, rstarted: null, cstarted: null, follow: {}, link: {} }, prev && prev.stats ? { link: prev.lstate || {}, rstarted: prev.rstarted || null, cstarted: prev.cstarted || null, started: prev.started, stats: prev.stats, pending: prev.pending || [], recent: prev.recent || [], mstats: prev.mstats || {}, mpend: prev.mpend || [], mstarted: prev.mstarted || null, follow: prev.fstate || {} } : {});
  if (!S.mstarted) S.mstarted = new Date().toISOString();
  // v13.70 TRUE GAP CHECK (rest_lab.mjs): Coinbase's newest trade from its live stream (cb_ws.mjs), read next to the once-a-second page.
  // Nothing connects until the first tick. It only sorts paper copies of the leader-gap order into two piles; it never feeds a signal or a call.
  S.gstarted = (prev && prev.gstarted) || null; const cbF = (opts && opts.fresh) || createCbFeed();
  // Resting orders left over from before a restart could not be watched while the server was down: they are dropped, never graded.
  S.mpend = S.mpend.filter(o => o.done);
  const raceQ = []; // speed check: orders still to be left 1 s / 3 s after a leader gap (in memory only; lost on a restart, never guessed)
  const mcool = {}; let lastTr = 0, trSeen = 0, feeType = null, feeAt = 0, lastClock = null, mvoid = 0;
  const lead = [], cb = [], cool = {}; let lastSrc = 'OKX', M = null, lastMk = 0, lastGrade = 0, dirty = true, src = 'OKX', okxFails = 0, health = { lead: 0, cb: 0, kalshi: 0, err: '' }, lastFire = null;
  const leaderPx = async () => {
    if (okxFails < 30 || Math.random() < 0.02) { const j = await gj('https://www.okx.com/api/v5/market/ticker?instId=BTC-USDT'); const p = j && j.data && j.data[0] && +j.data[0].last; if (p > 0) { okxFails = 0; src = 'OKX'; return p; } okxFails++; if (okxFails < 30) return null; }
    const k = await gj('https://api.kraken.com/0/public/Ticker?pair=XBTUSD'); const p = k && k.result && k.result.XXBTZUSD && +k.result.XXBTZUSD.c[0]; if (p > 0) { src = 'Kraken'; return p; } return null; };
  const cbPx = async () => { const j = await gj('https://api.exchange.coinbase.com/products/BTC-USD/ticker'); const p = j && +j.price; return p > 0 ? p : null; };
  const day = t => new Date(t * 1000).toISOString().slice(0, 10);
  // v12.80 TIME TO KALSHI: every order-book read is timed (rest_lab.mjs addLink). A failed read or one over 4 s counts as failed.
  const bookRead = async tk => { const t0 = Date.now(), j = await gj(`${API}/markets/${tk}/orderbook?depth=${BOOKDEPTH}`, 4000); try { addLink(S.link, day(t0 / 1000), j ? Date.now() - t0 : null); } catch (e) { } return j; };

  async function market(now) { lastMk = now; const j = await gj(`${API}/markets?series_ticker=KXBTC15M&status=open&limit=5`, 8000); if (!j) return;
    const m = (j.markets || []).filter(x => Date.parse(x.close_time) / 1000 > now).sort((a, b) => Date.parse(a.close_time) - Date.parse(b.close_time))[0]; if (!m) return;
    if (!M || M.ticker !== m.ticker) { M = { ticker: m.ticker, open: Date.parse(m.open_time) / 1000, close: Date.parse(m.close_time) / 1000 }; for (const k in cool) delete cool[k]; for (const k in mcool) delete mcool[k]; lastClock = null; } health.kalshi = now;
    if (feeType == null || now - feeAt > 6 * 3600) { const sj = await gj(`${API}/series/KXBTC15M`, 8000); if (sj && sj.series && sj.series.fee_type) { feeType = sj.series.fee_type; feeAt = now; } } }

  // Resting orders: read the real trades since the last look and mark which orders they would have filled (rules in rest_lab.mjs).
  async function watchTrades(now) { lastTr = now; const live = S.mpend.filter(o => !o.done); if (!live.length) return;
    const tk = live[0].tk, from = Math.min(...live.map(o => o.seen || o.t)), rows = []; let c = '', ok = true;
    for (let p = 0; p < 6; p++) { const j = await gj(`${API}/markets/trades?ticker=${tk}&min_ts=${Math.floor(from)}&limit=1000${c ? '&cursor=' + c : ''}`, 5000); if (!j) { ok = false; break; }
      for (const x of j.trades || []) rows.push({ t: Date.parse(x.created_time) / 1000, taker: x.taker_side, yp: +x.yes_price_dollars, n: +x.count_fp }); c = j.cursor; if (!c || !(j.trades || []).length) break; if (p === 5) ok = false; }
    if (!ok) { // the trade list could not be read in full: an order we cannot watch is dropped (never guessed), once it has been unwatched too long
      for (const o of live) if (now - (o.seen || o.t) > 30) { o.done = 1; o.bad = 1; mvoid++; dirty = true; } S.mpend = S.mpend.filter(o => !o.bad); return; }
    rows.sort((a, b) => a.t - b.t); trSeen = now;
    for (const o of live) { if (o.tk !== tk) { o.bad = 1; mvoid++; continue; } const since = o.seen || o.t; for (const tr of rows) if (tr.t > since) applyTrade(o, tr);
      o.seen = rows.length ? Math.max(since, rows[rows.length - 1].t) : since; if (now > o.until + 4) o.done = 1; } S.mpend = S.mpend.filter(o => !o.bad); }
  async function gradeMaker(now) { const tks = [...new Set(S.mpend.filter(o => o.close + 20 < now).map(o => o.tk))].slice(0, 3);
    for (const tk of tks) { const j = await gj(`${API}/markets/${tk}`, 8000); const res = j && j.market && j.market.result; const mine = S.mpend.filter(o => o.tk === tk);
      if (res !== 'yes' && res !== 'no') { if (mine[0].close + 3600 < now) { S.mpend = S.mpend.filter(o => o.tk !== tk); dirty = true; } continue; }
      const d = day(mine[0].close), mf = makerFee(feeType);
      for (const v of [...new Set(mine.map(o => o.v))]) { const st = S.mstats[v] || (S.mstats[v] = {}); const mineV = mine.filter(o => o.v === v && o.done).sort((x, y) => x.t - y.t), F = S.follow[v];
        if (F && F.kind === 'rest') followAdd(F, d, mineV.filter(o => o.s && o.t >= F.t0).map(o => gradeFill(o, res, mf))); // only orders left after the proof
        addOrders(st[d] || (st[d] = newRow()), mineV, res, mf); if (v.includes('+')) addRace(st[d], mineV); if (v.includes('~')) st[d].cx = (st[d].cx || 0) + mineV.filter(o => o.cx).length; if (v.includes('=')) addGt(st[d], mineV); }
      S.mpend = S.mpend.filter(o => o.tk !== tk); dirty = true; }
    for (const v in S.mstats) { const ds = Object.keys(S.mstats[v]).sort(); while (ds.length > 90) delete S.mstats[v][ds.shift()]; }
    // Follow stage: anything that just passed the PROVEN bar gets its own fresh record from this moment on.
    if (followStart(S.follow, SIGNALS.map(s => ({ id: s.id, ...verdict(S.stats[s.id]) })), restVerdict(S.mstats), now).length) dirty = true; }

  // Speed check (rest_lab.mjs RACE): the late copies of a leader-gap order. The book is read AGAIN at that moment: the order goes to the
  // best bid of then, behind the queue of then. A read that comes more than 2.5 s after its due time is dropped, not guessed.
  async function raceDue() { const now = Date.now() / 1000, due = raceQ.filter(j => j.due <= now); if (!due.length) return; for (const j of due) raceQ.splice(raceQ.indexOf(j), 1);
    const live = due.filter(j => M && j.tk === M.ticker && now - j.due < 2.5 && M.close - now >= 60); if (!live.length) return;
    const book = await bookRead(M.ticker); if (!book) return; const bid = bidFromBook(book), t3 = Date.now() / 1000;
    for (const j of live) { const b = bid[j.side]; if (!b || b.p < 0.1 || b.p > 0.9 || t3 - j.due > 2.5) continue;
      S.mpend.push({ v: raceId(j.v, j.late), tk: j.tk, close: j.close, t: +t3.toFixed(2), until: +(t3 + LIVE).toFixed(2), side: j.side, p: b.p, q0: Math.round(b.q), cum: 0, s: 0, e: 0, lt: +(t3 - j.t0).toFixed(2), mv: r4(b.p - j.p0) }); dirty = true; } }

  async function gradePending(now) { lastGrade = now; const tks = [...new Set(S.pending.filter(b => b.close + 20 < now).map(b => b.tk))].slice(0, 3);
    for (const tk of tks) { const j = await gj(`${API}/markets/${tk}`, 8000); const res = j && j.market && j.market.result; const old = S.pending.find(b => b.tk === tk).close + 3600 < now;
      if (res !== 'yes' && res !== 'no') { if (old) { S.pending = S.pending.filter(b => b.tk !== tk); dirty = true; } continue; } // no result an hour later: dropped, not graded
      const mine = S.pending.filter(x => x.tk === tk).sort((x, y) => x.t - y.t), d = day(mine[0].close);
      for (const v of [...new Set(mine.map(b => b.v))]) { const bets = mine.filter(b => b.v === v), st = S.stats[v] || (S.stats[v] = {}), r = st[d] || (st[d] = { n: 0, w: 0, p: 0, pnl: 0, q: 0, c: 0, cn: 0, wn: 0, gs2: 0, gsn: 0, gn2: 0 });
        const F = S.follow[v]; if (F && F.kind !== 'rest') followAdd(F, d, (F.kind === 'first' ? bets.slice(0, 1) : bets).filter(b => b.t >= F.t0).map(b => ({ ...grade(b, res), p: b.p })));
        addWindow(r, bets.map(b => ({ ...grade(b, res), p: b.p }))); }
      for (const b of mine) { const g = grade(b, res); S.recent.unshift({ v: b.v, t: Math.round(b.t), left: b.left, d: b.d, p: b.p, win: g.win, pnl: g.pnl }); }
      S.recent = S.recent.slice(0, 30); S.pending = S.pending.filter(b => b.tk !== tk); dirty = true; }
    for (const v in S.stats) { const ds = Object.keys(S.stats[v]).sort(); while (ds.length > 90) delete S.stats[v][ds.shift()]; } }

  async function tick() { const now = Date.now() / 1000;
    const [a, b] = await Promise.all([leaderPx(), cbPx()]); const t = Date.now() / 1000; let fr = null; try { fr = cbF.read(GTALIVE); } catch (e) { }
    if (a && src !== lastSrc) { lead.length = 0; lastSrc = src; } // a different exchange quotes a slightly different price: never read that step as a jump
    if (a) { lead.push([t, a]); health.lead = t; } if (b) { cb.push([t, b]); health.cb = t; }
    while (lead.length && lead[0][0] < t - 90) lead.shift(); while (cb.length && cb[0][0] < t - 90) cb.shift();
    if (!M || now >= M.close || now - lastMk > 45) await market(now);
    if ((S.pending.length || S.mpend.length) && now - lastGrade > 20) { await gradePending(now); await gradeMaker(now); }
    if (raceQ.length) await raceDue();
    // v13.64 CANCEL CHECK (rest_lab.mjs): a '~C' copy stops taking fills CXLLAT seconds after the leader has turned against it.
    if (a) for (const o of S.mpend) if (o.ref && o.rsrc === src && !o.cx && !o.done && t < o.until && cancelDue(o, a)) { o.cx = 1; o.until = +Math.min(o.until, t + CXLLAT).toFixed(2); dirty = true; }
    if (S.mpend.some(o => !o.done) && now - lastTr > 4) await watchTrades(now);
    if (!M || !a) return; const left = M.close - t; if (left < 60 || left > 780) return;
    const fired = []; const g = gapBps(lead, cb, t);
    for (const s of SIGNALS) { if (s.kind === 'book') continue; if (cool[s.id] && t - cool[s.id] < 60) continue; const x = s.kind === 'jump' ? retBps(lead, t, s.W) : g; if (x == null || Math.abs(x) < s.TH) continue; cool[s.id] = t; fired.push({ s, d: x > 0 ? 1 : -1 }); }
    // Resting-order clock: once every minute of the window (2:00 or more left, so the order's 60 seconds end before the last minute).
    const canRest = left >= 60 + LIVE, minute = Math.floor(left / 60), clock = canRest && minute !== lastClock;
    if (!fired.length && !clock) return;
    const book = await bookRead(M.ticker), ask = askFromBook(book), bid = bidFromBook(book); const t2 = Date.now() / 1000;
    // Book signals are read on the minute clock only (one look a minute, 2:00 or more left), from the same book the bets are priced on.
    if (clock && book) for (const s of SIGNALS) { if (s.kind !== 'book') continue; const x = bookImb(book, s.L); if (x == null || Math.abs(x) * 100 < s.TH) continue; fired.push({ s, d: x > 0 ? 1 : -1 }); }
    if (canRest && book) { const post = (v, side) => { const b = bid[side]; if (!b || b.p < 0.1 || b.p > 0.9) return null; const o = { v, tk: M.ticker, close: M.close, t: +t2.toFixed(2), until: +(t2 + LIVE).toFixed(2), side, p: b.p, q0: Math.round(b.q), cum: 0, s: 0, e: 0 }; S.mpend.push(o); dirty = true; return o; };
      if (clock) { lastClock = minute; post('MC', 'yes'); post('MC', 'no'); }
      for (const [kind, id] of [['jump', 'MJ'], ['gap', 'MG'], ['book', 'MB']]) { const f = fired.find(x => x.s.kind === kind && (kind !== 'book' || x.s.id === MBSIG)); if (!f || (kind !== 'book' && mcool[id] && t - mcool[id] < 60)) continue; /* book: the minute clock already limits it to one a minute */ mcool[id] = t; const made = [post(id, f.d > 0 ? 'yes' : 'no'), post(id + 'x', f.d > 0 ? 'no' : 'yes')];
        // Speed check: the same gap moment as an on-time copy ('+0') and as new orders about 1 s and 3 s later (raceDue reads the book again).
        if (kind === 'gap') for (const o of made) if (o) { if (!S.rstarted) S.rstarted = new Date().toISOString(); S.mpend.push({ ...o, v: raceId(o.v, 0), lt: 0, mv: 0 }); for (const late of RACE) if (late) raceQ.push({ due: t2 + late, late, v: o.v, side: o.side, tk: o.tk, close: o.close, t0: t2, p0: o.p });
          if (!S.cstarted) S.cstarted = new Date().toISOString(); S.mpend.push({ ...o, v: cxlId(o.v), ref: a, rsrc: src });
          const part = fr && b ? gtTag(f.d, g, b, fr.p) : null; if (part) { if (!S.gstarted) S.gstarted = new Date().toISOString(); S.mpend.push({ ...o, v: gtId(o.v, part), lg: r4(Math.abs(Math.log(b / fr.p)) * 1e4), ag: +Math.min(99, fr.age).toFixed(2) }); } } } // v13.64 cancel check: the same order once more, cancelled when the leader turns (ref = the leader's price now)
      if (S.mpend.length > 1500) S.mpend = S.mpend.slice(-1500); }
    for (const f of fired) { const p = f.d > 0 ? ask.yes : ask.no, po = f.d > 0 ? ask.no : ask.yes; if (p == null || p < 0.1 || p > 0.9) continue;
      const first = !S.pending.some(b => b.tk === M.ticker && b.v === f.s.id); S.pending.push({ v: f.s.id, tk: M.ticker, close: M.close, t: +t2.toFixed(1), left: Math.round(M.close - t2), d: f.d, p, po }); lastFire = { v: f.s.id, d: f.d, p, t: t2, first }; dirty = true; }
    if (S.pending.length > 3000) S.pending = S.pending.slice(-3000); }

  function restState(now) { const rows = restVerdict(S.mstats), proven = rows.filter(r => r.status === 'proven'), mc = rows[0], posted = rows.reduce((a, r) => a + r.posted, 0);
    return { started: S.mstarted, rows, feeType, makerFee: /maker/i.test(feeType || '') ? 'yes' : 'none', live: LIVE, waiting: S.mpend.length, dropped: mvoid, tradesAgo: trSeen ? Math.round(now - trSeen) : null, test: REST_TEST,
      verdict: proven.length ? `${proven.length} resting stream${proven.length > 1 ? 's' : ''} proven on fresh fills (best ${proven.sort((x, y) => y.ev - x.ev)[0].label}: ${(proven[0].ev * 100).toFixed(1)}c a fill).` : mc.n ? `No proven edge yet: ${posted} orders rested, the every-minute stream filled ${Math.round(mc.fill * 100)}% and made ${(mc.ev * 100).toFixed(1)}c a fill (${mc.wnd} windows).` : 'No graded resting orders yet.' }; }
  function state() { const now = Date.now() / 1000; const px = lead.length ? lead[lead.length - 1][1] : 0; const rows = SIGNALS.map(s => ({ id: s.id, label: labelOf(s, px), ...verdict(S.stats[s.id]) })).sort((x, y) => (y.status === 'proven') - (x.status === 'proven') || y.n - x.n);
    // A signal counts as proven when its every-bet record passes, or when only its first-bet-of-the-window record passes (then only first bets are called).
    const provenAll = rows.filter(r => r.status === 'proven'), provenFirst = rows.filter(r => r.status !== 'proven' && r.first.status === 'proven');
    const proven = [...provenAll.map(r => ({ id: r.id, label: r.label, ev: r.ev, n: r.n })), ...provenFirst.map(r => ({ id: r.id, label: r.label + ' (first bet of the window)', ev: r.first.ev, n: r.first.n }))].sort((x, y) => y.ev - x.ev);
    const all = rows.reduce((a, r) => (a.n += r.n, a.pnl += r.ev * r.n, a.c += r.ctl * r.n, a), { n: 0, pnl: 0, c: 0 });
    // Windows with at least one bet by any signal (a window is shared by all signals): the most windows any one signal has seen.
    const wnd = rows.reduce((m, r) => Math.max(m, r.wnd), 0);
    // Follow stage rows + the call. A signal whose second record FAILED is never called; a followed resting stream calls while its order waits.
    const restRows = restVerdict(S.mstats), labels = Object.fromEntries([...rows.map(r => [r.id, r.label]), ...restRows.map(r => [r.id, r.label + ' (order waiting at the bid)'])]), nowSt = Object.fromEntries([...rows.map(r => [r.id, r.status === 'proven' || r.first.status === 'proven' ? 'proven' : r.status]), ...restRows.map(r => [r.id, r.status])]);
    const frows = Object.entries(S.follow).map(([id, F]) => ({ id, label: (labels[id] || id) + (F.kind === 'first' ? ' (first bet of the window)' : ''), kind: F.kind, since: F.since, at: F.at, ...followVerdict(F), usd: F.usd, dd: F.dd, bets: F.bets, first: nowSt[id] || null })).sort((x, y) => x.since < y.since ? -1 : 1);
    const failed = id => (frows.find(f => f.id === id) || {}).status === 'failed';
    const liveT = lastFire && now - lastFire.t < 20 && !failed(lastFire.v) && (provenAll.some(r => r.id === lastFire.v) || (lastFire.first && provenFirst.some(r => r.id === lastFire.v))) ? lastFire : null;
    const ro = liveT ? null : S.mpend.filter(o => !o.done && now < o.until && S.follow[o.v] && S.follow[o.v].kind === 'rest' && !failed(o.v)).sort((x, y) => y.t - x.t)[0];
    const live = liveT || (ro ? { d: ro.side === 'yes' ? 1 : -1, p: ro.p, v: ro.v, rest: 1, until: Math.round(ro.until) } : null);
    return { updated: new Date().toISOString(), mode: 'shadow', started: S.started, leader: src, signals: rows, all: { n: all.n, wnd, ev: all.n ? r4(all.pnl / all.n) : 0, ctl: all.n ? r4(all.c / all.n) : 0 }, need: { wnd: MINWIN, days: MINDAYS },
      call: live ? { bet: live.d > 0 ? 'UP' : 'DOWN', p: live.p, v: live.v, ...(live.rest ? { rest: 1, until: live.until } : {}) } : { bet: 'NO BET', why: proven.length || frows.some(f => f.status !== 'failed') ? 'No proven signal is firing right now.' : 'No signal has proven an edge yet.' },
      follow: { rows: frows, stake: STAKE, tests: TESTS(), need: { wnd: MINWIN, days: MINDAYS } }, fstate: S.follow,
      verdict: proven.length ? `${proven.length} signal${proven.length > 1 ? 's' : ''} proven on fresh bets (best ${proven[0].label}: ${(proven[0].ev * 100).toFixed(1)}c a bet on ${proven[0].n}).` : all.n ? `No proven edge yet: ${all.n} paper bets in ${wnd} windows, ${(all.pnl / all.n * 100).toFixed(1)}c a bet after fees. Bets in one window share one result, so windows are what count (${MINWIN}+ needed).` : 'No graded paper bets yet.',
      window: M ? { ticker: M.ticker, close: M.close } : null, waiting: S.pending.length, test: TEST, rest: restState(now), race: raceVerdict(S.mstats, S.rstarted), link: linkVerdict(S.link, raceVerdict(S.mstats, S.rstarted)), cancel: cancelVerdict(S.mstats, S.cstarted), cstarted: S.cstarted, gap: gapVerdict(S.mstats, S.gstarted, cbF.status()), gstarted: S.gstarted, lstate: S.link, rstarted: S.rstarted, mstats: S.mstats, mpend: S.mpend, mstarted: S.mstarted, health: { leaderAgo: health.lead ? Math.round(now - health.lead) : null, coinbaseAgo: health.cb ? Math.round(now - health.cb) : null },
      stats: S.stats, pending: S.pending, recent: S.recent }; }
  // v13.00: the 1-hour lab (scripts/lead_hour.mjs) reads the same 1-second prices: newest leader-vs-Coinbase gap + the Coinbase price. Read-only.
  const feed = () => { const t = Date.now() / 1000; return { t: lead.length ? lead[lead.length - 1][0] : 0, gap: gapBps(lead, cb, t), px: cb.length ? cb[cb.length - 1][1] : null, src }; };
  return { tick, state, feed, get dirty() { return dirty; }, clean() { dirty = false; } };
}

// Run by hand: node scripts/lead_lab.mjs [seconds]  (watches for that long, prints what fired; saves nothing)
if (process.argv[1] && process.argv[1].endsWith('lead_lab.mjs')) { const secs = +(process.argv[2] || 60), L = createLead(null), end = Date.now() + secs * 1000;
  while (Date.now() < end) { const t0 = Date.now(); await L.tick(); await new Promise(r => setTimeout(r, Math.max(100, 1000 - (Date.now() - t0)))); }
  const st = L.state(); console.log(JSON.stringify({ leader: st.leader, window: st.window, call: st.call, verdict: st.verdict, waiting: st.waiting, graded: st.signals.filter(r => r.n), recent: st.recent.slice(0, 5), pending: st.pending.slice(-5), health: st.health, rest: { ...st.rest, rows: st.rest.rows.filter(r => r.posted), test: undefined }, resting: st.mpend.slice(-8) }, null, 1));
  if (process.argv[3]) (await import('node:fs')).writeFileSync(process.argv[3], JSON.stringify(st)); }
