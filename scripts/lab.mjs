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
import { getJSON, readJSON, writeJSON, sleep } from './lib.mjs'; import { feedState } from './feed_guard.mjs';
import { createRequire } from 'module';
const E = createRequire(import.meta.url)('../engine.js');
const FILE = process.env.LAB_FILE || 'data/lab.json', COST = +(process.env.LAB_COST || 30), RISK = 0.02, BACKTEST = process.env.BACKTEST === '1';
const now = Date.now(), Tn = Math.floor(now / 1000);

async function cb(g, need) { let all = [], end = now; for (let p = 0; p < Math.ceil(need / 300); p++) { const start = end - g * 300 * 1000;
  const j = await getJSON(`https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=${g}&start=${new Date(start).toISOString()}&end=${new Date(end).toISOString()}`);
  all = all.concat(j.map(r => ({ t: r[0], l: +r[1], h: +r[2], o: +r[3], c: +r[4], v: +r[5] }))); end = start; if (p) await sleep(120); }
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
  { id: 'rules1h', name: '1-hour all-rules breakout', tf: 3600, desc: 'Salim\'s rules on the 1-hour chart: a close beyond the last 20 hours\' range by 0.6 ATR + momentum (3 candles) + continuation + buy/sell volume pressure agrees + volume above average. Stop 1 ATR, target 3 ATR, max 24 hours. Test Dec 6 (62 days, $30/BTC cost): 32 trades, 37% won, +$205 a trade per BTC, positive 4 of 5 periods; the same rules on 5-min lost $41 a trade and on 15-min lost $22, so only 1-hour is on.',
    sig: (X, i) => { if (i < 25) return null; const c = X.c, b = c[i]; let hi = -1e9, lo = 1e9, va = 0, a = 0; for (let q = i - 20; q < i; q++) { hi = Math.max(hi, c[q].h); lo = Math.min(lo, c[q].l); } for (let q = i - 14; q < i; q++) { va += (c[q].v || 0) / 14; a += (c[q].h - c[q].l) / 14; }
      const up = b.c > hi + 0.6 * a && b.c > c[i - 3].c && b.c > c[i - 1].c && c[i - 1].c > c[i - 2].c, dn = b.c < lo - 0.6 * a && b.c < c[i - 3].c && b.c < c[i - 1].c && c[i - 1].c < c[i - 2].c, d = up ? 1 : dn ? -1 : 0; if (!d) return null;
      let pv = 0; for (let q = i - 4; q <= i; q++) pv += (c[q].v || 0) * Math.sign(c[q].c - c[q].o); if (d * pv <= 0 || (b.v || 0) <= va) return null; return { d, stop: 1, tp: 3, maxH: 24 }; } },
  { id: 'bos4h', name: '4-hour structure break', tf: 14400, desc: 'Market structure: a closed 4-hour candle closing above the last swing high (buy) or below the last swing low (sell). Stop 1.5 ATR, target 2.5 ATR, max 4 days (Salim: 4-hour and 1-hour charts).',
    sig: (X, i) => { if (i < 30) return null; const c = X.c, piv = (k, hi) => { for (let j = 1; j <= 3; j++) { if (hi ? c[k - j].h >= c[k].h || c[k + j].h > c[k].h : c[k - j].l <= c[k].l || c[k + j].l < c[k].l) return false; } return true; };
      let sh = null, sl = null; for (let k = i - 4; k >= i - 30 && (sh == null || sl == null); k--) { if (sh == null && piv(k, true)) sh = c[k].h; if (sl == null && piv(k, false)) sl = c[k].l; }
      const b = c[i], p = c[i - 1]; const d = sh != null && b.c > sh && p.c <= sh ? 1 : sl != null && b.c < sl && p.c >= sl ? -1 : 0; return d ? { d, stop: 1.5, tp: 2.5, maxH: 96 } : null; } },
  // --- Crowd variants (Dec 7, research/crowd_more.mjs, 6 months, $30/BTC per BTC traded): live rule 181 trades +$86 a trade;
  //     hold 48h: same trades, +$124 a trade (thirds -$127 / +$177 / +$214); looser crowd filter (0.6/0.4): 242 trades, +$74 a trade.
  //     Not proven (the first 2 months lost in every version), so they run here as forward tests next to the robot's tested Crowd rule.
  { id: 'crowd48', name: 'Crowd, hold up to 48h', tf: 900, exitFlip: true, desc: 'The robot\'s Crowd signal (15-min trend flip only when funding shows the crowd on the other side), stop 1.5 hourly moves, exit when the 15-min trend flips back or after 48 hours (robot: 24 hours).',
    sig: (X, i) => crowdSig(X, i, 0.5, 0.5, 48) },
  { id: 'crowdLoose', name: 'Crowd, looser filter', tf: 900, exitFlip: true, desc: 'Crowd signal with a looser crowd filter (buy when funding is below its 60th percentile, sell above the 40th): about a third more trades. Stop 1.5 hourly moves, exit on the flip or after 24 hours.',
    sig: (X, i) => crowdSig(X, i, 0.6, 0.4, 24) },
  // --- v13.03 (Ultron, Dec 23, research/crowd_quiet_test.mjs): a "skip quiet markets" filter FAILED on 3 unseen years, and the opposite showed up:
  //     Crowd trades opened when the 1h move size was in the quietest third of its last 30 days made +0.09R a trade (519) vs -0.12R for the rest
  //     (694); Jun-Dec 2026 +0.20R vs +0.05R. Found AFTER looking, so it is frozen here as a forward test only (robot and app unchanged).
  { id: 'crowdQuiet', name: 'Crowd, quiet markets only', tf: 900, exitFlip: true, desc: 'The robot\'s Crowd signal, taken only when the 1-hour move size (ATR as % of price) is in the quietest third of the last 30 days. Frozen Dec 23 as a forward test: found after looking at 3 past years (+0.09R a trade vs -0.12R for the other Crowd trades), so only new trades can prove it.',
    sig: (X, i) => { const s = crowdSig(X, i, 0.5, 0.5, 24); if (!s) return null; const k = lb(C[3600], X.c[i].t + 900 - 3600); if (k < 720) return null;
      const v = X60atr[k] / C[3600][k].c; let below = 0; for (let q = k - 720; q < k; q++) if (X60atr[q] / C[3600][q].c < v) below++; return below / 720 < 1 / 3 ? s : null; } },
];
function crowdSig(X, i, lo, hi, maxH) { const st = X.st; if (st[i] === st[i - 1]) return null; const d = st[i], tc = X.c[i].t + 900; const p = fundPct(tc); if (p == null || (d > 0 ? !(p < lo) : !(p > hi))) return null;
  const k = lb(C[3600], tc - 3600); const a60 = k >= 0 ? X60atr[k] : 0, a = X.atr[i]; if (!a60 || !a) return null; return { d, stop: 1.5 * a60 / a, tp: null, maxH }; }

