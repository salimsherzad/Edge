// ZONE ON OTHER COINS: past test (Dec 16). Question: does the Bitcoin robot's Zone trade, with NOTHING changed, earn on other Coinbase
// coins (ETH, SOL, XRP)? Every number in the rule was set on Bitcoin, so each coin's whole year is data the rule never saw.
// Also asks an honesty question about Bitcoin itself: the robot counts a target hit inside the candle that filled the order, but that
// candle's high can come BEFORE the fill. 'close' = count it only when the candle also closes past the target (certain).
// Checks: 6 two-month periods, cost in and out (COST_BP, and double), the same trades at random times (same direction, same stop and
// target distance in hourly moves), and how often the coins lose together with Bitcoin.
// 'm1' = the fill candle replayed on its 1-minute candles (fetch_m1.mjs): the honest number, used for the verdict.
// PASS (fixed before the first run): honest counting, 25+ trades and a profit after cost in EVERY period, ahead of random times in
// every period, and still a profit overall at double cost.
// Run: node research/zone_coins/fetch.mjs 370 && node research/zone_coins/test.mjs   -> data/zone_coins_test.json
import fs from 'fs'; import zlib from 'zlib';
import { COINS, COST_BP, scaleC, zoneTrades, exitOf, bpOf, atrAt, TPM } from '../../scripts/zone_coins_lib.mjs';
const MODES = ['robot', 'm1', 'close'], P = 6, r1 = x => Math.round(x * 10) / 10, r2 = x => Math.round(x * 100) / 100;
const load = id => { try { return JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL(`data/${id}.json.gz`, import.meta.url)))); } catch { return null; } };
const stat = xs => { const n = xs.length; if (!n) return { n: 0, win: null, bp: null }; const m = xs.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, n - 1)); return { n, win: Math.round(xs.filter(x => x > 0).length / n * 100), bp: r1(m), t: sd ? r1(m / (sd / Math.sqrt(n))) : 0 }; };
const out = { updated: new Date().toISOString(), costBp: COST_BP, periods: P, rule: 'Bitcoin Zone rule, nothing changed', coins: [] };
const all = {};
for (const c of [{ id: 'BTC', scale: 1 }, ...COINS]) { const D = load(c.id); if (!D || D.c15.length < 20000) { console.log(c.id, 'no data'); continue; }
  const c15 = scaleC(D.c15, c.scale), c60 = scaleC(D.c60, c.scale), t0 = c15[0].t, t1 = c15.at(-1).t + 900, per = t => Math.min(P - 1, Math.floor((t - t0) / (t1 - t0) * P));
  const m1 = new Map(); { let M = {}; try { M = JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL(`data/${c.id}_m1.json.gz`, import.meta.url)))); } catch {} for (const [t, a] of Object.entries(M)) m1.set(+t, a.map(([tt, o, h, l, cc]) => ({ t: tt, o: o * c.scale, h: h * c.scale, l: l * c.scale, c: cc * c.scale }))); }
  const row = { id: c.id, m1Bars: m1.size, from: new Date(t0 * 1000).toISOString().slice(0, 10), to: new Date(t1 * 1000).toISOString().slice(0, 10), days: Math.round((t1 - t0) / 86400) };
  for (const same of MODES) { const T = zoneTrades(c15, c60, { same, m1 }).filter(x => x.how);
    const bps = T.map(x => bpOf(x)), bps2 = T.map(x => bpOf(x, 2 * COST_BP));
    // random times: same direction, stop and target the same number of hourly moves away, 5 draws a trade, inside the same period
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; const R = Array.from({ length: P }, () => []);
    for (const x of T) for (let r = 0; r < 5; r++) { const p = per(x.t), lo = Math.floor(p * c15.length / P), hi = Math.floor((p + 1) * c15.length / P) - 100; const j = Math.max(200, lo + Math.floor(rnd() * Math.max(1, hi - lo))), a = atrAt(c60, c15[j].t); if (!a) continue;
      const e = c15[j].c, o = exitOf(c15, j + 1, x.d, e, e - x.d * Math.abs(x.e - x.stop) / x.a * a, e + x.d * TPM * a, c15[j].t + 900, 'robot'); if (o.how) R[p].push(bpOf({ ...o, e, d: x.d })); }
    const byP = Array.from({ length: P }, (_, p) => { const s = stat(bps.filter((_, i) => per(T[i].t) === p)); return { ...s, random: stat(R[p]).bp }; });
    const pass = byP.every(s => s.n >= 25 && s.bp > 0 && s.bp > s.random) && stat(bps2).bp > 0;
    row[same] = { ...stat(bps), perDay: r2(T.length / row.days), doubleCost: stat(bps2).bp, random: stat(R.flat()).bp, byPeriod: byP, pass,
      long: stat(bps.filter((_, i) => T[i].d > 0)), short: stat(bps.filter((_, i) => T[i].d < 0)), A: stat(bps.filter((_, i) => T[i].grade === 'A')), B: stat(bps.filter((_, i) => T[i].grade === 'B')),
      hold: { target: T.filter(x => x.how === 'target').length, stop: T.filter(x => x.how === 'stop').length, time: T.filter(x => x.how === '24 hours').length },
      sameBarTargets: T.filter(x => x.how === 'target' && x.exitT === x.t + 900).length };
    if (c.id === 'BTC') { const u = T.map(x => (x.exitPx - x.e) * x.d - 30); (row.usd ||= {})[same] = { avg: Math.round(u.reduce((a, b) => a + b, 0) / u.length), total: Math.round(u.reduce((a, b) => a + b, 0)), beforeCost: Math.round(u.reduce((a, b) => a + b + 30, 0) / u.length) }; } // Bitcoin in dollars per coin, the robot's flat $30 cost
    if (same === 'm1') { row.m1Missing = T.filter(x => !m1.has(x.t)).length; all[c.id] = T.map((x, i) => ({ t: x.t, exitT: x.exitT, bp: bps[i], day: Math.floor(x.t / 86400) })); } }
  { const A = zoneTrades(c15, c60, { same: 'robot', gates: false }), B = new Map(zoneTrades(c15, c60, { same: 'm1', m1, gates: false }).map(x => [x.d + ':' + x.t, x])); const sb = A.filter(x => x.how === 'target' && x.exitT === x.t + 900);
    row.sameCandle = { fills: A.length, countedAsWins: sb.length, notReal: sb.filter(x => { const b = B.get(x.d + ':' + x.t); return !(b && b.how === 'target' && b.exitT === x.exitT); }).length }; }
  out.coins.push(row);
  for (const same of MODES) { const s = row[same]; console.log(c.id.padEnd(4), same.padEnd(6), `${s.n} tr (${s.perDay}/day) won ${s.win}% ${s.bp}bp t ${s.t} | 2x cost ${s.doubleCost} | random ${s.random} | same-bar targets ${s.sameBarTargets} | ${s.pass ? 'PASS' : 'FAIL'}`); console.log('      ', s.byPeriod.map(p => `${p.n}tr ${p.win}% ${p.bp} (rnd ${p.random})`).join(' | ')); } }
