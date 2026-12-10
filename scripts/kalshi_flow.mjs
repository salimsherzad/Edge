// KALSHI BET FLOW (v11.75, Salim Dec 9: "count the UP bets and DOWN bets on Kalshi itself, for 15 min and 1 hour, as a second
// confluence, completely separate from the minutes rule"). Read-only: Kalshi's public trade list says, for every trade, which side
// the taker bought (YES = UP, NO = DOWN), how many contracts and at what price. This module adds them up live:
//  - 15 min: the open KXBTC15M window, per minute (contracts and dollars on each side).
//  - 1 hour: the KXBTCD rung nearest the app's 1-hour line (average of the last 1-min Coinbase candle before the hour), per 5 minutes.
// Every contract pays $1 to its winner, so "contracts bought" = what Kalshi's sellers must pay out if that side wins.
// It snapshots the counts at 6:00 left (15 min) and at 15:00 / 10:00 left (1 hour) with Kalshi's ask, and grades them at the close,
// so the forward test builds itself (hist15 / hist1). No orders, no keys. Used by server/run.mjs, published to data/kalshi_flow.json
// on the 'live' branch for the app.
const API = 'https://api.elections.kalshi.com/trade-api/v2';
const sleep = ms => new Promise(r => setTimeout(r, ms));
// v11.88 (Dec 10): every request times out after 10 s. A fetch with no timeout hung at 3:00:39 AM ET and froze the feed (app stuck on 'closed').
async function gj(u) { for (let a = 0; a < 4; a++) { try { const r = await fetch(u, { signal: AbortSignal.timeout(10000) }); if (r.ok) return await r.json(); if (r.status === 404) return null; } catch (e) { } await sleep(600 * (a + 1)); } return null; }
const r2 = v => +(+v).toFixed(2);

