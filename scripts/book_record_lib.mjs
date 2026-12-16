// Rules for the sportsbook-line record (scripts/book_record.mjs). Pure functions, also used by the self-test.
// A saved row = [game id, player, stat, line, book's chance of the OVER (its cut removed), over price, under price (decimal), model's chance of the OVER or null].
// A graded row has one more value at the end: what he really got (null = did not play = void).
import { modelAt } from './kalshi_combo_lib.mjs';
export const COLS = ['game id', 'player', 'stat', 'line', "book's chance of the over", 'over price', 'under price', "model's chance of the over (null = no model row)", 'got (null = did not play)'];
// FROZEN forward tests (set Dec 16 before any graded day; a new number = a new id). Each is a paper bet of 1 unit at the sportsbook's real price.
//   LEAN55 = the side the book's odds lean to, when the lean is 55% or more (Salim's idea: "the side the odds lean to").
//   E5 / E10 = the side our model gives 5 / 10 points MORE chance than the book does (the model disagreeing with the book).
export const TESTS = [{ id: 'LEAN55', label: 'The side the sportsbook leans to (55%+ lean)' }, { id: 'E5', label: 'Model is 5+ points more sure than the sportsbook' }, { id: 'E10', label: 'Model is 10+ points more sure than the sportsbook' }];
export const NEED = { legs: 300, days: 10, t: 2 };
const r3 = x => +x.toFixed(3), r4 = x => +x.toFixed(4);
// Today's rows from the saved book lines + the model. A game that has started keeps the rows saved before its tip (never refreshed).
export function snapshot(book, prob, prevRows = [], now = Date.now()) { const rows = [], pg = {}, pl = {};
  for (const g of (prob && prob.date === book.date && prob.games) || []) { pg[g.id] = g; for (const t of g.teams || []) for (const q of t.players || []) pl[g.id + '|' + q.name] = q; }
  for (const id of Object.keys(book.games || {})) { const started = pg[id] ? Date.parse(pg[id].time) <= now : true, old = prevRows.filter(r => r[0] === id);
    if (started && old.length) { rows.push(...old); continue; }
    for (const [name, st] of Object.entries(book.games[id].players || {})) for (const [k, v] of Object.entries(st)) { const q = pl[id + '|' + name], lines = !started && q && q.st && q.st[k] && q.st[k].lines;
      const m = lines ? modelAt(lines, Math.floor(v[0]) + 1) : null; rows.push([id, name, k, v[0], v[1], v[2], v[3], m == null ? null : r3(m)]); } }
  return rows; }
// Grade rows from the box scores. byGame = Map(game id -> Map(player -> tracker row)).
export function gradeRows(rows, byGame) { return rows.map(r => { const b = byGame.get(r[0]) && byGame.get(r[0]).get(r[1]); const got = !b ? null : r[2] === 'pra' ? b.pts + b.reb + b.ast : b[r[2]]; return [...r.slice(0, 8), got == null ? null : got]; }); }
// One paper bet per row and test: which side, at what price, did it win. Returns null when the test does not fire on this row.
export function betFor(id, r) { const [, , , line, pO, oP, uP, m, got] = r; if (got == null || got === line) return null; const over = got > line;
  let side = null; if (id === 'LEAN55') side = pO >= 0.55 ? 'over' : pO <= 0.45 ? 'under' : null;
  else { if (m == null) return null; const need = id === 'E10' ? 0.10 : 0.05; side = m - pO >= need ? 'over' : pO - m >= need ? 'under' : null; }
  if (!side) return null; const win = (side === 'over') === over; return { side, win: win ? 1 : 0, pnl: win ? (side === 'over' ? oP : uP) - 1 : -1, ctl: !win ? (side === 'over' ? uP : oP) - 1 : -1 }; }
