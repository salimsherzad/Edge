// Rules for the Kalshi price study (scripts/price_study.mjs). Pure functions, also used by the self-test.
// A graded row (data/sports/prob_prices/DATE.json.gz, written by scripts/prob_tickets.mjs) =
//   [player, stat, line ("line or more"), model chance of YES, Kalshi YES ask, Kalshi YES bid or null, what he got (null = did not play)].
// Kalshi's own rule (read from its market text, Dec 17): a player who is inactive or never takes the court settles "to a fair price",
// about a refund -> a row with no result is a VOID, never a win or a loss.
// Buying YES costs the ask; buying NO costs (1 - bid). Kalshi's fee 0.07 x price x (1 - price) is added to both. $1 paper bet each.
export const fee = p => 0.07 * p * (1 - p);
// FROZEN forward tests (set Dec 17; a new number = a new id). "Edge" = the model's chance of that side minus what the side costs, fee included.
//   Y5 / Y10 = buy YES when the model is 5 / 10+ points above the full YES cost.   N5 / N10 = the same for NO.
// The control of every bet is the OTHER side of the same line at its real price.
export const TESTS = [
  { id: 'Y5', side: 'yes', need: 0.05, label: 'Buy YES: model 5+ points above the price' },
  { id: 'Y10', side: 'yes', need: 0.10, label: 'Buy YES: model 10+ points above the price' },
  { id: 'N5', side: 'no', need: 0.05, label: 'Buy NO: model 5+ points below the price' },
  { id: 'N10', side: 'no', need: 0.10, label: 'Buy NO: model 10+ points below the price' }];
// Days up to Dec 16 were already looked at (the YES gap table in prob_tickets.json) before these rules were written, so they can never
// prove anything: a test is PROVEN only on days from FRESH_FROM on.
export const FRESH_FROM = '2026-12-17';
export const NEED = { bets: 300, days: 10, t: 2 };
export const PRICE_BANDS = [[0, 0.10], [0.10, 0.25], [0.25, 0.50], [0.50, 0.75], [0.75, 0.90], [0.90, 1.01]];
const r3 = x => +x.toFixed(3), r4 = x => +x.toFixed(4), sum = a => a.reduce((s, v) => s + v, 0);
// Both sides of one graded row: cost with fee, the model's edge, and what $1 on it made. null = cannot be bought (no price) or void.
export function sides(r) { const [, , line, m, ask, bid, got] = r; if (got == null || !(m >= 0 && m <= 1)) return null; const hit = got >= line ? 1 : 0, o = { hit, yes: null, no: null };
  if (ask > 0 && ask < 1) { const c = ask + fee(ask); o.yes = { cost: c, edge: m - c, win: hit, pnl: hit ? 1 / c - 1 : -1 }; }
  if (bid > 0 && bid < 1) { const p = 1 - bid, c = p + fee(p); o.no = { cost: c, edge: 1 - m - c, win: 1 - hit, pnl: hit ? -1 : 1 / c - 1 }; }
  return o; }
// One paper bet per row and test, or null when the test does not fire. ctl = the other side of the same line (null when it has no price).
export function betFor(T, r) { const s = sides(r); if (!s) return null; const a = s[T.side], b = s[T.side === 'yes' ? 'no' : 'yes']; if (!a || !(a.edge >= T.need - 1e-9)) return null;
  return { win: a.win, pnl: a.pnl, cost: a.cost, ctl: b ? b.pnl : null }; }
function tally(bets) { const n = bets.length, dl = [...new Set(bets.map(b => b.d))].sort(), roi = n ? sum(bets.map(b => b.pnl)) / n : null, cb = bets.filter(b => b.ctl != null), ctl = cb.length ? sum(cb.map(b => b.ctl)) / cb.length : null;
  const mid = dl[Math.floor(dl.length / 2)], h1 = bets.filter(b => b.d < mid), h2 = bets.filter(b => b.d >= mid), hr = h => h.length ? r4(sum(h.map(b => b.pnl)) / h.length) : null;
  // luck check: one player's lines in one game move together (10+ / 15+ / 20+ points, PRA), so the unit is the player-day, not the line
  const cl = {}; for (const b of bets) cl[b.c] = (cl[b.c] || 0) + b.pnl; const cv = Object.values(cl), cm = cv.length ? sum(cv) / cv.length : 0, sd = cv.length > 1 ? Math.sqrt(sum(cv.map(v => (v - cm) ** 2)) / (cv.length - 1)) : 0, t = sd > 1e-9 ? cm / (sd / Math.sqrt(cv.length)) : 0;
  return { n, days: dl.length, players: cv.length, won: n ? r3(sum(bets.map(b => b.win)) / n) : null, paid: n ? r3(sum(bets.map(b => b.cost)) / n) : null, roi: roi == null ? null : r4(roi), half: dl.length > 1 ? [hr(h1), hr(h2)] : [null, hr(h2)], ctl: ctl == null ? null : r4(ctl), t: +t.toFixed(2) }; }
