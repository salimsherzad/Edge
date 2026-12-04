// KALSHI LAB, step 1: bring the data up to date (no keys; Kalshi + Coinbase public APIs).
// data/markets.json (settled KXBTC15M), data/candles.json (Kalshi 1-min yes ask/bid per market), data/btc1m.json (Coinbase 1-min BTC).
// Starts from the committed snapshot (data/*.json.gz) when present, then only fetches what's new.
import fs from 'fs'; import zlib from 'zlib';
const D = new URL('./data/', import.meta.url).pathname, API = 'https://api.elections.kalshi.com/trade-api/v2';
const load = n => fs.existsSync(D + n) ? JSON.parse(fs.readFileSync(D + n)) : fs.existsSync(D + n + '.gz') ? JSON.parse(zlib.gunzipSync(fs.readFileSync(D + n + '.gz'))) : null;
const sleep = ms => new Promise(z => setTimeout(z, ms));
async function get(url) { for (let a = 0; a < 6; a++) { try { const r = await fetch(url); if (r.ok) return await r.json(); } catch (e) { } await sleep(1000 * (a + 1)); } return null; }
// markets
let M = load('markets.json') || []; const have = new Set(M.map(m => m.t)); const newest = M.length ? Math.max(...M.map(m => Date.parse(m.o))) : Date.parse('2026-08-01');
let cursor = ''; for (let i = 0; i < 100; i++) { const j = await get(`${API}/markets?series_ticker=KXBTC15M&status=settled&limit=1000${cursor ? '&cursor=' + cursor : ''}`); if (!j) break;
  let old = false; for (const m of j.markets) { if (Date.parse(m.open_time) <= newest - 86400e3) old = true; if (!have.has(m.ticker) && (m.result === 'yes' || m.result === 'no')) { have.add(m.ticker); M.push({ t: m.ticker, o: m.open_time, c: m.close_time, k: m.floor_strike, res: m.result, ev: +m.expiration_value }); } }
  cursor = j.cursor; if (!cursor || old) break; }
M.sort((a, b) => Date.parse(a.o) - Date.parse(b.o)); fs.writeFileSync(D + 'markets.json', JSON.stringify(M));
// Kalshi 1-min candles: [end_ts, yes_ask_close, yes_bid_close, yes_ask_low, yes_bid_high]
const C = load('candles.json') || {}; const todo = M.filter(m => !C[m.t]);
for (let i = 0; i < todo.length; i += 20) { const g = todo.slice(i, i + 20), s = Math.floor(Date.parse(g[0].o) / 1000), e = Math.floor(Date.parse(g.at(-1).c) / 1000);
  const j = await get(`${API}/markets/candlesticks?market_tickers=${g.map(x => x.t).join(',')}&start_ts=${s}&end_ts=${e}&period_interval=1`); if (!j) continue;
  for (const mk of j.markets || []) C[mk.market_ticker || mk.ticker] = (mk.candlesticks || []).map(c => [c.end_period_ts, +c.yes_ask.close_dollars || null, +c.yes_bid.close_dollars || null, +c.yes_ask.low_dollars || null, +c.yes_bid.high_dollars || null]);
  await sleep(150); }
fs.writeFileSync(D + 'candles.json', JSON.stringify(C));
// Coinbase 1-min BTC: [t, open, high, low, close, volume]
const B = load('btc1m.json') || []; const bm = new Map(B.map(b => [b[0], b])); const end = Math.floor(Date.now() / 60000) * 60;
for (let t = B.length ? B.at(-1)[0] - 3600 : Date.parse('2026-09-26') / 1000; t < end; t += 300 * 60) { const e = Math.min(end, t + 300 * 60);
  const j = await get(`https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=60&start=${new Date(t * 1000).toISOString()}&end=${new Date(e * 1000).toISOString()}`);
  for (const [ts, lo, hi, op, cl, v] of j || []) bm.set(ts, [ts, op, hi, lo, cl, v]); await sleep(120); }
const BB = [...bm.values()].sort((a, b) => a[0] - b[0]); fs.writeFileSync(D + 'btc1m.json', JSON.stringify(BB));
console.log('markets', M.length, M[0]?.o, '->', M.at(-1)?.o, '| candles', Object.keys(C).length, '| btc 1m', BB.length);
