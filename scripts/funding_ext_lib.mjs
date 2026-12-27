// CROWD FEE EXTREMES (funding-rate extremes) - pure maths, shared by research/funding_ext/test.mjs and the selftest. No orders, no keys.
// What it is: on a perpetual future the side that is crowded pays a fee ("funding") to the other side every few hours. A very high fee = many
// leveraged buyers; a very low / negative fee = many leveraged sellers. Idea from outside: BIS Working Paper 1087 "Crypto carry" (Schmeling,
// Schrimpf, Todorov, 2023) reports that a high futures premium tends to come before forced selling. So: bet AGAINST the crowd when the fee is extreme.
// This is a different family from the robot's Crowd signal (a 15-minute trend flip filtered by Bitcoin's fee): here the fee alone decides, on 10 coins.
// RULES FIXED BEFORE THE FIRST RUN (Dec 27 2026), nothing tuned:
//   coins = the 10 large Coinbase coins of research/daily_crypto.json; fee = Binance USDT perpetual funding (public monthly files; newest weeks from OKX);
//   every day 00:00 UTC: F = fee paid per day, averaged over the payments of the 3 days BEFORE that moment (6+ payments needed);
//   compared with the coin's own F on the 90 days before (80+ needed): SHORT when fewer than 10% of those days were as high or higher,
//   LONG when fewer than 10% were as low or lower; entry = Coinbase daily open (00:00 UTC), exit = next day's open; $1 a trade;
//   cost 0.10% a round trip; fee payments received / paid during the day are NOT counted.
//   VERDICT RULE = cut 10%, hold 1 day. Other cuts / a 3-day hold are shown, they decide nothing.
//   PASS = profit after cost in all 3 thirds (by trading day) AND in the last 365 days AND t >= 2 (by day) AND ahead of 95% of random days
//   (same coins, same number of long and short days per coin, before cost).
//   Forward record = signals for days on or after FORWARD_FROM, written down the day they appear and never rewritten.
export const COINS = ['BTC-USD', 'ETH-USD', 'SOL-USD', 'LTC-USD', 'BCH-USD', 'LINK-USD', 'XRP-USD', 'DOGE-USD', 'ADA-USD', 'AVAX-USD'];
export const WIN_DAYS = 3, HIST_DAYS = 90, MIN_HIST = 80, MIN_PAY = 6, CUT = 0.10, HOLD = 1, COST = 0.001, FORWARD_FROM = '2026-12-28';
export const BAR = { thirds: 3, lastDays: 365, t: 2, random: 95 };
export const VERSIONS = [{ id: 'rule', cut: CUT, hold: HOLD, verdict: true }, { id: 'cut5', cut: 0.05, hold: 1 }, { id: 'cut20', cut: 0.20, hold: 1 }, { id: 'hold3', cut: CUT, hold: 3 }];
export const DAY = 86400;
export const day = t => new Date(t * 1000).toISOString().slice(0, 10);
export const binanceSym = c => c.replace('-USD', 'USDT'), okxSym = c => c.replace('-USD', '-USDT-SWAP');
// pay = [[time in seconds, rate], ...] sorted by time. Fee per day over the WIN_DAYS before t (payments at t itself are NOT used).
export function feeAt(pay, t, lo0 = 0) { let lo = lo0; while (lo < pay.length && pay[lo][0] < t - WIN_DAYS * DAY) lo++; let s = 0, n = 0, i = lo; for (; i < pay.length && pay[i][0] < t; i++) { s += pay[i][1]; n++; } return { f: n >= MIN_PAY ? s / WIN_DAYS : null, lo }; }
// per coin: Map(day time -> F) for every 00:00 UTC in days[]
export function feeSeries(pay, days) { const m = new Map(); let lo = 0; for (const t of days) { const x = feeAt(pay, t, lo); lo = x.lo; if (x.f != null) m.set(t, x.f); } return m; }
// the day's read: side +1 long / -1 short / 0 none; hi = share of the 90 days before with a fee as high or higher, lo = as low or lower
export function read(F, t, cut = CUT) { const f = F.get(t); if (f == null) return null; let n = 0, ge = 0, le = 0; for (let k = 1; k <= HIST_DAYS; k++) { const h = F.get(t - k * DAY); if (h == null) continue; n++; if (h >= f) ge++; if (h <= f) le++; }
  if (n < MIN_HIST) return null; const hi = ge / n, lo = le / n; return { f, n, hi, lo, side: hi < cut ? -1 : lo < cut ? 1 : 0 }; }
// every trade of one version. D = { coin: [{ t, o }] } daily candles, PAY = { coin: pay }. openToo = also the signals whose exit price is not there yet (net null)
export function trades(D, PAY, v = VERSIONS[0], coins = COINS, openToo = false) { const out = [], elig = {};
  for (const c of coins) { const O = new Map(); for (const b of D[c] || []) if (b.t % DAY === 0 && b.o > 0) O.set(b.t, b.o); const days = [...O.keys()].sort((a, b) => a - b), F = feeSeries(PAY[c] || [], days); elig[c] = [];
    for (const t of days) { const r = read(F, t, v.cut); if (!r) continue; const e = O.get(t), x = O.get(t + v.hold * DAY); if (!(x > 0)) { if (openToo && r.side) out.push({ t, c, side: r.side, f: r.f, hi: r.hi, lo: r.lo, entry: e, gross: null, net: null }); continue; }
      const mv = x / e - 1; elig[c].push(mv); if (r.side) out.push({ t, c, side: r.side, f: r.f, hi: r.hi, lo: r.lo, entry: e, exit: x, gross: r.side * mv, net: r.side * mv - COST }); } }
  out.sort((a, b) => a.t - b.t || (a.c < b.c ? -1 : 1)); return { rows: out, elig }; }
