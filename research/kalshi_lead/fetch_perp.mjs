// PERP data for the "perp signals" test (T3, v12.38): OKX BTC-USDT perpetual 1-minute candles and the OKX BTC-USDT spot index, public, no keys.
// Saves research/kalshi_lead/data/perp1m.json: rows [minute start (s), perp close, index close, perp volume in BTC, perp open], oldest first.
// Starts from the committed snapshot (perp1m.json.gz next to this script) and only fetches what is new.
// Run: node research/kalshi_lead/fetch_perp.mjs [first day, default 2026-09-26]
import fs from 'fs'; import zlib from 'zlib';
const H = new URL('./', import.meta.url).pathname, D = H + 'data/'; fs.mkdirSync(D, { recursive: true });
const load = () => fs.existsSync(D + 'perp1m.json') ? JSON.parse(fs.readFileSync(D + 'perp1m.json')) : fs.existsSync(H + 'perp1m.json.gz') ? JSON.parse(zlib.gunzipSync(fs.readFileSync(H + 'perp1m.json.gz'))) : [];
const sleep = ms => new Promise(z => setTimeout(z, ms));
async function get(url) { for (let a = 0; a < 6; a++) { try { const r = await fetch(url, { signal: AbortSignal.timeout(10000) }); if (r.ok) { const j = await r.json(); if (j.code === '0') return j.data; } } catch (e) { } await sleep(700 * (a + 1)); } return null; }
const old = load(), from = old.length ? (old.at(-1)[0] - 3600) * 1000 : Date.parse((process.argv[2] || '2026-09-26') + 'T00:00:00Z');
async function back(path) { const m = new Map(); let after = Date.now(), fails = 0; // OKX pages backwards: 'after' = rows older than this time
  while (after > from) { const d = await get(`https://www.okx.com/api/v5/market/${path}&bar=1m&limit=100&after=${after}`); if (!d) { if (++fails > 3) break; continue; } if (!d.length) break;
    for (const r of d) if (r[r.length - 1] === '1') m.set(+r[0] / 1000, r); after = +d.at(-1)[0]; await sleep(110); } return m; }
const [P, I] = await Promise.all([back('history-candles?instId=BTC-USDT-SWAP'), back('history-index-candles?instId=BTC-USDT')]);
const rows = new Map(old.map(r => [r[0], r])); let add = 0;
for (const [t, p] of P) { const i = I.get(t); if (!i) continue; if (!rows.has(t)) add++; rows.set(t, [t, +p[4], +i[4], +(+p[6]).toFixed(3), +p[1]]); }
const out = [...rows.values()].sort((a, b) => a[0] - b[0]); fs.writeFileSync(D + 'perp1m.json', JSON.stringify(out));
console.log('perp 1m', out.length, 'rows (+' + add + ')', out.length ? new Date(out[0][0] * 1000).toISOString() + ' -> ' + new Date(out.at(-1)[0] * 1000).toISOString() : '');
