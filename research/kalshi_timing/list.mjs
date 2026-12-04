process.chdir(new URL('./', import.meta.url).pathname);
import fs from 'fs';
const API='https://api.elections.kalshi.com/trade-api/v2'; let cursor='', all=[]; const stop=Date.parse('2026-08-01T00:00:00Z');
for(let i=0;i<200;i++){ const r=await fetch(`${API}/markets?series_ticker=KXBTC15M&status=settled&limit=1000${cursor?'&cursor='+cursor:''}`); if(!r.ok){console.log('err',r.status); await new Promise(s=>setTimeout(s,2000)); continue;}
 const j=await r.json(); for(const m of j.markets) all.push({t:m.ticker,o:m.open_time,c:m.close_time,k:m.floor_strike,res:m.result,ev:+m.expiration_value});
 cursor=j.cursor; const last=all.at(-1); if(!cursor||Date.parse(last.o)<stop) break; }
fs.writeFileSync('markets.json',JSON.stringify(all)); console.log(all.length, all.at(-1).o, all[0].o);