// together: all passing coins as one stream, by period; and daily link with Bitcoin
const passed = out.coins.filter(c => c.id !== 'BTC' && c.m1.pass).map(c => c.id); out.passed = passed;
{ const ids = out.coins.filter(c => c.id !== 'BTC').map(c => c.id), day = id => { const m = new Map(); for (const x of all[id] || []) m.set(x.day, (m.get(x.day) || 0) + x.bp); return m; };
  const b = day('BTC'); out.withBitcoin = ids.map(id => { const m = day(id), ds = [...m.keys()].filter(d => b.has(d)); const xs = ds.map(d => b.get(d)), ys = ds.map(d => m.get(d)), mx = xs.reduce((a, v) => a + v, 0) / xs.length, my = ys.reduce((a, v) => a + v, 0) / ys.length;
    const cov = xs.reduce((a, v, i) => a + (v - mx) * (ys[i] - my), 0), vx = xs.reduce((a, v) => a + (v - mx) ** 2, 0), vy = ys.reduce((a, v) => a + (v - my) ** 2, 0);
    return { id, sharedDays: ds.length, corr: r2(cov / Math.sqrt(vx * vy)), bothLost: ds.filter((d, i) => xs[i] < 0 && ys[i] < 0).length, btcLost: xs.filter(v => v < 0).length }; });
  console.log('with Bitcoin (same day):', JSON.stringify(out.withBitcoin)); }
out.verdict = passed.length ? 'PASSED: ' + passed.join(', ') : 'NO COIN PASSED';
console.log(out.verdict);
if (!process.env.NOWRITE) fs.writeFileSync(new URL('../../data/zone_coins_test.json', import.meta.url), JSON.stringify(out, null, 1));
