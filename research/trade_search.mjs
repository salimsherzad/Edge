// TRADE SEARCH (Dec 4, Salim: "try thousands of combinations and follow the best ones").
// Tries ~3,000 versions of the ZONE limit-order trade on 6 months of Coinbase BTC 15-min/1-hour candles (research/data.json):
// target size, stop buffer, how far price must trade through the zone edge to count as filled, which zones (all / strong /
// with or against the 1-hour trend / crowd), long/short/both, max hold, and spacing between trades.
// Every version pays $30 per BTC and uses the strict worst case (same candle hits stop and target = stop).
// LUCK CHECK: with this many versions some win by luck, so a version only counts if it is profitable in ALL three 2-month
// periods with 25+ trades each, and beats the same trades taken at random times. Then it still needs a live forward test.
// Run: gunzip -k research/data.json.gz && node research/trade_search.mjs   (~1 minute)
import fs from 'fs'; import vm from 'node:vm';
const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL('../engine.js', import.meta.url), 'utf8'), ctx); const E = ctx.window.E;
const { c15, c60, fund } = JSON.parse(fs.readFileSync(new URL('data.json', import.meta.url))); const COST = 30;
const st15 = E.supertrend(c15).dir, st60 = E.supertrend(c60).dir;
const lb = (arr, t, g = 0) => { let lo = 0, hi = arr.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m].t + g <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
const fT = fund.map(x => ({ t: x.t, f: x.f })); const avg8 = fT.map((x, i) => fT.slice(Math.max(0, i - 7), i + 1).reduce((a, y) => a + y.f, 0) / Math.min(8, i + 1));
const fp = t => { const i = lb(fT, t); if (i < 720) return null; const w = avg8.slice(i - 720, i + 1); return w.filter(x => x < avg8[i]).length / w.length; };
const atrAt = t => { const i = lb(c60, t, 3600); const c = c60.slice(Math.max(0, i - 14), i + 1); return c.reduce((s, b) => s + b.h - b.l, 0) / c.length; };

// zones, exactly as the robot sees them (rebuilt every closed hour from closed candles)
const zones = new Map();
for (let i = 140; i < c60.length; i++) { const t = c60[i].t + 3600; const i15 = lb(c15, t, 900); const K = E.keyZones(c15.slice(i15 - 119, i15 + 1), c60.slice(i - 119, i + 1), c60[i].c, null, null);
  for (const s of ['sup', 'dem']) for (const k of ['near', 'strong']) { const z = K[s][k]; if (!z) continue; const key = s + Math.round(z.top) + '|' + Math.round(z.bot); if (!zones.has(key)) zones.set(key, { top: z.top, bot: z.bot, side: s, seen: t, strong: k === 'strong' || z.score >= 6 }); } }
const Z = [...zones.values()];
const thirds = [0, 1, 2, 3].map(k => k === 3 ? Infinity : c15[Math.floor(k * c15.length / 3)].t);

function run(P) { const out = []; const last = { 1: -Infinity, '-1': -Infinity };
  const fills = [];
  for (const z of Z) { if (P.zones !== 'all' && !z.strong) continue; const d = z.side === 'dem' ? 1 : -1; if (P.side && P.side !== d) continue; const edge = d > 0 ? z.top : z.bot, far = d > 0 ? z.bot : z.top; const j0 = lb(c15, z.seen, 900) + 1;
    for (let j = j0; j < c15.length && j <= j0 + 384; j++) { const b = c15[j]; if (d > 0 ? b.c < far : b.c > far) break; const a = atrAt(b.t);
      if (d > 0 ? b.l <= edge - P.pen * a : b.h >= edge + P.pen * a) { fills.push({ j, t: b.t, d, edge, far, a }); break; } } }
  fills.sort((x, y) => x.t - y.t);
  for (const f of fills) { const { j, t, d, edge, far, a } = f;
    if (P.filter === 'trend60' && st60[lb(c60, t, 3600)] !== d) continue; if (P.filter === 'against60' && st60[lb(c60, t, 3600)] === d) continue;
    if (P.filter === 'trend15' && st15[lb(c15, t, 900)] !== d) continue; if (P.filter === 'crowd') { const p = fp(t); if (p == null || (d > 0 ? !(p < 0.5) : !(p > 0.5))) continue; }
    if (t < last[d] + P.space * 3600) continue; last[d] = t;
    const stop = far - d * P.sb * a, tp = edge + d * P.tpm * a, R = Math.abs(edge - stop); let pnl = null, k;
    for (k = j; k < Math.min(c15.length, j + P.hold * 4); k++) { const x = c15[k]; if (d > 0 ? x.l <= stop : x.h >= stop) { pnl = -R; break; } if (d > 0 ? x.h >= tp : x.l <= tp) { pnl = Math.abs(tp - edge); break; } }
    if (pnl == null) pnl = (c15[Math.min(c15.length - 1, k)].c - edge) * d;
    out.push({ t, d, pnl: pnl - COST, R, tpDist: P.tpm * a }); }
  return out; }
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function randomOf(trades) { const r = []; for (const tr of trades) { const j = 200 + Math.floor(rnd() * (c15.length - 400)); const e = c15[j].c, d = tr.d, stop = e - d * tr.R, tp = e + d * tr.tpDist; let pnl = null, k;
  for (k = j + 1; k < Math.min(c15.length, j + 97); k++) { const x = c15[k]; if (d > 0 ? x.l <= stop : x.h >= stop) { pnl = -tr.R; break; } if (d > 0 ? x.h >= tp : x.l <= tp) { pnl = tr.tpDist; break; } }
  if (pnl == null) pnl = (c15[Math.min(c15.length - 1, k)].c - e) * d; r.push(pnl - COST); } return r.reduce((s, x) => s + x, 0) / Math.max(1, r.length); }

