// ZONE GRADE SIZING (Ultron, Dec 12): live practice Zone grade A (trade WITH the 1h Supertrend, full size) went 3/8 and lost, grade B
// (against the 1h Supertrend, half size) went 8/8. Question: does grade A deserve double the risk of grade B on 6 months of history?
// Same trades, fill rule ($30/BTC, PEN=0.05) and live dedupe/one-at-a-time gate as zone_trend_veto.mjs (copied from it).
// Compares R per trade (pnl / (stop distance + cost)) for A vs B by thirds, and a 1%-risk compounding money sim for sizing schemes.
// Also checks Ultron's 4h idea: grade by the 4h Supertrend instead of the 1h. Run: node research/fetch_data.mjs; node research/zone_grade_size.mjs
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
const hiLo = (t, k) => { const i = lb(c60, t, 3600); const w = c60.slice(Math.max(0, i - 24 * (k + 1) + 1), i - 24 * k + 1); return { h: Math.max(...w.map(b => b.h)), l: Math.min(...w.map(b => b.l)) }; };
const c240 = []; for (const b of c60) { const t = Math.floor(b.t / 14400) * 14400; const l = c240.at(-1); if (l && l.t === t) { l.h = Math.max(l.h, b.h); l.l = Math.min(l.l, b.l); l.c = b.c; } else c240.push({ t, o: b.o, h: b.h, l: b.l, c: b.c }); }
const st240 = E.trendAt(c240, 14400);
for (const x of base) { x.r = x.pnl / (x.R + COST); x.A1 = st60(x.t) === x.d; x.A4 = st240(x.t) === x.d; }
const sR = xs => xs.length ? `${String(xs.length).padStart(3)}tr ${String(Math.round(xs.filter(x => x.pnl > 0).length / xs.length * 100)).padStart(3)}% ${(xs.reduce((a, x) => a + x.r, 0) / xs.length).toFixed(3).padStart(6)}R/tr` : '  0';
const repR = (nm, xs) => console.log(nm.padEnd(30), '|', by3(xs).map(sR).join(' || '), '|| ALL', sR(xs));
console.log('-- R per trade (pnl / (stop distance + $30)) --');
repR('ALL Zone trades', base); repR('grade A (with 1h ST) = live', base.filter(x => x.A1)); repR('grade B (against 1h ST)', base.filter(x => !x.A1));
repR('  A shorts', base.filter(x => x.A1 && x.d < 0)); repR('  A longs', base.filter(x => x.A1 && x.d > 0));
repR('with 4h ST', base.filter(x => x.A4)); repR('against 4h ST', base.filter(x => !x.A4));
repR('  A shorts, 4h ST up', base.filter(x => x.A1 && x.d < 0 && !x.A4));
const sims = { 'CURRENT A=1 B=0.5': x => x.A1 ? 1 : 0.5, 'EQUAL all 0.75 (same avg risk)': () => 0.75, 'EQUAL all 1': () => 1, 'EQUAL all 0.5': () => 0.5, '4h grade A=1 B=0.5': x => x.A4 ? 1 : 0.5 };
const res = {};
console.log('-- money sim: $500, 1% risk x weight, compounding; R-sum by third = sum of weight x R --');
for (const [nm, w] of Object.entries(sims)) { let bal = 500, peak = 500, dd = 0; for (const x of base) { bal += bal * 0.01 * w(x) * x.r; peak = Math.max(peak, bal); dd = Math.max(dd, 1 - bal / peak); }
  const thirdsR = by3(base).map(xs => +xs.reduce((a, x) => a + w(x) * x.r, 0).toFixed(2)); const avgW = base.reduce((a, x) => a + w(x), 0) / base.length;
  const eff = thirdsR.map(v => +(v / avgW).toFixed(2));
  res[nm] = { end: +bal.toFixed(2), maxDD: +(dd * 100).toFixed(1), Rby3: thirdsR, RperRisk: eff, avgW: +avgW.toFixed(2) };
  console.log(nm.padEnd(32), 'end $' + bal.toFixed(0), 'maxDD', (dd * 100).toFixed(1) + '%', 'R by third', thirdsR.join(' / '), '| R per unit risk', eff.join(' / ')); }
// luck check: shuffle the A/B labels 2000 times; how often does a random half-size labeling do as well as CURRENT (in R per unit risk)?
let seed2 = 7; const rnd2 = () => (seed2 = (seed2 * 16807) % 2147483647) / 2147483647; const nA = base.filter(x => x.A1).length;
const eff = lab => { let s = 0, w = 0; base.forEach((x, i) => { const ww = lab[i] ? 1 : 0.5; s += ww * x.r; w += ww; }); return s / w; };
const cur0 = eff(base.map(x => x.A1)); let better = 0; for (let k = 0; k < 2000; k++) { const lab = base.map(() => false); let m = 0; while (m < nA) { const i = Math.floor(rnd2() * base.length); if (!lab[i]) { lab[i] = true; m++; } } if (eff(lab) >= cur0) better++; }
console.log('luck: random A/B labels do as well as the 1h grade', (better / 2000 * 100).toFixed(1) + '% of the time (R per unit risk', cur0.toFixed(3) + ')');
res.luckPct = +(better / 20).toFixed(1);
fs.writeFileSync(new URL('zone_grade_size_results.json', import.meta.url), JSON.stringify(res, null, 1));
