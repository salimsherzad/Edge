// Rules for the Kalshi PRICE MOVES study (scripts/price_moves.mjs). Pure functions, also used by the self-test and the one-time backfill.
// The price study (price_study_lib.mjs) looks at ONE price per line, the one saved just before the first tip-off. This one keeps TWO per
// line and day: the FIRST price the robot saw that day (the "open") and the LAST one before that player's own game started (the "close"),
// each with what our model said at that moment. Day file data/sports/price_moves/DATE.json.gz:
//   { date, snaps: n, first, last, tips: { player: tip-off ISO }, lines: { "player|stat|line": [open, close, n] } }
//   open / close = [hours before his tip-off, YES ask, YES bid or null, model chance or null]; n = how many robot runs saw the line.
// Buying YES costs the ask; buying NO costs (1 - bid); Kalshi's fee 0.07 x price x (1 - price) is added. $1 paper bet each. No result = void.
import { fee } from './price_study_lib.mjs';
export { fee };
export const STATS = ['pts', 'reb', 'ast', 'tpm', 'pra'];
// A line counts as "early vs late" only when the open was seen 4+ hours before his tip-off, the close inside the last 3 hours, and
// the two are 3+ hours apart (the sports robot runs about every 2 hours, plus once about 45 minutes before the first tip-off).
export const OPEN_MIN_H = 4, CLOSE_MAX_H = 3, GAP_MIN_H = 3;
// FROZEN forward tests (set Dec 17 BEFORE the saved history was looked at; a new number = a new id).
//   OY10 / ON10: at the OPEN, our model (as it was then) is 10+ points above the full cost of YES / NO -> buy that side at the open price.
//                Asks: does the model, hours before the game, see something the early price does not? Also marked against the close
//                ("did the price then move our way?"), which needs far fewer bets than results to show a real skill.
//   MU5 / MD5:   the price (middle of bid and ask) moved UP / DOWN 5+ points from open to close -> buy YES / NO at the CLOSE price.
//                Asks: does a moving price stop too early (follow it), or go too far (then the control side wins)?
// The control of every bet is the OTHER side of the same line at the same moment.
export const TESTS = [
  { id: 'OY10', at: 'open', side: 'yes', need: 0.10, label: 'Buy YES early: model 10+ points above the morning price' },
  { id: 'ON10', at: 'open', side: 'no', need: 0.10, label: 'Buy NO early: model 10+ points below the morning price' },
  { id: 'MU5', at: 'close', side: 'yes', move: 0.05, label: 'Price went UP 5+ points during the day: buy YES late' },
  { id: 'MD5', at: 'close', side: 'no', move: 0.05, label: 'Price went DOWN 5+ points during the day: buy NO late' }];
// Dec 13-17 were replayed from the saved history when this was built, so they can never prove anything.
export const FRESH_FROM = '2026-12-18';
export const NEED = { bets: 300, days: 10, t: 2 };
export const GROUPS = [{ id: 'safeYes', label: 'Safe YES legs (90c or more)', side: 'yes', f: a => a >= 0.90 }, { id: 'safeNo', label: 'Safe NO legs (YES at 10c or less)', side: 'no', f: a => a <= 0.10 }, { id: 'midYes', label: 'Middle lines, YES side (25c to 75c)', side: 'yes', f: a => a >= 0.25 && a <= 0.75 }, { id: 'midNo', label: 'Middle lines, NO side (25c to 75c)', side: 'no', f: a => a >= 0.25 && a <= 0.75 }];
const r2 = x => +x.toFixed(2), r3 = x => +x.toFixed(3), r4 = x => +x.toFixed(4), sum = a => a.reduce((s, v) => s + v, 0), avg = a => a.length ? sum(a) / a.length : null;
export const keyOf = (player, stat, line) => player + '|' + stat + '|' + line;
// One robot run's prices into the day file. props = kalshi_props.json 'props' (player -> stat -> [[line, ask, bid]]), tips = player -> ISO
// tip-off, model = (player, stat, line) -> chance or null. Prices seen at or after his tip-off are ignored (the game is on: not a pre-game price).
export function addSnapshot(day, at, props, tips, model) { const t = Date.parse(at); if (!(t > 0)) return 0; day.lines = day.lines || {}; day.tips = day.tips || {}; let used = 0;
  for (const [player, st] of Object.entries(props || {})) { const tip = Date.parse(tips[player] || day.tips[player] || ''); if (!(tip > 0) || t >= tip) continue; day.tips[player] = new Date(tip).toISOString(); const h = r2((tip - t) / 3600e3);
    for (const k of STATS) for (const row of st[k] || []) { const [line, ask, bid] = row; if (!(ask > 0 && ask < 1)) continue; const m = model ? model(player, k, line) : null;
      const pt = [h, ask, bid > 0 && bid < 1 ? bid : null, m >= 0 && m <= 1 && m != null ? r3(m) : null], key = keyOf(player, k, line), L = day.lines[key];
      if (!L) day.lines[key] = [pt, pt, 1]; else if (h < L[1][0]) { L[1] = pt; L[2]++; } else if (h > L[0][0]) { L[0] = pt; L[2]++; } used++; } }
  if (used) { day.snaps = (day.snaps || 0) + 1; if (!day.first || at < day.first) day.first = at; if (!day.last || at > day.last) day.last = at; }
  return used; }
