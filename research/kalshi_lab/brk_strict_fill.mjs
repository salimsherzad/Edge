// BRK STRICT-FILL REPLAY (Ultron, Dec 25; queued on the team board Dec 24 after the demo fill verdict "picky").
// Question: the BRK paper record fills every bet at the shown ask. On the demo, orders that did not fill all won (11 of 11),
// filled ones won 58%. Does the paper record still make money if a bet only counts when Kalshi's REAL (production) price
// came back to our limit after the order (a resting order that waits), and what does a taker who pays 1-2c up get?
// Rule fixed before the run: fee 0.07*p*(1-p) per contract (Kalshi taker formula, no rounding = slightly kind), cents per contract,
// periods = 3 equal thirds by time. Versions:
//   paper  : every bet at the shown ask (what the robot counts today)
//   touch  : fill only if a 1-min candle that ENDS at least 60 s after the order minute shows our side's ask at or below our price
//   through: same but the ask must trade 1c THROUGH our price (the strict fill rule; a touch can leave us at the back of the line)
//   taker1 / taker2: always filled, at shown ask + 1c / + 2c
// Data: data/brk_live_ledger.json (every live BRK paper bet) + research/kalshi_lab/data/candles.json (run fetch.mjs first).
// Run: node research/kalshi_lab/fetch.mjs && node research/kalshi_lab/brk_strict_fill.mjs  -> brk_strict_fill_results.json
import fs from 'fs'; import zlib from 'zlib'; import { mergeLedger } from './brk_live_lib.mjs';
const D = new URL('./data/', import.meta.url).pathname, ROOT = new URL('../../', import.meta.url).pathname;
const load = n => fs.existsSync(D + n) ? JSON.parse(fs.readFileSync(D + n)) : JSON.parse(zlib.gunzipSync(fs.readFileSync(D + n + '.gz')));
const C = load('candles.json');
const robot = JSON.parse(fs.readFileSync(ROOT + 'data/robot.json', 'utf8')); // read only: adds bets newer than the ledger
const rows = mergeLedger(JSON.parse(fs.readFileSync(ROOT + 'data/brk_live_ledger.json', 'utf8')).rows, [...((robot.kalshi && robot.kalshi.lab && robot.kalshi.lab.closed) || [])])
  .map(x => ({ tk: x[0], side: x[1], p: x[2], t: x[3], g: x[4], brk: x[5], min: x[6], res: x[7] }))
  .filter(x => x.res === 'yes' || x.res === 'no').sort((a, b) => a.t - b.t);
const fee = p => 0.07 * p * (1 - p);
const cents = (x, p) => 100 * ((x.side === x.res ? 1 - p : -p) - fee(p));
// our side's ask over a candle: YES -> yes ask low; NO -> 1 - yes bid high
const sideAskLow = (x, c) => x.side === 'yes' ? c[3] : (c[4] == null ? null : 1 - c[4]);
function filled(x, through) {
  const kc = C[x.tk]; if (!kc) return null;
  const e0 = Math.floor(x.t / 60000) * 60; // start of order minute (s)
  const after = kc.filter(c => c[0] >= e0 + 120); // candles fully after the order minute
  if (!after.length) return false;
  return after.some(c => { const a = sideAskLow(x, c); return a != null && a > 0 && a <= x.p - (through ? 0.01 : 0) + 1e-9; });
}
const stat = a => { const n = a.length, w = a.filter(z => z.won).length, s = a.reduce((q, z) => q + z.c, 0); return { n, winPct: n ? +(100 * w / n).toFixed(1) : null, cents: n ? +(s / n).toFixed(2) : null, flat10: +(a.reduce((q, z) => q + 10 * z.c / 100 / z.p, 0)).toFixed(2) }; };
const have = rows.filter(x => C[x.tk]);
const V = {
  paper: x => ({ ok: true, p: x.p }), touch: x => ({ ok: filled(x, false), p: x.p }), through: x => ({ ok: filled(x, true), p: x.p }),
  taker1: x => ({ ok: true, p: Math.min(0.99, x.p + 0.01) }), taker2: x => ({ ok: true, p: Math.min(0.99, x.p + 0.02) }),
};
const third = Math.ceil(have.length / 3), parts = [have.slice(0, third), have.slice(third, 2 * third), have.slice(2 * third)];
const out = { updated: new Date().toISOString(), bets: rows.length, withCandles: have.length, from: new Date(have[0].t).toISOString().slice(0, 10), to: new Date(have.at(-1).t).toISOString().slice(0, 10), versions: {} };
for (const [k, f] of Object.entries(V)) {
  const run = a => a.map(x => ({ x, r: f(x) })).filter(z => z.r.ok).map(z => ({ won: z.x.side === z.x.res, p: z.r.p, c: cents(z.x, z.r.p) }));
  out.versions[k] = { all: stat(run(have)), thirds: parts.map(a => stat(run(a))) };
}
// skipped by the touch rule: how did they do? (the demo said: all won)
const miss = have.filter(x => !filled(x, false)), missT = have.filter(x => !filled(x, true));
out.notFilledTouch = stat(miss.map(x => ({ won: x.side === x.res, p: x.p, c: cents(x, x.p) })));
out.notFilledThrough = stat(missT.map(x => ({ won: x.side === x.res, p: x.p, c: cents(x, x.p) })));
// break-even win rate at the average paid price
const avgP = have.reduce((q, x) => q + x.p, 0) / have.length; out.avgPaid = +(100 * avgP).toFixed(1); out.needPct = +(100 * (avgP + fee(avgP))).toFixed(1);
fs.writeFileSync(new URL('./brk_strict_fill_results.json', import.meta.url).pathname, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
