// RULES signal by session (Dec 10). Live practice: Rules in New York hours (8am-4pm ET) 4/11, -$19.48; other sessions 14/15, +$78.
// Question: is NY really worse for the Rules signal on months of data, and does any NY change help in BOTH halves without hurting others?
// Replays scripts/robot.mjs RULES SIGNAL on Coinbase 1-minute candles (fetch: node research/fetch_1m.mjs 150 btc1m_150d.json.gz).
// Same checks, grades (core 3 + B>=7 / A>=9 of 11), 20-min same-side spacing, one open rules trade, stop 1.2x / target 2x the hourly
// mean range, 4h time exit, entry at the NEXT minute's open, $30 per BTC, B = half risk. Results in R (risk units, cost included).
// Two approximations (no history for them): 'Real order flow 1.5x' = volume-weighted close location of the last 3 minutes >= +0.2
// (<= -0.2 for shorts); FLOW=1 / FLOW=0 force it always on / off to bound the error; 'Not into a zone' = always true. Usage: node research/rules_session_test.mjs btc1m_150d.json.gz
import fs from 'fs'; import zlib from 'zlib'; import { createRequire } from 'module';
const E = createRequire(import.meta.url)('../engine.js');
const B = JSON.parse(zlib.gunzipSync(fs.readFileSync(process.argv[2] || 'btc1m_150d.json.gz'))).map(([t, o, h, l, c, v]) => ({ t, o, h, l, c, v }));
const COST = 30;
const agg = g => { const m = new Map(); for (const b of B) { const k = Math.floor(b.t / g) * g; const x = m.get(k); if (!x) m.set(k, { t: k, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v }); else { x.h = Math.max(x.h, b.h); x.l = Math.min(x.l, b.l); x.c = b.c; x.v += b.v; } } return [...m.values()].sort((a, b) => a.t - b.t); };
const c15 = agg(900), c60 = agg(3600), st15 = E.supertrend(c15).dir, st60 = E.supertrend(c60).dir;
const lb = (arr, t, g) => { let lo = 0, hi = arr.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m].t + g <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
const wildAt = []; for (let i = 0; i < c15.length; i++) { const w = c15.slice(Math.max(0, i - 679), i + 1).map(b => Math.abs(b.c - b.o)); const med = [...w].sort((x, y) => x - y)[Math.floor(w.length / 2)]; wildAt.push(w.slice(-8).reduce((x, y) => x + y, 0) / 8 > 1.5 * med); }
const atrMean = t => { const i = lb(c60, t, 3600); const c = c60.slice(Math.max(0, i - 14), i + 1); return c.length ? c.reduce((s, b) => s + b.h - b.l, 0) / c.length : 0; };
const etH = t => { const p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: 'numeric', weekday: 'short', hour12: false }).formatToParts(new Date(t * 1000)); const g = k => p.find(x => x.type === k).value; return { h: +g('hour') % 24, m: +g('minute'), wd: g('weekday') }; };
// 1) every graded signal (same as the robot, evaluated at each minute close)
const sigs = [], last = { 1: -1e12, '-1': -1e12 };
for (let j = 1500; j < B.length - 1; j++) { const Tn = B[j].t + 60; if (B[j + 1].t !== Tn) continue; // gap
  const i15 = lb(c15, Tn, 900), i60 = lb(c60, Tn, 3600); if (i15 < 50 || i60 < 20) continue; const stc = st15[i15], st6 = st60[i60], a15 = atrMean(Tn); if (!a15) continue;
  let hi = -1e9, lo = 1e9; for (let q = j - 10; q < j; q++) { hi = Math.max(hi, B[q].h); lo = Math.min(lo, B[q].l); } let ar = 0, va = 0; for (let q = j - 14; q < j; q++) { ar += (B[q].h - B[q].l) / 14; va += (B[q].v || 0) / 14; }
  let pv = 0, vv = 0, cl = 0; for (let q = j - 4; q <= j; q++) { pv += B[q].v * Math.sign(B[q].c - B[q].o); vv += B[q].v; } for (let q = j - 2; q <= j; q++) { const r = B[q].h - B[q].l; cl += r ? B[q].v * ((B[q].c - B[q].l) - (B[q].h - B[q].c)) / r : 0; }
  const press = vv ? pv / vv : 0, flow = (B[j].v + B[j - 1].v + B[j - 2].v) ? cl / (B[j].v + B[j - 1].v + B[j - 2].v) : 0, c = B[j].c, o1 = B[j].o, wild = wildAt[i15];
  const ev = {}; for (const d of [1, -1]) { const ck = [d > 0 ? c > hi + 0.3 * ar : c < lo - 0.3 * ar, d * (c - B[j - 3].c) > 0, d * (c - B[j - 1].c) > 0 && d * (B[j - 1].c - B[j - 2].c) > 0,
      d * press > 0, process.env.FLOW === '1' ? true : process.env.FLOW === '0' ? false : d * flow >= 0.2, Math.abs(c - o1) >= 0.6 * ar, B[j].v > va, d * stc > 0, d * st6 > 0, !wild, true];
    const n = ck.filter(Boolean).length, core = ck[0] && ck[1] && ck[2]; ev[d] = { d, n, core }; }
  const best = ev[1].n >= ev[-1].n ? ev[1] : ev[-1]; if (!best.core || best.n < 7) continue;
  if (Tn - last[best.d] <= 20 * 60) continue; last[best.d] = Tn; sigs.push({ j, t: Tn, d: best.d, n: best.n, a15 }); }
