// LEADER-GAP ORDER, THREE WAYS TO RUN IT (v13.64, Dec 31, Fable builder, target T3 "MG variants: past test first").
// Why: the only live lead on Kalshi's 15-minute Bitcoin market is stream MG of the lead lab: an order WAITING at the bid on the side
// the leading exchange points to (leader ahead of Coinbase). Its live record keeps shrinking (+1.9c a fill overall, +1.1c since it was
// first "proven", second half below zero). A waiting order's enemy is the bad fill: it is filled most easily right before the price
// drops. This file tests, on real past trades, the three plain ways to avoid bad fills:
//   L20 = the order waits 20 seconds, not 60 (old news = worse fills);
//   C3  = the order is cancelled when the leader has moved 3/10000 or more AGAINST it since it was left (1 second to cancel);
//   G5  = only bigger gaps (leader 5/10000 or more ahead, not 3).
//   MG  = the live rule replayed the same way (60 seconds, gap of 3/10000), so the three are measured against the same thing.
// EVERYTHING BELOW WAS FIXED ON DEC 31 BEFORE THE FIRST RESULT. Changing a number = a new id (old records stay under the old id).
//  Data: OKX BTC-USDT 1-second prices (public candle history) = the leader, the same exchange the live lab reads;
//   Coinbase BTC-USD: the last trade of every second (public trade list, read page by page); every public Kalshi trade around each gap
//   moment of every KXBTC15M window of the day. No keys, read only, PAPER only, SHADOW: scripts/robot.mjs and the lead lab never read this.
//  Gap (as scripts/lead_lab.mjs gapBps): leader / Coinbase now, minus the middle value of the same over the 60 seconds before
//   (up to 3 seconds ago). Looked at every second from 2:00 into the window to 2:00 left, at most one order a minute per row.
//  Order: at the bid on the side the leader points to (bid = the LOWEST price sellers got in the last 3 seconds; only 10-90c and a
//   1-5c gap between bid and ask), behind 7,000 contracts (the live lab's average queue), counted only when real trades would have
//   filled it (scripts/rest_lab.mjs strict rule), held to the close, no fee (Kalshi's maker fee on this series is 0 today).
//   "x" = the same order on the OTHER side at the same moment (the control).
//  PAST TEST: Dec 19-30 2026, every window (three blocks of four days). These are the days AFTER MG was picked (it passed its first
//   bar on Dec 19 00:45 UTC), so MG's own first-week luck is not in them.
//   PASS = 300+ fills in 150+ windows, +1.0c or more a fill, above zero in all 3 blocks, ahead of its control, and more than luck
//   (t >= 2 with every window counted once, because fills inside one window share one result).
//   Next to it for L20 and C3: the same orders as MG, so "per order, better or worse than MG" is counted window by window (unfilled = 0).
//  NEW DAYS (from Dec 31 2026): fetch.mjs + test.mjs add a day's windows to every row when they are run (not in the nightly job: the
//   data takes about 8 minutes a day). CONFIRMED = passed the past test AND, on new days only: 150+ windows on 7+ days, +1.0c or more,
//   both halves of the days above zero, ahead of its control, t >= 2. A row that failed the past test stays DROPPED whatever new days say.
// RESULT (Dec 31, first and only run): 0 of 4 passed, and the replay could NOT rebuild the live stream: 323 orders where the live lab left
//   1,242 on the same days (the live lab reads Coinbase through a web cache about 1 second behind, so its "gap" fires far more often than
//   the true same-second gap). So the forward test of the one version that was ahead of the plain order (C3, cancel) runs where the book
//   and the queue are real: scripts/rest_lab.mjs CANCEL CHECK inside the live lead lab.
import { applyTrade } from './rest_lab.mjs';
import { acc, addWindow, merge, round, fin, bySecond, quote, rowOf, r4 } from './spot_flow_lib.mjs';
export { rowOf, fin, merge, acc };
export const VARS = [
  { id: 'MG', th: 3, life: 60, cancel: 0, label: 'Live rule: order waits 60 seconds' },
  { id: 'L20', th: 3, life: 20, cancel: 0, label: 'Order waits only 20 seconds' },
  { id: 'C3', th: 3, life: 60, cancel: 3, label: 'Order cancelled when the leader turns against it' },
  { id: 'G5', th: 5, life: 60, cancel: 0, label: 'Only bigger gaps' }];
