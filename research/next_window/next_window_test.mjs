// NEXT 15-MIN WINDOW TEST (Salim, Dec 12): "1-2 minutes before the next Kalshi 15-min bet opens, read the market (trend, higher highs /
// lower lows, pressure, flow, supply / demand zones, how far the window moved) and predict if the NEXT window closes UP or DOWN. If we win
// 2 of 3 or 3 of 5 at the opening price (~50c) we are in profit."
// Method: Coinbase BTC-USD 1-min candles, 150 days. For every 15-min window W, the reading is taken 1 minute before W opens (only candles
// that closed by then). Result = W's close vs W's open (the Kalshi KXBTC15M question). Breakeven at 50c with Kalshi's fee: about 52%;
// paying a 51-52c ask: about 53.5%. Single rules are scored on thirds of the period; a logistic model is trained on the first 60% of days
// and scored on the last 40% (two halves), never on the data it learned from.
// Run from repo root: node research/next_window/next_window_test.mjs research/next_window/btc1m_150d.json.gz
import fs from 'fs'; import zlib from 'zlib'; import vm from 'node:vm';
const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(fs.readFileSync('engine.js', 'utf8'), ctx); const E = ctx.window.E;
const raw = JSON.parse(zlib.gunzipSync(fs.readFileSync(process.argv[2]))); // [t, open, high, low, close, vol] (research/fetch_1m.mjs order)
const m1 = raw.map(r => ({ t: r[0], o: r[1], h: r[2], l: r[3], c: r[4], v: r[5] })).sort((a, b) => a.t - b.t);
const idx = new Map(m1.map((b, i) => [b.t, i]));
const agg = (g) => { const out = []; let cur = null; for (const b of m1) { const k = Math.floor(b.t / g) * g; if (!cur || cur.t !== k) { if (cur) out.push(cur); cur = { t: k, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v, n: 1 }; } else { cur.h = Math.max(cur.h, b.h); cur.l = Math.min(cur.l, b.l); cur.c = b.c; cur.v += b.v; cur.n++; } } if (cur) out.push(cur); return out.filter(x => x.n >= g / 60 - 1); };
const c15 = agg(900), c60 = agg(3600), c240 = agg(14400);
const st15 = E.supertrend(c15).dir, st60 = E.supertrend(c60).dir, st240 = E.supertrend(c240).dir;
const lb = (arr, t) => { let lo = 0, hi = arr.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m].t <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
// closed-bar helpers: a 15m bar starting at s is closed at s+900
const atr = (bars) => bars.length ? bars.reduce((s, b, i) => s + Math.max(b.h - b.l, i ? Math.abs(b.h - bars[i - 1].c) : 0, i ? Math.abs(b.l - bars[i - 1].c) : 0), 0) / bars.length : 1;
const rsi = (cl, n = 14) => { let g = 0, l = 0; for (let i = cl.length - n; i < cl.length; i++) { const d = cl[i] - cl[i - 1]; if (d > 0) g += d; else l -= d; } return l === 0 ? 100 : 100 - 100 / (1 + g / l); };
const structure = bars => { // last two swing highs / lows (3-bar pivots) on closed 15m bars: +1 higher high & higher low, -1 lower high & lower low
  const H = [], L = []; for (let i = 3; i < bars.length - 3; i++) { const b = bars[i]; if ([1, 2, 3].every(k => b.h >= bars[i - k].h && b.h >= bars[i + k].h)) H.push(b.h); if ([1, 2, 3].every(k => b.l <= bars[i - k].l && b.l <= bars[i + k].l)) L.push(b.l); }
  if (H.length < 2 || L.length < 2) return 0; const hh = H.at(-1) > H.at(-2), hl = L.at(-1) > L.at(-2); return hh && hl ? 1 : !hh && !hl ? -1 : 0; };
// zones known at each closed hour (keyZones from the last 120 closed 15m and 1h bars)
const ZC = new Map(); const zonesAt = t => { const h = Math.floor(t / 3600) * 3600; if (ZC.has(h)) return ZC.get(h); const i15 = lb(c15, h - 900), i60 = lb(c60, h - 3600); let K = null;
  if (i15 > 130 && i60 > 130) { try { K = E.keyZones(c15.slice(i15 - 119, i15 + 1), c60.slice(i60 - 119, i60 + 1), c60[i60].c, null, null); } catch (e) { } } ZC.set(h, K); return K; };