// 2) trade them (one rules trade at a time); exit on 1-min candles
const S = B.map(b => b.t), idx = new Map(S.map((t, i) => [t, i]));
function trade(s) { const k = s.j + 1, e = B[k].o, stop = e - s.d * 1.2 * s.a15, tp = e + s.d * 2 * s.a15; let px = null, xt = null;
  for (let q = k; q < B.length; q++) { const x = B[q]; if (x.t - B[k].t >= 4 * 3600) { px = x.o; xt = x.t; break; } if (s.d > 0 ? x.l <= stop : x.h >= stop) { px = stop; xt = x.t + 60; break; } if (s.d > 0 ? x.h >= tp : x.l <= tp) { px = tp; xt = x.t + 60; break; } }
  if (px == null) return null; return { ...s, R: ((px - e) * s.d - COST) / (Math.abs(e - stop) + COST), xt }; }
const isNY = t => { const x = etH(t); return x.h >= 8 && x.h < 16; }, sess = t => { const h = etH(t).h; return h >= 8 && h < 16 ? 'NY' : h >= 2 && h < 8 ? 'London' : h >= 16 && h < 20 ? 'Evening' : 'Asia'; };
const VARIANTS = {
  'a) no change': s => ({ take: s.n >= 7, w: s.n >= 9 ? 1 : 0.5 }),
  'b) skip 8:15-10:00 ET weekdays': s => { const x = etH(s.t), mm = x.h * 60 + x.m, wk = !['Sat', 'Sun'].includes(x.wd); return { take: !(wk && mm >= 495 && mm < 600), w: s.n >= 9 ? 1 : 0.5 }; },
  'c) NY needs +1 check': s => { const ny = isNY(s.t), n = s.n - (ny ? 1 : 0); return { take: n >= 7, w: n >= 9 ? 1 : 0.5 }; },
  'd) half size in NY': s => ({ take: true, w: (s.n >= 9 ? 1 : 0.5) * (isNY(s.t) ? 0.5 : 1) }),
};
function run(rule, rng) { const out = []; let busy = 0; for (const s of sigs) { if (s.t < busy) continue; const r = rule(s, rng); if (!r.take) continue; const T = trade(s); if (!T) continue; out.push({ ...T, Rw: T.R * r.w }); busy = T.xt; } return out; }
const T0 = B[0].t, TE = B.at(-1).t, cut = k => T0 + (TE - T0) * k;
const sum = a => +a.reduce((s, x) => s + x.Rw, 0).toFixed(2), st = a => ({ n: a.length, won: a.length ? Math.round(100 * a.filter(x => x.R > 0).length / a.length) : 0, R: sum(a) });
console.log(`Data: ${B.length} one-minute candles, ${new Date(T0 * 1000).toISOString().slice(0, 10)} to ${new Date(TE * 1000).toISOString().slice(0, 10)}; ${sigs.length} graded signals`);
const res = {};
for (const [name, rule] of Object.entries(VARIANTS)) { const xs = run(rule); const by = {}; for (const ss of ['NY', 'London', 'Evening', 'Asia']) by[ss] = st(xs.filter(x => sess(x.t) === ss));
  const halves = [0, 1].map(h => st(xs.filter(x => x.t >= cut(h / 2) && x.t < cut((h + 1) / 2) + (h ? 1 : 0)))), thirds = [0, 1, 2].map(h => st(xs.filter(x => x.t >= cut(h / 3) && x.t < cut((h + 1) / 3) + (h === 2 ? 1 : 0))));
  const nyH = [0, 1].map(h => st(xs.filter(x => isNY(x.t) && x.t >= cut(h / 2) && x.t < cut((h + 1) / 2) + (h ? 1 : 0))));
  res[name] = { all: st(xs), by, halves, thirds, nyHalves: nyH };
  if (process.env.DUMP && name.startsWith('a)')) { const d = xs.filter(x => x.t >= Date.parse(process.env.DUMP) / 1000); console.log('replay trades since', process.env.DUMP, d.length, 'won', d.filter(x => x.R > 0).length, 'R', sum(d)); for (const x of d) console.log(' ', new Date(x.t * 1000).toISOString().slice(5, 16), x.d, x.n, x.R.toFixed(2)); } console.log(name, JSON.stringify(res[name])); }
// luck check for (b): skip the same number of NY-hour signals at random times (20 runs)
{ const base = run(VARIANTS['a) no change']), b = run(VARIANTS['b) skip 8:15-10:00 ET weekdays']); const skipped = sigs.filter(s => { const x = etH(s.t), mm = x.h * 60 + x.m; return !['Sat', 'Sun'].includes(x.wd) && mm >= 495 && mm < 600; }).length, nyS = sigs.filter(s => isNY(s.t)).length;
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; const R = [];
  for (let k = 0; k < 200; k++) { const drop = new Set(sigs.filter(s => isNY(s.t)).filter(() => rnd() < skipped / nyS).map(s => s.t)); R.push(sum(run(s => ({ take: !drop.has(s.t), w: s.n >= 9 ? 1 : 0.5 })))); }
  R.sort((x, y) => x - y); res.luck = { base: sum(base), b: sum(b), randomSkipMedian: R[100], randomSkipP90: R[180], beatsRandomShare: R.filter(x => x < sum(b)).length / R.length };
  console.log('luck check (b) vs random NY skips of the same size:', JSON.stringify(res.luck)); }
fs.writeFileSync(new URL('./rules_session_results.json', import.meta.url), JSON.stringify(res, null, 1));
