// HEAVY VOLUME vs ATR (Vision Dec 11: is heavy approach volume just a high-ATR proxy?). Same Zone trades as zone_volume_retest.mjs; heavy (>=2x) vs rest compared inside matched strata of pre-entry ATR (vs 30-day median), session and side.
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
const c60t = c60.map(b => b.t);
const atrRel = t => { const a = atrAt(t); const i = lb(c60, t, 3600); const xs = []; for (let k = Math.max(15, i - 720); k <= i; k += 24) xs.push(atrAt(c60[k].t + 3600)); xs.sort((p, q) => p - q); return a / xs[xs.length >> 1]; };
const rows = base.map(x => ({ ...x, heavy: vr(x.t) >= 2, ar: atrRel(x.t), ss: sess(x.t), r: x.pnl / x.R }));
const ats = rows.map(x => x.ar).sort((a, b) => a - b), q1 = ats[Math.floor(ats.length / 3)], q2 = ats[Math.floor(2 * ats.length / 3)];
const band = a => a < q1 ? 'lowATR' : a < q2 ? 'midATR' : 'highATR';
const m = a => a.length ? a.reduce((s, x) => s + x.r, 0) / a.length : NaN, w = a => a.length ? a.filter(x => x.pnl > 0).length / a.length : NaN;
console.log('\n== heavy vs rest by ATR band (ATR / 30-day median ATR, terciles', q1.toFixed(2), q2.toFixed(2), ') ==');
const H = rows.filter(x => x.heavy), N = rows.filter(x => !x.heavy);
console.log('heavy mean ATR ratio', (H.reduce((s, x) => s + x.ar, 0) / H.length).toFixed(2), '| rest', (N.reduce((s, x) => s + x.ar, 0) / N.length).toFixed(2));
for (const b of ['lowATR', 'midATR', 'highATR']) { const h = H.filter(x => band(x.ar) === b), n = N.filter(x => band(x.ar) === b); console.log(b.padEnd(8), 'heavy', h.length, 'win', (w(h) * 100).toFixed(0) + '%', 'R', m(h).toFixed(2), '| rest', n.length, 'win', (w(n) * 100).toFixed(0) + '%', 'R', m(n).toFixed(2)); }
// matched: each heavy trade vs rest trades in same ATR band + session + side (stratified difference, weighted by heavy count)
const strata = x => band(x.ar) + '|' + x.ss + '|' + x.d; let dsum = 0, wsum = 0, dwin = 0, used = 0; const byThird = [[0, 0], [0, 0], [0, 0]];
const grp = {}; for (const x of rows) (grp[strata(x)] ||= { h: [], n: [] })[x.heavy ? 'h' : 'n'].push(x);
for (const [k, g] of Object.entries(grp)) { if (!g.h.length || !g.n.length) continue; const d = m(g.h) - m(g.n); dsum += d * g.h.length; dwin += (w(g.h) - w(g.n)) * g.h.length; wsum += g.h.length; used++;
  for (const x of g.h) { const th = x.t < thirds[1] ? 0 : x.t < thirds[2] ? 1 : 2; byThird[th][0] += x.r - m(g.n); byThird[th][1]++; } }
console.log('MATCHED (ATR band x session x side):', wsum, 'heavy trades in', used, 'strata; heavy minus matched rest: R', (dsum / wsum).toFixed(2), 'win', (dwin / wsum * 100).toFixed(0) + ' pts');
console.log('  by third (R diff):', byThird.map(([s, n]) => n ? (s / n).toFixed(2) + ' (n' + n + ')' : '-').join(' / '));
// regression-ish check: within high-ATR rest trades, does higher ATR alone lift R?
console.log('rest-only R by ATR band:', ['lowATR', 'midATR', 'highATR'].map(b => b + ' ' + m(N.filter(x => band(x.ar) === b)).toFixed(2)).join(' | '));
