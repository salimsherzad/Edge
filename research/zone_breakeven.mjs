// ZONE "MOVE THE STOP TO BREAKEVEN" (Ultron, Dec 15). Common trader rule: once a trade has gone part of the way to its target,
// move the stop to the entry so a winner-in-progress can't become a full loss. Live Zone (robot.json, 23 trades) wins 70% but a win
// is only ~+0.5R and a loss -1R, so each full stop undoes two wins. Question: does a breakeven stop help the Zone rule?
// Same trades and fills as zone_trend_veto.mjs (strict fill PEN 0.05, target 0.5 hourly move, stop 0.25 beyond the far edge,
// 24 h limit, one open trade at a time, $30/BTC cost). Conservative bar order: the breakeven stop becomes active only from the bar
// AFTER the bar that reached the trigger; inside any bar the stop is checked before the target.
// Pass test (balanced rule): better total, better in >= 2 of 3 thirds, no third much worse, AND the same exit change on the same
// trades at random times must not gain as much (otherwise it is a generic exit effect, not a Zone edge).
// Run: gunzip -k research/data.json.gz; node research/zone_breakeven.mjs
import fs from 'fs'; import vm from 'node:vm';
const PEN = 0.05, TPM = 0.5, COST = 30;
const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL('../engine.js', import.meta.url), 'utf8'), ctx); const E = ctx.window.E;
const { c15, c60 } = JSON.parse(fs.readFileSync(new URL('data.json', import.meta.url)));
const lb = (arr, t, g = 0) => { let lo = 0, hi = arr.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m].t + g <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
const atrAt = t => { const i = lb(c60, t, 3600); const c = c60.slice(Math.max(0, i - 14), i + 1); return c.reduce((s, b) => s + b.h - b.l, 0) / c.length; };
// be = fraction of the target distance that arms the breakeven stop (null = current rule); lock = where the new stop goes, in $ past entry
const sim = (j, d, e, stop, tp, be, lock = 0) => { let k, st = stop, armed = false;
  for (k = j; k < Math.min(c15.length, j + 96); k++) { const x = c15[k];
    if (d > 0 ? x.l <= st : x.h >= st) return { pnl: (st - e) * d, exitT: x.t + 900 };
    if (d > 0 ? x.h >= tp : x.l <= tp) return { pnl: Math.abs(tp - e), exitT: x.t + 900 };
    if (be != null && !armed && (d > 0 ? x.h >= e + be * (tp - e) : x.l <= e + be * (tp - e))) { armed = true; st = e + d * lock; } } // set after this bar's checks = active from the next bar
  const x = c15[Math.min(c15.length - 1, k)]; return { pnl: (x.c - e) * d, exitT: x.t + 900 }; };
const zones = new Map();
for (let i = 140; i < c60.length; i++) { const t = c60[i].t + 3600; const i15 = lb(c15, t, 900); const K = E.keyZones(c15.slice(i15 - 119, i15 + 1), c60.slice(i - 119, i + 1), c60[i].c, null, null);
  for (const s of ['sup', 'dem']) for (const k of ['near', 'strong']) { const z = K[s][k]; if (!z) continue; const key = s + Math.round(z.top) + '|' + Math.round(z.bot); if (!zones.has(key)) zones.set(key, { ...z, side: s, seen: t, strong: k === 'strong' || z.score >= 6 }); } }
const entries = [];
for (const z of zones.values()) { if (!z.strong) continue; const j0 = lb(c15, z.seen, 900) + 1, d = z.side === 'dem' ? 1 : -1, edge = d > 0 ? z.top : z.bot, far = d > 0 ? z.bot : z.top;
  for (let j = j0; j < c15.length && j <= j0 + 96 * 4; j++) { const b = c15[j]; if (d > 0 ? b.c < far : b.c > far) break;
    if (d > 0 ? b.l <= edge - PEN * atrAt(b.t) : b.h >= edge + PEN * atrAt(b.t)) { const a = atrAt(b.t); entries.push({ j, t: b.t, d, e: edge, stop: far - d * 0.25 * a, tp: edge + d * TPM * a }); break; } } }
