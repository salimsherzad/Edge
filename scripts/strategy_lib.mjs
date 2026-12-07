// STRATEGY LIBRARY (Dec 5, Salim): "liquidity sweeps, breaks of structure, fair value gaps, targets at the Asian and London
// session highs/lows ... research good traders and books, 100-200 strategies, and put them in the app and the robot".
// One shared file so the 6-month test (research/strategy_library_test.mjs) and the live lab (scripts/lab.mjs) run the
// EXACT same rules. Every rule only sees candles that have CLOSED (no look-ahead).
//
// A rule returns an ORDER for the candle that just closed (index i of its timeframe) or null:
//   { d: 1 long / -1 short, type: 'market' (fill at that close) | 'limit' | 'stop' (fill when price trades to px),
//     px, ttl (candles of its timeframe a limit/stop order waits), stop, tp (prices; tp null = exit by rule/time),
//     maxH (hours), exit: optional name of an exit rule checked on each closed candle ('sma5', 'mid', 'flip') }
//
// Sources the families come from (ideas only; every number below is ours and gets tested):
//  ICT / "smart money" (Michael Huddleston): liquidity sweeps of session highs/lows, market structure shift, fair value gaps,
//    order blocks, killzones, Silver Bullet (10-11 AM NY), London "Judas swing", midnight open / power of three.
//  Linda Raschke & Larry Connors, "Street Smarts" (1995): Turtle Soup, 80-20 reversal.  Connors & Alvarez, "Short Term
//  Trading Strategies That Work" (2008): RSI(2) pullbacks with the 200 MA.  Richard Dennis / Curtis Faith, "Way of the
//  Turtle": Donchian 20/55 breakouts.  Toby Crabel, "Day Trading with Short Term Price Patterns and Opening Range Breakout"
//  (1990): ORB, NR4/NR7, inside bars.  John Bollinger, "Bollinger on Bollinger Bands": band reversion and the squeeze
//  (John Carter's TTM squeeze = Bollinger inside Keltner).  Alexander Elder, "Trading for a Living": Triple Screen.
//  Gerald Appel: MACD.  VWAP pullback / reversion (institutional benchmark).  Classic forex "Asian range breakout".
//  Crypto-specific: CME weekend gap fill, liquidation-candle fade.

// ---------- time helpers (New York time, with US daylight saving) ----------
const dstCache = new Map();
function dstRange(y) { if (dstCache.has(y)) return dstCache.get(y);
  const nthSun = (m, n) => { const d = new Date(Date.UTC(y, m, 1)); const first = (7 - d.getUTCDay()) % 7; return Date.UTC(y, m, 1 + first + 7 * (n - 1)) / 1000; };
  const r = [nthSun(2, 2) + 7 * 3600, nthSun(10, 1) + 6 * 3600]; dstCache.set(y, r); return r; }
export function et(t) { const y = new Date(t * 1000).getUTCFullYear(); const [a, b] = dstRange(y); const off = t >= a && t < b ? -4 : -5;
  const loc = t + off * 3600; const day = Math.floor(loc / 86400); return { day, min: Math.floor((loc - day * 86400) / 60), dow: (day + 4) % 7, dayStart: day * 86400 - off * 3600 }; }

// ---------- indicators ----------
const ema = (x, n) => { const k = 2 / (n + 1); const o = new Array(x.length); for (let i = 0; i < x.length; i++) o[i] = i ? x[i] * k + o[i - 1] * (1 - k) : x[i]; return o; };
const sma = (x, n) => { const o = new Array(x.length).fill(null); let s = 0; for (let i = 0; i < x.length; i++) { s += x[i]; if (i >= n) s -= x[i - n]; if (i >= n - 1) o[i] = s / n; } return o; };
const stdev = (x, n, m) => { const o = new Array(x.length).fill(null); for (let i = n - 1; i < x.length; i++) { let s = 0; for (let j = i - n + 1; j <= i; j++) s += (x[j] - m[i]) ** 2; o[i] = Math.sqrt(s / n); } return o; };
const atrS = (c, n = 14) => { const o = []; let a = 0; c.forEach((b, i) => { const p = c[i - 1]; const tr = p ? Math.max(b.h - b.l, Math.abs(b.h - p.c), Math.abs(b.l - p.c)) : b.h - b.l; a = i ? (a * (n - 1) + tr) / n : tr; o.push(a); }); return o; };
const rsiS = (c, n) => { const o = [50]; let g = 0, l = 0; for (let i = 1; i < c.length; i++) { const d = c[i].c - c[i - 1].c, up = Math.max(d, 0), dn = Math.max(-d, 0);
  if (i <= n) { g += up / n; l += dn / n; } else { g = (g * (n - 1) + up) / n; l = (l * (n - 1) + dn) / n; } o.push(i < n ? 50 : l === 0 ? 100 : 100 - 100 / (1 + g / l)); } return o; };
function supertrend(c, n = 10, m = 3) { const dir = []; let a = 0, up = 0, dn = 0, d = 1;
  for (let i = 0; i < c.length; i++) { const b = c[i], p = i ? c[i - 1] : null; const tr = p ? Math.max(b.h - b.l, Math.abs(b.h - p.c), Math.abs(b.l - p.c)) : b.h - b.l; a = i ? (a * (n - 1) + tr) / n : tr;
    const mid = (b.h + b.l) / 2, bu = mid + m * a, bl = mid - m * a; up = p && p.c <= up ? Math.min(bu, up) : bu; dn = p && p.c >= dn ? Math.max(bl, dn) : bl;
    if (d === 1 && b.c < dn) d = -1; else if (d === -1 && b.c > up) d = 1; dir.push(d); } return dir; }
const stoch = (c, n = 14) => c.map((b, i) => { if (i < n) return 50; let h = -Infinity, l = Infinity; for (let j = i - n + 1; j <= i; j++) { h = Math.max(h, c[j].h); l = Math.min(l, c[j].l); } return h > l ? 100 * (b.c - l) / (h - l) : 50; });
export const lb = (arr, t) => { let lo = 0, hi = arr.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m].t <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
function sparse(v, f) { const L = [v.slice()]; for (let k = 1; (1 << k) <= v.length; k++) { const p = L[k - 1], q = new Array(v.length - (1 << k) + 1); for (let i = 0; i < q.length; i++) q[i] = f(p[i], p[i + (1 << (k - 1))]); L.push(q); }
  return (a, b) => { if (b < a) return null; const k = 31 - Math.clz32(b - a + 1); return f(L[k][a], L[k][b - (1 << k) + 1]); }; }

