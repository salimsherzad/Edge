// Rules for the sportsbook anchor (scripts/book_anchor.mjs). Pure functions, also used by the self-test.
// Question: the sportsbook's player line is the sharpest free opinion there is. Does it know something Kalshi's price does not?
// One PAIRED row = one Kalshi player line and the sportsbook's line for the same player and stat, both read in the SAME robot run
// before that game starts:
//   [game id, player, stat, Kalshi line ("reaches L"), model chance, YES ask, YES bid, book line (x.5), book's chance of the over,
//    model's chance of the over at the book's line]   (+ what he got at the end once graded; null = did not play = void)
// The book only prices ONE line per stat (the middle one). To carry it to Kalshi's other lines, the model's curve for the player is
// slid until it agrees with the book at the book's line (same step on the odds scale for every line): the "book-slid" chance.
// Then the price study's own tools do the rest: a mix of Kalshi's price and the book-slid chance, fitted on EARLIER days only,
// scored on later days, and two frozen paper tests.
import { buildBlend, MIN_FIT, NEED } from './price_blend_lib.mjs';
import { fee } from './price_study_lib.mjs';
import { modelAt } from './kalshi_combo_lib.mjs';
export { MIN_FIT, NEED };
export const COLS = ['game id', 'player', 'stat', 'Kalshi line', 'model chance', 'ask', 'bid', 'book line', "book's chance of the over", "model's chance of the over at the book line", 'got (null = did not play)'];
// Days before this were paired afterwards from two files saved at different moments (the book's line up to a few hours AFTER Kalshi's
// price, so the book looks better than it was): a guide only. From this day on both are read in the same run -> only these can prove anything.
export const FRESH_FROM = '2026-12-21';
// FROZEN forward tests (set Dec 21; a new number = a new id). Same two levels as the price + model mix (M1 / M3), so they can be compared.
export const TESTS = [
  { id: 'B1', need: 0.01, label: 'Buy the side the price + sportsbook mix puts 1+ point above its cost' },
  { id: 'B3', need: 0.03, label: 'Buy the side the price + sportsbook mix puts 3+ points above its cost' }];
export const MAX_AGE = 25 * 60e3; // both price files must come from this run (written at most 25 minutes ago)
const lg = p => Math.log(p / (1 - p)), sg = x => 1 / (1 + Math.exp(-x)), cl = p => Math.min(0.995, Math.max(0.005, p)), r3 = x => +x.toFixed(3), r4 = x => +x.toFixed(4);
export const nk = s => String(s).normalize('NFD').replace(/[^a-zA-Z]/g, '').toLowerCase();
// The book-slid chance of "reaches the Kalshi line": model chance m moved by the gap between book and model at the book's line.
export const slid = (m, bookOver, modelAtBook) => (m >= 0 && m <= 1 && bookOver > 0 && bookOver < 1 && modelAtBook > 0 && modelAtBook < 1) ? sg(lg(cl(m)) + lg(cl(bookOver)) - lg(cl(modelAtBook))) : null;
// Today's paired rows. kp = kalshi_props.json, book = book_props.json, prob = prob.json (all three for the same date).
// A game that has started keeps the rows saved before its tip; so does every game when one of the price files is stale.
export function snapshot(kp, book, prob, prevRows = [], now = Date.now()) { const rows = [];
  const fresh = kp && book && prob && kp.date === prob.date && book.date === prob.date && now - Date.parse(kp.updated) <= MAX_AGE && now - Date.parse(book.updated) <= MAX_AGE && now - Date.parse(kp.updated) >= -6e4;
  const K = new Map(Object.entries((kp && kp.props) || {}).map(([n, v]) => [nk(n), v]));
  for (const g of (prob && prob.games) || []) { const old = prevRows.filter(r => r[0] === g.id), started = !(Date.parse(g.time) > now);
    if (started || !fresh) { rows.push(...old); continue; }
    const B = (book.games[g.id] && book.games[g.id].players) || {};
    for (const t of g.teams || []) for (const q of t.players || []) { const ks = K.get(nk(q.name)), bs = B[q.name]; if (!ks || !bs || !q.st) continue;
      for (const k of Object.keys(bs)) { const b = bs[k], lines = q.st[k] && q.st[k].lines; if (!ks[k] || !lines || !(b[1] > 0 && b[1] < 1)) continue;
        const mb = modelAt(lines, Math.floor(b[0]) + 1); if (mb == null) continue;
        for (const [L, ask, bid] of ks[k]) { const m = modelAt(lines, L); if (m == null || !(ask > 0 && ask < 1) || !(bid > 0 && bid < 1) || bid > ask) continue;
          rows.push([g.id, q.name, k, L, r3(m), ask, bid, b[0], b[1], r3(mb)]); } } } }
  return rows; }
