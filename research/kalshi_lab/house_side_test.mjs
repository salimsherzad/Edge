// HOUSE-SIDE TEST (Dec 8, Salim): "Kalshi/Polymarket close the market the way that pays the least: the expensive side, the side that
// stayed in the lead longest (70/65/80%), and BTC 'blows up' that way at the end." Tested on every settled Kalshi KXBTC15M market we have
// (1-min Kalshi yes ask/bid + result). Buying is at the real ASK, Kalshi fee 0.07*p*(1-p) per contract. If the house pushed results to the
// favorite, favorites would win MORE often than their price says and buying them would make money after fees.
import fs from 'fs'; import zlib from 'zlib';
const D = new URL('./data/', import.meta.url).pathname;
const load = n => fs.existsSync(D + n) ? JSON.parse(fs.readFileSync(D + n)) : JSON.parse(zlib.gunzipSync(fs.readFileSync(D + n + '.gz')));
const M = load('markets.json'), C = load('candles.json'), B = load('btc1m.json'); const bm = new Map(B.map(b => [b[0], b]));
const half = Date.parse(M[Math.floor(M.length / 2)].o), etH = ms => +new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }).format(new Date(ms));
const fee = p => 0.07 * p * (1 - p);
const rows = []; // one row per market
for (const m of M) { const cs = C[m.t]; if (!cs || !cs.length) continue; const close = Date.parse(m.c) / 1000, at = new Map(cs.map(c => [c[0], c]));
  const snap = {}; for (let L = 14; L >= 1; L--) { const c = at.get(close - L * 60); if (c && c[1] > 0 && c[2] > 0 && c[1] >= c[2]) snap[L] = { ya: c[1], yb: c[2], mid: (c[1] + c[2]) / 2 }; }
  const after = bm.get(close + 15 * 60 - 60), atC = bm.get(close - 60);
  rows.push({ t: m.t, o: Date.parse(m.o), yes: m.res === 'yes' ? 1 : 0, snap, post: after && atC ? Math.sign(after[4] - atC[4]) : 0, h: etH(Date.parse(m.o)) }); }
const stat = () => ({ n: 0, w: 0, p: 0, pnl: 0, n1: 0, pnl1: 0, n2: 0, pnl2: 0 });
const add = (s, win, price, o) => { const r = win - price - fee(price); s.n++; s.w += win; s.p += price; s.pnl += r; if (o < half) { s.n1++; s.pnl1 += r; } else { s.n2++; s.pnl2 += r; } };
const fmt = s => s.n ? { bets: s.n, won: +(100 * s.w / s.n).toFixed(1) + '%', avgPrice: +(100 * s.p / s.n).toFixed(1) + 'c', 'c/bet after fee': +(100 * s.pnl / s.n).toFixed(2), older: +(100 * s.pnl1 / (s.n1 || 1)).toFixed(2), newer: +(100 * s.pnl2 / (s.n2 || 1)).toFixed(2) } : null;
const fav = (sn) => sn.mid >= 0.5 ? { side: 1, price: sn.ya } : { side: 0, price: +(1 - sn.yb).toFixed(2) };
const out = { markets: rows.length, from: M[0].o, to: M.at(-1).o };
// T1: buy the expensive side (favorite) at L minutes left, by its price
const bands = [[0.5, 0.6], [0.6, 0.7], [0.7, 0.8], [0.8, 0.9], [0.9, 0.97]]; out.T1_favorite_by_minute_and_price = {};
for (const L of [12, 10, 8, 6, 5, 4, 3, 2, 1]) { const g = {}; for (const r of rows) { const sn = r.snap[L]; if (!sn) continue; const f = fav(sn); const b = bands.find(([a, z]) => f.price >= a && f.price < z); if (!b) continue; add(g[b.join('-')] ||= stat(), r.yes === f.side ? 1 : 0, f.price, r.o); }
  out.T1_favorite_by_minute_and_price[L + ' min left'] = Object.fromEntries(Object.entries(g).map(([k, v]) => [k, fmt(v)])); }
