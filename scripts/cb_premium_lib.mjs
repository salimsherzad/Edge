// COINBASE PREMIUM (US buyers vs the rest of the world) - pure maths, shared by research/cb_premium/test.mjs and the selftest. No orders, no keys.
// What it is: Bitcoin trades on Coinbase in dollars (mostly US buyers, funds, ETF desks) and on Binance in the dollar-coin USDT (the rest of the
// world). The same Bitcoin, two prices. When Coinbase is higher, US buyers are paying up; when it is lower, they are selling harder than the rest.
// Traders follow this as the "Coinbase premium". A different family from everything tested before here (zones, trend flips, coin strength, the
// futures fee): it is about WHO is buying, read from two spot prices. The seconds-scale version (another exchange leading Coinbase) is the lead lab.
// RULES FIXED BEFORE THE FIRST RUN (Dec 28 2026), nothing tuned:
//   premium of an hour = Coinbase BTC-USD close / (Binance BTCUSDT close x Coinbase USDT-USD close) - 1, the three closes of the same hour;
//   every day 00:00 UTC: A = average premium of the 24 hours BEFORE that moment (20+ hours needed);
//   compared with A on the 90 days before (80+ needed): bet UP (with the US buyers) when fewer than 20% of those days were as high or higher,
//   bet DOWN when fewer than 20% were as low or lower; ties never count as an extreme;
//   entry = Coinbase price at 00:00 UTC (open of that hour), exit = 24 hours later; cost $30 per Bitcoin a round trip (the team's futures cost);
//   VERDICT RULE = 'rule' (daily, 20%). The other versions are shown, they decide nothing:
//     cut10 = only the 10% extremes | sign = plain trader lore: UP when A is above zero, DOWN when below | h4 = every 4 hours: average of the last
//     4 hours vs the 180 reads (30 days) before, 20%, held 4 hours (the "more trades" shape).
//   PASS = profit after cost in all 3 thirds (by trading day) AND in the last 365 days AND t >= 2 (by day) AND ahead of 95% of random
//   moments (same number of UP and DOWN bets on moments the rule could have traded, before cost). Same bar as the two tests before it.
//   Forward record = the rule's reads for days on or after FORWARD_FROM, written down the day they appear and never rewritten.
export const HOUR = 3600, DAY = 86400, T0 = Date.UTC(2021, 6, 1) / 1000, COST_USD = 30, FORWARD_FROM = '2026-12-29';
export const BAR = { thirds: 3, lastDays: 365, t: 2, random: 95 };
// step = seconds between reads, win = hours averaged, minWin = hours needed, hist = reads looked back at, minHist = reads needed, hold = seconds held
export const VERSIONS = [
  { id: 'rule', step: DAY, win: 24, minWin: 20, hist: 90, minHist: 80, cut: 0.20, hold: DAY, verdict: true },
  { id: 'cut10', step: DAY, win: 24, minWin: 20, hist: 90, minHist: 80, cut: 0.10, hold: DAY },
  { id: 'sign', step: DAY, win: 24, minWin: 20, hist: 0, minHist: 0, cut: null, hold: DAY },
  { id: 'h4', step: 4 * HOUR, win: 4, minWin: 4, hist: 180, minHist: 160, cut: 0.20, hold: 4 * HOUR }];
export const day = t => new Date(t * 1000).toISOString().slice(0, 10);
// S = { t0, cb: [closes], cbo: [opens], bn: [closes], ut: [closes] }: one value per hour from t0 (hour i starts at t0 + i * 3600), null = no candle.
export const ix = (S, t) => Math.round((t - S.t0) / HOUR);
export function premAt(S, i) { const a = S.cb[i], b = S.bn[i], u = S.ut[i]; return a > 0 && b > 0 && u > 0.9 && u < 1.1 ? a / (b * u) - 1 : null; }
// average premium of the v.win hours that ENDED before t (the hour starting at t is never used)
export function avgBefore(S, t, v) { const e = ix(S, t); let s = 0, n = 0; for (let i = e - v.win; i < e; i++) { if (i < 0) continue; const p = premAt(S, i); if (p != null) { s += p; n++; } } return n >= v.minWin ? s / n : null; }
// all reads of one version: Map(t -> A)
export function series(S, v) { const m = new Map(), end = S.t0 + S.cb.length * HOUR; for (let t = Math.ceil(S.t0 / v.step) * v.step; t <= end; t += v.step) { const a = avgBefore(S, t, v); if (a != null) m.set(t, a); } return m; }
// one read: side +1 up / -1 down / 0 none; hi = share of the reads before with a premium as high or higher, lo = as low or lower
export function read(A, t, v) { const a = A.get(t); if (a == null) return null; if (v.cut == null) return { a, n: 0, hi: null, lo: null, side: a > 0 ? 1 : a < 0 ? -1 : 0 };
  let n = 0, ge = 0, le = 0; for (let k = 1; k <= v.hist; k++) { const h = A.get(t - k * v.step); if (h == null) continue; n++; if (h >= a) ge++; if (h <= a) le++; }
  if (n < v.minHist) return null; const hi = ge / n, lo = le / n; return { a, n, hi, lo, side: hi < v.cut ? 1 : lo < v.cut ? -1 : 0 }; }
