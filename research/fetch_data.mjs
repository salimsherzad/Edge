import fs from 'fs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function cb(g, days) {
  const end = Math.floor(Date.now() / 1000 / g) * g, start = end - days * 86400; const out = new Map();
  for (let s = start; s < end; s += 300 * g) { const e = Math.min(end, s + 300 * g);
    for (let k = 0; k < 4; k++) { try { const r = await fetch(`https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=${g}&start=${new Date(s*1000).toISOString()}&end=${new Date(e*1000).toISOString()}`, { headers: { 'user-agent': 'bt' } }); const j = await r.json(); for (const [t, l, h, o, c, v] of j) out.set(t, { t, o, h, l, c, v }); break; } catch (x) { await sleep(1000); } }
    await sleep(150); }
  return [...out.values()].sort((a, b) => a.t - b.t);
}
async function hlFunding(days) { let st = Date.now() - days * 86400e3; const out = [];
  while (true) { const r = await fetch('https://api.hyperliquid.xyz/info', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'fundingHistory', coin: 'BTC', startTime: st }) }); const a = await r.json(); if (!a.length) break; for (const x of a) out.push({ t: Math.floor(x.time / 1000), f: +x.fundingRate, p: +x.premium }); const lt = a.at(-1).time; if (a.length < 500 || lt <= st) break; st = lt + 1; await sleep(200); }
  return out; }
const days = 185;
const c15 = await cb(900, days); const c60 = await cb(3600, days);
const fund = await hlFunding(days);
const ls = (await (await fetch('https://www.okx.com/api/v5/rubik/stat/contracts/long-short-account-ratio?ccy=BTC&period=1D')).json()).data.map(([t, v]) => ({ t: +t / 1000, v: +v })).reverse();
fs.writeFileSync(new URL('data.json', import.meta.url), JSON.stringify({ c15, c60, fund, ls }));
console.log(c15.length, c60.length, fund.length, ls.length, new Date(c15[0].t*1000).toISOString(), c15.at(-1).c);
