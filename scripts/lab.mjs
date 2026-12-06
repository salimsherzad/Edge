// STRATEGY LAB (v10.9, Dec 4, Salim): practice-money experiments on Bitcoin, running 24/7 next to the tested robot.
// Salim wants the robot trading every chance it sees, on every timeframe (1-min scalps up to 1-hour day trades), to find out
// live which styles actually make money. Each strategy has its OWN fake $500, so a bad one can't hide inside a good one.
//  - FAKE MONEY ONLY. Nothing here places an order anywhere. It does not touch data/robot.json (the tested robot).
//  - Cost: $30 per BTC per round trip (same as the robot), so fast scalps must beat fees to show a profit.
//  - Size: a stop-out loses 2% of that strategy's balance INCLUDING costs, max 1 BTC. Entry, stop and target use the live price. One open trade per strategy.
//  - Stops/targets are checked on 1-minute candles after the entry; if one candle hits both, the STOP counts (worst case).
//  - None of these are proven. Older tests (research/) found 5-min scalps and "guess every bar" lost money after costs.
//    The lab's job is to measure them live; Ultron keeps winners and retires losers each night (4:43 AM upgrade).
// Results: data/lab.json. Run: node scripts/lab.mjs  |  BACKTEST=1 node scripts/lab.mjs (replays the last ~2 days, no save).
import { getJSON, readJSON, writeJSON, sleep } from './lib.mjs';
import { createRequire } from 'module';
const E = createRequire(import.meta.url)('../engine.js');
const FILE = process.env.LAB_FILE || 'data/lab.json', COST = +(process.env.LAB_COST || 30), RISK = 0.02, BACKTEST = process.env.BACKTEST === '1';
const now = Date.now(), Tn = Math.floor(now / 1000);

async function cb(g, need) { let all = [], end = now; for (let p = 0; p < Math.ceil(need / 300); p++) { const start = end - g * 300 * 1000;
  const j = await getJSON(`https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=${g}&start=${new Date(start).toISOString()}&end=${new Date(end).toISOString()}`);
  all = all.concat(j.map(r => ({ t: r[0], l: +r[1], h: +r[2], o: +r[3], c: +r[4] }))); end = start; if (p) await sleep(120); }
  const m = new Map(); for (const b of all) m.set(b.t, b); return [...m.values()].sort((a, b) => a.t - b.t).filter(b => b.t + g <= Tn); } // closed candles only

// ---- indicators (whole series) ----
const emaS = (x, n) => { const k = 2 / (n + 1); const o = []; x.forEach((v, i) => o.push(i ? v * k + o[i - 1] * (1 - k) : v)); return o; };
const atrS = (c, n = 14) => { const o = []; let a = 0; c.forEach((b, i) => { const p = c[i - 1]; const tr = p ? Math.max(b.h - b.l, Math.abs(b.h - p.c), Math.abs(b.l - p.c)) : b.h - b.l; a = i ? (a * (n - 1) + tr) / n : tr; o.push(a); }); return o; };
const rsiS = (c, n = 14) => { const o = [50]; let g = 0, l = 0; for (let i = 1; i < c.length; i++) { const d = c[i].c - c[i - 1].c; const up = Math.max(d, 0), dn = Math.max(-d, 0);
  if (i <= n) { g += up / n; l += dn / n; } else { g = (g * (n - 1) + up) / n; l = (l * (n - 1) + dn) / n; } o.push(i < n ? 50 : l === 0 ? 100 : 100 - 100 / (1 + g / l)); } return o; };
const lb = (arr, t) => { let lo = 0, hi = arr.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m].t <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; };

