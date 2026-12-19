// TREND AGE TEST (Dec 19, Ultron 10:30 check; the "next test" from this morning's bounce entry entry): do the losing lab shorts
// do better if they are only taken early in a 4h downtrend? Rule fixed before the run: a short counts only when the last CLOSED 4h
// Supertrend is down AND it turned down at most N hours before entry, N = 12 / 24 / 48 ('d' = 4h down at any age, for reference).
// Same signals, fills, stops, exits and $30/BTC as bounce_entry_test.mjs (market entries, one trade at a time per stream, trades
// taken in the base run are filtered afterwards, so the filter can only remove trades). Coinbase 5m/15m/1h Jun 3 - Dec 5 2026.
// Judged on the 12 live lab streams: total R, better per stream, better in all 3 thirds; luck check: drop the same number of
// shorts at random (2,000 draws) and count how often random drops do at least as well.
// Run: gunzip -k data5.json.gz && node trend_age_short_test.mjs
import fs from 'fs';
import { buildContext, LIB, exitRule, lb } from '../scripts/strategy_lib.mjs';
const D = JSON.parse(fs.readFileSync(new URL('data5.json', import.meta.url)));
const COST = 30, PEN = 0.0003; const C = { 300: D.c5, 900: D.c15, 3600: D.c60 }; const X = buildContext(C); const c5 = D.c5;
const T0 = c5[2000].t, T1 = c5.at(-1).t; const cut = [T0, T0 + (T1 - T0) / 3, T0 + 2 * (T1 - T0) / 3, T1 + 1]; const per = t => t < cut[1] ? 0 : t < cut[2] ? 1 : 2;
function walk(o, t, g) { for (let j = lb(c5, t - 1) + 1; j < c5.length; j++) { const b = c5[j], end = b.t + 300;
  const hs = o.d > 0 ? b.l <= o.stop : b.h >= o.stop, ht = o.tp != null && (o.d > 0 ? b.h >= o.tp : b.l <= o.tp);
  if (hs) return { exitT: end, exitPx: o.stop }; if (ht) return { exitT: end, exitPx: o.tp };
  if (o.exit && end % g === 0) { const k = lb(X.tf[g].c, end - g); if (exitRule(X, g, k, o.d, o.exit)) return { exitT: end, exitPx: b.c }; }
  if (end - t >= o.maxH * 3600) return { exitT: end, exitPx: b.c }; } return null; }
function fill(o, t, g) { const until = t + o.ttl * g; for (let j = lb(c5, t - 1) + 1; j < c5.length && c5[j].t < until; j++) { const b = c5[j];
  const hit = o.type === 'limit' ? (o.d > 0 ? b.l <= o.px * (1 - PEN) : b.h >= o.px * (1 + PEN)) : (o.d > 0 ? b.h >= o.px : b.l <= o.px);
  const sf = o.d > 0 ? b.l <= o.stop : b.h >= o.stop, tf = o.tp != null && (o.d > 0 ? b.h >= o.tp : b.l <= o.tp);
  if (hit) return { t: b.t + 300, stopNow: sf }; if (o.type === 'limit' ? tf : sf) return null; } return null; }
function trade(o, tc, g) { const mkt = o.type === 'market' || !o.type; const entry = mkt ? o._c : o.px;
  let entryT = tc, r; if (!mkt) { const fl = fill(o, tc, g); if (!fl) return { skip: 1 }; entryT = fl.t; if (fl.stopNow) r = { exitT: fl.t, exitPx: o.stop }; }
  const R = Math.abs(entry - o.stop); if (!(R > 0) || (o.tp != null && (o.tp - entry) * o.d <= 0)) return { skip: 1 };
  r ||= walk(o, entryT, g); if (!r) return null; const pnl = (r.exitPx - entry) * o.d - COST; return { t: entryT, d: o.d, pnl, Rn: pnl / (R + COST), exitT: r.exitT }; }
function sim(S) { const T = X.tf[S.tf]; if (!T) return []; const out = []; let free = T0;
  for (let i = 50; i < T.c.length; i++) { const tc = T.c[i].t + S.tf; if (tc < free) continue; let o; try { o = S.sig(X, T, i); } catch { o = null; } if (!o) continue;
    const x = trade({ ...o, _c: T.c[i].c }, tc, S.tf); if (x === null) break; if (x.skip) { free = tc + 1; continue; } out.push(x); free = x.exitT; } return out; }
