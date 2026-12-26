// PLAYER MODEL: WHERE IT STANDS IN ITS TESTS (v13.31, Dec 26, Fable builder T1).
// The engine (scripts/prob_engine.mjs) has graded itself on new days since Dec 11 against a FIXED bar (set Dec 11, not changed here):
//   10+ graded days, 150+ legs, its best 20 picks a day at least 3 points ahead of the counting rule's best 20 ("reached the target in 7 of
//   his last 10"), and ahead in BOTH halves of the days.
// This file only READS that record and says, in plain words and with a luck check, where the engine stands:
//   TEST 1 = that bar (model vs the simple counting rule).   TEST 2 = scripts/board_check.mjs (model vs Claude's own chance on the real
//   board's picks; that one hands the ranking of "Best overs" and the tickets to the model by itself when it passes).
// No chance, pick, ticket or bet changes here. Passing TEST 1 is a hit-rate result, not money: the price tests are separate and none has passed.
export const BAR = { days: 10, legs: 150, lead: 0.03 };
const r3 = v => Math.round(v * 1000) / 1000;
// the Dec 11 bar on a list of graded days: rows = [{ d, model: [n, hits], board: [n, hits] }] oldest first
export function barOn(rows) { const s = a => a.reduce((t, x) => [t[0] + x.model[0], t[1] + x.model[1], t[2] + x.board[0], t[3] + x.board[1]], [0, 0, 0, 0]);
  const gap = a => { const t = s(a); return t[0] && t[2] ? t[1] / t[0] - t[3] / t[2] : 0; }, all = s(rows), half = rows.length >> 1;
  return rows.length >= BAR.days && all[0] >= BAR.legs && gap(rows) >= BAR.lead && gap(rows.slice(0, half)) > 0 && gap(rows.slice(half)) > 0; }
// luck check: every day both lists hold the same number of legs, so the day's score is (model hits - counting-rule hits). If the model
// were no better, each day's score would be as likely plus as minus: flip the signs every possible way (exact up to 16 days, 20,000
// random flips above) and count how often chance alone does as well as the real total.
export function luck(rows, rnd = Math.random) { const d = rows.map(x => x.model[1] - x.board[1]).filter(v => v !== 0), tot = d.reduce((a, v) => a + v, 0); if (!d.length) return { p: 1, exact: true };
  let ge = 0, n = 0; if (d.length <= 16) { n = 1 << d.length; for (let m = 0; m < n; m++) { let t = 0; for (let i = 0; i < d.length; i++) t += (m >> i) & 1 ? d[i] : -d[i]; if (t >= tot) ge++; } return { p: r3(ge / n), exact: true }; }
  n = 20000; for (let j = 0; j < n; j++) { let t = 0; for (const v of d) t += rnd() < 0.5 ? v : -v; if (t >= tot) ge++; } return { p: r3((ge + 1) / (n + 1)), exact: false }; }
// done = prob_ledger.json 'done' ({ date: { model: [n, hits], board: [n, hits] } })
export function stageOf(done) { const rows = Object.keys(done || {}).sort().map(d => ({ d, model: done[d].model || [0, 0], board: done[d].board || [0, 0] })).filter(x => x.model[0] > 0 && x.board[0] > 0);
  const m = rows.reduce((a, x) => [a[0] + x.model[0], a[1] + x.model[1]], [0, 0]), b = rows.reduce((a, x) => [a[0] + x.board[0], a[1] + x.board[1]], [0, 0]);
  // day by day: after which graded day was the bar first met, and on how many later days was it not met
  let first = null, off = 0, since = 0; for (let i = 1; i <= rows.length; i++) { const ok = barOn(rows.slice(0, i)); if (ok && !first) first = rows[i - 1].d; else if (first) { since++; if (!ok) off++; } }
  const now = barOn(rows), lk = luck(rows), ahead = rows.filter(x => x.model[1] > x.board[1]).length, behind = rows.filter(x => x.model[1] < x.board[1]).length;
  const state = !rows.length ? 'none' : now ? 'passed' : first ? 'fell' : rows.length < BAR.days ? 'early' : 'behind';
  const pc = v => (100 * v).toFixed(1) + '%', mr = m[0] ? m[1] / m[0] : 0, br = b[0] ? b[1] / b[0] : 0;
  const words = state === 'none' ? 'No graded days yet.'
    : state === 'early' ? `Test 1 is running: ${rows.length} of ${BAR.days} new days graded.`
    : state === 'behind' ? `Test 1 not passed: the model's best picks hit ${pc(mr)}, the counting rule's ${pc(br)} on ${rows.length} new days (it must be 3 points ahead, and ahead in both halves).`
    : state === 'fell' ? `Test 1 was passed on ${first} but is NOT passed right now: model ${pc(mr)}, counting rule ${pc(br)} on ${rows.length} new days. It counts again only when the same rule holds again.`
    : `Test 1 PASSED: on ${rows.length} new days the model's best picks hit ${pc(mr)}, the counting rule's ${pc(br)}. Better on ${ahead} days, worse on ${behind}, same on ${rows.length - ahead - behind}. Chance of a lead this big by luck: about ${lk.p < 0.01 ? 'less than 1' : Math.round(lk.p * 100)} in 100.`;
  return { state, passed: now, first, since, off, days: rows.length, model: m, board: b, lead: r3(mr - br), ahead, behind, same: rows.length - ahead - behind, luck: lk.p, luckExact: lk.exact, bar: BAR, words,
    means: 'A hit-rate result, not money: the model picks which lines are likely better than counting his last 10 games. Whether a price pays is a separate test (none has passed).' }; }