// ---------- context: all timeframes + indicators + New York session levels ----------
// C = { 300: 5-min, 900: 15-min, 3600: 1-hour } closed candles {t,o,h,l,c,v}. 4-hour is built from the 1-hour.
export function buildContext(C) {
  const X = { tf: {} };
  { const out = []; let cur = null; for (const b of C[3600]) { const k = Math.floor(b.t / 14400) * 14400; if (!cur || cur.t !== k) { if (cur && cur.n === 4) out.push(cur); cur = { t: k, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v || 0, n: 0 }; } cur.h = Math.max(cur.h, b.h); cur.l = Math.min(cur.l, b.l); cur.c = b.c; cur.v += b.v || 0; cur.n++; } if (cur && cur.n === 4) out.push(cur); C[14400] = out; }
  for (const g of [300, 900, 3600, 14400]) { const c = C[g]; if (!c || !c.length) continue; const x = c.map(b => b.c);
    const m20 = sma(x, 20), sd = stdev(x, 20, m20), a = atrS(c), e20 = ema(x, 20); const macd = ema(x, 12).map((v, i) => v - ema(x, 26)[i]);
    const T = { g, c, atr: a, e9: ema(x, 9), e20, e21: ema(x, 21), e50: ema(x, 50), e200: ema(x, 200), s5: sma(x, 5), s200: sma(x, 200), rsi14: rsiS(c, 14), rsi2: rsiS(c, 2),
      st: supertrend(c), bbM: m20, bbU: m20.map((m, i) => m == null ? null : m + 2 * sd[i]), bbL: m20.map((m, i) => m == null ? null : m - 2 * sd[i]),
      kcU: e20.map((m, i) => m + 1.5 * a[i]), kcL: e20.map((m, i) => m - 1.5 * a[i]), stoch: stoch(c), macd, macdS: null, vwap: null };
    T.macdS = ema(macd, 9);
    // the macd above recomputes ema(26) per bar in map(): fix cheaply
    { const e12 = ema(x, 12), e26 = ema(x, 26); T.macd = e12.map((v, i) => v - e26[i]); T.macdS = ema(T.macd, 9); }
    // VWAP anchored at 00:00 UTC each day
    { const o = []; let pv = 0, vv = 0, day = -1; for (const b of c) { const d = Math.floor(b.t / 86400); if (d !== day) { day = d; pv = 0; vv = 0; } const tp = (b.h + b.l + b.c) / 3, v = b.v || 1; pv += tp * v; vv += v; o.push(pv / vv); } T.vwap = o; }
    T.hiMax = sparse(c.map(b => b.h), Math.max); T.loMin = sparse(c.map(b => b.l), Math.min);
    X.tf[g] = T; }
  // trend of the last CLOSED candle of a timeframe at time t
  X.dir = (g, t) => { const T = X.tf[g]; const k = lb(T.c, t - g); return k < 0 ? 0 : T.st[k]; };
  X.emaAbove = (g, t, key = 'e200') => { const T = X.tf[g]; const k = lb(T.c, t - g); return k < 0 ? 0 : T.c[k].c > T[key][k] ? 1 : -1; };
  // session levels from 5-min candles (New York time): Asia 8 PM-midnight, London 2-5 AM, previous day, previous week,
  // midnight open, opening ranges (London 3:00-3:30, New York 9:30-10:00), CME weekend gap.
  const c5 = C[300]; X.c5 = c5; X.hi5 = sparse(c5.map(b => b.h), Math.max); X.lo5 = sparse(c5.map(b => b.l), Math.min);
  const S = new Map(); const get = d => { let s = S.get(d); if (!s) S.set(d, s = { d }); return s; };
  const add = (s, k, b, end) => { const r = s[k]; if (!r) s[k] = { hi: b.h, lo: b.l, end, n: 1 }; else { r.hi = Math.max(r.hi, b.h); r.lo = Math.min(r.lo, b.l); r.n++; } };
  for (const b of c5) { const e = et(b.t); const s = get(e.day);
    if (e.min >= 1200) add(get(e.day + 1), 'asia', b, e.dayStart + 86400);
    if (e.min >= 120 && e.min < 300) add(s, 'lon', b, e.dayStart + 300 * 60);
    if (e.min >= 180 && e.min < 210) add(s, 'orbL', b, e.dayStart + 210 * 60);
    if (e.min >= 570 && e.min < 600) add(s, 'orbN', b, e.dayStart + 600 * 60);
    add(s, 'day', b, e.dayStart + 86400);
    if (e.min === 0) s.open = b.o; if (s.dayStart == null) s.dayStart = e.dayStart; s.dow = e.dow;
    if (e.dow === 5 && e.min >= 1020 && e.min < 1025) s.cmeClose = b.o;  // Friday 5 PM ET
    if (e.dow === 0 && e.min >= 1080 && e.min < 1085) s.cmeOpen = b.o; } // Sunday 6 PM ET
  X.sess = S;
  // active liquidity levels at time t (only complete ones): name, hi, lo, end
  const lvMemo = new Map(); X.levels = t => { let r = lvMemo.get(t); if (!r) { r = levelsRaw(t); if (lvMemo.size > 200000) lvMemo.clear(); lvMemo.set(t, r); } return r; };
  const levelsRaw = t => { const e = et(t), s = S.get(e.day), y = S.get(e.day - 1), out = [];
    if (s && s.asia && s.asia.end <= t) out.push({ name: 'Asia', ...s.asia });
    const lon = e.min >= 300 ? s && s.lon : y && y.lon; if (lon && lon.end <= t && lon.n >= 30) out.push({ name: 'London', ...lon });
    if (y && y.day && y.day.n > 200) out.push({ name: 'Prev day', ...y.day });
    // previous week (Mon-Sun, NY time)
    { const back = (e.dow + 6) % 7; let hi = -Infinity, lo = Infinity, n = 0; for (let k = 1; k <= 7; k++) { const w = S.get(e.day - back - k); if (w && w.day) { hi = Math.max(hi, w.day.hi); lo = Math.min(lo, w.day.lo); n++; } }
      if (n >= 6) out.push({ name: 'Prev week', hi, lo, end: (s ? s.dayStart : t) - back * 86400 }); }
    return out; };
  // has price traded beyond px (side 'hi' = above, 'lo' = below) between time a and time b (5-min candles)?
  X.taken = (px, side, a, b) => { const i = lb(c5, a - 1) + 1, j = lb(c5, b - 300); if (j < i) return false; return side === 'hi' ? X.hi5(i, j) > px : X.lo5(i, j) < px; };
  return X;
}

// ---------- building blocks ----------
const H = 3600;
function pivotHi(c, k, w = 2) { for (let j = 1; j <= w; j++) if (!c[k - j] || !c[k + j] || c[k - j].h >= c[k].h || c[k + j].h > c[k].h) return false; return true; }
function pivotLo(c, k, w = 2) { for (let j = 1; j <= w; j++) if (!c[k - j] || !c[k + j] || c[k - j].l <= c[k].l || c[k + j].l < c[k].l) return false; return true; }
function lastPivot(c, before, hi, w = 2, back = 40) { for (let k = before - w; k >= Math.max(w, before - back); k--) if (hi ? pivotHi(c, k, w) : pivotLo(c, k, w)) return { k, p: hi ? c[k].h : c[k].l }; return null; }
// sweep of an untaken session level on candle i: wick through, close back inside. d = 1: swept a LOW (bullish), -1: swept a HIGH.
// took: candle i traded through an untaken session level (close anywhere) -> the liquidity was taken (for structure-shift setups)
function tookAt(X, T, i, names) { const key = 'w' + i + '|' + (names ? names.join() : '*'); const M = (T.swMemo ||= new Map()); if (M.has(key)) return M.get(key);
  const b = T.c[i]; let r = null; if (b) for (const l of X.levels(b.t).filter(l => !names || names.includes(l.name))) {
    if (b.l < l.lo && !X.taken(l.lo, 'lo', l.end, b.t)) { r = { d: 1, ext: b.l, lvl: l.lo, name: l.name, l }; break; }
    if (b.h > l.hi && !X.taken(l.hi, 'hi', l.end, b.t)) { r = { d: -1, ext: b.h, lvl: l.hi, name: l.name, l }; break; } }
  M.set(key, r); return r; }
