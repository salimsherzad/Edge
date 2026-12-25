// REST ON PLAYER LINES, past test (Dec 25, Fable builder, T2 / T7).
// Question: every test so far paid Kalshi's ASK on NBA player lines and lost about the gap + the fee (price study: $1 on YES at the ask brings
// back $0.92, the price itself is fair). An order that WAITS at the bid pays no gap and no fee on these series (fee type "quadratic": takers
// only). Does a waiting order on a player line make money, or is it filled only when the news has turned against it?
// RULES, ALL FIXED BEFORE THE FIRST RESULT WAS SEEN (a new number = a new test):
//  - Order moment: the full hour at or before 6 hours before tip-off (Kalshi's hourly candle close = the real best bid / ask then).
//  - Lines used: listed an hour or more before that, bid >= 1c, ask <= 99c, gap between bid and ask at most 5c.
//  - Two paper orders per line, 1 contract each: buy NO at the best NO bid (= 1 - YES ask), buy YES at the best YES bid. Both wait until
//    the last full hour before tip-off, then are cancelled. Nothing is ever chased.
//  - STRICT fill (the record): the market went THROUGH our price before the game (a trade past it, or the other side's best price reached
//    it), so everyone waiting at our price was filled whatever their place in line. EASY fill (shown next to it): any trade AT our price.
//  - Filled = held to the end, paid Kalshi's own settlement (a player who did not play settles at Kalshi's "fair price": counted as paid).
//    Not filled = no bet. No fee for a waiting order. Control: PAYING the ask on the same lines at the same moment, fee rounded up.
//  - Cells: side x price paid (1-10c, 10-25c, 25-50c, 50-75c, 75-90c, 90-99c) = 12. Six equal periods by game day.
//  - A cell is a LEAD only with 500+ strict fills, +1.0c or more per filled contract, up in 5+ of 6 periods, t >= 3 by game day (12 cells
//    are looked at, so 2 is not enough) and the easy-fill result above zero too. A LEAD earns a frozen forward paper test, never a bet.
// Run: node research/kalshi_rest_props/fetch.mjs && node research/kalshi_rest_props/test.mjs
import fs from 'fs'; import { fileURLToPath } from 'url'; import path from 'path';
import { restCells, BANDS, BAR, MAX_SPREAD } from '../../scripts/rest_props_lib.mjs';
import { loadDays, LEAD_H } from './fetch.mjs';
const DIR = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(DIR, '..', '..');
const rows = loadDays().map(r => ({ s: r[0], d: r[1], a0: r[3], b0: r[4], hiP: r[5], hiB: r[6], loP: r[7], loA: r[8], vol: r[9], aC: r[10], bC: r[11], val: r[12] }));
const out = restCells(rows);
out.updated = new Date().toISOString(); out.src = 'Kalshi public data: every settled NBA player line (points, rebounds, assists, threes, PRA) with hourly bid / ask / trade candles';
out.rule = { leadHours: LEAD_H, maxSpread: MAX_SPREAD, bands: BANDS, bar: BAR };
fs.writeFileSync(path.join(DIR, 'results.json'), JSON.stringify(out, null, 1));
fs.writeFileSync(path.join(ROOT, 'data', 'sports', 'rest_props_test.json'), JSON.stringify(out));
const c = v => v == null ? '  n/a' : ((v >= 0 ? '+' : '') + (v * 100).toFixed(2) + 'c').padStart(7);
console.log(`${out.from} - ${out.to}, ${out.days} game days, ${out.lines} lines used of ${out.seen}`);
console.log('side band      orders  fills fill%  won%  paid   ev/fill  easy    taker   unfilled  periods  t     verdict');
for (const r of out.cells) console.log(`${r.side.padEnd(4)} ${r.band.padEnd(8)} ${String(r.orders).padStart(6)} ${String(r.n).padStart(6)} ${(r.fill * 100).toFixed(0).padStart(4)}% ${(r.won * 100).toFixed(1).padStart(5)} ${(r.price * 100).toFixed(1).padStart(5)} ${c(r.ev)} ${c(r.easy.ev)} ${c(r.taker)} ${c(r.missed)}  ${r.periods.map(v => v > 0 ? '+' : '-').join('')} ${r.up}/6 ${String(r.t).padStart(6)}  ${r.status}`);
console.log(out.verdict);
