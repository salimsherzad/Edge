// KALSHI LAB, step 2: one row per settled 15-min market with what was knowable at each decision minute.
// Zones and trends are built only from CLOSED 15-min / 1-hour bars (rolled up from the Coinbase 1-min data) before the window opens.
// Distance model: chance BTC finishes above the strike = Phi((price - strike) / (1-min volatility of the last hour x sqrt(minutes left))).
import fs from 'fs'; import vm from 'node:vm';
const D = new URL('./data/', import.meta.url).pathname;
const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL('../../engine.js', import.meta.url), 'utf8'), ctx); const E = ctx.window.E;
const M = JSON.parse(fs.readFileSync(D + 'markets.json')), C = JSON.parse(fs.readFileSync(D + 'candles.json')), B = JSON.parse(fs.readFileSync(D + 'btc1m.json'));
const bi = new Map(B.map((b, i) => [b[0], i]));
const roll = sec => { const out = [], m = new Map(); for (const [t, o, h, l, c, v] of B) { const k = Math.floor(t / sec) * sec; let b = m.get(k); if (!b) { b = { t: k, o, h, l, c, v: 0 }; m.set(k, b); out.push(b); } b.h = Math.max(b.h, h); b.l = Math.min(b.l, l); b.c = c; b.v += v; } return out; };
const c15 = roll(900), c60 = roll(3600), st15 = E.supertrend(c15).dir, st60 = E.supertrend(c60).dir;
const lb = (arr, t) => { let lo = 0, hi = arr.length - 1, r = -1; while (lo <= hi) { const x = (lo + hi) >> 1; if (arr[x].t <= t) { r = x; lo = x + 1; } else hi = x - 1; } return r; };
const zc = new Map(); const zonesAt = o => { const h = Math.floor(o / 3600) * 3600; if (zc.has(h)) return zc.get(h); // bars that CLOSED by the hour
  const i60 = lb(c60, h - 3600), i15 = lb(c15, h - 900); let K = null; if (i60 >= 120 && i15 >= 120) K = E.keyZones(c15.slice(i15 - 119, i15 + 1), c60.slice(i60 - 119, i60 + 1), c60[i60].c, null, null); zc.set(h, K); return K; };
const mv = M.map(m => Math.abs(m.ev - m.k)); const med = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const hr = t => +new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }).format(new Date(t * 1000));
const Phi = x => { const t = 1 / (1 + 0.2316419 * Math.abs(x)), d = 0.3989423 * Math.exp(-x * x / 2), p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; };
const rows = [];
M.forEach((m, i) => { const cs = C[m.t], o = Date.parse(m.o) / 1000; if (!cs || cs.length < 5 || i < 700) return;
  const K = zonesAt(o), j0 = bi.get(o), a15 = (() => { const k = lb(c60, o - 3600); const c = c60.slice(Math.max(0, k - 14), k + 1); return c.reduce((s, b) => s + b.h - b.l, 0) / c.length; })();
  let z = 0; if (K && j0 != null) { const p = B[j0][1], dem = K.dem.strong || K.dem.near, sup = K.sup.strong || K.sup.near;
    const nd = dem && p >= dem.bot && p <= dem.top + 0.25 * a15, ns = sup && p <= sup.top && p >= sup.bot - 0.25 * a15; z = nd && !ns ? 1 : ns && !nd ? -1 : 0; }
  const k15 = lb(c15, o - 900), k60 = lb(c60, o - 3600);
  const kAt = mm => { let r = null; for (const c of cs) { if (c[0] <= o + mm * 60) r = c; else break; } return r && r[1] && r[2] ? r : null; };
  const lead = {}; for (const mm of [3, 7]) { const r = kAt(mm); lead[mm] = r ? Math.sign((r[1] + r[2]) / 2 - 0.5) : 0; }
  const path = []; for (let mm = 1; mm <= 14; mm++) { const r = kAt(mm); path.push(r ? [r[1], r[2]] : null); }
  const snaps = {};
  for (const mm of [1, 2, 3, 5, 7, 9, 10, 11, 12]) { const k = path[mm - 1], j = bi.get(o + (mm - 1) * 60); if (!k || j == null || j < 65) continue; const px = B[j][4];
    let ss = 0; for (let q = j - 59; q <= j; q++) { const r = Math.log(B[q][4] / B[q - 1][4]); ss += r * r; } const sd = Math.sqrt(ss / 60) * px;
    let pv = 0, vv = 0; for (let q = j - 4; q <= j; q++) { pv += B[q][5] * Math.sign(B[q][4] - B[q][1]); vv += B[q][5]; }
    const kp = path[mm - 3]; snaps[mm] = { kmom: kp ? Math.sign((k[0] + k[1]) - (kp[0] + kp[1])) : 0, ya: k[0], yb: k[1], pUp: Phi((px - m.k) / (sd * Math.sqrt(15 - mm) + 1e-9)), press: vv ? pv / vv : 0, mom: Math.sign(px - B[j - 3][4]) }; }
  const h = hr(o); rows.push({ t: o, res: m.res, wild: mv.slice(i - 8, i).reduce((x, y) => x + y, 0) / 8 > 1.5 * med(mv.slice(i - 672, i)), sess: h < 3 || h >= 20 ? 'Asia' : h < 8 ? 'London' : h < 16 ? 'NY' : 'Eve',
    z, tr15: k15 >= 0 ? st15[k15] : 0, tr60: k60 >= 0 ? st60[k60] : 0, lead, path, snaps }); });
fs.writeFileSync(D + 'feats.json', JSON.stringify(rows)); console.log('feature rows', rows.length, new Date(rows[0].t * 1000).toISOString().slice(0, 10), '->', new Date(rows.at(-1).t * 1000).toISOString().slice(0, 10));
