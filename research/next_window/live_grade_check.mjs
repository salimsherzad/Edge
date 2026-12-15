// Re-grades every live next-window call in data/robot.json nxLog against Coinbase 15-min candles (open -> close of window w),
// and compares the live hit rate with a naive "same as the last window" call. Usage: node research/next_window/live_grade_check.mjs
import fs from 'node:fs';
const L = JSON.parse(fs.readFileSync(new URL('../../data/robot.json', import.meta.url))).nxLog.filter(x => x.r);
const C = {}; let end = Math.max(...L.map(x => x.w)) + 900; const start = Math.min(...L.map(x => x.w)) - 900;
while (end > start) { const s = end - 300 * 900;
  const j = await (await fetch(`https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=900&start=${new Date(s * 1000).toISOString()}&end=${new Date(end * 1000).toISOString()}`)).json();
  for (const c of j) C[c[0]] = c; end = s; }
let agree = 0, right = 0, mom = 0, n = 0;
for (const x of L) { const c = C[x.w], p = C[x.w - 900]; if (!c) continue; n++;
  if (Math.sign(c[4] - c[3]) === x.r) agree++; if (x.r === x.d) right++; if (p && Math.sign(p[4] - p[3]) === x.r) mom++; }
console.log({ calls: n, gradeMatchesCoinbase: agree, liveRight: right, liveRate: +(right / n).toFixed(3), sameAsLastWindowRight: mom });
