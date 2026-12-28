// NHL PRICE CHECK, the sums (v13.50, Dec 28, Fable builder, targets T0 "other leagues" + T2 "real value vs the price").
// The NHL model (scripts/nhl_prob_lib.mjs) says each skater's chance for 1+ point / 1+ goal / 1+ assist tonight. Kalshi sells exactly
// those three as markets (series KXNHLPTS / KXNHLGOAL / KXNHLAST, strike 0.5) with a real ask and bid. This file answers, on NEW days only:
//   (1) who is closer to what happened, the model's chance or Kalshi's price (middle of bid and ask)? Squared error, lower = closer.
//   (2) would buying where the model disagrees with the price have made paper money, at the real ask, fee included?
// THE RULES, FIXED Dec 28 BEFORE THE FIRST GRADED DAY (a new number = a new id; never change after seeing results):
//   Buying YES costs the ask; buying NO costs (1 - bid). Kalshi's fee 0.07 x price x (1 - price) is added. One $1 contract per market.
//   V5  = in each market buy the side (YES or NO) whose model chance is 5+ points above its full cost. At most one side per market.
//   V10 = the same with 10+ points.            ALL = buy YES in every market (a baseline: what blind buying costs).
//   The price and the model chance are the robot's LAST look before the game starts. Graded by KALSHI'S OWN RESULT (a player who never
//   enters the game is settled by Kalshi at a fair price: that market is a VOID here, never a win or a loss).
//   BAR for V5: 10+ game days and 300+ bets, profit per bet above 0, t 2+ counted by day, first half and second half of the days both up.
//   Enough data and profit at or below 0 = NO EDGE. A pass is still PAPER: one contract at the shown ask, no real order was ever sent.
import { fee } from './price_study_lib.mjs';
export const SERIES = { pts: 'KXNHLPTS', g: 'KXNHLGOAL', a: 'KXNHLAST' }, RULES = [{ id: 'V5', need: 0.05 }, { id: 'V10', need: 0.10 }], BAR = { days: 10, bets: 300, t: 2 }, GIVE_UP_DAYS = 4;
const r4 = v => Math.round(v * 10000) / 10000, MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
export const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\b(jr|sr|ii|iii|iv)\b/g, '').replace(/[^a-z]/g, '');
export const kDate = d => { const [y, mo, da] = String(d).split('-'); return y.slice(2) + MON[+mo - 1] + da; };
export const eventOf = ticker => String(ticker).split('-').slice(0, 2).join('-');
// Kalshi's open markets of one stat -> Map "26DEC28|name" -> { ticker, ask, bid } (only the 1+ line, only with a real bid and ask).
// Two different players with the same name on one day are dropped (ambiguous).
export function marketMap(markets, k, into = new Map()) { for (const m of markets || []) { if (+m.floor_strike !== 0.5) continue; const code = (String(m.event_ticker || '').split('-')[1] || '').slice(0, 7), name = norm(String(m.yes_sub_title || '').replace(/:\s*\d+\+?\s*$/, '')); if (!code || !name) continue;
    const ask = +m.yes_ask_dollars, bid = +m.yes_bid_dollars; if (!(bid > 0 && ask < 1 && ask > bid)) continue; const key = code + '|' + name, P = into.get(key) || {};
    P[k] = P[k] && P[k].ticker !== m.ticker ? { dup: true } : { ticker: m.ticker, ask, bid }; into.set(key, P); }
  return into; }
// one game's saved model legs (nhl_prob_ledger open[game].legs) + the market map -> rows [player id, name, team, stat, model chance, ask, bid, ticker]
export function rowsFor(day, legs, M) { const out = []; for (const l of legs || []) { if (!SERIES[l[4]] || l[5] !== 1) continue; const q = (M.get(kDate(day) + '|' + norm(l[1])) || {})[l[4]]; if (!q || q.dup) continue; out.push([l[0], l[1], l[2], l[4], l[6], q.ask, q.bid, q.ticker]); }
  return out; }
