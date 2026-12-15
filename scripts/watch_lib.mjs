// "Worth a look · buy and hold" (Salim, Dec 14): the rules of the daily stock + coin watch, kept apart from the fetching (scripts/watch.mjs)
// so the selftest can run them on made-up numbers. Facts only: nothing here predicts a price, it only sorts and words what was fetched.

// Big, well-known US-listed companies (fixed list; the robot checks each one's profit itself, a company that lost money is left out).
export const UNIVERSE = ['AAPL', 'MSFT', 'NVDA', 'GOOGL', 'AMZN', 'META', 'TSLA', 'AVGO', 'BRK-B', 'LLY', 'JPM', 'V', 'MA', 'UNH', 'XOM', 'COST', 'WMT', 'HD', 'PG', 'JNJ',
  'ORCL', 'NFLX', 'ABBV', 'BAC', 'KO', 'CRM', 'AMD', 'PEP', 'ADBE', 'TMO', 'MRK', 'CSCO', 'ACN', 'MCD', 'ABT', 'LIN', 'DIS', 'INTC', 'QCOM', 'TXN',
  'NKE', 'PFE', 'UPS', 'SBUX', 'BA', 'PYPL', 'AMAT', 'MU', 'LRCX', 'ASML', 'TSM', 'NVO', 'SHOP', 'UBER', 'ABNB', 'COIN', 'PLTR', 'NOW', 'INTU', 'ISRG',
  'BKNG', 'CMG', 'LULU', 'TGT', 'CVS', 'ELV', 'PANW', 'CRWD', 'CVX', 'GS', 'AXP', 'CAT', 'IBM', 'VZ', 'T'];
export const BIG_COINS = ['BTC', 'ETH', 'SOL', 'XRP', 'ADA', 'DOGE', 'LINK', 'AVAX', 'LTC'];
export const RULE = { drop: 25, show: 6, ipoAhead: 14, ipoBack: 10, coinKeep: 14, newsDays: 7 };

const r1 = x => Math.round(x * 10) / 10;
export const pct = (now, then) => (now > 0 && then > 0) ? r1((now / then - 1) * 100) : null;
export const money = n => { const a = Math.abs(n), s = n < 0 ? '-' : ''; return a >= 1e12 ? s + '$' + (a / 1e12).toFixed(2) + ' trillion' : a >= 1e9 ? s + '$' + (a / 1e9).toFixed(1) + ' billion' : a >= 1e6 ? s + '$' + Math.round(a / 1e6) + ' million' : s + '$' + Math.round(a); };

// Daily closes (oldest first) -> the facts shown for one stock or coin. Needs ~1 year of closes for the stock rule (200+ days).
export function priceFacts(closes, highs) {
  const c = (closes || []).filter(x => x > 0); if (c.length < 60) return null;
  const yr = c.slice(-252), hy = (highs || []).filter(x => x > 0).slice(-252), px = c.at(-1);
  const high = Math.max(...yr, ...(hy.length ? hy : [0])), low = Math.min(...yr), avg200 = c.length >= 200 ? c.slice(-200).reduce((a, b) => a + b, 0) / 200 : null;
  return { px, high, low, drop: r1((1 - px / high) * 100), offLow: r1((px / low - 1) * 100), m1: c.length > 21 ? pct(px, c.at(-22)) : null, m3: c.length > 63 ? pct(px, c.at(-64)) : null, above200: avg200 ? px >= avg200 : null, days: yr.length };
}

// The risk said in one plain line, built only from the numbers.
export function stockRisk(f) {
  const bits = [];
  if (f.above200 === false) bits.push('still in a downtrend (price is under its 200-day average)');
  if (f.m1 != null && f.m1 <= -8) bits.push(`fell another ${Math.abs(f.m1)}% in the last month`);
  if (f.offLow <= 3) bits.push('sitting at its lowest price of the year');
  if (!bits.length) bits.push(f.offLow >= 15 ? `already up ${f.offLow}% from its low, so part of the bounce is gone` : 'no sign yet that the fall is over');
  return 'Risk: ' + bits.join('; ') + '. A stock that is down can keep going down.';
}

// rows: [{ sym, name, f: priceFacts, profit (last 12 months, $), profitAt }] -> the ones the rule keeps, biggest drop first.
export function pickStocks(rows, rule = RULE) {
  return (rows || []).filter(r => r && r.f && r.f.days >= 200 && r.profit > 0 && r.f.drop >= rule.drop).sort((a, b) => b.f.drop - a.f.drop).slice(0, rule.show)
    .map(r => ({ sym: r.sym, name: r.name, px: +r.f.px.toFixed(2), high: +r.f.high.toFixed(2), drop: r.f.drop, offLow: r.f.offLow, m1: r.f.m1, above200: r.f.above200, profit: r.profit, profitAt: r.profitAt || null,
      fact: `${r.name} (${r.sym}) is $${r.f.px.toFixed(2)}, ${r.f.drop}% below its 1-year high of $${r.f.high.toFixed(2)}. It earned ${money(r.profit)} profit in its last 12 reported months.`, risk: stockRisk(r.f) }));
}

