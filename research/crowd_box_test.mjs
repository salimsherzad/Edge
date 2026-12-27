// BOX + WRONG-SIDE ZONE (Ultron, Dec 27). Market watch Dec 24-26: with BTC boxed at 48,620-50,240 every Crowd entry lost (4 in a row,
// shorts opened on held demand, longs under supply). Rule queued on the board Dec 26, FIXED BEFORE THE RUN:
//  BX = skip a Crowd entry when (a) the last 12 four-hour bars (48 closed 1h bars) span under 3.5% of price (a box) AND (b) the entry has
//  room < 0.5 x 1h ATR to the nearest opposite zone (same room measure as crowd_room_test.mjs: long under supply, short on demand).
//  "box only" is shown too and decides nothing. Pass bar = same as crowd_room_test.mjs: on the unseen years 2023-06-20 -> 2026-06-01 total
//  higher than the live rule, better $/trade in 4+ of 6 periods, no period worse by more than $15 a trade, skipped trades lose more than
//  90% of random skips of the same count. Jun-Dec 2026 (where Crowd was built and the idea was seen) is shown, never used to decide.
//  WORLD IDEA, also fixed before the run: CHOP = skip when the 1h Choppiness Index (E.W. Dreiss; 14 closed 1h bars,
//  100*log10(sum of true ranges / (highest high - lowest low)) / log10(14)) is above 61.8, the standard "market is ranging" level traders
//  use to keep trend-following systems out of chop. Same pass bar, judged on its own.
// Signal = live Crowd rule unchanged (15m Supertrend flip + funding filter, stop 1.5 x 1h ATR, opposite flip or 24 h, $30 per BTC).
// Run: node research/fetch_crowd_years.mjs && node research/crowd_box_test.mjs -> research/crowd_box_results.json
import fs from 'fs'; import vm from 'node:vm';
const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL('../engine.js', import.meta.url), 'utf8'), ctx); const E = ctx.window.E;
const { c15, c60, fund } = JSON.parse(fs.readFileSync(new URL('data_crowd_years.json', import.meta.url))), COST = 30, st = E.supertrend(c15).dir;
const lb = (arr, t) => { let lo = 0, hi = arr.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m].t <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
const atrT = []; { let v = 0; c60.forEach((b, i) => { const p = c60[i - 1]; const tr = p ? Math.max(b.h - b.l, Math.abs(b.h - p.c), Math.abs(b.l - p.c)) : b.h - b.l; v = i ? (v * 13 + tr) / 14 : tr; atrT.push({ t: b.t + 3600, v }); }); }
const atrAt = t => { const i = lb(atrT, t); return i >= 0 ? atrT[i].v : 0; };
const avg8 = fund.map((x, i) => fund.slice(Math.max(0, i - 7), i + 1).reduce((a, y) => a + y.f, 0) / Math.min(8, i + 1));
const fp = t => { const i = lb(fund, t); if (i < 720) return null; const w = avg8.slice(i - 720, i + 1); return w.filter(x => x < avg8[i]).length / w.length; };
function trade(i, d, hold = 24) { const tc = c15[i].t + 900, a = atrAt(tc), e = c15[i].c, stop = e - d * 1.5 * a;
  for (let j = i + 1; j < c15.length; j++) { const x = c15[j], end = x.t + 900; if (d > 0 ? x.l <= stop : x.h >= stop) return { i, t: tc, d, e, a, pnl: -1.5 * a - COST, how: 'stop', end };
    if (st[j] === -d) return { i, t: tc, d, e, a, pnl: (x.c - e) * d - COST, how: 'flip', end }; if (end - tc >= hold * 3600) return { i, t: tc, d, e, a, pnl: (x.c - e) * d - COST, how: 'time', end }; } return null; }
function room(T) { const j15 = T.i, j60 = lb(c60, T.t - 3600); if (j15 < 120 || j60 < 120) return null; let K;
  try { K = E.keyZones(c15.slice(j15 - 119, j15 + 1), c60.slice(j60 - 119, j60 + 1), T.e - T.d * 1.2 * T.a, null, null); } catch (e) { return null; } // shifted price so zones price sits inside are listed too
  const L = T.d > 0 ? K.sup.list : K.dem.list; let best = 99; for (const z of L) { if (T.d > 0 ? z.top <= T.e : z.bot >= T.e) continue; const dist = Math.max(0, T.d > 0 ? z.bot - T.e : T.e - z.top); best = Math.min(best, dist / T.a); } return best; }
