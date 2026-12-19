// BOUNCE ENTRY TEST (Dec 19, Ultron 4:43 AM, part (c) of the Dec 18 queued test): do the losing lab shorts do better if they wait for a
// bounce instead of selling at the signal close? Rule fixed before the run: for signals that enter at market, place a limit order
// back toward the stop: 'b25' = entry + 25% of the stop distance (short sells higher / long buys lower), 'b50' = 50%. Wait up to
// max(4 bars, 1 hour) of the signal's timeframe; strict fill (price must trade 0.03% through the limit, same PEN as the stop tests);
// if the target is touched first, no trade. Same stop, same target / exit rule, $30/BTC, worst case on a candle that hits both.
// Signals that already use limit orders keep their own entry. Built from stop_swing_test.mjs (same data, fills, exits and costs).
// Coinbase 5m/15m/1h Jun 3 - Dec 5 2026 (research/data5.json). Judged per side; also a random-time check for the short side.
// Run: gunzip -k data5.json.gz && node bounce_entry_test.mjs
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
function trade(S, o, tc, k) { o = { ...o }; const T = X.tf[S.tf]; const mkt = o.type === 'market' || !o.type;
  let entry = mkt ? o._c : o.px; if (mkt && k !== 'mkt') { const f = k === 'b25' ? 0.25 : 0.5; const R0 = Math.abs(entry - o.stop); o.type = 'limit'; o.px = entry - o.d * f * R0; o.ttl = Math.max(4, 3600 / S.tf); entry = o.px; }
  let entryT = tc, r; if (o.type && o.type !== 'market') { const fl = fill(o, tc, S.tf); if (!fl) return { skip: 1 }; entryT = fl.t; if (fl.stopNow) r = { exitT: fl.t, exitPx: o.stop }; }
  const R = Math.abs(entry - o.stop); if (!(R > 0) || (o.tp != null && (o.tp - entry) * o.d <= 0)) return { skip: 1 };
  r ||= walk(o, entryT, S.tf); if (!r) return null; const pnl = (r.exitPx - entry) * o.d - COST; return { t: entryT, d: o.d, pnl, Rn: pnl / (R + COST), exitT: r.exitT }; }
function sim(S, k) { const T = X.tf[S.tf]; if (!T) return { tr: [], miss: 0, sig: 0 }; const out = []; let free = T0, miss = 0, sig = 0;
  for (let i = 50; i < T.c.length; i++) { const tc = T.c[i].t + S.tf; if (tc < free) continue; let o; try { o = S.sig(X, T, i); } catch { o = null; } if (!o) continue;
    sig++; const x = trade(S, { ...o, _c: T.c[i].c }, tc, k); if (x === null) break; if (x.skip) { miss++; free = tc + 1; continue; } out.push(x); free = x.exitT; }
  return { tr: out, miss, sig }; }
const avg = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0;
const res = {}; const K = ['mkt', 'b25', 'b50'];
for (const S of LIB) for (const k of K) { const { tr } = sim(S, k); for (const d of [1, -1]) { const a = tr.filter(x => x.d === d); const key = `${d > 0 ? 'long' : 'short'}|${k}`;
  (res[key] ||= { n: 0, R: [0, 0, 0], nP: [0, 0, 0], win: 0, strats: [] }); const e = res[key]; e.n += a.length; e.win += a.filter(x => x.pnl > 0).length;
  for (const x of a) { e.R[per(x.t)] += x.Rn; e.nP[per(x.t)]++; } e.strats.push({ id: S.id, n: a.length, R: avg(a.map(x => x.Rn)), sumR: a.reduce((s, x) => s + x.Rn, 0), thirds: [0, 1, 2].map(p => avg(a.filter(x => per(x.t) === p).map(x => x.Rn))) }); } }
const out = { rule: 'limit back toward the stop by 25% / 50% of the stop distance, wait max(4 bars, 1 h), strict fill 0.03%; same stop / target / exit; $30/BTC' };
for (const [key, e] of Object.entries(res)) { out[key] = { trades: e.n, won: +(e.win / e.n).toFixed(3), avgR: +(e.R.reduce((s, v) => s + v, 0) / e.n).toFixed(3), thirdsR: e.R.map((v, p) => +(v / e.nP[p]).toFixed(3)) }; console.log(key.padEnd(11), JSON.stringify(out[key])); }
const LIVE = JSON.parse(fs.readFileSync(new URL('../data/strategy_library.json', import.meta.url))).live; const liveIds = new Set(LIVE.map(L => L.id));
for (const d of ['short', 'long']) for (const k of ['b25', 'b50']) { const base = res[`${d}|mkt`].strats, w = res[`${d}|${k}`].strats; let better = 0, all3 = 0, tot = 0, sb = 0, sw = 0;
  w.forEach((s, i) => { if (!liveIds.has(s.id)) return; tot++; sb += base[i].sumR; sw += s.sumR; if (s.R > base[i].R) better++; if (s.n >= 6 && s.thirds.every((v, p) => v > base[i].thirds[p])) all3++; });
  const line = { better, betterAll3: all3, of: tot, totalR_mkt: +sb.toFixed(1), totalR_new: +sw.toFixed(1) }; out[`live12|${d}|${k}`] = line; console.log('live 12', d, k, JSON.stringify(line)); }
out.liveStreams = {}; for (const L of LIVE) { const i = LIB.findIndex(S => S.id === L.id); out.liveStreams[L.lid + ' ' + L.id] = Object.fromEntries(Object.entries(res).map(([k, e]) => { const s = e.strats[i]; return [k, s && { n: s.n, R: +s.R.toFixed(3), thirds: s.thirds.map(v => +v.toFixed(3)) }]; })); }
// random-time check (shorts): market shorts at random 15m closes with a 1.5 ATR-like stop (median live stop distance) and 2R target; does a bounce help there too?
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; const T15 = X.tf[900].c; const rr = { mkt: [], b25: [], b50: [] };
const S0 = { tf: 900 }; for (let n = 0; n < 3000; n++) { const i = 100 + Math.floor(rnd() * (T15.length - 300)); const c = T15[i].c, rng = avg(T15.slice(i - 14, i + 1).map(b => b.h - b.l)) * 1.5;
  const o = { d: -1, stop: c + rng, tp: c - 2 * rng, maxH: 24, _c: c }; for (const k of K) { const x = trade(S0, o, T15[i].t + 900, k); if (x && !x.skip) rr[k].push(x.Rn); } }
out.randomShorts = Object.fromEntries(K.map(k => [k, { n: rr[k].length, avgR: +avg(rr[k]).toFixed(3) }])); console.log('random shorts', JSON.stringify(out.randomShorts));
out.data = 'Coinbase BTC-USD Jun 3 - Dec 5 2026, ' + LIB.length + ' library strategies'; fs.writeFileSync(new URL('bounce_entry_results.json', import.meta.url), JSON.stringify(out, null, 1));