// ---- the strategies: each looks at the candle that just closed (index i of its timeframe) and returns a trade idea or null ----
// d = 1 long / -1 short; stop & tp in "ATR of that timeframe"; maxH = max hold in hours; exitFlip = close when that trend flips.
const STRATS = [
  { id: 'scalp1m', name: '1-min scalp', tf: 60, desc: '9/21 EMA cross on 1-min candles, only with the 15-min trend. Stop 1 ATR, target 1.5 ATR, max 1 hour.',
    sig: (X, i) => { const { e9, e21 } = X; const up = e9[i] > e21[i] && e9[i - 1] <= e21[i - 1], dn = e9[i] < e21[i] && e9[i - 1] >= e21[i - 1];
      const d = up ? 1 : dn ? -1 : 0; return d && d === X.trend15(X.c[i].t + 60) ? { d, stop: 1, tp: 1.5, maxH: 1 } : null; } },
  { id: 'rsi5m', retired: "Salim, Dec 4: focus on 15-min and 1-hour; 2-day replay $500 -> $406", name: '5-min bounce', tf: 300, desc: 'RSI comes back above 30 (buy) or below 70 (sell) on 5-min candles. Stop 1.2 ATR, target 1.5 ATR, max 4 hours.',
    sig: (X, i) => { const r = X.rsi; const d = r[i - 1] < 30 && r[i] >= 30 ? 1 : r[i - 1] > 70 && r[i] <= 70 ? -1 : 0; return d ? { d, stop: 1.2, tp: 1.5, maxH: 4 } : null; } },
  { id: 'pull5m', name: '5-min pullback', tf: 300, desc: 'With the 1-hour trend, buy a dip to the 20 EMA on 5-min candles that closes back above it (sell rallies in a downtrend). Stop 1 ATR, target 2 ATR, max 3 hours.',
    sig: (X, i) => { const b = X.c[i], e = X.e20[i], d = X.trend60(b.t + 300); if (!d) return null;
      const touch = d > 0 ? b.l <= e && b.c > e : b.h >= e && b.c < e; const away = d > 0 ? X.c[i - 1].l > X.e20[i - 1] : X.c[i - 1].h < X.e20[i - 1];
      return touch && away ? { d, stop: 1, tp: 2, maxH: 3 } : null; } },
  { id: 'brk15m', retired: '6-month replay (Jun-Dec 2026): 956 trades, 36% won, $500 -> $22', name: '15-min breakout', tf: 900, desc: 'A 15-min close above the last 20 candles\' high (buy) or below their low (sell). Stop 1.5 ATR, target 2.5 ATR, max 12 hours.',
    sig: (X, i) => { if (i < 21) return null; const p = X.c.slice(i - 20, i); const hi = Math.max(...p.map(b => b.h)), lo = Math.min(...p.map(b => b.l)), b = X.c[i];
      const d = b.c > hi ? 1 : b.c < lo ? -1 : 0; return d ? { d, stop: 1.5, tp: 2.5, maxH: 12 } : null; } },
  { id: 'trend1h', retired: '6-month replay: 96 trades, 19% won, $500 -> $215', name: '1-hour trend', tf: 3600, desc: 'Day trade the 1-hour trend flip (Supertrend). Stop 1.5 ATR, no target: exit when the trend flips back, max 48 hours.',
    sig: (X, i) => { const s = X.st; return s[i] !== s[i - 1] ? { d: s[i], stop: 1.5, tp: null, maxH: 48, exitFlip: true } : null; } },
  // --- added Dec 4 (Salim: scalping on 15-min and 1-hour, demand/supply zones, trend and structure) ---
  { id: 'zone15', retired: '6-month replay: 1,533 trades, 41% won, $500 -> $3 (loses even with zero fees)', name: '15-min zone scalp', tf: 900, desc: 'A 15-min candle dips into the nearest demand zone and closes back above it (buy), or pokes into supply and closes back below (sell). Stop just past the zone, target 1.5x the risk, max 6 hours.',
    sig: (X, i) => { if (i < 120) return null; const c = X.c, b = c[i], t = b.t + 900; const c60 = X.c60upTo(t); if (c60.length < 60) return null;
      const K = E.keyZones(c.slice(i - 119, i), c60.slice(-120), c[i - 1].c, null, null); const a = X.atr[i]; if (!a) return null;
      for (const [d, z] of [[1, K.dem.near], [-1, K.sup.near]]) { if (!z) continue;
        const ok = d > 0 ? b.l <= z.top && b.c > z.top : b.h >= z.bot && b.c < z.bot; if (!ok) continue;
        const stopPx = d > 0 ? z.bot - 0.1 * a : z.top + 0.1 * a, sk = Math.abs(b.c - stopPx) / a; if (sk < 0.3 || sk > 3) continue;
        return { d, stop: sk, tp: 1.5 * sk, maxH: 6 }; } return null; } },
  { id: 'pull15', retired: '6-month replay: 512 trades, 37% won, $500 -> $40', name: '15-min trend pullback', tf: 900, desc: 'With the 1-hour trend, buy a 15-min dip to the 20 EMA that closes back above it (sell rallies in a downtrend). Stop 1 ATR, target 1.5 ATR, max 4 hours.',
    sig: (X, i) => { const b = X.c[i], e = X.e20[i], d = X.trend60(b.t + 900); if (!d) return null;
      const touch = d > 0 ? b.l <= e && b.c > e : b.h >= e && b.c < e; const away = d > 0 ? X.c[i - 1].l > X.e20[i - 1] : X.c[i - 1].h < X.e20[i - 1];
      return touch && away ? { d, stop: 1, tp: 1.5, maxH: 4 } : null; } },
  { id: 'bos1h', name: '1-hour structure break', tf: 3600, desc: 'Market structure: a 1-hour close above the last swing high (buy) or below the last swing low (sell). Stop 1.5 ATR, target 2.5 ATR, max 24 hours (about 4 trades a day at most across the lab).',
    sig: (X, i) => { if (i < 30) return null; const c = X.c, piv = (k, hi) => { for (let j = 1; j <= 3; j++) { if (hi ? c[k - j].h >= c[k].h || c[k + j].h > c[k].h : c[k - j].l <= c[k].l || c[k + j].l < c[k].l) return false; } return true; };
      let sh = null, sl = null; for (let k = i - 4; k >= i - 30 && (sh == null || sl == null); k--) { if (sh == null && piv(k, true)) sh = c[k].h; if (sl == null && piv(k, false)) sl = c[k].l; }
      const b = c[i], p = c[i - 1]; const d = sh != null && b.c > sh && p.c <= sh ? 1 : sl != null && b.c < sl && p.c >= sl ? -1 : 0; return d ? { d, stop: 1.5, tp: 2.5, maxH: 24 } : null; } },
  { id: 'bos4h', name: '4-hour structure break', tf: 14400, desc: 'Market structure: a closed 4-hour candle closing above the last swing high (buy) or below the last swing low (sell). Stop 1.5 ATR, target 2.5 ATR, max 4 days (Salim: 4-hour and 1-hour charts).',
    sig: (X, i) => { if (i < 30) return null; const c = X.c, piv = (k, hi) => { for (let j = 1; j <= 3; j++) { if (hi ? c[k - j].h >= c[k].h || c[k + j].h > c[k].h : c[k - j].l <= c[k].l || c[k + j].l < c[k].l) return false; } return true; };
      let sh = null, sl = null; for (let k = i - 4; k >= i - 30 && (sh == null || sl == null); k--) { if (sh == null && piv(k, true)) sh = c[k].h; if (sl == null && piv(k, false)) sl = c[k].l; }
      const b = c[i], p = c[i - 1]; const d = sh != null && b.c > sh && p.c <= sh ? 1 : sl != null && b.c < sl && p.c >= sl ? -1 : 0; return d ? { d, stop: 1.5, tp: 2.5, maxH: 96 } : null; } },
  // --- added Dec 5 (Salim: split the practice money about half and half; every trade has a stop AND a target) ---
  // SCALPING sleeve = trades held up to ~1-4 hours; SWING sleeve = trades held 4-8 hours.
  { id: 'scalp5m', sleeve: 'scalp', name: '5-min scalp', tf: 300, desc: '9/21 EMA cross on 5-min candles, only with the 15-min trend. Stop 1 ATR, target 1.5 ATR, max 90 minutes.',
    sig: (X, i) => { const { e9, e21 } = X; const up = e9[i] > e21[i] && e9[i - 1] <= e21[i - 1], dn = e9[i] < e21[i] && e9[i - 1] >= e21[i - 1];
      const d = up ? 1 : dn ? -1 : 0; return d && d === X.trend15(X.c[i].t + 300) ? { d, stop: 1, tp: 1.5, maxH: 1.5 } : null; } },
  { id: 'sw1hEma', sleeve: 'swing', start: 800, name: '1-hour EMA swing', tf: 3600, desc: '21/55 EMA cross on 1-hour candles. Stop 1.5 ATR, target 3 ATR, max 8 hours.',
    sig: (X, i) => { const { e21, e55 } = X; const d = e21[i] > e55[i] && e21[i - 1] <= e55[i - 1] ? 1 : e21[i] < e55[i] && e21[i - 1] >= e55[i - 1] ? -1 : 0; return d ? { d, stop: 1.5, tp: 3, maxH: 8 } : null; } },
  { id: 'sw1hDonch', retired: '6-month replay (Dec 5): 216 trades, 36% won, $500 -> $260', sleeve: 'swing', start: 800, name: '1-hour breakout swing', tf: 3600, desc: '1-hour close beyond the last 24 candles high/low, only with the 1-hour trend. Stop 1.5 ATR, target 3 ATR, max 6 hours.',
    sig: (X, i) => { if (i < 25) return null; const p = X.c.slice(i - 24, i), hi = Math.max(...p.map(b => b.h)), lo = Math.min(...p.map(b => b.l)), b = X.c[i];
      const d = b.c > hi ? 1 : b.c < lo ? -1 : 0; return d && d === X.st[i] ? { d, stop: 1.5, tp: 3, maxH: 6 } : null; } },
  { id: 'sw4h', sleeve: 'swing', start: 800, name: '4-hour trend swing', tf: 14400, desc: '4-hour Supertrend flip. Stop 1.5 ATR, target 3 ATR, max 8 hours.',
    sig: (X, i) => { const s = X.st; return s[i] !== s[i - 1] ? { d: s[i], stop: 1.5, tp: 3, maxH: 8 } : null; } },
];

