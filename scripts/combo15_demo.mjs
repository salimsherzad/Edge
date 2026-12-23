// 15-MINUTE COMBOS ON THE KALSHI DEMO EXCHANGE - step 1: ASK FOR THE PRICE (v13.09, Dec 23; Salim: "try the combos on the demo").
// A combo is not bought from a public price list: you build the combo market, ask for a quote (RFQ) and market makers answer with a price.
// This module does exactly that on the DEMO exchange, for the paper tickets of scripts/combo15.mjs, and writes down what came back:
//   1. POST /multivariate_event_collections/KXMVECROSSCATEGORY-R  -> the combo's own market (also shows its public bid / ask, if any)
//   2. POST /communications/rfqs  ($3 of demo money wanted)        -> a quote request
//   3. a few seconds later GET /communications/quotes              -> the makers' prices, if any maker answered
//   4. DELETE the request again.
// It does NOT accept a quote yet (no bet is placed here): the first real answers decide how the accept step is built. Checked Dec 23:
// the demo exchange lists the same 28 fifteen-minute markets and the combo collections, but most of its books are empty and no collection
// shows an active market maker, so "no quote" is the likely answer; then the demo cannot fill combos at all and we say so.
// DEMO HOST ONLY (constant below). Needs the demo keys the server already has; without them it does nothing.
import crypto from 'node:crypto';
const DEMO = 'https://external-api.demo.kalshi.co', BASE = '/trade-api/v2', COLLECTION = 'KXMVECROSSCATEGORY-R', ASK_USD = '3.00';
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
  const r = await fetch(DEMO + BASE + path, { method, headers: { 'KALSHI-ACCESS-KEY': id, 'KALSHI-ACCESS-TIMESTAMP': ts, 'KALSHI-ACCESS-SIGNATURE': sig, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  let j = {}; try { j = await r.json(); } catch (e) { } return { ok: r.ok, status: r.status, j }; }
const errOf = x => (x.status + ' ' + JSON.stringify(x.j && (x.j.error || x.j)).slice(0, 140));
export const haveKeys = () => !!(process.env.KALSHI_DEMO_KEY_ID && process.env.KALSHI_DEMO_PRIVATE_KEY);
// the request body for one ticket: legs = [[series, side, ask]], tick = { series: market ticker }, ev = { series: event ticker }
export const comboBody = (t, tick, ev) => ({ selected_markets: t.legs.map(([s, side]) => ({ market_ticker: tick[s], event_ticker: ev[s], side })), with_market_payload: true });
// Ask the demo exchange for a price on each ticket (at most 3). Fills t.demo for each; never throws.
export async function askQuotes(tickets, tick, ev) { if (!haveKeys()) return 0; const asked = [];
  for (const t of tickets.slice(0, 3)) { const D = (t.demo = { at: new Date().toISOString() });
    try { if (t.legs.some(([s]) => !tick[s] || !ev[s])) { D.err = 'a leg has no ticker'; continue; }
      const c = await req('POST', '/multivariate_event_collections/' + COLLECTION, comboBody(t, tick, ev)); if (!c.ok) { D.err = 'combo market refused: ' + errOf(c); continue; }
      D.market = c.j.market_ticker; const m = c.j.market || {}; D.book = [m.yes_bid_dollars ?? null, m.yes_ask_dollars ?? null];
      const q = await req('POST', '/communications/rfqs', { market_ticker: D.market, target_cost_dollars: ASK_USD, rest_remainder: false, replace_existing: true }); if (!q.ok) { D.err = 'quote request refused: ' + errOf(q); continue; }
      D.rfq = q.j.id; asked.push(D); } catch (e) { D.err = 'error: ' + String(e.message).slice(0, 100); } }
  if (asked.length) await sleep(7000); // makers get a few seconds to answer
  for (const D of asked) { try { const g = await req('GET', '/communications/quotes?rfq_id=' + encodeURIComponent(D.rfq) + '&rfq_user_filter=self&limit=20');
      if (!g.ok) D.err = 'quotes read refused: ' + errOf(g); else D.quotes = (g.j.quotes || []).slice(0, 5).map(x => ({ yes_bid: x.yes_bid_dollars ?? null, no_bid: x.no_bid_dollars ?? null, n: x.contracts_fp ?? null, status: x.status }));
      const d = await req('DELETE', '/communications/rfqs/' + D.rfq); D.closed = d.ok ? 1 : 0; } catch (e) { D.err = 'error: ' + String(e.message).slice(0, 100); } }
  return asked.length; }
// To BUY the combo (YES) from a maker we take the maker's NO bid: our price = 1 - no_bid. Best = the lowest such price among open quotes.
export function bestBuy(quotes) { const p = (quotes || []).map(q => +q.no_bid).filter(x => x > 0 && x < 1).map(x => +(1 - x).toFixed(4)); return p.length ? Math.min(...p) : null; }