// T1b: the CHEAP side (underdog) at the same moments, for contrast
out.T1b_underdog = {}; for (const L of [8, 5, 3]) { const s = stat(); for (const r of rows) { const sn = r.snap[L]; if (!sn) continue; const f = fav(sn), side = 1 - f.side, price = side ? sn.ya : +(1 - sn.yb).toFixed(2); if (price < 0.05 || price > 0.5) continue; add(s, r.yes === side ? 1 : 0, price, r.o); } out.T1b_underdog[L + ' min left'] = fmt(s); }
// T2: "the side that stayed in the lead longest": share of minutes 14..L+1 the current favorite was ahead, bet it at L left
out.T2_stayed_in_lead = {}; for (const L of [8, 5, 3]) { const g = {}; for (const r of rows) { const sn = r.snap[L]; if (!sn) continue; const f = fav(sn); let k = 0, n = 0; for (let q = 14; q > L; q--) { const x = r.snap[q]; if (!x) continue; n++; if ((x.mid >= 0.5 ? 1 : 0) === f.side) k++; } if (n < 4) continue; const sh = k / n;
    const key = sh >= 0.999 ? 'led every minute' : sh >= 0.8 ? 'led 80-99%' : sh >= 0.65 ? 'led 65-80%' : sh >= 0.5 ? 'led 50-65%' : 'just took the lead (<50%)'; add(g[key] ||= stat(), r.yes === f.side ? 1 : 0, f.price, r.o); }
  out.T2_stayed_in_lead[L + ' min left'] = Object.fromEntries(Object.entries(g).map(([k, v]) => [k, fmt(v)])); }
// T3: Salim's thresholds: favorite at 65/70/80c+ (bought at that moment), 8 and 5 min left
out.T3_threshold = {}; for (const L of [8, 5]) for (const th of [0.65, 0.7, 0.8]) { const s = stat(); for (const r of rows) { const sn = r.snap[L]; if (!sn) continue; const f = fav(sn); if (f.price < th || f.price > 0.97) continue; add(s, r.yes === f.side ? 1 : 0, f.price, r.o); } out.T3_threshold[`${Math.round(th * 100)}c+ at ${L} min left`] = fmt(s); }
// T4: last-2-minute "blow-up": how often the favorite at 2 min left LOSES (upset) vs what its price said
{ let n = 0, up = 0, exp = 0; for (const r of rows) { const sn = r.snap[2]; if (!sn) continue; const f = fav(sn); n++; if (r.yes !== f.side) up++; exp += 1 - (f.side ? sn.mid : 1 - sn.mid); } out.T4_last2min_upsets = { markets: n, upsetRate: +(100 * up / n).toFixed(1) + '%', priceSaid: +(100 * exp / n).toFixed(1) + '%' }; }
// T5: after the close: does BTC keep going the way the market settled in the next 15 min?
{ let n = 0, same = 0; for (const r of rows) { if (!r.post) continue; n++; if ((r.post > 0 ? 1 : 0) === r.yes) same++; } out.T5_after_close_same_direction = { markets: n, rate: +(100 * same / n).toFixed(1) + '%' }; }
// T6: favorite 60-90c at 5 min left by ET hour (does the 'house' push harder at some hours?)
out.T6_by_hour = {}; for (const [a, z, nm] of [[0, 4, '12-4am'], [4, 8, '4-8am'], [8, 12, '8am-12pm'], [12, 16, '12-4pm'], [16, 20, '4-8pm'], [20, 24, '8pm-12am']]) { const s = stat(); for (const r of rows) { if (r.h < a || r.h >= z) continue; const sn = r.snap[5]; if (!sn) continue; const f = fav(sn); if (f.price < 0.6 || f.price > 0.9) continue; add(s, r.yes === f.side ? 1 : 0, f.price, r.o); } out.T6_by_hour[nm] = fmt(s); }
// T7: Kalshi itself (yes = up) result balance
out.T7_up_share = +(100 * rows.reduce((a, r) => a + r.yes, 0) / rows.length).toFixed(1) + '% of markets settled YES (up)';
fs.writeFileSync(new URL('./house_side_result.json', import.meta.url), JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