const need = BACKTEST ? { 60: 2880, 300: 900, 900: 400, 3600: 400 } : { 60: 300, 300: 300, 900: 300, 3600: 300 };
// LAB_DATA=research/data.json: 6-month replay of the 15-min and 1-hour strategies (stops checked on 15-min candles, worst case).
const LAB_DATA = process.env.LAB_DATA; let WALK = 60;
const C = {}; if (LAB_DATA) { const { default: fs } = await import('fs'); const D = JSON.parse(fs.readFileSync(LAB_DATA, 'utf8')); C[900] = D.c15; C[3600] = D.c60; C[60] = D.c15; C[300] = D.c15; WALK = 900; }
else for (const g of [60, 300, 900, 3600]) C[g] = await cb(g, need[g]);
const live = BACKTEST ? C[60].at(-1).c : (await getJSON('https://api.exchange.coinbase.com/products/BTC-USD/ticker')).price * 1;
const dirAt = (c, st) => t => { const k = lb(c, t - (c[1].t - c[0].t)); return k < 0 ? 0 : st[k]; }; // trend of the last candle CLOSED by time t
// 4-hour candles built from closed 1-hour candles (UTC 00/04/08/12/16/20), only complete 4-hour blocks.
{ const out = []; let cur = null; for (const b of C[3600]) { const k = Math.floor(b.t / 14400) * 14400; if (!cur || cur.t !== k) { if (cur && cur.n === 4) out.push(cur); cur = { t: k, o: b.o, h: b.h, l: b.l, c: b.c, n: 0 }; } cur.h = Math.max(cur.h, b.h); cur.l = Math.min(cur.l, b.l); cur.c = b.c; cur.n++; } if (cur && cur.n === 4) out.push(cur); C[14400] = out; }
const st15 = E.supertrend(C[900]).dir, st60 = E.supertrend(C[3600]).dir;
const trend15 = dirAt(C[900], st15), trend60 = dirAt(C[3600], st60);
const X = {}; for (const g of [60, 300, 900, 3600, 14400]) { const c = C[g], x = c.map(b => b.c);
  X[g] = { c, g, atr: atrS(c), e9: emaS(x, 9), e21: emaS(x, 21), e55: emaS(x, 55), e20: emaS(x, 20), rsi: rsiS(c), st: g === 3600 ? st60 : g === 900 ? st15 : E.supertrend(c).dir, trend15, trend60, c60upTo: t => C[3600].slice(0, lb(C[3600], t - 3600) + 1) }; }