function sweepAt(X, T, i, names) { const key = i + '|' + (names ? names.join() : '*'); const M = (T.swMemo ||= new Map()); if (M.has(key)) return M.get(key); const r = sweepRaw(X, T, i, names); M.set(key, r); return r; }
function sweepRaw(X, T, i, names) { const b = T.c[i]; if (!b) return null; const lv = X.levels(b.t).filter(l => !names || names.includes(l.name)); let best = null;
  for (const l of lv) {
    if (b.l < l.lo && b.c > l.lo && !X.taken(l.lo, 'lo', l.end, b.t)) { const r = { d: 1, ext: b.l, lvl: l.lo, name: l.name, l }; if (!best || r.lvl < best.lvl) best = r; }
    if (b.h > l.hi && b.c < l.hi && !X.taken(l.hi, 'hi', l.end, b.t)) { const r = { d: -1, ext: b.h, lvl: l.hi, name: l.name, l }; if (!best) best = r; } }
  return best; }
// nearest untaken opposite-side liquidity at least minR away (for targets)
function oppTarget(X, t, d, entry, R, minR = 1) { let best = null;
  for (const l of X.levels(t)) { const px = d > 0 ? l.hi : l.lo; if ((px - entry) * d < minR * R) continue; if (X.taken(px, d > 0 ? 'hi' : 'lo', l.end, t)) continue; if (best == null || (px - entry) * d < (best - entry) * d) best = px; }
  return best; }
const inKZ = t => { const m = et(t).min; return (m >= 120 && m < 300) || (m >= 420 && m < 660); };
const tgt = (X, T, i, d, entry, stop, mode) => { const R = Math.abs(entry - stop); if (!(R > 0)) return undefined;
  if (mode === 'opp') return oppTarget(X, T.c[i].t + T.g, d, entry, R, 1) ?? undefined; const m = parseFloat(mode); return entry + d * m * R; };
const htfOK = (X, t, d, f) => !f || f === 'none' ? true : f === 'h1' ? X.dir(3600, t) === d : f === 'h4' ? X.dir(14400, t) === d : f === 'h1h4' ? X.dir(3600, t) === d && X.dir(14400, t) === d : f === 'ema200' ? X.emaAbove(3600, t) === d : true;
const winOK = (t, w) => !w || w === 'any' ? true : w === 'kz' ? inKZ(t) : w === 'lon' ? (m => m >= 120 && m < 300)(et(t).min) : w === 'ny' ? (m => m >= 420 && m < 660)(et(t).min) : w === 'sb' ? (m => m >= 600 && m < 660)(et(t).min) : true;
const TFN = { 300: '5m', 900: '15m', 3600: '1h', 14400: '4h' };
const WN = { kz: 'killzone (2-5 AM and 7-11 AM NY)', lon: 'London (2-5 AM NY)', ny: 'New York (7-11 AM)', sb: 'Silver Bullet (10-11 AM NY)' };
const TRN = { none: 'no', h1: '1-hour', h4: '4-hour', h1h4: '1-hour and 4-hour', ema200: '1-hour 200 EMA' };

// ---------- families ----------
const F = {};
// 1. Sweep reversal: wick through an untaken session high/low, close back inside -> trade back the other way.
F.sweep = p => ({ fam: 'Liquidity sweep reversal', desc: `${TFN[p.tf]} candle sweeps ${p.lv ? p.lv.join('/') : 'any session'} high/low and closes back inside; stop past the wick; target ${p.tp === 'opp' ? 'the opposite liquidity' : p.tp + 'R'}${p.f !== 'none' ? '; with the ' + TRN[p.f] + ' trend' : ''}${p.w !== 'any' ? '; ' + WN[p.w] + ' only' : ''}.`,
  sig: (X, T, i) => { const s = sweepAt(X, T, i, p.lv); if (!s) return null; const t = T.c[i].t + T.g; if (!htfOK(X, t, s.d, p.f) || !winOK(t, p.w)) return null;
    const e = T.c[i].c, a = T.atr[i], stop = s.ext - s.d * 0.1 * a; if (Math.abs(e - stop) < 0.2 * a) return null; const tp = tgt(X, T, i, s.d, e, stop, p.tp); if (tp === undefined) return null;
    return { d: s.d, type: 'market', stop, tp, maxH: p.maxH || 12 }; } });
// 2. Sweep + market structure shift (MSS / CHoCH): after a sweep, a close through the last swing point the other way.
//    entry 'mkt' = at that close; 'fvg' = limit at the fair value gap the move left (ICT 2022 model); 'ce' = gap midpoint.
F.mss = p => ({ fam: 'Sweep + structure shift' + (p.e !== 'mkt' ? ' + FVG entry' : ''), desc: `${TFN[p.tf]}: sweep of ${p.lv ? p.lv.join('/') : 'a session'} high/low, then a close through the last swing point (structure shift) within ${p.n} candles; entry ${p.e === 'mkt' ? 'at that close' : p.e === 'ce' ? 'at the middle of the fair value gap' : 'at the edge of the fair value gap'}; stop past the sweep; target ${p.tp === 'opp' ? 'the opposite liquidity' : p.tp + 'R'}${p.f !== 'none' ? '; with the ' + TRN[p.f] + ' trend' : ''}${p.w !== 'any' ? '; ' + WN[p.w] + ' only' : ''}.`,
  sig: (X, T, i) => { const c = T.c, b = c[i], a = T.atr[i];
    for (let s = i; s >= Math.max(5, i - p.n); s--) { const sw = tookAt(X, T, s, p.lv); if (!sw) continue; const d = sw.d;
      let ext = sw.ext; for (let k = s + 1; k <= i; k++) ext = d > 0 ? Math.min(ext, c[k].l) : Math.max(ext, c[k].h); // lowest point after the sweep
      const pv = lastPivot(c, s, d > 0, 2, 40); if (!pv) continue; const lvl = pv.p;
      if (!((b.c - lvl) * d > 0)) continue; let first = true; for (let k = s; k < i; k++) if ((c[k].c - lvl) * d > 0) first = false; if (!first) continue; // first close through
      if ((b.c - sw.lvl) * d <= 0) continue; sw.ext = ext;
      const t = b.t + T.g; if (!htfOK(X, t, d, p.f) || !winOK(t, p.w)) return null; const stop = sw.ext - d * 0.1 * a;
      if (p.e === 'mkt') { const tp = tgt(X, T, i, d, b.c, stop, p.tp); if (tp === undefined || Math.abs(b.c - stop) < 0.2 * a) return null; return { d, type: 'market', stop, tp, maxH: p.maxH || 12 }; }
      for (let k = i; k >= s + 1; k--) { const g1 = d > 0 ? c[k - 2].h : c[k - 2].l, g2 = d > 0 ? c[k].l : c[k].h; if ((g2 - g1) * d <= 0.05 * a) continue;
        const px = p.e === 'ce' ? (g1 + g2) / 2 : g2; if ((px - stop) * d < 0.2 * a) return null; const tp = tgt(X, T, i, d, px, stop, p.tp); if (tp === undefined || (tp - px) * d <= 0) return null;
        return { d, type: 'limit', px, ttl: p.ttl || 12, stop, tp, maxH: p.maxH || 12 }; }
      continue; }
    return null; } });