export function createFlow(prev) {
  const S = Object.assign({ m15: null, h1: null, hist15: [], hist1: [] }, prev || {});
  const seen15 = new Set(), seen1 = new Set(); let lastMk = 0, lastH = 0, dirty = true;
  // pull every new trade of one ticker since `since` (newest first, paginated), add to buckets; returns the newest trade time
  async function pull(ticker, since, until, seen, add) { let c = '', newest = since;
    for (let p = 0; p < 60; p++) { const j = await gj(`${API}/markets/trades?ticker=${ticker}&min_ts=${Math.floor(since)}&max_ts=${Math.ceil(until)}&limit=1000${c ? '&cursor=' + c : ''}`); if (!j) break;
      for (const x of j.trades || []) { if (seen.has(x.trade_id)) continue; seen.add(x.trade_id); const t = Date.parse(x.created_time) / 1000; newest = Math.max(newest, t);
        add(t, x.taker_side === 'yes' ? 1 : -1, +x.count_fp || 0, +x.yes_price_dollars || 0); }
      c = j.cursor; if (!c || !(j.trades || []).length) break; await sleep(80); }
    return newest; }
  const tot = B => B.reduce((a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2], a[3] + b[3]], [0, 0, 0, 0]).map(r2);
  const addTo = (B, i, side, q, yp) => { if (i < 0 || i >= B.length) return; if (side > 0) { B[i][0] += q; B[i][2] += q * yp; } else { B[i][1] += q; B[i][3] += q * (1 - yp); } };
  const askOf = m => ({ yes: m.yes_ask_dollars != null ? +m.yes_ask_dollars : null, no: m.no_ask_dollars != null ? +m.no_ask_dollars : (m.yes_bid_dollars != null ? r2(1 - m.yes_bid_dollars) : null) });
  const snap = (B, upto, ask, el) => { const T = tot(B.slice(0, upto)); return { el: Math.round(el), Y: T[0], N: T[1], Yd: T[2], Nd: T[3], more: T[0] >= T[1] ? 1 : -1, moreD: T[2] >= T[3] ? 1 : -1, yes: ask.yes, no: ask.no }; };

  async function tick15(now) {
    let M = S.m15;
    if (!M || now >= M.close || now - lastMk > 60) { lastMk = now;
      const j = await gj(`${API}/markets?series_ticker=KXBTC15M&status=open&limit=5`); const m = ((j && j.markets) || []).filter(x => Date.parse(x.close_time) / 1000 > now).sort((a, b) => Date.parse(a.close_time) - Date.parse(b.close_time))[0];
      if (!m) return;
      if (!M || M.ticker !== m.ticker) { if (M && (M.snap || M.snap4 || M.snap3)) { S.hist15.push({ ticker: M.ticker, open: M.open, strike: M.strike, snap: M.snap || null, snap4: M.snap4 || null, snap3: M.snap3 || null, res: null }); S.hist15 = S.hist15.slice(-400); }
        seen15.clear(); M = S.m15 = { ticker: m.ticker, open: Date.parse(m.open_time) / 1000, close: Date.parse(m.close_time) / 1000, strike: +m.floor_strike || null, B: Array.from({ length: 15 }, () => [0, 0, 0, 0]), last: Date.parse(m.open_time) / 1000 - 1 }; }
      M.ask = askOf(m); }
    M.last = await pull(M.ticker, M.last - 2, now + 5, seen15, (t, s, q, yp) => addTo(M.B, Math.floor((t - M.open) / 60), s, q, yp));
    M.tot = tot(M.B); M.B = M.B.map(b => b.map(r2)); const el = now - M.open; if (!M.snap && el >= 540 && el < 660) M.snap = snap(M.B, 9, M.ask || {}, el); if (!M.snap4 && el >= 660 && el < 740) M.snap4 = snap(M.B, 9, M.ask || {}, el); if (!M.snap3 && el >= 720 && el < 800) M.snap3 = snap(M.B, 9, M.ask || {}, el); /* v11.81: 4:00 and 3:00-left calls */ M.updated = new Date(now * 1000).toISOString(); dirty = true; }

  async function tick1(now) {
    const h0 = Math.floor(now / 3600) * 3600; let H = S.h1;
    if (!H || H.open !== h0) { if (H && (H.snap15 || H.snap10 || H.snap6)) { S.hist1.push({ event: H.event, ticker: H.ticker, open: H.open, strike: H.strike, line: H.line, snap15: H.snap15 || null, snap10: H.snap10 || null, snap6: H.snap6 || null, res: null }); S.hist1 = S.hist1.slice(-300); }
      const cb = await gj(`https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=60&start=${new Date((h0 - 120) * 1000).toISOString()}&end=${new Date((h0 + 60) * 1000).toISOString()}`);
      const pv = (cb || []).find(r => r[0] === h0 - 60), f0 = (cb || []).find(r => r[0] === h0); const line = pv ? (pv[1] + pv[2] + pv[3] + pv[4]) / 4 : f0 ? f0[3] : null; if (line == null) return;
      const j = await gj(`${API}/markets?series_ticker=KXBTCD&status=open&limit=400`); const ms = ((j && j.markets) || []).filter(m => Date.parse(m.close_time) / 1000 === h0 + 3600 && m.floor_strike != null);
      const rung = ms.sort((a, b) => Math.abs(a.floor_strike - line) - Math.abs(b.floor_strike - line))[0]; if (!rung) return;
      seen1.clear(); H = S.h1 = { event: rung.event_ticker, ticker: rung.ticker, open: h0, close: h0 + 3600, strike: +rung.floor_strike, line: r2(line), B: Array.from({ length: 12 }, () => [0, 0, 0, 0]), last: h0 - 1, ask: askOf(rung) }; lastH = now; }
    if (now - lastH > 30) { lastH = now; const j = await gj(`${API}/markets/${H.ticker}`); if (j && j.market) H.ask = askOf(j.market); }
    H.last = await pull(H.ticker, H.last - 2, now + 5, seen1, (t, s, q, yp) => addTo(H.B, Math.floor((t - H.open) / 300), s, q, yp));
    H.tot = tot(H.B); H.B = H.B.map(b => b.map(r2)); const el = now - H.open;
    if (!H.snap15 && el >= 2700 && el < 2820) H.snap15 = snap(H.B, 9, H.ask || {}, el); if (!H.snap10 && el >= 3000 && el < 3120) H.snap10 = snap(H.B, 10, H.ask || {}, el); if (!H.snap6 && el >= 3240 && el < 3330) H.snap6 = snap(H.B, 10, H.ask || {}, el); /* v11.82: 6:00-left call */
    H.updated = new Date(now * 1000).toISOString(); dirty = true; }

  async function grade(now) { // fill results of finished windows/hours (one lookup per tick)
    const x = S.hist15.find(h => h.res == null && now > h.open + 900 + 120) || S.hist1.find(h => h.res == null && now > h.open + 3600 + 180); if (!x) return;
    const j = await gj(`${API}/markets/${x.ticker}`); const r = j && j.market && j.market.result; if (r === 'yes' || r === 'no') { x.res = r === 'yes' ? 1 : -1; dirty = true; } else if (now > x.open + 7200 + 3600) x.res = 0; }

  return {
    async tick() { const now = Date.now() / 1000; try { await tick15(now); } catch (e) { } try { await tick1(now); } catch (e) { } try { await grade(now); } catch (e) { } },
    state: () => ({ updated: new Date().toISOString(), m15: S.m15, h1: S.h1, hist15: S.hist15, hist1: S.hist1 }),
    get dirty() { return dirty; }, clean() { dirty = false; } };
}
