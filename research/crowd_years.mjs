// CROWD ON THE THREE YEARS IT HAS NEVER SEEN (Ultron, Dec 21). The Crowd signal is the only signal the Coinbase robot still trades. It was
// found and tested on Jun-Dec 2026 only. Zone looked great there too and lost on the year before (Dec 17), so Crowd gets the same exam.
// Rule = the live robot, nothing changed: 15-min Supertrend flip, funding (Hyperliquid 8h average) under its 30-day middle for a LONG / over it
// for a SHORT, stop 1.5 hourly moves, out on the opposite flip or after 24 hours, one trade at a time, $30 per BTC.
// FIXED BEFORE THE RUN. Unseen = 2023-06-20 -> 2026-06-01, six equal periods.
//  (A) Crowd HOLDS UP if: total after cost > 0, 4+ of 6 periods up, ahead of 95% of random entries (same side, inside the same trend, same exits).
//  (B) 48-hour hold replaces 24 if on unseen data: higher total, better in 4+ of 6 periods, and no period worse by more than $15 a trade.
//      (48h was picked on Jun-Dec 2026, so only the unseen years can judge it.)
// Run: node research/fetch_crowd_years.mjs && node research/crowd_years.mjs  -> research/crowd_years_results.json
import fs from 'fs'; import vm from 'node:vm';
const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL('../engine.js', import.meta.url), 'utf8'), ctx); const E = ctx.window.E;
const { c15, c60, fund } = JSON.parse(fs.readFileSync(new URL('data_crowd_years.json', import.meta.url))), COST = 30, st = E.supertrend(c15).dir;
const lb = (arr, t) => { let lo = 0, hi = arr.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m].t <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
const atrT = []; { let v = 0; c60.forEach((b, i) => { const p = c60[i - 1]; const tr = p ? Math.max(b.h - b.l, Math.abs(b.h - p.c), Math.abs(b.l - p.c)) : b.h - b.l; v = i ? (v * 13 + tr) / 14 : tr; atrT.push({ t: b.t + 3600, v }); }); }
const atrAt = t => { const i = lb(atrT, t); return i >= 0 ? atrT[i].v : 0; };
const avg8 = fund.map((x, i) => fund.slice(Math.max(0, i - 7), i + 1).reduce((a, y) => a + y.f, 0) / Math.min(8, i + 1));
const fp = t => { const i = lb(fund, t); if (i < 720) return null; const w = avg8.slice(i - 720, i + 1); return w.filter(x => x < avg8[i]).length / w.length; };
function trade(i, d, hold) { const tc = c15[i].t + 900, a = atrAt(tc), e = c15[i].c, stop = e - d * 1.5 * a;
  for (let j = i + 1; j < c15.length; j++) { const x = c15[j], end = x.t + 900; if (d > 0 ? x.l <= stop : x.h >= stop) return { i, t: tc, d, e, pnl: -1.5 * a - COST, how: 'stop', end };
    if (st[j] === -d) return { i, t: tc, d, e, pnl: (x.c - e) * d - COST, how: 'flip', end }; if (end - tc >= hold * 3600) return { i, t: tc, d, e, pnl: (x.c - e) * d - COST, how: 'time', end }; } return null; }
function run({ hold = 24, filter = 1 }) { const out = []; let busy = 0;
  for (let i = 40; i < c15.length; i++) { if (st[i] === st[i - 1]) continue; const d = st[i], tc = c15[i].t + 900; if (tc < busy) continue; const p = fp(tc); if (p == null) continue;
    if (filter === 1 && !(d > 0 ? p < 0.5 : p > 0.5)) continue; if (filter === -1 && (d > 0 ? p < 0.5 : p > 0.5)) continue;
    const T = trade(i, d, hold); if (!T) break; out.push(T); busy = T.end; } return out; }
