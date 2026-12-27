// BRK LIVE CHECK (Fable, Dec 16; answers the open question on the team board: "live BRK paper +$400 vs replay NO EDGE").
// Reads the robot's live BRK paper bets (data/robot.json, read only), Kalshi's settled results + 1-minute price record and the replay's
// bets (written by brk_replay.mjs in the same nightly step), and says in plain numbers which one to believe.
// Run: node research/kalshi_lab/fetch.mjs && node research/kalshi_lab/brk_replay.mjs && node research/kalshi_lab/brk_live_check.mjs
//  -> data/brk_live_check.json (the app's BRK box) + data/brk_live_ledger.json (every live BRK bet, so none falls off the robot's short list)
import fs from 'fs'; import zlib from 'zlib'; import { check, mergeLedger } from './brk_live_lib.mjs';
const D = new URL('./data/', import.meta.url).pathname, ROOT = new URL('../../', import.meta.url).pathname;
const load = n => fs.existsSync(D + n) ? JSON.parse(fs.readFileSync(D + n)) : JSON.parse(zlib.gunzipSync(fs.readFileSync(D + n + '.gz')));
const rd = (p, d) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return d; } };
const M = load('markets.json'), C = load('candles.json'), RB = rd(D + 'brk_replay_bets.json', null);
if (!RB) { console.log('no replay bets file: run brk_replay.mjs first'); process.exit(0); }
const robot = rd(ROOT + 'data/robot.json', {}), lab = robot.kalshi && robot.kalshi.lab ? [...(robot.kalshi.lab.closed || [])] : [];
const LP = ROOT + 'data/brk_live_ledger.json', L0 = rd(LP, { rows: [] }), rows = mergeLedger(L0.rows, lab);
fs.writeFileSync(LP, JSON.stringify({ note: 'Every live BRK paper bet: [ticker, side, price paid, time ms, grade, zone break 0/1, minute, result, checks passed of 4 (from Dec 27; null on older rows)]. Kept by research/kalshi_lab/brk_live_check.mjs.', rows }));
const live = rows.map(x => ({ tk: x[0], side: x[1], p: x[2], t: x[3], g: x[4], brk: x[5], min: x[6], res: x[7] }));
const out = { updated: new Date().toISOString(), note: 'Live BRK paper bets checked against Kalshi\'s own price record and results, and against the past-price replay in the same windows. Counted like the replay: $10 a bet, fee included, cents per contract.', ...check(live, M, C, RB) };
const B = robot.summary && robot.summary.kalshiBrk; if (B) out.paper = { balance: B.settled ?? B.bal, bets: B.settledBets ?? B.bets, notChecked: Math.max(0, (B.settledBets ?? 0) - (out.live.bets || 0)) };
fs.writeFileSync(ROOT + 'data/brk_live_check.json', JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1)); console.log(out.verdict, '|', out.plain);
