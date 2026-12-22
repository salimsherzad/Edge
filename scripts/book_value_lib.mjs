// Rules for the "same target, two prices" check (scripts/book_value.mjs). Pure functions, also used by the self-test.
// Question (target T2: "where Kalshi or sportsbook prices exist, real value vs the price"): Kalshi and the sportsbook often price the
// SAME target for the same player (sportsbook over 6.5 rebounds = Kalshi "7+ rebounds"). When they disagree, is the SPORTSBOOK's bet a
// bargain? (The other direction, buying on Kalshi where the sportsbook disagrees, is scripts/book_anchor.mjs.)
// One row = one player target priced by both, both read in the SAME robot run before the game starts:
//   [game id, player, stat, book line (x.5), over price, under price (decimal), book's chance of the over (its cut removed),
//    Kalshi YES ask, Kalshi YES bid for "reaches line + 0.5"]   (+ what he got once graded; null = did not play = void)
// Kalshi's opinion = the middle of its ask and bid, used only when the two are at most MAX_SPREAD apart (a wide gap is no opinion).
// A paper bet of 1 unit is placed AT THE SPORTSBOOK'S REAL PRICE on the side that Kalshi's middle says pays too much.
export const COLS = ['game id', 'player', 'stat', 'book line', 'over price', 'under price', "book's chance of the over", 'Kalshi ask', 'Kalshi bid', 'got (null = did not play)'];
// Days before this were paired afterwards from two files saved at different moments (the book's line up to a few hours AFTER Kalshi's
// price): a guide only. From this day on both are read in the same run -> only these days can prove anything.
export const FRESH_FROM = '2026-12-21';
// FROZEN forward tests (set Dec 21 with the guide days in view, before any same-run day was graded; a new number = a new id).
export const TESTS = [
  { id: 'V2', need: 0.02, label: 'Sportsbook bet that Kalshi\'s price says pays 2%+ too much' },
  { id: 'V5', need: 0.05, label: 'Sportsbook bet that Kalshi\'s price says pays 5%+ too much' }];
export const NEED = { bets: 300, days: 10, t: 2 };
export const MAX_SPREAD = 0.06, MAX_AGE = 25 * 60e3; // both price files must come from this run (written at most 25 minutes ago)
const r3 = x => +x.toFixed(3), r4 = x => +x.toFixed(4), sum = a => a.reduce((s, v) => s + v, 0);
export const nk = s => String(s).normalize('NFD').replace(/[^a-zA-Z]/g, '').toLowerCase();
const okRow = r => r[4] > 1 && r[5] > 1 && r[6] > 0 && r[6] < 1 && r[7] > 0 && r[7] < 1 && r[8] > 0 && r[8] < 1 && r[8] <= r[7] && r[7] - r[8] <= MAX_SPREAD + 1e-9;
export const mid = r => (r[7] + r[8]) / 2;
// Today's rows. kp = kalshi_props.json, book = book_props.json, prob = prob.json (all three for the same date).
// A game that has started keeps the rows saved before its tip; so does every game when one of the price files is stale.
export function snapshot(kp, book, prob, prevRows = [], now = Date.now()) { const rows = [];
  const fresh = kp && book && prob && kp.date === prob.date && book.date === prob.date && now - Date.parse(kp.updated) <= MAX_AGE && now - Date.parse(book.updated) <= MAX_AGE && now - Date.parse(kp.updated) >= -6e4;
  const K = new Map(Object.entries((kp && kp.props) || {}).map(([n, v]) => [nk(n), v]));
  for (const g of (prob && prob.games) || []) { const old = prevRows.filter(r => r[0] === g.id), started = !(Date.parse(g.time) > now);
    if (started || !fresh) { rows.push(...old); continue; }
    for (const [name, st] of Object.entries((book.games[g.id] && book.games[g.id].players) || {})) { const ks = K.get(nk(name)); if (!ks) continue;
      for (const [k, b] of Object.entries(st)) { const L = Math.floor(b[0]) + 1, q = (ks[k] || []).find(x => x[0] === L); if (!q || b[0] % 1 !== 0.5) continue;
        const r = [g.id, name, k, b[0], b[2], b[3], b[1], q[1], q[2]]; if (okRow(r)) rows.push(r); } } }
  return rows; }