// 3. FVG continuation: with the higher-timeframe trend, a displacement candle leaves a fair value gap; limit order waits at the gap.
F.fvg = p => ({ fam: 'Fair value gap continuation', desc: `${TFN[p.tf]}: with the ${TRN[p.f]} trend, a strong candle leaves a fair value gap (>= ${p.min} ATR); limit at the gap ${p.e === 'ce' ? 'middle' : 'edge'}; stop past the gap; target ${p.tp === 'opp' ? 'the next liquidity' : p.tp + 'R'}${p.w !== 'any' ? '; ' + WN[p.w] + ' only' : ''}.`,
  sig: (X, T, i) => { const c = T.c; if (i < 3) return null; const a = T.atr[i], t = c[i].t + T.g;
    for (const d of [1, -1]) { const g1 = d > 0 ? c[i - 2].h : c[i - 2].l, g2 = d > 0 ? c[i].l : c[i].h; if ((g2 - g1) * d < p.min * a) continue;
      if (Math.abs(c[i - 1].c - c[i - 1].o) < 1 * a || (c[i - 1].c - c[i - 1].o) * d < 0) continue; if (!htfOK(X, t, d, p.f) || !winOK(t, p.w)) continue;
      const px = p.e === 'ce' ? (g1 + g2) / 2 : g2, stop = g1 - d * 0.25 * a; const tp = tgt(X, T, i, d, px, stop, p.tp); if (tp === undefined) continue;
      return { d, type: 'limit', px, ttl: p.ttl || 12, stop, tp, maxH: p.maxH || 12 }; } return null; } });
// 4. Inverse FVG: a fair value gap that price closes straight through flips sides; trade the break.
F.ifvg = p => ({ fam: 'Inverse fair value gap', desc: `${TFN[p.tf]}: a close through a recent fair value gap (it flips); trade the break; stop past the last swing; target ${p.tp}R${p.f !== 'none' ? '; with the ' + TRN[p.f] + ' trend' : ''}.`,
  sig: (X, T, i) => { const c = T.c, a = T.atr[i], b = c[i];
    for (let k = i - 1; k >= Math.max(3, i - 20); k--) for (const d of [1, -1]) { // gap that pointed -d, now broken in d
      const g1 = -d > 0 ? c[k - 2].h : c[k - 2].l, g2 = -d > 0 ? c[k].l : c[k].h; if ((g2 - g1) * -d < 0.3 * a) continue; const far = d > 0 ? Math.max(g1, g2) : Math.min(g1, g2);
      if (!((b.c - far) * d > 0) || (c[i - 1].c - far) * d > 0) continue; let ok = true; for (let j = k + 1; j < i; j++) if ((c[j].c - far) * d > 0) ok = false; if (!ok) continue;
      if (!htfOK(X, b.t + T.g, d, p.f)) continue; const pv = lastPivot(c, i, d < 0, 2, 30); const stop = pv ? pv.p - d * 0.1 * a : b.c - d * 1.5 * a; if ((b.c - stop) * d < 0.3 * a || (b.c - stop) * d > 4 * a) continue;
      return { d, type: 'market', stop, tp: b.c + d * p.tp * Math.abs(b.c - stop), maxH: p.maxH || 12 }; } return null; } });
// 5. Order block retest: after a break of structure with displacement, a limit at the last opposite candle before the move.
F.ob = p => ({ fam: 'Order block retest', desc: `${TFN[p.tf]}: a close through the last swing high/low (break of structure) with a strong candle; limit order at the last opposite candle (order block); stop past it; target ${p.tp}R${p.f !== 'none' ? '; with the ' + TRN[p.f] + ' trend' : ''}.`,
  sig: (X, T, i) => { const c = T.c, b = c[i], a = T.atr[i];
    for (const d of [1, -1]) { const pv = lastPivot(c, i, d > 0, 2, 40); if (!pv) continue; if (!((b.c - pv.p) * d > 0) || (c[i - 1].c - pv.p) * d > 0) continue; if ((b.c - b.o) * d < 0.8 * a) continue;
      if (!htfOK(X, b.t + T.g, d, p.f)) continue; let k = i - 1; while (k > i - 10 && (c[k].c - c[k].o) * d > 0) k--; const ob = c[k]; if ((ob.c - ob.o) * d > 0) continue;
      const px = d > 0 ? ob.h : ob.l, stop = (d > 0 ? ob.l : ob.h) - d * 0.1 * a; if ((px - stop) * d < 0.2 * a || (b.c - px) * d < 0.2 * a) continue;
      return { d, type: 'limit', px, ttl: p.ttl || 12, stop, tp: px + d * p.tp * Math.abs(px - stop), maxH: p.maxH || 24 }; } return null; } });
// 6. Turtle Soup (Raschke/Connors): a new 20-candle low that undercuts an older 20-candle low and closes back above it.
F.soup = p => ({ fam: 'Turtle Soup (Raschke)', desc: `${TFN[p.tf]}: price makes a new ${p.n}-candle low/high beyond one set >= 4 candles earlier, then closes back inside; stop past the wick; target ${p.tp}R${p.f !== 'none' ? '; with the ' + TRN[p.f] + ' trend' : ''}.`,
  sig: (X, T, i) => { const c = T.c, b = c[i], a = T.atr[i]; if (i < p.n + 2) return null;
    for (const d of [1, -1]) { let ext = d > 0 ? Infinity : -Infinity, at = -1; for (let k = i - p.n; k < i; k++) { const v = d > 0 ? c[k].l : c[k].h; if (d > 0 ? v < ext : v > ext) { ext = v; at = k; } }
      if (i - at < 4) continue; if (!(d > 0 ? b.l < ext && b.c > ext : b.h > ext && b.c < ext)) continue; if (!htfOK(X, b.t + T.g, d, p.f)) continue;
      const stop = (d > 0 ? b.l : b.h) - d * 0.1 * a; if ((b.c - stop) * d < 0.2 * a) continue; return { d, type: 'market', stop, tp: b.c + d * p.tp * Math.abs(b.c - stop), maxH: p.maxH || 24 }; } return null; } });