// The whole study from every graded day. days = [{ date, rows }].
export function buildStudy(days, freshFrom = FRESH_FROM) { days = [...days].sort((a, b) => a.date < b.date ? -1 : 1);
  const all = []; let voids = 0; for (const d of days) for (const r of d.rows) { const s = sides(r); if (!s) { voids++; continue; } all.push({ d: d.date, r, s }); }
  const tests = TESTS.map(T => { const bets = []; for (const x of all) { const b = betFor(T, x.r); if (b) bets.push({ ...b, d: x.d, c: x.d + '|' + x.r[0] }); }
    const A = tally(bets), F = tally(bets.filter(b => b.d >= freshFrom)), enough = F.n >= NEED.bets && F.days >= NEED.days;
    const status = enough && F.roi > 0 && F.half[0] > 0 && F.half[1] > 0 && (F.ctl == null || F.roi > F.ctl) && F.t >= NEED.t ? 'proven' : enough && F.roi < 0 && F.t <= -NEED.t ? 'dropped' : 'testing';
    return { id: T.id, side: T.side, label: T.label, all: A, fresh: F, status }; });
  // Who is closer to what happened: the model or Kalshi's price (middle of bid and ask)? Squared error, lower = better.
  const both = all.filter(x => x.r[4] > 0 && x.r[5] > 0), err = (xs, f) => xs.length ? r4(sum(xs.map(x => (f(x) - x.s.hit) ** 2)) / xs.length) : null, mid = x => (x.r[4] + x.r[5]) / 2;
  const far = both.filter(x => Math.abs(x.r[3] - mid(x)) >= 0.10), modelRight = far.filter(x => (x.r[3] > mid(x)) === !!x.s.hit).length;
  const dayErr = [...new Set(both.map(x => x.d))].map(d => { const xs = both.filter(x => x.d === d); return { date: d, n: xs.length, model: err(xs, x => x.r[3]), price: err(xs, mid) }; });
  // Is Kalshi's price itself fair? By YES price: how often YES really hit, and what $1 on YES / on NO brought back.
  const bands = PRICE_BANDS.map(([a, b]) => { const xs = all.filter(x => x.r[4] >= a && x.r[4] < b), y = xs.filter(x => x.s.yes), n = xs.filter(x => x.s.no);
    return { from: a, to: Math.min(1, b), n: xs.length, hit: xs.length ? r3(sum(xs.map(x => x.s.hit)) / xs.length) : null, ask: xs.length ? r3(sum(xs.map(x => x.r[4])) / xs.length) : null,
      yesBack: y.length ? r3(1 + sum(y.map(x => x.s.yes.pnl)) / y.length) : null, noBack: n.length ? r3(1 + sum(n.map(x => x.s.no.pnl)) / n.length) : null }; });
  const stats = {}; for (const x of both) { const k = x.r[1], s = stats[k] = stats[k] || { n: 0, m: 0, p: 0 }; s.n++; s.m += (x.r[3] - x.s.hit) ** 2; s.p += (mid(x) - x.s.hit) ** 2; }
  const last = days.length ? days[days.length - 1].date : null, fresh = [...new Set(all.filter(x => x.d >= freshFrom).map(x => x.d))].length;
  const proven = tests.filter(t => t.status === 'proven'), lines = all.length;
  const verdict = !lines ? 'No graded prices yet.' : proven.length ? `PROVEN on fresh days: ${proven.map(t => t.label).join('; ')}.`
    : `In test: ${fresh} of ${NEED.days} fresh days. ${err(both, mid) <= err(both, x => x.r[3]) ? "So far Kalshi's price is closer to what happens than our model" : "So far our model is closer to what happens than Kalshi's price"}; no rule has earned a bet.`;
  return { days: days.length, from: days.length ? days[0].date : null, to: last, freshFrom, freshDays: fresh, lines, voids,
    who: { n: both.length, errModel: err(both, x => x.r[3]), errPrice: err(both, mid), differ: { n: far.length, modelRight }, byDay: dayErr, byStat: Object.fromEntries(Object.entries(stats).map(([k, s]) => [k, { n: s.n, model: r4(s.m / s.n), price: r4(s.p / s.n) }])) },
    bands, tests, need: NEED, verdict }; }
