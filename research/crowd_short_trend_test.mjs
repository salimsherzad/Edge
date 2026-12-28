// CROWD SHORTS vs THE 4-HOUR TREND / NEW YORK HOURS (Ultron, Dec 28). Asked by the 4:52 AM market watch on the board (Crowd shorts against the
// 4h uptrend: 7 since Dec 18, 1 win; NY-hours shorts 6 losses in a row). RULES FIXED BEFORE THE RUN (written from the board request):
//  S4 = skip a Crowd SHORT unless the last closed 4h Supertrend (10, 3; 4h built from 1h, UTC-aligned) points DOWN, OR the 4h structure makes
//       lower lows (lowest low of the last 6 closed 4h bars below the lowest low of the 6 before them). Longs untouched.
//  NY = skip a Crowd SHORT that opens 8am-4pm New York time (DST-correct). Longs untouched.
//  Pass bar = same as crowd_box_test.mjs: unseen years 2023-06-20 -> 2026-06-01, total higher than the live rule, better $/trade in 4+ of 6
//  periods, no period worse by more than $15 a trade, skipped trades lose more than 90% of random skips of the same count. Jun-Dec 2026 shown only.
// Signal = live Crowd rule unchanged (15m Supertrend flip + funding filter, stop 1.5 x 1h ATR, opposite flip or 24 h, $30 per BTC).
// Run: node research/fetch_crowd_years.mjs && node research/crowd_short_trend_test.mjs -> research/crowd_short_trend_results.json
import fs from 'fs'; import vm from 'node:vm';
const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL('../engine.js', import.meta.url), 'utf8'), ctx); const E = ctx.window.E;
const { c15, c60, fund } = JSON.parse(fs.readFileSync(new URL('data_crowd_years.json', import.meta.url))), COST = 30, st = E.supertrend(c15).dir;
const lb = (arr, t) => { let lo = 0, hi = arr.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m].t <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
const atrT = []; { let v = 0; c60.forEach((b, i) => { const p = c60[i - 1]; const tr = p ? Math.max(b.h - b.l, Math.abs(b.h - p.c), Math.abs(b.l - p.c)) : b.h - b.l; v = i ? (v * 13 + tr) / 14 : tr; atrT.push({ t: b.t + 3600, v }); }); }
const atrAt = t => { const i = lb(atrT, t); return i >= 0 ? atrT[i].v : 0; };
const avg8 = fund.map((x, i) => fund.slice(Math.max(0, i - 7), i + 1).reduce((a, y) => a + y.f, 0) / Math.min(8, i + 1));
const fp = t => { const i = lb(fund, t); if (i < 720) return null; const w = avg8.slice(i - 720, i + 1); return w.filter(x => x < avg8[i]).length / w.length; };
// 4h bars from 1h, UTC-aligned, complete bars only
const c4 = []; { const m = new Map(); for (const b of c60) { const k = Math.floor(b.t / 14400) * 14400; const x = m.get(k); if (!x) m.set(k, { t: k, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v, n: 1 }); else { x.h = Math.max(x.h, b.h); x.l = Math.min(x.l, b.l); x.c = b.c; x.v += b.v; x.n++; } } for (const x of [...m.values()].sort((a, b) => a.t - b.t)) if (x.n === 4) c4.push(x); }
const st4 = E.supertrend(c4).dir;
function trade(i, d, hold = 24) { const tc = c15[i].t + 900, a = atrAt(tc), e = c15[i].c, stop = e - d * 1.5 * a;
  for (let j = i + 1; j < c15.length; j++) { const x = c15[j], end = x.t + 900; if (d > 0 ? x.l <= stop : x.h >= stop) return { i, t: tc, d, e, a, pnl: -1.5 * a - COST, how: 'stop', end };
    if (st[j] === -d) return { i, t: tc, d, e, a, pnl: (x.c - e) * d - COST, how: 'flip', end }; if (end - tc >= hold * 3600) return { i, t: tc, d, e, a, pnl: (x.c - e) * d - COST, how: 'time', end }; } return null; }
