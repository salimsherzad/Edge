// flowh2 (Dec 9): flowh.mjs with any settled hour and asks from 35:00 left (for the 1-hour price check test)
// Hourly: settled KXBTCD hourly events; rung nearest Coinbase price at the hour's open; taker YES/NO per 5-min bucket over minutes 0-49; asks at 45/50 min.
import fs from 'fs'; const API='https://api.elections.kalshi.com/trade-api/v2'; const [S,wi,nw,WANT,B1]=[process.argv[2],+process.argv[3],+process.argv[4],+process.argv[5],process.argv[6]]; const sl=ms=>new Promise(r=>setTimeout(r,ms));
async function gj(u){for(let a=0;a<10;a++){try{const r=await fetch(u);if(r.ok)return await r.json();if(r.status===429){await sl(1500*(a+1));continue}}catch(e){}await sl(700*(a+1));}return null;}
const P=new Map(JSON.parse(fs.readFileSync(B1)).map(r=>[r[0],r]));
const LIST=S+'/listH.json';let ev;
if(fs.existsSync(LIST))ev=JSON.parse(fs.readFileSync(LIST));else{ev=[];let cur='';while(ev.length<WANT){const j=await gj(`${API}/events?series_ticker=KXBTCD&status=settled&limit=200${cur?'&cursor='+cur:''}`);if(!j)break;ev.push(...j.events.map(e=>({e:e.event_ticker,close:Date.parse(e.strike_date)/1000})));cur=j.cursor;if(!cur)break;await sl(300);}ev=ev.filter(x=>x.close<=Date.now()/1000-300).slice(0,WANT);fs.writeFileSync(LIST,JSON.stringify(ev));}
const F=`${S}/aggH_${wi}.json`;const out=fs.existsSync(F)?JSON.parse(fs.readFileSync(F)):{};
for(let i=wi;i<ev.length;i+=nw){const E=ev[i];if(out[E.e])continue;const h0=E.close-3600,b=P.get(h0),pv=P.get(h0-60);if(!b)continue;const line=pv?(pv[1]+pv[2]+pv[3]+pv[4])/4:b[1];
 const j=await gj(`${API}/markets?event_ticker=${E.e}&limit=300`);await sl(200);if(!j)continue;const rung=j.markets.filter(m=>m.floor_strike!=null&&(m.result==='yes'||m.result==='no')).sort((x,y)=>Math.abs(x.floor_strike-line)-Math.abs(y.floor_strike-line))[0];if(!rung)continue;
 const A=Array.from({length:10},()=>[0,0,0,0]);let c='',ok=true;
 for(let p=0;p<200;p++){const t=await gj(`${API}/markets/trades?ticker=${rung.ticker}&min_ts=${h0}&max_ts=${h0+3000}&limit=1000${c?'&cursor='+c:''}`);if(!t){ok=false;break}
  for(const x of t.trades){const ts=Date.parse(x.created_time)/1000,bi=Math.floor((ts-h0)/300);if(bi<0||bi>9)continue;const q=+x.count_fp,yp=+x.yes_price_dollars;if(x.taker_side==='yes'){A[bi][0]+=q;A[bi][2]+=q*yp}else{A[bi][1]+=q;A[bi][3]+=q*(1-yp)}}
  c=t.cursor;if(!c||!t.trades.length)break;await sl(60);}
 if(!ok)continue;const cs=await gj(`${API}/markets/candlesticks?market_tickers=${rung.ticker}&start_ts=${h0+1500}&end_ts=${h0+3060}&period_interval=1`);await sl(200);
 const cc=((cs&&cs.markets&&cs.markets[0]&&cs.markets[0].candlesticks)||[]).map(x=>[x.end_period_ts-h0,+x.yes_ask?.close_dollars||null,+x.yes_bid?.close_dollars||null]);
 out[E.e]={h0,line,k:rung.floor_strike,res:rung.result,A:A.map(r=>r.map(v=>+v.toFixed(2))),c:cc};fs.writeFileSync(F,JSON.stringify(out));}
console.log('worker',wi,'done',Object.keys(out).length);
