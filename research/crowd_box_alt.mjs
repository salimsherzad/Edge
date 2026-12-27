// BOX FINDING, OTHER BOX DEFINITIONS (Ultron, Dec 27 3 PM). Board Dec 27: "Crowd entries inside a 48h box are its best group on unseen
// years (+$33 a trade)" - asked to check against a different box definition before anyone builds on it. LEAD CHECK ONLY: decides nothing,
// no rule changes. Definitions FIXED BEFORE THE RUN:
//  B48  = original: last 48 closed 1h bars span < 3.5% of entry price
//  B24  = last 24 closed 1h bars span < 2.5% of entry price
//  BATR = last 48 closed 1h bars span < 8 x 1h ATR(14) (box measured in the market's own moves, not in %)
// The finding holds for a definition if box entries beat non-box entries per trade on the unseen years AND in 4+ of 6 periods.
// Signal = live Crowd rule unchanged (same trade() as crowd_box_test.mjs). Data: node research/fetch_crowd_years.mjs
import fs from 'fs'; import vm from 'node:vm';
const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL('../engine.js', import.meta.url), 'utf8'), ctx); const E = ctx.window.E;
const { c15, c60, fund } = JSON.parse(fs.readFileSync(new URL('data_crowd_years.json', import.meta.url))), COST = 30, st = E.supertrend(c15).dir;
const lb = (arr, t) => { let lo = 0, hi = arr.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m].t <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
const atrT = []; { let v = 0; c60.forEach((b, i) => { const p = c60[i - 1]; const tr = p ? Math.max(b.h - b.l, Math.abs(b.h - p.c), Math.abs(b.l - p.c)) : b.h - b.l; v = i ? (v * 13 + tr) / 14 : tr; atrT.push({ t: b.t + 3600, v }); }); }
const atrAt = t => { const i = lb(atrT, t); return i >= 0 ? atrT[i].v : 0; };
const avg8 = fund.map((x, i) => fund.slice(Math.max(0, i - 7), i + 1).reduce((a, y) => a + y.f, 0) / Math.min(8, i + 1));
const fp = t => { const i = lb(fund, t); if (i < 720) return null; const w = avg8.slice(i - 720, i + 1); return w.filter(x => x < avg8[i]).length / w.length; };
function trade(i, d, hold = 24) { const tc = c15[i].t + 900, a = atrAt(tc), e = c15[i].c, stop = e - d * 1.5 * a;
  for (let j = i + 1; j < c15.length; j++) { const x = c15[j], end = x.t + 900; if (d > 0 ? x.l <= stop : x.h >= stop) return { i, t: tc, d, e, a, pnl: -1.5 * a - COST, end };
    if (st[j] === -d) return { i, t: tc, d, e, a, pnl: (x.c - e) * d - COST, end }; if (end - tc >= hold * 3600) return { i, t: tc, d, e, a, pnl: (x.c - e) * d - COST, end }; } return null; }
const span = (T, n) => { const j = lb(c60, T.t - 3600); if (j < n) return null; let hi = -1e18, lo = 1e18; for (let k = j - n + 1; k <= j; k++) { hi = Math.max(hi, c60[k].h); lo = Math.min(lo, c60[k].l); } return hi - lo; };
const DEF = { B48: T => { const s = span(T, 48); return s == null ? null : s / T.e < 0.035; }, B24: T => { const s = span(T, 24); return s == null ? null : s / T.e < 0.025; }, BATR: T => { const s = span(T, 48); return s == null || !T.a ? null : s / T.a < 8; } };
const out = []; { let busy = 0; for (let i = 40; i < c15.length; i++) { if (st[i] === st[i - 1]) continue; const d = st[i], tc = c15[i].t + 900; if (tc < busy) continue; const p = fp(tc); if (p == null) continue;
  if (!(d > 0 ? p < 0.5 : p > 0.5)) continue; const T = trade(i, d); if (!T) break; out.push(T); busy = T.end; } }
const Ts = s => Date.parse(s + 'T00:00:00Z') / 1000, A = Ts('2023-06-20'), B = Ts('2026-06-02'), P = [...Array(7)].map((_, k) => A + k * (B - A) / 6);
const S = a => { const n = a.length, tot = a.reduce((x, b) => x + b.pnl, 0); return { n, per: n ? Math.round(tot / n) : 0 }; };
const U = out.filter(x => x.t >= A && x.t < B), N = out.filter(x => x.t >= B), res = { run: new Date().toISOString(), live: { unseen: S(U), seen2026: S(N) }, defs: {} };
for (const [k, f] of Object.entries(DEF)) { const inB = U.filter(x => f(x) === true), outB = U.filter(x => f(x) === false);
  const per = P.slice(0, 6).map((p, j) => { const a = inB.filter(x => x.t >= p && x.t < P[j + 1]), b = outB.filter(x => x.t >= p && x.t < P[j + 1]); return { box: S(a), rest: S(b) }; });
  const better = per.filter(x => x.box.n && x.box.per > x.rest.per).length;
  res.defs[k] = { unseenBox: S(inB), unseenRest: S(outB), periods: per.map(x => x.box.per + ' vs ' + x.rest.per + ' (' + x.box.n + ')'), periodsBoxBetter: better, holds: S(inB).per > S(outB).per && better >= 4,
    seen2026: { box: S(N.filter(x => f(x) === true)), rest: S(N.filter(x => f(x) === false)) } };
  console.log(k, JSON.stringify(res.defs[k])); }
fs.writeFileSync(new URL('crowd_box_alt_results.json', import.meta.url), JSON.stringify(res, null, 1));
