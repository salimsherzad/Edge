// ULTRON RULES TEST (Dec 6): which filters make Zone trades better? Trend agreement on 15m / 1h / 4h and session.
// Live situation that raised it: two Zone shorts were open at the same time (entries 43,625 and 43,896), both losing.
// Rules tested (all on the same strong-zone trades, strict fill PEN=0.05, target 0.5 hourly moves, stop 0.25 past the far side,
// $30/BTC cost, 24h max, same-candle stop+target = STOP):
//   CURRENT : max 1 new trade per direction per 4 hours (the live rule in robot.mjs / app zoneCalc)
//   ONE-OPEN: CURRENT + no new trade while another trade in the same direction is still open (uses the real exit time)
//   ONE-ANY : CURRENT + no new trade while ANY Zone trade is open
// Scored per trade AND as total $ (fewer trades must still earn more in total), by thirds, plus the skipped trades on their own
// and a random-timing check of the skipped set. Run: node research/fetch_data.mjs (or gunzip -k data.json.gz); node research/zone_one_open.mjs
import fs from 'fs'; import vm from 'node:vm';
const PEN = 0.05, TPM = 0.5, COST = 30;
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
      T.push({ t: b.t, d, R: Math.abs(edge - stop), tpD: TPM * a, pnl: r.pnl * (0.01 / 0.01) - COST, exitT: r.exitT }); break; } } }
T.sort((a, b) => a.t - b.t); { const seen = new Set(); T = T.filter(x => { const k = x.d + ':' + x.t; if (seen.has(k)) return false; seen.add(k); return true; }); }
const last = { 1: -Infinity, '-1': -Infinity }; const cur = T.filter(x => { if (x.t < last[x.d] + 4 * 3600) return false; last[x.d] = x.t; return true; });
const gate = (xs, same) => { const busy = { 1: 0, '-1': 0 }; return xs.filter(x => { const b = same ? busy[x.d] : Math.max(busy[1], busy[-1]); if (x.t < b) return false; busy[x.d] = Math.max(busy[x.d], x.exitT); return true; }); };
const oneOpen = gate(cur, true), oneAny = gate(cur, false);
const thirds = [0, 1, 2].map(k => c15[Math.floor(k * c15.length / 3)].t).concat(Infinity);
const s = xs => xs.length ? `${String(xs.length).padStart(3)}tr ${String(Math.round(xs.filter(x => x.pnl > 0).length / xs.length * 100)).padStart(3)}% avg $${String(Math.round(xs.reduce((a, x) => a + x.pnl, 0) / xs.length)).padStart(4)} total $${String(Math.round(xs.reduce((a, x) => a + x.pnl, 0))).padStart(6)}` : '  0';
// ---- filters (all use CLOSED candles only at the entry time) ----
const rep = (nm, xs) => console.log(nm.padEnd(26), '|', [0, 1, 2].map(k => s(xs.filter(x => x.t >= thirds[k] && x.t < thirds[k + 1]))).join(' || '), '|| ALL', s(xs));
const c4 = []; for (const b of c60) { const k = Math.floor(b.t / 14400) * 14400, x = c4[c4.length - 1]; if (!x || x.t !== k) c4.push({ t: k, o: b.o, h: b.h, l: b.l, c: b.c }); else { x.h = Math.max(x.h, b.h); x.l = Math.min(x.l, b.l); x.c = b.c; } }
const dirAt = (c, g) => { const d = E.supertrend(c).dir; return t => { const i = lb(c, t, g); return i >= 0 ? d[i] : 0; }; };
const st15 = dirAt(c15, 900), st60 = dirAt(c60, 3600), st4 = dirAt(c4, 14400);
const etH = t => { const d = new Date(t * 1000); const h = (d.getUTCHours() + 24 - 5) % 24; return h; }; // ET (winter offset is fine for a rough split)
const base = oneAny; rep('ZONE now (one open)', base);
for (const [nm, f] of [['15m trend', st15], ['1h trend', st60], ['4h trend', st4]]) { rep(' WITH ' + nm, base.filter(x => f(x.t) === x.d)); rep(' AGAINST ' + nm, base.filter(x => f(x.t) === -x.d)); }
rep(' WITH 15m AND 1h', base.filter(x => st15(x.t) === x.d && st60(x.t) === x.d));
rep(' skip only if AGAINST 15m AND 1h', base.filter(x => !(st15(x.t) === -x.d && st60(x.t) === -x.d)));
for (const [nm, a, b] of [['Asia 8pm-3am', 20, 3], ['London 3-8am', 3, 8], ['NY 8am-4pm', 8, 16], ['Evening 4-8pm', 16, 20]]) rep(' ' + nm, base.filter(x => { const h = etH(x.t); return a < b ? h >= a && h < b : h >= a || h < b; }));
