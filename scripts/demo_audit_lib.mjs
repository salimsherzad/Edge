// DEMO ACCOUNT AUDIT (v13.16, Dec 24): the robot's demo books against KALSHI'S OWN RECORDS, order by order. Pure functions, no network.
// Why: the box "Where the demo money is" compares one balance read with the robot's own sums, and it kept showing a gap (-$1.83, +$5.55,
// +$10.32). Part of that was timing (the balance is read before the run's new order is sent), part was real, and the books could not say
// which bet. Kalshi keeps two records that can: every FILL (order, market, side, contracts, real price, real fee) and every SETTLEMENT
// (market, result, what it paid). From those two lists alone the account's money is start - cost - fees + payouts. Compared per market with
// what the books wrote, the audit names every bet where the money differs and why (not in our books / filled count / price / fee / result).
// Field names: docs.kalshi.com/api-reference/portfolio/get-fills and get-settlements (read Dec 24).
const r2 = x => +(+x || 0).toFixed(2), r4 = x => +(+x || 0).toFixed(4);
// one fill as Kalshi lists it -> { order, ticker, side, n, px, fee, taker, t }. side = what we hold afterwards ('yes' / 'no'):
// outcome_side when present; else the old pair (buy yes / sell no = yes, buy no / sell yes = no). px = the price of THAT side.
export function fillRow(f) { if (!f) return null; const old = f.side === 'no' ? 'no' : 'yes', sell = f.action === 'sell';
  const side = f.outcome_side === 'yes' || f.outcome_side === 'no' ? f.outcome_side : sell ? (old === 'yes' ? 'no' : 'yes') : old;
  const n = +(f.count_fp ?? f.count) || 0, px = +(side === 'yes' ? f.yes_price_dollars : f.no_price_dollars), ts = +f.ts || 0;
  const t = f.created_time ? Date.parse(f.created_time) : ts ? (ts < 1e12 ? ts * 1000 : ts) : 0;
  return n > 0 && px >= 0 && px <= 1 ? { order: f.order_id || null, ticker: f.ticker || f.market_ticker || '', side, n, px, fee: +f.fee_cost || 0, taker: f.is_taker ? 1 : 0, t: t || 0 } : null; }
// one settlement -> { ticker, result, rev (dollars paid), fee, t }
export function settleRow(s) { if (!s || !s.ticker) return null; const rev = s.revenue_dollars != null && s.revenue_dollars !== '' ? +s.revenue_dollars : s.revenue != null ? +s.revenue / 100 : 0;
  return { ticker: s.ticker, result: s.market_result || '', rev: +rev || 0, fee: +s.fee_cost || 0, t: s.settled_time ? Date.parse(s.settled_time) || 0 : 0 }; }
// what the books say about the BRK demo bets: bets = the robot's lab bets (open + closed). -> { ticker: { pnl, filled, price, ids, done, t, n } }
export function booksBrk(bets, since) { const B = {};
  for (const b of bets || []) { if (!b || b.rule !== 'BRK' || !b.demo || !(b.demo.n > 0) || !(b.t >= since) || !b.ticker) continue;
    const x = (B[b.ticker] ||= { pnl: 0, filled: 0, cost: 0, ids: [], done: 1, t: b.t, n: 0, side: b.side, won: null });
    x.n += b.demo.n; if (b.demo.id) x.ids.push(b.demo.id); if (!b.demoFill) x.done = 0; else { x.pnl = r2(x.pnl + (+b.demoFill.pnl || 0)); x.filled += +b.demoFill.filled || 0; x.cost += (+b.demoFill.filled || 0) * b.price;
      if (b.demoFill.k) { x.k = 1; x.fix = r2((x.fix || 0) + (+b.demoFill.pnl || 0) - (+b.demoFill.shown || 0)); if (b.demoFill.adopted) x.adopted = 1; } } // v13.20: this bet's money was set to Kalshi's own record (tools.demoTrue)
    if (b.won != null) x.won = b.won ? 1 : 0; x.price = b.price; }
  return B; }
// what the books say about the demo combo bets: windows = data/combo15.json windows. -> { market: { pnl, done } }
export function booksCombo(windows) { const C = {};
  for (const w of windows || []) for (const t of (w && w.tickets) || []) { const d = t && t.demo, b = d && d.bet; if (!d || !d.market || !b || !b.quote) continue;
    C[d.market] = { pnl: b.pnl != null ? +b.pnl : 0, done: b.pnl != null ? 1 : 0, filled: b.fill ? +b.fill.n || 0 : 0, price: b.fill ? b.fill.price : b.price, t: w.w || 0, style: t.style }; }
  return C; }
