import fs from 'fs'; const API='https://api.elections.kalshi.com/trade-api/v2'; const B=JSON.parse(fs.readFileSync('btc1m.json')), at=new Map(B.map(r=>[r[0],r]));
const get=async u=>{for(let a=0;a<6;a++){try{const r=await fetch(u);if(r.ok)return r.json();}catch(e){} await new Promise(z=>setTimeout(z,1000*(a+1)));} return null;};
let cur='',ev=[]; const stop=Date.parse('2026-10-02T00:00:00Z');
for(let i=0;i<100;i++){const j=await get(`${API}/events?series_ticker=KXBTCD&status=settled&limit=200${cur?'&cursor='+cur:''}`); if(!j)break; for(const e of j.events) if(e.product_metadata?.cadence==='hourly') ev.push({e:e.event_ticker,c:e.strike_date}); cur=j.cursor; if(!cur||Date.parse(ev.at(-1).c)<stop)break;}
ev=ev.filter(x=>Date.parse(x.c)>=stop); console.log('hourly events',ev.length);
const out=[]; let i=0;
await Promise.all([0,1,2,3].map(async()=>{while(i<ev.length){const x=ev[i++]; const close=Date.parse(x.c)/1000, h0=close-3600; const pv=at.get(h0-60), f0=at.get(h0); const line=pv?(pv[1]+pv[2]+pv[3]+pv[4])/4:f0?f0[1]:null; if(line==null)continue;
 const j=await get(`${API}/markets?event_ticker=${x.e}&limit=1000`); if(!j)continue; const ms=(j.markets||[]).filter(m=>m.floor_strike!=null&&(m.result==='yes'||m.result==='no')); if(!ms.length)continue;
 const r=ms.sort((a,b)=>Math.abs(a.floor_strike-line)-Math.abs(b.floor_strike-line))[0]; if(Math.abs(r.floor_strike-line)>60)continue; out.push({t:r.ticker,h0,k:+r.floor_strike,line,res:r.result});}}));
fs.writeFileSync('hour_markets.json',JSON.stringify(out)); console.log('rungs',out.length);
