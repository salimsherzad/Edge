// 1-minute candles for every candle that FILLED a Zone order (ungated list, so every gate choice is covered).
// Run after fetch.mjs: node research/zone_coins/fetch_m1.mjs   -> research/zone_coins/data/<COIN>_m1.json.gz (cached, only missing bars fetched)
import fs from 'fs'; import zlib from 'zlib';
import { COINS, scaleC, zoneTrades } from '../../scripts/zone_coins_lib.mjs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const list = process.env.COINS ? process.env.COINS.split(',') : ['BTC', ...COINS.map(c => c.id)];
for (const id of list) { const c = id === 'BTC' ? { id, scale: 1 } : COINS.find(x => x.id === id), D = JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL(`data/${id}.json.gz`, import.meta.url))));
  const f = new URL(`data/${id}_m1.json.gz`, import.meta.url); let M = {}; try { M = JSON.parse(zlib.gunzipSync(fs.readFileSync(f))); } catch {}
  const bars = [...new Set(zoneTrades(scaleC(D.c15, c.scale), scaleC(D.c60, c.scale), { same: 'robot', gates: false }).map(x => x.t))].filter(t => !M[t]); let n = 0;
  for (const t of bars) { for (let k = 0; k < 4; k++) { try { const r = await fetch(`https://api.exchange.coinbase.com/products/${id}-USD/candles?granularity=60&start=${new Date(t * 1000).toISOString()}&end=${new Date((t + 840) * 1000).toISOString()}`, { headers: { 'user-agent': 'edge-research' } });
      const j = await r.json(); if (!Array.isArray(j)) throw new Error('bad'); M[t] = j.map(([tt, l, h, o, cc]) => [tt, o, h, l, cc]).sort((a, b) => a[0] - b[0]); break; } catch { await sleep(1500 * (k + 1)); } }
    if (++n % 300 === 0) fs.writeFileSync(f, zlib.gzipSync(JSON.stringify(M))); await sleep(110); }
  fs.writeFileSync(f, zlib.gzipSync(JSON.stringify(M))); console.log(id, 'fill candles', Object.keys(M).length, 'new', n); }