// 7. Donchian / Turtle breakout (Dennis, Faith): close beyond the last N candles; ATR stop; trend-flip exit or fixed target.
F.don = p => ({ fam: 'Donchian / Turtle breakout', desc: `${TFN[p.tf]}: close above the last ${p.n} candles' high (buy) or below their low (sell); stop ${p.sk} ATR; ${p.tp ? 'target ' + p.tp + ' ATR' : 'exit when the trend flips'}${p.f !== 'none' ? '; with the ' + TRN[p.f] + ' trend' : ''}.`,
  sig: (X, T, i) => { const c = T.c, b = c[i], a = T.atr[i]; if (i < p.n + 1) return null; const hi = T.hiMax(i - p.n, i - 1), lo = T.loMin(i - p.n, i - 1);
    const d = b.c > hi && c[i - 1].c <= hi ? 1 : b.c < lo && c[i - 1].c >= lo ? -1 : 0; if (!d || !htfOK(X, b.t + T.g, d, p.f)) return null;
    return { d, type: 'market', stop: b.c - d * p.sk * a, tp: p.tp ? b.c + d * p.tp * a : null, maxH: p.maxH || 96, exit: p.tp ? null : 'flip' }; } });
// 8. Connors RSI(2): buy a sharp dip above the 200 MA, sell a spike below it; exit at the 5 MA.
F.rsi2 = p => ({ fam: 'Connors RSI(2) pullback', desc: `${TFN[p.tf]}: above the 200 MA buy when RSI(2) < ${p.lo}; below it sell when RSI(2) > ${100 - p.lo}; exit on a close back through the 5 MA; stop ${p.sk} ATR; max ${p.maxH}h.`,
  sig: (X, T, i) => { const b = T.c[i], m = T.s200[i]; if (m == null) return null; const r = T.rsi2[i]; const d = b.c > m && r < p.lo ? 1 : b.c < m && r > 100 - p.lo ? -1 : 0; if (!d) return null;
    return { d, type: 'market', stop: b.c - d * p.sk * T.atr[i], tp: null, maxH: p.maxH, exit: 'sma5' }; } });
// 9. Bollinger: reversion (close back inside the band, target middle) and squeeze breakout (bands inside Keltner, then break).
F.bbrev = p => ({ fam: 'Bollinger band reversion', desc: `${TFN[p.tf]}: a close back inside the 2-sigma band after closing outside; exit at the middle band; stop ${p.sk} ATR${p.f !== 'none' ? '; with the ' + TRN[p.f] + ' trend' : ''}.`,
  sig: (X, T, i) => { const c = T.c, b = c[i], P = c[i - 1]; if (T.bbL[i - 1] == null) return null; const d = P.c < T.bbL[i - 1] && b.c > T.bbL[i] ? 1 : P.c > T.bbU[i - 1] && b.c < T.bbU[i] ? -1 : 0;
    if (!d || !htfOK(X, b.t + T.g, d, p.f)) return null; return { d, type: 'market', stop: b.c - d * p.sk * T.atr[i], tp: null, maxH: p.maxH || 24, exit: 'mid' }; } });
F.squeeze = p => ({ fam: 'Bollinger squeeze breakout (TTM)', desc: `${TFN[p.tf]}: Bollinger bands inside the Keltner channel for ${p.n}+ candles, then a close outside the band; stop ${p.sk} ATR; target ${p.tp} ATR${p.f !== 'none' ? '; with the ' + TRN[p.f] + ' trend' : ''}.`,
  sig: (X, T, i) => { const c = T.c, b = c[i]; if (i < p.n + 2 || T.bbU[i - p.n] == null) return null; for (let k = i - p.n; k < i; k++) if (!(T.bbU[k] < T.kcU[k] && T.bbL[k] > T.kcL[k])) return null;
    const d = b.c > T.bbU[i] ? 1 : b.c < T.bbL[i] ? -1 : 0; if (!d || !htfOK(X, b.t + T.g, d, p.f)) return null; const a = T.atr[i];
    return { d, type: 'market', stop: b.c - d * p.sk * a, tp: b.c + d * p.tp * a, maxH: p.maxH || 24 }; } });
// 10. Opening range breakout (Crabel): New York 9:30-10:00 or London 3:00-3:30 range; first close beyond it.
F.orb = p => ({ fam: 'Opening range breakout (Crabel)', desc: `${p.s === 'orbN' ? 'New York 9:30-10:00' : 'London 3:00-3:30'} AM range on 5-min; first close beyond it within 2 hours; stop at the ${p.st === 'mid' ? 'range middle' : 'other side'}; target ${p.tp}R${p.f !== 'none' ? '; with the ' + TRN[p.f] + ' trend' : ''}.`,
  sig: (X, T, i) => { const b = T.c[i], e = et(b.t + T.g), s = X.sess.get(e.day); const r = s && s[p.s]; if (!r || r.n < 6 || b.t + T.g <= r.end || b.t + T.g > r.end + 2 * H) return null;
    const d = b.c > r.hi ? 1 : b.c < r.lo ? -1 : 0; if (!d) return null; if (X.taken(d > 0 ? r.hi : r.lo, d > 0 ? 'hi' : 'lo', r.end, b.t)) return null; if (!htfOK(X, b.t + T.g, d, p.f)) return null;
    const stop = p.st === 'mid' ? (r.hi + r.lo) / 2 : d > 0 ? r.lo : r.hi; if ((b.c - stop) * d <= 0) return null; return { d, type: 'market', stop, tp: b.c + d * p.tp * Math.abs(b.c - stop), maxH: p.maxH || 8 }; } });
// 11. Asian range: London breakout (classic forex) vs London "Judas swing" fade (ICT) are covered by sweep(lv Asia, w lon).
F.asiabrk = p => ({ fam: 'Asian range breakout', desc: `First ${TFN[p.tf]} close beyond the Asian range (8 PM-midnight NY) during ${p.w === 'lon' ? 'London 2-5 AM' : '2-11 AM'}; stop at the range middle; target ${p.tp}R${p.f !== 'none' ? '; with the ' + TRN[p.f] + ' trend' : ''}.`,
  sig: (X, T, i) => { const b = T.c[i], t = b.t + T.g, e = et(t), s = X.sess.get(e.day); const r = s && s.asia; if (!r || r.n < 30 || !(e.min >= 120 && e.min < (p.w === 'lon' ? 300 : 660))) return null;
    const d = b.c > r.hi ? 1 : b.c < r.lo ? -1 : 0; if (!d || X.taken(d > 0 ? r.hi : r.lo, d > 0 ? 'hi' : 'lo', r.end, b.t)) return null; if (!htfOK(X, t, d, p.f)) return null;
    const stop = (r.hi + r.lo) / 2; return { d, type: 'market', stop, tp: b.c + d * p.tp * Math.abs(b.c - stop), maxH: 10 }; } });