// Grade rows from the box scores. byGame = Map(game id -> Map(player -> tracker row)).
export function gradeRows(rows, byGame) { return rows.map(r => { const b = byGame.get(r[0]) && byGame.get(r[0]).get(r[1]); const got = !b || b.dnp ? null : r[2] === 'pra' ? b.pts + b.reb + b.ast : b[r[2]]; return [...r.slice(0, 9), got == null ? null : got]; }); }
// Past days (before FRESH_FROM): pair the two graded files that already exist. legs = prob_prices rows [player, stat, line, model, ask, bid, got],
// bookRows = book_lines rows [game, player, stat, line, book over, over price, under price, model over, got].
export function pairPast(legs, bookRows) { const K = new Map(); for (const l of legs || []) K.set(nk(l[0]) + '|' + l[1] + '|' + l[2], l);
  const out = []; for (const b of bookRows || []) { const l = K.get(nk(b[1]) + '|' + b[2] + '|' + (Math.floor(b[3]) + 1)); if (!l || b[3] % 1 !== 0.5) continue; const r = [b[0], b[1], b[2], b[3], b[5], b[6], b[4], l[4], l[5], l[6] == null ? null : l[6]]; if (okRow(r)) out.push(r); } return out; }
// One paper bet per row and test: the side Kalshi's middle says the sportsbook overpays by `need` or more. null = no bet.
export function betFor(need, r) { if (r[9] == null || !okRow(r)) return null; const m = mid(r), eo = m * r[4] - 1, eu = (1 - m) * r[5] - 1, side = eo >= eu ? 'over' : 'under', ev = Math.max(eo, eu); if (ev < need - 1e-9) return null;
  const over = r[9] > r[3], win = (side === 'over') === over; return { side, ev: r4(ev), px: side === 'over' ? r[4] : r[5], win: win ? 1 : 0, pnl: win ? (side === 'over' ? r[4] : r[5]) - 1 : -1, ctl: !win ? (side === 'over' ? r[5] : r[4]) - 1 : -1 }; }
// Tonight (not graded yet): the same rule on open rows -> [{ player, stat, line, side, price, ev, kalshi }] best first
export function tonight(rows, need) { const out = []; for (const r of rows || []) { if (!okRow(r)) continue; const m = mid(r), eo = m * r[4] - 1, eu = (1 - m) * r[5] - 1, side = eo >= eu ? 'over' : 'under', ev = Math.max(eo, eu); if (ev < need - 1e-9) continue;
    out.push({ player: r[1], stat: r[2], line: r[3], side, price: side === 'over' ? r[4] : r[5], ev: r3(ev), kalshi: r3(side === 'over' ? m : 1 - m) }); } return out.sort((a, b) => b.ev - a.ev); }
function tally(days, T) { const bets = []; for (const d of days) for (const r of d.rows) { const b = betFor(T.need, r); if (b) bets.push({ ...b, d: d.date, c: d.date + '|' + r[0] + '|' + r[1] }); }
  const n = bets.length, dl = [...new Set(bets.map(b => b.d))].sort(), roi = n ? sum(bets.map(b => b.pnl)) / n : null, ctl = n ? sum(bets.map(b => b.ctl)) / n : null;
  const hd = dl[Math.floor(dl.length / 2)], h1 = bets.filter(b => b.d < hd), h2 = bets.filter(b => b.d >= hd), hr = h => h.length ? r4(sum(h.map(b => b.pnl)) / h.length) : null;
  // luck check: one player's targets in one game move together, so the unit is the player-game, not the bet
  const cl = {}; for (const b of bets) cl[b.c] = (cl[b.c] || 0) + b.pnl; const cv = Object.values(cl), cm = cv.length ? sum(cv) / cv.length : 0, sd = cv.length > 1 ? Math.sqrt(sum(cv.map(v => (v - cm) ** 2)) / (cv.length - 1)) : 0, t = sd > 1e-9 ? cm / (sd / Math.sqrt(cv.length)) : 0;
  return { n, days: dl.length, won: n ? r3(sum(bets.map(b => b.win)) / n) : null, price: n ? r3(sum(bets.map(b => b.px)) / n) : null, roi: roi == null ? null : r4(roi), half: [hr(h1), hr(h2)], ctl: ctl == null ? null : r4(ctl), t: +t.toFixed(2) }; }
