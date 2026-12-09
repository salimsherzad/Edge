// CALLS stream test (v11.65, Salim Dec 9): the app's chart calls (turn + zone reject, 1-min version from scripts/calls.mjs) with
// confluence 5+ (of the 10 checks that have history: the live trade-tape check can't be replayed), bet the call's side on the open
// KXBTC15M market at the REAL ask that minute, only if the ask is <= 60c and more than 3 minutes remain; first call per market, hold, Kalshi fee.
import fs from 'fs'; import zlib from 'zlib'; import { createRequire } from 'module'; import { fee } from './rules.mjs'; import * as CL from '../../scripts/calls.mjs';
const E = createRequire(import.meta.url)('../../engine.js'); const D = new URL('./data/', import.meta.url).pathname, rd = f => JSON.parse(zlib.gunzipSync(fs.readFileSync(D + f)));
const B = rd('btc1m.json.gz').map(r => ({ t: r[0], o: r[1], h: r[2], l: r[3], c: r[4], v: r[5] })), bi = new Map(B.map((b, i) => [b.t, i]));
const K = rd('candles.json.gz'), M = rd('markets.json.gz').filter(m => m.res === 'yes' || m.res === 'no').sort((a, b) => a.o < b.o ? -1 : 1);
const agg = g => { const c = []; for (const b of B) { const k = Math.floor(b.t / g) * g, x = c[c.length - 1]; if (!x || x.t !== k) c.push({ t: k, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v }); else { x.h = Math.max(x.h, b.h); x.l = Math.min(x.l, b.l); x.c = b.c; x.v += b.v; } } return c; };
const C5 = agg(300), C15 = agg(900), C60 = agg(3600);
const lastClosed = (C, g, t) => { let lo = 0, hi = C.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (C[m].t + g <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
const ZC = new Map(); const out = [], allCalls = [];
for (const m of M) { const o = Date.parse(m.o) / 1000, cs = K[m.t]; if (!cs) continue; const kAt = mm => { let r = null; for (const c of cs) { if (c[0] <= o + mm * 60) r = c; else break; } return r && r[1] && r[2] ? r : null; };
  for (let mm = 1; mm <= 11; mm++) { const j = bi.get(o + (mm - 1) * 60); if (j == null || j < 700) continue; const t = B[j].t + 60;
    const k15 = lastClosed(C15, 900, t), k60 = lastClosed(C60, 3600, t), k5 = lastClosed(C5, 300, t); if (k15 < 120 || k60 < 120) continue;
    const c15 = C15.slice(k15 - 679 < 0 ? 0 : k15 - 679, k15 + 1), c60 = C60.slice(k60 - 119, k60 + 1);
    let call = CL.turn(B, j);
    if (!call) { const kz = j - 4; let Z = ZC.get(kz); if (!Z) { const tz = B[kz].t + 60; Z = CL.chartZones(E, B, kz, C5.slice(0, lastClosed(C5, 300, tz) + 1), C15.slice(0, lastClosed(C15, 900, tz) + 1), C60.slice(0, lastClosed(C60, 3600, tz) + 1)); ZC.set(kz, Z); if (ZC.size > 50) ZC.delete(ZC.keys().next().value); } call = CL.zoneReject(B, j, Z); }
    if (!call) continue; const ev = CL.checks11(E, B, j, c15, c60, B[j].c, 0), n = ev[call.d].n; const kk = kAt(mm); if (!kk) continue;
    const ask = call.d > 0 ? kk[1] : 1 - kk[2], won = (call.d > 0) === (m.res === 'yes'); const row = { t: o, mm, n, kind: call.kind, d: call.d, ask, won, pnl: (won ? 1 : 0) - ask - fee(ask) }; allCalls.push(row);
    if (n >= 5 && ask <= 0.6 && ask > 0.02) { out.push(row); break; } } }
const T0 = M[0] && Date.parse(M[0].o) / 1000, T1 = Date.parse(M.at(-1).o) / 1000 + 1, per = t => Math.min(4, Math.floor((t - T0) / ((T1 - T0) / 5))), c = v => (v >= 0 ? '+' : '') + (100 * v).toFixed(1) + 'c', S = a => a.reduce((s, x) => s + x.pnl, 0);
const days = (T1 - T0) / 86400;
const show = (nm, a) => { if (!a.length) return console.log(nm, 0); const P = [0, 1, 2, 3, 4].map(k => a.filter(x => per(x.t) === k));
  console.log(nm.padEnd(30), String(a.length).padStart(5), 'bets', (a.length / days).toFixed(1) + '/day', `won ${Math.round(100 * a.filter(x => x.won).length / a.length)}%`, `avg ask ${Math.round(100 * a.reduce((s, x) => s + x.ask, 0) / a.length)}c`, '| per bet', c(S(a) / a.length), `| at $20 a bet: $${(a.reduce((s, x) => s + x.pnl / x.ask * 20, 0)).toFixed(0)}`, '| by fifths', P.map(p => p.length ? c(S(p) / p.length) : '-').join(' ')); };
console.log(`${M.length} markets, ${days.toFixed(0)} days. CALLS stream: first call per market with confluence 5+/10, ask <= 60c, minutes 1-11, real ask + fee, hold`);
show('ALL (the stream)', out); show('  turn', out.filter(x => x.kind === 'turn')); show('  demand reject', out.filter(x => x.kind === 'demand reject')); show('  supply reject', out.filter(x => x.kind === 'supply reject'));
show('  A (7+)', out.filter(x => x.n >= 7)); show('  B (5-6)', out.filter(x => x.n < 7));
show('every call, any price/conf', allCalls);
fs.writeFileSync(new URL('./calls_test_result.json', import.meta.url), JSON.stringify({ run: new Date().toISOString(), days: +days.toFixed(1), bets: out.length, won: out.filter(x => x.won).length, perBetCents: +(100 * S(out) / out.length).toFixed(1), dollarsAt20: +out.reduce((s, x) => s + x.pnl / x.ask * 20, 0).toFixed(0) }, null, 1));
