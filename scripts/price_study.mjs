// KALSHI PRICE STUDY (v12.63, Dec 17; targets T2 / T7). Runs by itself in the sports robot, right after scripts/prob_tickets.mjs.
// Why: the model's legs hit as often as it says, but that is not money. Money exists only where Kalshi's PRICE is wrong. The robot has
// saved every Kalshi player line with its real ask and bid before tip-off since Dec 13 (data/sports/prob_prices/DATE.json.gz, one file
// a day, graded from the box scores). This step reads all of them on every run and keeps an honest, growing answer to:
//   1) Who is closer to what really happens, our model or Kalshi's price?
//   2) Is Kalshi's price itself fair (do 90c lines hit 90% of the time)? What did $1 on YES / on NO bring back at each price level?
//   3) Would buying the side the model likes more than the price make money, AFTER Kalshi's fee, on the YES side and on the NO side?
//      Four FROZEN paper tests (price_study_lib.mjs TESTS). Days up to Dec 16 were seen before the rules were written, so a test is
//      PROVEN only on days from Dec 17 on: 300+ bets on 10+ of those days, profit in both halves, ahead of the other side of the same
//      lines, luck check t >= 2 counted by player-day. A clear loser is DROPPED. Until then: IN TEST, no reason to bet. Paper only.
// Nothing here changes the board, the tickets or the combos (shadow). When a test is PROVEN the ticket robot may use it (a later, tested step).
// Run: node scripts/price_study.mjs   Output: data/sports/price_study.json (app: Sports > NBA > Kalshi safest combos > "Is Kalshi's price right?")
import fs from 'node:fs'; import zlib from 'node:zlib';
import { buildStudy } from './price_study_lib.mjs';
const DIR = process.env.PRICE_DIR || 'data/sports/prob_prices', OUT = process.env.PRICE_OUT || 'data/sports/price_study.json';
const days = [];
for (const f of (fs.existsSync(DIR) ? fs.readdirSync(DIR) : []).filter(x => /^\d{4}-\d\d-\d\d\.json\.gz$/.test(x)).sort()) {
  try { const j = JSON.parse(zlib.gunzipSync(fs.readFileSync(`${DIR}/${f}`))); if (Array.isArray(j.legs)) days.push({ date: j.date || f.slice(0, 10), rows: j.legs }); } catch (e) { console.log('price study: unreadable', f, e.message); } }
const S = buildStudy(days);
fs.writeFileSync(OUT, JSON.stringify({ updated: new Date().toISOString(), mode: 'paper', src: 'Kalshi NBA player lines (real ask and bid saved before the first tip-off), graded from the box scores', ...S,
  note: 'Every Kalshi player line saved before tip-off is checked against the box score. "Back" = what $1 brought back on average after Kalshi\'s fee. A player who did not play is a void (Kalshi refunds at a fair price). The four tests have fixed rules; days before ' + S.freshFrom + ' were seen before the rules were written and cannot prove anything.' }));
console.log('price study:', S.days, 'days,', S.lines, 'lines,', S.voids, 'voids | error model', S.who.errModel, 'price', S.who.errPrice, '| tests', S.tests.map(t => `${t.id} ${t.all.n} bets back ${t.all.roi == null ? '-' : (1 + t.all.roi).toFixed(3)} (fresh ${t.fresh.n}) ${t.status}`).join(', '));
