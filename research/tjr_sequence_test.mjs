// STRATEGY LIBRARY TEST (Dec 5, Salim: "hundreds, thousands of strategies ... keep the winners, put away the losers").
// Runs every rule in scripts/strategy_lib.mjs on ~6 months of Coinbase BTC-USD 5-min / 15-min / 1-hour candles.
// Honest-test rules (team board rule 3):
//  - signals use CLOSED candles only; market orders fill at the signal candle's close; limit orders must trade THROUGH the
//    price by 0.03% to count as filled; stop orders fill at their price.
//  - stops/targets checked on 5-min candles; a candle that hits both = STOP (worst case); $30 per BTC cost every trade.
//  - one trade at a time per strategy. Results in R = profit / (risk + cost), which is what 2%-risk sizing turns into money.
//  - PASS = 40+ trades, 10+ in each third of the period, profitable in ALL three thirds, and better than the same trades
//    placed at random times (same side, stop and target) in every third.
//  - LUCK CHECK: the same test is run on 400 RANDOM fake strategies; their pass rate tells how many of our passes are luck.
// Run: gunzip -k research/data5.json.gz && node research/strategy_library_test.mjs   (writes research/strategy_library_results.json
//      and data/strategy_library.json for the app and the lab)
import fs from 'fs';
import { buildContext, exitRule, lb, et } from '../scripts/strategy_lib.mjs';
const D = JSON.parse(fs.readFileSync(new URL('data5.json', import.meta.url)));
const COST = 30, PEN = 0.0003;
const C = { 300: D.c5, 900: D.c15, 3600: D.c60 }; const X = buildContext(C); const c5 = D.c5;
const T0 = c5[300 * 0 + 2000].t, T1 = c5.at(-1).t; // skip ~1 week of warm-up
const cut = [T0, T0 + (T1 - T0) / 3, T0 + 2 * (T1 - T0) / 3, T1 + 1];
const per = t => t < cut[1] ? 0 : t < cut[2] ? 1 : 2;

// walk an open trade on 5-min candles from time t (entry time) -> {exitT, exitPx, how}
function walk(o, t, g) { let j = lb(c5, t - 1) + 1; let part = null;
  // lesson #7 trade management: o.m = 'be' (stop to entry once +1R), 'p1' (close half at +1R), 'p1be' (both)
  const R1 = o.m && o.m !== 'none' && o.entry != null ? o.entry + o.d * Math.abs(o.entry - o.stop) : null;
  const fin = r => (part ? { ...r, part } : r);
  // QUICK=minutes (lesson #10 "good entries resolve almost instantly"): if the trade has not gone +0.5R in our favour by then, exit
  const QK = +process.env.QUICK || 0, Rq = o.entry != null ? Math.abs(o.entry - o.stop) : 0; let best = 0;
  for (; j < c5.length; j++) { const b = c5[j], end = b.t + 300;
    if (QK && Rq) { if (!(o.d > 0 ? b.l <= o.stop : b.h >= o.stop)) best = Math.max(best, ((o.d > 0 ? b.h : b.l) - o.entry) * o.d); if (end - t >= QK * 60 && best < 0.5 * Rq && !(o.d > 0 ? b.l <= o.stop : b.h >= o.stop)) return fin({ exitT: end, exitPx: b.c, how: 'quick' }); }
    if (R1 != null && !part && !(o.d > 0 ? b.l <= o.stop : b.h >= o.stop) && (o.d > 0 ? b.h >= R1 : b.l <= R1)) { part = { px: R1, half: o.m !== 'be' }; if (o.m !== 'p1') { o = { ...o, stop: o.entry }; continue; } }
    const hs = o.d > 0 ? b.l <= o.stop : b.h >= o.stop, ht = o.tp != null && (o.d > 0 ? b.h >= o.tp : b.l <= o.tp);
    if (hs) return fin({ exitT: end, exitPx: o.stop, how: 'stop' }); if (ht) return fin({ exitT: end, exitPx: o.tp, how: 'target' });
    if (o.trail && end % g === 0) { const T2 = X.tf[g], k = lb(T2.c, end - g); if (k >= 0 && (T2.c[k].c - T2.e50[k]) * o.d < 0) return fin({ exitT: end, exitPx: b.c, how: 'trail' }); } // lesson #12: exit on a close beyond the 50 EMA
    if (o.exit && end % g === 0) { const k = lb(X.tf[g].c, end - g); if (exitRule(X, g, k, o.d, o.exit)) return fin({ exitT: end, exitPx: b.c, how: 'rule' }); }
    if (end - t >= o.maxH * 3600) return fin({ exitT: end, exitPx: b.c, how: 'time' }); }
  return null; }