// cost with fee of one side at one saved point, or null when it cannot be bought
export function costOf(pt, side) { if (!pt) return null; const p = side === 'yes' ? pt[1] : pt[2] == null ? null : 1 - pt[2]; return p > 0 && p < 1 ? p + fee(p) : null; }
const mid = pt => pt && pt[2] != null ? (pt[1] + pt[2]) / 2 : null;
function tally(bets) { const n = bets.length, dl = [...new Set(bets.map(b => b.d))].sort(), cb = bets.filter(b => b.ctl != null), mk = bets.filter(b => b.mark != null);
  const m = dl[Math.floor(dl.length / 2)], hr = h => h.length ? r4(avg(h.map(b => b.pnl))) : null;
  // luck check by player-day: one player's lines in one game move together
  const cl = {}; for (const b of bets) cl[b.c] = (cl[b.c] || 0) + b.pnl; const cv = Object.values(cl), cm = cv.length ? avg(cv) : 0, sd = cv.length > 1 ? Math.sqrt(sum(cv.map(v => (v - cm) ** 2)) / (cv.length - 1)) : 0;
  return { n, days: dl.length, players: cv.length, won: n ? r3(avg(bets.map(b => b.win))) : null, paid: n ? r3(avg(bets.map(b => b.cost))) : null, roi: n ? r4(avg(bets.map(b => b.pnl))) : null,
    half: dl.length > 1 ? [hr(bets.filter(b => b.d < m)), hr(bets.filter(b => b.d >= m))] : [null, hr(bets)], ctl: cb.length ? r4(avg(cb.map(b => b.ctl))) : null, t: sd > 1e-9 ? r2(cm / (sd / Math.sqrt(cv.length))) : 0,
    // against the close (open tests only): what the same side was worth late (middle price) minus what we paid early, in dollars per $1 contract
    mark: mk.length ? r4(avg(mk.map(b => b.mark))) : null, markOur: mk.length ? r3(mk.filter(b => b.mark > 0).length / mk.length) : null, markN: mk.length }; }
