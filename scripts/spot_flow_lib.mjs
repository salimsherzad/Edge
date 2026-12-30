// SPOT FLOW TEST (v13.60, Dec 30, Fable builder, target T3 "order flow"): does Kalshi's 15-minute Bitcoin price already know
// which side is buying harder on the big exchange?
// Why: every Kalshi 15-min idea lost because the price already knew it; the one lead so far is an order WAITING at the bid on the side
// the leading exchange points to (lead lab stream MG). Buying / selling pressure on the spot market (who is paying up: buyers or sellers)
// is the confluence on Salim's T3 list that was never tested. This file holds the rules; research/spot_flow/test.mjs runs them.
// EVERYTHING BELOW WAS FIXED ON DEC 30 BEFORE THE FIRST RESULT. Changing a number = a new id (old records stay under the old id).
//  Data: Binance BTCUSDT 1-second candles (public files): volume and "taker buy" volume of each second; every public Kalshi trade of
//   the sampled KXBTC15M windows. No keys, read only, PAPER only, SHADOW: scripts/robot.mjs never reads the result.
//  Signal F<W>-<TH>: over the last W seconds, buyers who paid the ask minus sellers who hit the bid, as a share of all volume, is TH% or
//   more one way, AND those W seconds were at least as busy as the average of the 15 minutes before. Side = the heavier side.
//   Checked every second from 2:00 into the window to 1:00 left, at most once a minute per signal per window.
//   The six [W, TH] pairs were picked from how OFTEN they fire on Dec 17 (a day outside the test): on 71 / 64 / 45 / 27 / 39 / 21% of minutes.
//  Bets at each signal (1 second to react; all prices 10-90c only):
//   T  = pay for the flow side: the HIGHEST price a real taker paid on that side in the first second (of the next 5) with such a trade,
//        Kalshi's taker fee rounded up, held to the close.            Tx = the other side at the same moment (the control).
//   M  = an order waiting at the bid on the flow side for 60 seconds, behind 7,000 contracts (the live lab's average queue), counted only
//        when real trades would have filled it (scripts/rest_lab.mjs strict rule), no fee (Kalshi's maker fee on this series is 0 today),
//        only until 2:00 left and only with a 1-5c gap.               Mx = the same order on the other side (the control).
//  PAST TEST: Dec 13-16, 19-22, 25-28 2026 (three blocks of four days), every 4th window = 288 windows. Which quarter-hour is taken moves by
//   one each day (pickWindows), so the sample is not only the windows that start on the hour.
//   PASS = 300+ bets in 150+ windows, +1.0c or more a bet after costs, above zero in all 3 blocks, ahead of its control, and more than luck
//   (t >= 2 with every window counted once, because bets inside one window share one result).
//  NEW DAYS: from Dec 29 2026 the nightly run adds yesterday's windows (every 4th) to every row. CONFIRMED = passed the past test AND, on
//   new days only: 150+ windows on 7+ days, +1.0c or more, both halves of the days above zero, ahead of its control, t >= 2.
//   A row that failed the past test stays DROPPED whatever its new days say (its count is still shown).
import { applyTrade, LIVE } from './rest_lab.mjs';
import { fee } from './lead_lab.mjs';
export const SIGS = [[10, 50], [10, 70], [30, 50], [30, 70], [60, 40], [60, 60]].map(([W, TH]) => ({ id: `F${W}-${TH}`, W, TH }));
export const BASE_S = 900, FROM_S = 120, TO_S = 840, REST_TO_S = 780, GAP_S = 60, QUEUE = 7000, PMIN = 0.10, PMAX = 0.90, STRIDE = 4;
export const PAST_DAYS = ['2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28'];
export const FRESH_FROM = '2026-12-29';
export const BAR = { n: 300, wnd: 150, ev: 0.01, t: 2, freshWnd: 150, freshDays: 7 };
// Every 4th window of a day's settled windows (sorted by close time); the starting quarter-hour rotates with the day number.
export const pickWindows = (mk, day) => { const k = Math.round(Date.parse(day + 'T00:00:00Z') / 864e5) % STRIDE; return mk.slice().sort((a, b) => a.c - b.c).filter((m, i) => i % STRIDE === k); };
export const MODES = ['T', 'M'], r4 = v => +(+v).toFixed(4), EPS = 1e-6;
export const label = (id, mode) => { const s = SIGS.find(x => x.id === id); if (!s) return id;
  return `${mode === 'M' ? 'Order waiting at the bid' : 'Paying the ask'} · one side ${s.TH}%+ heavier over ${s.W} seconds`; };

