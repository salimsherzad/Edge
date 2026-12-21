// OUTSIDE IDEA (Ultron, Dec 21): slow Bitcoin trend ensemble from "Catching Crypto Trends" (Zarattini, Pagani, Barbon, SSRN Apr 2025).
// Rules as published (cxoadvisory.com summary), nothing tuned: nine lookbacks 5/10/20/30/60/90/150/250/360 days; each goes LONG when the daily
// close beats the highest close of the lookback, trails a stop at the middle of the highest / lowest close (never loosens), out on a close under it.
// Weight = average of the nine x min(2, 25% / yearly volatility of the last 90 days). Decided on the closed day, earned the NEXT day. Long or flat.
// Cost 0.10% of everything traded. PASS BAR fixed before the run: profit in all 3 thirds of 2016 -> now AND in the days after the paper
// (Mar 15 2025 ->, truly unseen) AND ahead of 95% of the same weights moved to random other dates (tests the timing, not "Bitcoin went up").
// Run: PAIRS=BTC-USD node research/fetch_daily.mjs && node research/donchian_ensemble_btc.mjs (fetch refreshes research/daily_crypto.json; drop today's open day)
import fs from 'fs'; const c = JSON.parse(fs.readFileSync(new URL('daily_crypto.json', import.meta.url)))['BTC-USD'], LB = [5, 10, 20, 30, 60, 90, 150, 250, 360], COST = 0.001;
const ret = c.map((b, i) => i ? b.c / c[i - 1].c - 1 : 0), w = c.map(() => 0), pos = LB.map(() => null);
for (let i = 361; i < c.length; i++) { let on = 0; LB.forEach((n, k) => { let hi = -Infinity, lo = Infinity; for (let q = i - n; q < i; q++) { hi = Math.max(hi, c[q].c); lo = Math.min(lo, c[q].c); }
    if (pos[k] != null) { if (c[i].c < pos[k]) pos[k] = null; } else if (c[i].c > hi) pos[k] = -Infinity;
    if (pos[k] != null) { const H = Math.max(hi, c[i].c), L = Math.min(lo, c[i].c); pos[k] = Math.max(pos[k], (H + L) / 2); on++; } });
  const r = ret.slice(i - 89, i + 1), m = r.reduce((a, b) => a + b, 0) / 90, sd = Math.sqrt(r.reduce((a, b) => a + (b - m) ** 2, 0) / 89) * Math.sqrt(365); w[i] = on / 9 * Math.min(2, 0.25 / sd); }
const S0 = 361, N = c.length, day = i => new Date(c[i].t * 1000).toISOString().slice(0, 10);
const pnl = W => { const o = []; for (let i = S0 + 1; i < N; i++) o.push(W[i - 1] * ret[i] - COST * Math.abs(W[i - 1] - (W[i - 2] || 0))); return o; };
const st = a => { let e = 1, p = 1, d = 0; for (const r of a) { e *= 1 + r; p = Math.max(p, e); d = Math.max(d, 1 - e / p); } const m = a.reduce((x, y) => x + y, 0) / a.length, s = Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length); return { days: a.length, yearPct: +(100 * (e ** (365 / a.length) - 1)).toFixed(1), totalPct: +(100 * (e - 1)).toFixed(1), sharpe: +(m / s * Math.sqrt(365)).toFixed(2), worstDropPct: +(100 * d).toFixed(1) }; };
const X = pnl(w), H = pnl(w.map(() => 1)), idx = [...Array(X.length)].map((_, i) => i + S0 + 1), cut = d => idx.findIndex(i => day(i) >= d), third = k => [Math.floor(k * X.length / 3), Math.floor((k + 1) * X.length / 3)];
const P = cut('2025-03-15'), y = {}; idx.forEach((i, k) => (y[day(i).slice(0, 4)] ||= []).push(X[k]));
let seed = 3, beat = 0, pb = 0; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, sum = a => a.reduce((x, z) => x + z, 0), act = w.slice(S0);
for (let r = 0; r < 2000; r++) { const s = 30 + Math.floor(rnd() * (act.length - 60)), W = [...w.slice(0, S0), ...act.slice(s), ...act.slice(0, s)], q = pnl(W); if (sum(X) > sum(q)) beat++; if (sum(X.slice(P)) > sum(q.slice(P))) pb++; }
const out = { from: day(S0 + 1), to: day(N - 1), all: st(X), hold: st(H), thirds: [0, 1, 2].map(k => st(X.slice(...third(k)))), afterPaper: st(X.slice(P)), holdAfterPaper: st(H.slice(P)), beatsRandomPct: beat / 20, beatsRandomAfterPaperPct: pb / 20, years: Object.fromEntries(Object.entries(y).map(([k, a]) => [k, st(a).totalPct])), weightNow: +w.at(-1).toFixed(2) };
out.pass = out.thirds.every(t => t.totalPct > 0) && out.afterPaper.totalPct > 0 && out.beatsRandomPct >= 95; console.log(JSON.stringify(out, null, 1)); fs.writeFileSync(new URL('donchian_ensemble_btc_results.json', import.meta.url), JSON.stringify(out, null, 1));