// what each side costs and how far the model is above it
export function sides(p, ask, bid) { const cy = ask + fee(ask), pn = 1 - bid, cn = pn + fee(pn); return { yes: { cost: cy, edge: p - cy }, no: { cost: cn, edge: 1 - p - cn } }; }
export function betOf(rule, p, ask, bid) { const s = sides(p, ask, bid), side = s.yes.edge >= s.no.edge ? 'yes' : 'no', a = s[side]; return a.edge >= rule.need - 1e-9 ? { side, cost: a.cost, edge: a.edge } : null; }
// grade one day: rows of all its games + Kalshi results Map ticker -> 1 (yes) / 0 (no) / null (void or not settled)
export function gradeDay(rows, res) { const d = { n: 0, void: 0, eM: 0, eK: 0, by: {}, r: {}, all: [0, 0], picks: [] }; for (const R of RULES) d.r[R.id] = [0, 0, 0, 0];
  for (const [, name, tm, k, p, ask, bid, tk] of rows) { const y = res.get(tk); if (y !== 0 && y !== 1) { d.void++; continue; } const mid = (ask + bid) / 2, b = (d.by[k] = d.by[k] || [0, 0, 0]);
    d.n++; d.eM += (p - y) ** 2; d.eK += (mid - y) ** 2; b[0]++; b[1] += (p - y) ** 2; b[2] += (mid - y) ** 2; d.all[0]++; d.all[1] += y - ask - fee(ask);
    for (const R of RULES) { const bt = betOf(R, p, ask, bid); if (!bt) continue; const win = bt.side === 'yes' ? y : 1 - y, pnl = win - bt.cost, a = d.r[R.id]; a[0]++; a[1] += pnl; a[2] += win; if (bt.side === 'yes') a[3]++;
      if (R.id === 'V5') d.picks.push([name, tm, k, bt.side, p, r4(bt.cost), win, r4(pnl)]); } }
  d.eM = r4(d.eM); d.eK = r4(d.eK); d.all[1] = r4(d.all[1]); for (const k of Object.keys(d.by)) d.by[k] = [d.by[k][0], r4(d.by[k][1]), r4(d.by[k][2])]; for (const R of RULES) d.r[R.id][1] = r4(d.r[R.id][1]);
  d.picks.sort((a, b) => b[7] - a[7]); return d; }
const tOf = xs => { const n = xs.length; if (n < 2) return null; const m = xs.reduce((a, b) => a + b, 0) / n, v = xs.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1); return v > 0 ? m / Math.sqrt(v / n) : null; };
// the running record over all graded days + where V5 stands against the bar
export function recordOf(days) { const keys = Object.keys(days || {}).filter(k => days[k].n).sort(), o = { days: keys.length, n: 0, void: 0, eM: 0, eK: 0, by: {}, all: [0, 0], rules: {} };
  for (const R of RULES) o.rules[R.id] = { bets: 0, pnl: 0, wins: 0, yes: 0, daily: [] };
  for (const k of keys) { const d = days[k]; o.n += d.n; o.void += d.void || 0; o.eM += d.eM; o.eK += d.eK; o.all[0] += d.all[0]; o.all[1] += d.all[1];
    for (const s of Object.keys(d.by || {})) { const b = (o.by[s] = o.by[s] || [0, 0, 0]); for (let i = 0; i < 3; i++) b[i] += d.by[s][i]; }
    for (const R of RULES) { const a = (d.r || {})[R.id] || [0, 0, 0, 0], q = o.rules[R.id]; q.bets += a[0]; q.pnl += a[1]; q.wins += a[2]; q.yes += a[3]; q.daily.push(a[1]); } }
  const rec = { days: o.days, markets: o.n, voids: o.void, errModel: o.n ? r4(o.eM / o.n) : null, errKalshi: o.n ? r4(o.eK / o.n) : null, closer: !o.n ? null : o.eM < o.eK ? 'model' : 'kalshi',
    byStat: Object.fromEntries(Object.entries(o.by).map(([s, b]) => [s, { n: b[0], errModel: r4(b[1] / b[0]), errKalshi: r4(b[2] / b[0]) }])), all: { bets: o.all[0], per: o.all[0] ? r4(o.all[1] / o.all[0]) : null }, rules: {} };
  for (const R of RULES) { const q = o.rules[R.id], h = Math.floor(q.daily.length / 2), sum = a => a.reduce((x, y) => x + y, 0), t = tOf(q.daily);
    rec.rules[R.id] = { need: R.need, bets: q.bets, pnl: r4(q.pnl), per: q.bets ? r4(q.pnl / q.bets) : null, won: q.bets ? r4(q.wins / q.bets) : null, yes: q.yes, no: q.bets - q.yes, t: t == null ? null : Math.round(t * 100) / 100, half1: r4(sum(q.daily.slice(0, h))), half2: r4(sum(q.daily.slice(h))) }; }
  const v = rec.rules.V5, enough = rec.days >= BAR.days && v.bets >= BAR.bets, pass = enough && v.per > 0 && v.t != null && v.t >= BAR.t && v.half1 > 0 && v.half2 > 0, c = x => (x >= 0 ? '+' : '-') + Math.abs(x * 100).toFixed(1) + '¢';
  rec.stage = { state: !rec.days ? 'waiting' : !enough ? 'early' : pass ? 'passed' : v.per <= 0 ? 'noedge' : 'notproven', bar: BAR,
    words: !rec.days ? 'No day graded yet. The first one comes the morning after the first games whose prices were saved before the start.'
      : `${rec.days} day${rec.days > 1 ? 's' : ''}, ${rec.markets.toLocaleString('en-US')} markets: ${rec.closer === 'kalshi' ? "Kalshi's price was closer to what happened than the model" : "the model was closer to what happened than Kalshi's price"} (error ${rec.errKalshi.toFixed(4)} Kalshi, ${rec.errModel.toFixed(4)} model; lower = closer). `
        + (v.bets ? `Buying where the model saw 5+ points of value: ${v.bets} paper bets, ${c(v.per)} a $1 bet after the fee (won ${(v.won * 100).toFixed(0)}%). ` : 'No market had 5+ points of value yet. ')
        + `Blind buying of every YES: ${rec.all.per == null ? 'n/a' : c(rec.all.per)}. `
        + (!enough ? `Too early to say: the bar is ${BAR.days} game days and ${BAR.bets} bets.` : pass ? 'PAPER TEST PASSED on new days. Still paper: one contract at the shown price, no real order.' : v.per <= 0 ? 'NO EDGE: the price already knows what the model knows.' : 'Above zero but not proven (luck is still possible).') };
  return rec; }