// every trade of one version. openToo = also the reads whose exit price is not there yet (net null). elig = the move of every moment the rule could trade.
export function trades(S, v = VERSIONS[0], openToo = false) { const A = series(S, v), out = [], elig = [];
  for (const t of A.keys()) { const r = read(A, t, v); if (!r) continue; const e = S.cbo[ix(S, t)], x = S.cbo[ix(S, t + v.hold)]; if (!(e > 0)) continue;
    if (!(x > 0)) { if (openToo && r.side) out.push({ t, side: r.side, a: r.a, hi: r.hi, lo: r.lo, entry: e, gross: null, net: null }); continue; }
    const mv = x / e - 1; elig.push(mv); if (r.side) out.push({ t, side: r.side, a: r.a, hi: r.hi, lo: r.lo, entry: e, exit: x, gross: r.side * mv, net: r.side * mv - COST_USD / e }); }
  return { rows: out, elig }; }
export function stats(a) { const n = a.length; if (!n) return { n: 0, total: 0, mean: 0, t: 0, drop: 0, won: 0 }; const tot = a.reduce((x, y) => x + y, 0), m = tot / n, sd = n > 1 ? Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (n - 1)) : 0;
  let cum = 0, pk = 0, dd = 0; for (const r of a) { cum += r; pk = Math.max(pk, cum); dd = Math.max(dd, pk - cum); }
  const r1 = v => Math.round(v * 1000) / 10; return { n, total: r1(tot), mean: Math.round(m * 10000) / 100, t: sd > 0 ? Math.round(m / (sd / Math.sqrt(n)) * 100) / 100 : 0, drop: r1(dd), won: Math.round(a.filter(v => v > 0).length / n * 100) }; }
// trades that start on the same UTC day share that day's market: the day (sum of its trades) is the unit for luck (t) and for the thirds
export function byDay(rows, key = 'net') { const m = new Map(); for (const r of rows) if (r[key] != null) { const d = Math.floor(r.t / DAY) * DAY; m.set(d, (m.get(d) || 0) + r[key]); } return [...m.entries()].sort((a, b) => a[0] - b[0]).map(([t, v]) => ({ t, v })); }
// luck check: the same number of UP and DOWN bets on random moments the rule could have traded, before cost. Share of random runs the rule beats.
export function luck(rows, elig, reps = 2000, seed0 = 11) { let seed = seed0; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; const done = rows.filter(r => r.gross != null), gross = done.reduce((a, r) => a + r.gross, 0);
  const L = done.filter(r => r.side > 0).length, k = Math.min(elig.length, done.length); if (!k) return 0; let beat = 0;
  for (let i = 0; i < reps; i++) { const pick = new Set(); while (pick.size < k) pick.add(Math.floor(rnd() * elig.length)); let s = 0, j = 0; for (const z of pick) s += (j++ < L ? 1 : -1) * elig[z]; if (gross > s) beat++; }
  return Math.round(beat / reps * 1000) / 10; }
export function judge(rows, beats, lastT = null) { const done = rows.filter(r => r.net != null), d = byDay(done), n = d.length, th = [0, 1, 2].map(i => stats(d.slice(Math.floor(i * n / 3), Math.floor((i + 1) * n / 3)).map(x => x.v)));
  const all = stats(d.map(x => x.v)), end = lastT ?? (n ? d[n - 1].t : 0), last = stats(d.filter(x => x.t > end - BAR.lastDays * DAY).map(x => x.v)), tr = stats(done.map(r => r.net));
  const checks = { thirds: th.every(x => x.total > 0), last: last.total > 0, t: all.t >= BAR.t, random: beats >= BAR.random };
  return { trades: tr.n, won: tr.won, perTrade: tr.mean, all, thirds: th, last, beatsRandom: beats, checks, pass: n > 0 && Object.values(checks).every(Boolean) }; }
// FORWARD LEDGER: { days: ['2026-12-29', ...] (days already looked at), trades: [{ d, side, a, hi, lo, entry, exit, net }] }.
// A day is looked at ONCE (the first run that has its 00:00 UTC price and a read for it); its bet is written then and only graded later, never rewritten.
export function ledgerAdd(L, S) { L = { days: [...(L?.days || [])], trades: (L?.trades || []).map(x => ({ ...x })) }; const seen = new Set(L.days), v = VERSIONS[0], A = series(S, v);
  for (const t of A.keys()) { const d = day(t); if (d < FORWARD_FROM || seen.has(d)) continue; const r = read(A, t, v), e = S.cbo[ix(S, t)]; if (!r || !(e > 0)) continue; seen.add(d); L.days.push(d);
    if (r.side) L.trades.push({ d, side: r.side, a: Math.round(r.a * 1e6) / 1e6, hi: Math.round(r.hi * 1000) / 1000, lo: Math.round(r.lo * 1000) / 1000, entry: e, exit: null, net: null }); }
  for (const x of L.trades) if (x.net == null) { const e = S.cbo[ix(S, Date.parse(x.d + 'T00:00:00Z') / 1000 + v.hold)]; if (e > 0) { x.exit = e; x.net = Math.round((x.side * (e / x.entry - 1) - COST_USD / x.entry) * 1e6) / 1e6; } }
  return L; }
export function forward(L) { const done = (L?.trades || []).filter(x => x.net != null), s = stats(done.map(x => x.net));
  return { from: FORWARD_FROM, days: (L?.days || []).length, trades: done.length, open: (L?.trades || []).length - done.length, total: s.total, t: s.t, won: s.won, last: (L?.trades || []).slice(-12).map(x => ({ d: x.d, side: x.side > 0 ? 'UP' : 'DOWN', net: x.net == null ? null : Math.round(x.net * 1000) / 10 })) }; }
