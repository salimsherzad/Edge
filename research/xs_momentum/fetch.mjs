// Daily Coinbase candles for the coin-strength test, added to research/daily_crypto.json (free public data, no key).
// Safe refresh: saved days are never dropped; a failed request is retried and never cuts a coin's history short; only missing days are fetched.
import fs from 'fs'; import { COINS } from '../../scripts/xs_mom_lib.mjs';
const F = new URL('../daily_crypto.json', import.meta.url), out = fs.existsSync(F) ? JSON.parse(fs.readFileSync(F)) : {}, sleep = ms => new Promise(r => setTimeout(r, ms)), DAY = 86400, FULL = process.env.FULL === '1'; /* FULL=1 fetches every day again (fills old holes) */
async function page(pr, start, end) { for (let k = 0; k < 5; k++) { try { const r = await fetch(`https://api.exchange.coinbase.com/products/${pr}/candles?granularity=86400&start=${new Date(start * 1000).toISOString()}&end=${new Date(end * 1000).toISOString()}`, { headers: { 'User-Agent': 'edge-desk-research' } });
      const a = await r.json(); if (Array.isArray(a)) return a; } catch (e) { } await sleep(800 * (k + 1)); } return null; }
let bad = 0;
for (const pr of COINS) { const all = new Map((out[pr] || []).map(b => [b.t, b])), have = out[pr]?.length ? out[pr].at(-1).t : 0; let end = Math.floor(Date.now() / 1000), fail = false, empty = 0;
  for (let k = 0; k < 24; k++) { const start = end - 299 * DAY, a = await page(pr, start, end); if (a == null) { fail = true; break; }
    for (const x of a) all.set(x[0], { t: x[0], l: x[1], h: x[2], o: x[3], c: x[4] });   // newest answer wins (today's open day changes)
    if (have && !FULL && start <= have - 2 * DAY) break; if (!a.length && ++empty >= 4) break; end = start + DAY; /* pages overlap by a day: Coinbase leaves the first day of a range out */ await sleep(350); }
  out[pr] = [...all.values()].sort((a, b) => a.t - b.t); const last = out[pr].at(-1)?.t || 0, stale = Date.now() / 1000 - last > 3 * DAY; if (fail || stale) bad++;
  let holes = 0; for (let i = 1; i < out[pr].length; i++) if (out[pr][i].t - out[pr][i - 1].t !== DAY) holes++;
  console.log(pr, out[pr].length, 'holes ' + holes, out[pr].length ? new Date(out[pr][0].t * 1000).toISOString().slice(0, 10) + ' -> ' + new Date(last * 1000).toISOString().slice(0, 10) : 'none', fail ? 'REQUEST FAILED (saved days kept)' : '', stale ? 'STALE' : ''); }
fs.writeFileSync(F, JSON.stringify(out)); if (bad) { console.error(bad + ' coin(s) not fresh'); process.exit(1); }