const need = BACKTEST ? { 60: 2880, 300: 900, 900: 400, 3600: 400 } : { 60: 300, 300: 300, 900: 300, 3600: 780 }; // 1h: 780 (v13.03) so the Crowd quiet stream has its 30-day volatility window
// LAB_DATA=research/data.json: 6-month replay of the 15-min and 1-hour strategies (stops checked on 15-min candles, worst case).
const LAB_DATA = process.env.LAB_DATA; let WALK = 60;
const C = {}; if (LAB_DATA) { const { default: fs } = await import('fs'); const D = JSON.parse(fs.readFileSync(LAB_DATA, 'utf8')); C[900] = D.c15; C[3600] = D.c60; C[60] = D.c15; C[300] = D.c15; WALK = 900; }
else for (const g of [60, 300, 900, 3600]) C[g] = await cb(g, need[g]);
const TICK = BACKTEST ? null : await getJSON('https://api.exchange.coinbase.com/products/BTC-USD/ticker'), live = BACKTEST ? C[60].at(-1).c : TICK.price * 1;
// v12.76 STALE-FEED GUARD (scripts/feed_guard.mjs): while Coinbase is not trading (last trade over 3 minutes old) the price here is frozen, so
// nothing can be decided or closed honestly: this pass does nothing and the lab file is left as it is.
if (TICK && TICK.time && now - Date.parse(TICK.time) > 180e3) { console.log(`lab: Coinbase is not trading (last trade ${Math.round((now - Date.parse(TICK.time)) / 60000)} min ago): waiting`); process.exit(0); }
// v12.77 FIX (Ultron Dec 19, 3 PM check): the lab only had the 'halt' half of the guard, so at 18:21Z, minutes after Coinbase reopened,
// Crowd 48h and Crowd looser opened SHORTs that the robot's guard blocked ('reopen': one of the last 3 closed 15-min candles had no trades).
// Now the lab uses the same feedState as the robot: while it is not OK, open trades still settle, but nothing NEW opens (and a waiting
// library order is cancelled). Trades opened during the brief's news pause are tagged pause:true (not blocked) so the pause can be measured.
const FEED = BACKTEST || LAB_DATA ? { ok: true } : feedState({ now, tickerTime: TICK && TICK.time, c15: C[900] }), FEED_OK = FEED.ok;
if (!FEED_OK) console.log(`lab: price feed not OK (${FEED.why}): open trades settle, no new entries`);
const BRIEF = readJSON('data/market_brief.json', {}), pStart = BRIEF.pauseFrom ? Date.parse(BRIEF.pauseFrom) : Date.parse(BRIEF.pauseUntil) - 2 * 3600e3,
  PAUSE = !BACKTEST && !!BRIEF.pauseUntil && Date.parse(BRIEF.pauseUntil) > now && Date.parse(BRIEF.pauseUntil) - now < 6 * 3600e3 && !(pStart > now);
