// Replay of the zone scalper (scripts/scalper.mjs) on the last HOURS hours of real Coinbase trades, stepping every 5 seconds
// with only the data that existed at each step (closed candles, trades so far). Practice check, not a months-long proof.
// Run: HOURS=3 node research/scalper_replay.mjs
import { createRequire } from 'module';
import { getJSON } from '../scripts/lib.mjs';
import { CFG, pressure, fillGaps, plan, manage, settle, sizeFor } from '../scripts/scalper.mjs';
const E = createRequire(import.meta.url)('../engine.js'); const API = 'https://api.exchange.coinbase.com/products/BTC-USD';
const H = +(process.env.HOURS || 3), end = Date.now() / 1000, start = end - H * 3600;
const tr = []; let after = null; for (let p = 0; p < 900; p++) { let r; try { r = await getJSON(`${API}/trades?limit=1000${after ? '&after=' + after : ''}`); } catch (e) { await new Promise(s => setTimeout(s, 1000)); continue; } if (!r.length) break;
  let mn = Infinity, oldest = Infinity; for (const x of r) { mn = Math.min(mn, x.trade_id); const t = Date.parse(x.time) / 1000; oldest = Math.min(oldest, t); tr.push({ t, p: +x.price, s: +x.size, buy: x.side === 'sell' }); }
  after = mn; if (oldest < start - 25 * 60) break; await new Promise(s => setTimeout(s, 110)); }
tr.sort((a, b) => a.t - b.t); console.log('trades', tr.length, 'from', new Date(tr[0].t * 1000).toISOString());
const cs = async (g, e) => (await getJSON(`${API}/candles?granularity=${g}${e ? '&end=' + new Date(e * 1000).toISOString() + '&start=' + new Date((e - g * 299) * 1000).toISOString() : ''}`)).map(x => ({ t: x[0], l: x[1], h: x[2], o: x[3], c: x[4], v: x[5] })).sort((a, b) => a.t - b.t);
const c1 = [...await cs(60, start - 1), ...await cs(60)].filter((b, i, a) => a.findIndex(x => x.t === b.t) === i).sort((a, b) => a.t - b.t), c15 = await cs(900), c60 = await cs(3600);
const m10 = new Map(); for (const x of tr) { const b = Math.floor(x.t / 10) * 10, k = m10.get(b); if (!k) m10.set(b, { t: b, o: x.p, h: x.p, l: x.p, c: x.p, v: x.s * x.p }); else { k.h = Math.max(k.h, x.p); k.l = Math.min(k.l, x.p); k.c = x.p; k.v += x.s * x.p; } }
const all10 = [...m10.values()].sort((a, b) => a.t - b.t);
let bal = 500, open = null, Z = null, lastZ = 0, i0 = 0, recent = []; const closed = [], skips = {}; let ti = 0;
for (let T = Math.ceil(start / 5) * 5; T < end - 5; T += 5) {
  const prev = ti; while (ti < tr.length && tr[ti].t <= T) ti++; const fresh = tr.slice(prev, ti); if (!ti) continue; const px = tr[ti - 1].p;
  const cl = (a, g) => a.filter(b => b.t + g <= T);
  if (T - lastZ >= 15 || !Z) { Z = E.keyZones(cl(c15, 900).slice(-120), cl(c60, 3600).slice(-120), px, null, null, { c1: cl(c1, 60).slice(-240) }); lastZ = T; }
  const c10 = fillGaps(all10.filter(b => b.t + 10 <= T && b.t > T - 600)).slice(-40); let buy = 0, sell = 0; for (let k = ti - 1; k >= 0 && tr[k].t > T - 60; k--) { if (tr[k].buy) buy += tr[k].s * tr[k].p; else sell += tr[k].s * tr[k].p; }
  const flow = buy > 0 && sell > 0 ? buy / sell : 0, c15c = cl(c15, 900), tr15 = c15c.length > 30 ? E.supertrend(c15c).dir.at(-1) : 0, press = pressure(c10);
  const call = c10.length >= 8 && T - c10.at(-1).t <= 40 ? E.zoneBet(c10.slice(-20), Z.sup.near, Z.dem.near, press, flow) : null;
  if (open) { let X = manage(open, fresh); if (!X && call && call.d === -open.d) X = { how: 'opposite call', exitT: T, exitPx: px }; if (X) { settle(open, X, bal); bal = open.bal; closed.push(open); open = null; } }
  if (!open && call) { const last = closed.at(-1), key = call.kind + '@' + (call.d > 0 ? (Z.dem.near || Z.sup.near || {}).bot : (Z.sup.near || Z.dem.near || {}).top); recent = recent.filter(r => T - r.t < CFG.SAME_ZONE);
    if ((!last || T - last.exitT >= CFG.COOL || /opposite/.test(last.how)) && !recent.some(r => r.key === key)) { recent.push({ key, t: T }); const P = plan(call, Z, px, cl(c1, 60), tr15, T);
      if (P.trade) { P.trade.qty = sizeFor(bal, P.trade); open = P.trade; } else skips[P.skip.replace(/\$\d+/g, '$x')] = (skips[P.skip.replace(/\$\d+/g, '$x')] || 0) + 1; } } }
const won = closed.filter(x => x.pnl > 0).length, pnl = closed.reduce((s, x) => s + x.pnl, 0);
console.log(JSON.stringify({ hours: H, trades: closed.length, won, pnl: +pnl.toFixed(2), end: +bal.toFixed(2), open: !!open, skips }, null, 1));
for (const x of closed) console.log(new Date(x.t * 1000).toISOString().slice(11, 19), x.d > 0 ? 'LONG ' : 'SHORT', x.kind.padEnd(13), Math.round(x.e), '->', Math.round(x.exitPx), x.how.padEnd(14), 'pnl', x.pnl);
