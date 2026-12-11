// ZONE + APPROACH VOLUME (Ultron's daily idea from traders, Dec 11): supply/demand traders say a zone retest on LIGHT volume tends to hold and a
// retest on HEAVY volume tends to break (e.g. scanz.com/supply-and-demand-trading, mql5.com/en/blogs/post/774369). Test on the robot's Zone rule:
// approach volume = average volume of the 3 CLOSED 15-min candles before the touch candle, vs the 20 closed candles before that (no look-ahead).
// Same trades, rules and pass test as zone_trend_veto.mjs. Run: node research/fetch_data.mjs; node research/zone_volume_retest.mjs
import fs from 'fs'; import vm from 'node:vm';
const PEN = 0.05, TPM = 0.5, COST = 30;
const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL('../engine.js', import.meta.url), 'utf8'), ctx); const E = ctx.window.E;
const { c15, c60 } = JSON.parse(fs.readFileSync(new URL(process.env.DATA || 'data.json', import.meta.url)));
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
const last = { 1: -Infinity, '-1': -Infinity }; const cur = T.filter(x => { if (x.t < last[x.d] + 4 * 3600) return false; last[x.d] = x.t; return true; });
const gate = xs => { let busy = 0; return xs.filter(x => { if (x.t < busy) return false; busy = Math.max(busy, x.exitT); return true; }); };
const nyH = t => E.nyH(t * 1000);
const sess = t => { const h = nyH(t); return h >= 8 && h < 16 ? 'NY' : h >= 3 && h < 8 ? 'London' : h >= 16 && h < 20 ? 'Evening' : 'Asia'; };
const st60 = E.trendAt(c60, 3600);
const thirds = [0, 1, 2].map(k => c15[Math.floor(k * c15.length / 3)].t).concat(Infinity);
const tot = xs => xs.reduce((a, x) => a + x.pnl, 0);
const s = xs => xs.length ? `${String(xs.length).padStart(3)}tr ${String(Math.round(xs.filter(x => x.pnl > 0).length / xs.length * 100)).padStart(3)}% avg $${String(Math.round(tot(xs) / xs.length)).padStart(4)} tot $${String(Math.round(tot(xs))).padStart(6)}` : '  0';
const by3 = xs => [0, 1, 2].map(k => xs.filter(x => x.t >= thirds[k] && x.t < thirds[k + 1]));
const rep = (nm, xs) => console.log(nm.padEnd(30), '|', by3(xs).map(s).join(' || '), '|| ALL', s(xs));
console.log('data', new Date(c15[0].t * 1000).toISOString().slice(0, 10), 'to', new Date(c15.at(-1).t * 1000).toISOString().slice(0, 10), '(per 1 BTC, $30 cost, strict fill)');
const base = gate(cur); rep('CURRENT (live rule)', base);
console.log('-- current trades split by side x session --');
for (const d of [-1, 1]) for (const ss of ['Asia', 'London', 'NY', 'Evening']) rep(`  ${d < 0 ? 'SHORT' : 'LONG '} ${ss}`, base.filter(x => x.d === d && sess(x.t) === ss));
rep('  SHORT, 1h ST agrees (down)', base.filter(x => x.d < 0 && st60(x.t) < 0)); rep('  SHORT, 1h ST against (up)', base.filter(x => x.d < 0 && st60(x.t) > 0));
rep('  LONG, 1h ST agrees (up)', base.filter(x => x.d > 0 && st60(x.t) > 0)); rep('  LONG, 1h ST against (down)', base.filter(x => x.d > 0 && st60(x.t) < 0));
const vr = t => { const j = lb(c15, t) ; const a = c15.slice(j - 3, j), b = c15.slice(j - 23, j - 3); const m = v => v.reduce((s, c) => s + c.v, 0) / v.length; return m(a) / m(b); };
console.log('-- current trades by approach volume (3 bars vs prior 20) --');
for (const [lo, hi] of [[0, 0.7], [0.7, 1], [1, 1.5], [1.5, 2], [2, 99]]) rep(`  volume ratio ${lo}-${hi}`, base.filter(x => vr(x.t) >= lo && vr(x.t) < hi));
const perR = xs => by3(xs).map(a => a.length ? (a.reduce((s, x) => s + x.pnl / x.R, 0) / a.length).toFixed(2) : '-').join(' / ') + '  ALL ' + (xs.reduce((s, x) => s + x.pnl / x.R, 0) / xs.length).toFixed(2);
console.log('  per risk unit (R, what the robot actually earns at fixed risk) by third: heavy >2x:', perR(base.filter(x => vr(x.t) >= 2)), '| rest:', perR(base.filter(x => vr(x.t) < 2)));
const variants = {
  'V1: skip heavy approach (>2x)': x => vr(x.t) <= 2,
  'V2: skip heavy approach (>1.5x)': x => vr(x.t) <= 1.5,
  'V3: only light approach (<1x)': x => vr(x.t) < 1,
};
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const randLike = xs => xs.flatMap(tr => Array.from({ length: 5 }, () => { const j = 200 + Math.floor(rnd() * (c15.length - 400)), e = c15[j].c, o = sim(j + 1, tr.d, e, e - tr.d * tr.R, e + tr.d * tr.tpD); return { t: c15[j].t, pnl: (o.pnl - COST) / 5 }; }));
console.log('-- variants (vs CURRENT: total $ difference by third) --');
const out = {};
for (const [nm, f] of Object.entries(variants)) { const v = gate(cur.filter(f)); rep(nm, v);
  const diff = by3(v).map((a, k) => Math.round(tot(a) - tot(by3(base)[k]))); const blocked = cur.filter(x => !f(x));
  rep('   blocked trades (pre-gate)', blocked); rep('   random at blocked-like (avg of 5)', randLike(blocked));
  const pass = tot(v) > tot(base) && diff.filter(x => x > 0).length >= 2 && Math.min(...diff) > -0.1 * Math.abs(tot(base)) / 3;
  console.log('   diff by third', diff, 'ALL', Math.round(tot(v) - tot(base)), pass ? 'PASS' : 'FAIL'); out[nm] = { diff, all: Math.round(tot(v) - tot(base)), pass }; }
fs.writeFileSync(new URL('zone_volume_retest_results.json', import.meta.url), JSON.stringify(out, null, 1));
// Parity check: live robot Zone trades (data/robot.json) vs the backtest's trades over the same days.
if (process.env.PARITY) { const R = JSON.parse(fs.readFileSync(new URL('../data/robot.json', import.meta.url)));
  const live = R.closed.filter(x => x.sig === 'zone'); const t0 = Math.min(...live.map(x => x.t)) - 86400;
  console.log('-- backtest trades since', new Date(t0 * 1000).toISOString().slice(0, 16));
  for (const x of base.filter(x => x.t >= t0)) console.log('  BT', new Date(x.t * 1000).toISOString().slice(0, 16), x.d < 0 ? 'SHORT' : 'LONG', 'pnl/BTC', Math.round(x.pnl), sess(x.t));
  for (const x of live) console.log('  LIVE', new Date(x.t * 1000).toISOString().slice(0, 16), x.d < 0 ? 'SHORT' : 'LONG', 'e', Math.round(x.e), 'stop', Math.round(x.stop), 'tp', Math.round(x.tp), '$', x.pnl, x.tag?.how); }
