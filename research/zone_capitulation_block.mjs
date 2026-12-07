// ZONE: "no shorts right after a capitulation bounce" test (Ultron market watch, Dec 7).
// Live case: after the Dec 5 low (~40.8k) the robot's Zone shorts lost 3 of 4 while BTC bounced ~18%.
// Rule tested on the LIVE Zone rule (strong zones, strict fill PEN=0.05, target 0.5 hourly moves, stop 0.25 past the far side,
// 1 per direction per 4h + one Zone trade at a time, $30/BTC, same-candle stop+target = STOP):
//   BLOCK-X%: skip a new SHORT for 48h after a daily (UTC) close that is >= X% above the lowest low of the previous 5 days.
//   (mirror, tested too: skip a new LONG for 48h after a daily close >= X% BELOW the 5-day high)
// Scored by thirds, total $, the blocked trades on their own, and the blocked trades vs the same trades at random times.
// Run: node research/fetch_data.mjs; node research/zone_capitulation_block.mjs
import fs from 'fs'; import vm from 'node:vm';
const PEN = 0.05, TPM = 0.5, COST = 30, HOLD = 48 * 3600;
const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL('../engine.js', import.meta.url), 'utf8'), ctx); const E = ctx.window.E;
const { c15, c60 } = JSON.parse(fs.readFileSync(new URL('data.json', import.meta.url)));
const lb = (arr, t, g = 0) => { let lo = 0, hi = arr.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m].t + g <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
const atrAt = t => { const i = lb(c60, t, 3600); const c = c60.slice(Math.max(0, i - 14), i + 1); return c.reduce((s, b) => s + b.h - b.l, 0) / c.length; };
const zones = new Map();
for (let i = 140; i < c60.length; i++) { const t = c60[i].t + 3600; const i15 = lb(c15, t, 900); const K = E.keyZones(c15.slice(i15 - 119, i15 + 1), c60.slice(i - 119, i + 1), c60[i].c, null, null);
  for (const s of ['sup', 'dem']) for (const k of ['near', 'strong']) { const z = K[s][k]; if (!z) continue; const key = s + Math.round(z.top) + '|' + Math.round(z.bot); if (!zones.has(key)) zones.set(key, { ...z, side: s, seen: t, strong: k === 'strong' || z.score >= 6 }); } }
const sim = (j, d, e, stop, tp) => { let k; for (k = j; k < Math.min(c15.length, j + 96); k++) { const x = c15[k]; if (d > 0 ? x.l <= stop : x.h >= stop) return { pnl: -Math.abs(e - stop), exitT: x.t + 900 }; if (d > 0 ? x.h >= tp : x.l <= tp) return { pnl: Math.abs(tp - e), exitT: x.t + 900 }; }
  const x = c15[Math.min(c15.length - 1, k)]; return { pnl: (x.c - e) * d, exitT: x.t + 900 }; };
let T = [];
for (const z of zones.values()) { if (!z.strong) continue; const j0 = lb(c15, z.seen, 900) + 1, d = z.side === 'dem' ? 1 : -1, edge = d > 0 ? z.top : z.bot, far = d > 0 ? z.bot : z.top;
  for (let j = j0; j < c15.length && j <= j0 + 96 * 4; j++) { const b = c15[j]; if (d > 0 ? b.c < far : b.c > far) break;
    if (d > 0 ? b.l <= edge - PEN * atrAt(b.t) : b.h >= edge + PEN * atrAt(b.t)) { const a = atrAt(b.t), stop = far - d * 0.25 * a, tp = edge + d * TPM * a, r = sim(j, d, edge, stop, tp);
      T.push({ t: b.t, d, R: Math.abs(edge - stop), tpD: TPM * a, pnl: r.pnl - COST, exitT: r.exitT }); break; } } }
T.sort((a, b) => a.t - b.t); { const seen = new Set(); T = T.filter(x => { const k = x.d + ':' + x.t; if (seen.has(k)) return false; seen.add(k); return true; }); }
// daily UTC candles from closed 1h candles
const days = []; for (const b of c60) { const d0 = Math.floor(b.t / 86400) * 86400; let D = days.at(-1); if (!D || D.t !== d0) days.push(D = { t: d0, o: b.o, h: b.h, l: b.l, c: b.c, n: 0 }); D.h = Math.max(D.h, b.h); D.l = Math.min(D.l, b.l); D.c = b.c; D.n++; }
const full = days.filter(D => D.n === 24);
const triggers = (X, dir) => { const out = []; for (let i = 5; i < full.length; i++) { const prev = full.slice(i - 5, i); const D = full[i];
  if (dir < 0) { const lo = Math.min(...prev.map(x => x.l), D.l); if (D.c >= lo * (1 + X)) out.push(D.t + 86400); } else { const hi = Math.max(...prev.map(x => x.h), D.h); if (D.c <= hi * (1 - X)) out.push(D.t + 86400); } } return out; };
const blocked = (t, trig) => trig.some(s => t >= s && t < s + HOLD);
const live = (xs, block) => { const last = { 1: -Infinity, '-1': -Infinity }; let busy = 0; return xs.filter(x => { if (block && block(x)) return false; if (x.t < last[x.d] + 4 * 3600) return false; if (x.t < busy) return false; last[x.d] = x.t; busy = Math.max(busy, x.exitT); return true; }); };
const thirds = [0, 1, 2].map(k => c15[Math.floor(k * c15.length / 3)].t).concat(Infinity);
const s = xs => xs.length ? `${String(xs.length).padStart(3)}tr ${String(Math.round(xs.filter(x => x.pnl > 0).length / xs.length * 100)).padStart(3)}% avg $${String(Math.round(xs.reduce((a, x) => a + x.pnl, 0) / xs.length)).padStart(4)} tot $${String(Math.round(xs.reduce((a, x) => a + x.pnl, 0))).padStart(6)}` : '  0';
const rep = (nm, xs) => console.log(nm.padEnd(24), '|', [0, 1, 2].map(k => s(xs.filter(x => x.t >= thirds[k] && x.t < thirds[k + 1]))).join(' || '), '|| ALL', s(xs));
console.log('data', new Date(c15[0].t * 1000).toISOString().slice(0, 10), 'to', new Date(c15.at(-1).t * 1000).toISOString().slice(0, 10), '(per 1 BTC, $30 cost, strict fill)');
const cur = live(T); rep('CURRENT (live rule)', cur);
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
for (const [X, dir] of [[0.05, -1], [0.08, -1], [0.10, -1], [0.05, 1], [0.08, 1]]) { const trig = triggers(X, dir), nm = (dir < 0 ? 'no SHORT' : 'no LONG') + ` ${X * 100}% 48h`;
  const v = live(T, x => x.d === dir && blocked(x.t, trig)); rep(nm + ` (${trig.length}d)`, v);
  const sk = cur.filter(x => !v.includes(x)); rep('  trades it removes', sk);
  const base = []; for (const tr of sk) for (let r = 0; r < 5; r++) { const j = 200 + Math.floor(rnd() * (c15.length - 400)), e = c15[j].c, o = sim(j + 1, tr.d, e, e - tr.d * tr.R, e + tr.d * tr.tpD); base.push({ t: c15[j].t, pnl: o.pnl - COST }); }
  rep('  same trades, random x5', base); }