const T = s => Date.parse(s + 'T00:00:00Z') / 1000, A = T('2023-06-20'), B = T('2026-06-02'), P = [...Array(7)].map((_, k) => A + k * (B - A) / 6), day = t => new Date(t * 1000).toISOString().slice(0, 10);
const S = a => { const n = a.length, tot = a.reduce((x, b) => x + b.pnl, 0), m = n ? tot / n : 0, bp = n ? a.reduce((x, b) => x + 1e4 * b.pnl / b.e, 0) / n : 0, sdv = Math.sqrt(a.reduce((x, b) => x + (1e4 * b.pnl / b.e - bp) ** 2, 0) / Math.max(1, n - 1)); return { n, won: n ? Math.round(100 * a.filter(b => b.pnl > 0).length / n) : 0, per: Math.round(m), total: Math.round(tot), bp: +bp.toFixed(1), t: +(bp / (sdv / Math.sqrt(n) || 1)).toFixed(2) }; };
const un = a => a.filter(x => x.t >= A && x.t < B), sn = a => a.filter(x => x.t >= B), per = a => P.slice(0, 6).map((p, k) => S(a.filter(x => x.t >= p && x.t < P[k + 1])));
const V = { 'Crowd 24h (LIVE)': run({}), 'Crowd 48h': run({ hold: 48 }), 'every flip, no crowd filter': run({ filter: 0 }), 'flips WITH the crowd': run({ filter: -1 }) }, out = { run: new Date().toISOString(), unseen: [day(A), day(B)], periods: P.map(day), versions: {} };
for (const [k, a] of Object.entries(V)) { const v = out.versions[k] = { unseen: S(un(a)), beforeCost: Math.round(S(un(a)).per + COST), periods: per(un(a)), long: S(un(a).filter(x => x.d > 0)), short: S(un(a).filter(x => x.d < 0)), seen2026: S(sn(a)) };
  console.log(k.padEnd(28), 'UNSEEN', JSON.stringify(v.unseen), '| periods $/tr', v.periods.map(x => x.per).join(' / '), '| bp', v.periods.map(x => x.bp).join(' / '), '| Jun-Dec 2026', JSON.stringify(v.seen2026)); }
// random entries: same side, same period, a moment inside the same kind of 15-min trend, same stop / flip / 24h exits
let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, base = un(V['Crowd 24h (LIVE)']), pools = P.slice(0, 6).map((p, k) => { const q = { 1: [], '-1': [] }; for (let i = lb(c15, p); i < lb(c15, P[k + 1]); i++) q[st[i]].push(i); return q; });
const memo = new Map(), tr = (i, d) => { if (!memo.has(i)) memo.set(i, trade(i, d, 24)); return memo.get(i); }; let beat = 0; const N = 2000, bT = S(base).total, rs = [];
for (let r = 0; r < N; r++) { let s = 0; for (const x of base) { const k = Math.min(5, Math.floor(6 * (x.t - A) / (B - A))), q = pools[k][x.d], y = tr(q[Math.floor(rnd() * q.length)], x.d); s += y.pnl; } rs.push(s); if (bT > s) beat++; }
out.random = { beatsPct: 100 * beat / N, avgTotal: Math.round(rs.reduce((a, b) => a + b, 0) / N) };
const v24 = out.versions['Crowd 24h (LIVE)'], v48 = out.versions['Crowd 48h'], up = v24.periods.filter(x => x.total > 0).length, bet = v48.periods.filter((x, k) => x.per > v24.periods[k].per).length, wd = Math.min(...v48.periods.map((x, k) => x.per - v24.periods[k].per));
out.A = { holdsUp: v24.unseen.total > 0 && up >= 4 && out.random.beatsPct >= 95, periodsUp: up }; out.B = { pass: v48.unseen.total > v24.unseen.total && bet >= 4 && wd >= -15, periodsBetter: bet, worstPeriod: wd };
console.log('random', JSON.stringify(out.random), '| A', JSON.stringify(out.A), '| B', JSON.stringify(out.B)); console.log('long', JSON.stringify(v24.long), 'short', JSON.stringify(v24.short));
for (const f of ['crowd_years_results.json', '../data/crowd_years.json']) fs.writeFileSync(new URL(f, import.meta.url), JSON.stringify(out, null, 1)); // data/ copy: app Crowd card + ready meter