// The whole study. days = [{ date, lines }] (day files), got(date, player, stat) -> number, null (did not play = void) or undefined (not graded yet).
export function buildMoves(days, got, freshFrom = FRESH_FROM) { days = [...days].sort((a, b) => a.date < b.date ? -1 : 1);
  const rows = []; let lines = 0, voids = 0, waiting = 0;
  for (const d of days) for (const [key, L] of Object.entries(d.lines || {})) { const [player, stat, ln] = key.split('|'), line = +ln, [o, c] = L; lines++;
    const y = got(d.date, player, stat); if (y === undefined) { waiting++; continue; } if (y == null) { voids++; continue; }
    const both = o[0] >= OPEN_MIN_H && c[0] <= CLOSE_MAX_H && o[0] - c[0] >= GAP_MIN_H; rows.push({ d: d.date, c: d.date + '|' + player, player, stat, line, o, cl: c, both, hit: y >= line ? 1 : 0 }); }
  const B = rows.filter(r => r.both), BM = B.filter(r => mid(r.o) != null && mid(r.cl) != null);
  const err = (xs, f) => xs.length ? r4(avg(xs.map(x => (f(x) - x.hit) ** 2))) : null, mv = x => mid(x.cl) - mid(x.o);
  const pnl = (pt, side, hit) => { const c = costOf(pt, side); if (c == null) return null; const win = side === 'yes' ? hit : 1 - hit; return { cost: c, win, pnl: win ? 1 / c - 1 : -1 }; };
  // 1) Does the price get better through the day? Same lines, early price vs late price, against what happened.
  const drift = { n: BM.length, errOpen: err(BM, x => mid(x.o)), errClose: err(BM, x => mid(x.cl)), move: BM.length ? r4(avg(BM.map(x => Math.abs(mv(x))))) : null,
    moved5: BM.length ? r3(BM.filter(x => Math.abs(mv(x)) >= 0.05).length / BM.length) : null, moved10: BM.length ? r3(BM.filter(x => Math.abs(mv(x)) >= 0.10).length / BM.length) : null,
    spreadOpen: BM.length ? r4(avg(BM.map(x => x.o[1] - x.o[2]))) : null, spreadClose: BM.length ? r4(avg(BM.map(x => x.cl[1] - x.cl[2]))) : null,
    hOpen: BM.length ? r2(avg(BM.map(x => x.o[0]))) : null, hClose: BM.length ? r2(avg(BM.map(x => x.cl[0]))) : null,
    byDay: [...new Set(BM.map(x => x.d))].map(d => { const xs = BM.filter(x => x.d === d); return { date: d, n: xs.length, open: err(xs, x => mid(x.o)), close: err(xs, x => mid(x.cl)) }; }) };
  // 2) Is the same leg cheaper early or late? Same line, same side, bought at the open vs at the close.
  const cost = GROUPS.map(G => { const xs = B.filter(x => G.f(x.o[1])).map(x => ({ x, a: pnl(x.o, G.side, x.hit), b: pnl(x.cl, G.side, x.hit) })).filter(z => z.a && z.b);
    const cl = {}; for (const z of xs) cl[z.x.c] = (cl[z.x.c] || 0) + (z.a.pnl - z.b.pnl); const cv = Object.values(cl), cm = cv.length ? avg(cv) : 0, sd = cv.length > 1 ? Math.sqrt(sum(cv.map(v => (v - cm) ** 2)) / (cv.length - 1)) : 0;
    return { id: G.id, label: G.label, side: G.side, n: xs.length, days: new Set(xs.map(z => z.x.d)).size, won: xs.length ? r3(avg(xs.map(z => z.a.win))) : null, costOpen: xs.length ? r4(avg(xs.map(z => z.a.cost))) : null, costClose: xs.length ? r4(avg(xs.map(z => z.b.cost))) : null,
      backOpen: xs.length ? r3(1 + avg(xs.map(z => z.a.pnl))) : null, backClose: xs.length ? r3(1 + avg(xs.map(z => z.b.pnl))) : null, cheaperEarly: xs.length ? r3(xs.filter(z => z.a.cost < z.b.cost - 1e-9).length / xs.length) : null, cheaperLate: xs.length ? r3(xs.filter(z => z.b.cost < z.a.cost - 1e-9).length / xs.length) : null, t: sd > 1e-9 ? r2(cm / (sd / Math.sqrt(cv.length))) : 0 }; });
  // 3) The four frozen tests.
  const tests = TESTS.map(T => { const bets = []; for (const x of B) { const pt = T.at === 'open' ? x.o : x.cl, other = T.side === 'yes' ? 'no' : 'yes', a = pnl(pt, T.side, x.hit); if (!a) continue;
      if (T.need != null) { const m = pt[3]; if (m == null) continue; const edge = (T.side === 'yes' ? m : 1 - m) - a.cost; if (!(edge >= T.need - 1e-9)) continue; }
      if (T.move != null) { if (mid(x.o) == null || mid(x.cl) == null) continue; const m = mv(x); if (!(T.side === 'yes' ? m >= T.move - 1e-9 : m <= -T.move + 1e-9)) continue; }
      const b = pnl(pt, other, x.hit), mc = mid(x.cl); bets.push({ ...a, ctl: b ? b.pnl : null, d: x.d, c: x.c, mark: T.at === 'open' && mc != null ? (T.side === 'yes' ? mc : 1 - mc) - a.cost : null }); }
    const A = tally(bets), F = tally(bets.filter(b => b.d >= freshFrom)), enough = F.n >= NEED.bets && F.days >= NEED.days;
    const status = enough && F.roi > 0 && F.half[0] > 0 && F.half[1] > 0 && (F.ctl == null || F.roi > F.ctl) && F.t >= NEED.t ? 'proven' : enough && F.roi < 0 && F.t <= -NEED.t ? 'dropped' : 'testing';
    return { id: T.id, at: T.at, side: T.side, label: T.label, all: A, fresh: F, status }; });
  const graded = [...new Set(rows.map(r => r.d))], fresh = graded.filter(d => d >= freshFrom).length, proven = tests.filter(t => t.status === 'proven');
  const sy = cost.find(g => g.id === 'safeYes'), sn = cost.find(g => g.id === 'safeNo'), safeN = (sy ? sy.n : 0) + (sn ? sn.n : 0), dc = safeN ? ((sy.n ? sy.n * (sy.costClose - sy.costOpen) : 0) + (sn.n ? sn.n * (sn.costClose - sn.costOpen) : 0)) / safeN : null;
  const when = dc == null ? null : Math.abs(dc) < 0.002 ? 'same' : dc > 0 ? 'early' : 'late';
  const verdict = !BM.length ? 'Not enough days with both an early and a late price yet.'
    : (proven.length ? `PROVEN on fresh days: ${proven.map(t => t.label).join('; ')}. ` : '') + `The late price is ${drift.errClose < drift.errOpen ? 'closer to what happens than' : drift.errClose > drift.errOpen ? 'no closer to what happens than' : 'as close as'} the early price. `
      + (when == null ? '' : when === 'same' ? 'Safe legs cost the same early and late.' : `Safe legs were ${Math.abs(dc * 100).toFixed(1)}c cheaper ${when === 'early' ? 'early in the day' : 'close to the game'}.`) + (proven.length ? '' : ` Tests: ${fresh} of ${NEED.days} fresh days; no rule has earned a bet.`);
  return { days: days.length, gradedDays: graded.length, from: days.length ? days[0].date : null, to: days.length ? days[days.length - 1].date : null, freshFrom, freshDays: fresh, lines, graded: rows.length, voids, waiting, both: B.length,
    rule: { openMinH: OPEN_MIN_H, closeMaxH: CLOSE_MAX_H, gapMinH: GAP_MIN_H }, drift, cost, safeCheaper: when, safeDiff: dc == null ? null : r4(dc), tests, need: NEED, verdict }; }
