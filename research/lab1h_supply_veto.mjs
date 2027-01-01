// 1-HOUR LAB: skip a breakout long right under near supply (and a short right on near demand)? (Ultron, Jan 1 2027)
// Idea from the Dec 31 market watch: three 1h lab longs bought just under the held 51,000-51,250 supply, all stopped.
// Rules FIXED BEFORE THE FIRST RUN:
//   Trades: the lab's two stock 1-hour rules, copied exactly from scripts/lab.mjs: rules1h (stop 1 ATR, target 3 ATR, 24 h) and bos1h (1.5 / 2.5 ATR, 24 h).
//   (lesson_micro1h / lib_* are generated streams and are not replayed here.)
//   Fill: STRICT: entry at the NEXT 1h candle's open (the signal is known only after the close); $30 per BTC cost; a candle touching stop and target = stop.
//   Veto V1: keyZones (engine.js, closed 15m + 1h candles before the entry) nearest supply's bottom is within 0.5 x 1h ATR(14) above the entry (long),
//            or nearest demand's top within 0.5 x ATR below the entry (short).
//   Veto V2: V1 AND the last 3 closed 1h highs are falling (long) / lows rising (short) (the Dec 31 wording).
//   Pass bar (same as every signal change): better $/trade overall, better in at least 2 of 3 thirds and no third worse by more than $50/trade,
//   AND better than skipping the same number of trades at random in 95% of 2,000 draws.
// Run: node research/lab1h_supply_veto.mjs  (fetches Coinbase BTC-USD 15m + 1h from 2024-07-01, ~2 min) -> research/lab1h_supply_veto_results.json
import fs from 'fs'; import vm from 'node:vm';
const COST = 30, S0 = Date.parse('2024-07-01T00:00:00Z') / 1000, NOW = Math.floor(Date.now() / 1000);
const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL('../engine.js', import.meta.url), 'utf8'), ctx); const E = ctx.window.E;
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function cb(g) { const end = Math.floor(NOW / g) * g, out = new Map(), jobs = []; for (let s = S0; s < end; s += 300 * g) jobs.push(s);
  const one = async s => { for (let k = 0; k < 8; k++) { try { const r = await fetch(`https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=${g}&start=${new Date(s * 1000).toISOString()}&end=${new Date(Math.min(end, s + 300 * g) * 1000).toISOString()}`);
    if (!r.ok) throw new Error(r.status); for (const [t, l, h, o, c, v] of await r.json()) out.set(t, { t, o, h, l, c, v }); return; } catch { await sleep(1000 * (k + 1)); } } throw new Error('fetch failed ' + g + ' ' + s); };
  for (let i = 0; i < jobs.length; i += 4) { await Promise.all(jobs.slice(i, i + 4).map(one)); await sleep(400); }
  return [...out.values()].filter(b => b.t + g <= NOW).sort((a, b) => a.t - b.t); }
const c15 = await cb(900), c60 = await cb(3600);
const lb = (arr, t) => { let lo = 0, hi = arr.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m].t <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
const atrS = c => { const out = new Array(c.length).fill(0); let a = 0; for (let i = 1; i < c.length; i++) { const tr = Math.max(c[i].h - c[i].l, Math.abs(c[i].h - c[i - 1].c), Math.abs(c[i].l - c[i - 1].c)); a = i < 15 ? (a * (i - 1) + tr) / i : (a * 13 + tr) / 14; out[i] = a; } return out; };
const A = atrS(c60);
// --- the lab's two stock 1h rules (copied from scripts/lab.mjs)
const bos = (c, i) => { if (i < 30) return null; const piv = (k, hi) => { for (let j = 1; j <= 3; j++) { if (hi ? c[k - j].h >= c[k].h || c[k + j].h > c[k].h : c[k - j].l <= c[k].l || c[k + j].l < c[k].l) return false; } return true; };
  let sh = null, sl = null; for (let k = i - 4; k >= i - 30 && (sh == null || sl == null); k--) { if (sh == null && piv(k, true)) sh = c[k].h; if (sl == null && piv(k, false)) sl = c[k].l; }
  const b = c[i], p = c[i - 1]; const d = sh != null && b.c > sh && p.c <= sh ? 1 : sl != null && b.c < sl && p.c >= sl ? -1 : 0; return d ? { d, stop: 1.5, tp: 2.5, maxH: 24 } : null; };