// Walk a trade forward on 1-min candles (and the live price) to see whether it's still open.
function walk(T, S) { const m1 = C[60]; const from = lb(m1, T.t - 1) + 1; const flip = S.exitFlip ? X[S.tf] : null;
  for (let j = from; j < m1.length; j++) { const b = m1[j], end = b.t + WALK;
    const hitS = T.d > 0 ? b.l <= T.stop : b.h >= T.stop, hitT = T.tp != null && (T.d > 0 ? b.h >= T.tp : b.l <= T.tp);
    if (hitT && (!hitS || process.env.LAB_OPTIMISTIC === '1')) return { how: 'target', exitT: end, exitPx: T.tp }; // test-only: best case when one candle hits both
    if (hitS) return { how: 'stop', exitT: end, exitPx: T.stop };
    if (flip) { const k = lb(flip.c, end - S.tf); if (k >= 0 && flip.c[k].t + S.tf > T.t && flip.st[k] === -T.d) return { how: 'trend flip', exitT: end, exitPx: b.c }; }
    if (end - T.t >= T.maxH * 3600) return { how: 'time', exitT: end, exitPx: b.c }; }
  if (!BACKTEST) { if (T.d > 0 ? live <= T.stop : live >= T.stop) return { how: 'stop', exitT: Tn, exitPx: T.stop };
    if (T.tp != null && (T.d > 0 ? live >= T.tp : live <= T.tp)) return { how: 'target', exitT: Tn, exitPx: T.tp }; }
  return null; }