// ---------- v13.35: TODAY'S FIRST PRICE vs THE LAST ONE, per line, for the player pages (display only) ----------
// One line's move in the day file: middle of bid and ask at the first look vs at the last look before his game (the same "price" the
// study uses). null when a side has no bid, or both looks are the same run (under 1 hour apart): then there is no move to show.
// rough = the first look had a 10c+ gap between bid and ask (few orders that early), so the first price is only a rough number.
export function moveOf(L) { const o = L && L[0], c = L && L[1]; if (!o || !c || o[2] == null || c[2] == null || !(o[0] - c[0] >= 1)) return null;
  const om = (o[1] + o[2]) / 2, cm = (c[1] + c[2]) / 2; return { open: r3(om), close: r3(cm), d: Math.round((cm - om) * 100), hOpen: o[0], hClose: c[0], rough: o[1] - o[2] >= 0.10 - 1e-9 ? 1 : 0 }; }
// The whole day file -> a small file the app reads on a player's page: { date, first, last, lines, moved, players: { name: { tip, s: { stat: [[line, first price, last price, change in cents, hours before tip-off at the first look, at the last look, 1 = rough first price], ...] } } } }
export function todayOpen(day) { const players = {}; let lines = 0, moved = 0;
  for (const [key, L] of Object.entries((day && day.lines) || {})) { const i = key.lastIndexOf('|'), j = key.lastIndexOf('|', i - 1), player = key.slice(0, j), k = key.slice(j + 1, i), line = +key.slice(i + 1), m = moveOf(L); if (!m || !STATS.includes(k)) continue;
    const P = players[player] = players[player] || { tip: (day.tips || {})[player] || null, s: {} }; (P.s[k] = P.s[k] || []).push([line, m.open, m.close, m.d, m.hOpen, m.hClose, m.rough]); lines++; if (Math.abs(m.d) >= 5) moved++; }
  for (const P of Object.values(players)) for (const k of Object.keys(P.s)) P.s[k].sort((a, b) => a[0] - b[0]);
  return { date: (day && day.date) || null, first: (day && day.first) || null, last: (day && day.last) || null, lines, moved, players }; }
// What a 5+ point move has meant so far, from the study's two frozen tests (all days on file; paper): shown under the move on the page.
export function moveRecord(S) { const t = id => { const x = ((S && S.tests) || []).find(y => y.id === id); return x && x.all && x.all.n ? { n: x.all.n, days: x.all.days, roi: x.all.roi, status: x.status } : null; };
  return { up: t('MU5'), down: t('MD5'), days: (S && S.gradedDays) || 0, errOpen: S && S.drift ? S.drift.errOpen : null, errClose: S && S.drift ? S.drift.errClose : null }; }