// Nasdaq IPO calendar rows -> coming up (next 14 days) and just listed (last 10 days). today = 'YYYY-MM-DD'.
const usDate = s => { const m = String(s || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); return m ? `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}` : null; };
const dayDiff = (a, b) => Math.round((Date.parse(a + 'T12:00:00Z') - Date.parse(b + 'T12:00:00Z')) / 86400e3);
export const isShell = r => /acquisition|\bspac\b|blank.?check/i.test(r.companyName || '') || (/U$/.test(r.proposedTickerSymbol || '') && +r.proposedSharePrice === 10);
export function ipoRows(upcoming, priced, today, rule = RULE) {
  const seen = new Set(), mk = (r, date, kind) => {
    const shell = isShell(r), raise = +String(r.dollarValueOfSharesOffered || '').replace(/[^0-9.]/g, '') || null, price = String(r.proposedSharePrice || '').trim() || null;
    return { kind, sym: r.proposedTickerSymbol || null, name: r.companyName || '?', date, exch: r.proposedExchange || null, price, raise, shell,
      fact: kind === 'coming' ? `${r.companyName} (${r.proposedTickerSymbol || 'no ticker yet'}) is due to start trading around ${date}${r.proposedExchange ? ' on ' + r.proposedExchange : ''}${price ? ', planned price $' + price : ''}${raise ? ', raising ' + money(raise) : ''}.`
        : `${r.companyName} (${r.proposedTickerSymbol || '?'}) started trading on ${date}${price ? ' at $' + price : ''}${raise ? ', raised ' + money(raise) : ''}.`,
      risk: shell ? 'Risk: this is a blank-check shell (SPAC). It has no business yet, only cash looking for a company to buy. Most of these go nowhere.'
        : raise && raise < 25e6 ? 'Risk: a very small listing. Tiny new stocks jump and crash easily and are hard to sell.' : 'Risk: a new stock has no price history, and many fall below their first price in the first months.' };
  };
  const out = [];
  for (const r of upcoming || []) { const d = usDate(r.expectedPriceDate); if (!d) continue; const k = dayDiff(d, today), id = r.dealID || r.companyName; if (k < 0 || k > rule.ipoAhead || seen.has(id)) continue; seen.add(id); out.push(mk(r, d, 'coming')); }
  for (const r of priced || []) { const d = usDate(r.pricedDate); if (!d) continue; const k = dayDiff(today, d), id = r.dealID || r.companyName; if (k < 0 || k > rule.ipoBack || seen.has(id)) continue; seen.add(id); out.push(mk(r, d, 'listed')); }
  return out.sort((a, b) => (a.shell - b.shell) || (a.kind === b.kind ? (a.kind === 'coming' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)) : a.kind === 'coming' ? -1 : 1));
}

// Coinbase's public product list today vs the list the robot saved before -> coins that are new on Coinbase.
// Returns { fresh: [ids], known: [ids to save], reset } ; a bad or first list never produces "new" coins.
export function diffCoins(products, known) {
  const ids = [...new Set((products || []).filter(p => p && p.quote_currency === 'USD' && p.status === 'online' && !p.trading_disabled && !p.fx_stablecoin).map(p => p.base_currency))].sort();
  if (ids.length < 100) return { fresh: [], known: known || [], reset: false, bad: true };
  if (!known || known.length < 100) return { fresh: [], known: ids, reset: true };
  const K = new Set(known), fresh = ids.filter(x => !K.has(x));
  if (fresh.length > 25) return { fresh: [], known: ids, reset: true }; // a jump that big is a list change, not 25 listings in one day
  return { fresh, known: [...new Set([...known, ...ids])].sort(), reset: false };
}

// Headlines about shares moving onto the blockchain.
export const TOKEN_RX = /tokeni[sz]ed\s+(us\s+|u\.s\.\s+)?(stock|share|equit|securit|etf|fund)|tokeni[sz](e|ing|ation of)\s+(its\s+|their\s+|us\s+)?(stock|share|equit)|stock tokens?\b|xstocks|on-?chain\s+(stock|equit|share)|(stock|share|equit)\w*\s+on[- ](the\s+)?(block)?chain/i;
export function tokenNews(items, now, rule = RULE) {
  const seen = new Set(), out = [];
  for (const x of (items || []).filter(x => x && x.title && TOKEN_RX.test(x.title) && now - x.t < rule.newsDays * 86400e3 && x.t <= now + 3600e3).sort((a, b) => b.t - a.t)) {
    const k = x.title.toLowerCase().replace(/\s+-\s+[^-]+$/, '').replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 50); if (seen.has(k)) continue; seen.add(k); out.push({ t: x.t, src: x.src, title: x.title.slice(0, 160), link: x.link });
  }
  return out.slice(0, 5);
}

// The honest record: every idea ever shown, its price that day, its price now, next to a plain yardstick bought the same day
// (the S&P 500 fund SPY for stocks and new listings, Bitcoin for coins).
export function gradeLedger(ledger, price, today) {
  const L = (ledger || []).map(x => ({ ...x }));
  for (const x of L) { const p = price(x); if (p && p.px > 0) { x.px = p.px; x.at = today; x.chg = pct(p.px, x.px0); if (p.bench > 0 && x.bench0 > 0) { x.bench = p.bench; x.benchChg = pct(p.bench, x.bench0); } } }
  const rec = {};
  for (const kind of ['stock', 'coin', 'ipo']) {
    const R = L.filter(x => x.kind === kind && x.chg != null && x.first < today); if (!R.length) continue;
    const B = R.filter(x => x.benchChg != null), avg = a => r1(a.reduce((s, v) => s + v, 0) / a.length);
    rec[kind] = { n: R.length, avg: avg(R.map(x => x.chg)), up: R.filter(x => x.chg > 0).length, bench: B.length ? avg(B.map(x => x.benchChg)) : null, ahead: B.filter(x => x.chg > x.benchChg).length, benchN: B.length, since: R.map(x => x.first).sort()[0] };
  }
  return { ledger: L, record: rec };
}
export function addIdea(ledger, idea) { // one row per idea, first showing wins (the price is never re-set to a better one)
  if (!idea || !(idea.px0 > 0) || ledger.some(x => x.id === idea.id)) return false; ledger.push(idea); return true;
}
