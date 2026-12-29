// Data for the Crowd conditions scoreboard (Ultron (Fable), Dec 29): Coinbase BTC-USD 15m + 1h candles and Hyperliquid hourly funding
// (all public, no key). Nightly: from 2026-04-01 (enough warm-up for the trades after Jun 2 2026). Past run: START=2023-05-20.
// Run: [START=2023-05-20] node research/crowd_conf/fetch.mjs [out file]   (default /tmp/crowd_conf_data.json; never committed)
import fs from 'fs';
const sleep = ms => new Promise(r => setTimeout(r, ms)), S0 = Date.parse((process.env.START || '2026-04-01') + 'T00:00:00Z') / 1000, now = Math.floor(Date.now() / 1000), OUT = process.argv[2] || '/tmp/crowd_conf_data.json';
async function cb(g) { const end = Math.floor(now / g) * g, out = new Map(), jobs = []; for (let s = S0; s < end; s += 300 * g) jobs.push(s);
  const one = async s => { for (let k = 0; k < 8; k++) { try { const r = await fetch(`https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=${g}&start=${new Date(s * 1000).toISOString()}&end=${new Date(Math.min(end, s + 300 * g) * 1000).toISOString()}`, { headers: { 'user-agent': 'bt' } }); const j = await r.json(); if (!Array.isArray(j)) throw 0; for (const [t, l, h, o, c, v] of j) out.set(t, { t, o, h, l, c, v }); return; } catch (x) { await sleep(800 * (k + 1)); } } throw new Error('missing chunk ' + s); };
  for (let i = 0; i < jobs.length; i += 4) { await Promise.all(jobs.slice(i, i + 4).map(one)); await sleep(500); }
  return [...out.values()].filter(b => b.t + g <= now).sort((a, b) => a.t - b.t); }
const c15 = await cb(900), c60 = await cb(3600); let st = S0 * 1000; const fund = [];
while (true) { let a = null; for (let k = 0; k < 8 && !a; k++) { try { const r = await fetch('https://api.hyperliquid.xyz/info', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'fundingHistory', coin: 'BTC', startTime: st }) }); if (r.ok) a = await r.json(); else await sleep(3000 * (k + 1)); } catch (e) { await sleep(3000); } }
  if (!a) throw new Error('funding fetch failed at ' + st); if (!a.length) break; for (const x of a) fund.push({ t: Math.floor(x.time / 1000), f: +x.fundingRate }); const lt = a.at(-1).time; if (lt <= st) break; st = lt + 1; await sleep(400); }
const gaps = (a, g) => a.filter((b, i) => i && b.t - a[i - 1].t > g).length;
if (c15.length < 1000 || c60.length < 1000 || fund.length < 1000) throw new Error('too little data: ' + [c15.length, c60.length, fund.length]);
fs.writeFileSync(OUT, JSON.stringify({ c15, c60, fund }));
console.log('15m', c15.length, 'gaps', gaps(c15, 900), '| 1h', c60.length, 'gaps', gaps(c60, 3600), '| funding', fund.length, new Date(fund[0].t * 1000).toISOString(), '->', new Date(fund.at(-1).t * 1000).toISOString(), '->', OUT);