// who was closer on the shared targets: average squared miss of Kalshi's middle and of the book's chance (lower = better)
function errs(days) { let n = 0, k = 0, b = 0, kd = 0; for (const d of days) { let dn = 0, dk = 0, db = 0; for (const r of d.rows) { if (r[9] == null || !okRow(r)) continue; const y = r[9] > r[3] ? 1 : 0; dn++; dk += (mid(r) - y) ** 2; db += (r[6] - y) ** 2; } n += dn; k += dk; b += db; if (dn && dk < db) kd++; }
  return { n, kalshi: n ? r4(k / n) : null, book: n ? r4(b / n) : null, kalshiDays: kd, days: days.filter(d => d.rows.some(r => r[9] != null && okRow(r))).length }; }
// The whole study. days = [{ date, rows }] (graded rows, any order). Only days from FRESH_FROM on decide a test's status.
export function buildValue(days) { days = [...days].sort((a, b) => a.date < b.date ? -1 : 1); const fd = days.filter(d => d.date >= FRESH_FROM), gd = days.filter(d => d.date < FRESH_FROM);
  const tests = TESTS.map(T => { const f = tally(fd, T), g = tally(gd, T), enough = f.n >= NEED.bets && f.days >= NEED.days;
    const status = enough && f.roi > 0 && f.half[0] > 0 && f.half[1] > 0 && f.roi > f.ctl && f.t >= NEED.t ? 'proven' : enough && f.roi < 0 && f.t <= -NEED.t ? 'dropped' : 'testing';
    return { id: T.id, need: T.need, label: T.label, fresh: f, guide: g, status }; });
  const E = { fresh: errs(fd), guide: errs(gd) }, lines = E.fresh.n + E.guide.n, pv = tests.filter(t => t.status === 'proven')[0], a = tests[0], back = x => '$' + (1 + x).toFixed(2);
  const who = e => e.n ? (e.kalshi < e.book ? 'Kalshi\'s price was closer to what happened' : 'the sportsbook was at least as close to what happened as Kalshi\'s price') : '';
  const verdict = pv ? `PROVEN on ${pv.fresh.days} new days: the sportsbook bets that Kalshi's price calls too generous brought back ${back(pv.fresh.roi)} per $1 (${pv.fresh.n} paper bets).`
    : tests.every(t => t.status === 'dropped') ? `Dropped: after ${a.fresh.days} new days the sportsbook bets that Kalshi's price calls too generous LOSE (${back(a.fresh.roi)} back per $1). When the two disagree, the sportsbook is not the one that is wrong.`
    : `In test: ${a.fresh.n} of ${NEED.bets} paper bets on ${a.fresh.days} of ${NEED.days} new days` + (a.fresh.n ? ` (${back(a.fresh.roi)} back per $1 so far, too few to mean anything).` : '.') + (a.guide.n ? ` On the ${E.guide.days} earlier days (guide only: there the sportsbook's line was read later than Kalshi's price) ${a.guide.n} such bets brought back ${back(a.guide.roi)} per $1 and ${who(E.guide)}: no bargain found so far.` : '');
  return { days: days.length, from: days.length ? days[0].date : null, to: days.length ? days[days.length - 1].date : null, lines, freshFrom: FRESH_FROM, freshDays: fd.length, need: NEED, maxSpread: MAX_SPREAD, err: E, tests, status: pv ? 'proven' : tests.every(t => t.status === 'dropped') ? 'dropped' : 'testing', verdict }; }