const G = { tpm: [0.3, 0.5, 0.75, 1, 1.5], sb: [0.1, 0.25, 0.5], pen: [0.05, 0.1, 0.2], zones: ['strong', 'all'], filter: ['none', 'trend60', 'against60', 'trend15', 'crowd'], side: [0, 1, -1], hold: [8, 24], space: [1, 4] };
const combos = []; (function g(i, cur) { const ks = Object.keys(G); if (i === ks.length) { combos.push({ ...cur }); return; } for (const v of G[ks[i]]) g(i + 1, { ...cur, [ks[i]]: v }); })(0, {});
const res = [];
for (const P of combos) { const tr = run(P); const per = [0, 1, 2].map(k => tr.filter(x => x.t >= thirds[k] && x.t < thirds[k + 1]));
  const stat = per.map(a => ({ n: a.length, avg: a.length ? a.reduce((s, x) => s + x.pnl, 0) / a.length : 0, win: a.length ? a.filter(x => x.pnl > 0).length / a.length : 0, R: a.length ? a.reduce((s, x) => s + x.pnl / x.R, 0) / a.length : 0 }));
  res.push({ P, n: tr.length, stat, worstR: Math.min(...stat.map(s => s.R)), allPos: stat.every(s => s.n >= 25 && s.avg > 0), tr }); }
const keep = res.filter(r => r.allPos).sort((a, b) => b.worstR - a.worstR);
for (const r of keep.slice(0, 40)) r.random = randomOf(r.tr);
const good = keep.filter(r => r.random != null && r.stat.every(s => s.avg > r.random));
const id = P => `tp${P.tpm}-sb${P.sb}-pen${P.pen}-${P.zones}-${P.filter}-${P.side === 1 ? 'long' : P.side === -1 ? 'short' : 'both'}-h${P.hold}-sp${P.space}`;
const rows = good.slice(0, 15).map(r => ({ id: id(r.P), P: r.P, trades: r.n, perMonth: +(r.n / 6).toFixed(1), byPeriod: r.stat.map(s => `${s.n} tr, won ${Math.round(s.win * 100)}%, $${Math.round(s.avg)}/BTC, ${s.R.toFixed(2)}R`), randomSameTrades: Math.round(r.random) }));
const current = res.find(r => r.P.tpm === 0.5 && r.P.sb === 0.25 && r.P.pen === 0.05 && r.P.zones === 'strong' && r.P.filter === 'none' && r.P.side === 0 && r.P.hold === 24 && r.P.space === 4);
const report = { updated: new Date().toISOString(), data: `${new Date(c15[0].t * 1000).toISOString().slice(0, 10)} to ${new Date(c15.at(-1).t * 1000).toISOString().slice(0, 10)}`, tried: combos.length, profitableInAllThirds: keep.length, alsoBeatRandom: good.length,
  current: current && { trades: current.n, byPeriod: current.stat.map(s => `${s.n} tr, won ${Math.round(s.win * 100)}%, $${Math.round(s.avg)}/BTC, ${s.R.toFixed(2)}R`) }, best: rows,
  note: 'Many versions were tried: the best ones are partly luck. They must now prove themselves live (forward test) before replacing the current rule.' };
fs.writeFileSync(new URL('trade_search_results.json', import.meta.url), JSON.stringify(report, null, 1));
console.log(`tried ${combos.length} versions: ${keep.length} profitable in all 3 periods, ${good.length} also beat random timing`);
console.log('current rule:', JSON.stringify(report.current));
for (const r of rows.slice(0, 10)) console.log(r.id, '|', r.perMonth, '/month |', r.byPeriod.join(' || '), '| random', r.randomSameTrades);
