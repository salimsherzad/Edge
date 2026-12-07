// ZONE: skip Zone trades around the US stock-market open? (Ultron, Dec 8, world idea)
// Evidence for the idea: since spot ETFs, BTC volume and volatility cluster at the US open (CryptoSlate "crypto now moves on Wall Street time";
// Coinbase Institutional "Trading activity from a US lens"). A limit order resting at a zone may get run over by the open burst.
// Same live Zone rule as zone_one_open.mjs. Run: node research/fetch_data.mjs; node research/zone_us_open.mjs
import fs from 'fs'; import vm from 'node:vm';
const PEN = 0.05, TPM = 0.5, COST = 30, HOLD = 48 * 3600;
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
    if (d > 0 ? b.l <= edge - PEN * atrAt(b.t) : b.h >= edge + PEN * atrAt(b.t)) { const a = atrAt(b.t), stop = far - d * 0.25 * a, tp = edge + d * TPM * a, r = sim(j, d, edge, stop, tp);
      T.push({ t: b.t, d, R: Math.abs(edge - stop), tpD: TPM * a, pnl: r.pnl - COST, exitT: r.exitT }); break; } } }
T.sort((a, b) => a.t - b.t); { const seen = new Set(); T = T.filter(x => { const k = x.d + ':' + x.t; if (seen.has(k)) return false; seen.add(k); return true; }); }

const live = (xs, block) => { const last = { 1: -Infinity, '-1': -Infinity }; let busy = 0; return xs.filter(x => { if (block && block(x)) return false; if (x.t < last[x.d] + 4 * 3600) return false; if (x.t < busy) return false; last[x.d] = x.t; busy = Math.max(busy, x.exitT); return true; }); };
const thirds = [0, 1, 2].map(k => c15[Math.floor(k * c15.length / 3)].t).concat(Infinity);
const s = xs => xs.length ? `${String(xs.length).padStart(3)}tr ${String(Math.round(xs.filter(x => x.pnl > 0).length / xs.length * 100)).padStart(3)}% avg $${String(Math.round(xs.reduce((a, x) => a + x.pnl, 0) / xs.length)).padStart(4)} tot $${String(Math.round(xs.reduce((a, x) => a + x.pnl, 0))).padStart(6)}` : '  0';
const rep = (nm, xs) => console.log(nm.padEnd(26), '|', [0, 1, 2].map(k => s(xs.filter(x => x.t >= thirds[k] && x.t < thirds[k + 1]))).join(' || '), '|| ALL', s(xs));
console.log('data', new Date(c15[0].t * 1000).toISOString().slice(0, 10), 'to', new Date(c15.at(-1).t * 1000).toISOString().slice(0, 10), '(per 1 BTC, $30 cost, strict fill)');
const cur = live(T); rep('CURRENT (live rule)', cur);
const min = t => { const d = new Date(t * 1000); return d.getUTCHours() * 60 + d.getUTCMinutes(); }, wk = t => { const g = new Date(t * 1000).getUTCDay(); return g > 0 && g < 6; };
// US stock open = 13:30 UTC (EDT, Jun-Oct) or 14:30 UTC (EST, Nov-Dec); use the right one per date
const open = t => (t < Date.UTC(2026, 10, 1) / 1000 ? 13 * 60 + 30 : 14 * 60 + 30);
const inWin = (x, a, b) => wk(x.t) && min(x.t) >= open(x.t) + a && min(x.t) < open(x.t) + b;
for (const [a, b] of [[-30, 60], [0, 60], [0, 90], [-60, 0]]) { const v = live(T, x => inWin(x, a, b)); rep(`skip US open ${a}..+${b}m`, v); rep('  trades it removes', cur.filter(x => !v.includes(x))); }
