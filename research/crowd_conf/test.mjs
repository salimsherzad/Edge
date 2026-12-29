// CROWD CONDITIONS SCOREBOARD (Ultron (Fable), Dec 29). Rule, bar and dates are fixed in scripts/crowd_conf_lib.mjs (read its header).
//  PAST=1 node research/crowd_conf/test.mjs <data from START=2023-05-20>   -> writes the frozen "past" block (run ONCE, Dec 29)
//  node research/crowd_conf/test.mjs [data]                                -> nightly: keeps the past block as it is, replays the
//      months since Jun 2 2026 (shown only) and grades the NEW trades (flip on / after Dec 30 2026) -> data/crowd_conf.json
// Reads public candles only. Changes nothing in the robot.
import fs from 'fs'; import vm from 'node:vm'; import * as X from '../../scripts/crowd_conf_lib.mjs';
const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL('../../engine.js', import.meta.url), 'utf8'), ctx); const E = ctx.window.E;
const IN = process.argv[2] || '/tmp/crowd_conf_data.json', OUT = new URL('../../data/crowd_conf.json', import.meta.url);
const D = X.prepare(E, JSON.parse(fs.readFileSync(IN, 'utf8'))), T = X.replay(D);
let prev = null; try { prev = JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch { }
let past = prev && prev.past;
if (process.env.PAST === '1') { if (past && process.env.FORCE !== '1') throw new Error('the past block is frozen (already written ' + prev.pastRun + ')'); past = X.pastBlock(T); }
if (!past) throw new Error('no past block yet: run once with PAST=1 on the full data');
const day = t => new Date(t * 1000).toISOString().slice(0, 10), seen = X.splitBlock(T, X.UNSEEN[1], X.FRESH_FROM), fresh = X.splitBlock(T, X.FRESH_FROM, null);
const rows = past.rows.map(r => ({ id: r.id, label: X.label(r.id), past: r, seen: seen.rows[r.id], fresh: fresh.rows[r.id], status: X.status(r, fresh.rows[r.id]) }));
const passed = rows.filter(r => r.past.pass), conf = rows.filter(r => r.status === 'confirmed'), last = T.filter(x => x.t >= Date.parse(X.FRESH_FROM + 'T00:00:00Z') / 1000).slice(-12).map(x => ({ t: new Date(x.t * 1000).toISOString().slice(0, 16) + 'Z', side: x.d > 0 ? 'LONG' : 'SHORT', pnl: Math.round(x.pnl), how: x.how, on: Object.keys(x.g).filter(k => x.g[k]) }));
const verdict = conf.length ? `${conf.length} condition${conf.length > 1 ? 's' : ''} confirmed on new trades: ${conf.map(r => r.label).join('; ')}. A lead for the full team test, not a switch.`
  : passed.length ? `${passed.length} of ${rows.length} filters passed the past test and ${passed.length > 1 ? 'are' : 'is'} now counted on new trades (${X.BAR.freshN} needed each). Nothing is proven yet.`
  : `NO EDGE: none of the ${rows.length} filters turns the Crowd signal into a winner on the ${past.all.n} older trades. Every new trade is still counted.`;
const out = { updated: new Date().toISOString(), mode: 'paper', pastRun: process.env.PAST === '1' ? new Date().toISOString() : prev.pastRun, cost: X.COST, bar: X.BAR, freshFrom: X.FRESH_FROM, dataTo: day(D.c15.at(-1).t + 900),
  verdict, passedPast: passed.map(r => r.id), confirmed: conf.map(r => r.id), past: { from: past.from, to: past.to, all: past.all, allPeriods: past.allPeriods, rows: past.rows }, seen: { from: seen.from, to: seen.to, all: seen.all }, fresh: { from: fresh.from, all: fresh.all, last }, rows,
  source: 'Coinbase BTC-USD 15-minute and 1-hour candles, Hyperliquid hourly funding (public).', limits: 'The replay is the robot\'s rule on candles; the robot\'s own fills differ by a few dollars. 24 filters were tried at once, so one can pass the past test by luck: the new-trades count is the real check.' };
fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log('trades', T.length, '| past all', JSON.stringify(past.all), past.allPeriods.join(' / '), '| seen', JSON.stringify(seen.all), '| fresh', JSON.stringify(fresh.all));
for (const r of rows) console.log((r.past.pass ? 'PASS ' : '     ') + r.id.padEnd(8), 'n', String(r.past.n).padStart(4), '$/t', String(r.past.per).padStart(5), 'other', String(r.past.otherPer).padStart(5), 'pos', r.past.posPeriods, 'better', r.past.betterPeriods, 'rnd', r.past.beatsRandom, '|', r.past.periods.join(' / '), '| seen', r.seen.n, r.seen.per, '| fresh', r.fresh.n, r.fresh.per, r.status);
console.log(verdict);
