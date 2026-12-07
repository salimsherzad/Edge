const out = {}; for (const pr of (process.env.PAIRS || 'BTC-USD,ETH-USD').split(',')) { const all = new Map(); let end = Math.floor(Date.now() / 1000);
  for (let k = 0; k < 20; k++) { const start = end - 299 * 86400; const u = `https://api.exchange.coinbase.com/products/${pr}/candles?granularity=86400&start=${new Date(start * 1000).toISOString()}&end=${new Date(end * 1000).toISOString()}`;
    const r = await fetch(u); const a = await r.json(); if (!Array.isArray(a) || !a.length) break; for (const x of a) all.set(x[0], { t: x[0], l: x[1], h: x[2], o: x[3], c: x[4] }); end = start - 86400; await new Promise(r => setTimeout(r, 400)); }
  out[pr] = [...all.values()].sort((a, b) => a.t - b.t); console.log(pr, out[pr].length, new Date(out[pr][0].t * 1000).toISOString().slice(0, 10)); }
(await import('fs')).writeFileSync(new URL('daily_crypto.json', import.meta.url), JSON.stringify(out));
