// Fetch an OLDER, non-overlapping window of Coinbase BTC-USD 15-min + 1-hour candles for out-of-sample checks (Dec 11).
// Usage: node research/fetch_old.mjs <daysAgoEnd=185> <days=185>  -> research/data_old.json (not committed; rerun to reproduce)
import fs from 'fs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const agoEnd = +process.argv[2] || 185, days = +process.argv[3] || 185;
async function cb(g) { const end = Math.floor((Date.now() / 1000 - agoEnd * 86400) / g) * g, start = end - days * 86400; const out = new Map();
  for (let s = start; s < end; s += 300 * g) { const e = Math.min(end, s + 300 * g);
    for (let k = 0; k < 4; k++) { try { const r = await fetch(`https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=${g}&start=${new Date(s * 1000).toISOString()}&end=${new Date(e * 1000).toISOString()}`, { headers: { 'user-agent': 'bt' } }); const j = await r.json(); for (const [t, l, h, o, c, v] of j) out.set(t, { t, o, h, l, c, v }); break; } catch (x) { await sleep(1000); } }
    await sleep(150); }
  return [...out.values()].sort((a, b) => a.t - b.t); }
const c15 = await cb(900), c60 = await cb(3600);
fs.writeFileSync(new URL('data_old.json', import.meta.url), JSON.stringify({ c15, c60 }));
console.log(c15.length, c60.length, new Date(c15[0].t * 1000).toISOString(), new Date(c15.at(-1).t * 1000).toISOString());