// 12. NR7 / inside bar breakout (Crabel): the narrowest range of 7 (or an inside bar); stop order beyond it.
F.nr = p => ({ fam: p.k === 'ib' ? 'Inside bar breakout' : 'NR7 breakout (Crabel)', desc: `${TFN[p.tf]}: ${p.k === 'ib' ? 'an inside candle' : 'the narrowest candle of the last 7'}; buy stop above / sell stop below it for ${p.ttl} candles; stop the other side; target ${p.tp}R${p.f !== 'none' ? '; with the ' + TRN[p.f] + ' trend' : ''}.`,
  sig: (X, T, i) => { const c = T.c, b = c[i]; if (i < 8) return null; const ok = p.k === 'ib' ? b.h < c[i - 1].h && b.l > c[i - 1].l : (() => { for (let k = i - 6; k < i; k++) if (c[k].h - c[k].l <= b.h - b.l) return false; return true; })(); if (!ok) return null;
    const t = b.t + T.g; const ds = p.f === 'none' ? [1, -1] : [X.dir(p.f === 'h4' ? 14400 : 3600, t)]; const d = ds.length === 1 ? ds[0] : 0; if (!d) return null; // both-way stop orders not supported: need a trend side
    const px = d > 0 ? b.h : b.l, stop = d > 0 ? b.l : b.h; return { d, type: 'stop', px, ttl: p.ttl, stop, tp: px + d * p.tp * Math.abs(px - stop), maxH: p.maxH || 24 }; } });
// 13. VWAP: pullback to VWAP in the trend; and stretch reversion to VWAP.
F.vwap = p => ({ fam: p.k === 'pull' ? 'VWAP trend pullback' : 'VWAP stretch reversion', desc: p.k === 'pull' ? `${TFN[p.tf]}: with the ${TRN[p.f]} trend, price dips to the day's VWAP and closes back on the trend side; stop ${p.sk} ATR; target ${p.tp}R.` : `${TFN[p.tf]}: price closes ${p.x} ATR away from the day's VWAP; fade back toward VWAP; stop ${p.sk} ATR.`,
  sig: (X, T, i) => { const b = T.c[i], v = T.vwap[i], a = T.atr[i], t = b.t + T.g; if (Math.floor(b.t / 86400) !== Math.floor((b.t - 4 * T.g) / 86400)) return null;
    if (p.k === 'pull') { const d = X.dir(p.f === 'h4' ? 14400 : 3600, t); if (!d) return null; if (!(d > 0 ? b.l <= v && b.c > v : b.h >= v && b.c < v)) return null; const stop = b.c - d * p.sk * a; return { d, type: 'market', stop, tp: b.c + d * p.tp * p.sk * a, maxH: 8 }; }
    const d = b.c < v - p.x * a ? 1 : b.c > v + p.x * a ? -1 : 0; if (!d) return null; return { d, type: 'market', stop: b.c - d * p.sk * a, tp: v, maxH: 8 }; } });
// 14. Moving-average / MACD trend entries.
F.macross = p => ({ fam: p.k === 'macd' ? 'MACD cross (Appel)' : 'EMA 9/21 cross', desc: `${TFN[p.tf]}: ${p.k === 'macd' ? 'MACD crosses its signal line' : 'EMA 9 crosses EMA 21'} in the direction of the ${TRN[p.f]} trend; stop ${p.sk} ATR; target ${p.tp} ATR.`,
  sig: (X, T, i) => { const A = p.k === 'macd' ? T.macd : T.e9, B = p.k === 'macd' ? T.macdS : T.e21; const d = A[i] > B[i] && A[i - 1] <= B[i - 1] ? 1 : A[i] < B[i] && A[i - 1] >= B[i - 1] ? -1 : 0;
    if (!d || !htfOK(X, T.c[i].t + T.g, d, p.f)) return null; const b = T.c[i], a = T.atr[i]; return { d, type: 'market', stop: b.c - d * p.sk * a, tp: b.c + d * p.tp * a, maxH: p.maxH || 24 }; } });
// 15. Supertrend flip (our current trend tool) with a higher-timeframe filter.
F.stflip = p => ({ fam: 'Supertrend flip', desc: `${TFN[p.tf]} Supertrend(10,3) flips${p.f !== 'none' ? ' in the direction of the ' + p.f + ' trend' : ''}; stop ${p.sk} ATR; exit on the next flip, max ${p.maxH}h.`,
  sig: (X, T, i) => { const d = T.st[i] !== T.st[i - 1] ? T.st[i] : 0; if (!d || !htfOK(X, T.c[i].t + T.g, d, p.f)) return null; return { d, type: 'market', stop: T.c[i].c - d * p.sk * T.atr[i], tp: null, maxH: p.maxH, exit: 'flip' }; } });
// 16. Elder Triple Screen: 4-hour trend, 1-hour stochastic pullback turns back with it.
F.triple = p => ({ fam: 'Triple Screen (Elder)', desc: `${TFN[p.tf]}: with the ${TRN[p.f]} trend, stochastic(14) leaves the ${p.z}/${100 - p.z} zone back toward the trend; stop ${p.sk} ATR; target ${p.tp} ATR.`,
  sig: (X, T, i) => { const s = T.stoch, t = T.c[i].t + T.g, d = X.dir(p.f === 'h4' ? 14400 : 3600, t); if (!d) return null;
    if (!(d > 0 ? s[i - 1] < p.z && s[i] >= p.z : s[i - 1] > 100 - p.z && s[i] <= 100 - p.z)) return null; const b = T.c[i], a = T.atr[i]; return { d, type: 'market', stop: b.c - d * p.sk * a, tp: b.c + d * p.tp * a, maxH: p.maxH || 24 }; } });
// 17. Midnight open / power of three (ICT): with the 4-hour trend, price dips below (rallies above) the NY midnight open during
//     London/NY and a candle closes back through it.
F.mopen = p => ({ fam: 'Midnight open (ICT power of three)', desc: `${TFN[p.tf]}: with the ${TRN[p.f]} trend, between 2 and 11 AM NY price trades below the midnight open (above it, for shorts) and a candle closes back through it; stop past the dip; target ${p.tp === 'opp' ? 'the next liquidity' : p.tp + 'R'}.`,
  sig: (X, T, i) => { const b = T.c[i], t = b.t + T.g, e = et(t); if (!(e.min >= 120 && e.min < 660)) return null; const s = X.sess.get(e.day); if (!s || s.open == null) return null; const o = s.open;
    const d = X.dir(p.f === 'h4' ? 14400 : 3600, t); if (!d) return null; if (!(d > 0 ? b.c > o && T.c[i - 1].c <= o : b.c < o && T.c[i - 1].c >= o)) return null;
    const j0 = lb(X.c5, s.dayStart - 1) + 1, j1 = lb(X.c5, b.t + T.g - 300); if (j1 < j0) return null; const ext = d > 0 ? X.lo5(j0, j1) : X.hi5(j0, j1); if ((o - ext) * d <= 0) return null;
    const a = T.atr[i], stop = ext - d * 0.1 * a; if ((b.c - stop) * d < 0.3 * a) return null; const tp = tgt(X, T, i, d, b.c, stop, p.tp); if (tp === undefined) return null; return { d, type: 'market', stop, tp, maxH: 10 }; } });
