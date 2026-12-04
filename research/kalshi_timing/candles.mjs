process.chdir(new URL('./', import.meta.url).pathname);
import fs from 'fs';
const API='https://api.elections.kalshi.com/trade-api/v2'; const M=JSON.parse(fs.readFileSync('markets.json')).sort((a,b)=>Date.parse(a.o)-Date.parse(b.o));
const out=fs.existsSync('candles.json')?JSON.parse(fs.readFileSync('candles.json')):{};
const todo=M.filter(m=>!out[m.t]); console.log('todo',todo.length);
for(let i=0;i<todo.length;i+=20){ const g=todo.slice(i,i+20); const s=Math.floor(Date.parse(g[0].o)/1000), e=Math.floor(Date.parse(g.at(-1).c)/1000);
  let j=null; for(let a=0;a<5&&!j;a++){ const r=await fetch(`${API}/markets/candlesticks?market_tickers=${g.map(x=>x.t).join(',')}&start_ts=${s}&end_ts=${e}&period_interval=1`); if(r.ok) j=await r.json(); else await new Promise(z=>setTimeout(z,1500*(a+1))); }
  if(!j) continue;
  for(const mk of j.markets||[]){ const tk=mk.market_ticker||mk.ticker; out[tk]=(mk.candlesticks||[]).map(c=>[c.end_period_ts, +c.yes_ask.close_dollars||null, +c.yes_bid.close_dollars||null, +c.yes_ask.low_dollars||null, +c.yes_bid.high_dollars||null]); }
  if(i%400===0){ fs.writeFileSync('candles.json',JSON.stringify(out)); console.log(i, Object.keys(out).length); } await new Promise(z=>setTimeout(z,150)); }
fs.writeFileSync('candles.json',JSON.stringify(out)); console.log('done',Object.keys(out).length);
