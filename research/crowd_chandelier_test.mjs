// CROWD: CHANDELIER TRAILING STOP (Ultron, Dec 30). World idea: Chuck LeBeau's "Chandelier exit" (popularised in Alexander Elder's
// "Come Into My Trading Room"; StockCharts ChartSchool "Chandelier Exit"): trail the stop at the highest high since entry minus 3 x ATR
// (lowest low + 3 x ATR for shorts), so a trend trade keeps more of a big move instead of giving it all back before the Supertrend flips.
// Live trigger: Crowd's open trades often give back their gain before the flip exit (Dec 27 short +$26.58 at best, Dec 29 long +$0.95).
// RULE FIXED BEFORE THE RUN (one variant, no tuning):
//  CH3 = live Crowd entries unchanged (15m Supertrend flip + funding filter, entry at the flip bar close, 1.5 x 1h Wilder ATR first stop,
//        exit on the opposite flip or after 24 h, $30 per BTC). Added: after each closed 15m bar the stop moves to
//        max(stop, best price since entry - 3 x 1h ATR at entry) for longs (mirror for shorts). The stop is checked BEFORE the bar's own
//        high/low updates the trail (no same-bar look-ahead); a stop hit fills at the stop price.
//  Pass bar (same as crowd_confirm_test): unseen years 2023-06-20 -> 2026-06-01, total higher than the live rule, better $/trade in 4+
//  of 6 periods, no period worse by more than $15 a trade, and the gain beats 90%+ of RANDOM exits (each changed trade instead closed
//  at a random bar inside its own live holding time). Jun-Dec 2026 shown only.
// Run: node research/fetch_crowd_years.mjs && node research/crowd_chandelier_test.mjs -> research/crowd_chandelier_results.json
import fs from 'fs'; import vm from 'node:vm';
const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL('../engine.js', import.meta.url), 'utf8'), ctx); const E = ctx.window.E;
const { c15, c60, fund } = JSON.parse(fs.readFileSync(new URL('data_crowd_years.json', import.meta.url))), COST = 30, st = E.supertrend(c15).dir;
const lb = (arr, t) => { let lo = 0, hi = arr.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m].t <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
const atrT = []; { let v = 0; c60.forEach((b, i) => { const p = c60[i - 1]; const tr = p ? Math.max(b.h - b.l, Math.abs(b.h - p.c), Math.abs(b.l - p.c)) : b.h - b.l; v = i ? (v * 13 + tr) / 14 : tr; atrT.push({ t: b.t + 3600, v }); }); }
const atrAt = t => { const i = lb(atrT, t); return i >= 0 ? atrT[i].v : 0; };
const avg8 = fund.map((x, i) => fund.slice(Math.max(0, i - 7), i + 1).reduce((a, y) => a + y.f, 0) / Math.min(8, i + 1));
const fp = t => { const i = lb(fund, t); if (i < 720) return null; const w = avg8.slice(i - 720, i + 1); return w.filter(x => x < avg8[i]).length / w.length; };
function trade(i, d, trail) { const tc = c15[i].t + 900, a = atrAt(tc), e = c15[i].c; let stop = e - d * 1.5 * a, best = e;
  for (let j = i + 1; j < c15.length; j++) { const x = c15[j], end = x.t + 900; if (d > 0 ? x.l <= stop : x.h >= stop) return { i, j, t: tc, d, e, a, pnl: (stop - e) * d - COST, how: stop * d > (e - d * 1.5 * a) * d + 1e-9 ? 'trail' : 'stop', end };
    if (st[j] === -d) return { i, j, t: tc, d, e, a, pnl: (x.c - e) * d - COST, how: 'flip', end }; if (end - tc >= 24 * 3600) return { i, j, t: tc, d, e, a, pnl: (x.c - e) * d - COST, how: 'time', end };
    if (trail) { best = d > 0 ? Math.max(best, x.h) : Math.min(best, x.l); const ns = best - d * 3 * a; if (d > 0 ? ns > stop : ns < stop) stop = ns; } } return null; }