// CROWD streams (Dec 7, Salim: "we won the first Crowd trade, do more Crowd trades"): same Hyperliquid funding read as scripts/robot.mjs.
let FUND = []; if (!BACKTEST && !LAB_DATA) { try { let st0 = now - 32 * 86400e3; for (let k = 0; k < 4; k++) { const r = await fetch('https://api.hyperliquid.xyz/info', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'fundingHistory', coin: 'BTC', startTime: st0 }) }); const a = await r.json(); if (!a.length) break; for (const x of a) FUND.push({ t: Math.floor(x.time / 1000), f: +x.fundingRate }); if (a.length < 500) break; st0 = a.at(-1).time + 1; } } catch (e) { console.log('lab funding error', e.message); } }
const FAVG8 = FUND.map((x, i) => { let s = 0, n = 0; for (let k = Math.max(0, i - 7); k <= i; k++) { s += FUND[k].f; n++; } return s / n; });
const fundPct = t => { const i = lb(FUND, t); if (i < 0) return null; const w = FAVG8.slice(Math.max(0, i - 720), i + 1); if (w.length < 168) return null; return w.filter(x => x < FAVG8[i]).length / w.length; };
const dirAt = (c, st) => t => { const k = lb(c, t - (c[1].t - c[0].t)); return k < 0 ? 0 : st[k]; }; // trend of the last candle CLOSED by time t
// 4-hour candles built from closed 1-hour candles (UTC 00/04/08/12/16/20), only complete 4-hour blocks.
{ const out = []; let cur = null; for (const b of C[3600]) { const k = Math.floor(b.t / 14400) * 14400; if (!cur || cur.t !== k) { if (cur && cur.n === 4) out.push(cur); cur = { t: k, o: b.o, h: b.h, l: b.l, c: b.c, n: 0 }; } cur.h = Math.max(cur.h, b.h); cur.l = Math.min(cur.l, b.l); cur.c = b.c; cur.n++; } if (cur && cur.n === 4) out.push(cur); C[14400] = out; }
const st15 = E.supertrend(C[900]).dir, st60 = E.supertrend(C[3600]).dir;
const X60atr = atrS(C[3600]); // 1-hour Wilder ATR for the Crowd streams' stop
const trend15 = dirAt(C[900], st15), trend60 = dirAt(C[3600], st60);
const X = {}; for (const g of [60, 300, 900, 3600, 14400]) { const c = C[g], x = c.map(b => b.c);
  X[g] = { c, g, atr: atrS(c), e9: emaS(x, 9), e21: emaS(x, 21), e20: emaS(x, 20), rsi: rsiS(c), st: g === 3600 ? st60 : g === 900 ? st15 : E.supertrend(c).dir, trend15, trend60, c60upTo: t => C[3600].slice(0, lb(C[3600], t - 3600) + 1) }; }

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
// STOP WHAT LOSES (Salim, Dec 6): a lab stream stops opening trades once it is losing after 15+ live trades, or is down $100+.
// Applies to every lab stream (classic, zone limit scalps, library). The stop is permanent until a fresh-data re-test brings it back.
function labStop(A) { if (!A) return false; if (/^Auto-stopped/.test(A.retired || '')) return true; if (A.retired) return false;
  const p = A.closed.reduce((a, x) => a + (x.pnl || 0), 0); if ((A.closed.length >= 15 && p < 0) || p <= -100) { A.retired = `Auto-stopped ${new Date().toISOString().slice(0, 10)}: ${A.closed.length} live trades, $${p.toFixed(0)}`; A.stoppedAt = new Date().toISOString(); A.pending = null; A.waiting = []; changed++; console.log(`lab ${A.name}: auto-stopped`); return true; } return false; }
