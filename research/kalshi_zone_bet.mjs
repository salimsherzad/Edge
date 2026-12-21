// KALSHI BET ON THE ZONE SIGNAL (Ultron, Dec 11). Live: the robot buys the Zone direction on the current Kalshi 15-min BTC market
// the moment a Zone trade fills (yes = up, no = down, at the ask, price 3-60c, $15 a bet). Live paper result: 5 of 17, -$85.84.
// Question: does that bet have ANY edge on history, and does any simple fix (price band, minutes left) beat simply not betting?
// Zone trades = the live Coinbase rule (same code as zone_trend_veto.mjs / zone_session_shorts.mjs). Fill minute = first Coinbase 1-min
// bar inside the 15-min candle that trades through the zone edge; the bet is priced on the Kalshi 1-min candle that ENDS at that minute's
// close (yes ask / 1 - yes bid), market = earliest open market closing 4+ min later (the robot's pick). Fee = 7% x p x (1-p) per contract,
// rounded UP to the cent per order. Random check: the same side at random minutes with the same minutes-left, 20 draws per bet.
// Run: node research/fetch_data.mjs; node research/kalshi_lab/fetch.mjs; for p in end mid start worst; do PRICE=$p node research/kalshi_zone_bet.mjs; done
import zlib from 'zlib';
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
      T.push({ t: b.t, edge, pen: PEN * a, d, R: Math.abs(edge - stop), tpD: TPM * a, pnl: r.pnl - COST, exitT: r.exitT }); break; } } }
T.sort((a, b) => a.t - b.t); { const seen = new Set(); T = T.filter(x => { const k = x.d + ':' + x.t; if (seen.has(k)) return false; seen.add(k); return true; }); }
const last = { 1: -Infinity, '-1': -Infinity }; const cur = T.filter(x => { if (x.t < last[x.d] + 4 * 3600) return false; last[x.d] = x.t; return true; });
const gate = xs => { let busy = 0; return xs.filter(x => { if (x.t < busy) return false; busy = Math.max(busy, x.exitT); return true; }); };

const KD = new URL('kalshi_lab/data/', import.meta.url).pathname, ld = n => JSON.parse(fs.existsSync(KD + n) ? fs.readFileSync(KD + n) : zlib.gunzipSync(fs.readFileSync(KD + n + '.gz')));
const M = ld('markets.json'), C = ld('candles.json'), B1 = ld('btc1m.json');
const bIdx = new Map(B1.map((b, i) => [b[0], i]));
const mkAt = ts => M.find(m => Date.parse(m.o) / 1000 <= ts && Date.parse(m.c) / 1000 - ts >= 240); // earliest open market with 4+ min left
// v12.89 (Dec 21) HONEST PRICE. The touch happens somewhere INSIDE the fill minute, so the old count (price at the END of that minute, after
// Bitcoin already moved to / through the zone) bought cheaper than the robot really does. PRICE=end is the old count, mid (default) = halfway
// between the quote before and after the touch minute, start = the quote before it, worst = the dearer of the two. Every mode is in the results file.
const raw = (m, ts) => { const cs = C[m.t]; if (!cs) return null; const c = cs.find(x => x[0] === ts); return c && c[1] && c[2] ? { ask: c[1], bid: c[2] } : null; };
const PRICE = process.env.PRICE || 'mid';
const quote = (m, ts, d) => { const e = raw(m, ts), p = raw(m, ts - 60); if (!e || !p || PRICE === 'end') return e; if (PRICE === 'start') return p;
  if (PRICE === 'worst') return d > 0 ? { ask: Math.max(p.ask, e.ask), bid: e.bid } : { ask: e.ask, bid: Math.min(p.bid, e.bid) };
  return { ask: +((p.ask + e.ask) / 2).toFixed(3), bid: +((p.bid + e.bid) / 2).toFixed(3) }; };
const STAKE = 15, feeOf = (n, p) => Math.ceil(0.07 * n * p * (1 - p) * 100) / 100;
const bet = (m, ts, d) => { const q = quote(m, ts, d); if (!q) return null; const side = d > 0 ? 'yes' : 'no', p = side === 'yes' ? q.ask : +(1 - q.bid).toFixed(2);
  if (p > 0.6 || p <= 0.02) return { skip: 1, p }; const n = Math.floor(STAKE / p), fee = feeOf(n, p), won = m.res === side;
  return { p, n, won, pnl: (won ? n : 0) - n * p - fee, left: (Date.parse(m.c) / 1000 - ts) / 60 }; };
const t0 = B1[0][0] + 3600, t1 = Date.parse(M.at(-1).c) / 1000;
const rows = [];
for (const x of cur) { if (x.t < t0 || x.t > t1) continue; let fm = null;
  for (let s = x.t; s < x.t + 900; s += 60) { const i = bIdx.get(s); if (i == null) continue; const b = B1[i]; if (x.d > 0 ? b[3] <= x.edge - x.pen : b[2] >= x.edge + x.pen) { fm = s; break; } }
  if (fm == null) continue; const ts = fm + 60, m = mkAt(ts); if (!m) continue; const r = bet(m, ts, x.d); if (!r) continue;
  rows.push({ t: x.t, ts, d: x.d, mt: m.t, ...r }); }
