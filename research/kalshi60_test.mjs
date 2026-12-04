// KALSHI 1-HOUR TEST (Dec 4): same idea as kalshi15_test.mjs but for "will BTC be higher at the end of the hour than at its start?"
// (Kalshi's hourly KXBTCD markets ask "above $X at H:00"; the strike nearest the price at the start is this question.)
import fs from 'fs'; import vm from 'node:vm';
const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL('../engine.js', import.meta.url), 'utf8'), ctx); const E = ctx.window.E;
const { c15, c60 } = JSON.parse(fs.readFileSync(new URL('data.json', import.meta.url)));
const st15 = E.supertrend(c15).dir, st60 = E.supertrend(c60).dir;
const lb = (arr, t, g = 0) => { let lo = 0, hi = arr.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m].t + g <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
const atrAt = t => { const i = lb(c60, t, 3600); const c = c60.slice(Math.max(0, i - 14), i + 1); return c.reduce((s, b) => s + b.h - b.l, 0) / c.length; };
const rows = [];
for (let i = 150; i < c60.length; i++) { const b = c60[i], t = b.t, i15 = lb(c15, t, 900); if (i15 < 119) continue;
  const K = E.keyZones(c15.slice(i15 - 119, i15 + 1), c60.slice(i - 119, i), c60[i - 1].c, null, null), a = atrAt(t), p = b.o;
  const dem = K.dem.strong || K.dem.near, sup = K.sup.strong || K.sup.near;
  for (const w of [0.25, 0.5]) { }
  const near = w => { const nd = dem && p >= dem.bot && p <= dem.top + w * a, ns = sup && p <= sup.top && p >= sup.bot - w * a; return nd && !ns ? 1 : ns && !nd ? -1 : 0; };
  rows.push({ t, up: Math.sign(b.c - b.o), z25: near(0.25), z50: near(0.5), tr60: st60[i - 1], tr15: st15[i15], prev: Math.sign(c60[i - 1].c - c60[i - 1].o) }); }
const thirds = [0, 1, 2].map(k => rows[Math.floor(k * rows.length / 3)].t).concat(Infinity), days = (rows.at(-1).t - rows[0].t) / 86400;
const rep = (nm, f) => { const out = [0, 1, 2].map(k => { const xs = rows.filter(r => r.t >= thirds[k] && r.t < thirds[k + 1]).map(r => [f(r), r.up]).filter(([g, u]) => g && u); return xs.length ? Math.round(xs.filter(([g, u]) => g === u).length / xs.length * 1000) / 10 + '% (' + xs.length + ')' : '-'; });
  console.log(nm.padEnd(34), out.join(' | '), '| per day', (rows.filter(r => f(r) && r.up).length / days).toFixed(1)); };
rep('always UP', () => 1); rep('1h trend', r => r.tr60); rep('15m trend', r => r.tr15); rep('last hour reverses', r => -r.prev);
rep('near zone 0.25 (bounce)', r => r.z25); rep('near zone 0.5 (bounce)', r => r.z50);
rep('near zone 0.25 + 1h trend', r => r.z25 && r.z25 === r.tr60 ? r.z25 : 0); rep('near zone 0.5 + 1h trend', r => r.z50 && r.z50 === r.tr60 ? r.z50 : 0);
