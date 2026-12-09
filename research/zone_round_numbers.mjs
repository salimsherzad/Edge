// ROUND-NUMBER TEST (Dec 9, idea from Osler, NY Fed Staff Report 125: take-profit orders cluster AT round numbers, stop-loss orders just PAST them,
// so moves tend to stall at round numbers and speed up once through). Variants on the live Zone rule:
//   RT: if a $1,000 round number sits between entry and target (at least 0.25 hourly moves from entry), take profit $10 before it.
//   RS: if a $1,000 round number sits within 0.15 hourly moves beyond the stop, move the stop $25 past the round number (risk grows).
// Same pass rule as zone_session_shorts.mjs. Run: node research/zone_round_numbers.mjs
// (based on) ZONE SHORTS BY SESSION (Ultron market watch, Dec 9): live Zone shorts went 3/3 in New York hours (8am-4pm ET) but 2/6, -3.2R outside.
// Question: block Zone shorts outside New York hours? Or require the 1-hour Supertrend to agree with shorts?
// Same trades as zone_one_open.mjs (live rule: strong zones, strict fill PEN=0.05, target 0.5 hourly moves, stop 0.25 past the far side,
// $30/BTC, 1 per direction per 4h, ONE-ANY open). Filters are applied BEFORE the one-open gate (a blocked trade frees the slot).
// Pass = beats CURRENT in total $ overall and in at least 2 of 3 thirds, not badly worse in any, and the blocked trades must not beat random.
// Run: node research/fetch_data.mjs (or gunzip -k research/data.json.gz); node research/zone_session_shorts.mjs
import fs from 'fs'; import vm from 'node:vm';
const MODE = process.env.MODE || ''; const PEN = 0.05, TPM = 0.5, COST = 30;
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
    if (d > 0 ? b.l <= edge - PEN * atrAt(b.t) : b.h >= edge + PEN * atrAt(b.t)) { const a = atrAt(b.t); let stop = far - d * 0.25 * a, tp = edge + d * TPM * a; if (MODE === 'RT') { const R = d > 0 ? Math.ceil(edge / 1000) * 1000 : Math.floor(edge / 1000) * 1000; if ((R - edge) * d >= 0.25 * a && (tp - R) * d > 0) tp = R - d * 10; } if (MODE === 'RS') { const R = d > 0 ? Math.floor(stop / 1000) * 1000 : Math.ceil(stop / 1000) * 1000; if (Math.abs(stop - R) <= 0.15 * a) stop = R - d * 25; } const r = sim(j, d, edge, stop, tp);
      T.push({ t: b.t, d, R: Math.abs(edge - stop), tpD: TPM * a, pnl: r.pnl - COST, exitT: r.exitT }); break; } } }
T.sort((a, b) => a.t - b.t); { const seen = new Set(); T = T.filter(x => { const k = x.d + ':' + x.t; if (seen.has(k)) return false; seen.add(k); return true; }); }
const last = { 1: -Infinity, '-1': -Infinity }; const cur = T.filter(x => { if (x.t < last[x.d] + 4 * 3600) return false; last[x.d] = x.t; return true; });
const gate = xs => { let busy = 0; return xs.filter(x => { if (x.t < busy) return false; busy = Math.max(busy, x.exitT); return true; }); };
const v = gate(cur); const thirds = [0, 1, 2].map(k => c15[Math.floor(k * c15.length / 3)].t).concat(Infinity);
const tot = xs => xs.reduce((a, x) => a + x.pnl, 0);
console.log(JSON.stringify({ mode: MODE || 'CURRENT', n: v.length, won: +(v.filter(x => x.pnl > 0).length / v.length).toFixed(3), total: Math.round(tot(v)), thirds: [0, 1, 2].map(k => Math.round(tot(v.filter(x => x.t >= thirds[k] && x.t < thirds[k + 1])))) }));
