// ZONE ON OTHER COINS: the shared rules (Dec 16, Salim's "more trades" request). The SAME Zone limit-order trade the Bitcoin robot
// runs (engine.js keyZones, strong zones, fill = price trades 0.05 hourly moves through the zone edge, stop 0.25 hourly moves past
// the far side, target 0.5 hourly moves, 24 h max, 1 new trade per direction per 4 h, one Zone trade open at a time), run on other
// Coinbase coins. Nothing was tuned for these coins: every number comes from the Bitcoin rule, so their whole history is unseen data.
// Used by research/zone_coins/test.mjs (past test) and scripts/zone_coins.mjs (live practice stream): one code path for both.
import { createRequire } from 'node:module';
export const E = createRequire(import.meta.url)('../engine.js');
// scale: the zone code rounds prices to whole dollars (built for Bitcoin), so a coin's candles are multiplied up to Bitcoin-like numbers
// before the zones are found, and trade prices are divided back. A fixed number per coin, never fitted.
export const COINS = [{ id: 'ETH', scale: 30 }, { id: 'SOL', scale: 600 }, { id: 'XRP', scale: 40000 }];
export const COST_BP = 4;          // cost per trade, in and out, in 1/100 of a percent of the entry price (Bitcoin's $30 per coin is ~3.5)
export const FILL = 0.05, TPM = 0.5, SB = 0.25, SPACE = 4 * 3600, HOLD = 86400, WAIT_BARS = 96 * 4;
export const lb = (arr, t, g = 0) => { let lo = 0, hi = arr.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m].t + g <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
export const scaleC = (c, k) => k === 1 ? c : c.map(b => ({ t: b.t, o: b.o * k, h: b.h * k, l: b.l * k, c: b.c * k, v: b.v }));
export const atrAt = (c60, t) => { const i = lb(c60, t, 3600); const c = c60.slice(Math.max(0, i - 14), i + 1); return c.length ? c.reduce((s, b) => s + b.h - b.l, 0) / c.length : 0; };

// Exit of one trade on closed 15-min candles from bar j (the fill bar). Same candle hits stop and target = STOP.
// same = how a target inside the FILL candle is counted:
//   'robot' : counted (what the Bitcoin robot did until v12.60; it can count a high made BEFORE the order filled)
//   'close' : counted only when that candle also CLOSES past the target (the close comes after the fill, so this is certain)
//   'm1'    : the fill candle is replayed on its 1-minute candles (m1 = Map of 15-min start -> its 1-min candles, fillPx = the price
//             that fills the order): the minute that fills counts a target only when it closes past it; later minutes count normally.
export function exitOf(c15, j, d, e, stop, tp, t0, same = 'close', m1 = null, fillPx = null, HOLD = 86400) { // HOLD = longest time in the trade (the robot's 24 h unless a test passes another)
  for (let k = j; k < c15.length; k++) { const x = c15[k];
    if (k === j && same === 'm1') { const mm = m1 && m1.get(x.t); if (mm && mm.length >= 10) { let f = false, done = null;
        for (const y of mm) { const was = f; if (!f && (d > 0 ? y.l <= fillPx : y.h >= fillPx)) f = true; if (!f) continue;
          if (d > 0 ? y.l <= stop : y.h >= stop) { done = { how: 'stop', exitT: x.t + 900, exitPx: stop }; break; }
          if ((d > 0 ? y.h >= tp : y.l <= tp) && (was || (d > 0 ? y.c >= tp : y.c <= tp))) { done = { how: 'target', exitT: x.t + 900, exitPx: tp, sameBar: 1 }; break; } }
        if (done) return done; if (x.t + 900 - t0 >= HOLD) return { how: '24 hours', exitT: x.t + 900, exitPx: x.c }; continue; } }
    if (d > 0 ? x.l <= stop : x.h >= stop) return { how: 'stop', exitT: x.t + 900, exitPx: stop };
    const hit = d > 0 ? x.h >= tp : x.l <= tp;
    if (hit && (k > j || same === 'robot' || (d > 0 ? x.c >= tp : x.c <= tp))) return { how: 'target', exitT: x.t + 900, exitPx: tp };
    if (x.t + 900 - t0 >= HOLD) return { how: '24 hours', exitT: x.t + 900, exitPx: x.c }; }
  return { how: null }; }

// Every Zone trade the rule takes on these candles (already scaled), oldest first, with the robot's two gates applied.
// from60 = first 1-hour candle index to look for zones at (the caller keeps 120+ candles before it).
export function zoneTrades(c15, c60, { from60 = 140, same = 'close', gates = true, m1 = null } = {}) {
  const st60 = E.supertrend(c60).dir, zones = new Map(); let T = [];
  for (let i = Math.max(120, from60); i < c60.length; i++) { const t = c60[i].t + 3600, i15 = lb(c15, t, 900); if (i15 < 119) continue;
    const K = E.keyZones(c15.slice(i15 - 119, i15 + 1), c60.slice(i - 119, i + 1), c60[i].c, null, null);
    for (const s of ['sup', 'dem']) for (const k of ['near', 'strong']) { const z = K[s][k]; if (!z) continue; const key = s + Math.round(z.top) + '|' + Math.round(z.bot); if (!zones.has(key)) zones.set(key, { top: z.top, bot: z.bot, side: s, seen: t, strong: k === 'strong' || z.score >= 6 }); } }
  for (const z of zones.values()) { if (!z.strong) continue; const d = z.side === 'dem' ? 1 : -1, edge = d > 0 ? z.top : z.bot, far = d > 0 ? z.bot : z.top, j0 = lb(c15, z.seen, 900) + 1;
    for (let j = j0; j < c15.length && j <= j0 + WAIT_BARS; j++) { const b = c15[j]; if (d > 0 ? b.c < far : b.c > far) break; const a = atrAt(c60, b.t); if (!a) continue;
      if (d > 0 ? b.l <= edge - FILL * a : b.h >= edge + FILL * a) { const stop = far - d * SB * a, tp = edge + d * TPM * a;
        T.push({ t: b.t, d, e: edge, stop, tp, a, grade: st60[lb(c60, b.t, 3600)] === d ? 'A' : 'B', j, fillPx: edge - d * FILL * a, ...exitOf(c15, j, d, edge, stop, tp, b.t, same, m1, edge - d * FILL * a) }); break; } } }
  T.sort((x, y) => x.t - y.t || x.d - y.d); { const seen = new Set(); T = T.filter(x => { const k = x.d + ':' + x.t; if (seen.has(k)) return false; seen.add(k); return true; }); }
  if (!gates) return T;
  const last = { 1: -Infinity, '-1': -Infinity }; T = T.filter(x => { if (x.t < last[x.d] + SPACE) return false; last[x.d] = x.t; return true; });
  let busy = 0; return T.filter(x => { if (x.t < busy) return false; busy = Math.max(busy, x.exitT || Infinity); return true; }); }
// result of a finished trade in 1/100 of a percent of the entry price, after cost
export const bpOf = (T, cost = COST_BP) => (T.exitPx - T.e) * T.d / T.e * 1e4 - cost;
