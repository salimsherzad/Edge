// Worker: per settled KXBTC15M market, per minute 0-8: taker YES/NO contracts and dollars (complete pagination). Args: dir worker nworkers nmarkets
import fs from 'fs'; const API='https://api.elections.kalshi.com/trade-api/v2'; const [S,wi,nw,WANT]=[process.argv[2],+process.argv[3],+process.argv[4],+process.argv[5]]; const sl=ms=>new Promise(r=>setTimeout(r,ms));
async function gj(u){for(let a=0;a<10;a++){try{const r=await fetch(u);if(r.ok)return await r.json();if(r.status===429){await sl(1500*(a+1));continue}}catch(e){}await sl(700*(a+1));}return null;}
const LIST=S+'/list15.json';let ms;
if(fs.existsSync(LIST))ms=JSON.parse(fs.readFileSync(LIST));else{ms=[];let cur='';while(ms.length<WANT){const j=await gj(`${API}/markets?series_ticker=KXBTC15M&status=settled&limit=200${cur?'&cursor='+cur:''}`);if(!j)break;ms.push(...j.markets.filter(m=>m.result==='yes'||m.result==='no').map(m=>({t:m.ticker,o:Date.parse(m.open_time)/1000,k:m.floor_strike,res:m.result})));cur=j.cursor;if(!cur)break;await sl(300);}ms=ms.slice(0,WANT);fs.writeFileSync(LIST,JSON.stringify(ms));}
const F=`${S}/agg15_${wi}.json`;const out=fs.existsSync(F)?JSON.parse(fs.readFileSync(F)):{};let n=0;
for(let i=wi;i<ms.length;i+=nw){const m=ms[i];if(out[m.t])continue;const A=Array.from({length:9},()=>[0,0,0,0]);let c='',last=null,pages=0,ok=true;
 for(;pages<200;pages++){const j=await gj(`${API}/markets/trades?ticker=${m.t}&min_ts=${m.o}&max_ts=${m.o+540}&limit=1000${c?'&cursor='+c:''}`);if(!j){ok=false;break}
  for(const x of j.trades){const t=Date.parse(x.created_time)/1000,mi=Math.floor((t-m.o)/60);if(mi<0||mi>8)continue;const q=+x.count_fp,yp=+x.yes_price_dollars;if(x.taker_side==='yes'){A[mi][0]+=q;A[mi][2]+=q*yp}else{A[mi][1]+=q;A[mi][3]+=q*(1-yp)}}
  c=j.cursor;if(!c||!j.trades.length)break;await sl(60);}
 if(!ok)continue;out[m.t]={o:m.o,k:m.k,res:m.res,A:A.map(r=>r.map(v=>+v.toFixed(2))),pages};if(++n%5===0)fs.writeFileSync(F,JSON.stringify(out));}
fs.writeFileSync(F,JSON.stringify(out));console.log('worker',wi,'done',Object.keys(out).length);