// pending limit/stop order -> fill time or null
function fill(o, t, g) { const until = t + o.ttl * g; let j = lb(c5, t - 1) + 1;
  for (; j < c5.length && c5[j].t < until; j++) { const b = c5[j];
    const hit = o.type === 'limit' ? (o.d > 0 ? b.l <= o.px * (1 - PEN) : b.h >= o.px * (1 + PEN)) : (o.d > 0 ? b.h >= o.px : b.l <= o.px);
    const stopFirst = o.d > 0 ? b.l <= o.stop : b.h >= o.stop, tpFirst = o.tp != null && (o.d > 0 ? b.h >= o.tp : b.l <= o.tp);
    if (hit) { if (stopFirst) return { t: b.t + 300, stopNow: true }; return { t: b.t + 300 }; } // same candle fill+stop = stop (worst case)
    if (o.type === 'limit' ? tpFirst : stopFirst) return null; } // price left without us
  return null; }

export function simulate(S) { const T = X.tf[S.tf]; if (!T) return []; const out = []; let free = T0;
  for (let i = 50; i < T.c.length; i++) { const tc = T.c[i].t + S.tf; if (tc < free) continue; let o; try { o = S.sig(X, T, i); } catch (e) { o = null; } if (!o) continue;
    let entryT = tc, entry = T.c[i].c, r;
    if (o.type !== 'market') { const f = fill(o, tc, S.tf); if (!f) { free = tc + 1; continue; } entryT = f.t; entry = o.px; if (f.stopNow) { r = { exitT: f.t, exitPx: o.stop, how: 'stop' }; } }
    const R = Math.abs(entry - o.stop); if (!(R > 0) || (o.tp != null && (o.tp - entry) * o.d <= 0)) { free = tc + 1; continue; }
    o.entry = entry; r ||= walk(o, entryT, S.tf); if (!r) break;
    const pnl = (r.part && r.part.half ? 0.5 * (r.part.px - entry) * o.d + 0.5 * (r.exitPx - entry) * o.d : (r.exitPx - entry) * o.d) - COST; out.push({ t: entryT, d: o.d, e: entry, R, tpD: o.tp == null ? null : Math.abs(o.tp - entry), hold: r.exitT - entryT, pnl, Rn: pnl / (R + COST), how: r.how }); free = r.exitT; }
  return out; }
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function randomR(tr, reps = 3) { const out = [[], [], []];
  for (let rep = 0; rep < reps; rep++) for (const x of tr) { const p = per(x.t); const a = lb(c5, cut[p]), b = lb(c5, cut[p + 1] - 1) - 300; const j = a + Math.floor(rnd() * Math.max(1, b - a)); const e = c5[j].c, d = x.d;
    const o = { d, stop: e - d * x.R, tp: x.tpD == null ? null : e + d * x.tpD, maxH: x.hold / 3600 + 1 / 12 }; const r = walk(o, c5[j].t + 300, 300); if (!r) continue; out[p].push(((r.exitPx - e) * d - COST) / (x.R + COST)); }
  return out.map(a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0); }
const avg = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0;
function judge(tr) { const P = [0, 1, 2].map(k => tr.filter(x => per(x.t) === k)); const st = P.map(a => ({ n: a.length, R: avg(a.map(x => x.Rn)), win: a.length ? a.filter(x => x.pnl > 0).length / a.length : 0 }));
  const gw = tr.filter(x => x.Rn > 0).reduce((s, x) => s + x.Rn, 0), gl = -tr.filter(x => x.Rn < 0).reduce((s, x) => s + x.Rn, 0);
  let bal = 500; for (const x of tr) bal *= 1 + 0.02 * x.Rn; const last30 = tr.filter(x => x.t > T1 - 30 * 86400);
  const base = { n: tr.length, st, R: avg(tr.map(x => x.Rn)), gross: avg(tr.map(x => (x.pnl + COST) / (x.R + COST))), pf: gl ? gw / gl : gw ? 99 : 0, bal, last30: { n: last30.length, R: avg(last30.map(x => x.Rn)) } };
  base.prelim = tr.length >= 40 && st.every(s => s.n >= 10 && s.R > 0); if (base.prelim) { base.rand = randomR(tr); base.pass = st.every((s, k) => s.R > base.rand[k]); } else base.pass = false; return base; }

