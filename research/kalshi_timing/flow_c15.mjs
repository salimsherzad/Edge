import fs from 'fs'; const S=process.argv[2]; const API='https://api.elections.kalshi.com/trade-api/v2'; const sl=ms=>new Promise(r=>setTimeout(r,ms));
async function gj(u){for(let a=0;a<6;a++){try{const r=await fetch(u);if(r.ok)return await r.json();}catch(e){}await sl(800*(a+1));}return null;}
const F=S+'/c15.json',out=fs.existsSync(F)?JSON.parse(fs.readFileSync(F)):{};const all={};for(const f of fs.readdirSync(S))if(/^agg15_/.test(f))Object.assign(all,JSON.parse(fs.readFileSync(S+'/'+f)));
const need=Object.keys(all).filter(t=>!out[t]);let n=0;for(const t of need){const o=all[t].o;const j=await gj(`${API}/markets/candlesticks?market_tickers=${t}&start_ts=${o+300}&end_ts=${o+720}&period_interval=1`);await sl(150);if(!j||!j.markets||!j.markets[0])continue;
 out[t]=(j.markets[0].candlesticks||[]).map(x=>[x.end_period_ts-o,+x.yes_ask?.close_dollars||null,+x.yes_bid?.close_dollars||null]);if(++n%20===0)fs.writeFileSync(F,JSON.stringify(out));}
fs.writeFileSync(F,JSON.stringify(out));console.log('candles',Object.keys(out).length);
