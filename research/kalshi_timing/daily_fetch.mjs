import fs from 'fs'; const API='https://api.elections.kalshi.com/trade-api/v2', S=process.argv[2]; const sl=ms=>new Promise(r=>setTimeout(r,ms));
async function gj(u){for(let a=0;a<8;a++){try{const r=await fetch(u);if(r.ok)return await r.json();}catch(e){}await sl(1500*(a+1));}return null;}
// 1) settled 5pm ET events
let ev=[],cur='';for(let p=0;p<40;p++){const j=await gj(`${API}/events?series_ticker=KXBTCD&status=settled&limit=200${cur?'&cursor='+cur:''}`);if(!j)break;ev.push(...j.events);cur=j.cursor;if(!cur||!j.events.length)break;await sl(400);
 const last=j.events.at(-1);if(Date.parse(last.strike_date)<Date.now()-75*86400e3)break;}
const E5=ev.filter(e=>/5pm/i.test(e.sub_title||e.title)&&Date.parse(e.strike_date)>Date.now()-70*86400e3);console.log('events',ev.length,'5pm',E5.length);
const out=fs.existsSync(S+'/kd.json')?JSON.parse(fs.readFileSync(S+'/kd.json')):{};
for(const e of E5){if(out[e.event_ticker])continue;const j=await gj(`${API}/markets?event_ticker=${e.event_ticker}&limit=500`);await sl(400);if(!j)continue;
 const close=Date.parse(e.strike_date)/1000;const ms=j.markets.filter(m=>m.floor_strike!=null&&(m.result==='yes'||m.result==='no'));
 // keep rungs within ~8% of the settle value to limit calls
 const ev0=ms.find(m=>m.expiration_value)?.expiration_value; const rows=[];
 for(let i=0;i<ms.length;i+=20){const g=ms.slice(i,i+20);const c=await gj(`${API}/markets/candlesticks?market_tickers=${g.map(x=>x.ticker).join(',')}&start_ts=${close-14*3600}&end_ts=${close}&period_interval=60`);await sl(500);if(!c)continue;
  for(const mk of c.markets||[]){const m=g.find(x=>x.ticker===(mk.market_ticker||mk.ticker));rows.push({k:m.floor_strike,res:m.result,c:(mk.candlesticks||[]).map(x=>[x.end_period_ts,+x.yes_ask?.close_dollars||null,+x.yes_bid?.close_dollars||null])});}}
 out[e.event_ticker]={close,ev:ev0,rows};fs.writeFileSync(S+'/kd.json',JSON.stringify(out));console.log(e.event_ticker,rows.length);}