function tf4(T) { const j = lb(c4, T.t - 14400); if (j < 12) return null; let a = 1e18, b = 1e18; for (let k = j - 5; k <= j; k++) a = Math.min(a, c4[k].l); for (let k = j - 11; k <= j - 6; k++) b = Math.min(b, c4[k].l); return { down: st4[j] < 0, ll: a < b }; }
const nyH = t => +new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hour12: false }).format(new Date(t * 1000)) % 24;
const skipF = { S4: x => x.d < 0 && x.f4 != null && !(x.f4.down || x.f4.ll), NY: x => x.d < 0 && x.ny >= 8 && x.ny < 16 };
function run(filter) { const out = []; let busy = 0;
  for (let i = 40; i < c15.length; i++) { if (st[i] === st[i - 1]) continue; const d = st[i], tc = c15[i].t + 900; if (tc < busy) continue; const p = fp(tc); if (p == null) continue;
    if (filter && !(d > 0 ? p < 0.5 : p > 0.5)) continue; const T = trade(i, d); if (!T) break; T.f4 = tf4(T); T.ny = nyH(T.t); out.push(T); busy = T.end; } return out; }
const day = t => new Date(t * 1000).toISOString().slice(0, 10), Ts = s => Date.parse(s + 'T00:00:00Z') / 1000, A = Ts('2023-06-20'), B = Ts('2026-06-02'), P = [...Array(7)].map((_, k) => A + k * (B - A) / 6);
const S = a => { const n = a.length, tot = a.reduce((x, b) => x + b.pnl, 0); return { n, won: n ? Math.round(100 * a.filter(b => b.pnl > 0).length / n) : 0, per: n ? Math.round(tot / n) : 0, total: Math.round(tot) }; };
const un = a => a.filter(x => x.t >= A && x.t < B), sn = a => a.filter(x => x.t >= B), per = a => P.slice(0, 6).map((p, k) => S(a.filter(x => x.t >= p && x.t < P[k + 1])));
let seed = 9; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const out = { run: new Date().toISOString(), unseen: [day(A), day(B)], sets: {} };
for (const [name, filt] of [['Crowd (LIVE)', 1], ['every flip', 0]]) { const all = run(filt), U = un(all), base = S(U), bp = per(U), o = out.sets[name] = { live: { unseen: base, periods: bp.map(x => x.per), seen2026: S(sn(all)) }, sides: {}, filters: {} };
  for (const [lab, f] of [['longs', x => x.d > 0], ['shorts', x => x.d < 0], ['shorts, 4h up + no lower lows', skipF.S4], ['shorts, NY hours', skipF.NY], ['shorts, 4h down or lower lows', x => x.d < 0 && x.f4 && (x.f4.down || x.f4.ll)]]) o.sides[lab] = { unseen: S(U.filter(f)), seen2026: S(sn(all).filter(f)) };
  for (const [fn, sf] of Object.entries(skipF)) { const keep = U.filter(x => !sf(x)), skip = U.filter(sf), kp = per(keep), sk = S(skip);
    const better = kp.filter((x, k) => x.per > bp[k].per).length, worst = Math.min(...kp.map((x, k) => x.per - bp[k].per)); let beat = 0; const N = 2000;
    for (let r = 0; r < N; r++) { const idx = new Set(); while (idx.size < skip.length) idx.add(Math.floor(rnd() * U.length)); let s = 0; for (const q of idx) s += U[q].pnl; if (sk.total < s) beat++; }
    o.filters[fn] = { kept: S(keep), skipped: sk, periods: kp.map(x => x.per), periodsBetter: better, worstPeriodDiff: worst, skipsWorseThanRandomPct: Math.round(100 * beat / N), seen2026: { kept: S(sn(all).filter(x => !sf(x))), skipped: S(sn(all).filter(sf)) },
      pass: S(keep).total > base.total && better >= 4 && worst >= -15 && 100 * beat / N >= 90 }; }
  console.log('\n' + name, 'UNSEEN live', JSON.stringify(base), 'periods', bp.map(x => x.per).join(' / '), '| Jun-Dec 2026', JSON.stringify(o.live.seen2026));
  for (const [k, v] of Object.entries(o.sides)) console.log('  ', k.padEnd(32), 'unseen', JSON.stringify(v.unseen), '| 2026', JSON.stringify(v.seen2026));
  for (const [k, v] of Object.entries(o.filters)) console.log(' ', k, 'kept', JSON.stringify(v.kept), 'skipped', JSON.stringify(v.skipped), 'periods', v.periods.join(' / '), 'better', v.periodsBetter, 'worst', v.worstPeriodDiff, 'vsRandom', v.skipsWorseThanRandomPct + '%', 'PASS', v.pass, '| 2026', JSON.stringify(v.seen2026)); }
fs.writeFileSync(new URL('crowd_short_trend_results.json', import.meta.url), JSON.stringify(out, null, 1));
