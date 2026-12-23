// HELD 1-HOUR ZONE RIGHT BEHIND THE ENTRY (Ultron, Dec 23). Market watch Dec 22: 4 shorts opened $0-70 above a 1h demand that had held 6x
// (4h + 1h trends up) were all stopped; the broad "room to the zone" filter failed on 3 unseen years (v12.97), so this is the NARROW version
// proposed on the board: SKIP a SHORT when entry is inside or within 0.25 x 1h-ATR above a 1-HOUR demand that held 4+ times; mirror for longs
// (inside or within 0.25 ATR below a 1h supply that held 4+ times). Zones = engine keyZones on 15m + 1h candles closed before entry.
// Signal = the live Crowd rule, unchanged (same code as crowd_room_test.mjs). FIXED BEFORE THE RUN: H4 = the rule above (decides);
// H3 = held 3+ (shown only). Same bar as v12.97: on the unseen years (2023-06-20 -> 2026-06-01, 6 periods) total higher than live,
// better $/trade in 4+ of 6 periods, no period worse by more than $15 a trade, skipped trades worse than 90%+ of random skips.
// Jun-Dec 2026 shown, never used to decide.
// Run: node research/fetch_crowd_years.mjs && node research/crowd_heldzone_test.mjs -> research/crowd_heldzone_results.json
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
function room(T, minTouch) { const j15 = T.i, j60 = lb(c60, T.t - 3600); if (j15 < 120 || j60 < 120) return null; let K;
  try { K = E.keyZones(c15.slice(j15 - 119, j15 + 1), c60.slice(j60 - 119, j60 + 1), T.e - T.d * 1.2 * T.a, null, null); } catch (e) { return null; } // shifted toward the zone BEHIND the entry so zones price sits in are listed
  const L = T.d < 0 ? K.dem.list : K.sup.list; let best = 99; for (const z of L) { if (z.tf !== 60 || (z.touch || 0) < minTouch) continue;
    if (T.d < 0 ? z.bot > T.e : z.top < T.e) continue; const dist = Math.max(0, T.d < 0 ? T.e - z.top : z.bot - T.e); best = Math.min(best, dist / T.a); } return best; }
function run(filter) { const out = []; let busy = 0;
  for (let i = 40; i < c15.length; i++) { if (st[i] === st[i - 1]) continue; const d = st[i], tc = c15[i].t + 900; if (tc < busy) continue; const p = fp(tc); if (p == null) continue;
    if (filter && !(d > 0 ? p < 0.5 : p > 0.5)) continue; const T = trade(i, d); if (!T) break; T.h4 = room(T, 4); T.h3 = room(T, 3); out.push(T); busy = T.end; } return out; }
const day = t => new Date(t * 1000).toISOString().slice(0, 10), Ts = s => Date.parse(s + 'T00:00:00Z') / 1000, A = Ts('2023-06-20'), B = Ts('2026-06-02'), P = [...Array(7)].map((_, k) => A + k * (B - A) / 6);
const S = a => { const n = a.length, tot = a.reduce((x, b) => x + b.pnl, 0); return { n, won: n ? Math.round(100 * a.filter(b => b.pnl > 0).length / n) : 0, per: n ? Math.round(tot / n) : 0, total: Math.round(tot) }; };
const un = a => a.filter(x => x.t >= A && x.t < B), sn = a => a.filter(x => x.t >= B), per = a => P.slice(0, 6).map((p, k) => S(a.filter(x => x.t >= p && x.t < P[k + 1])));
let seed = 9; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const out = { run: new Date().toISOString(), unseen: [day(A), day(B)], note: 'Skipping a trade does not move the next entry (simple and slightly kind to the filter: a kept trade cannot start during a skipped one in the live robot either way, because the robot would have been flat).', sets: {} };
for (const [name, filt] of [['Crowd (LIVE)', 1], ['every flip', 0]]) { const all = run(filt), U = un(all), base = S(U), bp = per(U), o = out.sets[name] = { live: { unseen: base, periods: bp.map(x => x.per), seen2026: S(sn(all)) }, filters: {} };
  for (const [fn, key] of [['H4', 'h4'], ['H3', 'h3']]) { const hit = x => x[key] != null && x[key] <= 0.25; const keep = U.filter(x => !hit(x)), skip = U.filter(hit), kp = per(keep), sk = S(skip);
    const better = kp.filter((x, k) => x.per > bp[k].per).length, worst = Math.min(...kp.map((x, k) => x.per - bp[k].per)); let beat = 0; const N = 2000;
    for (let r = 0; r < N && skip.length; r++) { const idx = new Set(); while (idx.size < skip.length) idx.add(Math.floor(rnd() * U.length)); let s = 0; for (const q of idx) s += U[q].pnl; if (sk.total < s) beat++; }
    o.filters[fn] = { kept: S(keep), skipped: sk, skippedLongs: S(skip.filter(x => x.d > 0)), skippedShorts: S(skip.filter(x => x.d < 0)), periods: kp.map(x => x.per), periodsBetter: better, worstPeriodDiff: worst, skipsWorseThanRandomPct: Math.round(100 * beat / N), seen2026: { kept: S(sn(all).filter(x => !hit(x))), skipped: S(sn(all).filter(hit)) },
      pass: S(keep).total > base.total && better >= 4 && worst >= -15 && 100 * beat / N >= 90 }; }
  console.log('\n' + name, 'UNSEEN live', JSON.stringify(base), 'periods', bp.map(x => x.per).join(' / '), '| Jun-Dec 2026', JSON.stringify(o.live.seen2026));
  for (const [k, v] of Object.entries(o.filters)) console.log(' ', k, 'kept', JSON.stringify(v.kept), 'skipped', JSON.stringify(v.skipped), 'L', JSON.stringify(v.skippedLongs), 'S', JSON.stringify(v.skippedShorts), 'periods', v.periods.join(' / '), 'better', v.periodsBetter, 'worst', v.worstPeriodDiff, 'vsRandom', v.skipsWorseThanRandomPct + '%', 'PASS', v.pass, '| 2026', JSON.stringify(v.seen2026)); }
fs.writeFileSync(new URL('crowd_heldzone_results.json', import.meta.url), JSON.stringify(out, null, 1));
