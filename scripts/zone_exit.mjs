// Zone trade's own exit (v12.08 rule, moved here in v12.39 so the selftest can run it).
// A live Zone position is judged ONLY against the stop and target it was opened with, on closed 15-min bars from its fill bar on:
// stop first, then target, then the 24-hour limit. Returns null when the fill bar is not in the candles (cannot judge),
// { how: null } while still open, or { how, exitT, exitPx }.
// v12.39 (Dec 15, market watch: zone:1:1797307200 sat OPEN 2.5x past its stop): this must run for EVERY open Zone position, also when
// the rebuilt signal list no longer contains the trade (a demand zone that price broke is not rebuilt, so the old code never looked at
// the stop and would have dropped the trade after 3 days without booking the loss).
export const lb = (arr, t, g = 0) => { let lo = 0, hi = arr.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m].t + g <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
// v12.60 (Dec 16, research/zone_coins/test.mjs): the candle that FILLED the order can show a high (low for a short) past the target that
// was made BEFORE the fill; counting it booked wins that never happened (in the past test 501 of 765 same-candle "targets" were not real
// on 1-minute candles). In the fill candle a target now counts only when it is certain: a 1-minute candle that started after the trade
// was opened reached it (m1 = recent closed 1-minute candles, optional), or the trade was open and the 15-min candle CLOSED past it.
export function fillBarTarget(P, x, m1) {
  const end = x.t + 900, op = P.opened ? P.opened / 1000 : P.t; if (op >= end) return false; // opened after that candle closed: its high/low is history
  if (P.d > 0 ? x.c >= P.tp : x.c <= P.tp) return true;
  return Array.isArray(m1) && m1.some(y => y.t >= op && y.t >= x.t && y.t < end && (P.d > 0 ? y.h >= P.tp : y.l <= P.tp)); }
export function zoneOwnExit(P, c15, Tn, m1) {
  if (!P || P.sig !== 'zone' || !(P.stop > 0) || !(P.tp > 0)) return null;
  const j0 = lb(c15, P.t, 0); if (j0 < 0 || c15[j0].t !== P.t) return null;
  for (let k = j0; k < c15.length; k++) { const x = c15[k]; if (x.t + 900 > Tn) break;
    if (P.d > 0 ? x.l <= P.stop : x.h >= P.stop) return { how: 'stop', exitT: x.t + 900, exitPx: P.stop };
    if ((P.d > 0 ? x.h >= P.tp : x.l <= P.tp) && (k > j0 || fillBarTarget(P, x, m1))) return { how: 'target', exitT: x.t + 900, exitPx: P.tp };
    if (x.t + 900 - P.t >= 86400) return { how: '24 hours', exitT: x.t + 900, exitPx: x.c }; }
  return { how: null };
}
// Crowd trade's own exit (v12.40, Dec 15; open item from the v12.39 fix): a Crowd position closes on its stop, a 15-min trend flip
// (st = supertrend direction per c15 bar) or after 24 hours, from the first bar after its signal bar (same order as the rebuild).
// Used ONLY when the rebuilt list no longer holds the trade, so a vanished Crowd trade books its real result instead of being dropped.
// Returns null when it cannot judge (bar not in the candles or no trend data), { how: null } while open, or { how, exitT, exitPx }.
export function crowdOwnExit(P, c15, Tn, st) {
  if (!P || P.sig !== 'crowd' || !(P.stop > 0) || !Array.isArray(st) || st.length !== c15.length) return null;
  const j0 = lb(c15, P.t, 0); if (j0 < 0 || c15[j0].t !== P.t) return null;
  for (let k = j0; k < c15.length; k++) { const x = c15[k]; if (x.t + 900 > Tn) break;
    if (P.d > 0 ? x.l <= P.stop : x.h >= P.stop) return { how: 'stop', exitT: x.t + 900, exitPx: P.stop };
    if (st[k] === -P.d) return { how: 'trend flip', exitT: x.t + 900, exitPx: x.c };
    if (x.t + 900 - P.t >= 86400) return { how: '24 hours', exitT: x.t + 900, exitPx: x.c }; }
  return { how: null };
}
// What to do with one open position this run. T = the same trade in the rebuilt signal list (or undefined when it vanished).
// Returns { close: { how, exitT, exitPx } } | { drop: true } | {} (keep).
export function settleOpen(P, T, c15, Tn, nowMs, st, m1) {
  const o = zoneOwnExit(P, c15, Tn, m1);
  if (o) return o.how ? { close: { how: o.how, exitT: o.exitT, exitPx: o.exitPx } } : {}; // Zone with its own levels: they decide, with or without T
  if (T && T.how) return { close: { how: T.how, exitT: T.exitT, exitPx: T.exitPx } };
  if (!T) { const c = crowdOwnExit(P, c15, Tn, st); if (c && c.how) return { close: { how: c.how, exitT: c.exitT, exitPx: c.exitPx } }; }
  if (!T && nowMs - P.opened > 3 * 86400e3) return { drop: true }; // safety: vanished for 3 days and cannot be judged
  return {};
}
