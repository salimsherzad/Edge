// CROWD: WAIT ONE BAR TO CONFIRM THE FLIP (Ultron, Dec 29). World idea: trend followers often wait for a second close in the new
// direction before entering, to cut whipsaws (e.g. the "two-close rule" in breakout / Supertrend trading guides). Live trigger: Crowd keeps
// flipping inside a box (Dec 26 board: last 10 box trades 3 won). RULE FIXED BEFORE THE RUN:
//  C1 = after a Crowd flip (15m Supertrend flip + funding filter), enter only if the NEXT 15m bar closes with the Supertrend still on the new
//       side; entry at that bar's close (one bar later). If it flips back, no trade. Stop / exit / cost unchanged (1.5 x 1h ATR, opposite flip
//       or 24 h, $30 per BTC).
//  Pass bar (same as crowd_box_test / crowd_short_trend_test): unseen years 2023-06-20 -> 2026-06-01, total higher than the live rule, better
//  $/trade in 4+ of 6 periods, no period worse by more than $15 a trade, and the C1 total beats 90%+ of random drops of the same number of
//  live trades. Jun-Dec 2026 shown only.
// Run: node research/fetch_crowd_years.mjs && node research/crowd_confirm_test.mjs -> research/crowd_confirm_results.json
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
function run(confirm) { const out = []; let busy = 0, gone = 0;
  for (let i = 40; i < c15.length - 1; i++) { if (st[i] === st[i - 1]) continue; const d = st[i], tc = c15[i].t + 900; if (tc < busy) continue; const p = fp(tc); if (p == null) continue;
    if (!(d > 0 ? p < 0.5 : p > 0.5)) continue; let k = i; if (confirm) { if (st[i + 1] !== d) { gone++; continue; } k = i + 1; }
    const T = trade(k, d); if (!T) break; T.flipT = tc; out.push(T); busy = T.end; } out.gone = gone; return out; }
const day = t => new Date(t * 1000).toISOString().slice(0, 10), Ts = s => Date.parse(s + 'T00:00:00Z') / 1000, A = Ts('2023-06-20'), B = Ts('2026-06-02'), P = [...Array(7)].map((_, k) => A + k * (B - A) / 6);
const S = a => { const n = a.length, tot = a.reduce((x, b) => x + b.pnl, 0); return { n, won: n ? Math.round(100 * a.filter(b => b.pnl > 0).length / n) : 0, per: n ? Math.round(tot / n) : 0, total: Math.round(tot) }; };
const un = a => a.filter(x => x.flipT >= A && x.flipT < B), sn = a => a.filter(x => x.flipT >= B), per = a => P.slice(0, 6).map((p, k) => S(a.filter(x => x.flipT >= p && x.flipT < P[k + 1])));
let seed = 9; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const L = run(false), C = run(true), LU = un(L), CU = un(C), base = S(LU), cs = S(CU), bp = per(LU), cp = per(CU);
const better = cp.filter((x, k) => x.per > bp[k].per).length, worst = Math.min(...cp.map((x, k) => x.per - bp[k].per)), drop = Math.max(0, LU.length - CU.length);
let beat = 0; const N = 2000; for (let r = 0; r < N; r++) { const idx = new Set(); while (idx.size < drop) idx.add(Math.floor(rnd() * LU.length)); let s = 0; LU.forEach((x, q) => { if (!idx.has(q)) s += x.pnl; }); if (cs.total > s) beat++; }
const pass = cs.total > base.total && better >= 4 && worst >= -15 && 100 * beat / N >= 90;
const ex = a => ({ stop: a.filter(x => x.how === 'stop').length, flip: a.filter(x => x.how === 'flip').length, time: a.filter(x => x.how === 'time').length });
const out = { run: new Date().toISOString(), unseen: [day(A), day(B)], rule: 'C1 wait one 15m bar, enter at its close if the Supertrend held', live: { unseen: base, periods: bp.map(x => x.per), exits: ex(LU), seen2026: S(sn(L)) },
  C1: { unseen: cs, periods: cp.map(x => x.per), exits: ex(CU), flipsBackSkipped: C.gone, periodsBetter: better, worstPeriodDiff: worst, beatsRandomDropsPct: Math.round(100 * beat / N), seen2026: S(sn(C)), pass } };
console.log('LIVE unseen', JSON.stringify(base), 'periods', bp.map(x => x.per).join(' / '), 'exits', JSON.stringify(out.live.exits), '| Jun-Dec 2026', JSON.stringify(out.live.seen2026));
console.log('C1   unseen', JSON.stringify(cs), 'periods', cp.map(x => x.per).join(' / '), 'exits', JSON.stringify(out.C1.exits), 'skipped flip-backs', C.gone, '| better', better, 'worst', worst, 'vsRandom', out.C1.beatsRandomDropsPct + '%', 'PASS', pass, '| Jun-Dec 2026', JSON.stringify(out.C1.seen2026));
fs.writeFileSync(new URL('crowd_confirm_results.json', import.meta.url), JSON.stringify(out, null, 1));
