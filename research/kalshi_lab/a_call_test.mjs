// SALIM (Dec 7): "when the app shows LONG A 10/11 the robot should bet it on Kalshi". Test: the app's/robot's 11 Rules checks on every closed
// 1-min candle (same code as scripts/robot.mjs liveRules), bet the call's side on the open KXBTC15M market at the REAL ask at that minute,
// hold to the result, Kalshi fee. The live trade-tape check ("Real order flow 1.5x") has no history, so it is scored with 10 checks:
// A = core 3 + 8+ of the other 10 available (= 9+/11 with the tape agreeing), B = core + 6-7. First call per market, minutes 1-12.
import fs from 'fs'; import zlib from 'zlib'; import { createRequire } from 'module'; import { fee } from './rules.mjs';
const E = createRequire(import.meta.url)('../../engine.js'); const D = new URL('./data/', import.meta.url).pathname, rd = f => JSON.parse(zlib.gunzipSync(fs.readFileSync(D + f)));
const B = rd('btc1m.json.gz').map(r => ({ t: r[0], o: r[1], h: r[2], l: r[3], c: r[4], v: r[5] })), bi = new Map(B.map((b, i) => [b.t, i]));
const K = rd('candles.json.gz'), M = rd('markets.json.gz').filter(m => m.res === 'yes' || m.res === 'no').sort((a, b) => a.o < b.o ? -1 : 1);
const agg = g => { const c = []; for (const b of B) { const k = Math.floor(b.t / g) * g, x = c[c.length - 1]; if (!x || x.t !== k) c.push({ t: k, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v }); else { x.h = Math.max(x.h, b.h); x.l = Math.min(x.l, b.l); x.c = b.c; x.v += b.v; } } return c; };
const C15 = agg(900), C60 = agg(3600), S15 = E.supertrend(C15).dir, S60 = E.supertrend(C60).dir;
const lastClosed = (C, g, t) => { let lo = 0, hi = C.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (C[m].t + g <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
const out = [];
for (const m of M) { const o = Date.parse(m.o) / 1000, cs = K[m.t]; if (!cs) continue; const kAt = mm => { let r = null; for (const c of cs) { if (c[0] <= o + mm * 60) r = c; else break; } return r && r[1] && r[2] ? r : null; };
  for (let mm = 1; mm <= 12; mm++) { const j = bi.get(o + (mm - 1) * 60); if (j == null || j < 700) continue; const t = B[j].t + 60, c = B[j].c, o1 = B[j].o;
    const k15 = lastClosed(C15, 900, t), k60 = lastClosed(C60, 3600, t); if (k15 < 60 || k60 < 30) continue; const stc = S15[k15], st6 = S60[k60];
    let hi = -1e9, lo = 1e9; for (let q = j - 10; q < j; q++) { hi = Math.max(hi, B[q].h); lo = Math.min(lo, B[q].l); } let ar = 0, va = 0; for (let q = j - 14; q < j; q++) { ar += (B[q].h - B[q].l) / 14; va += B[q].v / 14; }
    let pv = 0, vv = 0; for (let q = j - 4; q <= j; q++) { pv += B[q].v * Math.sign(B[q].c - B[q].o); vv += B[q].v; } const press = vv ? pv / vv : 0;
    const mvs = C15.slice(Math.max(0, k15 - 679), k15 + 1).map(b => Math.abs(b.c - b.o)), med = [...mvs].sort((x, y) => x - y)[Math.floor(mvs.length / 2)], wild = mvs.slice(-8).reduce((x, y) => x + y, 0) / 8 > 1.5 * med;
    const h60 = C60.slice(k60 - 14, k60 + 1), a15 = h60.reduce((s, b) => s + b.h - b.l, 0) / h60.length; let ZK = null; try { ZK = E.keyZones(C15.slice(k15 - 119, k15 + 1), C60.slice(k60 - 119, k60 + 1), C60[k60].c, null, null); } catch (e) { }
    let best = null; for (const d of [1, -1]) { const zOpp = ZK && (d > 0 ? ZK.sup : ZK.dem), zz = zOpp && (zOpp.strong || zOpp.near), into = zz && c >= zz.bot - 0.25 * a15 && c <= zz.top + 0.25 * a15;
      const core = (d > 0 ? c > hi + 0.3 * ar : c < lo - 0.3 * ar) && d * (c - B[j - 3].c) > 0 && d * (c - B[j - 1].c) > 0 && d * (B[j - 1].c - B[j - 2].c) > 0;
      const rest = [d * press > 0, Math.abs(c - o1) >= 0.6 * ar, B[j].v > va, d * stc > 0, d * st6 > 0, !wild, !into].filter(Boolean).length; // + 3 core = 10 checks
      const n = (core ? 3 : 0) + rest; if (core && (!best || n > best.n)) best = { d, n }; }
    if (!best || best.n < 9) continue; const grade = best.n >= 10 - 0 && best.n === 10 ? 'A+' : 'A'; const kk = kAt(mm); if (!kk) break;
    const ask = best.d > 0 ? kk[1] : 1 - kk[2], won = (best.d > 0) === (m.res === 'yes'); out.push({ t: o, mm, n: best.n, d: best.d, ask, won, pnl: (won ? 1 : 0) - ask - fee(ask) }); break; } }
const T0 = out[0].t, T1 = out.at(-1).t + 1, per = t => Math.min(4, Math.floor((t - T0) / ((T1 - T0) / 5))), c = v => (v >= 0 ? '+' : '') + (100 * v).toFixed(1) + 'c', S = a => a.reduce((s, x) => s + x.pnl, 0);
const show = (n, a) => { if (a.length < 15) return console.log(n.padEnd(34), a.length, 'bets'); const P = [0, 1, 2, 3, 4].map(k => a.filter(x => per(x.t) === k));
  console.log(n.padEnd(34), String(a.length).padStart(5), 'bets', `won ${Math.round(100 * a.filter(x => x.won).length / a.length)}%`, `avg ask ${Math.round(100 * a.reduce((s, x) => s + x.ask, 0) / a.length)}c`, '| per bet', c(S(a) / a.length), '| periods', P.map(p => p.length ? c(S(p) / p.length) : '-').join(' ')); };
console.log(`${M.length} markets, first A call per market (9 or 10 of 10 checks without the tape), real ask + fee, hold`);
show('A calls (9-10/10)', out); show('10/10 only', out.filter(x => x.n === 10)); show('9/10', out.filter(x => x.n === 9));
for (const [a, b] of [[0, 0.5], [0.5, 0.65], [0.65, 0.8], [0.8, 0.9], [0.9, 1]]) show(`ask ${a * 100}-${b * 100}c`, out.filter(x => x.ask >= a && x.ask < b));
for (const [a, b] of [[1, 4], [5, 8], [9, 12]]) show(`minute ${a}-${b}`, out.filter(x => x.mm >= a && x.mm <= b));
