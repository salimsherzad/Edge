// Past data of one coin's 15-minute Kalshi market for vs_kalshi.mjs (public APIs, no keys). Not committed: about 3 minutes to fetch again.
// Run: node research/kalshi15_own/fetch_coin.mjs ETH <folder> [days=64]
import fs from 'fs';
const COIN = process.argv[2], D = process.argv[3] + '/', DAYS = +(process.argv[4] || 64), API = 'https://api.elections.kalshi.com/trade-api/v2', sleep = ms => new Promise(r => setTimeout(r, ms));
if (!COIN || !process.argv[3]) { console.log('usage: fetch_coin.mjs COIN folder [days]'); process.exit(1); } fs.mkdirSync(D, { recursive: true });
let failed = 0; async function gj(u) { for (let a = 0; a < 7; a++) { try { const r = await fetch(u, { signal: AbortSignal.timeout(30000) }); if (r.ok) return await r.json(); } catch (e) { } await sleep(1500 * (a + 1)); } failed++; return null; }
const since = Math.floor(Date.now() / 1000) - DAYS * 86400, M = []; let cur = '';
for (let p = 0; p < 15; p++) { const j = await gj(`${API}/markets?series_ticker=KX${COIN}15M&status=settled&min_close_ts=${since}&limit=1000${cur ? '&cursor=' + cur : ''}`); if (!j) break; for (const m of j.markets || []) if (m.result === 'yes' || m.result === 'no') M.push({ t: m.ticker, o: m.open_time, c: m.close_time, k: +m.floor_strike, res: m.result }); cur = j.cursor; if (!cur || !(j.markets || []).length) break; await sleep(300); }
M.sort((a, b) => Date.parse(a.o) - Date.parse(b.o)); const C = {};
for (let i = 0; i < M.length; i += 20) { const g = M.slice(i, i + 20), j = await gj(`${API}/markets/candlesticks?market_tickers=${g.map(x => x.t).join(',')}&start_ts=${Math.floor(Date.parse(g[0].o) / 1000)}&end_ts=${Math.floor(Date.parse(g.at(-1).c) / 1000)}&period_interval=1`);
  for (const mk of (j && j.markets) || []) C[mk.market_ticker || mk.ticker] = (mk.candlesticks || []).map(c => [c.end_period_ts, +c.yes_ask.close_dollars || null, +c.yes_bid.close_dollars || null]); await sleep(150); }
const P = new Map(), t1 = Math.floor(Date.parse(M.at(-1).c) / 1000);
for (let s = Math.floor(Date.parse(M[0].o) / 1000) - 7200; s < t1; s += 18000) { const j = await gj(`https://api.exchange.coinbase.com/products/${COIN}-USD/candles?granularity=60&start=${new Date(s * 1000).toISOString()}&end=${new Date(Math.min(t1, s + 18000) * 1000).toISOString()}`); for (const [t, l, h, o, c, v] of j || []) P.set(t, [t, o, h, l, c, v]); await sleep(150); }
fs.writeFileSync(D + 'markets.json', JSON.stringify(M)); fs.writeFileSync(D + 'candles.json', JSON.stringify(C)); fs.writeFileSync(D + 'btc1m.json', JSON.stringify([...P.values()].sort((a, b) => a[0] - b[0])));
console.log(COIN, 'markets', M.length, 'with prices', Object.values(C).filter(x => x.length).length, 'minutes', P.size, 'failed calls', failed);