const live = rows.filter(r => !r.skip);
const third = k => { const a = live[0].t, z = live.at(-1).t + 1; return r => r.t >= a + k * (z - a) / 3 && r.t < a + (k + 1) * (z - a) / 3; };
const S = xs => xs.length ? `${String(xs.length).padStart(4)} bets ${String(Math.round(100 * xs.filter(r => r.won).length / xs.length)).padStart(3)}% won  avg price ${(xs.reduce((a, r) => a + r.p, 0) / xs.length * 100).toFixed(0)}c  ${(xs.reduce((a, r) => a + r.pnl, 0) / xs.length).toFixed(2).padStart(6)} $/bet  total $${xs.reduce((a, r) => a + r.pnl, 0).toFixed(0).padStart(6)}` : '   0 bets';
const rep = (nm, f) => { const xs = live.filter(f); console.log(nm.padEnd(34), '|', [0, 1, 2].map(k => S(xs.filter(third(k)))).join(' || '), '|| ALL', S(xs)); return xs; };
console.log('Zone signals with a Kalshi quote:', rows.length, '| skipped by price band:', rows.length - live.length, '|', new Date(live[0].t * 1000).toISOString().slice(0, 10), '->', new Date(live.at(-1).t * 1000).toISOString().slice(0, 10));
rep('CURRENT (all bets, 3-60c)', () => 1);
rep('  longs (yes)', r => r.d > 0); rep('  shorts (no)', r => r.d < 0);
for (const [a, b] of [[0.03, 0.2], [0.2, 0.35], [0.35, 0.5], [0.5, 0.61]]) rep(`  price ${a * 100}-${Math.round(b * 100)}c`, r => r.p >= a && r.p < b);
for (const [a, b] of [[4, 8], [8, 12], [12, 16]]) rep(`  ${a}-${b} min left`, r => r.left >= a && r.left < b);
// random check: same side, same minutes left, random markets
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; const R = [];
for (const r of live) for (let k = 0; k < 20; k++) { const m = M[Math.floor(rnd() * M.length)], ts = Date.parse(m.c) / 1000 - Math.round(r.left) * 60; const b = bet(m, ts, r.d); if (b && !b.skip) R.push({ ...b, t: r.t, pnl: b.pnl }); }
// v12.68 (Dec 18): FORWARD CHECK. The rule was fixed on Dec 11; bets from then on were never used to choose it.
{ const F = Date.parse('2026-12-11') / 1000, fw = live.filter(r => r.t >= F); console.log('FORWARD (signals from Dec 11, unseen)'.padEnd(34), '|', 'ALL', S(fw)); }
console.log('RANDOM same side + minutes left'.padEnd(34), '|', 'ALL', S(R));
// day bootstrap of CURRENT $/bet
const days = {}; for (const r of live) (days[Math.floor(r.t / 86400)] ||= []).push(r.pnl); const dv = Object.values(days); let neg = 0;
for (let i = 0; i < 4000; i++) { let s = 0, n = 0; for (let j = 0; j < dv.length; j++) { const d = dv[Math.floor(rnd() * dv.length)]; s += d.reduce((a, b) => a + b, 0); n += d.length; } if (s < 0) neg++; }
console.log('day bootstrap: chance CURRENT loses money =', (neg / 40).toFixed(1) + '%', `(${dv.length} days)`);
const RF = new URL('kalshi_zone_bet_results.json', import.meta.url), tot = live.reduce((a, r) => a + r.pnl, 0), best = Math.max(...live.map(r => r.pnl)), RES = (() => { try { const j = JSON.parse(fs.readFileSync(RF)); return j.modes ? j : { modes: {} }; } catch (e) { return { modes: {} }; } })();
RES.run = new Date().toISOString(); RES.modes[PRICE] = { n: live.length, won: live.filter(r => r.won).length, pnl: +tot.toFixed(2), withoutBest: +(tot - best).toFixed(2), thirds: [0, 1, 2].map(k => +live.filter(third(k)).reduce((a, r) => a + r.pnl, 0).toFixed(2)), random: { n: R.length, perBet: +(R.reduce((a, r) => a + r.pnl, 0) / R.length).toFixed(2) }, pLose: neg / 4000 };
// where do the robot's REAL paper bets sit between the two quotes? (all settled bets of the main Kalshi stream)
{ const L = JSON.parse(fs.readFileSync(new URL('../data/robot.json', import.meta.url))).kalshi.closed.filter(b => b.pnl != null && b.ticker), q = []; for (const b of L) { const ts = Math.ceil(b.t / 60000) * 60, m = { t: b.ticker }, e = raw(m, ts), p = raw(m, ts - 60); if (!e || !p) continue; const c = x => b.side === 'yes' ? x.ask : 1 - x.bid; q.push([b.price, c(p), c(e)]); }
  const av = k => +(100 * q.reduce((a, x) => a + x[k], 0) / q.length).toFixed(1); RES.liveCheck = { bets: L.length, won: L.filter(b => b.won).length, pnl: +L.reduce((a, b) => a + b.pnl, 0).toFixed(2), withBothQuotes: q.length, paidCents: av(0), quoteBeforeCents: av(1), quoteAfterCents: av(2) }; console.log('live bets vs the two quotes', JSON.stringify(RES.liveCheck)); }
console.log('without the best bet', RES.modes[PRICE].withoutBest); fs.writeFileSync(RF, JSON.stringify(RES, null, 1));