// ---- fake strategies for the luck check: random entries at the same kinds of frequency, stops and targets ----
function fakeStrats(n) { const out = []; for (let q = 0; q < n; q++) { const tf = [300, 900, 3600][q % 3], prob = [1 / 30, 1 / 80, 1 / 200][Math.floor(rnd() * 3)] * (tf === 3600 ? 6 : tf === 900 ? 2 : 1), sk = 0.8 + rnd() * 1.5, tpR = [1, 1.5, 2, 3][Math.floor(rnd() * 4)], s0 = Math.floor(rnd() * 1e9);
  out.push({ id: 'fake' + q, tf, sig: (X, T, i) => { const h = Math.sin((i + s0) * 12.9898) * 43758.5453; const u = h - Math.floor(h); if (u > prob) return null; const d = (u / prob) < 0.5 ? 1 : -1, c = T.c[i].c, a = T.atr[i]; return { d, type: 'market', stop: c - d * sk * a, tp: c + d * tpR * sk * a, maxH: 24 }; } }); } return out; }


// ===== TJR "top 5 confluences" SEQUENCE (Salim's lesson #2, Dec 7) =====
// 1 liquidity: a candle wicks through an untaken session high/low (Asia, London, previous day/week) = liquidity taken.
// 2+3 inverse FVG: within n candles after the sweep, price CLOSES through a fair value gap that pointed the sweep's way
//     (the gap is disrespected) = reversal confirmed. Entry at that close; stop past the sweep extreme.
// 4 equilibrium (pd): longs only below the 50% of the range (sweep extreme .. opposite extreme of the 24 candles before
//     the sweep) = discount; shorts only above it = premium.
// 5 break of structure (bos): the entry close must ALSO be through the last swing point before the sweep.
// Window: 'open' = 9:30-11:00 AM NY (the trader uses it at the market open), 'ny' 7-11 AM, 'kz' 2-5 + 7-11 AM, 'any'.
// Same honest rules as the library test: closed candles only, $30/BTC, stop first on a tie, thirds + random-time check.
const WIN = { open: m => m >= 570 && m < 660, ny: m => m >= 420 && m < 660, kz: m => (m >= 120 && m < 300) || (m >= 420 && m < 660), any: () => true };
function pivot(c, k, hi, w = 2) { for (let j = 1; j <= w; j++) { if (!c[k - j] || !c[k + j]) return false; if (hi ? (c[k - j].h >= c[k].h || c[k + j].h > c[k].h) : (c[k - j].l <= c[k].l || c[k + j].l < c[k].l)) return false; } return true; }
function lastPiv(c, before, hi) { for (let k = before - 2; k >= Math.max(2, before - 40); k--) if (pivot(c, k, hi)) return hi ? c[k].h : c[k].l; return null; }
function took(X, b) { for (const l of X.levels(b.t)) {
  if (b.l < l.lo && !X.taken(l.lo, 'lo', l.end, b.t)) return { d: 1 }; if (b.h > l.hi && !X.taken(l.hi, 'hi', l.end, b.t)) return { d: -1 }; } return null; }
