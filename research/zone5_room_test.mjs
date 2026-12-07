// SALIM'S 5-MIN ZONE ROBOT (Dec 7): every 5 minutes, look at supply/demand zones (5-min + 15-min candles, engine keyZones, built only
// from candles closed BEFORE the signal candle). Rejection of a zone = trade the other way; a strong close through a zone = trade the
// same way. ROOM: only trade when the next opposite zone is at least ROOM x risk away (target = just before that zone).
// TIME: out after HOLD 5-min candles; optional session filter. Coinbase BTC-USD, $30 per BTC cost, one trade at a time.
// Control: random entries with the same stop/target method. Run: node research/zone5_room_test.mjs
import fs from 'fs'; import zlib from 'zlib'; import { createRequire } from 'module';
const E = createRequire(import.meta.url)('../engine.js');
const { c5, c15 } = JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL('./data5.json.gz', import.meta.url))));
const COST = +(process.env.COST ?? 30); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const atrAt = (j, n = 14) => { let a = 0; for (let q = j - n; q < j; q++) a += (c5[q].h - c5[q].l) / n; return a; };
// precompute zones at every 5-min bar (expensive part, done once)
const Z = new Array(c5.length); let k15 = 0;
for (let j = 300; j < c5.length; j++) { const t = c5[j].t; while (k15 < c15.length && c15[k15].t + 900 <= t) k15++;
  const lo = c5.slice(j - 120, j), hi = c15.slice(Math.max(0, k15 - 120), k15); try { Z[j] = E.keyZones(lo, hi, c5[j - 1].c, null, null); } catch (e) { } }
function signal(j) { const z = Z[j]; if (!z) return null; const b = c5[j], a = atrAt(j); const dem = z.dem.near, sup = z.sup.near; const body = Math.abs(b.c - b.o);
  if (dem && b.l <= dem.top && b.c > dem.top && b.c > b.o) return { d: 1, stop: Math.min(b.l, dem.bot) - 0.1 * a, kind: 'reject demand' };
  if (sup && b.h >= sup.bot && b.c < sup.bot && b.c < b.o) return { d: -1, stop: Math.max(b.h, sup.top) + 0.1 * a, kind: 'reject supply' };
  if (sup && b.c > sup.top && b.o < sup.top && body >= 0.6 * a) return { d: 1, stop: sup.bot - 0.1 * a, kind: 'break supply' };
  if (dem && b.c < dem.bot && b.o > dem.bot && body >= 0.6 * a) return { d: -1, stop: dem.top + 0.1 * a, kind: 'break demand' };
  return null; }
function room(j, d, e) { const z = Z[j]; if (!z) return null; const L = (d > 0 ? z.sup.list : z.dem.list) || []; let best = null;
  for (const q of L) { const edge = d > 0 ? q.bot : q.top; const dist = (edge - e) * d; if (dist > 0 && (best == null || dist < best)) best = dist; } return best; }
const etH = t => (new Date(t * 1000).getUTCHours() + 19) % 24; // ET (EST)
function run(o, random) { const tr = []; let free = 0;
  for (let j = 300; j < c5.length - o.hold - 1; j++) { if (j < free) continue; const b = c5[j]; let s;
    if (random) { if (rnd() > 0.03) continue; const d = rnd() < 0.5 ? 1 : -1, a = atrAt(j); s = { d, stop: b.c - d * 1.2 * a, kind: 'random' }; } else s = signal(j);
    if (!s) continue; if (o.kinds && !o.kinds.includes(s.kind.split(' ')[0])) continue; if (o.sess && !o.sess(etH(b.t))) continue;
    const e = b.c, R = Math.abs(e - s.stop); if (R < 15) continue; const rm = room(j, s.d, e);
    let tp; if (o.target === 'zone') { if (rm == null) { if (o.needZone) continue; tp = e + s.d * o.fix * R; } else { if (rm - 0.1 * R < o.room * R) continue; tp = e + s.d * (rm - 0.1 * R); } }
    else { if (o.room && (rm != null && rm < o.room * R)) continue; tp = e + s.d * o.fix * R; }
    let px = null, k = j + 1; for (; k <= j + o.hold; k++) { const x = c5[k]; if (s.d > 0 ? x.l <= s.stop : x.h >= s.stop) { px = s.stop; break; } if (s.d > 0 ? x.h >= tp : x.l <= tp) { px = tp; break; } }
    if (px == null) { k = j + o.hold; px = c5[k].c; }
    const usd = (px - e) * s.d - COST; tr.push({ t: b.t, kind: s.kind, R: usd / (R + COST), won: usd > 0 }); free = k + 1; }
  return tr; }
const T0 = c5[300].t, T1 = c5.at(-1).t, per = t => Math.min(3, Math.floor((t - T0) / ((T1 - T0) / 4)));
const m = x => x.length ? x.reduce((s, y) => s + y.R, 0) / x.length : 0, f = v => (v >= 0 ? '+' : '') + v.toFixed(2);
const show = (n, a) => { if (!a.length) return console.log(n.padEnd(34), 'no trades'); const P = [0, 1, 2, 3].map(k => a.filter(x => per(x.t) === k));
  console.log(n.padEnd(34), String(a.length).padStart(5), 'tr', `won ${Math.round(100 * a.filter(x => x.won).length / a.length)}%`.padEnd(8), `${f(m(a))}R`, '| quarters', P.map(p => f(m(p))).join(' ')); };
console.log(`Coinbase 5-min BTC ${new Date(T0 * 1000).toISOString().slice(0, 10)} to ${new Date(T1 * 1000).toISOString().slice(0, 10)}, $${COST}/BTC, R = risk incl. cost`);
const US = h => h >= 8 && h < 17, ASIA = h => h >= 20 || h < 3;
const V = [
  ['A no room filter, 2R, 30 min', { target: 'fix', fix: 2, room: 0, hold: 6 }],
  ['B room >=1.5R to next zone, 30m', { target: 'zone', fix: 2, room: 1.5, hold: 6 }],
  ['C room >=2R, 60 min', { target: 'zone', fix: 2, room: 2, hold: 12 }],
  ['D room >=3R, 60 min', { target: 'zone', fix: 2, room: 3, hold: 12 }],
  ['E room >=2R, zone must exist, 60m', { target: 'zone', fix: 2, room: 2, hold: 12, needZone: 1 }],
  ['F room >=2R, 60m, US hours only', { target: 'zone', fix: 2, room: 2, hold: 12, sess: US }],
  ['G room >=2R, 60m, Asia only', { target: 'zone', fix: 2, room: 2, hold: 12, sess: ASIA }],
  ['H rejections only, room>=2R, 60m', { target: 'zone', fix: 2, room: 2, hold: 12, kinds: ['reject'] }],
  ['I breaks only, room>=2R, 60m', { target: 'zone', fix: 2, room: 2, hold: 12, kinds: ['break'] }],
];
for (const [n, o] of V) { const T = run(o, false); show(n, T); if (n[0] === 'C') for (const k of ['reject demand', 'reject supply', 'break supply', 'break demand']) show('   ' + k, T.filter(x => x.kind === k)); }
seed = 7; show('RANDOM (1.2 ATR stop, 2R, 60m)', run({ target: 'fix', fix: 2, room: 0, hold: 12 }, true));
seed = 11; show('RANDOM + room>=2R, 60m', run({ target: 'zone', fix: 2, room: 2, hold: 12 }, true));