const rules = (c, i) => { if (i < 25) return null; const b = c[i]; let hi = -1e9, lo = 1e9, va = 0, a = 0; for (let q = i - 20; q < i; q++) { hi = Math.max(hi, c[q].h); lo = Math.min(lo, c[q].l); } for (let q = i - 14; q < i; q++) { va += (c[q].v || 0) / 14; a += (c[q].h - c[q].l) / 14; }
  const up = b.c > hi + 0.6 * a && b.c > c[i - 3].c && b.c > c[i - 1].c && c[i - 1].c > c[i - 2].c, dn = b.c < lo - 0.6 * a && b.c < c[i - 3].c && b.c < c[i - 1].c && c[i - 1].c < c[i - 2].c, d = up ? 1 : dn ? -1 : 0; if (!d) return null;
  let pv = 0; for (let q = i - 4; q <= i; q++) pv += (c[q].v || 0) * Math.sign(c[q].c - c[q].o); if (d * pv <= 0 || (b.v || 0) <= va) return null; return { d, stop: 1, tp: 3, maxH: 24 }; };
const out = {};
for (const [id, sig] of [['rules1h', rules], ['bos1h', bos]]) { const T = []; let busyTill = 0;
  for (let i = 130; i < c60.length - 1; i++) { const s = sig(c60, i); if (!s) continue; const t = c60[i].t + 3600; if (t < busyTill) continue; // one open trade per stream, like the lab
    const a = A[i], e = c60[i + 1].o, stop = e - s.d * s.stop * a, tp = e + s.d * s.tp * a; let exitPx = null, k;
    for (k = i + 1; k < c60.length && k <= i + s.maxH; k++) { const b = c60[k]; if (s.d > 0 ? b.l <= stop : b.h >= stop) { exitPx = stop; break; } if (s.d > 0 ? b.h >= tp : b.l <= tp) { exitPx = tp; break; } }
    if (exitPx == null) { k = Math.min(k, c60.length - 1); exitPx = c60[k].c; } busyTill = c60[k].t + 3600;
    const i15 = lb(c15, t - 900), K = E.keyZones(c15.slice(Math.max(0, i15 - 119), i15 + 1), c60.slice(i - 119, i + 1), e, null, null);
    const near = s.d > 0 ? (K.sup.near ? K.sup.near.bot - e : null) : (K.dem.near ? e - K.dem.near.top : null);
    const v1 = near != null && near <= 0.5 * a, v2 = v1 && (s.d > 0 ? c60[i - 2].h > c60[i - 1].h && c60[i - 1].h > c60[i].h : c60[i - 2].l < c60[i - 1].l && c60[i - 1].l < c60[i].l);
    T.push({ t, d: s.d, pnl: (exitPx - e) * s.d - COST, v1, v2 }); }
  const avg = a => a.length ? a.reduce((s, x) => s + x.pnl, 0) / a.length : 0, t0 = T[0]?.t ?? 0, t1 = T.at(-1)?.t ?? 1, third = x => Math.min(2, Math.floor(3 * (x.t - t0) / (t1 - t0 + 1)));
  const res = { trades: T.length, live: +avg(T).toFixed(1), thirdsLive: [0, 1, 2].map(q => +avg(T.filter(x => third(x) === q)).toFixed(1)) };
  for (const v of ['v1', 'v2']) { const kept = T.filter(x => !x[v]), skipped = T.length - kept.length, th = [0, 1, 2].map(q => +avg(kept.filter(x => third(x) === q)).toFixed(1));
    let beat = 0; for (let r = 0; r < 2000; r++) { const idx = new Set(); while (idx.size < skipped) idx.add(Math.floor(Math.random() * T.length)); if (avg(kept) > avg(T.filter((_, j) => !idx.has(j)))) beat++; }
    const better = th.filter((x, q) => x > res.thirdsLive[q]).length, worst = Math.min(...th.map((x, q) => x - res.thirdsLive[q]));
    res[v] = { skipped, skippedAvg: +avg(T.filter(x => x[v])).toFixed(1), kept: kept.length, avg: +avg(kept).toFixed(1), thirds: th, betterThirds: better, worstThirdDiff: +worst.toFixed(1), beatsRandom: +(beat / 2000).toFixed(3),
      pass: skipped > 0 && avg(kept) > avg(T) && better >= 2 && worst > -50 && beat / 2000 >= 0.95 }; }
  out[id] = res; }
const R = { run: new Date().toISOString(), data: { from: new Date(c60[0].t * 1000).toISOString().slice(0, 10), to: new Date(c60.at(-1).t * 1000).toISOString().slice(0, 16), c60: c60.length, c15: c15.length }, cost: COST, fill: 'next 1h open, stop first', ...out };
fs.writeFileSync(new URL('lab1h_supply_veto_results.json', import.meta.url), JSON.stringify(R, null, 1)); console.log(JSON.stringify(R, null, 1));