function oppLiq(X, t, d, entry, R) { let best = null; for (const l of X.levels(t)) { const px = d > 0 ? l.hi : l.lo; if ((px - entry) * d < R) continue; if (X.taken(px, d > 0 ? 'hi' : 'lo', l.end, t)) continue; if (best == null || (px - entry) * d < (best - entry) * d) best = px; } return best; }
const tjr = p => ({ id: 'tjr:' + Object.entries(p).map(([k, v]) => k + '=' + v).join(','), fam: 'TJR sequence' + (p.pd ? ' + equilibrium' : '') + (p.bos ? ' + BOS' : '') + (p.draw ? ' + draw' : ''), tf: p.tf, desc: JSON.stringify(p),
  sig: (X, T, i) => { const c = T.c, b = c[i], a = T.atr[i]; const t = b.t + T.g; if (!WIN[p.w](et(t).min)) return null;
    for (let s = i - 1; s >= Math.max(30, i - p.n); s--) { const sw = took(X, c[s]); if (!sw) continue; const d = sw.d;
      let ext = d > 0 ? c[s].l : c[s].h; for (let k = s + 1; k <= i; k++) ext = d > 0 ? Math.min(ext, c[k].l) : Math.max(ext, c[k].h);
      // inverse FVG: a gap pointing -d (made during the push into the sweep or after it), first close through its far edge now
      let ok = false; for (let k = i - 1; k >= Math.max(s - 3, 3); k--) { const g1 = -d > 0 ? c[k - 2].h : c[k - 2].l, g2 = -d > 0 ? c[k].l : c[k].h; if ((g2 - g1) * -d < 0.1 * a) continue;
        const far = d > 0 ? Math.max(g1, g2) : Math.min(g1, g2); if ((b.c - far) * d <= 0) continue; let first = true; for (let j = k + 1; j < i; j++) if ((c[j].c - far) * d > 0) first = false; if (first) { ok = true; break; } }
      if (!ok) return null;
      if (p.bos) { const lv = lastPiv(c, s, d > 0); if (lv == null || (b.c - lv) * d <= 0) return null; }
      if (p.pd) { let hi = -Infinity, lo = Infinity; for (let k = Math.max(0, s - 24); k <= i; k++) { hi = Math.max(hi, c[k].h); lo = Math.min(lo, c[k].l); } const eq = (hi + lo) / 2; if ((b.c - eq) * d > 0) return null; }
      if (p.f === 'h4' && X.dir(14400, t) !== d) return null;
      if (p.f === 'h1h4' && (X.dir(14400, t) !== d || X.dir(3600, t) !== d)) return null; // lesson #5: bias from 4h AND 1h
      if (p.draw) { // DRAW ON LIQUIDITY (lesson #3): the closest untaken session high/low must be on the trade's side
        let up = null, dn = null; for (const l of X.levels(t)) { if (l.hi > b.c && !X.taken(l.hi, 'hi', l.end, t) && (up == null || l.hi < up)) up = l.hi; if (l.lo < b.c && !X.taken(l.lo, 'lo', l.end, t) && (dn == null || l.lo > dn)) dn = l.lo; }
        const tgtPx = d > 0 ? up : dn, other = d > 0 ? dn : up; if (tgtPx == null) return null; if (other != null && Math.abs(other - b.c) < Math.abs(tgtPx - b.c)) return null; }
      const stop = ext - d * 0.1 * a, R = Math.abs(b.c - stop); if (R < 0.3 * a || R > 5 * a) return null;
      const tp = p.tp === 'opp' ? oppLiq(X, t, d, b.c, R) : b.c + d * p.tp * R; if (tp == null) return null;
      if (p.e === 'eq') { // lesson #6 step 3: wait for a retrace to equilibrium (50% of sweep extreme .. confirmation close)
        const px = (b.c + ext) / 2; if ((px - stop) * d < 0.2 * a) return null; const R2 = Math.abs(px - stop); const tp2 = p.tp === 'opp' ? oppLiq(X, t, d, px, R2) : px + d * p.tp * R2; if (tp2 == null) return null;
        return { d, type: 'limit', px, ttl: 12, stop, tp: tp2, maxH: p.tf === 300 ? 6 : 12 }; }
      return { d, type: 'market', stop, tp, maxH: p.tf === 300 ? 6 : 12, m: p.m }; }
    return null; } });