const pnlOf = T => (T.exitPx - T.e) * T.d * T.size - COST * T.size;
const stats = arr => { const n = arr.length, w = arr.filter(x => x.pnl > 0).length, p = arr.reduce((s, x) => s + x.pnl, 0);
  return { n, won: w, winRate: n ? +(w / n).toFixed(3) : null, pnl: +p.toFixed(2), avg: n ? +(p / n).toFixed(2) : null }; };

// Ideas from the newest closed candle of each strategy (live), or from every candle (backtest).
function ideas(S, onlyLast) { const x = X[S.tf], out = []; const i0 = onlyLast ? x.c.length - 1 : 60;
  for (let i = Math.max(30, i0); i < x.c.length; i++) { const s = S.sig(x, i); if (!s) continue; const a = x.atr[i], t = x.c[i].t + S.tf, e = x.c[i].c;
    out.push({ sig: S.id, k: S.id + ':' + t, t, d: s.d, e, atr: a, sk: s.stop, tk: s.tp, stop: e - s.d * s.stop * a, tp: s.tp == null ? null : e + s.d * s.tp * a, maxH: s.maxH }); } return out; }
// Size so that a stop-out loses RISK of the balance INCLUDING the $30/BTC cost (Vision, Dec 4: cost was left out of the risk).
const sizeFor = (bal, dist) => Math.min(1, bal * RISK / (dist + COST));

