// KALSHI 15-MIN TEST (Dec 4, Salim's question): can we call "will BTC be higher in 15 minutes?" often enough to bet more?
// For every 15-min bar we read the situation at its open using closed candles only (zones rebuilt each closed hour,
// trends from closed bars), guess UP or DOWN, and score the guess with the bar's close vs open (the Kalshi KXBTC15M question).
// Breakeven at a 50c price with Kalshi's fee (~1.75c) plus ~1c spread is about 53.5% right.
import fs from 'fs'; import vm from 'node:vm';
const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL('../engine.js', import.meta.url), 'utf8'), ctx); const E = ctx.window.E;
const { c15, c60 } = JSON.parse(fs.readFileSync(new URL('data.json', import.meta.url)));
const st15 = E.supertrend(c15).dir, st60 = E.supertrend(c60).dir;
const lb = (arr, t, g = 0) => { let lo = 0, hi = arr.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m].t + g <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
const atrAt = t => { const i = lb(c60, t, 3600); const c = c60.slice(Math.max(0, i - 14), i + 1); return c.reduce((s, b) => s + b.h - b.l, 0) / c.length; };
const KZ = []; // zones known at each closed hour
for (let i = 140; i < c60.length; i++) { const t = c60[i].t + 3600, i15 = lb(c15, t, 900); KZ.push({ t, K: E.keyZones(c15.slice(i15 - 119, i15 + 1), c60.slice(i - 119, i + 1), c60[i].c, null, null) }); }
const rows = [];
for (let j = 600; j < c15.length; j++) { const b = c15[j], t = b.t; const ki = lb(KZ, t); if (ki < 0) continue; const K = KZ[ki].K, a = atrAt(t), p = b.o;
  const dem = K.dem.strong || K.dem.near, sup = K.sup.strong || K.sup.near;
  const nearDem = dem && p >= dem.bot && p <= dem.top + 0.25 * a, nearSup = sup && p <= sup.top && p >= sup.bot - 0.25 * a;
  const zone = nearDem && !nearSup ? 1 : nearSup && !nearDem ? -1 : 0;
  const tr15 = st15[j - 1], tr60 = st60[lb(c60, t, 3600)], prev = Math.sign(c15[j - 1].c - c15[j - 1].o);
  rows.push({ t, up: Math.sign(b.c - b.o), zone, tr15, tr60, prev }); }
const thirds = [0, 1, 2].map(k => rows[Math.floor(k * rows.length / 3)].t).concat(Infinity);
const days = (rows.at(-1).t - rows[0].t) / 86400;
const rep = (nm, f) => { const out = [0, 1, 2].map(k => { const xs = rows.filter(r => r.t >= thirds[k] && r.t < thirds[k + 1]).map(r => [f(r), r.up]).filter(([g, u]) => g && u); return xs.length ? Math.round(xs.filter(([g, u]) => g === u).length / xs.length * 1000) / 10 + '% (' + xs.length + ')' : '-'; });
  const n = rows.filter(r => f(r) && r.up).length; console.log(nm.padEnd(34), out.join(' | '), '| per day', (n / days).toFixed(1)); };
rep('always UP', () => 1);
rep('15m trend', r => r.tr15); rep('1h trend', r => r.tr60); rep('last bar again', r => r.prev); rep('last bar reverses', r => -r.prev);
rep('near zone (bounce)', r => r.zone); rep('near zone + 1h trend agrees', r => r.zone && r.zone === r.tr60 ? r.zone : 0);
rep('near zone + 15m trend agrees', r => r.zone && r.zone === r.tr15 ? r.zone : 0);
rep('15m + 1h trend agree', r => r.tr15 === r.tr60 ? r.tr15 : 0);