export const PAIRED = ['L20', 'C3']; // same moments as MG: compared with MG order by order
export const FROM_S = 120, TO_S = 780, GAP_S = 60, MED_S = 60, MED_SKIP = 3, QUEUE = 7000, PMIN = 0.10, PMAX = 0.90, EPS = 1e-6;
export const PAST_DAYS = ['2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30'];
export const FRESH_FROM = '2026-12-31';
export const BAR = { n: 300, wnd: 150, ev: 0.01, t: 2, freshWnd: 150, freshDays: 7 };
export const key = (id, x) => id + '|M' + (x ? 'x' : '');

// [[second of the UTC day, price], ...] (seconds that had a trade) -> price at every second, carried forward.
export function fillSeconds(pairs, first) { const a = new Float64Array(86400); for (const [s, p] of pairs) if (s >= 0 && s < 86400) a[s] = p; if (!a[0] && first) a[0] = first; for (let i = 1; i < 86400; i++) if (!a[i]) a[i] = a[i - 1]; return a; }
// lead / cb = price at every second of one UTC day (index = second of the day). o = the window's opening second of that day.
// Returns the gap moments per threshold: { 3: [{ s, d, g }], 5: [...] } or null when prices are missing.
export function gapAt(lead, cb, e) { // decision at the start of second e: the newest finished second is e - 1
  const a = lead[e - 1], b = cb[e - 1]; if (!(a > 0) || !(b > 0)) return null; const g = [];
  for (let k = e - 1 - MED_S; k <= e - 1 - MED_SKIP; k++) { if (k < 0 || !(lead[k] > 0) || !(cb[k] > 0)) continue; g.push(Math.log(lead[k] / cb[k]) * 1e4); }
  if (g.length < 15) return null; g.sort((x, y) => x - y); return Math.log(a / b) * 1e4 - g[g.length >> 1]; }
export function fires(lead, cb, o) { const out = {}, ths = [...new Set(VARS.map(v => v.th))], last = {}; for (const th of ths) { out[th] = []; last[th] = -999; }
  for (let s = FROM_S; s <= TO_S; s++) { const e = o + s; if (e < 61 || e + 61 >= 86400) continue; const g = gapAt(lead, cb, e); if (g == null) continue;
    for (const th of ths) { if (Math.abs(g) < th || s - last[th] < GAP_S) continue; last[th] = s; out[th].push({ s, d: g > 0 ? 1 : -1, g: r4(g) }); } }
  return out; }
// The seconds of Kalshi trades a window's test needs: 3 before each moment (the quote) to the end of the longest order.
export function needRanges(f) { const maxLife = Math.max(...VARS.map(v => v.life)), all = [...new Set(Object.values(f).flat().map(x => x.s))].sort((a, b) => a - b), out = [];
  for (const s of all) { const a = s - 4, b = s + maxLife + 1; if (out.length && a <= out[out.length - 1][1] + 1) out[out.length - 1][1] = Math.max(out[out.length - 1][1], b); else out.push([a, b]); }
  return out; }
const inBand = p => p != null && p >= PMIN - EPS && p <= PMAX + EPS;
// One order. lead = leader price per second of the day, o = window open second of the day. Returns { fill, win, p, pnl } or null (no order possible).
export function order(sec, v, f, side, res, lead, o) { const q = quote(sec, f.s); if (!q) return null; const gap = q.ya - q.yb; if (gap < 0.0099 || gap > 0.0501) return null;
  const p = side === 'yes' ? q.yb : r4(1 - q.ya); if (!inBand(p)) return null;
  const od = { side, p, q0: QUEUE, t: f.s, until: f.s + v.life, cum: 0, s: 0, e: 0 }, ref = lead[o + f.s - 1], sign = side === 'yes' ? 1 : -1; let cancelAt = null;
  for (let x = f.s + 1; x <= f.s + v.life; x++) { if (cancelAt != null && x > cancelAt) break; // trades in the second the cancel is sent can still fill it
    if (v.cancel && cancelAt == null) { const now = lead[o + x - 1]; if (now > 0 && ref > 0 && sign * Math.log(now / ref) * 1e4 <= -v.cancel) cancelAt = x; }
    for (const r of sec.get(x) || []) applyTrade(od, { t: x, taker: r[1] > 0 ? 'yes' : 'no', yp: r[2], n: r[3] }); if (od.s) break; }
  const win = side === res ? 1 : 0; return { fill: od.s ? 1 : 0, win, p, pnl: r4(win - p) }; }