const rows = [];
for (let j = 300; j < c15.length; j++) { const W = c15[j]; if (W.n < 15) continue; const T = W.t - 60; // reading time: 1 minute before W opens
  const iT = idx.get(T - 60); if (iT == null || iT < 300) continue; const px = m1[iT].c; // last closed 1-min candle (closed at T)
  const prev = c15[j - 1], cur0 = prev.o; // the window that is ending (its last minute not closed yet)
  const done15 = c15.slice(0, j - 1).slice(-120); if (done15.length < 100) continue; const a15 = atr(done15.slice(-14)) || 1;
  const i60 = lb(c60, T - 3600), i240 = lb(c240, T - 14400); if (i60 < 20 || i240 < 5) continue;
  const last = (n) => m1.slice(iT - n + 1, iT + 1); const L15 = last(14), L60 = last(60);
  const volP = bs => { let u = 0, d = 0; for (const b of bs) { if (b.c > b.o) u += b.v; else if (b.c < b.o) d += b.v; } return u + d ? (u - d) / (u + d) : 0; };
  const hi15 = Math.max(...L15.map(b => b.h)), lo15 = Math.min(...L15.map(b => b.l)), clv = hi15 > lo15 ? (px - lo15) / (hi15 - lo15) * 2 - 1 : 0;
  const K = zonesAt(T); let zone = 0, zd = 0; if (K) { const dm = K.dem.near, sp = K.sup.near; const dd = dm ? (px - dm.top) / a15 : 9, ds = sp ? (sp.bot - px) / a15 : 9; if (dd < 0.5 && dd < ds) zone = 1; else if (ds < 0.5 && ds < dd) zone = -1; zd = Math.max(-3, Math.min(3, ds - dd)); }
  const f = { cur: (px - cur0) / a15, prev: (c15[j - 2].c - c15[j - 2].o) / a15, r5: (px - m1[iT - 5].c) / a15, r60: (px - m1[iT - 60].c) / a15, r240: (px - m1[iT - 240].c) / a15,
    st15: st15[j - 2], st60: st60[i60], st240: st240[i240], str: structure(done15.slice(-60)), vp15: volP(L15), vp60: volP(L60), clv, zone, zd, rsi: (rsi(done15.map(b => b.c)) - 50) / 50,
    vol: Math.log((L15.reduce((s, b) => s + b.v, 0) + 1) / (L60.reduce((s, b) => s + b.v, 0) / 4 + 1)), rng: (hi15 - lo15) / a15 };
  rows.push({ t: W.t, day: Math.floor(W.t / 86400), up: W.c > W.o ? 1 : W.c < W.o ? 0 : null, f }); }
