// CROWD CONDITIONS SCOREBOARD (Ultron (Fable), Dec 29, T3 "forward record per confluence for the Coinbase robot").
// The Crowd signal (15m Supertrend flip + funding filter, stop 1.5 x 1h ATR, exit on the opposite flip or 24 h, $30 per BTC) is replayed
// exactly as in research/crowd_confirm_test.mjs. Every trade is tagged with 12 conditions that are known at the moment of entry.
// Each condition gives TWO candidate filters: "only when it is true" (side 'y') and "only when it is not" (side 'n').
// EVERYTHING BELOW WAS FIXED BEFORE THE FIRST RUN (a new number = a new id):
//  PAST bar, unseen years 2023-06-20 -> 2026-06-02 in 6 equal periods. A candidate passes only if ALL hold:
//   its group has 100+ trades; its $ per trade is above 0; it is above 0 in 4+ of 6 periods; it is above the other group in 4+ of 6
//   periods; and its total beats 95%+ of random picks of the same number of trades.
//  NEW-TRADES bar: only trades whose flip is on / after 2026-12-30 count. A candidate that passed the past test is 'testing' until its
//   group has 30 new trades; then 'confirmed' if its new $ per trade is above 0 AND above the other group's, else 'failed'.
//   A candidate that did not pass the past test is 'dropped' (its new trades are still counted and shown, nothing more).
//  Nothing here changes the robot. A 'confirmed' filter is a lead for the team testing rule, not a switch.
export const COST = 30, HOLD_H = 24, UNSEEN = ['2023-06-20', '2026-06-02'], FRESH_FROM = '2026-12-30', NPER = 6;
export const BAR = { minN: 100, posPeriods: 4, betterPeriods: 4, random: 95, freshN: 30 };
const Ts = s => Date.parse(s + 'T00:00:00Z') / 1000;
export const lb = (arr, t) => { let lo = 0, hi = arr.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m].t <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
// 4-hour candles from finished 1-hour candles (a 4h bar is used only after its last hour closed)
export function to4h(c60) { const out = []; let cur = null; for (const b of c60) { const k = Math.floor(b.t / 14400) * 14400; if (!cur || cur.t !== k) { if (cur) out.push(cur); cur = { t: k, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v, last: b.t }; } else { cur.h = Math.max(cur.h, b.h); cur.l = Math.min(cur.l, b.l); cur.c = b.c; cur.v += b.v; cur.last = b.t; } }
  if (cur && cur.last === cur.t + 10800) out.push(cur); return out; }

// The 12 conditions. Each reads ONLY bars that were closed at the entry time tc (the close of the flip bar i).
export const CONDS = [
  { id: 't4', name: 'With the 4-hour trend', no: 'Against the 4-hour trend' },
  { id: 't1', name: 'With the 1-hour trend', no: 'Against the 1-hour trend' },
  { id: 'd30', name: 'With the last 30 days (price above / below a month ago)', no: 'Against the last 30 days' },
  { id: 'vol', name: 'Heavy volume on the flip (1.5x the last 20 bars)', no: 'Normal volume on the flip' },
  { id: 'calm', name: 'Quiet market (hourly swings below their 30-day middle)', no: 'Busy market (hourly swings above their 30-day middle)' },
  { id: 'ny', name: 'New York hours (13-21 UTC)', no: 'Outside New York hours' },
  { id: 'asia', name: 'Asia hours (0-7 UTC)', no: 'Outside Asia hours' },
  { id: 'wknd', name: 'Weekend', no: 'Weekday' },
  { id: 'fext', name: 'Crowd fee very one-sided (most extreme 20%)', no: 'Crowd fee only mildly one-sided' },
  { id: 'age', name: 'The old trend had lasted 4+ hours', no: 'The old trend was shorter than 4 hours (choppy)' },
  { id: 'long', name: 'Buys (LONG)', no: 'Sells (SHORT)' },
  { id: 'edge', name: 'Price in the outer third of the last 24 hours, on the trade\'s side', no: 'Price not in that outer third' }];