// age of the 4h down trend at time t (hours since the last closed 4h candle's Supertrend turned down); Infinity if 4h is up
const H4 = X.tf[14400]; function age(t) { const k = lb(H4.c, t - 14400); if (k < 0 || H4.st[k] !== -1) return Infinity; let j = k; while (j > 0 && H4.st[j - 1] === -1) j--; return (t - (H4.c[j].t + 14400)) / 3600; }
const F = { all: () => true, d: a => a < Infinity, n48: a => a <= 48, n24: a => a <= 24, n12: a => a <= 12 };
const avg = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0, sum = a => a.reduce((s, x) => s + x, 0);
const LIVE = JSON.parse(fs.readFileSync(new URL('../data/strategy_library.json', import.meta.url))).live;
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const out = { rule: 'shorts only when the 4h Supertrend is down and turned down <= N hours before entry; same signals/fills/exits as bounce_entry_test.mjs; $30/BTC', streams: {}, totals: {} };
const pool = { all: [] }; const streamShorts = [];
for (const L of LIVE) { const S = LIB.find(s => s.id === L.id); if (!S) { console.log('missing', L.id); continue; } const sh = sim(S).filter(x => x.d === -1).map(x => ({ ...x, a: age(x.t) })); streamShorts.push({ L, sh });
  const row = {}; for (const [k, f] of Object.entries(F)) { const a = sh.filter(x => f(x.a)); row[k] = { n: a.length, sumR: +sum(a.map(x => x.Rn)).toFixed(2), R: +avg(a.map(x => x.Rn)).toFixed(3), thirds: [0, 1, 2].map(p => +avg(a.filter(x => per(x.t) === p).map(x => x.Rn)).toFixed(3)) }; }
  out.streams[L.lid + ' ' + L.id] = row; console.log((L.lid + ' ' + L.id).padEnd(26), Object.entries(row).map(([k, v]) => `${k}:${v.n}/${v.sumR}`).join('  ')); }
for (const k of Object.keys(F)) { let better = 0, all3 = 0, tot = 0, n = 0, R = 0; const thirds = [0, 0, 0], tn = [0, 0, 0], win = [0];
  for (const { sh } of streamShorts) { const a = sh.filter(x => F[k](x.a)); n += a.length; R += sum(a.map(x => x.Rn)); win[0] += a.filter(x => x.pnl > 0).length; for (const x of a) { thirds[per(x.t)] += x.Rn; tn[per(x.t)]++; }
    if (!sh.length || k === 'all') continue; tot++; const b = avg(sh.map(x => x.Rn)); if (a.length && avg(a.map(x => x.Rn)) > b) better++;
    if (a.length >= 6 && [0, 1, 2].every(p => { const q = a.filter(x => per(x.t) === p), qb = sh.filter(x => per(x.t) === p); return q.length && avg(q.map(x => x.Rn)) > avg(qb.map(x => x.Rn)); })) all3++; }
  // luck: keep the same number of shorts per stream at random
  let ge = 0; if (k !== 'all') for (let r = 0; r < 2000; r++) { let s = 0; for (const { sh } of streamShorts) { const m = sh.filter(x => F[k](x.a)).length; const idx = sh.map((_, i) => i).sort(() => rnd() - 0.5).slice(0, m); s += sum(idx.map(i => sh[i].Rn)); } if (s >= R) ge++; }
  out.totals[k] = { trades: n, won: n ? +(win[0] / n).toFixed(3) : null, totalR: +R.toFixed(1), avgR: n ? +(R / n).toFixed(3) : null, thirdsAvgR: thirds.map((v, p) => tn[p] ? +(v / tn[p]).toFixed(3) : null), betterStreams: k === 'all' ? null : `${better}/${tot}`, betterAll3: k === 'all' ? null : `${all3}/${tot}`, randomAsGood: k === 'all' ? null : +(ge / 2000).toFixed(3) };
  console.log(k.padEnd(4), JSON.stringify(out.totals[k])); }
out.data = 'Coinbase BTC-USD Jun 3 - Dec 5 2026, 12 live lab streams (data/strategy_library.json live)'; fs.writeFileSync(new URL('trend_age_short_results.json', import.meta.url), JSON.stringify(out, null, 1));
