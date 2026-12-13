// ZONE REWARD vs RISK (Vision, Dec 13): "only take Zone when the net target reward is at least the stop risk".
// Live Zone: 13/18 won but -$49.59 because the stop is ~4x the target. Variants skip trades whose (target - cost) / (stop + cost) is below a cut.
// Same trades, gate and pass test as zone_trend_veto.mjs. Control: skip the SAME NUMBER of trades at random (200 draws).
// Run: node research/fetch_data.mjs; node research/zone_reward_risk.mjs   (out of sample: node research/fetch_old.mjs; DATA=data_old.json node research/zone_reward_risk.mjs)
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

const thirds = [0, 1, 2].map(k => c15[Math.floor(k * c15.length / 3)].t).concat(Infinity);
const tot = xs => xs.reduce((a, x) => a + x.pnl, 0);
const s = xs => xs.length ? `${String(xs.length).padStart(3)}tr ${String(Math.round(xs.filter(x => x.pnl > 0).length / xs.length * 100)).padStart(3)}% avg $${String(Math.round(tot(xs) / xs.length)).padStart(4)} tot $${String(Math.round(tot(xs))).padStart(6)}` : '  0';
const by3 = xs => [0, 1, 2].map(k => xs.filter(x => x.t >= thirds[k] && x.t < thirds[k + 1]));
const rep = (nm, xs) => console.log(nm.padEnd(30), '|', by3(xs).map(s).join(' || '), '|| ALL', s(xs));
console.log('data', new Date(c15[0].t * 1000).toISOString().slice(0, 10), 'to', new Date(c15.at(-1).t * 1000).toISOString().slice(0, 10), '(per 1 BTC, $30 cost, strict fill)');
const base = gate(cur); rep('CURRENT (live rule)', base);
const rr = x => (x.tpD - COST) / (x.R + COST);
const qs = base.map(rr).sort((a, b) => a - b); console.log('net reward/risk on live-rule trades: 10%', qs[Math.floor(qs.length * .1)].toFixed(2), 'median', qs[Math.floor(qs.length / 2)].toFixed(2), '90%', qs[Math.floor(qs.length * .9)].toFixed(2));
for (const [lo, hi] of [[0, .2], [.2, .3], [.3, .4], [.4, .6], [.6, 9]]) rep(`  rr ${lo}-${hi}`, base.filter(x => rr(x) >= lo && rr(x) < hi));
let seed = 13; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const out = {};
for (const cut of [1, 0.6, 0.4, 0.3, 0.2]) { const f = x => rr(x) >= cut; const v = gate(cur.filter(f)); const nm = `skip if net reward/risk < ${cut}`; rep(nm, v);
  const diff = by3(v).map((a, k) => Math.round(tot(a) - tot(by3(base)[k]))); const nb = cur.filter(x => !f(x)).length;
  let beat = 0; const R = 200; for (let i = 0; i < R; i++) { const idx = new Set(); while (idx.size < Math.min(nb, cur.length)) idx.add(Math.floor(rnd() * cur.length)); const rv = gate(cur.filter((_, j) => !idx.has(j))); if (tot(v) > tot(rv)) beat++; }
  const pass = v.length >= 20 && tot(v) > tot(base) && diff.filter(x => x > 0).length >= 2 && Math.min(...diff) > -0.1 * Math.abs(tot(base)) / 3 && beat / R >= 0.95;
  console.log('   diff by third', diff, 'ALL', Math.round(tot(v) - tot(base)), `| beats ${Math.round(beat / R * 100)}% of random skips of ${nb}`, pass ? 'PASS' : 'FAIL');
  out[nm] = { trades: v.length, diff, all: Math.round(tot(v) - tot(base)), beatRandom: beat / R, pass }; }
fs.writeFileSync(new URL((process.env.DATA ? 'zone_reward_risk_oos' : 'zone_reward_risk') + '_results.json', import.meta.url), JSON.stringify(out, null, 1));