export function prepare(E, { c15, c60, fund }) {
  const st = E.supertrend(c15).dir, st60 = E.supertrend(c60).dir, c240 = to4h(c60), st240 = E.supertrend(c240).dir;
  const atrT = []; { let v = 0; c60.forEach((b, i) => { const p = c60[i - 1]; const tr = p ? Math.max(b.h - b.l, Math.abs(b.h - p.c), Math.abs(b.l - p.c)) : b.h - b.l; v = i ? (v * 13 + tr) / 14 : tr; atrT.push({ t: b.t + 3600, v }); }); }
  const avg8 = fund.map((x, i) => fund.slice(Math.max(0, i - 7), i + 1).reduce((a, y) => a + y.f, 0) / Math.min(8, i + 1));
  const end60 = c60.map((b, i) => ({ t: b.t + 3600, i })), end240 = c240.map((b, i) => ({ t: b.t + 14400, i }));
  return { c15, c60, fund, st, st60, st240, c240, atrT, avg8, end60, end240 };
}
const atrAt = (D, t) => { const i = lb(D.atrT, t); return i >= 0 ? D.atrT[i].v : 0; };
export const fundPct = (D, t) => { const i = lb(D.fund, t); if (i < 720) return null; const w = D.avg8.slice(i - 720, i + 1); return w.filter(x => x < D.avg8[i]).length / w.length; };

function trade(D, i, d) { const { c15, st } = D, tc = c15[i].t + 900, a = atrAt(D, tc), e = c15[i].c, stop = e - d * 1.5 * a;
  for (let j = i + 1; j < c15.length; j++) { const x = c15[j], end = x.t + 900; if (d > 0 ? x.l <= stop : x.h >= stop) return { i, t: tc, d, e, a, pnl: -1.5 * a - COST, how: 'stop', end };
    if (st[j] === -d) return { i, t: tc, d, e, a, pnl: (x.c - e) * d - COST, how: 'flip', end }; if (end - tc >= HOLD_H * 3600) return { i, t: tc, d, e, a, pnl: (x.c - e) * d - COST, how: 'time', end }; } return null; }

export function tags(D, i, d, p) { const { c15, c60 } = D, tc = c15[i].t + 900, g = {};
  const k4 = lb(D.end240, tc), k1 = lb(D.end60, tc); if (k4 < 12 || k1 < 30 * 24) return null;
  g.t4 = D.st240[D.end240[k4].i] === d; g.t1 = D.st60[D.end60[k1].i] === d;
  const h = D.end60[k1].i, old = c60[h - 30 * 24]; g.d30 = (c60[h].c > old.c ? 1 : -1) === d;
  if (i < 21) return null; let v = 0; for (let j = i - 20; j < i; j++) v += c15[j].v; g.vol = c15[i].v > 1.5 * v / 20;
  const a = D.atrT[lb(D.atrT, tc)].v, w = []; for (let j = lb(D.atrT, tc), n = 0; j >= 0 && n < 30 * 24; j--, n++) w.push(D.atrT[j].v); w.sort((x, y) => x - y); g.calm = a < w[w.length >> 1];
  const dt = new Date(tc * 1000), hr = dt.getUTCHours(), wd = dt.getUTCDay(); g.ny = hr >= 13 && hr < 21; g.asia = hr < 7; g.wknd = wd === 0 || wd === 6;
  g.fext = d > 0 ? p < 0.2 : p > 0.8;
  let n = 0; for (let j = i - 1; j >= 0 && D.st[j] === -d; j--) n++; g.age = n >= 16;
  g.long = d > 0;
  let hi = -Infinity, lo = Infinity; for (let j = Math.max(0, i - 95); j <= i; j++) { hi = Math.max(hi, c15[j].h); lo = Math.min(lo, c15[j].l); } const pos = hi > lo ? (c15[i].c - lo) / (hi - lo) : 0.5; g.edge = d > 0 ? pos > 2 / 3 : pos < 1 / 3;
  return g; }

