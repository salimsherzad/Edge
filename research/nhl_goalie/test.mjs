// NHL GOALIE SAVES: THE PAST TEST (v13.41, Dec 27, Fable builder). node research/nhl_goalie/test.mjs -> data/sports/nhl_goalie_test.json
// Does the model (scripts/nhl_goalie_lib.mjs) say better chances for a starting goalie's saves targets than counting his last 10
// starts, on games it never saw? Walk-forward: the games of 2025-26 and 2026-27 are cut into 6 blocks by date; for each block the model
// learns ONLY from games before the block's first day (2023-24 onward), then says its chances for the block. Every start by a goalie
// with 5+ earlier starts, targets 20+ / 23+ / 25+ / 27+ / 30+ saves.
// THE RULE, fixed Dec 27 BEFORE the first run (the NHL skater model's rule; do not change it after seeing results):
//   1. error (average squared miss) lower than the last-10 count AND the last-40 count in all 6 blocks;
//   2. best 10 chances a day: hit rate above the counting rule's best 10 in at least 5 of 6 blocks and overall;
//   3. honest percentages: over all blocks, every 10-point band with 500+ legs is within 3 points of what it said.
// A pass means "the chances are better than counting", a HIT-RATE result. It says nothing about beating a price.
// HONEST HISTORY: the FIRST version (Dec 27) FAILED part 3: it learned an absolute saves level from older seasons, and saves per start
// fell every season (26.7 -> 24.9 -> 24.4 -> 23.9), so 5 bands said 4-5 points too much (error 0.20637, best 10 a day 79.2% vs 72.0%:
// parts 1 and 2 were 6 of 6). The SECOND version (this one) takes the league's saves level of the season being played as given instead
// of learning it; nothing else changed. It was written after seeing the first result, so it is a second try: the new-days record
// (scripts/nhl_goalie.mjs BAR) is the real test. No third version on this data.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../../scripts/lib.mjs';
import { readBox } from '../../scripts/nhl_box.mjs';
import { score, bands } from '../../scripts/nhl_prob_lib.mjs';
import * as L from '../../scripts/nhl_goalie_lib.mjs';
export const BLOCKS = 6, TOP = 10, TEST_FROM_SEASON = 2026;
export const FIRST_TRY = { ran: '2026-12-27', passed: false, why: 'learned an absolute saves level from older seasons while saves per start kept falling: 5 bands said 4-5 points too much', err: 0.20637, best: 0.7921, bestCount: 0.72, errBlocks: 6, bestBlocks: 6, bandsOff: 5 };
export function runTest(B) { const games = Object.entries(B.games).map(([id, g]) => ({ id, ...g })).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : a.id < b.id ? -1 : 1)), seasonOf = new Map(games.map(g => [g.id, g.s]));
  const { rows } = L.buildRows(games), days = [...new Set(rows.filter(r => seasonOf.get(r.gid) >= TEST_FROM_SEASON).map(r => r.d))].sort(), per = Math.ceil(days.length / BLOCKS), blocks = [], all = []; let se = 0, ae = 0, ne = 0;
  for (let b = 0; b < BLOCKS; b++) { const ds = days.slice(b * per, (b + 1) * per); if (!ds.length) continue; const from = ds[0], to = ds[ds.length - 1], train = rows.filter(r => r.d < from), test = rows.filter(r => r.d >= from && r.d <= to);
    const model = L.fit(train), legs = L.legsOf(model, test), sc = score(legs, TOP); for (const l of legs) all.push(l); for (const r of test) { const m = L.expected(model, r); se += m - r.y; ae += Math.abs(m - r.y); ne++; }
    blocks.push({ from, to, learnedFrom: train.length, starts: test.length, legs: sc.n, err: +sc.errM.toFixed(5), errCount10: +sc.errC.toFixed(5), errCount40: +sc.errL.toFixed(5), best: +sc.topM.toFixed(4), bestCount: +sc.topC.toFixed(4), bestLegs: sc.topN, daysBetter: sc.daysBetter, daysWorse: sc.daysWorse }); }
  const tot = score(all, TOP), bd = bands(all), byLine = {};
  for (const t of L.LINES) { const a = all.filter(l => l.t === t), s = score(a, 2); byLine[t] = { legs: a.length, happens: +s.base.toFixed(3), err: +s.errM.toFixed(5), errCount10: +s.errC.toFixed(5), errCount40: +s.errL.toFixed(5), bands: bands(a) }; }
  const r1 = blocks.filter(b => b.err < b.errCount10 && b.err < b.errCount40).length, r2 = blocks.filter(b => b.best > b.bestCount).length, off = bd.filter(b => b.n >= 500 && Math.abs(b.said - b.hit) > 0.03);
  const rule = { errBlocks: r1, bestBlocks: r2, bestOverall: tot.topM > tot.topC, bandsOff: off.map(b => b.band), of: blocks.length };
  const passed = r1 === blocks.length && r2 >= blocks.length - 1 && rule.bestOverall && off.length === 0;
  return { passed, rule, games: games.length, from: games[0].d, to: games[games.length - 1].d, testFrom: days[0], testTo: days[days.length - 1], testDays: days.length, starts: ne, legs: tot.n, savesOff: +(ae / ne).toFixed(2), savesBias: +(se / ne).toFixed(2),
    err: +tot.errM.toFixed(5), errCount10: +tot.errC.toFixed(5), errCount40: +tot.errL.toFixed(5), best: +tot.topM.toFixed(4), bestCount: +tot.topC.toFixed(4), bestLegs: tot.topN, daysBetter: tot.daysBetter, daysWorse: tot.daysWorse, blocks, bands: bd, byLine }; }
if (process.argv[1] && process.argv[1].endsWith('test.mjs')) { const t0 = Date.now(), R = runTest(readBox());
  R.firstTry = FIRST_TRY;
  const out = { updated: new Date().toISOString(), note: 'Walk-forward past test of the NHL goalie-saves model: 6 blocks, the model learns only from games before each block. Rule fixed before the first run. Hit rates only, no price. The chance is "if he starts".', ...R };
  fs.writeFileSync(path.join(ROOT, 'data/sports/nhl_goalie_test.json'), JSON.stringify(out));
  fs.writeFileSync(path.join(ROOT, 'research/nhl_goalie/results.json'), JSON.stringify(out, null, 1));
  console.log(JSON.stringify({ ...R, byLine: undefined, bands: undefined }, null, 1)); console.log(R.bands.map(b => `${b.band} n ${b.n} said ${b.said} hit ${b.hit}`).join('\n'));
  for (const [k, v] of Object.entries(R.byLine)) console.log(k, v.legs, 'happens', v.happens, 'err', v.err, 'count10', v.errCount10, 'count40', v.errCount40);
  console.log('PASSED:', R.passed, '·', ((Date.now() - t0) / 1000).toFixed(0) + ' s'); }