if (BACKTEST) {
  console.log(`BACKTEST on ${((C[60].at(-1).t - C[60][0].t) / 86400).toFixed(1)} days of Coinbase BTC candles, $${COST}/BTC cost, $500 each, risk ${RISK * 100}%:`);
  for (const S of STRATS) { if (LAB_DATA && S.tf < 900) continue; let bal = 500, busy = 0; const done = [];
    for (const T of ideas(S, false)) { if (T.t < busy || T.t < C[60][0].t) continue; const r = walk(T, S); if (!r) break;
      T.size = sizeFor(bal, Math.abs(T.e - T.stop)); Object.assign(T, r); T.pnl = pnlOf(T); bal += T.pnl; busy = T.exitT; done.push(T); }
    const s = stats(done); console.log(S.id.padEnd(8), `trades ${s.n}, won ${s.won} (${s.winRate == null ? '-' : Math.round(s.winRate * 100)}%), P/L $${s.pnl}, end balance $${bal.toFixed(2)}`); }
  process.exit(0);
}

// ---- live practice ledger ----
const L = readJSON(FILE, null) || { started: now, note: 'Strategy lab: practice money only, one $500 practice account per strategy', strats: {} };
let changed = 0;
for (const S of STRATS) {
  if (S.retired) { const A = L.strats[S.id]; if (A) { A.retired = S.retired; if (A.open) { A.open = null; } } continue; } // retired after a fair test: keep its record, no new trades
  const A = (L.strats[S.id] ||= { name: S.name, tf: S.tf, desc: S.desc, balance: S.start || 500, start: S.start || 500, open: null, closed: [], seen: [] });
  Object.assign(A, { name: S.name, tf: S.tf, desc: S.desc, sleeve: S.sleeve || (S.hold || S.maxH > 4 ? 'swing' : 'scalp') });
  if (A.open) { const r = walk(A.open, S); if (r) { const T = Object.assign(A.open, r); T.pnl = +pnlOf(T).toFixed(2); A.balance = +(A.balance + T.pnl).toFixed(2);
      A.closed.push(T); A.open = null; changed++; console.log(`lab ${S.id}: closed ${T.d > 0 ? 'LONG' : 'SHORT'} (${T.how}) ${T.pnl >= 0 ? '+' : ''}$${T.pnl}`); }
    else A.open.now = +(((live - A.open.e) * A.open.d - COST) * A.open.size).toFixed(2); }
  if (!A.open) for (const T of ideas(S, true)) { if (A.open) break; if (A.seen.includes(T.k) || T.t < (L.started / 1000) || Tn - T.t > S.tf + 120) continue; // only fresh signals
    A.seen.push(T.k); A.seen = A.seen.slice(-50);
    // Enter at the LIVE price and rebuild stop/target from it (Vision, Dec 4: they were left anchored to the candle close).
    T.signalPx = T.e; T.e = live; T.stop = live - T.d * T.sk * T.atr; T.tp = T.tk == null ? null : live + T.d * T.tk * T.atr;
    const dist = Math.abs(live - T.stop);
    T.size = +sizeFor(A.balance, dist).toFixed(5); T.riskUsd = +(A.balance * RISK).toFixed(2); T.opened = now; A.open = T; changed++;
    console.log(`lab ${S.id}: opened ${T.d > 0 ? 'LONG' : 'SHORT'} at ${live}`); }
  A.closed = A.closed.slice(-300); A.summary = stats(A.closed);
}
// ---- ZONE LIMIT SCALPS (Dec 5, Salim: more scalping on 15-min/5-min zones, more trades). Same entry method as the main robot's
// tested Zone signal: a LIMIT order waits at the zone edge and only fills when price trades THROUGH it by pen x hourly move.
// Versions from research/trade_search.mjs (6 months, all 3 periods positive, beat random) + one untested 5-min version.
const ZL = [
  { id: 'zl15a', name: '15-min zone scalp, more trades', tf: 900, src: 15, tpm: 0.5, sb: 0.25, pen: 0.05, filter: 'none', side: 0, hold: 24, space: 1,
    desc: 'Limit order at strong 15-min/1-hour demand (buy) or supply (sell) zones; target half an hourly move; stop just past the zone; up to 1 trade per side per hour.' },
  { id: 'zl15b', name: '15-min zone scalp with trend', tf: 900, src: 15, tpm: 0.5, sb: 0.5, pen: 0.05, filter: 'trend15', side: 0, hold: 24, space: 4,
    desc: 'Same, only in the 15-min trend direction, wider stop. 6-month test: 130 trades, won 82-89% in every period.' },
  { id: 'zl15c', name: '15-min dip buy at demand', tf: 900, src: 15, tpm: 0.75, sb: 0.25, pen: 0.05, filter: 'against60', side: 1, hold: 24, space: 4,
    desc: 'Buy strong demand zones when the 1-hour trend is down (buy the dip). 6-month test: 147 trades, won 65-70% in every period.' },
  { id: 'zl5', name: '5-min zone scalp (new)', tf: 300, src: 5, tpm: 0.5, sb: 0.25, pen: 0.05, filter: 'none', side: 0, hold: 6, space: 1,
    desc: 'Experimental: zones from 5-min and 15-min candles, limit at the edge, target = one 15-min move; up to 1 per side per hour. Not tested yet.' },
];
const meanRange = (c, t, g) => { const i = lb(c, t - g); const a = c.slice(Math.max(0, i - 14), i + 1); return a.length ? a.reduce((s, b) => s + b.h - b.l, 0) / a.length : 0; };
if (!BACKTEST && !LAB_DATA) for (const S of ZL) {
  const A = (L.strats[S.id] ||= { name: S.name, tf: S.tf, desc: S.desc, balance: 500, start: 500, open: null, closed: [], seen: [], waiting: [], lastFill: {} });
  Object.assign(A, { name: S.name, tf: S.tf, desc: S.desc }); A.waiting ||= []; A.lastFill ||= {};
  const exitS = { exitFlip: false, tf: S.tf };
  if (A.open) { const r = walk(A.open, exitS); if (r) { const T = Object.assign(A.open, r); T.pnl = +pnlOf(T).toFixed(2); A.balance = +(A.balance + T.pnl).toFixed(2); A.closed.push(T); A.open = null; changed++; console.log(`lab ${S.id}: closed ${T.d > 0 ? 'LONG' : 'SHORT'} (${T.how}) ${T.pnl >= 0 ? '+' : ''}$${T.pnl}`); }
    else A.open.now = +(((live - A.open.e) * A.open.d - COST) * A.open.size).toFixed(2); }
  // zones as of now (closed candles only)
  const lo = S.src === 5 ? C[300] : C[900], hi = S.src === 5 ? C[900] : C[3600];
  let K = null; try { K = E.keyZones(lo.slice(-120), hi.slice(-120), live, null, null); } catch (e) { }
  const a = S.src === 5 ? meanRange(C[900], Tn, 900) * 2 : meanRange(C[3600], Tn, 3600); // "hourly move" (5-min version: two 15-min moves)
  if (K && a) for (const side of ['dem', 'sup']) for (const k of ['near', 'strong']) { const z = K[side][k]; if (!z) continue; const strong = k === 'strong' || (z.score || 0) >= 6; if (S.src === 15 && !strong) continue;
    const key = side + Math.round(z.top) + '|' + Math.round(z.bot); if (A.seen.includes(key) || A.waiting.some(w => w.key === key)) continue;
    const d = side === 'dem' ? 1 : -1; if (S.side && S.side !== d) continue; A.waiting.push({ key, d, edge: d > 0 ? z.top : z.bot, far: d > 0 ? z.bot : z.top, seen: Tn }); }
  // fills: 1-min candles since the zone was seen trade through the edge (or the live price does)
  const keep = [];
  for (const w of A.waiting) { if (Tn - w.seen > 4 * 86400) continue; let filled = null;
    for (const b of C[60]) { if (b.t < w.seen) continue; if (w.d > 0 ? b.c < w.far : b.c > w.far) { filled = 'dead'; break; } if (w.d > 0 ? b.l <= w.edge - S.pen * a : b.h >= w.edge + S.pen * a) { filled = b.t + 60; break; } }
    if (!filled && (w.d > 0 ? live <= w.edge - S.pen * a : live >= w.edge + S.pen * a)) filled = Tn;
    if (filled === 'dead') { A.seen.push(w.key); continue; } if (!filled) { keep.push(w); continue; }
    A.seen.push(w.key); A.seen = A.seen.slice(-200);
    const t = filled, tr15 = trend15(t), tr60 = trend60(t);
    if (S.filter === 'trend15' && tr15 !== w.d) continue; if (S.filter === 'against60' && tr60 === w.d) continue;
    if (A.open || t < (A.lastFill[w.d] || 0) + S.space * 3600 || t * 1000 < L.started) continue;
    const stop = w.far - w.d * S.sb * a, tp = w.edge + w.d * S.tpm * a, dist = Math.abs(w.edge - stop);
    const T = { sig: S.id, k: S.id + ':' + w.key, t, d: w.d, e: w.edge, stop, tp, maxH: S.hold, size: +sizeFor(A.balance, dist).toFixed(5), riskUsd: +(A.balance * RISK).toFixed(2), opened: now, zone: [Math.round(Math.min(w.edge, w.far)), Math.round(Math.max(w.edge, w.far))] };
    A.lastFill[w.d] = t; A.open = T; changed++; console.log(`lab ${S.id}: opened ${T.d > 0 ? 'LONG' : 'SHORT'} limit at ${Math.round(T.e)}`); }
  A.waiting = keep.slice(-30); A.closed = A.closed.slice(-300); A.summary = stats(A.closed); }
