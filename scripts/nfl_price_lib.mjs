// NFL PRICE CHECK, the sums (v13.52, Dec 29, Fable builder, targets T0 "other leagues" + T2 "real value vs the price").
// The NFL model (scripts/nfl_prob_lib.mjs) says each quarterback's / runner's / catcher's chance for a target in his next game
// (200+ passing yards, 4+ catches, 50+ rushing yards ...). Kalshi sells the same targets as markets with a real ask and bid:
//   passing yards KXNFLPASSYDS · passing touchdowns KXNFLPASSTDS · completions KXNFLPASSCOMP · rushing yards KXNFLRSHYDS ·
//   carries KXNFLRSHATT · catches KXNFLREC · receiving yards KXNFLRECYDS   ("N+" is listed as strike N - 0.5).
// Only targets BOTH sides have are compared (the model's own targets, scripts/nfl_prob_lib.mjs LINES). "A touchdown" is left out:
// Kalshi had no open touchdown market on Dec 29, so its format could not be checked (never guess a market's meaning).
// This file answers, on NEW game days only, the same two questions as the NHL check (scripts/nhl_price_lib.mjs):
//   (1) who is closer to what happened, the model's chance or Kalshi's price (middle of bid and ask)? Squared error, lower = closer.
//   (2) would buying where the model disagrees with the price have made paper money, at the real ask, fee included?
// THE RULES, FIXED Dec 29 BEFORE THE FIRST GRADED NFL DAY (the NHL check's rules, imported, not copied; never change after results):
//   Buying YES costs the ask; buying NO costs (1 - bid). Kalshi's fee 0.07 x price x (1 - price) is added. One $1 contract per market.
//   V5 = in each market buy the side whose model chance is 5+ points above its full cost. V10 = 10+ points. ALL = buy every YES.
//   The price and the model chance are the robot's LAST look before kick-off. Graded by KALSHI'S OWN RESULT (a player who is active
//   but never in a live play is settled by Kalshi at a fair price: that market is a VOID here, never a win or a loss).
//   BAR for V5: 10+ game days and 300+ bets, profit per bet above 0, t 2+ counted by day, first half and second half of the days both up.
//   Enough data and profit at or below 0 = NO EDGE. A pass is still PAPER: one contract at the shown ask, no real order was ever sent.
import { fee } from './price_study_lib.mjs';
import { norm, kDate, eventOf, sides, betOf, recordOf, RULES, BAR, GIVE_UP_DAYS } from './nhl_price_lib.mjs';
export { norm, kDate, eventOf, sides, betOf, recordOf, RULES, BAR, GIVE_UP_DAYS };
export const SERIES = { pyd: 'KXNFLPASSYDS', ptd: 'KXNFLPASSTDS', cmp: 'KXNFLPASSCOMP', ryd: 'KXNFLRSHYDS', car: 'KXNFLRSHATT', rec: 'KXNFLREC', cyd: 'KXNFLRECYDS' };
const r4 = v => Math.round(v * 10000) / 10000;
// Kalshi's open markets of one stat -> Map "26DEC31|name" -> { stat: { target: { ticker, ask, bid } } } (target = strike + 0.5, a whole
// number; only markets with a real bid and ask). The same name + stat + target under two different tickers on one day is dropped.
export function marketMap(markets, k, into = new Map()) { for (const m of markets || []) { const t = +m.floor_strike + 0.5; if (!Number.isInteger(t) || t < 1 || (m.strike_type && m.strike_type !== 'greater')) continue;
    const code = (String(m.event_ticker || '').split('-')[1] || '').slice(0, 7), sub = String(m.yes_sub_title || ''), said = /:\s*(\d+)\+\s*$/.exec(sub), name = norm(sub.replace(/:\s*\d+\+?\s*$/, '')); if (!code || !name || (said && +said[1] !== t)) continue; // the title must say the same target as the strike
    const ask = +m.yes_ask_dollars, bid = +m.yes_bid_dollars; if (!(bid > 0 && ask < 1 && ask > bid)) continue; const key = code + '|' + name, P = into.get(key) || {}, S = (P[k] = P[k] || {});
    S[t] = S[t] && S[t].ticker !== m.ticker ? { dup: true } : { ticker: m.ticker, ask, bid }; into.set(key, P); }
  return into; }
// one game's saved model legs (nfl_prob_ledger open[game].legs: [id, name, team, opponent, stat, target, model chance, ...]) + the
// market map -> rows [player id, name, team, stat, model chance, ask, bid, ticker, target]
export function rowsFor(day, legs, M) { const out = []; for (const l of legs || []) { if (!SERIES[l[4]]) continue; const q = ((M.get(kDate(day) + '|' + norm(l[1])) || {})[l[4]] || {})[l[5]]; if (!q || q.dup) continue; out.push([l[0], l[1], l[2], l[4], l[6], q.ask, q.bid, q.ticker, l[5]]); }
  return out; }
