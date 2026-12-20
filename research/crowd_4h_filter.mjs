// CROWD + 4-HOUR TREND FILTER (Ultron, Dec 20). Outside idea: multi-timeframe alignment ("trade the small timeframe only in the
// direction of the larger one", Elder's Triple Screen, 1985; standard in trader material). Also answers the Dec 19 market-watch item (2):
// the lab's Crowd shorts at the Coinbase reopen were 15-min flips AGAINST the 4-hour uptrend. Only 2 Coinbase halts in a year (May 8,
// Dec 19) and neither falls inside data.json with funding history, so the halt part has no sample; this tests the 4h part.
// Question: should Crowd (15-min Supertrend flip against the funding crowd; the only live Coinbase signal) take only flips that point
// the same way as the last CLOSED 4-hour Supertrend (10, 3; 4h candles built from 1-hour candles, UTC 00/04/08/...)?
// RULE FIXED BEFORE THE RUN (no tuning, same pass bar as crowd_tsmom_filter.mjs): ship only if, with $30 per BTC: (1) $ total and
// $ a trade beat the current rule, (2) better in at least 2 of 3 thirds and no third worse by more than $15 a trade, (3) beats 90% of
// random filters that drop the same number of trades.
// Run: node research/fetch_data.mjs; node research/crowd_4h_filter.mjs
import fs from 'fs'; import vm from 'node:vm';
const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL('../engine.js', import.meta.url), 'utf8'), ctx); const E = ctx.window.E;
const { c15, c60, fund } = JSON.parse(fs.readFileSync(new URL('data.json', import.meta.url))); const COST = 30; const st = E.supertrend(c15).dir;
const atrT = []; { let v = 0; c60.forEach((b, i) => { const p = c60[i - 1]; const tr = p ? Math.max(b.h - b.l, Math.abs(b.h - p.c), Math.abs(b.l - p.c)) : b.h - b.l; v = i ? (v * 13 + tr) / 14 : tr; atrT.push({ t: b.t + 3600, v }); }); }
const lb = (arr, t) => { let lo = 0, hi = arr.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m].t <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
const atrAt = t => { const i = lb(atrT, t); return i >= 0 ? atrT[i].v : 0; };
const fT = fund.map(x => ({ t: x.t, f: x.f })); const avg8 = fT.map((x, i) => fT.slice(Math.max(0, i - 7), i + 1).reduce((a, y) => a + y.f, 0) / Math.min(8, i + 1));
const fp = t => { const i = lb(fT, t); if (i < 720) return null; const w = avg8.slice(i - 720, i + 1); return w.filter(x => x < avg8[i]).length / w.length; };
const c240 = []; for (const b of c60) { const t4 = Math.floor(b.t / 14400) * 14400, l = c240.at(-1); if (l && l.t === t4) { l.h = Math.max(l.h, b.h); l.l = Math.min(l.l, b.l); l.c = b.c; l.n++; } else c240.push({ t: t4, o: b.o, h: b.h, l: b.l, c: b.c, n: 1 }); }
const full4 = c240.filter(b => b.n === 4), st4 = E.supertrend(full4).dir, st4T = full4.map((b, i) => ({ t: b.t + 14400, d: st4[i] }));
const dir4 = t => { const i = lb(st4T, t); return i >= 30 ? st4T[i].d : null; };
const closeT = c60.map(b => ({ t: b.t + 3600, c: b.c })); // hourly close, known at t
const ret7 = t => { const i = lb(closeT, t); if (i < 168) return null; return closeT[i].c / closeT[i - 168].c - 1; };
// Current live rule (scripts/robot.mjs crowd = index.html crowdCalc), with an optional extra gate `keep(d, tc)`.
function run(keep = () => true) { const tr = []; let busy = 0;
  for (let i = 40; i < c15.length - 1; i++) { if (st[i] === st[i - 1]) continue; const d = st[i], tc = c15[i].t + 900; if (tc < busy) continue; const a = atrAt(tc); if (!a) continue;
    const p = fp(tc); if (p == null || (d > 0 ? !(p < 0.5) : !(p > 0.5))) continue; if (ret7(tc) == null || dir4(tc) == null || !keep(d, tc)) continue;
    const e = c15[i].c, stop = e - d * 1.5 * a; let pnl = null;
    for (let j = i + 1; j < c15.length; j++) { const x = c15[j];
      if (d > 0 ? x.l <= stop : x.h >= stop) { pnl = (stop - e) * d; busy = x.t + 900; break; }
      if (st[j] === -d || x.t + 900 - tc >= 86400) { pnl = (x.c - e) * d; busy = x.t + 900; break; } }
    if (pnl == null) break; tr.push({ t: tc, d, pnl: pnl - COST }); }
  return tr; }
const t0 = c15[0].t, t1 = c15.at(-1).t, third = k => x => x.t >= t0 + k * (t1 - t0) / 3 && x.t < t0 + (k + 1) * (t1 - t0) / 3 + (k === 2 ? 1e9 : 0);
const S = tr => { const n = tr.length, tot = tr.reduce((a, x) => a + x.pnl, 0); return { n, won: n ? Math.round(100 * tr.filter(x => x.pnl > 0).length / n) : 0, per: n ? Math.round(tot / n) : 0, tot: Math.round(tot) }; };
const fmt = s => `${String(s.n).padStart(3)} tr ${String(s.won).padStart(3)}% $${String(s.per).padStart(5)}/tr $${String(s.tot).padStart(7)}`;
const base = run(), filt = run((d, tc) => dir4(tc) === d), against = run((d, tc) => dir4(tc) === -d);
console.log('BTC 15-min', new Date(t0 * 1000).toISOString().slice(0, 10), '->', new Date(t1 * 1000).toISOString().slice(0, 10), '| $30 per BTC, per 1 BTC');
const out = {};
for (const [nm, tr] of [['CURRENT Crowd', base], ['+ with 4h trend', filt], ['  (against 4h trend)', against]]) {
  const r = [0, 1, 2].map(k => S(tr.filter(third(k)))); out[nm] = { thirds: r, all: S(tr) }; console.log(nm.padEnd(26), '|', r.map(fmt).join(' || '), '|| ALL', fmt(S(tr))); }
// random check: drop the same number of trades from the current rule at random (2,000 draws)
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; const keepN = filt.length; let beat = 0; const fTot = S(filt).tot;
for (let k = 0; k < 2000; k++) { const idx = base.map((_, i) => i).sort(() => rnd() - 0.5).slice(0, keepN); const tot = idx.reduce((a, i) => a + base[i].pnl, 0); if (fTot > tot) beat++; }
const b = out['CURRENT Crowd'], f = out['+ with 4h trend'], better = [0, 1, 2].filter(k => f.thirds[k].per > b.thirds[k].per).length, worst = Math.min(...[0, 1, 2].map(k => f.thirds[k].per - b.thirds[k].per));
const pass = f.all.tot > b.all.tot && f.all.per > b.all.per && better >= 2 && worst > -15 && beat / 2000 >= 0.9;
console.log(`random same-size: filter beats ${(100 * beat / 2000).toFixed(1)}% | thirds better ${better}/3, worst third ${worst} $/tr | VERDICT: ${pass ? 'PASS' : 'FAIL'}`);
fs.writeFileSync(new URL('crowd_4h_results.json', import.meta.url), JSON.stringify({ run: new Date().toISOString(), from: new Date(t0 * 1000).toISOString(), to: new Date(t1 * 1000).toISOString(), ...out, randomBeat: beat / 2000, pass }, null, 1));
