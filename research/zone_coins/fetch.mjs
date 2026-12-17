// ZONE ON OTHER COINS: data fetch (Coinbase public candles, free, no key). 15-min + 1-hour candles for each coin.
// Run: node research/zone_coins/fetch.mjs [days=370]   -> research/zone_coins/data/<COIN>.json.gz (not committed; ~1 min per coin)
import fs from 'fs'; import zlib from 'zlib';
import { COINS } from '../../scripts/zone_coins_lib.mjs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function cb(prod, g, days) {
  const end = Math.floor(Date.now() / 1000 / g) * g, start = end - days * 86400; const out = new Map();
  for (let s = start; s < end; s += 300 * g) { const e = Math.min(end, s + 300 * g);
    for (let k = 0; k < 5; k++) { try { const r = await fetch(`https://api.exchange.coinbase.com/products/${prod}-USD/candles?granularity=${g}&start=${new Date(s * 1000).toISOString()}&end=${new Date(e * 1000).toISOString()}`, { headers: { 'user-agent': 'edge-research' } });
      const j = await r.json(); if (!Array.isArray(j)) throw new Error('bad'); for (const [t, l, h, o, c, v] of j) out.set(t, { t, o, h, l, c, v }); break; } catch (x) { await sleep(1500 * (k + 1)); } }
    await sleep(120); }
  return [...out.values()].sort((a, b) => a.t - b.t); }
const days = +(process.argv[2] || 370);
const list = (process.env.COINS ? process.env.COINS.split(',') : ['BTC', ...COINS.map(c => c.id)]);
for (const id of list) { const c15 = await cb(id, 900, days), c60 = await cb(id, 3600, days);
  fs.writeFileSync(new URL(`data/${id}.json.gz`, import.meta.url), zlib.gzipSync(JSON.stringify({ id, c15, c60 })));
  console.log(id, c15.length, c60.length, c15.length ? new Date(c15[0].t * 1000).toISOString().slice(0, 10) : '', c15.at(-1)?.c); }