// One Binance 1-second file -> per-second volume, taker-buy volume and close for that UTC day.
export function parseBinance(text, day) { const base = Date.parse(day + 'T00:00:00Z') / 1000, v = new Float64Array(86400), b = new Float64Array(86400), c = new Float64Array(86400); let n = 0;
  for (const ln of text.split('\n')) { if (!ln) continue; const x = ln.split(','); let t = +x[0]; if (!(t > 0)) continue; t = t > 1e14 ? t / 1e6 : t > 1e11 ? t / 1e3 : t; const i = Math.round(t - base); if (i < 0 || i >= 86400) continue; v[i] = +x[5]; b[i] = +x[9]; c[i] = +x[4]; n++; }
  for (let i = 1; i < 86400; i++) if (!c[i]) c[i] = c[i - 1];
  return { day, base, v, b, c, n }; }
// days = { 'YYYY-MM-DD': parseBinance(...) }. Returns the signals of the window that opened at o (seconds), or null when the seconds are missing.
export function fires(days, o) { const N = BASE_S + 900, t0 = o - BASE_S, cv = new Float64Array(N + 1), cb = new Float64Array(N + 1), px = new Float64Array(N); let have = 0;
  for (let i = 0; i < N; i++) { const t = t0 + i, d = days[new Date(t * 1000).toISOString().slice(0, 10)]; let v = 0, b = 0, c = 0; if (d) { const k = t - d.base; v = d.v[k]; b = d.b[k]; c = d.c[k]; if (c) have++; } cv[i + 1] = cv[i] + v; cb[i + 1] = cb[i] + b; px[i] = c; }
  if (have < N * 0.98) return null;
  const out = [];
  for (const g of SIGS) { let last = -999;
    for (let s = FROM_S; s <= TO_S; s++) { if (s - last < GAP_S) continue; const e = BASE_S + s, v = cv[e] - cv[e - g.W], b = cb[e] - cb[e - g.W], av = (cv[e] - cv[e - BASE_S]) * g.W / BASE_S; // seconds [s-W, s): all finished before the decision
      if (!(v > 0) || v < av) continue; const imb = (2 * b - v) / v; if (Math.abs(imb) < g.TH / 100) continue;
      const p1 = px[e - 1], p0 = px[e - g.W - 1], mv = p0 && p1 ? Math.log(p1 / p0) * 1e4 : 0, d = imb > 0 ? 1 : -1; last = s;
      out.push({ id: g.id, s, d, imb: r4(imb), mv: r4(mv), px: Math.abs(mv) < 1 ? 'quiet' : (mv > 0) === (d > 0) ? 'with' : 'against' }); } }
  return out; }

// rows = [second into the window, taker side (1 bought YES, -1 bought NO), YES price, contracts] (research/kalshi_lead/fetch_ticks.mjs format)
export function bySecond(rows) { const m = new Map(); for (const r of rows) { let a = m.get(r[0]); if (!a) m.set(r[0], a = []); a.push(r); } return m; }
// The highest price a real taker paid for this side in the first second (s+1 .. s+5) that has such a trade.
export function takePrice(sec, side, s) { for (let x = s + 1; x <= s + 5; x++) { const rs = (sec.get(x) || []).filter(r => (r[1] > 0) === (side === 'yes')); if (!rs.length) continue;
    return r4(side === 'yes' ? Math.max(...rs.map(r => r[2])) : 1 - Math.min(...rs.map(r => r[2]))); } return null; }
// Bid / ask from the last 3 seconds of real trades (as in research/kalshi_lead/maker_test.mjs): bid = the LOWEST price sellers got, ask = the HIGHEST buyers paid.
export function quote(sec, s0) { let yb = null, ya = null;
  for (let s = s0 - 1; s >= s0 - 3; s--) { const rs = sec.get(s) || []; if (yb == null && rs.some(r => r[1] < 0)) yb = Math.min(...rs.filter(r => r[1] < 0).map(r => r[2])); if (ya == null && rs.some(r => r[1] > 0)) ya = Math.max(...rs.filter(r => r[1] > 0).map(r => r[2])); }
  return yb > 0 && ya > 0 ? { yb, ya } : null; }
const inBand = p => p != null && p >= PMIN - EPS && p <= PMAX + EPS;
// All paper bets of one settled window. res = 'yes' | 'no'. Returns { 'F10-50|T': [pnl...], 'F10-50|Tx': [...], 'F10-50|M': {o, fills: [...]}, ... } as flat bet lists.
export function windowBets(rows, fs, res) { const sec = bySecond(rows), out = [];
  for (const f of fs) { const side = f.d > 0 ? 'yes' : 'no', other = f.d > 0 ? 'no' : 'yes';
    for (const [mode, sd] of [['T', side], ['Tx', other]]) { const p = takePrice(sec, sd, f.s); if (!inBand(p)) continue; const win = sd === res ? 1 : 0; out.push({ id: f.id, mode, px: f.px, win, p, pnl: r4(win - p - fee(p)), fill: 1 }); }
    if (f.s > REST_TO_S) continue; const q = quote(sec, f.s); if (!q) continue; const gap = q.ya - q.yb; if (gap < 0.0099 || gap > 0.0501) continue;
    for (const [mode, sd] of [['M', side], ['Mx', other]]) { const p = sd === 'yes' ? q.yb : r4(1 - q.ya); if (!inBand(p)) continue;
      const o = { side: sd, p, q0: QUEUE, t: f.s, until: f.s + LIVE, cum: 0, s: 0, e: 0 };
      for (let s = f.s + 1; s <= f.s + LIVE; s++) for (const r of sec.get(s) || []) applyTrade(o, { t: s, taker: r[1] > 0 ? 'yes' : 'no', yp: r[2], n: r[3] });
      const win = sd === res ? 1 : 0; out.push({ id: f.id, mode, px: f.px, win, p, pnl: r4(win - p), fill: o.s ? 1 : 0 }); } }
  return out; }