const G = []; for (const tf of [300, 900]) for (const n of [6, 12, 24]) for (const w of ['open', 'ny', 'kz', 'any']) for (const pd of [0, 1]) for (const bos of [0, 1]) for (const tp of [2, 3, 'opp']) for (const f of ['none', 'h4']) for (const draw of [0, 1]) G.push(tjr({ tf, n, w, pd, bos, tp, f, draw }));
// ===== MICRO PULLBACK (Salim's lesson #8, Ross Cameron-style momentum) =====
// Momentum: close above 9 and 20 EMA (and 200 EMA if e2), MACD above its signal, a volume surge (>= vx x 20-bar average) in the
// last 6 candles; then a pullback of 1-3 red candles that stays above the 20 EMA on LIGHTER volume than the surge (heavy
// selling = red flag, skip); entry = buy stop at the high of the first green candle after the pullback; stop = that green
// candle's low (or the pullback low, st='pb'); target tp x risk. Shorts are the mirror image (sh=1).
const micro = p => ({ id: 'micro:' + Object.entries(p).map(([k, v]) => k + '=' + v).join(','), fam: 'Micro pullback (lesson #8)', tf: p.tf, desc: JSON.stringify(p),
  sig: (X, T, i) => { const c = T.c, b = c[i]; if (i < 220) return null; const t = b.t + T.g; if (p.w !== 'any' && !WIN[p.w](et(t).min)) return null;
    for (const d of p.sh ? [1, -1] : [1]) { const up = x => d > 0 ? x.c > x.o : x.c < x.o;
      if (!up(b) || (b.c - T.e9[i]) * d <= 0 || (b.c - T.e20[i]) * d <= 0 || (T.macd[i] - T.macdS[i]) * d <= 0) continue; if (p.e2 && (b.c - T.e200[i]) * d <= 0) continue;
      let k = i - 1, red = 0; while (k > i - 5 && !up(c[k])) { red++; k--; } if (red < 1 || red > 3) continue;
      let pbExt = Infinity * d; for (let j = k + 1; j < i; j++) pbExt = d > 0 ? Math.min(pbExt, c[j].l) : Math.max(pbExt, c[j].h); pbExt = d > 0 ? Math.min(pbExt, b.l) : Math.max(pbExt, b.h);
      if ((pbExt - T.e20[i]) * d < 0) continue;
      let av = 0; for (let j = i - 26; j < i - 6; j++) av += c[j].v || 0; av /= 20; let surge = 0; for (let j = k - 5; j <= k; j++) surge = Math.max(surge, c[j].v || 0); if (!(av > 0) || surge < p.vx * av) continue;
      let pbv = 0; for (let j = k + 1; j < i; j++) pbv = Math.max(pbv, c[j].v || 0); if (pbv >= surge) continue; // heavy selling on the dip
      const a = T.atr[i], px = d > 0 ? b.h : b.l, stop = (p.st === 'pb' ? pbExt : (d > 0 ? b.l : b.h)) - d * 0.05 * a; const R = Math.abs(px - stop); if (R < 0.2 * a || R > 3 * a) continue;
      return { d, type: 'stop', px, ttl: 2, stop, tp: px + d * p.tp * R, maxH: p.tf === 300 ? 4 : 12 }; }
    return null; } });
// ===== T.A.E. (Salim's lesson #11, Rayner Teo) =====
// Trend: close above (long) / below (short) the 200 MA (ma='ema' or 'sma'). Area of value: the candle's low (high) comes within
// 0.3 ATR of a recent swing low (high) that has held (no close beyond it since it formed, 5-60 bars old). Entry trigger on that
// candle: hammer / shooting star (wick >= 2x body, close in the outer third) or engulfing (body engulfs the previous opposite body),
// pat='hammer' | 'engulf' | 'any'. Entry at the close; stop past the candle's wick; target tp x risk or the last swing high (tp='swing').
const tae = p => ({ id: 'tae:' + Object.entries(p).map(([k, v]) => k + '=' + v).join(','), fam: 'T.A.E. (lesson #11)', tf: p.tf, desc: JSON.stringify(p),
  sig: (X, T, i) => { const c = T.c, b = c[i], q = c[i - 1], a = T.atr[i]; if (i < 220) return null; const ma = p.ma === 'sma' ? T.s200[i] : T.e200[i]; if (ma == null) return null;
    for (const d of [1, -1]) { if ((b.c - ma) * d <= 0) continue;
      const body = Math.abs(b.c - b.o), rng = b.h - b.l; if (!(rng > 0)) continue; const lowW = Math.min(b.o, b.c) - b.l, upW = b.h - Math.max(b.o, b.c);
      const ham = d > 0 ? lowW >= 2 * Math.max(body, 0.05 * rng) && (b.c - b.l) / rng >= 0.66 : upW >= 2 * Math.max(body, 0.05 * rng) && (b.h - b.c) / rng >= 0.66;
      const eng = d > 0 ? b.c > b.o && q.c < q.o && b.c >= q.o && b.o <= q.c : b.c < b.o && q.c > q.o && b.c <= q.o && b.o >= q.c;
      if (!(p.pat === 'hammer' ? ham : p.pat === 'engulf' ? eng : ham || eng)) continue;
      let lvl = null; for (let k = i - 5; k >= i - 60; k--) { if (!pivot(c, k, d < 0)) continue; const L = d > 0 ? c[k].l : c[k].h; let held = true; for (let j = k + 1; j < i; j++) if ((c[j].c - L) * d < 0) { held = false; break; } if (!held) continue;
        const touch = d > 0 ? b.l : b.h; if (Math.abs(touch - L) <= 0.3 * a || (touch - L) * d < 0 && (b.c - L) * d > 0) { lvl = L; break; } }
      if (lvl == null) continue;
      const stop = (d > 0 ? b.l : b.h) - d * 0.1 * a, R = Math.abs(b.c - stop); if (R < 0.2 * a || R > 3 * a) continue;
      let tp; if (p.tp === 'swing') { const sw = lastPiv(c, i, d > 0); if (sw == null || (sw - b.c) * d < R) continue; tp = sw; } else tp = b.c + d * p.tp * R;
      return { d, type: 'market', stop, tp, maxH: p.tf === 14400 ? 96 : p.tf === 3600 ? 36 : 12 }; }
    return null; } });
