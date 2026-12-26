// BRK CALLS BY KIND (Fable, Dec 26, v13.30): every live BRK call the robot ever made (data/brk_live_ledger.json + the newest ones still
// only in data/robot.json, read only), graded kind by kind, next to the past replay of the same kind. Math + fixed bar: brk_kinds_lib.mjs.
// Runs by itself: nightly in learn.yml right after brk_live_check.mjs (that run has the replay's bets) and in every News robot run
// (about hourly: new calls only; the past-replay part is carried over from the last nightly file). No network, no orders.
// Run: node research/kalshi_lab/brk_kinds.mjs   -> data/brk_kinds.json (the 15-minute board's "calls like this one" line + table)
import fs from 'fs'; import { kinds } from './brk_kinds_lib.mjs'; import { mergeLedger } from './brk_live_lib.mjs';
const ROOT = new URL('../../', import.meta.url).pathname, D = new URL('./data/', import.meta.url).pathname, OUT = ROOT + 'data/brk_kinds.json';
const rd = (p, d) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return d; } };
const L = rd(ROOT + 'data/brk_live_ledger.json', { rows: [] }), robot = rd(ROOT + 'data/robot.json', {}), lab = robot.kalshi && robot.kalshi.lab ? [...(robot.kalshi.lab.closed || [])] : [];
const rows = mergeLedger(L.rows, lab), RB = rd(D + 'brk_replay_bets.json', null), RP = rd(ROOT + 'data/brk_replay.json', {}), old = rd(OUT, null);
if (!rows.length) { console.log('no BRK calls on file: kept the last report'); process.exit(0); }
const K = kinds(rows, RB, old && old.past);
if (RB && RB.length) K.past.span = { from: RP.from || null, to: RP.to || null, at: new Date().toISOString() }; else if (old && old.past && K.past) K.past = old.past;
const out = { updated: new Date().toISOString(), note: 'Every live BRK call, graded by kind (its grade and what Kalshi charged for our side), counted like the replay: $10 a bet, fee included, cents per $1 contract. "past" = the same kind in the past replay on Kalshi\'s stored prices. Kinds and bar fixed before the first look (research/kalshi_lab/brk_kinds_lib.mjs). Paper prices: real orders on the demo account are the stricter test.', ...K };
const same = o => JSON.stringify({ ...o, updated: 0 }); if (old && same(old) === same(out)) { console.log('no new settled call: kept the last report'); process.exit(0); }
fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log(out.plain); for (const n of ['grade', 'price', 'minute', 'break', 'kind']) for (const r of out[n]) console.log(n.padEnd(7), r.k.padEnd(16), String(r.n || 0).padStart(4), r.n ? `right ${r.win}% need ${r.need}% ${r.cents}c halves ${r.half} t ${r.t} days ${r.days} past ${r.past ? r.past.cents + 'c (' + r.past.n + ')' : '-'} ${r.status}` : '');
