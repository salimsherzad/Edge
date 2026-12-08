// KALSHI LAB: rule language shared by search.mjs and forward.mjs. A rule is plain JSON:
// {side, filt, mins, minP, maxP, edge, co}: who to back, an extra condition, decision minutes (minutes into the 15-min window),
// price band paid (ask), minimum edge of the distance model over the price, and cash-out (sell at the bid once it reaches co; 0 = hold).
export const fee = p => Math.ceil(0.07 * p * (1 - p) * 100) / 100; // Kalshi fee per contract, rounded up
export const SIDES = { model: (r, s) => Math.sign(s.pUp - 0.5), leader: (r, s) => Math.sign(s.ya + s.yb - 1), zone: r => r.z, tr15: r => r.tr15, tr60: r => r.tr60,
  press: (r, s) => Math.sign(s.press), mom: (r, s) => s.mom, under: (r, s) => -Math.sign(s.pUp - 0.5) };
export const FILTS = { none: () => true, normal: r => !r.wild, wild: r => r.wild, 'tr15 agree': (r, s, d) => r.tr15 === d, 'tr60 agree': (r, s, d) => r.tr60 === d,
  'both tr': (r, s, d) => r.tr15 === d && r.tr60 === d, 'zone agree': (r, s, d) => r.z === d, 'press agree': (r, s, d) => Math.sign(s.press) === d, 'mom agree': (r, s, d) => s.mom === d,
  'press+mom': (r, s, d) => Math.sign(s.press) === d && s.mom === d, '12&8 lead': (r, s, d, mm) => mm > 7 && r.lead[3] === d && r.lead[7] === d,
  London: r => r.sess === 'London', NY: r => r.sess === 'NY', Asia: r => r.sess === 'Asia', Eve: r => r.sess === 'Eve', 'press against': (r, s, d) => Math.sign(s.press) === -d,
  'kalshi lags': (r, s, d) => s.kmom !== d, 'kalshi agrees': (r, s, d) => s.kmom === d, 'press, kalshi lags': (r, s, d) => Math.sign(s.press) === d && s.kmom !== d };
const HR = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }), etHour = t => +HR.format(new Date(t * 1000));
FILTS['press, ET 4pm-12am'] = (r, s, d) => Math.sign(s.press) === d && etHour(r.t) >= 16;
export const MINS = { '5': [5], '1-3': [1, 2, 3], '5-7': [5, 7], '9-10': [9, 10], '11-12': [11, 12], any: [1, 2, 3, 5, 7, 9, 10, 11, 12] };
export const name = u => `back ${u.side} | ${u.filt} | min ${u.mins} | ${Math.round(u.minP * 100)}-${Math.round(u.maxP * 100)}c | edge ${u.edge < 0 ? 'any' : u.edge} | ${u.co ? 'cash out ' + Math.round(u.co * 100) + 'c' : 'hold'}`;
// one bet per market at most: the first decision minute where the rule fires
export function sim(rows, u) { const sf = SIDES[u.side], ff = FILTS[u.filt], out = [];
  for (const r of rows) for (const mm of MINS[u.mins]) { const s = r.snaps[mm]; if (!s) continue; const d = sf(r, s, mm); if (!d) continue;
    const ask = d > 0 ? s.ya : 1 - s.yb; if (!(ask > 0.03 && ask >= u.minP && ask <= u.maxP)) continue; if ((d > 0 ? s.pUp : 1 - s.pUp) - ask < u.edge) continue; if (!ff(r, s, d, mm)) continue;
    let pnl = null; if (u.co) for (let q = mm; q < 14; q++) { const k = r.path[q]; if (!k) continue; const bid = d > 0 ? k[1] : 1 - k[0]; if (bid >= u.co) { pnl = bid - ask - fee(ask) - fee(bid); break; } }
    if (pnl == null) pnl = ((d > 0) === (r.res === 'yes') ? 1 : 0) - ask - fee(ask); out.push({ t: r.t, pnl }); break; }
  return out; }
export const stat = xs => { const n = xs.length; return { n, avg: n ? +(xs.reduce((a, x) => a + x.pnl, 0) / n).toFixed(4) : 0, win: n ? +(xs.filter(x => x.pnl > 0).length / n).toFixed(3) : 0 }; };