// ===== MA PULLBACK (Salim's lesson #12, Rayner Teo) =====
// Trend: close beyond the 200 EMA and 50 EMA beyond 200 EMA. Area of value: within the last 5 bars price touched the 50 EMA
// (low <= 50 EMA + 0.2 ATR for longs). Trigger: 'ma5' = this candle closes back above the 5-SMA after the previous close was below it,
// or 'candle' = hammer/engulfing. Stop: 1 ATR beyond the pullback extreme (his rule) or 0.1 ATR (sk). Exit: tp x risk, last swing
// high ('swing'), or 'trail' = no target, exit on a close beyond the 50 EMA (trend following).
const mapb = p => ({ id: 'mapb:' + Object.entries(p).map(([k, v]) => k + '=' + v).join(','), fam: 'MA pullback (lesson #12)', tf: p.tf, desc: JSON.stringify(p),
  sig: (X, T, i) => { const c = T.c, b = c[i], q = c[i - 1], a = T.atr[i]; if (i < 220) return null;
    for (const d of [1, -1]) { if ((b.c - T.e200[i]) * d <= 0 || (T.e50[i] - T.e200[i]) * d <= 0) continue;
      let ext = d > 0 ? Infinity : -Infinity, touched = false; for (let k = i - 4; k <= i; k++) { ext = d > 0 ? Math.min(ext, c[k].l) : Math.max(ext, c[k].h); if (d > 0 ? c[k].l <= T.e50[k] + 0.2 * a : c[k].h >= T.e50[k] - 0.2 * a) touched = true; }
      if (!touched || (b.c - T.e50[i]) * d <= 0) continue;
      let trig; if (p.trig === 'ma5') trig = (b.c - T.s5[i]) * d > 0 && (q.c - T.s5[i - 1]) * d <= 0;
      else { const body = Math.abs(b.c - b.o), rng = b.h - b.l || 1, lw = Math.min(b.o, b.c) - b.l, uw = b.h - Math.max(b.o, b.c);
        const ham = d > 0 ? lw >= 2 * Math.max(body, 0.05 * rng) && (b.c - b.l) / rng >= 0.66 : uw >= 2 * Math.max(body, 0.05 * rng) && (b.h - b.c) / rng >= 0.66;
        const eng = d > 0 ? b.c > b.o && q.c < q.o && b.c >= q.o && b.o <= q.c : b.c < b.o && q.c > q.o && b.c <= q.o && b.o >= q.c; trig = ham || eng; }
      if (!trig) continue;
      const stop = ext - d * p.sk * a, R = Math.abs(b.c - stop); if (R < 0.3 * a || R > 5 * a) continue;
      if (p.ex === 'trail') return { d, type: 'market', stop, tp: null, trail: true, maxH: p.tf === 14400 ? 720 : p.tf === 3600 ? 240 : 72 };
      let tp; if (p.ex === 'swing') { const sw = lastPiv(c, i, d > 0); if (sw == null || (sw - b.c) * d < 0.8 * R) continue; tp = sw; } else tp = b.c + d * p.ex * R;
      return { d, type: 'market', stop, tp, maxH: p.tf === 14400 ? 96 : p.tf === 3600 ? 36 : 12 }; }
    return null; } });
