// STALE-FEED GUARD (v12.76, Dec 19, Fable builder T4). On Dec 19 Coinbase stopped trading for an upgrade (16:04-18:13 UTC). Its public
// candles kept coming with fresh timestamps, flat at the last price (47,159.99) and zero volume, so the robot's old check ("newest 15-min
// candle older than 30 minutes") never fired: the robot believed a frozen price for 2 hours while other exchanges traded 1% lower, and
// the price jumped 1% the moment trading came back. Only the market-watch task's hand-set pause kept it from betting.
// The feed is NOT OK when:
//   'halt'   the last Coinbase trade (ticker time) is more than TICK_MAX seconds old, or
//   'gap'    the newest closed 15-min candle is more than 30 minutes old (the old check), or
//   'reopen' any of the last COOL closed 15-min candles had no trades at all (so after a halt the robot waits for COOL full candles of
//            real trading, 30-45 minutes, before it trusts trend lines, zones and volume again).
// While not OK the robot opens nothing (trades, Kalshi bets, demo orders); open trades keep their stops and targets.
// Numbers fixed before any count: 180 s (Bitcoin trades many times a second on Coinbase) and 3 candles. research/feed_guard/halts.mjs
// counts how often this happens in a year of candles.
export const FG = { TICK_MAX: 180, GAP: 1800, COOL: 3 };
// Pure. now = ms; tickerTime = ISO time of the last trade (or null when unknown); c15 = CLOSED 15-min candles oldest first, each { t, v }.
export function feedState({ now, tickerTime, c15 }) {
  const Tn = now / 1000, tt = tickerTime ? Date.parse(tickerTime) : NaN, age = Number.isFinite(tt) ? Math.max(0, Math.round((now - tt) / 1000)) : null;
  const last = c15 && c15.length ? c15.at(-1) : null, tail = (c15 || []).slice(-FG.COOL), known = tail.filter(b => b.v != null);
  const flat = known.filter(b => !(b.v > 0)).length;
  const why = age != null && age > FG.TICK_MAX ? 'halt' : !last || Tn - (last.t + 900) > FG.GAP ? 'gap' : flat ? 'reopen' : null;
  return { ok: !why, why, age, flat };
}
// Keeps the record in the robot's own file: L.feed = state now, L.feedLog = finished halts (newest last, 20 kept).
export function feedRecord(L, st, now, live) {
  const prev = L.feed || {}, at = new Date(now).toISOString();
  if (!st.ok) { L.feed = { ok: false, why: st.why, age: st.age, since: prev.ok === false && prev.since ? prev.since : at, px0: prev.ok === false && prev.px0 != null ? prev.px0 : live, at }; L.lastStale = at; }
  else { if (prev.ok === false && prev.since) { (L.feedLog ||= []).push({ from: prev.since, to: at, px0: prev.px0, px1: live, move: prev.px0 ? +((live / prev.px0 - 1) * 100).toFixed(2) : null }); L.feedLog = L.feedLog.slice(-20); }
    L.feed = { ok: true, age: st.age, at }; }
  return L.feed;
}