function run(trail) { const out = []; let busy = 0;
  for (let i = 40; i < c15.length - 1; i++) { if (st[i] === st[i - 1]) continue; const d = st[i], tc = c15[i].t + 900; if (tc < busy) continue; const p = fp(tc); if (p == null) continue;
    if (!(d > 0 ? p < 0.5 : p > 0.5)) continue; const T = trade(i, d, trail); if (!T) break; out.push(T); busy = T.end; } return out; }
const day = t => new Date(t * 1000).toISOString().slice(0, 10), Ts = s => Date.parse(s + 'T00:00:00Z') / 1000, A = Ts('2023-06-20'), B = Ts('2026-06-02'), P = [...Array(7)].map((_, k) => A + k * (B - A) / 6);
const S = a => { const n = a.length, tot = a.reduce((x, b) => x + b.pnl, 0); return { n, won: n ? Math.round(100 * a.filter(b => b.pnl > 0).length / n) : 0, per: n ? Math.round(tot / n) : 0, total: Math.round(tot) }; };
const un = a => a.filter(x => x.t >= A && x.t < B), sn = a => a.filter(x => x.t >= B), per = a => P.slice(0, 6).map((p, k) => S(a.filter(x => x.t >= p && x.t < P[k + 1])));
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const L = run(false), C = run(true), LU = un(L), CU = un(C), base = S(LU), cs = S(CU), bp = per(LU), cp = per(CU);
const better = cp.filter((x, k) => x.per > bp[k].per).length, worst = Math.min(...cp.map((x, k) => x.per - bp[k].per));
// luck check: trades the trail closed early (same entry bar in both runs, earlier exit) -> close them at a random bar inside the live hold instead
const liveBy = new Map(LU.map(x => [x.i, x])), changed = CU.filter(x => liveBy.has(x.i) && x.j < liveBy.get(x.i).j);
const gain = cs.total - base.total; let beat = 0; const N = 2000;
for (let r = 0; r < N; r++) { let g = 0; for (const x of changed) { const Lx = liveBy.get(x.i), j = x.i + 1 + Math.floor(rnd() * (Lx.j - x.i)), px = Math.min(j, Lx.j) === Lx.j ? null : c15[j].c;
    g += (px == null ? Lx.pnl : (px - x.e) * x.d - COST) - Lx.pnl; } if (gain > g) beat++; }
const pass = cs.total > base.total && better >= 4 && worst >= -15 && 100 * beat / N >= 90;
const ex = a => ({ stop: a.filter(x => x.how === 'stop').length, trail: a.filter(x => x.how === 'trail').length, flip: a.filter(x => x.how === 'flip').length, time: a.filter(x => x.how === 'time').length });
const out = { run: new Date().toISOString(), unseen: [day(A), day(B)], rule: 'CH3 chandelier trail: best price since entry -/+ 3 x 1h ATR at entry, on top of the live exits', live: { unseen: base, periods: bp.map(x => x.per), exits: ex(LU), seen2026: S(sn(L)) },
  CH3: { unseen: cs, periods: cp.map(x => x.per), exits: ex(CU), changedTrades: changed.length, periodsBetter: better, worstPeriodDiff: worst, beatsRandomExitsPct: Math.round(100 * beat / N), seen2026: S(sn(C)), pass } };
console.log('LIVE unseen', JSON.stringify(base), 'periods', bp.map(x => x.per).join(' / '), 'exits', JSON.stringify(out.live.exits), '| Jun-Dec 2026', JSON.stringify(out.live.seen2026));
console.log('CH3  unseen', JSON.stringify(cs), 'periods', cp.map(x => x.per).join(' / '), 'exits', JSON.stringify(out.CH3.exits), 'changed', changed.length, '| better', better, 'worst', worst, 'vsRandom', out.CH3.beatsRandomExitsPct + '%', 'PASS', pass, '| Jun-Dec 2026', JSON.stringify(out.CH3.seen2026));
fs.writeFileSync(new URL('crowd_chandelier_results.json', import.meta.url), JSON.stringify(out, null, 1));