for (const S of STRATS) {
  // STOP WHAT LOSES (Salim, Dec 6): a lab stream is retired automatically once it is losing after 15+ live trades, or is down $100+.
  // Fix (Dec 6, Vision's replay check): a stale retire note (scalp1m, turned back on Dec 5) skipped this check, and a stop no longer
  // deletes an open trade; the open trade settles normally, only NEW entries are blocked.
  { const A0 = L.strats[S.id]; if (A0 && !S.retired && A0.retired && !/^Auto-stopped/.test(A0.retired)) delete A0.retired; }
  const stoppedS = !S.retired && labStop(L.strats[S.id]);
  // retired after a fair test: keep its record, no new trades. Fix (Dec 7, Vision): an open trade now settles normally instead of being deleted.
  if (S.retired) { const A = L.strats[S.id]; if (A) { A.retired = S.retired; if (A.open) { const r = walk(A.open, S); if (r) { const T = Object.assign(A.open, r); T.pnl = +pnlOf(T).toFixed(2); A.balance = +(A.balance + T.pnl).toFixed(2); A.closed.push(T); A.open = null; changed++; } else A.open.now = +(((live - A.open.e) * A.open.d - COST) * A.open.size).toFixed(2); } } continue; }
  const A = (L.strats[S.id] ||= { name: S.name, tf: S.tf, desc: S.desc, balance: 500, start: 500, open: null, closed: [], seen: [] });
  Object.assign(A, { name: S.name, tf: S.tf, desc: S.desc });
  if (A.open) { const r = walk(A.open, S); if (r) { const T = Object.assign(A.open, r); T.pnl = +pnlOf(T).toFixed(2); A.balance = +(A.balance + T.pnl).toFixed(2);
      A.closed.push(T); A.open = null; changed++; console.log(`lab ${S.id}: closed ${T.d > 0 ? 'LONG' : 'SHORT'} (${T.how}) ${T.pnl >= 0 ? '+' : ''}$${T.pnl}`); }
    else A.open.now = +(((live - A.open.e) * A.open.d - COST) * A.open.size).toFixed(2); }
  if (FEED_OK && !A.open && !stoppedS && !labStop(A)) for (const T of ideas(S, true)) { if (A.open) break; if (A.seen.includes(T.k) || T.t < (L.started / 1000) || Tn - T.t > S.tf + 120) continue; // only fresh signals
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
// v12.75 (Dec 19): that search counted a target touched BEFORE the fill as a win. Honest re-run (research/zone_coins/variants.mjs, a year,
// 6 periods): none of 4,320 versions makes money in every period; these three are -$20 / -$4 / -$21 a trade after cost. Streams stay as a record.
const ZL = [
  { id: 'zl15a', name: '15-min zone scalp, more trades', tf: 900, src: 15, tpm: 0.5, sb: 0.25, pen: 0.05, filter: 'none', side: 0, hold: 24, space: 1,
    desc: 'Limit order at strong 15-min/1-hour demand (buy) or supply (sell) zones; target half an hourly move; stop just past the zone; up to 1 trade per side per hour.' },
  { id: 'zl15b', name: '15-min zone scalp with trend', tf: 900, src: 15, tpm: 0.5, sb: 0.5, pen: 0.05, filter: 'trend15', side: 0, hold: 24, space: 4,
    desc: 'Same, only in the 15-min trend direction, wider stop. The Dec 4 test (won 82-89%) counted wins that happened before the order filled; honest count on a year: about 70% won and a small loss after cost (data/zone_variants.json).' },
  { id: 'zl15c', name: '15-min dip buy at demand', tf: 900, src: 15, tpm: 0.75, sb: 0.25, pen: 0.05, filter: 'against60', side: 1, hold: 24, space: 4,
    desc: 'Buy strong demand zones when the 1-hour trend is down (buy the dip). The Dec 4 test (won 65-70%) counted wins that happened before the order filled; honest count on a year: about 53% won and a loss after cost (data/zone_variants.json).' },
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
  if (labStop(A)) { A.waiting = []; A.closed = A.closed.slice(-300); A.summary = stats(A.closed); continue; } // stopped: open trade still settles above, no new zones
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
    if (!FEED_OK || A.open || t < (A.lastFill[w.d] || 0) + S.space * 3600 || t * 1000 < L.started) continue;
    const stop = w.far - w.d * S.sb * a, tp = w.edge + w.d * S.tpm * a, dist = Math.abs(w.edge - stop);
    const T = { sig: S.id, k: S.id + ':' + w.key, t, d: w.d, e: w.edge, stop, tp, maxH: S.hold, size: +sizeFor(A.balance, dist).toFixed(5), riskUsd: +(A.balance * RISK).toFixed(2), opened: now, zone: [Math.round(Math.min(w.edge, w.far)), Math.round(Math.max(w.edge, w.far))] };
    A.lastFill[w.d] = t; A.open = T; changed++; console.log(`lab ${S.id}: opened ${T.d > 0 ? 'LONG' : 'SHORT'} limit at ${Math.round(T.e)}`); }
  A.waiting = keep.slice(-30); A.closed = A.closed.slice(-300); A.summary = stats(A.closed); }
// ---- 5-MIN ZONE ROOM ROBOT (Dec 7, Salim: "every five minutes: supply/demand breaking and rejection, check the room in between and
// the time"). Every closed 5-min candle: zones from 5-min + 15-min candles (closed before that candle). Rejection (wick into the zone,
// close back out the other way) = trade the other way; strong close through a zone (body >= 0.6 x 5-min ATR) = same way. ROOM: the
// next opposite zone must be at least 2x the risk away; target = just before that zone (2R if no zone in range). Stop past the zone
// (rejection: past the wick). TIME: out after 60 min. Enter at the live price. Own fake $500, 2% risk, $30/BTC.
// HONEST NOTE: research/zone5_room_test.mjs (6 months Jun-Dec 2026, 1,203 trades) lost -0.30R a trade, the same as random entries
// (-0.28R), and about 0R even with ZERO costs. This runs as a live forward test only because Salim asked; labStop retires it if it loses.
const Z5 = { id: 'z5room', name: '5-min zone break/reject with room (Salim)', tf: 300, room: 2, hold: 1,
  desc: 'Every 5 min: rejection at a 5/15-min zone = other way, strong break = same way; only if the next zone is 2x the risk away (target there), out after 60 min. 6-month test lost -0.30R/trade (like random); live forward test.' };
if (!BACKTEST && !LAB_DATA) { const S = Z5;
  const A = (L.strats[S.id] ||= { name: S.name, tf: S.tf, desc: S.desc, balance: 500, start: 500, open: null, closed: [], seen: [] }); Object.assign(A, { name: S.name, tf: S.tf, desc: S.desc }); A.seen ||= [];
  if (A.open) { const r = walk(A.open, { exitFlip: false, tf: S.tf }); if (r) { const T = Object.assign(A.open, r); T.pnl = +pnlOf(T).toFixed(2); A.balance = +(A.balance + T.pnl).toFixed(2); A.closed.push(T); A.open = null; changed++; console.log(`lab ${S.id}: closed ${T.d > 0 ? 'LONG' : 'SHORT'} (${T.how}) ${T.pnl >= 0 ? '+' : ''}$${T.pnl}`); }
    else A.open.now = +(((live - A.open.e) * A.open.d - COST) * A.open.size).toFixed(2); }
  const c5 = C[300], i = c5.length - 1, b = c5[i];
  if (FEED_OK && !A.open && !labStop(A) && i > 140 && Tn - (b.t + 300) <= 240 && !A.seen.includes(String(b.t))) { A.seen.push(String(b.t)); A.seen = A.seen.slice(-50);
    const c15 = C[900].filter(x => x.t + 900 <= b.t); let K = null; try { K = E.keyZones(c5.slice(i - 120, i), c15.slice(-120), c5[i - 1].c, null, null); } catch (e) { }
    let a = 0; for (let q = i - 14; q < i; q++) a += (c5[q].h - c5[q].l) / 14; const body = Math.abs(b.c - b.o); let s = null;
    if (K) { const dem = K.dem.near, sup = K.sup.near;
      if (dem && b.l <= dem.top && b.c > dem.top && b.c > b.o) s = { d: 1, stop: Math.min(b.l, dem.bot) - 0.1 * a, kind: 'reject demand' };
      else if (sup && b.h >= sup.bot && b.c < sup.bot && b.c < b.o) s = { d: -1, stop: Math.max(b.h, sup.top) + 0.1 * a, kind: 'reject supply' };
      else if (sup && b.c > sup.top && b.o < sup.top && body >= 0.6 * a) s = { d: 1, stop: sup.bot - 0.1 * a, kind: 'break supply' };
      else if (dem && b.c < dem.bot && b.o > dem.bot && body >= 0.6 * a) s = { d: -1, stop: dem.top + 0.1 * a, kind: 'break demand' }; }
    const R = s ? (live - s.stop) * s.d : 0;
    if (s && R >= 15) { let rm = null; for (const q of (s.d > 0 ? K.sup.list : K.dem.list) || []) { const dist = ((s.d > 0 ? q.bot : q.top) - live) * s.d; if (dist > 0 && (rm == null || dist < rm)) rm = dist; }
      const tp = rm == null ? live + s.d * 2 * R : rm - 0.1 * R >= S.room * R ? live + s.d * (rm - 0.1 * R) : null;
      if (tp != null) { const T = { sig: S.id, k: S.id + ':' + (b.t + 300), t: Tn, d: s.d, e: live, stop: s.stop, tp, maxH: S.hold, kind: s.kind, roomR: rm == null ? null : +(rm / R).toFixed(1), size: +sizeFor(A.balance, R).toFixed(5), riskUsd: +(A.balance * RISK).toFixed(2), opened: now };
        A.open = T; changed++; console.log(`lab ${S.id}: opened ${T.d > 0 ? 'LONG' : 'SHORT'} (${s.kind}) at ${Math.round(live)}`); } } }
  A.closed = A.closed.slice(-300); A.summary = stats(A.closed); }
// ---- STRATEGY LIBRARY STREAMS (Dec 5, Salim: "find the best of hundreds/thousands of strategies, keep the winners").
// research/strategy_library_test.mjs + research/combo_search.mjs tested 579 book/ICT rules and 104,220 filtered versions on 6 months;
// the hold-out survivors listed in data/strategy_library.json run here as FORWARD TESTS (own fake $500 each, same 2% risk, $30/BTC).
// The rules are the SAME code that was tested (scripts/strategy_lib.mjs). Market orders fill at the live price; limit/stop
// orders wait on 1-min candles exactly like the test (limit must trade 0.03% through; same candle fill + stop = stop).
if (!BACKTEST && !LAB_DATA) { try { await libStreams(); } catch (e) { console.log('lab library error', e.message); } }
// ---- DAILY 10-COIN STREAMS (Dec 7, Salim's lessons): Rayner's long-only trend following and mean reversion, scripts/daily_lab.mjs ----
if (!BACKTEST && !LAB_DATA) { try { const { dailyStreams } = await import('./daily_lab.mjs'); changed += await dailyStreams(L, labStop, Tn); } catch (e) { console.log('lab daily error', e.message); } }
async function libStreams() {
  // + data/lesson_streams.json (Dec 7, Salim: "use the useful ones" from his trading lessons): kept in its own file because
  //   research/combo_search.mjs rewrites the library's live list.
  const SL0 = readJSON('data/strategy_library.json', null) || {}, LS = readJSON('data/lesson_streams.json', { live: [] });
  const SL = { ...SL0, live: [...(SL0.live || []), ...(LS.live || [])] }; if (!SL.live.length) return;
  const { buildContext, LIB, exitRule, et } = await import('./strategy_lib.mjs'); const { default: fs } = await import('fs');
  // cached candle history (5-min ~8 days for weekly levels, 15-min ~8 days, 1-hour ~42 days); only the newest page is fetched each run
  const hist = async (g, keep) => { const f = `/tmp/edge_lab_c${g}.json`; let c = []; try { c = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { }
    const fresh = c.length >= keep * 0.9 && c.at(-1).t >= Tn - 6 * g; const got = await cb(g, fresh ? 300 : keep); const m = new Map(); for (const b of c) m.set(b.t, b); for (const b of got) m.set(b.t, b);
    c = [...m.values()].sort((a, b) => a.t - b.t).slice(-keep); try { fs.writeFileSync(f, JSON.stringify(c)); } catch (e) { } return c; };
  const CC = { 300: await hist(300, 2400), 900: await hist(900, 800), 3600: await hist(3600, 1000) }; const X = buildContext(CC); const m1 = C[60];
  const PEN = 0.0003, byId = new Map(LIB.map(S => [S.id, S]));
  const A60 = X.tf[3600].atr, volHiNow = t => { const k = lb(X.tf[3600].c, t - 3600); if (k < 0) return null; const w = A60.slice(Math.max(0, k - 720), k + 1).slice().sort((a, b) => a - b); return A60[k] > w[Math.floor(w.length / 2)]; };
  const WIN = { any: () => true, asia: m => m >= 1200 || m < 120, lon: m => m >= 120 && m < 420, ny: m => m >= 420 && m < 720, pm: m => m >= 720 && m < 1200 };
  const close = (A, T, how, t, px) => { Object.assign(T, { how, exitT: t, exitPx: px }); T.pnl = +pnlOf(T).toFixed(2); A.balance = +(A.balance + T.pnl).toFixed(2); A.closed.push(T); A.open = null; changed++; console.log(`lab ${A.name}: closed ${T.d > 0 ? 'LONG' : 'SHORT'} (${how}) ${T.pnl >= 0 ? '+' : ''}$${T.pnl}`); };
  for (const P of SL.live) { const S = byId.get(P.id); if (!S) continue; const W = P.W || { win: 'any', vol: 'any', day: 'all', tp: 'keep' };
    const A = (L.strats[P.lid] ||= { name: P.name, tf: S.tf, desc: P.desc, balance: 500, start: 500, open: null, pending: null, closed: [], seen: [], lib: 1 }); Object.assign(A, { name: P.name, tf: S.tf, desc: P.desc, test: P.test, lib: 1 });
    const stoppedL = labStop(A); if (stoppedL || (!FEED_OK && A.pending)) { if (A.pending) changed++; A.pending = null; }
    // 1) pending limit/stop order: fill, expire or cancel on 1-min candles
    if (A.pending && !A.open) { const o = A.pending; let res = null;
      for (const b of m1) { if (b.t < o.from) continue; if (b.t >= o.until) { res = 'expired'; break; }
        const hit = o.type === 'limit' ? (o.d > 0 ? b.l <= o.px * (1 - PEN) : b.h >= o.px * (1 + PEN)) : (o.d > 0 ? b.h >= o.px : b.l <= o.px);
        const sF = o.d > 0 ? b.l <= o.stop : b.h >= o.stop, tF = o.tp != null && (o.d > 0 ? b.h >= o.tp : b.l <= o.tp);
        if (hit) { const T = { sig: P.lid, k: o.k, t: b.t + 60, d: o.d, e: o.px, stop: o.stop, tp: o.tp, maxH: o.maxH, exit: o.exit, tf: S.tf, size: +sizeFor(A.balance, Math.abs(o.px - o.stop)).toFixed(5), riskUsd: +(A.balance * RISK).toFixed(2), opened: now, how0: o.type };
          A.open = T; A.pending = null; changed++; console.log(`lab ${A.name}: ${o.type} filled ${T.d > 0 ? 'LONG' : 'SHORT'} at ${Math.round(o.px)}`); if (sF) close(A, T, 'stop', b.t + 60, T.stop); res = 'filled'; break; }
        if (o.type === 'limit' ? tF : sF) { res = 'cancelled'; break; } }
      if (!res && Tn >= o.until) res = 'expired'; if (res === 'expired' || res === 'cancelled') { A.pending = null; changed++; } }
    // 2) open trade: stop / target on 1-min candles (worst case), exit rule on closed candles of its timeframe, time limit
    if (A.open) { const T = A.open; let done = false;
      for (const b of m1) { if (b.t < T.t) continue; const end = b.t + 60;
        if (T.d > 0 ? b.l <= T.stop : b.h >= T.stop) { close(A, T, 'stop', end, T.stop); done = true; break; }
        if (T.tp != null && (T.d > 0 ? b.h >= T.tp : b.l <= T.tp)) { close(A, T, 'target', end, T.tp); done = true; break; }
        if (T.exit && end % T.tf === 0) { const k = lb(X.tf[T.tf].c, end - T.tf); if (k >= 0 && X.tf[T.tf].c[k].t + T.tf === end && exitRule(X, T.tf, k, T.d, T.exit)) { close(A, T, 'rule', end, b.c); done = true; break; } }
        if (end - T.t >= T.maxH * 3600) { close(A, T, 'time', end, b.c); done = true; break; } }
      if (!done && A.open) { if (T.d > 0 ? live <= T.stop : live >= T.stop) close(A, T, 'stop', Tn, T.stop); else if (T.tp != null && (T.d > 0 ? live >= T.tp : live <= T.tp)) close(A, T, 'target', Tn, T.tp); else A.open.now = +(((live - T.e) * T.d - COST) * T.size).toFixed(2); } }
    // 3) new signal on the newest CLOSED candle of its timeframe
    if (FEED_OK && !A.open && !A.pending && !stoppedL && !labStop(A)) { const TT = X.tf[S.tf], i = TT.c.length - 1, tc = TT.c[i].t + S.tf, k = P.lid + ':' + tc;
      const dayOf = t => et(t).day, oneDayBusy = P.oneADay && [...A.closed, A.open].some(x => x && dayOf(x.t) === dayOf(tc)); // lesson #9: one setup a day (New York day)
      if (!oneDayBusy && Tn - tc <= S.tf + 120 && !A.seen.includes(k) && tc * 1000 >= (L.started || 0)) { A.seen.push(k); A.seen = A.seen.slice(-50); let o = null; try { o = S.sig(X, TT, i); } catch (e) { }
        const e0 = et(tc); if (o && !WIN[W.win](e0.min)) o = null; if (o && W.day === 'wkd' && (e0.dow === 0 || e0.dow === 6)) o = null; if (o && W.day === 'wke' && !(e0.dow === 0 || e0.dow === 6)) o = null;
        if (o && W.vol !== 'any') { const v = volHiNow(tc); if (v == null || v !== (W.vol === 'hi')) o = null; }
        if (o) { const base = o.type === 'market' ? live : o.px; if (W.tp !== 'keep') o.tp = base + o.d * +W.tp * Math.abs(base - o.stop);
          if (o.type === 'market') { const ok = (live - o.stop) * o.d > 0 && (o.tp == null || (o.tp - live) * o.d > 0);
            if (ok) { A.open = { sig: P.lid, k, t: Tn, d: o.d, e: live, signalPx: TT.c[i].c, stop: o.stop, tp: o.tp, maxH: o.maxH, exit: o.exit || null, tf: S.tf, size: +sizeFor(A.balance, Math.abs(live - o.stop)).toFixed(5), riskUsd: +(A.balance * RISK).toFixed(2), opened: now }; changed++; console.log(`lab ${A.name}: opened ${o.d > 0 ? 'LONG' : 'SHORT'} at ${live}`); } }
          else { A.pending = { k, type: o.type, d: o.d, px: o.px, stop: o.stop, tp: o.tp, maxH: o.maxH, exit: o.exit || null, from: tc, until: tc + o.ttl * S.tf }; changed++; console.log(`lab ${A.name}: ${o.type} order ${o.d > 0 ? 'BUY' : 'SELL'} at ${Math.round(o.px)}`); } } } }
    A.closed = A.closed.slice(-300); A.summary = stats(A.closed); }
  // streams that dropped off the live list keep their record but stop trading
  const liveIds = new Set(SL.live.map(x => x.lid)); for (const [k, A] of Object.entries(L.strats)) if (A.lib && !liveIds.has(k)) { A.retired ||= 'Dropped from the library live list'; A.pending = null; }
}
if (PAUSE) for (const A of Object.values(L.strats)) if (A.open && A.open.opened === now) A.open.pause = true; // opened during the news pause
L.feed = FEED_OK ? { ok: true } : { ok: false, why: FEED.why, at: new Date(now).toISOString() };
L.updated = new Date(now).toISOString(); L.price = live;
L.summary = stats(Object.values(L.strats).flatMap(a => a.closed));
writeJSON(FILE, L);
console.log(`lab: ${changed ? changed + ' change(s)' : 'no change'} | open: ${Object.entries(L.strats).filter(([, a]) => a.open).map(([k]) => k).join(', ') || 'none'}`);