// grade one day: rows of all its games + Kalshi results Map ticker -> 1 (yes) / 0 (no) / null (void); same day shape as the NHL check
// so recordOf is shared. picks = V5 bets [name, team, stat, side, model chance, cost, won, profit, target]
export function gradeDay(rows, res) { const d = { n: 0, void: 0, eM: 0, eK: 0, by: {}, r: {}, all: [0, 0], picks: [] }; for (const R of RULES) d.r[R.id] = [0, 0, 0, 0];
  for (const [, name, tm, k, p, ask, bid, tk, t] of rows) { const y = res.get(tk); if (y !== 0 && y !== 1) { d.void++; continue; } const mid = (ask + bid) / 2, b = (d.by[k] = d.by[k] || [0, 0, 0]);
    d.n++; d.eM += (p - y) ** 2; d.eK += (mid - y) ** 2; b[0]++; b[1] += (p - y) ** 2; b[2] += (mid - y) ** 2; d.all[0]++; d.all[1] += y - ask - fee(ask);
    for (const R of RULES) { const bt = betOf(R, p, ask, bid); if (!bt) continue; const win = bt.side === 'yes' ? y : 1 - y, pnl = win - bt.cost, a = d.r[R.id]; a[0]++; a[1] += pnl; a[2] += win; if (bt.side === 'yes') a[3]++;
      if (R.id === 'V5') d.picks.push([name, tm, k, bt.side, p, r4(bt.cost), win, r4(pnl), t]); } }
  d.eM = r4(d.eM); d.eK = r4(d.eK); d.all[1] = r4(d.all[1]); for (const k of Object.keys(d.by)) d.by[k] = [d.by[k][0], r4(d.by[k][1]), r4(d.by[k][2])]; for (const R of RULES) d.r[R.id][1] = r4(d.r[R.id][1]);
  d.picks.sort((a, b) => b[7] - a[7]); return d; }
// before kick-off: the biggest gaps between the model and the price among saved rows of games not started
export function gapsOf(open, now, top = 15) { const out = []; for (const o of Object.values(open || {})) { if (!(Date.parse(o.time) > now)) continue; for (const [, name, tm, k, p, ask, bid, , t] of o.rows || []) { const bt = betOf(RULES[0], p, ask, bid); if (bt) out.push({ name, tm, g: o.short || '', k, t, side: bt.side, p, ask, bid, cost: r4(bt.cost), edge: r4(bt.edge) }); } }
  return { count: out.length, list: out.sort((a, b) => b.edge - a.edge).slice(0, top) }; }
// one full pass with everything handed in (the selftest runs it on made-up files).
// probOpen = nfl_prob_ledger.open (the model's last look per game) · M = market map or null when Kalshi was not readable · resultsFor(tickers) -> Map or null
export function step({ probOpen, shorts = {}, M, ledger, resultsFor, now = Date.now(), today }) { const led = ledger && ledger.open ? ledger : { started: today, bar: BAR, rules: RULES, open: {}, days: {} };
  let saved = 0; if (M) for (const [gid, o] of Object.entries(probOpen || {})) { if (!(Date.parse(o.time) > now)) continue; const rows = rowsFor(o.day, o.legs, M); if (!rows.length) continue; led.open[gid] = { day: o.day, time: o.time, short: shorts[gid] || (led.open[gid] || {}).short || '', at: new Date(now).toISOString(), rows }; saved++; }
  const byDay = new Map(); for (const [gid, o] of Object.entries(led.open)) { if (!(o.day < today) || Date.parse(o.time) > now) continue; if (!byDay.has(o.day)) byDay.set(o.day, []); byDay.get(o.day).push([gid, o]); }
  return { led, saved, byDay, async grade() { let graded = 0; for (const [day, opens] of byDay) { const rows = opens.flatMap(([, o]) => o.rows), res = await resultsFor([...new Set(rows.map(r => r[7]))]); if (!res) continue;
      const settled = rows.filter(r => res.has(r[7])).length, old = (Date.parse(today) - Date.parse(day)) / 864e5 >= GIVE_UP_DAYS; if (settled < rows.length && !old) continue; // wait until Kalshi has settled every market of the day
      const d = gradeDay(rows, res); if (d.n) { led.days[day] = { ...d, games: opens.length }; graded++; } for (const [gid] of opens) delete led.open[gid]; }
    const keep = Object.keys(led.days).sort(); for (const k of keep.slice(0, -3)) delete led.days[k].picks; const last = keep[keep.length - 1] || null;
    return { graded, record: recordOf(led.days), last: last ? { day: last, ...led.days[last] } : null }; } }; }