if (process.env.SUB === 'mapb') { G.length = 0; for (const tf of [900, 3600, 14400]) for (const trig of ['ma5', 'candle']) for (const sk of [1, 0.1]) for (const ex of [2, 3, 'swing', 'trail']) G.push(mapb({ tf, trig, sk, ex })); }
if (process.env.SUB === 'lib') { const { LIB } = await import('../scripts/strategy_lib.mjs'); G.length = 0; for (const S of LIB) if (/^(tjrseq|micro):/.test(S.id)) G.push(S); }
if (process.env.SUB === 'tae') { G.length = 0; for (const tf of [900, 3600, 14400]) for (const ma of ['ema', 'sma']) for (const pat of ['hammer', 'engulf', 'any']) for (const tp of [1.5, 2, 3, 'swing']) G.push(tae({ tf, ma, pat, tp })); }
if (process.env.SUB === 'micro') { G.length = 0; for (const tf of [300, 900, 3600]) for (const vx of [2, 3, 5]) for (const st of ['bar', 'pb']) for (const tp of [2, 3]) for (const e2 of [0, 1]) for (const sh of [0, 1]) for (const w of ['any', 'ny']) G.push(micro({ tf, vx, st, tp, e2, sh, w })); }
if (process.env.SUB === 'mgmt') { G.length = 0; for (const n of [12, 24]) for (const w of ['ny', 'kz']) for (const tp of [2, 3]) for (const m of ['none', 'be', 'p1', 'p1be']) G.push(tjr({ tf: 900, n, w, pd: 0, bos: 0, tp, f: 'h4', draw: 0, m })); }
if (process.env.SUB === 'eq') { G.length = 0; for (const tf of [300, 900]) for (const n of [12, 24]) for (const w of ['open', 'ny', 'kz']) for (const tp of [1.33, 2, 3, 'opp']) for (const e of ['mkt', 'eq']) for (const f of ['none', 'h4']) G.push(tjr({ tf, n, w, pd: 0, bos: 0, tp, f, draw: 0, e })); }
if (process.env.SUB === 'h1h4') { G.length = 0; for (const n of [12, 24]) for (const w of ['kz', 'ny', 'any']) for (const tp of [2, 3]) for (const bos of [0, 1]) for (const f of ['h4', 'h1h4']) G.push(tjr({ tf: 900, n, w, pd: 0, bos, tp, f, draw: 0 })); }
// DAY1=1 (lesson #9 "one setup a day"): keep only the first trade of each New York day
const day1 = tr => { if (!process.env.DAY1) return tr; const seen = new Set(); return tr.filter(x => { const k = et(x.t).day; if (seen.has(k)) return false; seen.add(k); return true; }); };
if (process.env.ONLY) { const S = G.find(x => x.id === process.env.ONLY); const tr = day1(simulate(S)); const j = judge(tr);
  const day = {}; for (const x of tr) { const k = Math.floor((x.t - 5 * 3600) / 86400); day[k] = (day[k] || 0) + x.Rn; }
  const tot = tr.reduce((s, x) => s + x.Rn, 0), wins = tr.map(x => x.Rn).filter(v => v > 0).sort((a, b) => b - a), days = Object.values(day).sort((a, b) => b - a);
  let eq = 0, pk = 0, dd = 0, ls = 0, lsMax = 0; for (const x of tr) { eq += x.Rn; pk = Math.max(pk, eq); dd = Math.max(dd, pk - eq); ls = x.Rn < 0 ? ls + 1 : 0; lsMax = Math.max(lsMax, ls); }
  const sess = { Asia: [], London: [], NY: [] }; for (const x of tr) { const m = et(x.t).min; (m >= 1200 || m < 120 ? sess.Asia : m < 420 ? sess.London : sess.NY).push(x.Rn); }
  console.log(S.id, 'trades', tr.length, 'total', tot.toFixed(1) + 'R', 'won', Math.round(100 * tr.filter(x => x.pnl > 0).length / tr.length) + '%');
  console.log('best day', days[0].toFixed(2) + 'R =', Math.round(100 * days[0] / tot) + '% of total profit; best 3 trades', Math.round(100 * wins.slice(0, 3).reduce((a, b) => a + b, 0) / tot) + '%; days traded', days.length, 'green days', days.filter(v => v > 0).length);
  { const R = tr.map(x => x.Rn), m = R.reduce((a, b) => a + b, 0) / R.length, sd = Math.sqrt(R.reduce((a, b) => a + (b - m) ** 2, 0) / (R.length - 1)), W = R.filter(v => v > 0), L = R.filter(v => v <= 0);
    console.log(`expectancy ${(W.length / R.length).toFixed(2)} x ${(W.reduce((a, b) => a + b, 0) / W.length).toFixed(2)}R - ${(L.length / R.length).toFixed(2)} x ${(-L.reduce((a, b) => a + b, 0) / L.length).toFixed(2)}R = ${m.toFixed(3)}R; spread per trade ${sd.toFixed(2)}R; trades to be ~95% sure edge > 0: ${Math.ceil((1.65 * sd / m) ** 2)}`); }
  if (process.env.DUMP) fs.writeFileSync(process.env.DUMP, JSON.stringify(tr.map(x => [x.t, x.t + x.hold, +x.Rn.toFixed(4)])));
  console.log('max drawdown', dd.toFixed(1) + 'R; longest losing streak', lsMax);
  for (const [k, v] of Object.entries(sess)) if (v.length) console.log(' ', k, v.length, 'trades', (v.reduce((a, b) => a + b, 0) / v.length).toFixed(2) + 'R avg');
  // prop challenge: +5R before -4R, start at every trade
  let pass = 0, fail = 0; for (let s0 = 0; s0 < tr.length; s0++) { let e = 0; for (let q = s0; q < tr.length; q++) { e += tr[q].Rn; if (e >= 5) { pass++; break; } if (e <= -4) { fail++; break; } } }
  for (const rk of [0.01, 0.02, 0.05]) { let bal = 1, pkb = 1, ddp = 0; for (const x of tr) { bal *= 1 + rk * x.Rn; pkb = Math.max(pkb, bal); ddp = Math.max(ddp, 1 - bal / pkb); } console.log(`  risk ${rk * 100}%/trade: account x${bal.toFixed(2)} over 6 months, worst drop ${(ddp * 100).toFixed(0)}%`); }
  console.log('prop challenge (+5R before -4R) from every start:', pass, 'pass', fail, 'fail'); process.exit(0); }
