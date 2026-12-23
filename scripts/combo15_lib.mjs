// 15-MINUTE COMBO BETTOR - rules (v13.07, Dec 23; Salim live: "every 15-minute window bet combos, 5 to 20 legs, 3 to 5 tickets, from all the
// categories: crypto, treasuries, FX, commodities. Most of them follow each other; one arrow, many targets").
// Pure functions (selftest runs them). The runner is scripts/combo15.mjs. PAPER ONLY: nothing here places an order.
//
// What Kalshi offers (checked Dec 23, public API): 28 fifteen-minute "up or down from the start of the window" markets can be legs of a combo
// (collection KXMVECROSSCATEGORY, 2+ legs, every leg must win; KXMVECROSSCATEGORY-1MISS: 3-20 legs, one leg may miss).
// A combo has NO public price: Kalshi's market makers quote it on request (RFQ). So this paper test cannot know the real cost. It records
// every ticket and grades it, and shows the result under TWO prices that fence the real one in:
//   cheap price = the legs' prices multiplied (what it would cost if the legs had nothing to do with each other: the LOWEST a quote can sensibly be)
//   dear price  = the price of the least likely leg (what it would cost if all legs moved as one: the HIGHEST it can sensibly be)
// Legs that follow each other (Salim's point) win together more often than the cheap price says; that is exactly why a market maker charges
// more than the cheap price. The honest numbers are therefore: how often each ticket style wins, and the price it would have to cost to break
// even. Real quotes from the demo exchange are the next step.
export const GROUPS = {
  crypto: { name: 'Crypto', lead: 'KXBTC15M', legs: ['KXBTC15M', 'KXETH15M', 'KXSOL15M', 'KXXRP15M', 'KXDOGE15M', 'KXBNB15M', 'KXHYPE15M', 'KXZEC15M', 'KXNEAR15M'] },
  rates: { name: 'Treasuries', lead: 'KX10YRRATE15M', legs: ['KX2YRRATE15M', 'KX5YRRATE15M', 'KX10YRRATE15M', 'KX30YRRATE15M'] },
  // Dec 23, before any ticket was graded: oil and gas do NOT follow gold (52 / 51 / 51% of 1,814 past windows = no link; silver 83%, platinum 75%,
  // palladium 74%, copper 72% do; research/kalshi_lab/combo15_follow.mjs), so energy is its own group with oil (WTI) as its leader.
  metals: { name: 'Metals', lead: 'KXGOLD15M', legs: ['KXGOLD15M', 'KXSILVER15M', 'KXPLATINUM15M', 'KXPALLADIUM15M', 'KXCOPPER15M'] },
  energy: { name: 'Energy', lead: 'KXWTI15M', legs: ['KXWTI15M', 'KXBRENT15M', 'KXNATGAS15M'] },
  // currencies are read as "the dollar goes up": EURUSD / GBPUSD / AUDUSD going UP means the dollar goes DOWN, so their side is flipped (inv)
  fx: { name: 'Currencies (dollar)', lead: 'KXEURUSD15M', legs: ['KXEURUSD15M', 'KXGBPUSD15M', 'KXAUDUSD15M', 'KXUSDJPY15M', 'KXUSDCAD15M', 'KXUSDMXN15M'], inv: ['KXEURUSD15M', 'KXGBPUSD15M', 'KXAUDUSD15M'] },
  index: { name: 'Stock index', lead: 'KXINX15M', legs: ['KXINX15M'] } };
export const SERIES = Object.values(GROUPS).flatMap(g => g.legs);
export const groupOf = s => Object.keys(GROUPS).find(k => GROUPS[k].legs.includes(s));
// FIXED on Dec 23 before any ticket was graded. A change = a new style id with its record from zero.
export const RULE = { minuteFrom: 4, minuteTo: 7, minAsk: 0.55, maxAsk: 0.93, maxSpread: 0.06, stake: 0.05, start: 100, fee: 0.07 };
export const STYLES = { FAV: 'Strongest favorites, any market', CRYPTO: 'Coins on Bitcoin\'s side', MACRO: 'Treasuries, metals, energy, currencies on their leader\'s side', MIX: 'Coins + the rest together',
  // v13.11 (Dec 23, Salim: "any number of styles and legs"): three SHORT styles, fixed before the past test (research/kalshi_lab/combo15_past.mjs) was run.
  // New ids = their records start from zero; the four styles above are unchanged. They are added AFTER the old four, so the demo bets (first 3 tickets) stay the same.
  TOP5: 'The 5 strongest favorites', TOP8: 'The 8 strongest favorites', RATES: 'Treasuries only, on the 10-year\'s side (3-4 legs)' };
const r4 = x => +x.toFixed(4);

// one market from Kalshi -> a leg candidate: the side the price favors, what that side costs, and whether it may be used
export function legOf(series, m) { const ya = +m.yes_ask_dollars, yb = +m.yes_bid_dollars; if (!(ya > 0 && ya < 1 && yb > 0 && yb <= ya)) return null; // needs a real two-sided price
  const mid = (ya + yb) / 2, side = mid >= 0.5 ? 'yes' : 'no', ask = side === 'yes' ? ya : r4(1 - yb), spread = r4(ya - yb);
  return { s: series, t: m.ticker, ev: m.event_ticker || null, side, ask: r4(ask), spread, ok: ask >= RULE.minAsk && ask <= RULE.maxAsk && spread <= RULE.maxSpread }; }
// the direction a leg stands for inside its group (+1 / -1): for currencies +1 = the dollar goes up
export const dirOf = L => { const g = GROUPS[groupOf(L.s)], d = L.side === 'yes' ? 1 : -1; return g && g.inv && g.inv.includes(L.s) ? -d : d; };

