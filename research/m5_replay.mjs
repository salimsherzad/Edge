// Replay of the 5-minute stream (scripts/scalper.mjs m5Vote/m5Plan) on the last DAYS days of Coinbase candles. Exits inside a
// 5-min bar are checked on 1-minute candles, stop first (conservative). No order-flow vote here (no trade history that far back).
// Run: DAYS=5 SKIP=1 node research/m5_replay.mjs
import { createRequire } from 'module';
import { getJSON } from '../scripts/lib.mjs';
import { M5, m5Vote, m5Plan, settle, sizeFor, nextZone } from '../scripts/scalper.mjs';
import fs from 'node:fs';
// Dec 8 (Vision's room gate): ROOM=90 skips an entry when the next opposite zone is closer than $ROOM; RANDP=0.3 SEED=1 skips that share
// of entries at random instead (the luck check). CACHE=dir keeps the downloaded candles so the variants use the same data.
const E = createRequire(import.meta.url)('../engine.js'); const API = 'https://api.exchange.coinbase.com/products/BTC-USD';
const DAYS = +(process.env.DAYS || 5); let seed = +(process.env.SEED || 1); const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; let gated = 0; if (process.env.SKIP) M5.SKIP = +process.env.SKIP; if (process.env.HOLD) M5.HOLD = +process.env.HOLD; if (process.env.COST) (await import('../scripts/scalper.mjs')).CFG.COST = +process.env.COST; if (process.env.STOP) M5.STOP = +process.env.STOP; if (process.env.ALT) M5.ALT_T = +process.env.ALT; const end = Math.floor(Date.now() / 1000), start = end - DAYS * 86400;
async function hist(g, from) { const cf = process.env.CACHE && `${process.env.CACHE}/m5_${g}_${DAYS}.json`; if (cf && fs.existsSync(cf)) return JSON.parse(fs.readFileSync(cf)); const r0 = await hist0(g, from); if (cf) fs.writeFileSync(cf, JSON.stringify(r0)); return r0; }
async function hist0(g, from) { const out = new Map(); for (let e = end; e > from; e -= g * 300) { const s = e - g * 300; const r = await getJSON(`${API}/candles?granularity=${g}&start=${new Date(s * 1000).toISOString()}&end=${new Date(e * 1000).toISOString()}`); for (const x of r) out.set(x[0], { t: x[0], l: x[1], h: x[2], o: x[3], c: x[4], v: x[5] }); await new Promise(q => setTimeout(q, 150)); } return [...out.values()].sort((a, b) => a.t - b.t); }
const c1 = await hist(60, start - 6 * 3600), c5 = await hist(300, start - 2 * 86400), c15 = await hist(900, start - 5 * 86400), c60 = await hist(3600, start - 12 * 86400);
const upto = (a, g, T) => { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m].t + g <= T) lo = m + 1; else hi = m; } return lo; };
let bal = 500, open = null, dec = 0, skip = 0; const closed = []; let Z = null;
for (const b of c5) { const T = b.t + 300; if (T < start || T > end) continue;
  // exits inside the bar just finished (1-minute candles, stop first)
  if (open) for (const m of c1.slice(upto(c1, 60, b.t), upto(c1, 60, T))) { if (m.t + 60 <= open.t) continue; const hitS = open.d > 0 ? m.l <= open.stop : m.h >= open.stop, hitT = open.d > 0 ? m.h >= open.tp : m.l <= open.tp;
    if (hitS || hitT) { settle(open, { how: hitS ? 'stop' : 'target zone', exitT: m.t + 60, exitPx: hitS ? open.stop : open.tp }, bal); bal = open.bal; closed.push(open); open = null; break; } }
  const k1 = upto(c1, 60, T), k5 = upto(c5, 300, T), k15 = upto(c15, 900, T), k60 = upto(c60, 3600, T), px = c5[k5 - 1].c;
  Z = E.keyZones(c15.slice(Math.max(0, k15 - 120), k15), c60.slice(Math.max(0, k60 - 120), k60), px, null, null, { c1: c1.slice(Math.max(0, k1 - 240), k1) });
  const V0 = m5Vote(c5.slice(Math.max(0, k5 - 200), k5), c15.slice(Math.max(0, k15 - 200), k15), c1.slice(Math.max(0, k1 - 20), k1), Z, px, 0); if (!V0) continue; const V = process.env.CONTRA ? { ...V0, d: -V0.d } : V0; dec++;
  if (open && V.d !== open.d && (V.d || !M5.HOLD)) { settle(open, { how: V.d ? 'flip' : 'coin flip', exitT: T, exitPx: px }, bal); bal = open.bal; closed.push(open); open = null; }
  if (!V.d) { skip++; continue; } if (!open) { const to = nextZone(Z, V.d, px), room = to ? V.d * ((V.d > 0 ? to.bot : to.top) - px) : Infinity; if ((process.env.ROOM && room < +process.env.ROOM) || (process.env.RANDP && rnd() < +process.env.RANDP)) { gated++; continue; } const P = m5Plan(V, Z, px, T); P.qty = sizeFor(process.env.FIXED ? 500 : bal, P); open = P; } }
const won = closed.filter(x => x.pnl > 0).length, pnl = closed.reduce((q, x) => q + x.pnl, 0), byDay = {};
for (const x of closed) { const d = new Date(x.t * 1000).toISOString().slice(0, 10); (byDay[d] ||= { n: 0, pnl: 0 }); byDay[d].n++; byDay[d].pnl = +(byDay[d].pnl + x.pnl).toFixed(2); }
const how = {}; for (const x of closed) how[x.how] = (how[x.how] || 0) + 1;
const third = k => { const a = start + k * (end - start) / 3, b = a + (end - start) / 3; return +closed.filter(x => x.t >= a && x.t < b).reduce((q, x) => q + x.pnl, 0).toFixed(2); };
if (process.env.BRIEF) { console.log(JSON.stringify({ room: process.env.ROOM || null, randp: process.env.RANDP || null, seed: process.env.SEED || null, gated, trades: closed.length, winRate: +(won / closed.length).toFixed(3), pnl: +pnl.toFixed(2), thirds: [0, 1, 2].map(third) })); process.exit(0); }
console.log(JSON.stringify({ days: DAYS, skipRule: '|score|<=' + M5.SKIP, decisions: dec, skipped: skip, takenShare: +(1 - skip / dec).toFixed(2), trades: closed.length, perDay: +(closed.length / DAYS).toFixed(1), won, winRate: +(won / closed.length).toFixed(3), pnl: +pnl.toFixed(2), endBalance: +bal.toFixed(2), exits: how, byDay }, null, 1));