// 18. Big candle: fade or follow a candle > x ATR (liquidation candles).
F.bigbar = p => ({ fam: p.k === 'fade' ? 'Liquidation candle fade' : 'Momentum candle follow', desc: `${TFN[p.tf]}: a candle bigger than ${p.x} ATR; ${p.k === 'fade' ? 'trade back the other way' : 'trade in its direction'} at the close; stop ${p.sk} ATR; target ${p.tp} ATR.`,
  sig: (X, T, i) => { const b = T.c[i], a = T.atr[i - 1]; if (b.h - b.l < p.x * a) return null; const dir = b.c > b.o ? 1 : -1, d = p.k === 'fade' ? -dir : dir; if (!htfOK(X, b.t + T.g, d, p.f)) return null;
    return { d, type: 'market', stop: b.c - d * p.sk * a, tp: b.c + d * p.tp * a, maxH: p.maxH || 12 }; } });
// 19. CME weekend gap: Sunday 6 PM NY open vs Friday 5 PM close; trade toward filling the gap.
F.cme = p => ({ fam: 'CME weekend gap fill', desc: `At the Sunday 6 PM NY CME open, if Bitcoin moved more than ${p.x}% since Friday 5 PM, trade toward Friday's price; stop ${p.sk}x the gap; max 72h.`,
  sig: (X, T, i) => { const b = T.c[i], t = b.t + T.g, e = et(b.t); if (!(e.dow === 0 && e.min === 1080)) return null; const fri = X.sess.get(e.day - 2); if (!fri || fri.cmeClose == null) return null;
    const gap = (b.o - fri.cmeClose) / fri.cmeClose * 100; if (Math.abs(gap) < p.x) return null; const d = gap > 0 ? -1 : 1, G = Math.abs(b.c - fri.cmeClose); if ((fri.cmeClose - b.c) * d <= 0) return null;
    return { d, type: 'market', stop: b.c - d * p.sk * G, tp: fri.cmeClose, maxH: 72 }; } });
// 20. 80-20 reversal (Raschke): a wide candle that opens in its top 20% and closes in its bottom 20%, next candle trades back.
F.e8020 = p => ({ fam: '80-20 reversal (Raschke)', desc: `${TFN[p.tf]}: a candle that opened in its top 20% and closed in its bottom 20% (or the reverse); buy stop back above its low (sell stop below its high) next candle; stop past it; target ${p.tp}R.`,
  sig: (X, T, i) => { const b = T.c[i], r = b.h - b.l, a = T.atr[i]; if (r < p.x * a) return null; const d = b.o > b.h - 0.2 * r && b.c < b.l + 0.2 * r ? 1 : b.o < b.l + 0.2 * r && b.c > b.h - 0.2 * r ? -1 : 0; if (!d) return null;
    if (!htfOK(X, b.t + T.g, d, p.f)) return null; const px = d > 0 ? b.l + 0.1 * r : b.h - 0.1 * r, stop = (d > 0 ? b.l : b.h) - d * 0.1 * a; return { d, type: 'stop', px, ttl: 1, stop, tp: px + d * p.tp * Math.abs(px - stop), maxH: p.maxH || 12 }; } });

// exit rules checked on each CLOSED candle k of the strategy's timeframe (true = exit at that close)
export function exitRule(X, g, k, d, name) { const T = X.tf[g]; if (!T || k < 0) return false; const c = T.c[k].c;
  if (name === 'sma5') return T.s5[k] != null && (c - T.s5[k]) * d > 0; if (name === 'mid') return T.bbM[k] != null && (c - T.bbM[k]) * d >= 0; if (name === 'flip') return T.st[k] === -d; return false; }

// ---------- SALIM'S LESSONS (Dec 7): the two Bitcoin setups that passed research/tjr_sequence_test.mjs (same rules, ported) ----------
const qWIN = { open: m => m >= 570 && m < 660, ny: m => m >= 420 && m < 660, kz: m => (m >= 120 && m < 300) || (m >= 420 && m < 660), any: () => true };
function qPiv(c, k, hi, w = 2) { for (let j = 1; j <= w; j++) { if (!c[k - j] || !c[k + j]) return false; if (hi ? (c[k - j].h >= c[k].h || c[k + j].h > c[k].h) : (c[k - j].l <= c[k].l || c[k + j].l < c[k].l)) return false; } return true; }
function qTook(X, b) { for (const l of X.levels(b.t)) { if (b.l < l.lo && !X.taken(l.lo, 'lo', l.end, b.t)) return { d: 1 }; if (b.h > l.hi && !X.taken(l.hi, 'hi', l.end, b.t)) return { d: -1 }; } return null; }
// TJR (lessons #2-#7, #9): a candle takes an untaken session high/low; within n candles price closes through a fair value gap that
// pointed the sweep's way (inverse FVG) -> enter at that close, stop past the sweep extreme, target tp x risk; killzone; 4h trend agrees.
F.tjrseq = p => ({ fam: 'TJR sweep + inverse FVG (lessons)', desc: `${TFN[p.tf]}: a sweep of a session high/low, then a close back through an inverse fair value gap within ${p.n} candles; enter at the close; stop past the sweep; target ${p.tp}R; ${p.w === 'kz' ? 'London 2-5 AM and New York 7-11 AM only; ' : ''}with the 4-hour trend.`,
  sig: (X, T, i) => { const c = T.c, b = c[i], a = T.atr[i]; const t = b.t + T.g; if (!qWIN[p.w](et(t).min)) return null;
    for (let s = i - 1; s >= Math.max(30, i - p.n); s--) { const sw = qTook(X, c[s]); if (!sw) continue; const d = sw.d;
      let ext = d > 0 ? c[s].l : c[s].h; for (let k = s + 1; k <= i; k++) ext = d > 0 ? Math.min(ext, c[k].l) : Math.max(ext, c[k].h);
      let ok = false; for (let k = i - 1; k >= Math.max(s - 3, 3); k--) { const g1 = -d > 0 ? c[k - 2].h : c[k - 2].l, g2 = -d > 0 ? c[k].l : c[k].h; if ((g2 - g1) * -d < 0.1 * a) continue;
        const far = d > 0 ? Math.max(g1, g2) : Math.min(g1, g2); if ((b.c - far) * d <= 0) continue; let first = true; for (let j = k + 1; j < i; j++) if ((c[j].c - far) * d > 0) first = false; if (first) { ok = true; break; } }
      if (!ok) return null; if (p.f === 'h4' && X.dir(14400, t) !== d) return null;
      const stop = ext - d * 0.1 * a, R = Math.abs(b.c - stop); if (R < 0.3 * a || R > 5 * a) return null;
      return { d, type: 'market', stop, tp: b.c + d * p.tp * R, maxH: p.tf === 300 ? 6 : 12 }; }
    return null; } });