const t0 = Date.now(); const rows = G.map(S => { const tr = day1(simulate(S)); return { id: S.id, fam: S.fam, ...judge(tr) }; });
const fakes = fakeStrats(+(process.env.FAKES || 200)).map(S => judge(simulate(S))); const fakePass = fakes.filter(f => f.pass).length / fakes.length;
const fam = {}; for (const r of rows) { const f = (fam[r.fam] ||= { n: 0, pass: 0, prelim: 0, Rs: [] }); f.n++; if (r.pass) f.pass++; if (r.prelim) f.prelim++; if (r.n >= 20) f.Rs.push(r.R); }
const med = a => { const b = a.slice().sort((x, y) => x - y); return b.length ? +b[Math.floor(b.length / 2)].toFixed(3) : null; };
console.log(`TJR sequence: ${rows.length} versions in ${Math.round((Date.now() - t0) / 1000)}s | passed ${rows.filter(r => r.pass).length} | fake pass rate ${(fakePass * 100).toFixed(1)}% -> ~${(fakePass * rows.length).toFixed(1)} lucky passes expected`);
for (const [k, f] of Object.entries(fam)) console.log(k.padEnd(36), `${f.pass}/${f.n} passed, ${f.prelim} profitable all thirds, median ${med(f.Rs)}R`);
const show = r => `${r.id.padEnd(62)} ${String(r.n).padStart(4)} tr  ${r.R >= 0 ? '+' : ''}${r.R.toFixed(3)}R  thirds ${r.st.map(s => `${s.n}/${(s.win * 100).toFixed(0)}%/${s.R.toFixed(2)}`).join(' ')}${r.rand ? '  rand ' + r.rand.map(x => x.toFixed(2)).join(' ') : ''} ${r.pass ? 'PASS' : ''}`;
console.log('-- best by avg R (20+ trades) --'); for (const r of rows.filter(r => r.n >= 20).sort((a, b) => b.R - a.R).slice(0, 12)) console.log(show(r));
console.log('-- profitable in all thirds --'); for (const r of rows.filter(r => r.prelim)) console.log(show(r));
fs.writeFileSync(new URL('tjr_sequence_results.json', import.meta.url), JSON.stringify({ updated: new Date().toISOString(), versions: rows.length, fakePassRate: fakePass, rows: rows.map(({ id, fam, n, R, st, pass, prelim, rand }) => ({ id, fam, n, R: +R.toFixed(3), st, pass, prelim, rand })) }, null, 1));
