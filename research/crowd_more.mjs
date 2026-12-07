import fs from 'fs'; import vm from 'node:vm';
const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL('../engine.js', import.meta.url), 'utf8'), ctx); const E = ctx.window.E;
const { c15, c60, fund } = JSON.parse(fs.readFileSync(new URL('data.json', import.meta.url))); const COST = 30; const st = E.supertrend(c15).dir;
const atrT = []; { let v = 0; c60.forEach((b, i) => { const p = c60[i - 1]; const tr = p ? Math.max(b.h - b.l, Math.abs(b.h - p.c), Math.abs(b.l - p.c)) : b.h - b.l; v = i ? (v * 13 + tr) / 14 : tr; atrT.push({ t: b.t + 3600, v }); }); }
const lb = (arr, t) => { let lo = 0, hi = arr.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m].t <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
const atrAt = t => { const i = lb(atrT, t); return i >= 0 ? atrT[i].v : 0; };
const fT = fund.map(x => ({ t: x.t, f: x.f })); const avg8 = fT.map((x, i) => fT.slice(Math.max(0, i - 7), i + 1).reduce((a, y) => a + y.f, 0) / Math.min(8, i + 1));
const fp = t => { const i = lb(fT, t); if (i < 720) return null; const w = avg8.slice(i - 720, i + 1); return w.filter(x => x < avg8[i]).length / w.length; };
const thirds = [0, 1, 2, 3].map(k => k === 3 ? Infinity : c15[Math.floor(k * c15.length / 3)].t);
const s = tr => { const n = tr.length, tot = tr.reduce((a, x) => a + x.pnl, 0); return `${n}tr ${n ? Math.round(tr.filter(x => x.pnl > 0).length / n * 100) : 0}% $${n ? Math.round(tot / n) : 0}`; };
// CROWD MORE (Dec 7, Salim: "we won the first Crowd trade, why not more Crowd trades?"). Ways to get MORE Crowd trades, same honest test
// (6 months, $30/BTC, thirds): flips on 1-hour too, looser crowd filter, overlapping trades, longer/shorter hold. Base = the live rule.
const st60 = E.supertrend(c60).dir;
function run2({ tf = 15, lo = 0.5, hi = 0.5, sm = 1.5, hold = 24, overlap = false, nofund = false, qtp = 0 }) { const C = tf === 15 ? c15 : c60, S = tf === 15 ? st : st60, g = tf === 15 ? 900 : 3600; const tr = []; let busy = 0;
  for (let i = 40; i < C.length - 1; i++) { if (S[i] === S[i - 1]) continue; const d = S[i], tc = C[i].t + g; if (!overlap && tc < busy) continue; const a = atrAt(tc); if (!a) continue;
    if (!nofund) { const p = fp(tc); if (p == null || (d > 0 ? !(p < lo) : !(p > hi))) continue; }
    const e = C[i].c, R = sm * a, stop = e - d * R; let done = false;
    for (let j = i + 1; j < C.length; j++) { const x = C[j]; if (d > 0 ? x.l <= stop : x.h >= stop) { tr.push({ t: tc, pnl: -R - COST }); done = true; busy = x.t + g; break; }
      if (qtp && (d > 0 ? x.h >= e + qtp * R : x.l <= e - qtp * R)) { tr.push({ t: tc, pnl: qtp * R - COST }); done = true; busy = x.t + g; break; } // Salim, Dec 7: take the profit as soon as it is there (stop checked first: worst case)
      if (S[j] === -d || x.t + g - tc >= hold * 3600) { tr.push({ t: tc, pnl: (x.c - e) * d - COST }); done = true; busy = x.t + g; break; } }
    if (!done) break; }
  return tr; }
const rows = [['QUICK PROFIT +0.5R, then wait for the next signal', { qtp: 0.5 }], ['QUICK PROFIT +0.75R', { qtp: 0.75 }], ['QUICK PROFIT +1R', { qtp: 1 }], ['QUICK PROFIT +1.5R', { qtp: 1.5 }], ['QUICK PROFIT +2R', { qtp: 2 }], ['LIVE RULE: 15m flip, crowd other side, 24h', {}], ['15m, no crowd filter', { nofund: true }], ['15m, crowd filter looser (0.6/0.4)', { lo: 0.6, hi: 0.4 }],
  ['15m, crowd filter stricter (0.3/0.7)', { lo: 0.3, hi: 0.7 }], ['15m, overlapping trades allowed', { overlap: true }], ['15m, hold 48h', { hold: 48 }], ['15m, hold 12h', { hold: 12 }],
  ['1h flip + crowd filter, 48h', { tf: 60, hold: 48 }], ['1h flip + crowd, overlapping', { tf: 60, hold: 48, overlap: true }], ['1h flip, no crowd filter', { tf: 60, hold: 48, nofund: true }]];
for (const [name, cfg] of rows) { const tr = run2(cfg); console.log(name.padEnd(40), '|', [0, 1, 2].map(k => s(tr.filter(x => x.t >= thirds[k] && x.t < thirds[k + 1]))).join(' | '), '| ALL', s(tr), '| total $' + Math.round(tr.reduce((a, x) => a + x.pnl, 0))); }
// combined: 15m live rule + 1h rule as two separate streams
{ const a = run2({}), b = run2({ tf: 60, hold: 48 }); const all = [...a, ...b]; console.log('15m rule + 1h rule as two streams'.padEnd(40), '|', [0, 1, 2].map(k => s(all.filter(x => x.t >= thirds[k] && x.t < thirds[k + 1]))).join(' | '), '| ALL', s(all), '| total $' + Math.round(all.reduce((q, x) => q + x.pnl, 0))); }