const R = rows.filter(r => r.up != null); const names = Object.keys(R[0].f);
const thirds = [0, 1, 2].map(k => R[Math.floor(k * R.length / 3)].t).concat(Infinity);
const score = (sel) => [0, 1, 2].map(k => { const xs = R.filter(r => r.t >= thirds[k] && r.t < thirds[k + 1]).map(r => [sel(r), r.up]).filter(([g]) => g); return xs.length ? +(100 * xs.filter(([g, u]) => (g > 0) === (u === 1)).length / xs.length).toFixed(1) + '% of ' + xs.length : '-'; });
const out = { windows: R.length, from: new Date(R[0].t * 1000).toISOString().slice(0, 10), to: new Date(R.at(-1).t * 1000).toISOString().slice(0, 10), baseUp: +(100 * R.filter(r => r.up).length / R.length).toFixed(1), rules: {}, model: null };
const rule = (nm, sel) => { out.rules[nm] = score(sel); };
rule('15m trend', r => r.f.st15); rule('1h trend', r => r.f.st60); rule('4h trend', r => r.f.st240); rule('structure HH/HL vs LH/LL', r => r.f.str);
rule('this window direction (continue)', r => Math.sign(r.f.cur)); rule('this window reverses', r => -Math.sign(r.f.cur));
rule('big move this window (>1 ATR) reverses', r => Math.abs(r.f.cur) > 1 ? -Math.sign(r.f.cur) : 0); rule('big move this window continues', r => Math.abs(r.f.cur) > 1 ? Math.sign(r.f.cur) : 0);
rule('last 5 min momentum', r => Math.sign(r.f.r5)); rule('last hour momentum', r => Math.sign(r.f.r60)); rule('volume pressure 15m', r => Math.sign(r.f.vp15)); rule('volume pressure 1h', r => Math.sign(r.f.vp60));
rule('close near 15m high/low (CLV) continues', r => Math.abs(r.f.clv) > 0.6 ? Math.sign(r.f.clv) : 0); rule('near zone bounce', r => r.f.zone);
rule('near zone + 1h trend agree', r => r.f.zone && r.f.zone === r.f.st60 ? r.f.zone : 0); rule('RSI extreme reverses', r => Math.abs(r.f.rsi) > 0.4 ? -Math.sign(r.f.rsi) : 0);
rule('all trends + structure agree', r => r.f.st15 === r.f.st60 && r.f.st60 === r.f.st240 && r.f.str === r.f.st60 ? r.f.st60 : 0);
rule('trend + pressure + structure agree', r => r.f.st60 === Math.sign(r.f.vp60) && r.f.str === r.f.st60 ? r.f.st60 : 0);
// logistic model: train on the first 60% of days, test on the last 40% (two halves)
const days = [...new Set(R.map(r => r.day))].sort((a, b) => a - b), cut = days[Math.floor(days.length * 0.6)], tr = R.filter(r => r.day < cut), te = R.filter(r => r.day >= cut);
const mu = {}, sd = {}; for (const n of names) { const v = tr.map(r => r.f[n]); mu[n] = v.reduce((s, x) => s + x, 0) / v.length; sd[n] = Math.sqrt(v.reduce((s, x) => s + (x - mu[n]) ** 2, 0) / v.length) || 1; }
const X = r => names.map(n => Math.max(-4, Math.min(4, (r.f[n] - mu[n]) / sd[n]))); let w = names.map(() => 0), b0 = 0;
for (let ep = 0; ep < 200; ep++) { const g = names.map(() => 0); let gb = 0; for (const r of tr) { const x = X(r), z = b0 + x.reduce((s, v, i) => s + v * w[i], 0), p = 1 / (1 + Math.exp(-z)), e = p - r.up; gb += e; x.forEach((v, i) => g[i] += e * v); } w = w.map((v, i) => v - 0.5 * (g[i] / tr.length + 0.01 * v)); b0 -= 0.5 * gb / tr.length; }
const P = r => 1 / (1 + Math.exp(-(b0 + X(r).reduce((s, v, i) => s + v * w[i], 0))));
const half = te[Math.floor(te.length / 2)].t; const evalM = (set, th) => { const xs = set.filter(r => Math.abs(P(r) - 0.5) >= th); return xs.length ? +(100 * xs.filter(r => (P(r) > 0.5) === (r.up === 1)).length / xs.length).toFixed(1) + '% of ' + xs.length : '-'; };
out.model = { trainedOn: `${tr.length} windows before ${new Date(cut * 86400000).toISOString().slice(0, 10)}`, weights: Object.fromEntries(names.map((n, i) => [n, +w[i].toFixed(3)])),
  test: [0, 0.02, 0.04, 0.06].map(th => ({ minEdge: th, firstHalf: evalM(te.filter(r => r.t < half), th), secondHalf: evalM(te.filter(r => r.t >= half), th) })) };
fs.writeFileSync('research/next_window/next_window_results.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
// FORCED CALL WITH GRADES (Salim, Dec 12: "always a call, UP or DOWN, with grade A, B, C"). Order: big move (>1x ATR) reverses = A;
// medium move (0.5-1x) reverses = B1; RSI extreme reverses = B2; near zone bounces = B3; otherwise this window's direction reverses = C.
{ const grade = r => { const f = r.f; if (Math.abs(f.cur) > 1) return ['A', -Math.sign(f.cur)]; if (Math.abs(f.cur) > 0.5) return ['B1', -Math.sign(f.cur)];
    if (Math.abs(f.rsi) > 0.4) return ['B2', -Math.sign(f.rsi)]; if (f.zone) return ['B3', f.zone]; return ['C', -Math.sign(f.cur) || f.st15]; };
  const G = {}; for (const r of R) { const [g, d] = grade(r); if (!d) continue; const k = r.t < thirds[1] ? 0 : r.t < thirds[2] ? 1 : 2; (G[g] ||= [[0, 0], [0, 0], [0, 0]])[k][0]++; if ((d > 0) === (r.up === 1)) G[g][k][1]++; }
  const rep = Object.fromEntries(Object.entries(G).sort().map(([g, a]) => [g, a.map(([n, w]) => `${(100 * w / n).toFixed(1)}% of ${n}`)])); out.grades = rep;
  fs.writeFileSync('research/next_window/next_window_results.json', JSON.stringify(out, null, 1)); console.log('GRADES', JSON.stringify(rep, null, 1)); }