function box(T) { const j = lb(c60, T.t - 3600); if (j < 48) return null; let hi = -1e18, lo = 1e18; for (let k = j - 47; k <= j; k++) { hi = Math.max(hi, c60[k].h); lo = Math.min(lo, c60[k].l); } return (hi - lo) / T.e; }
function chop(T) { const j = lb(c60, T.t - 3600); if (j < 15) return null; let tr = 0, hi = -1e18, lo = 1e18; for (let k = j - 13; k <= j; k++) { const b = c60[k], p = c60[k - 1]; tr += Math.max(b.h - b.l, Math.abs(b.h - p.c), Math.abs(b.l - p.c)); hi = Math.max(hi, b.h); lo = Math.min(lo, b.l); } return 100 * Math.log10(tr / (hi - lo)) / Math.log10(14); }
const skipF = { CHOP: x => x.chop != null && x.chop > 61.8,  BX: x => x.box != null && x.box < 0.035 && x.room != null && x.room < 0.5, 'box only': x => x.box != null && x.box < 0.035 };
function run(filter) { const out = []; let busy = 0;
  for (let i = 40; i < c15.length; i++) { if (st[i] === st[i - 1]) continue; const d = st[i], tc = c15[i].t + 900; if (tc < busy) continue; const p = fp(tc); if (p == null) continue;
    if (filter && !(d > 0 ? p < 0.5 : p > 0.5)) continue; const T = trade(i, d); if (!T) break; T.room = room(T); T.box = box(T); T.chop = chop(T); out.push(T); busy = T.end; } return out; }
const day = t => new Date(t * 1000).toISOString().slice(0, 10), Ts = s => Date.parse(s + 'T00:00:00Z') / 1000, A = Ts('2023-06-20'), B = Ts('2026-06-02'), P = [...Array(7)].map((_, k) => A + k * (B - A) / 6);
const S = a => { const n = a.length, tot = a.reduce((x, b) => x + b.pnl, 0); return { n, won: n ? Math.round(100 * a.filter(b => b.pnl > 0).length / n) : 0, per: n ? Math.round(tot / n) : 0, total: Math.round(tot) }; };
const un = a => a.filter(x => x.t >= A && x.t < B), sn = a => a.filter(x => x.t >= B), per = a => P.slice(0, 6).map((p, k) => S(a.filter(x => x.t >= p && x.t < P[k + 1])));
let seed = 9; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const out = { run: new Date().toISOString(), unseen: [day(A), day(B)], note: 'Skipping a trade does not move the next entry (simple and slightly kind to the filter: a kept trade cannot start during a skipped one in the live robot either way, because the robot would have been flat).', sets: {} };
for (const [name, filt] of [['Crowd (LIVE)', 1], ['every flip', 0]]) { const all = run(filt), U = un(all), base = S(U), bp = per(U), o = out.sets[name] = { live: { unseen: base, periods: bp.map(x => x.per), seen2026: S(sn(all)) }, buckets: {}, filters: {} };
  for (const [lab, lo, hi] of [['box < 3.5%', 0, 0.035], ['3.5 - 6%', 0.035, 0.06], ['6 - 10%', 0.06, 0.1], ['10%+', 0.1, 9]]) o.buckets[lab] = { unseen: S(U.filter(x => x.box != null && x.box >= lo && x.box < hi)), seen2026: S(sn(all).filter(x => x.box != null && x.box >= lo && x.box < hi)) };
  for (const [fn, sf] of Object.entries(skipF)) { const keep = U.filter(x => !sf(x)), skip = U.filter(sf), kp = per(keep), sk = S(skip);
    const better = kp.filter((x, k) => x.per > bp[k].per).length, worst = Math.min(...kp.map((x, k) => x.per - bp[k].per)); let beat = 0; const N = 2000;
    for (let r = 0; r < N; r++) { const idx = new Set(); while (idx.size < skip.length) idx.add(Math.floor(rnd() * U.length)); let s = 0; for (const q of idx) s += U[q].pnl; if (sk.total < s) beat++; }
    o.filters[fn] = { kept: S(keep), skipped: sk, periods: kp.map(x => x.per), periodsBetter: better, worstPeriodDiff: worst, skipsWorseThanRandomPct: Math.round(100 * beat / N), seen2026: { kept: S(sn(all).filter(x => !sf(x))), skipped: S(sn(all).filter(sf)) },
      pass: S(keep).total > base.total && better >= 4 && worst >= -15 && 100 * beat / N >= 90, decides: fn !== 'box only' }; }
  console.log('\n' + name, 'UNSEEN live', JSON.stringify(base), 'periods', bp.map(x => x.per).join(' / '), '| Jun-Dec 2026', JSON.stringify(o.live.seen2026));
  for (const [k, v] of Object.entries(o.buckets)) console.log('  48h span', k.padEnd(11), 'unseen', JSON.stringify(v.unseen), '| 2026', JSON.stringify(v.seen2026));
  for (const [k, v] of Object.entries(o.filters)) console.log(' ', k, 'kept', JSON.stringify(v.kept), 'skipped', JSON.stringify(v.skipped), 'periods', v.periods.join(' / '), 'better', v.periodsBetter, 'worst', v.worstPeriodDiff, 'vsRandom', v.skipsWorseThanRandomPct + '%', 'PASS', v.pass, '| 2026', JSON.stringify(v.seen2026)); }
fs.writeFileSync(new URL('crowd_box_results.json', import.meta.url), JSON.stringify(out, null, 1));
// Lead only (seen in this run, decides nothing): Crowd entries INSIDE a box, per unseen period.
{ const all = run(1), U = un(all).filter(x => x.box != null && x.box < 0.035); out.boxOnlyPeriods = per(U).map(x => ({ n: x.n, per: x.per })); console.log('box-only trades per period', JSON.stringify(out.boxOnlyPeriods));
  fs.writeFileSync(new URL('crowd_box_results.json', import.meta.url), JSON.stringify(out, null, 1)); }
