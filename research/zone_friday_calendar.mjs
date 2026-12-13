// ZONE FRIDAY CALENDAR SPLIT (Ultron, Dec 13, Vision request): is the Fri 08-16 UTC edge options expiry, payroll Fridays, or holiday weeks?
// before expiry and RELEASE it after (cointelegraph/cryptoslate coverage, Theory). Zone is a fade: does it win more in the pin window and lose after?
// Same trades, gate and pass test as zone_trend_veto.mjs. Control: skip the SAME NUMBER of trades at random (200 draws).
// Run: node research/fetch_data.mjs; node research/zone_expiry.mjs   (out of sample: node research/fetch_old.mjs; DATA=data_old.json node research/zone_expiry.mjs)
import fs from 'fs'; import vm from 'node:vm';
const PEN = 0.05, TPM = 0.5, COST = 30;
const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL('../engine.js', import.meta.url), 'utf8'), ctx); const E = ctx.window.E;
const { c15, c60 } = JSON.parse(fs.readFileSync(new URL(process.env.DATA || 'data.json', import.meta.url)));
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

const thirds = [0, 1, 2].map(k => c15[Math.floor(k * c15.length / 3)].t).concat(Infinity);
const tot = xs => xs.reduce((a, x) => a + x.pnl, 0);
const s = xs => xs.length ? `${String(xs.length).padStart(3)}tr ${String(Math.round(xs.filter(x => x.pnl > 0).length / xs.length * 100)).padStart(3)}% avg $${String(Math.round(tot(xs) / xs.length)).padStart(4)} tot $${String(Math.round(tot(xs))).padStart(6)}` : '  0';
const by3 = xs => [0, 1, 2].map(k => xs.filter(x => x.t >= thirds[k] && x.t < thirds[k + 1]));
const rep = (nm, xs) => console.log(nm.padEnd(30), '|', by3(xs).map(s).join(' || '), '|| ALL', s(xs));
console.log('data', new Date(c15[0].t * 1000).toISOString().slice(0, 10), 'to', new Date(c15.at(-1).t * 1000).toISOString().slice(0, 10), '(per 1 BTC, $30 cost, strict fill)');
const base = gate(cur); rep('CURRENT (live rule)', base);
const wd = t => new Date(t * 1000).getUTCDay(), hh = t => new Date(t * 1000).getUTCHours(), D = t => new Date(t * 1000);
const rel = t => wd(t) === 5 && hh(t) >= 8 && hh(t) < 16;
// Payroll proxy = FIRST Friday of the month (BLS usual slot; the 2025 shutdown moved some releases off Fridays, so this is approximate).
const firstFri = t => D(t).getUTCDate() <= 7;
const lastFri = t => D(t).getUTCDate() + 7 > new Date(Date.UTC(D(t).getUTCFullYear(), D(t).getUTCMonth() + 1, 0)).getUTCDate();
const quarterly = t => lastFri(t) && [2, 5, 8, 11].includes(D(t).getUTCMonth());
const holiday = t => ['2025-12-26', '2026-01-02', '2026-07-03', '2026-11-27', '2026-04-03', '2026-12-25'].includes(D(t).toISOString().slice(0, 10));
const R = base.filter(x => rel(x.t));
rep('release Fri08-16 (all)', R);
rep('  payroll proxy (1st Fri)', R.filter(x => firstFri(x.t))); rep('  quarterly expiry', R.filter(x => quarterly(x.t))); rep('  monthly expiry (last Fri, not qtr)', R.filter(x => lastFri(x.t) && !quarterly(x.t)));
rep('  holiday-week Fri', R.filter(x => holiday(x.t)));
const ord = R.filter(x => !firstFri(x.t) && !lastFri(x.t) && !holiday(x.t)); rep('  ORDINARY Fri (none of above)', ord);
// drop best Friday trade: does the 1.5x extra still help?
const best = [...R].sort((a, b) => b.pnl - a.pnl)[0]; const Rb = R.filter(x => x !== best);
console.log('extra from 1.5x on release trades: all', Math.round(0.5 * tot(R)), '| without best trade', Math.round(0.5 * tot(Rb)), '| by third', by3(R).map(a => Math.round(0.5 * tot(a))));
// Week-shuffle control: label a random Friday-08-16 window from other weekdays' same hours (Mon-Thu 08-16) and compare avg
const other = base.filter(x => [1, 2, 3, 4].includes(wd(x.t)) && hh(x.t) >= 8 && hh(x.t) < 16); rep('  control Mon-Thu 08-16 UTC', other);
let beat = 0; const avgR = tot(R) / R.length; for (let i = 0; i < 2000; i++) { const s = [...other].sort(() => Math.random() - 0.5).slice(0, R.length); if (tot(s) / s.length >= avgR) beat++; } console.log('random Mon-Thu 08-16 sets (same size) with avg >= Friday:', (beat / 20).toFixed(1) + '%');
