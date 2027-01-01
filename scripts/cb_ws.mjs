// FRESH COINBASE FEED (v13.70, Jan 1, Fable builder, T3): Coinbase's newest Bitcoin trade, pushed to us the moment it happens.
// Why: the lead lab reads Coinbase's price page once a second, and that page is a saved copy (measured Dec 31: every read came from the
// copy, the newest trade on it was 1.25 s old at the median, up to 2.3 s). So part of what the lab calls "the big exchange is ahead of
// Coinbase" may only be Coinbase's own move that the saved copy had not shown yet. This feed is Coinbase's public live stream (no key, no
// account, read only): wss://ws-feed.exchange.coinbase.com, channel 'ticker' (one message per trade) + 'heartbeat' (one a second, so a
// quiet market is never mistaken for a dead line). Measured from here on Jan 1: a trade arrives 12 ms after it happened (median).
// Used ONLY by the true gap check in scripts/lead_lab.mjs (rules in scripts/rest_lab.mjs). It never feeds a signal, a call or an order.
// Safe by design: nothing opens until the first read(); every error is swallowed; a dead line reconnects by itself with longer and
// longer waits (2 s ... 60 s); without a live line read() returns null and the check simply counts nothing (never a guess).
export const CBWS_URL = 'wss://ws-feed.exchange.coinbase.com', CBWS_QUIET = 15; // seconds of silence before the line is reopened
export function createCbFeed(opts = {}) {
  const WS = 'WebSocket' in opts ? opts.WebSocket : globalThis.WebSocket, now = opts.now || (() => Date.now() / 1000), product = opts.product || 'BTC-USD';
  let ws = null, last = null, alive = 0, openedAt = 0, opens = 0, fails = 0, nextTry = 0, msgs = 0, err = '';
  const drop = sock => { if (ws === sock) { ws = null; fails++; nextTry = now() + Math.min(60, 2 * 2 ** Math.min(5, fails - 1)); } try { sock.close(); } catch (e) { } };
  function open() { const t = now(); let sock; opens++; openedAt = t;
    try { sock = new WS(CBWS_URL); } catch (e) { err = String(e && e.message || e).slice(0, 80); fails++; nextTry = t + Math.min(60, 2 * 2 ** Math.min(5, fails - 1)); return; }
    ws = sock;
    sock.onopen = () => { try { sock.send(JSON.stringify({ type: 'subscribe', product_ids: [product], channels: ['ticker', 'heartbeat'] })); alive = now(); } catch (e) { drop(sock); } };
    sock.onmessage = ev => { try { const m = JSON.parse(typeof ev.data === 'string' ? ev.data : String(ev.data)); if (ws !== sock) return; alive = now(); msgs++;
      if (m.type === 'ticker' && m.product_id === product && +m.price > 0) { const tt = Date.parse(m.time) / 1000; last = { p: +m.price, tt: tt > 0 ? tt : alive, at: alive }; fails = 0; }
      else if (m.type === 'error') { err = String(m.message || 'error').slice(0, 80); } } catch (e) { } };
    sock.onerror = e => { err = String(e && (e.message || (e.error && e.error.message)) || 'socket error').slice(0, 80); drop(sock); };
    sock.onclose = () => drop(sock); }
  // Keep the line up: reopen after CBWS_QUIET seconds without any message (or when it never answered), never more often than the wait allows.
  function ensure() { if (!WS) return; const t = now(); if (ws && t - Math.max(alive, openedAt) > CBWS_QUIET) drop(ws); if (!ws && t >= nextTry) open(); }
  return {
    ok: !!WS,
    // Newest trade { p = price, age = seconds since that trade, heard = seconds since the line last spoke } or null when the line is not live.
    // maxQuiet = how long the line may have been silent (the heartbeat speaks every second, so a live line is never silent for long).
    read(maxQuiet = 3) { try { ensure(); } catch (e) { } const t = now(); if (!last || t - alive > maxQuiet) return null; return { p: last.p, age: Math.max(0, t - last.tt), heard: Math.max(0, t - alive) }; },
    status() { const t = now(); return { ok: !!WS, node: typeof process !== 'undefined' ? process.version : null, live: !!last && t - alive <= 3, opens, msgs, heardAgo: alive ? Math.round(t - alive) : null, err: err || null }; },
    close() { const s = ws; ws = null; nextTry = Infinity; if (s) try { s.close(); } catch (e) { } } };
}

// Run by hand: node scripts/cb_ws.mjs [seconds]  (prints how fresh the pushed price is next to the once-a-second page; saves nothing)
if (process.argv[1] && process.argv[1].endsWith('cb_ws.mjs')) { const secs = +(process.argv[2] || 20), F = createCbFeed(), end = Date.now() + secs * 1000, ages = [], lag = []; let same = 0, n = 0;
  while (Date.now() < end) { const t0 = Date.now(); let page = null; try { const r = await fetch('https://api.exchange.coinbase.com/products/BTC-USD/ticker', { signal: AbortSignal.timeout(2500) }); if (r.ok) page = await r.json(); } catch (e) { }
    const f = F.read(); if (f && page && +page.price > 0) { n++; ages.push(f.age); const bp = Math.abs(Math.log(+page.price / f.p)) * 1e4; lag.push(bp); if (bp < 0.05) same++; }
    await new Promise(r => setTimeout(r, Math.max(100, 1000 - (Date.now() - t0)))); }
  const med = a => a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : null;
  console.log(JSON.stringify({ status: F.status(), reads: n, lastTradeAgeMedian: med(ages), pageVsLiveMedian_1in10000: med(lag), pageVsLiveMax_1in10000: lag.length ? Math.max(...lag) : null, pageShowedTheSamePrice: n ? +(same / n).toFixed(3) : null })); F.close(); process.exit(0); }