// Record that can be added up over windows and days and still give the window-counted luck check.
export const acc = () => ({ o: 0, n: 0, w: 0, p: 0, pnl: 0, G: 0, ss: 0, sk: 0, kk: 0 });
export function addWindow(a, bets) { a.o += bets.length; const f = bets.filter(b => b.fill); if (!f.length) return a; let s = 0; for (const b of f) { a.n++; a.w += b.win; a.p += b.p; s += b.pnl; }
  a.pnl += s; a.G++; a.ss += s * s; a.sk += s * f.length; a.kk += f.length * f.length; return a; }
export function merge(a, b) { if (!b) return a; for (const k of ['o', 'n', 'w', 'p', 'pnl', 'G', 'ss', 'sk', 'kk']) a[k] += b[k] || 0; return a; }
export const round = a => { const o = {}; for (const k of Object.keys(a)) o[k] = Number.isInteger(a[k]) ? a[k] : +a[k].toFixed(4); return o; };
export function fin(a) { const ev = a.n ? a.pnl / a.n : 0, res = a.ss - 2 * ev * a.sk + ev * ev * a.kk, se = a.G > 1 && a.n ? Math.sqrt(a.G / (a.G - 1) * Math.max(0, res)) / a.n : 0;
  return { n: a.n, wnd: a.G, posted: a.o, fill: a.o ? r4(a.n / a.o) : null, won: a.n ? r4(a.w / a.n) : null, price: a.n ? r4(a.p / a.n) : null, ev: r4(ev), t: se ? +(ev / se).toFixed(2) : 0 }; }
export const keyOf = (id, mode, px) => id + '|' + mode + (px ? '|' + px : '');
// One day's windows -> { wnd, rows: { key: acc } }; wins = [{ rows, fires, res }]
export function dayRecord(wins) { const R = {}, get = k => R[k] || (R[k] = acc()); let wnd = 0;
  for (const w of wins) { if (!w.fires) continue; wnd++; const bets = windowBets(w.rows, w.fires, w.res), g = {};
    for (const b of bets) { (g[keyOf(b.id, b.mode)] = g[keyOf(b.id, b.mode)] || []).push(b); if (b.mode === 'T') (g[keyOf(b.id, 'T', b.px)] = g[keyOf(b.id, 'T', b.px)] || []).push(b); }
    for (const [k, a] of Object.entries(g)) addWindow(get(k), a); }
  const rows = {}; for (const k of Object.keys(R).sort()) rows[k] = round(R[k]); return { wnd, rows }; }
// Sum a list of [day, record] into the row of one signal + mode, with the control and the parts (blocks of days).
export function rowOf(dayList, id, mode, parts) { const sum = (ds, k) => { const a = acc(); for (const [, r] of ds) merge(a, r.rows[k]); return a; };
  const me = fin(sum(dayList, keyOf(id, mode))), ctl = fin(sum(dayList, keyOf(id, mode + 'x'))), n = dayList.length, per = [];
  for (let i = 0; i < parts; i++) { const ds = dayList.slice(Math.floor(i * n / parts), Math.floor((i + 1) * n / parts)), f = fin(sum(ds, keyOf(id, mode))); per.push(f.n ? f.ev : null); }
  return { ...me, opp: ctl.ev, oppN: ctl.n, days: dayList.filter(([, r]) => (r.rows[keyOf(id, mode)] || {}).n > 0).length, parts: per }; }
export const passPast = r => !!(r && r.n >= BAR.n && r.wnd >= BAR.wnd && r.ev >= BAR.ev && r.parts.length === 3 && r.parts.every(v => v != null && v > 0) && r.ev > r.opp && r.t >= BAR.t);
export const freshOk = f => !!(f && f.wnd >= BAR.freshWnd && f.days >= BAR.freshDays && f.ev >= BAR.ev && f.parts.length === 2 && f.parts.every(v => v != null && v > 0) && f.ev > f.opp && f.t >= BAR.t);
export const status = (past, fresh) => !(past && past.pass) ? 'dropped' : freshOk(fresh) ? 'confirmed' : fresh && fresh.wnd >= 2 * BAR.freshWnd && fresh.days >= 2 * BAR.freshDays ? 'failed' : 'testing';