entries.sort((a, b) => a.t - b.t);
let E0; { const seen = new Set(); E0 = entries.filter(x => { const k = x.d + ':' + x.t; if (seen.has(k)) return false; seen.add(k); return true; }); }
const last = { 1: -Infinity, '-1': -Infinity }; E0 = E0.filter(x => { if (x.t < last[x.d] + 4 * 3600) return false; last[x.d] = x.t; return true; });
const run = (xs, be, lock) => { let busy = 0; const out = []; for (const x of xs) { if (x.t < busy) continue; const r = sim(x.j, x.d, x.e, x.stop, x.tp, be, lock); busy = Math.max(busy, r.exitT); const R = Math.abs(x.e - x.stop) + COST; out.push({ t: x.t, pnl: r.pnl - COST, R: (r.pnl - COST) / R }); } return out; };
const thirds = [0, 1, 2].map(k => c15[Math.floor(k * c15.length / 3)].t).concat(Infinity);
const by3 = xs => [0, 1, 2].map(k => xs.filter(x => x.t >= thirds[k] && x.t < thirds[k + 1]));
const sum = (xs, f = 'R') => xs.reduce((a, x) => a + x[f], 0);
const s = xs => xs.length ? `${String(xs.length).padStart(3)}tr ${String(Math.round(xs.filter(x => x.pnl > 0).length / xs.length * 100)).padStart(3)}% ${(sum(xs) / xs.length).toFixed(3)}R $${Math.round(sum(xs, 'pnl') / xs.length)}/BTC` : '-';
const rep = (nm, xs) => console.log(nm.padEnd(26), '|', by3(xs).map(s).join(' || '), '|| ALL', s(xs));
// random-time copies of the entries: same direction, same stop/target distances, random start (5 each)
let seed = 15; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const RND = E0.flatMap(x => Array.from({ length: 5 }, () => { const j = 200 + Math.floor(rnd() * (c15.length - 400)), e = c15[j].c; return { j: j + 1, t: c15[j].t, d: x.d, e, stop: e - (x.e - x.stop), tp: e + (x.tp - x.e) }; })).sort((a, b) => a.t - b.t);
const runR = (be, lock) => RND.map(x => { const r = sim(x.j, x.d, x.e, x.stop, x.tp, be, lock), R = Math.abs(x.e - x.stop) + COST; return { t: x.t, pnl: r.pnl - COST, R: (r.pnl - COST) / R }; });
console.log('data', new Date(c15[0].t * 1000).toISOString().slice(0, 10), 'to', new Date(c15.at(-1).t * 1000).toISOString().slice(0, 10), '(R = result / (stop distance + $30 cost), as the robot sizes)');
const base = run(E0, null), baseR = runR(null); rep('CURRENT', base); rep('  random times, current', baseR);
const out = { base: { n: base.length, R: +(sum(base) / base.length).toFixed(4) } };
for (const [be, lock, nm] of [[0.5, 0, 'BE at 50% of target'], [0.75, 0, 'BE at 75% of target'], [0.5, COST, 'BE+cost at 50%'], [0.75, COST, 'BE+cost at 75%']]) {
  const v = run(E0, be, lock), vr = runR(be, lock); rep(nm, v); rep('  random times, same exit', vr);
  const diff = by3(v).map((a, k) => +(sum(a) - sum(by3(base)[k])).toFixed(2)), gain = sum(v) / v.length - sum(base) / base.length, gainR = sum(vr) / vr.length - sum(baseR) / baseR.length;
  const pass = sum(v) > sum(base) && diff.filter(x => x > 0).length >= 2 && Math.min(...diff) > -0.1 * Math.abs(sum(base)) / 3 && gain > gainR;
  console.log('   R diff by third', diff, 'gain/trade', gain.toFixed(3), 'random gain/trade', gainR.toFixed(3), pass ? 'PASS' : 'FAIL');
  out[nm] = { n: v.length, R: +(sum(v) / v.length).toFixed(4), diff, gain: +gain.toFixed(4), randomGain: +gainR.toFixed(4), pass }; }
fs.writeFileSync(new URL('zone_breakeven_results.json', import.meta.url), JSON.stringify(out, null, 1));
