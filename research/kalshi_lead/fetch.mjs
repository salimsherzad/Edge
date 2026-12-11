// Fetch settled KXBTC15M markets + their public trades from 1:40 to 14:10 into each window (Kalshi public API, no keys), saved per second:
// [second, first YES-buy price, first NO-buy price (as a YES price), last YES-buy, last NO-buy, YES contracts, NO contracts].
// Env: BLOCKS=2026-11-13,2026-11-14 (days to keep), STRIDE=2 (every 2nd market), PAR=6 (parallel). ~40,000 trades per market, so it is slow.
import fs from 'node:fs';
const API='https://api.elections.kalshi.com/trade-api/v2', sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function gj(u){for(let a=0;a<6;a++){try{const r=await fetch(u,{signal:AbortSignal.timeout(20000)});if(r.ok)return await r.json();if(r.status===429)await sleep(1500*(a+1));}catch(e){}await sleep(400*(a+1));}return null;}
const BLOCKS=(process.env.BLOCKS||'').split(',').filter(Boolean);const FROM=Date.parse(process.env.FROM||'2026-11-13T00:00:00Z')/1000, TO=Date.parse(process.env.TO||'2026-12-11T00:00:00Z')/1000, OUT=process.env.OUT||new URL('./data/k',import.meta.url).pathname;
fs.mkdirSync(OUT+'/tr',{recursive:true});let mk=[];
if(fs.existsSync(OUT+'/markets.json'))mk=JSON.parse(fs.readFileSync(OUT+'/markets.json'));
else{let c='';for(;;){const j=await gj(`${API}/markets?series_ticker=KXBTC15M&status=settled&min_close_ts=${FROM}&max_close_ts=${TO}&limit=1000${c?'&cursor='+c:''}`);if(!j)break;for(const m of j.markets||[])mk.push({t:m.ticker,o:Date.parse(m.open_time)/1000,c:Date.parse(m.close_time)/1000,k:+m.floor_strike,res:m.result});c=j.cursor;if(!c||!(j.markets||[]).length)break;}
 mk.sort((a,b)=>a.c-b.c);if(BLOCKS.length)mk=mk.filter(m=>BLOCKS.includes(new Date(m.o*1000).toISOString().slice(0,10)));fs.writeFileSync(OUT+'/markets.json',JSON.stringify(mk));}
if(process.env.STRIDE)mk=mk.filter((m,i)=>i%+process.env.STRIDE===0||fs.existsSync(OUT+'/tr/'+m.t+'.json'));mk.sort(()=>Math.random()-0.5);console.log('markets',mk.length);
fs.mkdirSync(OUT+'/tr',{recursive:true});
let i=0,done=0;
async function worker(){for(;;){const m=mk[i++];if(!m)return;const f=`${OUT}/tr/${m.t}.json`;if(fs.existsSync(f)){done++;continue;}
 const rows=[];let c='',ok=true;for(let p=0;p<80;p++){const j=await gj(`${API}/markets/trades?ticker=${m.t}&min_ts=${m.o+100}&max_ts=${m.o+850}&limit=1000${c?'&cursor='+c:''}`);if(!j){ok=false;break;}
  for(const x of j.trades||[])rows.push([+(Date.parse(x.created_time)/1000).toFixed(3),x.taker_side==='yes'?1:-1,+x.yes_price_dollars,+x.count_fp]);c=j.cursor;if(!c||!(j.trades||[]).length)break;}
 if(ok){rows.sort((a,b)=>a[0]-b[0]);const S={};for(const [t,sd,yp,q] of rows){const s=Math.floor(t-m.o);if(s<0||s>=900)continue;const r=S[s]||(S[s]=[s,null,null,null,null,0,0]);if(sd>0){if(r[1]==null)r[1]=yp;r[3]=yp;r[5]+=q;}else{if(r[2]==null)r[2]=yp;r[4]=yp;r[6]+=q;}}
  fs.writeFileSync(f,JSON.stringify(Object.values(S).map(r=>(r[5]=Math.round(r[5]),r[6]=Math.round(r[6]),r))));}done++;if(done%100===0)console.log(done,'/',mk.length,rows.length);}}
await Promise.all(Array.from({length:+(process.env.PAR||5)},worker));console.log('done',done);
