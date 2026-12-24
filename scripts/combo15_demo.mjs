// 15-MINUTE COMBOS ON THE KALSHI DEMO EXCHANGE - step 1: ASK FOR THE PRICE (v13.09, Dec 23; Salim: "try the combos on the demo").
// A combo is not bought from a public price list: you build the combo market, ask for a quote (RFQ) and market makers answer with a price.
// This module does exactly that on the DEMO exchange, for the paper tickets of scripts/combo15.mjs, and writes down what came back:
//   1. POST /multivariate_event_collections/KXMVECROSSCATEGORY-R  -> the combo's own market (also shows its public bid / ask, if any)
//   2. POST /communications/rfqs  ($3 of demo money wanted)        -> a quote request
//   3. a few seconds later GET /communications/quotes              -> the makers' prices, if any maker answered
//   4. DELETE the request again.
// v13.10 (Salim, Dec 23: "I want you to do it and try it right now"): the demo DID answer (16:04 UTC: yes bid 45c / no bid 55c on a 9-leg and
// on a 13-leg ticket: the same price for both, so it looks like a demo robot quoting one fixed price, not a real price). So step 2 is on:
//   5. PUT /communications/rfqs/{rfq}/quotes/{quote}/accept { accepted_side: 'no' }  = we take the maker's NO bid, which leaves US holding YES
//      at 1 - no_bid (the maker's two bids add up to at most $1, so they are the maker's own buy prices);
//   6. a few seconds later GET /portfolio/fills for that combo market: what Kalshi says we really hold (side, count, price). ONLY that record is
//      used to grade the bet; if it ever shows the other side, the grade follows the record, not the intention.
// $1 of DEMO money a ticket, at most 3 tickets a window, and no combo bet while the demo balance is under $40 (the BRK demo test shares the
// same $100 and must keep running). The demo's fixed price says nothing about what a combo costs on the real exchange: this rehearses the
// steps, it is not a profit test.
// v13.12 (Dec 23, the team board's books check): the combo bets and the BRK demo test share ONE demo account, and the old guard ("no combo bet
// under $40") let the combos restart every time BRK won the account back over $40. Now the combos have THEIR OWN BUDGET: they may lose at most
// $25 of the demo money in total (BUDGET_USD + their own results - stakes still open); what is left belongs to BRK. The bets go on the three
// styles the past-price test rated best (Treasuries only, coins on Bitcoin's side, the 5 favorites), not on the long tickets. And a bet whose
// fill was not on Kalshi's record 6 s after the accept is looked up again later (lateFill): a late fill is money spent and must be counted.
// DEMO HOST ONLY (constant below). Needs the demo keys the server already has; without them it does nothing.
import crypto from 'node:crypto';
const DEMO = 'https://external-api.demo.kalshi.co', BASE = '/trade-api/v2', COLLECTION = 'KXMVECROSSCATEGORY-R', ASK_USD = '1.00', MIN_BAL_CENTS = 500, SIDE = 'no';
export const BUDGET_USD = 25, DEMO_STYLES = ['RATES', 'CRYPTO', 'TOP5'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
// the same tolerant key reader as the connection check (only the BEGIN..END part, any dash style, one line or many)
export function pem(s) { let t = String(s || '').replace(/\\n/g, '\n').trim();
  { const a = t.search(/[-‐-―−]*\s*BEGIN\s+[A-Z ]*?PRIVATE KEY/), e = t.match(/END\s+[A-Z ]*?PRIVATE KEY\s*[-‐-―−]*/); if (a > 0 || (e && e.index + e[0].length < t.length)) t = t.slice(Math.max(0, a), e ? e.index + e[0].length : undefined); }
  const lab = (t.match(/BEGIN\s+([A-Z ]*?PRIVATE KEY)/) || [])[1];
  const body = t.replace(/[-‐-―−]*\s*(BEGIN|END)\s+[A-Z ]*?PRIVATE KEY\s*[-‐-―−]*/g, '').replace(/[^A-Za-z0-9+/=]/g, ''); const wrap = (body.match(/.{1,64}/g) || []).join('\n');
  for (const L of [lab, 'PRIVATE KEY', 'RSA PRIVATE KEY'].filter(Boolean)) { const k = `-----BEGIN ${L}-----\n${wrap}\n-----END ${L}-----\n`; try { crypto.createPrivateKey(k); return k; } catch (e) { } }
  return t; }
// what is signed: time + method + path WITHOUT the query string
export const signText = (ts, method, path) => ts + method + path.split('?')[0];
let last = 0; async function req(method, path, body) { const id = process.env.KALSHI_DEMO_KEY_ID, key = process.env.KALSHI_DEMO_PRIVATE_KEY; const w = last + 300 - Date.now(); if (w > 0) await sleep(w); last = Date.now();
  const ts = String(Date.now()), sig = crypto.sign('sha256', Buffer.from(signText(ts, method, BASE + path)), { key: pem(key), padding: crypto.constants.RSA_PKCS1_PSS_PADDING, saltLength: crypto.constants.RSA_PSS_SALTLEN_DIGEST }).toString('base64');
  const r = await fetch(DEMO + BASE + path, { method, headers: { 'KALSHI-ACCESS-KEY': id, 'KALSHI-ACCESS-TIMESTAMP': ts, 'KALSHI-ACCESS-SIGNATURE': sig, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(8000) });
  let j = {}; try { j = await r.json(); } catch (e) { } return { ok: r.ok, status: r.status, j }; }
const errOf = x => (x.status + ' ' + JSON.stringify(x.j && (x.j.error || x.j)).slice(0, 140));
export const haveKeys = () => !!(process.env.KALSHI_DEMO_KEY_ID && process.env.KALSHI_DEMO_PRIVATE_KEY);
// v13.16: a READ of the demo account for the audit (scripts/demo_audit.mjs). GET only, demo host only; never throws.
export async function demoGet(path) { try { return await req('GET', path); } catch (e) { return { ok: false, status: 0, j: { error: String(e && e.message || e).slice(0, 100) } }; } }
// the request body for one ticket: legs = [[series, side, ask]], tick = { series: market ticker }, ev = { series: event ticker }
export const comboBody = (t, tick, ev) => ({ selected_markets: t.legs.map(([s, side]) => ({ market_ticker: tick[s], event_ticker: ev[s], side })), with_market_payload: true });
// which tickets go to the demo: the styles of DEMO_STYLES, in that order, at most 3
export const demoPick = tickets => DEMO_STYLES.map(st => (tickets || []).find(t => t && t.style === st)).filter(Boolean).slice(0, 3);
// the combos' own money: budget + settled results - stakes of filled bets still waiting for their result (B = demoBets record)
export const budgetLeft = B => +(BUDGET_USD + (+(B && B.pnl) || 0) - (+(B && B.openUsd) || 0)).toFixed(2);
// read Kalshi's fill record for one combo market again (a fill that arrived after the first look). null = could not read.
export async function lateFill(market) { if (!haveKeys() || !market) return null; try { const f = await req('GET', '/portfolio/fills?ticker=' + encodeURIComponent(market) + '&limit=10'); return f.ok ? sumFills(f.j.fills || []) : null; } catch (e) { return null; } }
// v13.15 (Dec 24, books gap): the result KALSHI gave the combo itself, read from the demo account's own settlement record (then the market).
// Kalshi settles the combo market on its own; our leg-by-leg grading can differ. Returns 'yes' / 'no' / null (not known yet). Never throws.
export async function demoResult(market) { if (!haveKeys() || !market) return null; try { const s = await req('GET', '/portfolio/settlements?ticker=' + encodeURIComponent(market) + '&limit=5'), r = s.ok && (s.j.settlements || []).find(x => x.ticker === market);
    if (r && (r.market_result === 'yes' || r.market_result === 'no')) return r.market_result;
    const m = await req('GET', '/markets/' + encodeURIComponent(market)), res = m.ok && m.j.market && m.j.market.result; return res === 'yes' || res === 'no' ? res : null; } catch (e) { return null; } }
// Ask the demo exchange for a price on each chosen ticket (at most 3) and, when a maker answers and the combo budget allows, take it. Fills t.demo; never throws.
// left = dollars of combo budget left (budgetLeft); each accepted quote uses ASK_USD of it.
export async function askQuotes(tickets, tick, ev, left = BUDGET_USD) { if (!haveKeys()) return 0; const asked = [];
  let bal = null; try { const b = await req('GET', '/portfolio/balance'); if (b.ok) bal = +b.j.balance || 0; } catch (e) { }
  for (const t of demoPick(tickets)) { const D = (t.demo = { at: new Date().toISOString() });
    try { if (t.legs.some(([s]) => !tick[s] || !ev[s])) { D.err = 'a leg has no ticker'; continue; }
      const c = await req('POST', '/multivariate_event_collections/' + COLLECTION, comboBody(t, tick, ev)); if (!c.ok) { D.err = 'combo market refused: ' + errOf(c); continue; }
      D.market = c.j.market_ticker; const m = c.j.market || {}; D.book = [m.yes_bid_dollars ?? null, m.yes_ask_dollars ?? null];
      const q = await req('POST', '/communications/rfqs', { market_ticker: D.market, target_cost_dollars: ASK_USD, rest_remainder: false, replace_existing: true }); if (!q.ok) { D.err = 'quote request refused: ' + errOf(q); continue; }
      D.rfq = q.j.id; asked.push(D); } catch (e) { D.err = 'error: ' + String(e.message).slice(0, 100); } }
  if (asked.length) await sleep(7000); // makers get a few seconds to answer
  for (const D of asked) { try { const g = await req('GET', '/communications/quotes?rfq_id=' + encodeURIComponent(D.rfq) + '&rfq_user_filter=self&limit=20');
      if (!g.ok) D.err = 'quotes read refused: ' + errOf(g); else D.quotes = (g.j.quotes || []).slice(0, 5).map(x => ({ id: x.id, yes_bid: x.yes_bid_dollars ?? null, no_bid: x.no_bid_dollars ?? null, n: x.contracts_fp ?? null, status: x.status }));
      // take the best open quote (highest NO bid = cheapest YES for us)
      const best = pickQuote(D.quotes); D.bal = bal == null ? null : +(bal / 100).toFixed(2);
      if (best && bal != null && bal >= MIN_BAL_CENTS && left >= +ASK_USD) { left -= +ASK_USD; const a = await req('PUT', `/communications/rfqs/${D.rfq}/quotes/${best.id}/accept`, { accepted_side: SIDE }); D.bet = a.ok ? { quote: best.id, side: SIDE, price: +(1 - +best.no_bid).toFixed(4) } : { err: 'accept refused: ' + errOf(a) }; }
      else if (best) D.bet = { err: bal == null ? 'demo balance not readable' : left < +ASK_USD ? 'not bet: the combo budget ($' + BUDGET_USD + ' of the demo money) is used up; the rest is kept for the BRK test' : 'not bet: demo balance under $' + MIN_BAL_CENTS / 100 };
    } catch (e) { D.err = 'error: ' + String(e.message).slice(0, 100); } }
  if (asked.some(D => D.bet && D.bet.quote)) await sleep(6000); // the maker confirms (3 s) and the trade executes (1 s)
  for (const D of asked) { try { if (D.bet && D.bet.quote) { const f = await req('GET', '/portfolio/fills?ticker=' + encodeURIComponent(D.market) + '&limit=10'); if (f.ok) D.bet.fill = sumFills(f.j.fills || []); else D.bet.fillErr = errOf(f); }
      const d = await req('DELETE', '/communications/rfqs/' + D.rfq); D.closed = d.ok ? 1 : 0; } catch (e) { D.err = 'error: ' + String(e.message).slice(0, 100); } }
  return asked.length; }
// the open quote with the highest NO bid (0 = the maker declined that side)
export function pickQuote(quotes) { return (quotes || []).filter(q => q.id && (!q.status || q.status === 'open') && +q.no_bid > 0 && +q.no_bid < 1).sort((a, b) => +b.no_bid - +a.no_bid)[0] || null; }
// what Kalshi's fill record says we hold in that combo market: side, contracts, average price of that side, fees
export function sumFills(fills) { const by = { yes: { n: 0, cost: 0 }, no: { n: 0, cost: 0 } }; let fee = 0;
  for (const f of fills) { const n = +f.count_fp || 0, side = f.side === 'no' ? 'no' : 'yes', px = side === 'yes' ? +f.yes_price_dollars : +f.no_price_dollars, sg = f.action === 'sell' ? -1 : 1; by[side].n += sg * n; by[side].cost += sg * n * (px || 0); fee += +f.fee_cost || 0; }
  const side = by.yes.n >= by.no.n ? 'yes' : 'no', h = by[side]; return h.n > 0 ? { side, n: +h.n.toFixed(2), price: +(h.cost / h.n).toFixed(4), fee: +fee.toFixed(4), fills: fills.length } : { side: null, n: 0, price: null, fee: +fee.toFixed(4), fills: fills.length }; }
// money result of a demo combo bet from the fill record: won = every leg of the ticket won (the combo resolved YES)
export function betPnl(fill, won) { if (!fill || !(fill.n > 0)) return 0; const pays = (fill.side === 'yes') === !!won ? fill.n : 0; return +(pays - fill.n * fill.price - (fill.fee || 0)).toFixed(2); }
// To BUY the combo (YES) from a maker we take the maker's NO bid: our price = 1 - no_bid. Best = the lowest such price among open quotes.
export function bestBuy(quotes) { const p = (quotes || []).map(q => +q.no_bid).filter(x => x > 0 && x < 1).map(x => +(1 - x).toFixed(4)); return p.length ? Math.min(...p) : null; }
