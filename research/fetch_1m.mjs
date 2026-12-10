// Fetch N days of Coinbase BTC-USD 1-minute candles to a gz file (not committed; rerun to reproduce). Usage: node research/fetch_1m.mjs 150 out.json.gz
import fs from 'fs'; import zlib from 'zlib';
const days = +process.argv[2] || 150, out = process.argv[3] || 'btc1m_150d.json.gz', sleep = ms => new Promise(r => setTimeout(r, ms));
const end = Math.floor(Date.now() / 60000) * 60 - 60, start = end - days * 86400, M = new Map();
for (let s = start; s < end; s += 300 * 60) { const e = Math.min(end, s + 300 * 60);
  for (let k = 0; k < 5; k++) { try { const r = await fetch(`https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=60&start=${new Date(s * 1000).toISOString()}&end=${new Date(e * 1000).toISOString()}`, { headers: { 'user-agent': 'research' } }); if (r.status === 429) { await sleep(1500); continue; } const j = await r.json(); for (const [t, l, h, o, c, v] of j) M.set(t, [t, o, h, l, c, v]); break; } catch (x) { await sleep(1000); } }
  await sleep(110); }
const a = [...M.values()].sort((x, y) => x[0] - y[0]); fs.writeFileSync(out, zlib.gzipSync(JSON.stringify(a))); console.log(a.length, new Date(a[0][0] * 1000).toISOString(), new Date(a.at(-1)[0] * 1000).toISOString());
