// Fetch ~6 months of Coinbase BTC-USD 5-min, 15-min and 1-hour candles for the strategy library test.
// Run: node research/fetch_data5.mjs  -> research/data5.json (gzip it to commit)
import fs from 'fs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function cb(g, days) {
  const end = Math.floor(Date.now() / 1000 / g) * g, start = end - days * 86400; const out = new Map();
  for (let s = start; s < end; s += 300 * g) { const e = Math.min(end, s + 300 * g);
    for (let k = 0; k < 5; k++) { try { const r = await fetch(`https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=${g}&start=${new Date(s * 1000).toISOString()}&end=${new Date(e * 1000).toISOString()}`, { headers: { 'user-agent': 'bt' } }); const j = await r.json(); if (!Array.isArray(j)) throw new Error(JSON.stringify(j)); for (const [t, l, h, o, c, v] of j) out.set(t, { t, o, h, l, c, v }); break; } catch (x) { await sleep(1500); } }
    await sleep(120); }
  return [...out.values()].sort((a, b) => a.t - b.t).filter(b => b.t + g <= Date.now() / 1000);
}
const days = +(process.env.DAYS || 185);
const c5 = await cb(300, days), c15 = await cb(900, days), c60 = await cb(3600, days);
fs.writeFileSync(new URL('data5.json', import.meta.url), JSON.stringify({ c5, c15, c60 }));
console.log(c5.length, c15.length, c60.length, new Date(c5[0].t * 1000).toISOString(), new Date(c5.at(-1).t * 1000).toISOString());
