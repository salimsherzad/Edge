// FAILED BREAKOUT at Zone (Vision's suggestion, Dec 12; traders call it a "swing failure" / "turtle soup at a zone"):
// after price sweeps THROUGH a strong supply zone (15m high above the zone's top) and the same 15m candle CLOSES back below the zone's
// bottom, short at the NEXT candle's open (mirror for demand). Stop 0.1 hourly move past the sweep extreme, target 0.5 hourly move
// (same target as Zone), max 24h, $30/BTC, same-candle stop+target = stop. First sweep of each zone only; max 1 per direction per 4h.
// Control: the same direction, stop and target distances at random times. Same zones as zone_trend_veto.mjs.
// Run: node research/fetch_data.mjs; node research/zone_failed_breakout.mjs
import fs from 'fs'; import vm from 'node:vm';
const PEN = 0.05, TPM = 0.5, COST = 30;
const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL('../engine.js', import.meta.url), 'utf8'), ctx); const E = ctx.window.E;
const { c15, c60 } = JSON.parse(fs.readFileSync(new URL('data.json', import.meta.url)));
const lb = (arr, t, g = 0) => { let lo = 0, hi = arr.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m].t + g <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
const atrAt = t => { const i = lb(c60, t, 3600); const c = c60.slice(Math.max(0, i - 14), i + 1); return c.reduce((s, b) => s + b.h - b.l, 0) / c.length; };
const zones = new Map();
for (let i = 140; i < c60.length; i++) { const t = c60[i].t + 3600; const i15 = lb(c15, t, 900); const K = E.keyZones(c15.slice(i15 - 119, i15 + 1), c60.slice(i - 119, i + 1), c60[i].c, null, null);
  for (const s of ['sup', 'dem']) for (const k of ['near', 'strong']) { const z = K[s][k]; if (!z) continue; const key = s + Math.round(z.top) + '|' + Math.round(z.bot); if (!zones.has(key)) zones.set(key, { ...z, side: s, seen: t, strong: k === 'strong' || z.score >= 6 }); } }
const sim = (j, d, e, stop, tp) => { let k; for (k = j; k < Math.min(c15.length, j + 96); k++) { const x = c15[k]; if (d > 0 ? x.l <= stop : x.h >= stop) return { pnl: -Math.abs(e - stop), exitT: x.t + 900 }; if (d > 0 ? x.h >= tp : x.l <= tp) return { pnl: Math.abs(tp - e), exitT: x.t + 900 }; }
  const x = c15[Math.min(c15.length - 1, k)]; return { pnl: (x.c - e) * d, exitT: x.t + 900 }; };
const gate = xs => { let busy = 0; return xs.filter(x => { if (x.t < busy) return false; busy = Math.max(busy, x.exitT); return true; }); };
const thirds = [0, 1, 2].map(k => c15[Math.floor(k * c15.length / 3)].t).concat(Infinity);
const tot = xs => xs.reduce((a, x) => a + x.pnl, 0);
const s = xs => xs.length ? `${String(xs.length).padStart(3)}tr ${String(Math.round(xs.filter(x => x.pnl > 0).length / xs.length * 100)).padStart(3)}% avg $${String(Math.round(tot(xs) / xs.length)).padStart(4)} tot $${String(Math.round(tot(xs))).padStart(6)}` : '  0';
const by3 = xs => [0, 1, 2].map(k => xs.filter(x => x.t >= thirds[k] && x.t < thirds[k + 1]));
const rep = (nm, xs) => console.log(nm.padEnd(30), '|', by3(xs).map(s).join(' || '), '|| ALL', s(xs));
const F = [];
for (const z of zones.values()) { if (!z.strong) continue; const j0 = lb(c15, z.seen, 900) + 1, d = z.side === 'dem' ? 1 : -1, edge = d > 0 ? z.top : z.bot, far = d > 0 ? z.bot : z.top;
  for (let j = j0; j < c15.length - 1 && j <= j0 + 96 * 4; j++) { const b = c15[j];
    const swept = d > 0 ? b.l < far : b.h > far; if (!swept) continue;
    if (d > 0 ? b.c > edge : b.c < edge) { const a = atrAt(b.t), x = c15[j + 1], e = x.o, ext = d > 0 ? b.l : b.h, stop = ext - d * 0.1 * a, tp = e + d * 0.5 * a;
      if ((e - stop) * d <= 0) break; const r = sim(j + 1, d, e, stop, tp); F.push({ t: x.t, d, R: Math.abs(e - stop), tpD: 0.5 * a, pnl: r.pnl - COST, exitT: r.exitT }); }
    break; } }
F.sort((a, b) => a.t - b.t); const lst = { 1: -Infinity, '-1': -Infinity }; const fb = gate(F.filter(x => { if (x.t < lst[x.d] + 4 * 3600) return false; lst[x.d] = x.t; return true; }));
console.log('data', new Date(c15[0].t * 1000).toISOString().slice(0, 10), 'to', new Date(c15.at(-1).t * 1000).toISOString().slice(0, 10), '(per 1 BTC, $30 cost)');
rep('FAILED BREAKOUT (all)', fb); rep('  shorts (supply)', fb.filter(x => x.d < 0)); rep('  longs (demand)', fb.filter(x => x.d > 0));
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const rand = fb.flatMap(tr => Array.from({ length: 10 }, () => { const j = 200 + Math.floor(rnd() * (c15.length - 400)), e = c15[j].o, o = sim(j, tr.d, e, e - tr.d * tr.R, e + tr.d * tr.tpD); return { t: c15[j].t, pnl: (o.pnl - COST) / 10 }; }));
rep('RANDOM same distances (avg of 10)', rand);
const r3 = by3(fb).map(tot), rr3 = by3(rand).map(tot); const pass = tot(fb) > 0 && r3.filter(v => v > 0).length >= 2 && r3.every((v, k) => v > rr3[k] || v > 0) && tot(fb) > tot(rand);
console.log('by third $', r3.map(Math.round), 'random', rr3.map(Math.round), pass ? 'PASS (practice candidate)' : 'FAIL');
fs.writeFileSync(new URL('zone_failed_breakout_results.json', import.meta.url), JSON.stringify({ n: fb.length, won: fb.filter(x => x.pnl > 0).length, total: Math.round(tot(fb)), thirds: r3.map(Math.round), random: rr3.map(Math.round), pass }, null, 1));
