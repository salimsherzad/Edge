// NFL PLAYER CHANCES: THE PAST TEST (v13.43, Dec 27, Fable builder). node research/nfl_prob/test.mjs -> data/sports/nfl_prob_test.json
// Does the model (scripts/nfl_prob_lib.mjs) say better chances than counting a player's last 10 games, on games it never saw?
// Walk-forward: the game days of the 2023 season onward are cut into 6 blocks by date; for each block the model learns ONLY from games
// before the block's first day (2021 onward), then says its chances for the block. Every quarterback / runner / catcher with 6+ earlier
// games and a real job, every target.
// THE RULE, fixed before the first run (the NHL model's rule; do not change it after seeing results):
//   1. error (average squared miss) lower than the last-10 count AND the last-16 count in all 6 blocks;
//   2. best 20 chances a game day: hit rate above the counting rule's best 20 in at least 5 of 6 blocks and overall;
//   3. honest percentages: over all blocks, every 10-point band with 500+ legs is within 3 points of what it said.
// A pass means "the chances are better than counting", a HIT-RATE result. It says nothing about beating a price.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../../scripts/lib.mjs';
import { readBox } from '../../scripts/nfl_box.mjs';
import * as L from '../../scripts/nfl_prob_lib.mjs';
export const BLOCKS = 6, TOP = 20, TEST_FROM_SEASON = 2023;
export const sortGames = B => Object.entries(B.games).map(([id, g]) => ({ id, ...g })).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : a.id < b.id ? -1 : 1));
export function runTest(B) { const games = sortGames(B), seasonOf = new Map(games.map(g => [g.id, g.s]));
  const { rows } = L.buildRows(games), days = [...new Set(rows.filter(r => seasonOf.get(r.gid) >= TEST_FROM_SEASON).map(r => r.d))].sort(), per = Math.ceil(days.length / BLOCKS), blocks = [], all = [];
  for (let b = 0; b < BLOCKS; b++) { const ds = days.slice(b * per, (b + 1) * per); if (!ds.length) continue; const from = ds[0], to = ds[ds.length - 1], train = rows.filter(r => r.d < from), test = rows.filter(r => r.d >= from && r.d <= to);
    const model = L.fit(train), legs = L.legsOf(model, test), sc = L.score(legs, TOP); for (const l of legs) all.push(l);
    blocks.push({ from, to, learnedFrom: train.length, players: test.length, legs: sc.n, err: +sc.errM.toFixed(5), errCount10: +sc.errC.toFixed(5), errCount16: +sc.errL.toFixed(5), best: +sc.topM.toFixed(4), bestCount: +sc.topC.toFixed(4), bestLegs: sc.topN, daysBetter: sc.daysBetter, daysWorse: sc.daysWorse }); }
  const tot = L.score(all, TOP), bands = L.bands(all), byLine = {}, byRole = {};
  for (const role of L.ROLES) { const a = all.filter(l => l.role === role), s = L.score(a, 5); byRole[role] = { legs: a.length, err: +s.errM.toFixed(5), errCount10: +s.errC.toFixed(5), errCount16: +s.errL.toFixed(5) };
    for (const [k, ts] of Object.entries(L.LINES[role])) for (const t of ts) { const q = a.filter(l => l.k === k && l.t === t), z = L.score(q, 5); byLine[role + ':' + k + t] = { legs: q.length, happens: +z.base.toFixed(3), err: +z.errM.toFixed(5), errCount10: +z.errC.toFixed(5), errCount16: +z.errL.toFixed(5) }; } }
  const r1 = blocks.filter(b => b.err < b.errCount10 && b.err < b.errCount16).length, r2 = blocks.filter(b => b.best > b.bestCount).length, off = bands.filter(b => b.n >= 500 && Math.abs(b.said - b.hit) > 0.03);
  const rule = { errBlocks: r1, bestBlocks: r2, bestOverall: tot.topM > tot.topC, bandsOff: off.map(b => b.band), of: blocks.length };
  const passed = r1 === blocks.length && r2 >= blocks.length - 1 && rule.bestOverall && off.length === 0;
  const by = new Map(); for (const l of all) { if (!by.has(l.day)) by.set(l.day, []); by.get(l.day).push(l); } const mix = {}; let mixN = 0; for (const a of by.values()) { if (a.length < TOP * 2) continue; for (const l of [...a].sort((x, y) => y.p - x.p).slice(0, TOP)) { mix[l.k + l.t] = (mix[l.k + l.t] || 0) + 1; mixN++; } }
  for (const k of Object.keys(mix)) mix[k] = +(mix[k] / mixN).toFixed(3);
  return { passed, rule, games: games.length, from: games[0].d, to: games[games.length - 1].d, testFrom: days[0], testTo: days[days.length - 1], testDays: days.length, legs: tot.n,
    err: +tot.errM.toFixed(5), errCount10: +tot.errC.toFixed(5), errCount16: +tot.errL.toFixed(5), best: +tot.topM.toFixed(4), bestCount: +tot.topC.toFixed(4), bestLegs: tot.topN, daysBetter: tot.daysBetter, daysWorse: tot.daysWorse, bestMix: mix, blocks, bands, byRole, byLine }; }
if (process.argv[1] && process.argv[1].endsWith('test.mjs')) { const t0 = Date.now(), R = runTest(readBox());
  const out = { updated: new Date().toISOString(), note: 'Walk-forward past test of the NFL player-chance model: 6 blocks, the model learns only from games before each block. Rule fixed before the first run. Hit rates only, no price.', ...R };
  fs.writeFileSync(path.join(ROOT, 'data/sports/nfl_prob_test.json'), JSON.stringify(out));
  fs.writeFileSync(path.join(ROOT, 'research/nfl_prob/results.json'), JSON.stringify(out, null, 1));
  console.log(JSON.stringify({ ...R, byLine: undefined, bands: undefined }, null, 1)); console.log(R.bands.map(b => `${b.band} n ${b.n} said ${b.said} hit ${b.hit}`).join('\n'));
  for (const [k, v] of Object.entries(R.byLine)) console.log(k, v.legs, 'happens', v.happens, 'err', v.err, 'count10', v.errCount10, 'count16', v.errCount16);
  console.log('PASSED:', R.passed, '·', ((Date.now() - t0) / 1000).toFixed(0) + ' s'); }