// v13.20: whole markets the robot took into its books from Kalshi's record (robot.json brkDemo.adopt: fills with no bet in the books at all).
export function booksAdopt(brk, adopt) { const out = { ...(brk || {}) };
  for (const [ticker, a] of Object.entries(adopt || {})) if (a && !out[ticker]) out[ticker] = { pnl: r2(a.pnl), filled: +a.n || 0, cost: 0, ids: a.ids || [], done: 1, t: a.t || 0, n: +a.n || 0, side: a.side || null, won: null, price: null, k: 1, fix: r2(a.pnl), adopted: 1 };
  return out; }
// keep what the books said about bets the robot has since trimmed off its lists (mem = { brk, combo } from the last audit file)
export function remember(mem, brk, combo, since, cap = 3000) { const out = { brk: {}, combo: {} };
  for (const [k, src, now] of [['brk', (mem && mem.brk) || {}, brk], ['combo', (mem && mem.combo) || {}, combo]]) {
    const all = { ...Object.fromEntries(Object.entries(src).filter(([, v]) => v && v.done && (v.t || 0) >= since)), ...now };
    for (const [id, v] of Object.entries(all).sort((a, b) => (b[1].t || 0) - (a[1].t || 0)).slice(0, cap)) out[k][id] = v; }
  return out; }