// The live rule, one trade at a time. Trades that cannot be tagged yet (warm-up) are left out of the lists but still keep the robot "busy".
export function replay(D) { const { c15, st } = D, out = []; let busy = 0;
  for (let i = 40; i < c15.length - 1; i++) { if (st[i] === st[i - 1]) continue; const d = st[i], tc = c15[i].t + 900; if (tc < busy) continue; const p = fundPct(D, tc); if (p == null) continue;
    if (!(d > 0 ? p < 0.5 : p > 0.5)) continue; const T = trade(D, i, d); if (!T) break; busy = T.end; const g = tags(D, i, d, p); if (!g) continue; out.push({ t: tc, d, pnl: T.pnl, how: T.how, end: T.end, g }); }
  return out; }

export const stat = a => { const n = a.length, tot = a.reduce((x, b) => x + b.pnl, 0); return { n, won: n ? Math.round(100 * a.filter(b => b.pnl > 0).length / n) : 0, per: n ? Math.round(tot / n) : 0, total: Math.round(tot) }; };
export function mkRnd(seed = 9) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
// share of random picks (same count, from all trades) that the group's total beats, 0-100
export function beatsRandom(all, k, total, rnd, N = 2000) { if (!k || k >= all.length) return 0; const p = all.map(x => x.pnl); let beat = 0;
  for (let r = 0; r < N; r++) { let s = 0; const a = p.slice(); for (let q = 0; q < k; q++) { const j = q + Math.floor(rnd() * (a.length - q)); const tmp = a[q]; a[q] = a[j]; a[j] = tmp; s += a[q]; } if (total > s) beat++; } return Math.round(1000 * beat / N) / 10; }

export function pastBlock(trades, rnd = mkRnd()) { const A = Ts(UNSEEN[0]), B = Ts(UNSEEN[1]), U = trades.filter(x => x.t >= A && x.t < B), P = [...Array(NPER + 1)].map((_, k) => A + k * (B - A) / NPER);
  const per = a => P.slice(0, NPER).map((p, k) => stat(a.filter(x => x.t >= p && x.t < P[k + 1])));
  const rows = []; for (const c of CONDS) for (const side of ['y', 'n']) { const G = U.filter(x => x.g[c.id] === (side === 'y')), O = U.filter(x => x.g[c.id] !== (side === 'y')), s = stat(G), o = stat(O), gp = per(G), op = per(O);
    const pos = gp.filter(x => x.n && x.per > 0).length, better = gp.filter((x, k) => x.n && x.per > op[k].per).length, br = beatsRandom(U, G.length, s.total, rnd);
    rows.push({ id: c.id + ':' + side, n: s.n, won: s.won, per: s.per, total: s.total, otherPer: o.per, periods: gp.map(x => x.per), posPeriods: pos, betterPeriods: better, beatsRandom: br, pass: passPast({ n: s.n, per: s.per, posPeriods: pos, betterPeriods: better, beatsRandom: br }) }); }
  return { from: UNSEEN[0], to: UNSEEN[1], all: stat(U), allPeriods: per(U).map(x => x.per), rows }; }
export const passPast = r => r.n >= BAR.minN && r.per > 0 && r.posPeriods >= BAR.posPeriods && r.betterPeriods >= BAR.betterPeriods && r.beatsRandom >= BAR.random;

// trades in [from, to) split per candidate; used for the "seen 2026" months (shown only) and for the new trades
export function splitBlock(trades, from, to) { const A = Ts(from), B = to ? Ts(to) : Infinity, U = trades.filter(x => x.t >= A && x.t < B), rows = {};
  for (const c of CONDS) for (const side of ['y', 'n']) { const s = stat(U.filter(x => x.g[c.id] === (side === 'y'))), o = stat(U.filter(x => x.g[c.id] !== (side === 'y'))); rows[c.id + ':' + side] = { n: s.n, won: s.won, per: s.per, total: s.total, otherN: o.n, otherPer: o.per }; }
  return { from, to: to || null, all: stat(U), rows }; }

export function status(pastRow, freshRow) { if (!pastRow || !pastRow.pass) return 'dropped'; if (!freshRow || freshRow.n < BAR.freshN) return 'testing';
  return freshRow.per > 0 && freshRow.per > freshRow.otherPer ? 'confirmed' : 'failed'; }
export const label = id => { const [c, s] = id.split(':'), C = CONDS.find(x => x.id === c); return C ? (s === 'y' ? C.name : C.no) : id; };
