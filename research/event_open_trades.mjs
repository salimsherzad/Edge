// NEWS EVENTS vs OPEN ZONE TRADES (Dec 10; Ultron market watch Dec 9: the news pause blocks new trades but open trades still ride into the Fed).
// Event times (ET): FOMC decisions 2:00 PM (Jul 29, Sep 16, Oct 28, Dec 9 2026; federalreserve.gov FOMC calendar), CPI and Employment
// Situation 8:30 AM (BLS 2026 schedule, bls.gov/schedule/2026/home.htm). Zone trades = the live rule (same build as zone_session_shorts.mjs).
// For every Zone trade still open 30 min before an event: (a) keep (today), (b) stop to break-even if in profit at T-30, (c) close half at T-30,
// (d) close all at T-30. Plus (e) no new Zone entries in the 3 h before an event. $30/BTC. Run: node research/fetch_data.mjs; node research/event_open_trades.mjs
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
      T.push({ t: b.t, d, e: edge, tp, R: Math.abs(edge - stop), tpD: TPM * a, pnl: r.pnl - COST, exitT: r.exitT }); break; } } }
T.sort((a, b) => a.t - b.t); { const seen = new Set(); T = T.filter(x => { const k = x.d + ':' + x.t; if (seen.has(k)) return false; seen.add(k); return true; }); }
const last = { 1: -Infinity, '-1': -Infinity }; const cur = T.filter(x => { if (x.t < last[x.d] + 4 * 3600) return false; last[x.d] = x.t; return true; });
const gate = xs => { let busy = 0; return xs.filter(x => { if (x.t < busy) return false; busy = Math.max(busy, x.exitT); return true; }); };
const nyH = t => E.nyH(t * 1000);
const base = gate(cur), tot = xs => xs.reduce((a, x) => a + x.pnl, 0);
const etTs = (y, m, d, hh, mm) => { for (const off of [4, 5]) { const t = Date.UTC(y, m - 1, d, hh + off, mm) / 1000; if (E.nyH(t * 1000) === hh) return t; } };
const EV = [[7, 2, 'NFP'], [7, 14, 'CPI'], [8, 7, 'NFP'], [8, 12, 'CPI'], [9, 4, 'NFP'], [9, 11, 'CPI'], [10, 2, 'NFP'], [10, 14, 'CPI'], [11, 6, 'NFP'], [11, 10, 'CPI'], [12, 4, 'NFP']].map(([m, d, k]) => ({ k, t: etTs(2026, m, d, 8, 30) }))
  .concat([[7, 29], [9, 16], [10, 28], [12, 9]].map(([m, d]) => ({ k: 'FOMC', t: etTs(2026, m, d, 14, 0) }))).filter(e => e.t > c15[200].t && e.t < c15.at(-1).t).sort((a, b) => a.t - b.t);
const rows = [];
for (const x of base) for (const ev of EV) { const T30 = ev.t - 1800; if (!(x.t < T30 && x.exitT > T30)) continue; const j = lb(c15, T30, 900); const px = c15[j].c, e = x.e, inP = (px - e) * x.d;
  // replay from T-30 with break-even stop when in profit
  let be = null; if (inP > 0) { for (let k = j + 1; k < c15.length; k++) { const b = c15[k]; if (x.d > 0 ? b.l <= e : b.h >= e) { be = 0; break; } if (x.d > 0 ? b.h >= x.tp : b.l <= x.tp) { be = Math.abs(x.tp - e); break; } if (b.t + 900 >= x.exitT) { be = x.pnl + COST; break; } } } else be = x.pnl + COST;
  rows.push({ ev: ev.k, t: ev.t, d: x.d, keep: x.pnl, be: be - COST, half: (x.pnl + inP - COST) / 2, close: inP - COST }); }
const sumk = k => Math.round(rows.reduce((s, r) => s + r[k], 0));
console.log('events', EV.length, '| Zone trades open at T-30:', rows.length);
for (const r of rows) console.log(' ', r.ev, new Date(r.t * 1000).toISOString().slice(0, 10), r.d > 0 ? 'LONG' : 'SHORT', 'keep', Math.round(r.keep), 'be', Math.round(r.be), 'half', Math.round(r.half), 'close', Math.round(r.close));
console.log('TOTAL per BTC: keep', sumk('keep'), '| break-even', sumk('be'), '| close half', sumk('half'), '| close all', sumk('close'));
const pre = base.filter(x => EV.some(ev => x.t >= ev.t - 3 * 3600 && x.t < ev.t)); console.log('(e) entries in the 3h before an event:', pre.length, 'won', pre.filter(x => x.pnl > 0).length, 'total $', Math.round(tot(pre)), '(skipping them changes the total by', -Math.round(tot(pre)) + ')');
// (f) the robot's actual news pause window (market_brief.json, e.g. Dec 9: 30 min before to 90 min after): Zone entries inside it
const inP = base.filter(x => EV.some(ev => x.t >= ev.t - 1800 && x.t < ev.t + 5400)); console.log('(f) Zone entries inside the news pause window (T-30 to T+90):', inP.length, 'won', inP.filter(x => x.pnl > 0).length, 'total $', Math.round(tot(inP)));