// tonight: the biggest gaps between the model and the price among saved rows of games not started -> [{name, tm, g, k, side, p, ask, bid, cost, edge}]
export function gapsOf(open, now, top = 12) { const out = []; for (const o of Object.values(open || {})) { if (!(Date.parse(o.time) > now)) continue; for (const [, name, tm, k, p, ask, bid] of o.rows || []) { const bt = betOf(RULES[0], p, ask, bid); if (bt) out.push({ name, tm, g: o.short || '', k, side: bt.side, p, ask, bid, cost: r4(bt.cost), edge: r4(bt.edge) }); } }
  return { count: out.length, list: out.sort((a, b) => b.edge - a.edge).slice(0, top) }; }
// one full pass with everything handed in (the selftest runs it on made-up files).
// probOpen = nhl_prob_ledger.open (the model's last look per game) · M = market map or null when Kalshi was not readable · results(tickers) -> Map
export function step({ probOpen, shorts = {}, M, ledger, resultsFor, now = Date.now(), today }) { const led = ledger && ledger.open ? ledger : { started: today, bar: BAR, rules: RULES, open: {}, days: {} };
  let saved = 0; if (M) for (const [gid, o] of Object.entries(probOpen || {})) { if (!(Date.parse(o.time) > now)) continue; const rows = rowsFor(o.day, o.legs, M); if (!rows.length) continue; led.open[gid] = { day: o.day, time: o.time, short: shorts[gid] || (led.open[gid] || {}).short || '', at: new Date(now).toISOString(), rows }; saved++; }
  const byDay = new Map(); for (const [gid, o] of Object.entries(led.open)) { if (!(o.day < today) || Date.parse(o.time) > now) continue; if (!byDay.has(o.day)) byDay.set(o.day, []); byDay.get(o.day).push([gid, o]); }
  return { led, saved, byDay, async grade() { let graded = 0; for (const [day, opens] of byDay) { const rows = opens.flatMap(([, o]) => o.rows), res = await resultsFor([...new Set(rows.map(r => r[7]))]); if (!res) continue;
      const settled = rows.filter(r => res.has(r[7])).length, old = (Date.parse(today) - Date.parse(day)) / 864e5 >= GIVE_UP_DAYS; if (settled < rows.length && !old) continue; // wait until Kalshi has settled every market of the day
      const d = gradeDay(rows, res); if (d.n) { led.days[day] = { ...d, games: opens.length }; graded++; } for (const [gid] of opens) delete led.open[gid]; }
    const keep = Object.keys(led.days).sort(); for (const k of keep.slice(0, -3)) delete led.days[k].picks; const last = keep[keep.length - 1] || null;
    return { graded, record: recordOf(led.days), last: last ? { day: last, ...led.days[last] } : null }; } }; }