// Grade rows from the box scores. byGame = Map(game id -> Map(player -> tracker row)).
export function gradeRows(rows, byGame) { return rows.map(r => { const b = byGame.get(r[0]) && byGame.get(r[0]).get(r[1]); const got = !b || b.dnp ? null : r[2] === 'pra' ? b.pts + b.reb + b.ast : b[r[2]]; return [...r.slice(0, 10), got == null ? null : got]; }); }
// Past days (before FRESH_FROM): pair the two graded files that already exist. legs = prob_prices rows [player, stat, line, model, ask, bid, got],
// bookRows = book_lines rows [game, player, stat, line, book over, over price, under price, model over, got].
export function pairPast(legs, bookRows) { const B = new Map(); for (const r of bookRows || []) if (r[7] != null) B.set(nk(r[1]) + '|' + r[2], r);
  const out = []; for (const [p, k, L, m, ask, bid, got] of legs || []) { const b = B.get(nk(p) + '|' + k); if (!b) continue; out.push([b[0], p, k, L, m, ask, bid, b[3], b[4], b[7], got]); } return out; }
// A paired row -> the row shape the price study uses, with the book-slid chance in the model's place. null when it cannot be used.
export function blendRow(r) { const s = slid(r[4], r[8], r[9]); return s == null ? null : [r[1], r[2], r[3], r3(s), r[5], r[6], r[10]]; }
const sqErr = (rows, f) => { let n = 0, e = 0; for (const r of rows) { if (r[10] == null || !(r[5] > 0 && r[5] < 1) || !(r[6] > 0 && r[6] < 1) || r[6] > r[5]) continue; const s = slid(r[4], r[8], r[9]); if (s == null) continue; const y = r[10] >= r[3] ? 1 : 0; n++; e += (f(r, s) - y) ** 2; } return n ? r4(e / n) : null; };
// The whole study. days = [{ date, rows }] (graded paired rows, any order).
export function buildAnchor(days) { days = [...days].sort((a, b) => a.date < b.date ? -1 : 1);
  const S = buildBlend(days.map(d => ({ date: d.date, rows: d.rows.map(blendRow).filter(Boolean) })), FRESH_FROM, { trainFrom: FRESH_FROM });
  // names that fit this study: "model" in the price study's output is the book-slid chance here; add our own model's error next to it
  const own = Object.fromEntries(days.map(d => [d.date, sqErr(d.rows, r => r[4])])), scored = new Set(S.byDay.map(d => d.date));
  const part = ds => { const rows = ds.flatMap(d => d.rows); return { own: sqErr(rows, r => r[4]) }; };
  const byDay = S.byDay.map(d => ({ date: d.date, n: d.n, price: d.price, book: d.model, mix: d.mix, own: own[d.date], share: d.share, t: d.t, fresh: d.fresh }));
  const fwd = { n: S.fwd.n, price: S.fwd.price, book: S.fwd.model, mix: S.fwd.mix, ...part(days.filter(d => scored.has(d.date))) };
  const fr = { n: S.fresh.n, price: S.fresh.price, book: S.fresh.model, mix: S.fresh.mix, wonDays: S.fresh.wonDays, ...part(days.filter(d => scored.has(d.date) && d.date >= FRESH_FROM)) };
  // SECOND QUESTION (the book line as a model input): is the model slid to the book's line a better forecast than our model alone?
  // PROVEN = 10+ new days, lower error on the new days as a whole, in both halves and on 7 of every 10 days. Guide days never count.
  const fd = byDay.filter(d => d.fresh), gd = byDay.filter(d => !d.fresh), half = xs => { const n = xs.reduce((a, d) => a + d.n, 0); return n ? [xs.reduce((a, d) => a + d.n * d.book, 0) / n, xs.reduce((a, d) => a + d.n * d.own, 0) / n] : [1, 0]; };
  const hm = Math.floor(fd.length / 2), h1 = half(fd.slice(0, hm)), h2 = half(fd.slice(hm)), sw = fd.filter(d => d.book < d.own).length;
  const slide = { status: fd.length >= NEED.days && fr.book < fr.own && h1[0] < h1[1] && h2[0] < h2[1] && sw >= 0.7 * fd.length ? 'proven' : fd.length >= NEED.days && fr.book >= fr.own && sw <= 0.3 * fd.length ? 'dropped' : 'testing',
    days: fd.length, wonDays: sw, guideDays: gd.length, guideWon: gd.filter(d => d.book < d.own).length };
  const tests = S.tests.map((t, i) => ({ ...t, id: TESTS[i].id, label: TESTS[i].label })), sh = S.now ? Math.round(100 * S.now.share) : null, guide = S.checkedDays - S.freshDays;
  const verdict = !S.now ? `Collecting: ${S.lines} of ${MIN_FIT} graded lines needed before the mix is fitted.`
    : S.status === 'proven' ? `PROVEN on ${S.freshDays} new days: Kalshi's price and the sportsbook's line together forecast better than Kalshi's price alone. The sportsbook counts for ${sh}% of the mix.`
    : S.status === 'dropped' ? `After ${S.freshDays} new days the mix is no better than Kalshi's price alone: the sportsbook's line adds nothing Kalshi's price does not already know.`
    : `In test: ${S.freshDays} of ${NEED.days} new days.` + (guide > 0 ? ` On the ${guide} earlier day${guide === 1 ? '' : 's'} (guide only: there the sportsbook's line was read later than Kalshi's price) the mix was ${fwd.mix < fwd.price ? 'closer than' : 'no closer than'} the price alone on ${S.wonDays - S.fresh.wonDays} of ${guide}.` : '') + (sh > 0 ? ` The sportsbook counts for ${sh}% of the mix${S.now.t >= 2 ? '' : ', which could still be luck'}.` : ` So far the sportsbook adds nothing to Kalshi's price.`);
  return { days: S.days, from: S.from, to: S.to, lines: S.lines, freshFrom: FRESH_FROM, freshDays: S.freshDays, need: NEED, now: S.now, status: S.status, slide, wonDays: S.wonDays, checkedDays: S.checkedDays, fwd, fresh: fr, byDay, tests, verdict }; }
// Tonight: every paired row -> the mix chance and how far each side sits above its full cost (fee included). F = S.now.
export function tonight(F, rows) { const out = []; if (!F) return out;
  for (const r of rows || []) { const s = slid(r[4], r[8], r[9]); if (s == null) continue; const [, player, stat, line, m, ask, bid] = r, mid = (ask + bid) / 2, c2 = p => Math.min(0.985, Math.max(0.015, p));
    const q = sg(F.a + F.b * lg(c2(mid)) + F.c * lg(c2(s))), cy = ask + fee(ask), pn = 1 - bid, cn = pn + fee(pn), ey = q - cy, en = 1 - q - cn, side = ey >= en ? 'yes' : 'no';
    out.push({ player, stat, line, side, q: r3(side === 'yes' ? q : 1 - q), cost: r3(side === 'yes' ? cy : cn), edge: r3(Math.max(ey, en)), book: r3(side === 'yes' ? s : 1 - s), m: r3(side === 'yes' ? m : 1 - m) }); }
  return out.sort((a, b) => b.edge - a.edge); }