// One settled window: rows = Kalshi trades [second, taker side, YES price, contracts], f = fires(...), res = 'yes' | 'no'.
// Returns { key: [orders] } for every row and its control.
export function windowOrders(rows, f, res, lead, o) { const sec = bySecond(rows), out = {};
  for (const v of VARS) for (const m of f[v.th] || []) { const side = m.d > 0 ? 'yes' : 'no', other = m.d > 0 ? 'no' : 'yes';
    for (const [x, sd] of [[0, side], [1, other]]) { const b = order(sec, v, m, sd, res, lead, o); if (b) (out[key(v.id, x)] = out[key(v.id, x)] || []).push(b); } }
  return out; }
// One day's windows -> { wnd, rows: { key: acc }, diff: { id: { G, s, ss, o } } }. wins = [{ rows, f, res, o }]; lead = that day's leader seconds.
// diff = per window: (sum of the row's filled orders) minus (sum of MG's filled orders), for the rows that share MG's moments.
export function dayRecord(wins, lead) { const R = {}, get = k => R[k] || (R[k] = acc()), D = {}; let wnd = 0;
  for (const w of wins) { wnd++; const g = windowOrders(w.rows, w.f, w.res, lead, w.o); for (const [k, a] of Object.entries(g)) addWindow(get(k), a);
    const sum = k => (g[k] || []).reduce((s, b) => s + (b.fill ? b.pnl : 0), 0), base = g[key('MG')];
    if (base && base.length) for (const id of PAIRED) { const d = sum(key(id)) - sum(key('MG')), x = D[id] || (D[id] = { G: 0, s: 0, ss: 0, o: 0 }); x.G++; x.s = r4(x.s + d); x.ss = r4(x.ss + d * d); x.o += base.length; } }
  const rows = {}; for (const k of Object.keys(R).sort()) rows[k] = round(R[k]); return { wnd, rows, diff: D }; }
// "Per order vs MG": mean difference a MG order (dollars) and its t with the window as the unit.
export function diffOf(dayList, id) { const T = { G: 0, s: 0, ss: 0, o: 0 }; for (const [, r] of dayList) { const x = (r.diff || {})[id]; if (x) for (const k in T) T[k] += x[k] || 0; }
  const mu = T.G ? T.s / T.G : 0, sd = T.G > 1 ? Math.sqrt(Math.max(0, T.ss / T.G - mu * mu) * T.G / (T.G - 1)) : 0;
  return { wnd: T.G, orders: T.o, perOrder: T.o ? r4(T.s / T.o) : 0, t: sd ? +(mu / (sd / Math.sqrt(T.G))).toFixed(2) : 0 }; }
export const passPast = r => !!(r && r.n >= BAR.n && r.wnd >= BAR.wnd && r.ev >= BAR.ev && r.parts.length === 3 && r.parts.every(v => v != null && v > 0) && r.ev > r.opp && r.t >= BAR.t);
export const freshOk = f => !!(f && f.wnd >= BAR.freshWnd && f.days >= BAR.freshDays && f.ev >= BAR.ev && f.parts.length === 2 && f.parts.every(v => v != null && v > 0) && f.ev > f.opp && f.t >= BAR.t);
export const status = (past, fresh) => !(past && past.pass) ? 'dropped' : freshOk(fresh) ? 'confirmed' : fresh && fresh.wnd >= 2 * BAR.freshWnd && fresh.days >= 2 * BAR.freshDays ? 'failed' : 'testing';
