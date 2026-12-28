// Hourly prices for the Coinbase-premium test (rules: scripts/cb_premium_lib.mjs). Free public data, no key, read only.
//  - Coinbase Exchange candles: BTC-USD (open + close) and USDT-USD (close), 300 hours a request.
//  - Binance spot BTCUSDT closes (data-api.binance.vision, the public market-data host), 1,000 hours a request.
// Saved in data/cb_premium_cache.json.gz (the nightly workflow keeps data/ only): { t0, cb, cbo, bn, ut } = one value per hour from t0, null = no candle.
// Safe refresh: saved hours are never dropped; only the last 3 days on file are asked again (a candle still open is never saved); a failed request
// leaves that source as it was and the script ends with an error AFTER saving what it got (the test still runs on the saved hours).
import fs from 'fs'; import zlib from 'node:zlib'; import { T0, HOUR } from '../../scripts/cb_premium_lib.mjs';
const F = new URL('../../data/cb_premium_cache.json.gz', import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
const S = fs.existsSync(F) ? JSON.parse(zlib.gunzipSync(fs.readFileSync(F))) : { t0: T0, cb: [], cbo: [], bn: [], ut: [] };
const now = Math.floor(Date.now() / 1000), lastDone = Math.floor(now / HOUR) * HOUR - HOUR, N = (lastDone - S.t0) / HOUR + 1;   // lastDone = start of the newest FINISHED hour
for (const k of ['cb', 'cbo', 'bn', 'ut']) while (S[k].length < N) S[k].push(null);
const lastHave = a => { let i = a.length - 1; while (i >= 0 && a[i] == null) i--; return i; };
async function get(url) { for (let k = 0; k < 5; k++) { try { const r = await fetch(url, { headers: { 'User-Agent': 'edge-desk-research' } }); if (r.ok) return await r.json(); } catch (e) { } await sleep(900 * (k + 1)); } return null; }
let bad = 0;
async function coinbase(product, close, open) { let from = Math.max(0, lastHave(close) - 72), got = 0;
  for (; from < N; from += 300) { const a = S.t0 + from * HOUR, b = Math.min(S.t0 + (from + 299) * HOUR, lastDone);
    const j = await get(`https://api.exchange.coinbase.com/products/${product}/candles?granularity=3600&start=${new Date(a * 1000).toISOString()}&end=${new Date(b * 1000).toISOString()}`);
    if (!Array.isArray(j)) { bad++; console.error(product, 'request failed at', new Date(a * 1000).toISOString()); return got; }
    for (const c of j) { const i = (c[0] - S.t0) / HOUR; if (Number.isInteger(i) && i >= 0 && i < N && c[4] > 0) { close[i] = c[4]; if (open) open[i] = c[3]; got++; } } await sleep(130); }
  return got; }
async function binance() { let from = Math.max(0, lastHave(S.bn) - 72), got = 0;
  for (; from < N; from += 1000) { const j = await get(`https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=1h&startTime=${(S.t0 + from * HOUR) * 1000}&limit=1000`);
    if (!Array.isArray(j)) { bad++; console.error('Binance request failed at hour', from); return got; }
    for (const c of j) { const i = (c[0] / 1000 - S.t0) / HOUR; if (Number.isInteger(i) && i >= 0 && i < N && +c[4] > 0) { S.bn[i] = +c[4]; got++; } } await sleep(120); }
  return got; }
const g = [await coinbase('BTC-USD', S.cb, S.cbo), await coinbase('USDT-USD', S.ut, null), await binance()];
fs.writeFileSync(F, zlib.gzipSync(JSON.stringify(S)));
const miss = k => S[k].filter(v => v == null).length, stale = ['cb', 'bn', 'ut'].filter(k => N - 1 - lastHave(S[k]) > 48);
console.log('hours', N, new Date(S.t0 * 1000).toISOString().slice(0, 10), '->', new Date(lastDone * 1000).toISOString().slice(0, 16), '| candles read: Coinbase BTC', g[0], 'USDT', g[1], 'Binance', g[2], '| hours without a candle: Coinbase BTC', miss('cb'), 'USDT', miss('ut'), 'Binance', miss('bn'));
if (bad || stale.length) { console.error((bad ? bad + ' source(s) failed (saved hours kept). ' : '') + (stale.length ? 'STALE: ' + stale.join(', ') : '')); process.exit(1); }