// SLEEVES (Salim, Dec 5): about half the practice money in SCALPING (1-min to 1-hour charts, held up to ~4 hours) and half in SWING trades (held 4-8+ hours).
// Every trade has a stop and a target (or a trend-flip exit); each strategy risks 2% of its own account per trade, so no single trade holds the money.
const SWING = new Set(['bos1h', 'bos4h', 'sw1hEma', 'sw1hDonch', 'sw4h', 'trend1h']);
L.sleeves = {}; for (const [id, a] of Object.entries(L.strats)) { if (STRATS.find(x => x.id === id && x.retired)) continue; const k = SWING.has(id) ? 'swing' : 'scalp'; a.sleeve = k;
  const z = (L.sleeves[k] ||= { strategies: 0, budget: 0, balance: 0, trades: 0, won: 0, pnl: 0, open: 0 }); z.strategies++; z.budget += a.start || 500; z.balance += a.balance; z.trades += a.closed.length; z.won += a.closed.filter(x => x.pnl > 0).length; z.pnl = +(z.pnl + a.closed.reduce((s, x) => s + x.pnl, 0)).toFixed(2); if (a.open) z.open++; }
for (const z of Object.values(L.sleeves)) z.balance = +z.balance.toFixed(2);
L.updated = new Date(now).toISOString(); L.price = live;
L.summary = stats(Object.values(L.strats).flatMap(a => a.closed));
writeJSON(FILE, L);
console.log(`lab: ${changed ? changed + ' change(s)' : 'no change'} | open: ${Object.entries(L.strats).filter(([, a]) => a.open).map(([k]) => k).join(', ') || 'none'}`);