// THE AUDIT. fills / settlements = Kalshi's lists (raw), balance = dollars Kalshi shows now, start = dollars when the test began,
// since = ms, brk = booksBrk (+ remembered), combo = booksCombo (+ remembered). Only records at or after `since` count.
export function audit({ fills, settlements, balance, start, since, brk, combo, now }) { brk = brk || {}; combo = combo || {};
  const M = {}; let nf = 0, feeK = 0, taker = 0;
  for (const raw of fills || []) { const f = fillRow(raw); if (!f || !f.ticker || (f.t && f.t < since)) continue; nf++; feeK += f.fee; taker += f.taker;
    const m = (M[f.ticker] ||= { yes: 0, no: 0, cost: 0, fee: 0, orders: [], t: 0, set: null }); m[f.side] += f.n; m.cost += f.n * f.px; m.fee += f.fee; if (f.order && !m.orders.includes(f.order)) m.orders.push(f.order); if (f.t > m.t) m.t = f.t; }
  for (const raw of settlements || []) { const s = settleRow(raw); if (!s || !M[s.ticker]) continue; const m = M[s.ticker]; m.set = m.set ? { ...m.set, rev: m.set.rev + s.rev, fee: Math.max(m.set.fee, s.fee) } : s; }
  // v13.17 (first live audit, 11:38 UTC Dec 24: 43 of 77 bets 'differ', most by 5-30c): a bet where only the PRICE or the FEE differs (same
  // order, same fill count, same result) is counted apart as 'price' - Kalshi filled it cheaper than the shown ask or charged no fee. The
  // listed rows are the bets where something is really wrong: an order or a fill the books do not have, or a different result.
  const sum = { brk: 0, combo: 0, other: 0 }, bk = { brk: 0, combo: 0 }, diff = { brk: 0, combo: 0, other: 0, price: 0 }, cnt = { match: 0, price: 0, differ: 0, unknown: 0, missing: 0, waiting: 0 }, rows = [];
  let openUsd = 0, openN = 0, settled = 0, expect = +start || 0; const mk = {};
  for (const [ticker, m] of Object.entries(M)) { const pairs = Math.min(m.yes, m.no), held = Math.max(m.yes, m.no) - pairs, side = m.yes >= m.no ? 'yes' : 'no', cls = brk[ticker] ? 'brk' : combo[ticker] ? 'combo' : 'other', b = brk[ticker] || combo[ticker] || null;
    if (!m.set) { const out = m.cost + m.fee - pairs; openUsd += out; openN++; expect -= out; if (b && b.done) { cnt.waiting++; } continue; }
    settled++; const fee = Math.max(m.fee, m.set.fee), k = r2(m.set.rev + pairs - m.cost - fee); expect += m.set.rev + pairs - m.cost - fee; sum[cls] = r2(sum[cls] + k);
    // v13.20: what Kalshi's record says about each settled Bitcoin 15-minute market, for the robot to take into its books (tools.demoTrue)
    if (/^KXBTC15M-/.test(ticker)) mk[ticker] = { cls, side, n: r2(held), ...(pairs > 0 ? { both: 1 } : {}), cost: r4(m.cost), fee: r2(fee), k, orders: m.orders, t: m.set.t || m.t };
    if (cls !== 'other' && !b.done) { cnt.waiting++; continue; } // Kalshi has paid, the books have not graded it yet: next run
    const booked = b ? r2(b.pnl) : 0, d = r2(k - booked); if (cls !== 'other') bk[cls] = r2(bk[cls] + booked);
    if (Math.abs(d) < 0.02) { cnt.match++; continue; }
    diff[cls] = r2(diff[cls] + d);
    const why = []; if (cls === 'other') why.push('not in our books');
    else { if (cls === 'brk' && m.orders.some(o => !b.ids.includes(o))) why.push(b.ids.length ? 'an order our books do not have' : 'our books call this order refused');
      if (Math.abs(held - (b.filled || 0)) >= 0.01) why.push(`filled ${r2(held)}, books ${r2(b.filled || 0)}`);
      const avg = held > 0 ? m.cost / (m.yes + m.no) : null; if (avg != null && b.price != null && Math.abs(avg - b.price) >= 0.005 && Math.abs(held - (b.filled || 0)) < 0.01) why.push(`price ${r4(avg)}, books ${r4(b.price)}`);
      if (cls === 'brk' && b.won != null && held > 0 && (m.set.rev > 0) !== !!b.won) why.push('result differs');
      if (!why.length) why.push(`fee $${r2(fee)}`); }
    if (cls !== 'other' && why.every(w => /^(price|fee) /.test(w))) { cnt.price++; diff.price = r2(diff.price + d); continue; }
    if (cls === 'other') cnt.unknown++; else cnt.differ++;
    rows.push({ t: m.set.t || m.t, ticker, cls, side, n: r2(held), kalshi: k, books: booked, diff: d, why: why.join('; ') }); }
  // bets the books count as filled that Kalshi's fill list does not have at all
  for (const [cls, src] of [['brk', brk], ['combo', combo]]) for (const [ticker, b] of Object.entries(src)) { if (M[ticker] || !b.done) continue; bk[cls] = r2(bk[cls] + (+b.pnl || 0)); if (Math.abs(+b.pnl || 0) < 0.02) continue;
    cnt.missing++; diff[cls] = r2(diff[cls] - b.pnl); rows.push({ t: b.t || 0, ticker, cls, side: b.side || null, n: 0, kalshi: 0, books: r2(b.pnl), diff: r2(-b.pnl), why: 'in our books, not on Kalshi' }); }
  // v13.20: bets whose money in the books now IS Kalshi's record: how many, and how far the shown price + formula fee had been off
  const fx = { n: 0, usd: 0, adopted: 0, adoptedUsd: 0 }; for (const b of Object.values(brk)) if (b && b.k && b.done) { fx.n++; fx.usd = r2(fx.usd + (b.fix || 0)); if (b.adopted) { fx.adopted++; fx.adoptedUsd = r2(fx.adoptedUsd + (b.fix || 0)); } }
  const mkKeep = Object.fromEntries(Object.entries(mk).sort((a, b) => b[1].t - a[1].t).slice(0, 400));
  rows.sort((a, b) => b.t - a.t); const total = r2(diff.brk + diff.combo + diff.other), own = balance != null ? r2(balance - expect) : null;
  return { updated: new Date(now || Date.now()).toISOString(), since: new Date(since).toISOString(), start: r2(start), balance: balance != null ? r2(balance) : null, fills: nf, taker, markets: Object.keys(M).length, settled,
    open: { n: openN, usd: r2(openUsd) }, expect: r2(expect), ownGap: own, kalshi: { brk: sum.brk, combo: sum.combo, other: sum.other, fees: r2(feeK) }, books: bk, diff: { ...diff, total }, counts: cnt, fixed: fx, mk: mkKeep, rows: rows.slice(0, 15), moreRows: Math.max(0, rows.length - 15),
    verdict: !nf ? 'empty' : cnt.differ + cnt.unknown + cnt.missing === 0 ? (own != null && Math.abs(own) >= 0.5 ? 'unlisted' : cnt.price ? 'price' : 'match') : 'differ' }; }
