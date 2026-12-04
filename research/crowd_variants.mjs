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
function run({ lim = 0, fillH = 2, tps = [], sm = 1.5 }) { const tr = []; let busy = 0;
  for (let i = 40; i < c15.length - 1; i++) { if (st[i] === st[i - 1]) continue; const d = st[i], tc = c15[i].t + 900; if (tc < busy) continue; const a = atrAt(tc); if (!a) continue; const p = fp(tc); if (p == null || (d > 0 ? !(p < 0.5) : !(p > 0.5))) continue;
    let e = c15[i].c - d * lim * a, j0 = i + 1, filled = lim === 0;
    if (!filled) { for (let j = i + 1; j < c15.length; j++) { const x = c15[j]; if (st[j] === -d || x.t + 900 - tc > fillH * 3600) { j0 = -1; break; } if (d > 0 ? x.l <= e : x.h >= e) { filled = true; j0 = j; break; } } if (!filled || j0 < 0) { continue; } }
    const R = sm * a, stop = e - d * R; let left = 1, pnl = 0, done = false, k = 0; const T = tps.map(([m, f]) => ({ px: e + d * m * R, f, hit: false }));
    for (let j = j0; j < c15.length; j++) { const x = c15[j];
      if (d > 0 ? x.l <= stop : x.h >= stop) { pnl += left * -R; done = true; busy = x.t + 900; break; }
      for (const q of T) if (!q.hit && (d > 0 ? x.h >= q.px : x.l <= q.px)) { q.hit = true; pnl += q.f * (q.px - e) * d; left -= q.f; }
      if (left <= 1e-9 || st[j] === -d || x.t + 900 - tc >= 86400) { pnl += left * (x.c - e) * d; done = true; busy = x.t + 900; break; } }
    if (!done) break; tr.push({ t: tc, pnl: pnl - COST }); }
  return tr; }
for (const [name, cfg] of [['now: market entry, exit on flip', {}], ['+ T1 2R take 1/4, T2 4R take 1/4', { tps: [[2, .25], [4, .25]] }], ['+ T1 1R take 1/3', { tps: [[1, 1/3]] }], ['+ T1 1.5R take 1/2', { tps: [[1.5, .5]] }], ['limit 0.25 ATR better', { lim: .25 }], ['limit 0.5 ATR better', { lim: .5 }], ['limit 0.25 + T1 2R 1/4, T2 4R 1/4', { lim: .25, tps: [[2, .25], [4, .25]] }]]) {
  const tr = run(cfg); console.log(name.padEnd(36), '|', [0, 1, 2].map(k => s(tr.filter(x => x.t >= thirds[k] && x.t < thirds[k + 1]))).join(' | '), '| ALL', s(tr)); }