export function stats(a) { const n = a.length; if (!n) return { n: 0, total: 0, mean: 0, t: 0, drop: 0, won: 0 }; const tot = a.reduce((x, y) => x + y, 0), m = tot / n, sd = n > 1 ? Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (n - 1)) : 0;
  let cum = 0, pk = 0, dd = 0; for (const r of a) { cum += r; pk = Math.max(pk, cum); dd = Math.max(dd, pk - cum); }
  const r1 = v => Math.round(v * 1000) / 10; return { n, total: r1(tot), mean: Math.round(m * 10000) / 100, t: sd > 0 ? Math.round(m / (sd / Math.sqrt(n)) * 100) / 100 : 0, drop: r1(dd), won: Math.round(a.filter(v => v > 0).length / n * 100) }; }
// trades of one entry day share the day's market move: the day (sum of its trades) is the unit for luck (t) and for the thirds
export function byDay(rows, key = 'net') { const m = new Map(); for (const r of rows) if (r[key] != null) m.set(r.t, (m.get(r.t) || 0) + r[key]); return [...m.entries()].sort((a, b) => a[0] - b[0]).map(([t, v]) => ({ t, v })); }
// luck check: per coin the same number of long and short days, on random days the coin could be traded, before cost. Share of random runs the rule beats.
export function luck(rows, elig, reps = 2000, seed0 = 11) { let seed = seed0; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; const done = rows.filter(r => r.gross != null), gross = done.reduce((a, r) => a + r.gross, 0), cnt = {};
  for (const r of done) { cnt[r.c] ||= { L: 0, S: 0 }; cnt[r.c][r.side > 0 ? 'L' : 'S']++; } let beat = 0;
  for (let i = 0; i < reps; i++) { let s = 0; for (const c in cnt) { const a = elig[c], n = a.length, k = Math.min(n, cnt[c].L + cnt[c].S), ix = new Set(); while (ix.size < k) ix.add(Math.floor(rnd() * n)); let j = 0; for (const z of ix) s += (j++ < cnt[c].L ? 1 : -1) * a[z]; } if (gross > s) beat++; }
  return Math.round(beat / reps * 1000) / 10; }
export function judge(rows, beats, lastT = null) { const done = rows.filter(r => r.net != null), d = byDay(done), n = d.length, th = [0, 1, 2].map(i => stats(d.slice(Math.floor(i * n / 3), Math.floor((i + 1) * n / 3)).map(x => x.v)));
  const all = stats(d.map(x => x.v)), end = lastT ?? (n ? d[n - 1].t : 0), last = stats(d.filter(x => x.t > end - BAR.lastDays * DAY).map(x => x.v)), tr = stats(done.map(r => r.net));
  const checks = { thirds: th.every(x => x.total > 0), last: last.total > 0, t: all.t >= BAR.t, random: beats >= BAR.random };
  return { trades: tr.n, won: tr.won, perTrade: tr.mean, all, thirds: th, last, beatsRandom: beats, checks, pass: n > 0 && Object.values(checks).every(Boolean) }; }
// FORWARD LEDGER: { days: ['2026-12-28', ...] (days already looked at), trades: [{ d, c, side, f, hi, lo, entry, exit, net }] }.
// A day is looked at ONCE (the first run that has its 00:00 UTC candle); its signals are written then and only graded later, never rewritten.
export function ledgerAdd(L, D, PAY, coins = COINS) { L = { days: [...(L?.days || [])], trades: (L?.trades || []).map(x => ({ ...x })) }; const seen = new Set(L.days), v = VERSIONS[0], all = trades(D, PAY, v, coins, true).rows;
  const have = new Set(); for (const c of coins) for (const b of D[c] || []) if (b.t % DAY === 0 && b.o > 0) have.add(b.t);
  for (const t of [...have].sort((a, b) => a - b)) { const d = day(t); if (d < FORWARD_FROM || seen.has(d)) continue; seen.add(d); L.days.push(d);
    for (const r of all) if (r.t === t) L.trades.push({ d, c: r.c, side: r.side, f: r.f, hi: Math.round(r.hi * 1000) / 1000, lo: Math.round(r.lo * 1000) / 1000, entry: r.entry, exit: null, net: null }); }
  for (const x of L.trades) if (x.net == null) { const b = (D[x.c] || []).find(b => day(b.t) === x.d), e = b && (D[x.c] || []).find(q => q.t === b.t + HOLD * DAY); if (e && e.o > 0) { x.exit = e.o; x.net = Math.round((x.side * (e.o / x.entry - 1) - COST) * 1e6) / 1e6; } }
  return L; }
export function forward(L) { const done = (L?.trades || []).filter(x => x.net != null), d = byDay(done.map(x => ({ t: Date.parse(x.d) / 1000, net: x.net }))), s = stats(d.map(x => x.v));
  return { from: FORWARD_FROM, days: (L?.days || []).length, trades: done.length, open: (L?.trades || []).length - done.length, total: s.total, t: s.t, won: stats(done.map(x => x.net)).won, last: (L?.trades || []).slice(-12).map(x => ({ d: x.d, coin: x.c.replace('-USD', ''), side: x.side > 0 ? 'UP' : 'DOWN', net: x.net == null ? null : Math.round(x.net * 1000) / 10 })) }; }
