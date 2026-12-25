// REST ON PLAYER LINES: shared rules (past test research/kalshi_rest_props/test.mjs + the self-test). Pure functions, no network.
// See the test file for the full rule text. Everything here was fixed on Dec 25 BEFORE the first result was seen.
export const MAX_SPREAD = 0.05, EPS = 1e-6;
export const BANDS = [[0.01, 0.10, '1-10c'], [0.10, 0.25, '10-25c'], [0.25, 0.50, '25-50c'], [0.50, 0.75, '50-75c'], [0.75, 0.90, '75-90c'], [0.90, 0.991, '90-99c']];
export const BAR = { fills: 500, ev: 0.01, periods: 5, of: 6, t: 3 };
export const fee = p => Math.ceil(0.07 * p * (1 - p) * 100 - 1e-9) / 100; // Kalshi taker fee per contract, rounded up
const r4 = v => v == null ? null : +(+v).toFixed(4);
export const usable = r => r.a0 != null && r.b0 != null && r.b0 >= 0.01 - EPS && r.a0 <= 0.99 + EPS && r.a0 > r.b0 + EPS && r.a0 - r.b0 <= MAX_SPREAD + EPS && r.val != null;
// One line -> its two paper orders. p = price paid, s / e = strict / easy fill, pnl = result per contract if filled, tk = paying the ask instead.
export function ordersOf(r) {
  const pn = 1 - r.a0, py = r.b0;
  const sN = (r.hiB != null && r.hiB >= r.a0 - EPS) || (r.hiP != null && r.hiP > r.a0 + EPS), eN = sN || (r.hiP != null && r.hiP >= r.a0 - EPS);
  const sY = (r.loA != null && r.loA <= r.b0 + EPS) || (r.loP != null && r.loP < r.b0 - EPS), eY = sY || (r.loP != null && r.loP <= r.b0 + EPS);
  const tkN = 1 - r.b0, tkY = r.a0;
  return [{ side: 'no', p: pn, s: sN ? 1 : 0, e: eN ? 1 : 0, pnl: (1 - r.val) - pn, win: r.val < 0.5 ? 1 : 0, tk: (1 - r.val) - tkN - fee(tkN) },
    { side: 'yes', p: py, s: sY ? 1 : 0, e: eY ? 1 : 0, pnl: r.val - py, win: r.val > 0.5 ? 1 : 0, tk: r.val - tkY - fee(tkY) }];
}
export const bandOf = p => { const b = BANDS.find(b => p >= b[0] - EPS && p < b[1] - EPS); return b ? b[2] : null; };
export function judge(c) { return c.n >= BAR.fills && c.ev >= BAR.ev && c.up >= BAR.periods && c.t >= BAR.t && c.easy.ev > 0 ? 'LEAD' : c.n < BAR.fills ? 'too few' : 'no'; }
export function restCells(all) {
  const rows = all.filter(usable), days = [...new Set(rows.map(r => r.d))].sort(), per = {}; days.forEach((d, i) => per[d] = Math.min(5, Math.floor(i * 6 / days.length)));
  const cells = {}; const cell = (side, band) => cells[side + '|' + band] ||= { side, band, orders: 0, n: 0, w: 0, p: 0, pnl: 0, en: 0, epnl: 0, tk: 0, mn: 0, mpnl: 0, vol: [], day: {}, per: [0, 0, 0, 0, 0, 0], pern: [0, 0, 0, 0, 0, 0] };
  for (const r of rows) for (const o of ordersOf(r)) { const band = bandOf(o.p); if (!band) continue;
    for (const c of [cell(o.side, band), cell(o.side, 'all')]) { c.orders++; c.tk += o.tk;
      if (o.s) { c.n++; c.w += o.win; c.p += o.p; c.pnl += o.pnl; c.day[r.d] = (c.day[r.d] || 0) + o.pnl; c.per[per[r.d]] += o.pnl; c.pern[per[r.d]]++; if (c.vol.length < 20000) c.vol.push(r.vol || 0); } else { c.mn++; c.mpnl += o.pnl; }
      if (o.e) { c.en++; c.epnl += o.pnl; } } }
  const order = ['all', ...BANDS.map(b => b[2])];
  const outCells = Object.values(cells).sort((x, y) => (x.side < y.side ? -1 : x.side > y.side ? 1 : order.indexOf(x.band) - order.indexOf(y.band))).map(c => { const tot = Object.values(c.day), ss = Math.sqrt(tot.reduce((a, v) => a + v * v, 0));
    const v = c.vol.sort((a, b) => a - b); const o = { side: c.side, band: c.band, orders: c.orders, n: c.n, fill: c.orders ? r4(c.n / c.orders) : 0, won: c.n ? r4(c.w / c.n) : null, price: c.n ? r4(c.p / c.n) : null, ev: c.n ? r4(c.pnl / c.n) : null,
      per: c.orders ? r4(c.pnl / c.orders) : null, easy: { n: c.en, fill: c.orders ? r4(c.en / c.orders) : 0, ev: c.en ? r4(c.epnl / c.en) : null }, taker: c.orders ? r4(c.tk / c.orders) : null, missed: c.mn ? r4(c.mpnl / c.mn) : null,
      periods: c.per.map((s, i) => c.pern[i] ? r4(s / c.pern[i]) : 0), up: c.per.filter(s => s > 0).length, t: ss ? +(c.pnl / ss).toFixed(2) : 0, days: tot.length, vol: v.length ? v[Math.floor(v.length / 2)] : null };
    o.status = c.band === 'all' ? 'sum' : judge(o); return o; });
  const leads = outCells.filter(c => c.status === 'LEAD'), c1 = v => (v >= 0 ? '+' : '') + (v * 100).toFixed(1) + '¢';
  const aN = outCells.find(c => c.side === 'no' && c.band === 'all'), aY = outCells.find(c => c.side === 'yes' && c.band === 'all');
  const verdict = !aN || !aY ? 'No lines to test.' : (leads.length
    ? `${leads.length} of 12 price groups passed the bar set before the run (${leads.map(l => `${l.side.toUpperCase()} at ${l.band}: ${c1(l.ev)} a filled contract`).join('; ')}). That is a lead from past prices only: it now has to repeat on new days as a paper test before it means anything.`
    : `No price group passed the bar set before the run. A waiting order made ${c1(aN.ev)} a filled contract on NO and ${c1(aY.ev)} on YES. That is better than paying the ask on the same lines (${c1(aN.taker)} and ${c1(aY.taker)}), but still no profit. The orders nobody filled would have made ${c1(aN.missed)} / ${c1(aY.missed)}: the market mostly sells you the leg when the news has turned against it.`);
  return { from: days[0] || null, to: days[days.length - 1] || null, days: days.length, seen: all.length, lines: rows.length, cells: outCells, leads: leads.map(l => l.side + '|' + l.band), verdict };
}
