// CALL ACCURACY (Dec 7, Salim: "LONG A 10/11 at the top, you can't be serious - how accurate are the calls?"). The app's 11-check
// LONG/SHORT calls (same code as index.html liveRules / scripts/robot.mjs; the live trade-tape check has no history, so 10 checks:
// A = core 3 + 9-10, B = core 3 + 7-8) on every closed 1-min candle of 66 days of Coinbase BTC (research/kalshi_lab/data/btc1m.json.gz).
// Same side at most once per 20 min. Scored by the price move 5 and 15 minutes later, minus nothing (direction accuracy only).
// Variants: room to the next 1-min zone in the way; not chasing (price far from the 30-min extreme); the OPPOSITE side (fade).
import fs from 'fs'; import zlib from 'zlib'; import { createRequire } from 'module';
const E = createRequire(import.meta.url)('../engine.js');
const B = JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL('./kalshi_lab/data/btc1m.json.gz', import.meta.url)))).map(r => ({ t: r[0], o: r[1], h: r[2], l: r[3], c: r[4], v: r[5] }));
const agg = g => { const c = []; for (const b of B) { const k = Math.floor(b.t / g) * g, x = c[c.length - 1]; if (!x || x.t !== k) c.push({ t: k, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v }); else { x.h = Math.max(x.h, b.h); x.l = Math.min(x.l, b.l); x.c = b.c; x.v += b.v; } } return c; };
const C15 = agg(900), C60 = agg(3600), S15 = E.supertrend(C15).dir, S60 = E.supertrend(C60).dir;
const lastClosed = (C, g, t) => { let lo = 0, hi = C.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (C[m].t + g <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
const calls = []; const lastT = { 1: 0, '-1': 0 };
for (let j = 700; j < B.length - 16; j++) { const t = B[j].t + 60, c = B[j].c, o1 = B[j].o; const k15 = lastClosed(C15, 900, t), k60 = lastClosed(C60, 3600, t); if (k15 < 60 || k60 < 30) continue;
  let hi = -1e9, lo = 1e9; for (let q = j - 10; q < j; q++) { hi = Math.max(hi, B[q].h); lo = Math.min(lo, B[q].l); } let ar = 0, va = 0; for (let q = j - 14; q < j; q++) { ar += (B[q].h - B[q].l) / 14; va += B[q].v / 14; }
  let best = null; for (const d of [1, -1]) { if (!(d > 0 ? c > hi + 0.3 * ar : c < lo - 0.3 * ar) || !(d * (c - B[j - 3].c) > 0) || !(d * (c - B[j - 1].c) > 0 && d * (B[j - 1].c - B[j - 2].c) > 0)) continue; best = { d }; }
  if (!best || t - lastT[best.d] <= 1200) continue; const d = best.d;
  let pv = 0, vv = 0; for (let q = j - 4; q <= j; q++) { pv += B[q].v * Math.sign(B[q].c - B[q].o); vv += B[q].v; } const press = vv ? pv / vv : 0;
  const mvs = C15.slice(Math.max(0, k15 - 679), k15 + 1).map(b => Math.abs(b.c - b.o)), med = [...mvs].sort((x, y) => x - y)[Math.floor(mvs.length / 2)], wild = mvs.slice(-8).reduce((x, y) => x + y, 0) / 8 > 1.5 * med;
  const h60 = C60.slice(k60 - 14, k60 + 1), a15 = h60.reduce((s, b) => s + b.h - b.l, 0) / h60.length; let ZK = null; try { ZK = E.keyZones(C15.slice(k15 - 119, k15 + 1), C60.slice(k60 - 119, k60 + 1), C60[k60].c, null, null); } catch (e) { }
  const zOpp = ZK && (d > 0 ? ZK.sup : ZK.dem), zz = zOpp && (zOpp.strong || zOpp.near), into = zz && c >= zz.bot - 0.25 * a15 && c <= zz.top + 0.25 * a15;
  const n = 3 + [d * press > 0, Math.abs(c - o1) >= 0.6 * ar, B[j].v > va, d * S15[k15] > 0, d * S60[k60] > 0, !wild, !into].filter(Boolean).length; if (n < 8) continue; // B = 8-9/10 (7-8/11 live), A = 10/10 (9+/11)
  lastT[d] = t; const h1 = B.slice(j - 120, j); let Z1 = null; try { Z1 = E.keyZones(h1, h1, c, null, null); } catch (e) { }
  const opp1 = Z1 && (d > 0 ? Z1.sup.near : Z1.dem.near), room = opp1 ? (d > 0 ? opp1.bot - c : c - opp1.top) : null;
  let h30 = -1e9, l30 = 1e9; for (let q = j - 30; q <= j; q++) { h30 = Math.max(h30, B[q].h); l30 = Math.min(l30, B[q].l); } const run = d > 0 ? (c - l30) / ar : (h30 - c) / ar; // how far it already ran in 30 min (in 1-min ranges)
  calls.push({ t, d, n, A: n >= 10, m5: (B[j + 5].c - c) * d, m15: (B[j + 15].c - c) * d, room, rr: room == null ? 99 : room / ar, run }); }
const T0 = calls[0].t, T1 = calls.at(-1).t + 1, per = t => Math.min(3, Math.floor((t - T0) / ((T1 - T0) / 4)));
const sh = (name, a, fade) => { if (a.length < 20) return console.log(name.padEnd(40), a.length, 'calls'); const s = fade ? -1 : 1; const w = k => Math.round(100 * a.filter(x => s * x[k] > 0).length / a.length);
  const av = a.reduce((q, x) => q + s * x.m15, 0) / a.length, P = [0, 1, 2, 3].map(k => a.filter(x => per(x.t) === k)).map(p => p.length ? Math.round(p.reduce((q, x) => q + s * x.m15, 0) / p.length) : '-');
  console.log(name.padEnd(40), String(a.length).padStart(5), `right 5m ${w('m5')}%  15m ${w('m15')}%  avg 15m $${Math.round(av)}`.padEnd(40), '| quarters $' + P.join(' $')); };
console.log(`Coinbase 1-min ${new Date(T0 * 1000).toISOString().slice(0, 10)} to ${new Date(T1 * 1000).toISOString().slice(0, 10)}; one call per side per 20 min`);
const A = calls.filter(x => x.A), Bc = calls.filter(x => !x.A);
sh('ALL A+B calls', calls); sh('A calls', A); sh('B calls', Bc); sh('LONG', calls.filter(x => x.d > 0)); sh('SHORT', calls.filter(x => x.d < 0));
sh('OPPOSITE side of every call (fade)', calls, true); sh('OPPOSITE of A calls', A, true);
for (const r of [1, 2, 3]) sh(`room to next 1-min zone >= ${r}x 1-min range`, calls.filter(x => x.rr >= r)); sh('room < 1x (running into a 1-min zone)', calls.filter(x => x.rr < 1));
for (const [a, b] of [[0, 3], [3, 5], [5, 8], [8, 99]]) sh(`already ran ${a}-${b}x 1-min range in 30 min`, calls.filter(x => x.run >= a && x.run < b));
sh('room >=2x AND ran < 5x', calls.filter(x => x.rr >= 2 && x.run < 5));
