// STOP AT STRUCTURE TEST (Dec 18, Ultron 3 PM check, part (b) of the morning's queued test): stop beyond the recent swing instead of the
// signal's own stop; never tighter than the current stop. Variants: 1 = current, 'sw15' = beyond the high/low of the last 12 closed 15m
// candles (3 h) + 0.05%, 'sw1h' = beyond the last 8 closed 1h candles + 0.05%. Built from stop_width_test.mjs (same fills / exits / costs).
// Original header: STOP WIDTH TEST (Dec 18, Ultron 10:30 check): are the lab's tight stops too tight? Same signals, same target / exit rule,
// stop distance x1.0 (current), x1.5, x2.0. Coinbase 5m/15m/1h Jun 3 - Dec 5 2026 (research/data5.json), $30/BTC,
// closed candles, worst case on a candle that hits both, one trade at a time. Money = $500 at 2% risk per trade (risk incl. cost).
// Judged per side (long / short) because the question came from losing lab shorts. Run: gunzip -k data5.json.gz && node stop_width_test.mjs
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
function sim(S, k) { const T = X.tf[S.tf]; if (!T) return []; const out = []; let free = T0;
  for (let i = 50; i < T.c.length; i++) { const tc = T.c[i].t + S.tf; if (tc < free) continue; let o; try { o = S.sig(X, T, i); } catch { o = null; } if (!o) continue;
    o = { ...o }; let entry = o.type === 'market' || !o.type ? T.c[i].c : o.px; if (k !== 1) { const g = k === 'sw15' ? 900 : 3600, n = k === 'sw15' ? 12 : 8, A = X.tf[g].c, j = lb(A, tc - g); if (j < n) { free = tc + 1; continue; } const W = A.slice(j - n + 1, j + 1);
      const lvl = o.d > 0 ? Math.min(...W.map(b => b.l)) * (1 - 0.0005) : Math.max(...W.map(b => b.h)) * (1 + 0.0005); o.stop = o.d > 0 ? Math.min(o.stop, lvl) : Math.max(o.stop, lvl); }
    let entryT = tc, r; if (o.type && o.type !== 'market') { const f = fill(o, tc, S.tf); if (!f) { free = tc + 1; continue; } entryT = f.t; if (f.stopNow) r = { exitT: f.t, exitPx: o.stop }; }
    const R = Math.abs(entry - o.stop); if (!(R > 0) || (o.tp != null && (o.tp - entry) * o.d <= 0)) { free = tc + 1; continue; }
    r ||= walk(o, entryT, S.tf); if (!r) break; const pnl = (r.exitPx - entry) * o.d - COST; out.push({ t: entryT, d: o.d, pnl, Rn: pnl / (R + COST) }); free = r.exitT; }
  return out; }
const avg = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0;
const res = {}; const K = [1, 'sw15', 'sw1h'];
for (const S of LIB) for (const k of K) { const tr = sim(S, k); for (const d of [1, -1]) { const a = tr.filter(x => x.d === d); const key = `${d > 0 ? 'long' : 'short'}|${k}`;
  (res[key] ||= { n: 0, R: [0, 0, 0], nP: [0, 0, 0], win: 0, strats: [] }); const e = res[key]; e.n += a.length; e.win += a.filter(x => x.pnl > 0).length;
  for (const x of a) { e.R[per(x.t)] += x.Rn; e.nP[per(x.t)]++; } e.strats.push({ id: S.id, n: a.length, R: avg(a.map(x => x.Rn)), thirds: [0, 1, 2].map(p => avg(a.filter(x => per(x.t) === p).map(x => x.Rn))) }); } }
const out = {}; for (const [key, e] of Object.entries(res)) { out[key] = { trades: e.n, won: +(e.win / e.n).toFixed(3), avgR: +(e.R.reduce((s, v) => s + v, 0) / e.n).toFixed(3), thirdsR: e.R.map((v, p) => +(v / e.nP[p]).toFixed(3)) };
  console.log(key.padEnd(10), JSON.stringify(out[key])); }
// per-strategy: does widening help each short strategy, in how many thirds?
for (const d of ['short', 'long']) { let better = 0, tot = 0, betterAll3 = 0; const base = res[`${d}|1`].strats; for (const k of ['sw15', 'sw1h']) { const w = res[`${d}|${k}`].strats; better = 0; tot = 0; betterAll3 = 0;
  w.forEach((s, i) => { if (s.n < 20 || base[i].n < 20) return; tot++; if (s.R > base[i].R) better++; if (s.thirds.every((v, p) => v > base[i].thirds[p])) betterAll3++; });
  console.log(`${d} x${k}: better overall ${better}/${tot}, better in all 3 thirds ${betterAll3}/${tot}`); out[`${d}|x${k}|perStrategy`] = { better, betterAll3, of: tot }; } }
const one = id => Object.fromEntries(Object.entries(res).map(([k, e]) => [k, e.strats.find(s => s.id === id)]).map(([k, s]) => [k, s && { n: s.n, R: +s.R.toFixed(3), thirds: s.thirds.map(v => +v.toFixed(3)) }]));
const LIVE = JSON.parse(fs.readFileSync(new URL('../data/strategy_library.json', import.meta.url))).live; out.liveStreams = {}; for (const L of LIVE) { out.liveStreams[L.lid + ' ' + L.id] = one(L.id); console.log(L.lid, L.id); for (const [k, v] of Object.entries(out.liveStreams[L.lid + ' ' + L.id])) console.log('   ', k.padEnd(10), JSON.stringify(v)); }
out.data = 'Coinbase BTC-USD Jun 3 - Dec 5 2026, ' + LIB.length + ' library strategies'; fs.writeFileSync(new URL('stop_swing_results.json', import.meta.url), JSON.stringify(out, null, 1));