// The whole record from every graded day. days = [{ date, rows }] (graded rows).
export function buildRecord(days) { days = [...days].sort((a, b) => a.date < b.date ? -1 : 1); const all = days.flatMap(d => d.rows.filter(r => r[8] != null && r[8] !== r[3]).map(r => ({ d: d.date, r })));
  const lean = { n: 0, hit: 0, said: 0, pnl: 0 }, BK = [[0.5, 0.53], [0.53, 0.56], [0.56, 0.6], [0.6, 1.01]].map(([a, b]) => ({ from: a, to: Math.min(1, b), n: 0, hit: 0, said: 0 })), stats = {}, mod = { n: 0, bBook: 0, bModel: 0, agree: { n: 0, hit: 0 }, differ: { n: 0, modelRight: 0 } };
  for (const { r } of all) { const [, , k, line, pO, oP, uP, m, got] = r, over = got > line ? 1 : 0, lo = pO >= 0.5, ps = lo ? pO : 1 - pO, hit = lo === !!over ? 1 : 0;
    lean.n++; lean.hit += hit; lean.said += ps; lean.pnl += hit ? (lo ? oP : uP) - 1 : -1; const b = BK.find(x => ps >= x.from && ps < (x.to === 1 ? 1.01 : x.to)); if (b) { b.n++; b.hit += hit; b.said += ps; }
    const s = stats[k] = stats[k] || { n: 0, hit: 0, over: 0 }; s.n++; s.hit += hit; s.over += over;
    if (m != null) { mod.n++; mod.bBook += (pO - over) ** 2; mod.bModel += (m - over) ** 2; if ((m >= 0.5) === lo) { mod.agree.n++; mod.agree.hit += hit; } else { mod.differ.n++; mod.differ.modelRight += 1 - hit; } } }
  const tests = TESTS.map(T => { const bets = []; for (const x of all) { const b = betFor(T.id, x.r); if (b) bets.push({ ...b, d: x.d, c: x.d + '|' + x.r[0] + '|' + x.r[1] }); }
    const n = bets.length, dl = [...new Set(bets.map(b => b.d))], sum = a => a.reduce((s, v) => s + v, 0), roi = n ? sum(bets.map(b => b.pnl)) / n : null, ctl = n ? sum(bets.map(b => b.ctl)) / n : null;
    const halfDay = dl[Math.floor(dl.length / 2)], h1 = bets.filter(b => b.d < halfDay), h2 = bets.filter(b => b.d >= halfDay), hr = h => h.length ? r4(sum(h.map(b => b.pnl)) / h.length) : null;
    // luck check: one player's lines in one game move together (points and PRA), so the unit is the player-game, not the leg
    const cl = {}; for (const b of bets) cl[b.c] = (cl[b.c] || 0) + b.pnl; const cv = Object.values(cl), cm = cv.length ? sum(cv) / cv.length : 0, sd = cv.length > 1 ? Math.sqrt(sum(cv.map(v => (v - cm) ** 2)) / (cv.length - 1)) : 0, t = sd > 1e-9 ? cm / (sd / Math.sqrt(cv.length)) : 0;
    const enough = n >= NEED.legs && dl.length >= NEED.days, status = enough && roi > 0 && h1.length && h2.length && hr(h1) > 0 && hr(h2) > 0 && roi > ctl && t >= NEED.t ? 'proven' : enough && roi < 0 && t <= -NEED.t ? 'dropped' : 'testing';
    return { id: T.id, label: T.label, n, days: dl.length, won: n ? r3(sum(bets.map(b => b.win)) / n) : null, roi: roi == null ? null : r4(roi), half: [hr(h1), hr(h2)], ctl: ctl == null ? null : r4(ctl), t: +t.toFixed(2), status }; });
  const last = days.length ? days[days.length - 1] : null, lr = last ? last.rows.filter(r => r[8] != null && r[8] !== r[3]) : [];
  return { days: days.length, from: days.length ? days[0].date : null, to: last ? last.date : null, legs: lean.n, voids: days.reduce((s, d) => s + d.rows.filter(r => r[8] == null).length, 0),
    lean: { n: lean.n, hit: lean.hit, rate: lean.n ? r3(lean.hit / lean.n) : null, said: lean.n ? r3(lean.said / lean.n) : null, back: lean.n ? r3(1 + lean.pnl / lean.n) : null, buckets: BK.map(b => ({ from: b.from, to: b.to, n: b.n, hit: b.hit, said: b.n ? r3(b.said / b.n) : null })) },
    stats: Object.fromEntries(Object.entries(stats).map(([k, s]) => [k, { n: s.n, leanHit: s.hit, overs: s.over }])),
    model: { n: mod.n, errBook: mod.n ? r4(mod.bBook / mod.n) : null, errModel: mod.n ? r4(mod.bModel / mod.n) : null, agree: mod.agree, differ: mod.differ },
    tests, need: NEED, lastDay: last ? { date: last.date, n: lr.length, leanHit: lr.filter(r => (r[4] >= 0.5) === (r[8] > r[3])).length } : null }; }