// MICRO PULLBACK (lesson #8, Ross Cameron): momentum (above 9/20/200 EMA, MACD over signal, a vx-times volume surge in the 6 bars before
// the dip), 1-3 counter candles holding the 20 EMA on lighter volume, buy stop at the first green candle's high (2 candles), stop at
// the pullback low, target tp x risk. Shorts mirror it.
F.micro = p => ({ fam: 'Micro pullback (lessons)', desc: `${TFN[p.tf]}: strong move on ${p.vx}x volume above the 9/20/200 EMA with MACD up, a 1-3 candle dip on lighter volume that holds the 20 EMA; buy stop at the first green candle's high; stop at the dip low; target ${p.tp}R. Shorts mirror it.`,
  sig: (X, T, i) => { const c = T.c, b = c[i]; if (i < 220) return null;
    for (const d of [1, -1]) { const up = x => d > 0 ? x.c > x.o : x.c < x.o;
      if (!up(b) || (b.c - T.e9[i]) * d <= 0 || (b.c - T.e20[i]) * d <= 0 || (T.macd[i] - T.macdS[i]) * d <= 0 || (b.c - T.e200[i]) * d <= 0) continue;
      let k = i - 1, red = 0; while (k > i - 5 && !up(c[k])) { red++; k--; } if (red < 1 || red > 3) continue;
      let pb = d > 0 ? b.l : b.h; for (let j = k + 1; j < i; j++) pb = d > 0 ? Math.min(pb, c[j].l) : Math.max(pb, c[j].h); if ((pb - T.e20[i]) * d < 0) continue;
      let av = 0; for (let j = i - 26; j < i - 6; j++) av += c[j].v || 0; av /= 20; let surge = 0; for (let j = k - 5; j <= k; j++) surge = Math.max(surge, c[j].v || 0); if (!(av > 0) || surge < p.vx * av) continue;
      let pbv = 0; for (let j = k + 1; j < i; j++) pbv = Math.max(pbv, c[j].v || 0); if (pbv >= surge) continue;
      const a = T.atr[i], px = d > 0 ? b.h : b.l, stop = pb - d * 0.05 * a, R = Math.abs(px - stop); if (R < 0.2 * a || R > 3 * a) continue;
      return { d, type: 'stop', px, ttl: 2, stop, tp: px + d * p.tp * R, maxH: 12 }; }
    return null; } });

// ---------- the library: every family x a grid of settings ----------
function grid(G) { const ks = Object.keys(G), out = []; (function g(k, cur) { if (k === ks.length) { out.push({ ...cur }); return; } for (const v of G[ks[k]]) g(k + 1, { ...cur, [ks[k]]: v }); })(0, {}); return out; }
const id = (fam, p) => fam + ':' + Object.entries(p).map(([k, v]) => k + '=' + (Array.isArray(v) ? v.join('+') : v)).join(',');
const L = [];
const push = (fam, ps) => { for (const p of ps) { const f = F[fam](p); L.push({ id: id(fam, p), fam: f.fam, tf: p.tf, desc: f.desc, p, sig: f.sig }); } };
const LV_A = ['Asia'], LV_L = ['London'], LV_D = ['Prev day'], LV_W = ['Prev week'], LV_ALL = null;
push('sweep', grid({ tf: [300, 900], lv: [LV_A, LV_L, LV_D, LV_ALL], tp: ['2', 'opp'], f: ['none', 'h4'], w: ['any', 'kz'] }));
push('sweep', grid({ tf: [3600], lv: [LV_D, LV_W, LV_ALL], tp: ['2', '3', 'opp'], f: ['none', 'h4'], w: ['any'], maxH: [24] }));
push('mss', grid({ tf: [300, 900], lv: [LV_ALL, LV_A, LV_L, LV_D], n: [12], e: ['mkt', 'fvg', 'ce'], tp: ['2', 'opp'], f: ['none', 'h4'], w: ['any', 'kz'] }));
push('fvg', grid({ tf: [300, 900, 3600], f: ['h1', 'h4'], min: [0.3], e: ['edge', 'ce'], tp: ['2', '3', 'opp'], w: ['any', 'kz'] }));
push('fvg', grid({ tf: [300], f: ['h1'], min: [0.3], e: ['edge'], tp: ['2'], w: ['sb'] })); // ICT Silver Bullet 10-11 AM
push('ifvg', grid({ tf: [300, 900, 3600], tp: [2, 3], f: ['none', 'h4'] }));
push('ob', grid({ tf: [900, 3600], tp: [2, 3], f: ['none', 'h1', 'h4'] }));
push('soup', grid({ tf: [900, 3600, 14400], n: [20], tp: [1.5, 2, 3], f: ['none', 'h4'] }));
push('don', grid({ tf: [3600, 14400], n: [20, 55], sk: [2, 3], tp: [0, 4], f: ['none'], maxH: [240] }));
push('don', grid({ tf: [900], n: [20, 55], sk: [2], tp: [0, 3], f: ['h4'], maxH: [48] }));
push('rsi2', grid({ tf: [900, 3600, 14400], lo: [5, 10], sk: [2, 3], maxH: [24, 72] }));
push('bbrev', grid({ tf: [900, 3600, 14400], sk: [1.5, 2.5], f: ['none', 'h4'] }));
push('squeeze', grid({ tf: [900, 3600, 14400], n: [6], sk: [1.5], tp: [2, 3], f: ['none', 'h4'] }));
push('orb', grid({ tf: [300], s: ['orbN', 'orbL'], st: ['mid', 'far'], tp: [1, 2], f: ['none', 'h4'] }));
push('asiabrk', grid({ tf: [300, 900], w: ['lon', 'all'], tp: [1, 2], f: ['none', 'h4'] }));
push('nr', grid({ tf: [3600, 14400], k: ['nr7', 'ib'], ttl: [2], tp: [2, 3], f: ['h1', 'h4'] }));
push('vwap', grid({ tf: [300, 900], k: ['pull'], f: ['h1', 'h4'], sk: [1, 1.5], tp: [2] }));
push('vwap', grid({ tf: [300, 900], k: ['rev'], x: [3, 4], sk: [1.5] }));
push('macross', grid({ tf: [900, 3600], k: ['ema', 'macd'], f: ['h4', 'ema200'], sk: [1.5], tp: [3] }));
push('stflip', grid({ tf: [900, 3600, 14400], f: ['none', 'h4'], sk: [2], maxH: [48, 168] }));
push('triple', grid({ tf: [900, 3600], f: ['h4'], z: [20, 30], sk: [1.5], tp: [2, 3] }));
push('mopen', grid({ tf: [300, 900], f: ['h1', 'h4'], tp: ['2', 'opp'] }));
push('bigbar', grid({ tf: [900, 3600], k: ['fade', 'follow'], x: [3, 4], sk: [1.5], tp: [1.5, 3], f: ['none'] }));
push('cme', grid({ tf: [300], x: [0.5, 1, 2], sk: [1, 2] }));
push('e8020', grid({ tf: [900, 3600], x: [1.5], tp: [2], f: ['none', 'h4'] }));
push('tjrseq', [{ tf: 900, n: 24, w: 'kz', tp: 3, f: 'h4' }]); // Salim's lessons, Dec 7 (forward test in the lab)
push('micro', [{ tf: 3600, vx: 3, tp: 3 }]);
export const LIB = L;
export const FAMILIES = F;
export const TF_NAME = TFN;