// Build the window's tickets from the snapshot (list of legs from legOf). Each ticket: { style, legs: [[series, side, ask]], cheap, dear }.
export function buildTickets(legs) { const ok = legs.filter(l => l && l.ok), by = Object.fromEntries(legs.filter(Boolean).map(l => [l.s, l])), out = [];
  const follow = gk => { const g = GROUPS[gk], lead = by[g.lead]; if (!lead) return []; const d = dirOf(lead); return ok.filter(l => groupOf(l.s) === gk && dirOf(l) === d).sort((a, b) => b.ask - a.ask); };
  const mk = (style, ls, lo, hi) => { ls = ls.slice(0, hi); if (ls.length < lo) return; const cheap = ls.reduce((p, l) => p * l.ask, 1), dear = Math.min(...ls.map(l => l.ask));
    out.push({ style, n: ls.length, legs: ls.map(l => [l.s, l.side, l.ask]), cheap: r4(cheap), dear: r4(dear) }); };
  mk('FAV', ok.slice().sort((a, b) => b.ask - a.ask || (a.s < b.s ? -1 : 1)), 5, 12);
  const cr = follow('crypto'), mac = [...follow('rates'), ...follow('metals'), ...follow('energy'), ...follow('fx')].sort((a, b) => b.ask - a.ask || (a.s < b.s ? -1 : 1));
  mk('CRYPTO', cr, 5, 9); mk('MACRO', mac, 5, 15); mk('MIX', [...cr, ...mac].sort((a, b) => b.ask - a.ask || (a.s < b.s ? -1 : 1)), 8, 20);
  { const fav = ok.slice().sort((a, b) => b.ask - a.ask || (a.s < b.s ? -1 : 1)); mk('TOP5', fav, 5, 5); mk('TOP8', fav, 8, 8); mk('RATES', follow('rates'), 3, 4); }
  return out; }

// grade one ticket: res = { series: 'yes' | 'no' }. null = a leg has no result yet. miss = number of losing legs.
export function gradeTicket(t, res) { let miss = 0; for (const [s, side] of t.legs) { const r = res[s]; if (r !== 'yes' && r !== 'no') return null; if (r !== side) miss++; } return { won: miss === 0, miss }; }
// money for one graded ticket at a given price: stake buys stake / price contracts, each pays $1 if the ticket wins; Kalshi's fee formula on top
export function payOf(stake, price, won) { const n = stake / price, fee = RULE.fee * n * price * (1 - price); return +((won ? n : 0) - stake - fee).toFixed(4); }

// add a graded ticket to its style's running record (two paper balances: cheap price and dear price, 5% of each balance a ticket)
export function addResult(tot, t, g) { const S = (tot[t.style] ||= { n: 0, won: 0, miss1: 0, legs: 0, sumCheap: 0, sumDear: 0, balCheap: RULE.start, balDear: RULE.start });
  S.n++; S.won += g.won ? 1 : 0; S.miss1 += g.miss === 1 ? 1 : 0; S.legs += t.n; S.sumCheap = r4(S.sumCheap + t.cheap); S.sumDear = r4(S.sumDear + t.dear);
  S.balCheap = +(S.balCheap + payOf(RULE.stake * S.balCheap, Math.max(0.01, t.cheap), g.won)).toFixed(2); S.balDear = +(S.balDear + payOf(RULE.stake * S.balDear, t.dear, g.won)).toFixed(2); return S; }
// "do they follow each other?": per market, how often its result matched its group leader's (currencies: as the dollar)
export function addFollow(fol, res) { for (const [gk, g] of Object.entries(GROUPS)) { const lr = res[g.lead]; if (lr !== 'yes' && lr !== 'no') continue; const ld = (lr === 'yes' ? 1 : -1) * (g.inv && g.inv.includes(g.lead) ? -1 : 1);
    for (const s of g.legs) { if (s === g.lead) continue; const r = res[s]; if (r !== 'yes' && r !== 'no') continue; const d = (r === 'yes' ? 1 : -1) * (g.inv && g.inv.includes(s) ? -1 : 1), F = (fol[s] ||= [0, 0]); F[0]++; F[1] += d === ld ? 1 : 0; }
    // the whole group moving one way
    const all = g.legs.map(s => res[s]).filter(r => r === 'yes' || r === 'no'); if (all.length >= 3 && all.length === g.legs.length) { const ds = g.legs.map(s => (res[s] === 'yes' ? 1 : -1) * (g.inv && g.inv.includes(s) ? -1 : 1)), F = (fol['all:' + gk] ||= [0, 0]); F[0]++; F[1] += ds.every(d => d === ds[0]) ? 1 : 0; } } return fol; }
// plain summary for the app
export function summary(S) { const rows = Object.keys(STYLES).map(k => { const t = (S.tot || {})[k]; if (!t || !t.n) return { style: k, name: STYLES[k], n: 0 };
    return { style: k, name: STYLES[k], n: t.n, won: t.won, winPct: +(100 * t.won / t.n).toFixed(1), miss1Pct: +(100 * t.miss1 / t.n).toFixed(1), legs: +(t.legs / t.n).toFixed(1), cheap: +(100 * t.sumCheap / t.n).toFixed(1), dear: +(100 * t.sumDear / t.n).toFixed(1), balCheap: t.balCheap, balDear: t.balDear }; });
  const dq = S.demoQ || null;
  const fol = Object.entries(S.follow || {}).map(([k, v]) => ({ k, n: v[0], pct: v[0] ? +(100 * v[1] / v[0]).toFixed(1) : null }));
  return { rows, follow: fol, windows: S.windowsDone || 0, since: S.started || null, demoQ: dq, demoBets: S.demoBets || null }; }
