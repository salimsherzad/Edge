// ZONE: A-grade SIZE (2x risk) for Zone trades in the first hour of the US cash session, at EQUAL total risk (Vision, Dec 7).
// Same live Zone rule + strict fill + $30/BTC as zone_us_open.mjs. Results in R (each trade risks 1 unit; open-hour trades 2 units,
// all others scaled down so total risk is unchanged). Compared by thirds, drawdown, and vs the same boost given to random trades.
// Run: node research/fetch_data.mjs; node research/zone_open_sizing.mjs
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

const live = (xs, block) => { const last = { 1: -Infinity, '-1': -Infinity }; let busy = 0; return xs.filter(x => { if (block && block(x)) return false; if (x.t < last[x.d] + 4 * 3600) return false; if (x.t < busy) return false; last[x.d] = x.t; busy = Math.max(busy, x.exitT); return true; }); };
const thirds = [0, 1, 2].map(k => c15[Math.floor(k * c15.length / 3)].t).concat(Infinity);
const open = t => (t < Date.UTC(2026, 10, 1) / 1000 ? 13 * 60 + 30 : 14 * 60 + 30);
const min = t => { const d = new Date(t * 1000); return d.getUTCHours() * 60 + d.getUTCMinutes(); }, wk = t => { const g = new Date(t * 1000).getUTCDay(); return g > 0 && g < 6; };
const inOpen = x => wk(x.t) && min(x.t) >= open(x.t) && min(x.t) < open(x.t) + 60;
const cur = live(T).map(x => ({ ...x, r: x.pnl / x.R }));
const M = +(process.argv[2] || 2), N = cur.length, boost = cur.map(inOpen), nb = boost.filter(Boolean).length, k = N / (N + (M - 1) * nb); // 2x for boosted, k for all, total risk = N
const run = (b) => { const w = b.map(v => (v ? M : 1) * k); let eq = 0, pk = 0, dd = 0; const per = [0, 0, 0];
  cur.forEach((x, i) => { eq += x.r * w[i]; pk = Math.max(pk, eq); dd = Math.max(dd, pk - eq); for (let q = 0; q < 3; q++) if (x.t >= thirds[q] && x.t < thirds[q + 1]) per[q] += x.r * w[i]; });
  return { tot: eq, dd, per }; };
const base = (() => { let eq = 0, pk = 0, dd = 0; const per = [0, 0, 0]; cur.forEach(x => { eq += x.r; pk = Math.max(pk, eq); dd = Math.max(dd, pk - eq); for (let q = 0; q < 3; q++) if (x.t >= thirds[q] && x.t < thirds[q + 1]) per[q] += x.r; }); return { tot: eq, dd, per }; })();
const f = o => `total ${o.tot.toFixed(1)}R | thirds ${o.per.map(v => v.toFixed(1)).join(' / ')} | max drop ${o.dd.toFixed(1)}R`;
console.log('data', new Date(c15[0].t * 1000).toISOString().slice(0, 10), 'to', new Date(c15.at(-1).t * 1000).toISOString().slice(0, 10), `| ${N} live Zone trades, ${nb} in the US open hour`);
const ob = cur.filter(inOpen); console.log('open-hour trades:', ob.length, 'won', Math.round(ob.filter(x => x.r > 0).length / ob.length * 100) + '%', 'avg', (ob.reduce((a, x) => a + x.r, 0) / ob.length).toFixed(2) + 'R', '| thirds n', [0, 1, 2].map(q => ob.filter(x => x.t >= thirds[q] && x.t < thirds[q + 1]).length).join('/'));
console.log('CURRENT (equal size) ', f(base)); const B = run(boost); console.log(`OPEN HOUR ${M}x, same risk`, f(B));
let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648; const R = [];
for (let s = 0; s < 2000; s++) { const idx = new Set(); while (idx.size < nb) idx.add(Math.floor(rnd() * N)); R.push(run(cur.map((_, i) => idx.has(i)))); }
const pct = (a, v) => a.filter(x => x < v).length / a.length; const tots = R.map(x => x.tot).sort((a, b) => a - b);
console.log(`RANDOM ${nb} trades ${M}x (2000 runs): median total ${tots[1000].toFixed(1)}R, 95th pct ${tots[1900].toFixed(1)}R; open-hour boost beats ${Math.round(pct(tots, B.tot) * 100)}% of random`);
console.log('random beats current in thirds', [0, 1, 2].map(q => Math.round(R.filter(x => x.per[q] > base.per[q]).length / R.length * 100) + '%').join(' / '));
