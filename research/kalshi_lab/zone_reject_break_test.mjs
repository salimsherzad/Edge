// SALIM'S 10-SECOND ZONE RULE for Kalshi 15-min bets (Dec 7): "when price gets REJECTED at a supply/demand zone it means the opposite
// side; when it CROSSES the zone with momentum and continuation it means the same direction."
// There is no 10-second history, so the zones come from 1-MINUTE candles exactly like the app's 1m/10s chart near zones (engine
// keyZones on the last 120 one-minute candles, zones only from candles CLOSED before the signal bar).
// Signal bar = the 1-min candle that closes at the decision minute (minute 2..10 of the 15-min window):
//   REJECT DEMAND -> UP:   low trades into the nearest demand zone, closes back above its top, green candle
//   REJECT SUPPLY -> DOWN: high trades into the nearest supply zone, closes back below its bottom, red candle
//   BREAK SUPPLY  -> UP:   closes above the supply top + momentum (close > close 3 min ago) + continuation (2 rising closes)
//   BREAK DEMAND  -> DOWN: closes below the demand bottom + momentum + continuation
// Bet = buy that side at Kalshi's REAL ask at that minute, hold to the result, Kalshi fee rounded up. One bet per market (first signal).
// Checks: 5 time periods, the same markets/minutes with a RANDOM side, and price bands.
import fs from 'fs'; import zlib from 'zlib'; import { createRequire } from 'module'; import { fee } from './rules.mjs';
const E = createRequire(import.meta.url)('../../engine.js'); const D = new URL('./data/', import.meta.url).pathname;
const rd = f => JSON.parse(zlib.gunzipSync(fs.readFileSync(D + f)));
const B = rd('btc1m.json.gz').map(r => ({ t: r[0], o: r[1], h: r[2], l: r[3], c: r[4], v: r[5] })) /* saved as [t, open, high, low, close, volume] (fetch.mjs) */, bi = new Map(B.map((b, i) => [b.t, i]));
const K = rd('candles.json.gz'), M = rd('markets.json.gz').filter(m => m.res === 'yes' || m.res === 'no').sort((a, b) => a.o < b.o ? -1 : 1);
const st15 = (() => { const c = []; for (const b of B) { const k = Math.floor(b.t / 900) * 900, x = c[c.length - 1]; if (!x || x.t !== k) c.push({ t: k, o: b.o, h: b.h, l: b.l, c: b.c }); else { x.h = Math.max(x.h, b.h); x.l = Math.min(x.l, b.l); x.c = b.c; } } return { c, d: E.supertrend(c).dir }; })();
const tr15At = t => { let lo = 0, hi = st15.c.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (st15.c[m].t + 900 <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r < 0 ? 0 : st15.d[r]; };
let seed = 9; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const out = []; // one row per market with a signal
for (const m of M) { const o = Date.parse(m.o) / 1000, cs = K[m.t]; if (!cs) continue;
  const kAt = mm => { let r = null; for (const c of cs) { if (c[0] <= o + mm * 60) r = c; else break; } return r && r[1] && r[2] ? r : null; };
  for (let mm = 2; mm <= 10; mm++) { const j = bi.get(o + (mm - 1) * 60); if (j == null || j < 130) continue; const b = B[j], LB = +(process.env.LOOK || 1), hist = B.slice(j - 119 - LB, j - LB + 1); // zones from bars closed BEFORE the touch window (LOOK bars)
    let Z; try { Z = E.keyZones(hist, hist, hist.at(-1).c, null, null); } catch (e) { continue; } const dem = Z.dem.near, sup = Z.sup.near;
    const mom = s => s * (b.c - B[j - 3].c) > 0, cont = s => s * (b.c - B[j - 1].c) > 0 && s * (B[j - 1].c - B[j - 2].c) > 0;
    let d = 0, kind = null;
    const lo = Math.min(...B.slice(j - LB + 1, j + 1).map(x => x.l)), hi = Math.max(...B.slice(j - LB + 1, j + 1).map(x => x.h)); // REJECTION over the last LOOK minutes
    if (dem && lo <= dem.top && b.c > dem.top && b.c > b.o) { d = 1; kind = 'reject demand'; }
    else if (sup && hi >= sup.bot && b.c < sup.bot && b.c < b.o) { d = -1; kind = 'reject supply'; }
    else if (sup && b.c > sup.top && mom(1) && cont(1)) { d = 1; kind = 'break supply'; }
    else if (dem && b.c < dem.bot && mom(-1) && cont(-1)) { d = -1; kind = 'break demand'; }
    if (!d) continue; const k = kAt(mm); if (!k) break;
    const askUp = k[1], askDn = 1 - k[2], ask = d > 0 ? askUp : askDn, won = (d > 0) === (m.res === 'yes');
    const rs = rnd() < 0.5 ? 1 : -1, rAsk = rs > 0 ? askUp : askDn, rWon = (rs > 0) === (m.res === 'yes');
    out.push({ t: o, mm, kind, d, ask, pnl: (won ? 1 : 0) - ask - fee(ask), won, tr: tr15At(o + mm * 60) === d, rpnl: (rWon ? 1 : 0) - rAsk - fee(rAsk), rAsk }); break; } }
const T0 = out[0].t, T1 = out.at(-1).t + 1, per = t => Math.min(4, Math.floor((t - T0) / ((T1 - T0) / 5)));
const sum = (rows, k = 'pnl') => rows.reduce((s, x) => s + x[k], 0), c = v => (v >= 0 ? '+' : '') + (100 * v).toFixed(1) + 'c';
const show = (name, rows) => { if (rows.length < 20) { console.log(name.padEnd(44), rows.length, 'bets (too few)'); return; } const P = [0, 1, 2, 3, 4].map(k => rows.filter(x => per(x.t) === k));
  console.log(name.padEnd(44), String(rows.length).padStart(5), 'bets', `won ${Math.round(100 * rows.filter(x => x.won).length / rows.length)}%`.padEnd(9), `avg ask ${Math.round(100 * sum(rows, 'ask') / rows.length)}c`, '| per bet', c(sum(rows) / rows.length).padStart(7), '| periods', P.map(p => p.length ? c(sum(p) / p.length) : '-').join(' '), '| random side', c(sum(rows, 'rpnl') / rows.length)); };
console.log(`Markets ${M.length} (${new Date(T0 * 1000).toISOString().slice(0, 10)} to ${new Date(T1 * 1000).toISOString().slice(0, 10)}), bets = first signal per market, minutes 2-10, real ask + fee, held to result\n`);
show('ALL signals', out);
for (const k of ['reject demand', 'reject supply', 'break supply', 'break demand']) show('  ' + k, out.filter(x => x.kind === k));
show('rejections (both)', out.filter(x => /reject/.test(x.kind))); show('breaks (both)', out.filter(x => /break/.test(x.kind)));
show('ALL, with the 15-min trend', out.filter(x => x.tr)); show('ALL, against the 15-min trend', out.filter(x => !x.tr));
show('rejections with 15-min trend', out.filter(x => /reject/.test(x.kind) && x.tr)); show('breaks with 15-min trend', out.filter(x => /break/.test(x.kind) && x.tr));
for (const [a, b] of [[0, 0.35], [0.35, 0.5], [0.5, 0.65], [0.65, 0.8], [0.8, 1]]) show(`ALL, ask ${a * 100}-${b * 100}c`, out.filter(x => x.ask >= a && x.ask < b));
for (const [a, b] of [[2, 4], [5, 7], [8, 10]]) show(`ALL, minute ${a}-${b}`, out.filter(x => x.mm >= a && x.mm <= b));
fs.writeFileSync(new URL('./zone_reject_break_result.json', import.meta.url), JSON.stringify({ updated: new Date().toISOString(), bets: out.length, rows: out.map(x => [x.t, x.mm, x.kind, x.d, x.ask, +x.pnl.toFixed(3)]) }));
