// LONGS INTO A SHORT SQUEEZE (Ultron, Dec 22). Market watch Dec 21-22: after a rally where futures open interest FELL while price ROSE
// (shorts covering, no new buyers), 4 longs below a held supply were all stopped. Theory: such longs fail more often.
// Signal = the live Crowd rule, unchanged (same code as crowd_years.mjs). Open interest = Binance BTCUSDT perpetual, hourly (fetch_oi_years.mjs).
// SQUEEZE LONG = a long whose prior 3 hours had price up (15m close now vs 3 h before) AND open interest down (last full hour vs 3 h before).
// Mirror shown for information only: FLUSH SHORT = short after price down AND open interest down (longs closing).
// FIXED BEFORE THE RUN. Unseen years 2023-06-20 -> 2026-06-01, six equal periods. O3 = skip squeeze longs. PASSES if on the unseen years:
//  total higher than the live rule, better $/trade in 4+ of 6 periods, no period worse by more than $15 a trade, and the skipped longs lose
//  more than 90% of random skips of the same count drawn from all longs. Jun-Dec 2026 shown, never used to decide.
// Run: node research/fetch_crowd_years.mjs && node research/fetch_oi_years.mjs && node research/crowd_oi_test.mjs -> research/crowd_oi_results.json
import fs from 'fs'; import vm from 'node:vm';
const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL('../engine.js', import.meta.url), 'utf8'), ctx); const E = ctx.window.E;
const { c15, c60, fund } = JSON.parse(fs.readFileSync(new URL('data_crowd_years.json', import.meta.url))), OI = JSON.parse(fs.readFileSync(new URL('data_oi_years.json', import.meta.url))), COST = 30, st = E.supertrend(c15).dir;
const lb = (arr, t, k = x => x.t) => { let lo = 0, hi = arr.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (k(arr[m]) <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
const atrT = []; { let v = 0; c60.forEach((b, i) => { const p = c60[i - 1]; const tr = p ? Math.max(b.h - b.l, Math.abs(b.h - p.c), Math.abs(b.l - p.c)) : b.h - b.l; v = i ? (v * 13 + tr) / 14 : tr; atrT.push({ t: b.t + 3600, v }); }); }
const atrAt = t => { const i = lb(atrT, t); return i >= 0 ? atrT[i].v : 0; };
const avg8 = fund.map((x, i) => fund.slice(Math.max(0, i - 7), i + 1).reduce((a, y) => a + y.f, 0) / Math.min(8, i + 1));
const fp = t => { const i = lb(fund, t); if (i < 720) return null; const w = avg8.slice(i - 720, i + 1); return w.filter(x => x < avg8[i]).length / w.length; };
function trade(i, d, hold = 24) { const tc = c15[i].t + 900, a = atrAt(tc), e = c15[i].c, stop = e - d * 1.5 * a;
  for (let j = i + 1; j < c15.length; j++) { const x = c15[j], end = x.t + 900; if (d > 0 ? x.l <= stop : x.h >= stop) return { i, t: tc, d, e, pnl: -1.5 * a - COST, end };
    if (st[j] === -d) return { i, t: tc, d, e, pnl: (x.c - e) * d - COST, end }; if (end - tc >= hold * 3600) return { i, t: tc, d, e, pnl: (x.c - e) * d - COST, end }; } return null; }
const oiAt = t => { const k = lb(OI, t, x => x[0]); return k >= 0 && t - OI[k][0] <= 3600 ? OI[k][1] : null; };
function tag(T) { const a = oiAt(T.t), b = oiAt(T.t - 3 * 3600), j = T.i - 12; if (a == null || b == null || j < 0) return null; const dp = c15[T.i].c - c15[j].c, doi = a / b - 1;
  return { dp, doi, squeezeLong: T.d > 0 && dp > 0 && doi < 0, flushShort: T.d < 0 && dp < 0 && doi < 0 }; }
function run(filter) { const out = []; let busy = 0;
  for (let i = 40; i < c15.length; i++) { if (st[i] === st[i - 1]) continue; const d = st[i], tc = c15[i].t + 900; if (tc < busy) continue; const p = fp(tc); if (p == null) continue;
    if (filter && !(d > 0 ? p < 0.5 : p > 0.5)) continue; const T = trade(i, d); if (!T) break; T.tag = tag(T); out.push(T); busy = T.end; } return out; }
const day = t => new Date(t * 1000).toISOString().slice(0, 10), Ts = s => Date.parse(s + 'T00:00:00Z') / 1000, A = Ts('2023-06-20'), B = Ts('2026-06-02'), P = [...Array(7)].map((_, k) => A + k * (B - A) / 6);
const S = a => { const n = a.length, tot = a.reduce((x, b) => x + b.pnl, 0); return { n, won: n ? Math.round(100 * a.filter(b => b.pnl > 0).length / n) : 0, per: n ? Math.round(tot / n) : 0, total: Math.round(tot) }; };
const un = a => a.filter(x => x.t >= A && x.t < B), sn = a => a.filter(x => x.t >= B), per = a => P.slice(0, 6).map((p, k) => S(a.filter(x => x.t >= p && x.t < P[k + 1])));
let seed = 13; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const out = { run: new Date().toISOString(), unseen: [day(A), day(B)], sets: {} };
for (const [name, filt] of [['Crowd (LIVE)', 1], ['every flip', 0]]) { const all = run(filt), U = un(all), base = S(U), bp = per(U), L = U.filter(x => x.d > 0), Sh = U.filter(x => x.d < 0);
  const isSq = x => x.tag && x.tag.squeezeLong, isFl = x => x.tag && x.tag.flushShort, keep = U.filter(x => !isSq(x)), skip = U.filter(isSq), kp = per(keep), sk = S(skip);
  const better = kp.filter((x, k) => x.per > bp[k].per).length, worst = Math.min(...kp.map((x, k) => x.per - bp[k].per)); let beat = 0; const N = 2000;
  for (let r = 0; r < N; r++) { const idx = new Set(); while (idx.size < skip.length) idx.add(Math.floor(rnd() * L.length)); let s = 0; for (const q of idx) s += L[q].pnl; if (sk.total < s) beat++; }
  const o = out.sets[name] = { live: { unseen: base, periods: bp.map(x => x.per), seen2026: S(sn(all)), tagged: U.filter(x => x.tag).length },
    longs: { squeeze: S(L.filter(isSq)), other: S(L.filter(x => !isSq(x))), seen2026: { squeeze: S(sn(all).filter(isSq)), other: S(sn(all).filter(x => x.d > 0 && !isSq(x))) } },
    shortsInfo: { flush: S(Sh.filter(isFl)), other: S(Sh.filter(x => !isFl(x))) },
    O3: { kept: S(keep), skipped: sk, periods: kp.map(x => x.per), skippedByPeriod: per(skip).map(x => x.per), periodsBetter: better, worstPeriodDiff: worst, skipsWorseThanRandomPct: Math.round(100 * beat / N), pass: S(keep).total > base.total && better >= 4 && worst >= -15 && 100 * beat / N >= 90 } };
  console.log('\n' + name, 'UNSEEN live', JSON.stringify(base), 'periods', bp.map(x => x.per).join(' / '), '| tagged', o.live.tagged, '| Jun-Dec 2026', JSON.stringify(o.live.seen2026));
  console.log('  longs: squeeze', JSON.stringify(o.longs.squeeze), 'other', JSON.stringify(o.longs.other), '| 2026', JSON.stringify(o.longs.seen2026));
  console.log('  shorts (info): flush', JSON.stringify(o.shortsInfo.flush), 'other', JSON.stringify(o.shortsInfo.other));
  console.log('  O3 kept', JSON.stringify(o.O3.kept), 'periods', o.O3.periods.join(' / '), 'skipped by period', o.O3.skippedByPeriod.join(' / '), 'better', better, 'worst', worst, 'vsRandom', o.O3.skipsWorseThanRandomPct + '%', 'PASS', o.O3.pass); }
// HOLDOUT (rule fixed after the unseen-years run showed flush shorts also lose, before looking at 2026): skip squeeze longs AND flush shorts;
// judged on Jun 2 - Dec 21 2026 only. Bar: kept $/trade above live overall AND in both halves, skipped worse than 90% of random skips.
out.holdout = {}; for (const [name, filt] of [['Crowd (LIVE)', 1], ['every flip', 0]]) { const H = sn(run(filt)), bad = x => x.tag && (x.tag.squeezeLong || x.tag.flushShort), mid = H[H.length >> 1].t;
  const half = (a, k) => a.filter(x => k ? x.t >= mid : x.t < mid), keep = H.filter(x => !bad(x)), skip = H.filter(bad); let beat = 0;
  for (let r = 0; r < 2000; r++) { const idx = new Set(); while (idx.size < skip.length) idx.add(Math.floor(rnd() * H.length)); let s = 0; for (const q of idx) s += H[q].pnl; if (S(skip).total < s) beat++; }
  const h = out.holdout[name] = { live: S(H), kept: S(keep), skipped: S(skip), halvesLive: [S(half(H, 0)).per, S(half(H, 1)).per], halvesKept: [S(half(keep, 0)).per, S(half(keep, 1)).per], skipsWorseThanRandomPct: Math.round(beat / 20), flushShorts: S(H.filter(x => x.tag && x.tag.flushShort)) };
  h.pass = h.kept.per > h.live.per && h.halvesKept[0] > h.halvesLive[0] && h.halvesKept[1] > h.halvesLive[1] && h.skipsWorseThanRandomPct >= 90; console.log('HOLDOUT', name, JSON.stringify(h)); }
fs.writeFileSync(new URL('crowd_oi_results.json', import.meta.url), JSON.stringify(out, null, 1));
