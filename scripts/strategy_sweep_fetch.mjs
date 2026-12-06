import fs from 'fs';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function hist(g,days){const end=Math.floor(Date.now()/1000);let s=end-days*86400;const out=new Map();
 for(let a=s;a<end;a+=300*g){const b=Math.min(a+300*g,end);let r;for(let k=0;k<4;k++){r=await fetch(`https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=${g}&start=${new Date(a*1000).toISOString()}&end=${new Date(b*1000).toISOString()}`,{headers:{'User-Agent':'edge'}});if(r.ok)break;await sleep(700)}
  if(!r.ok)continue;for(const c of await r.json())out.set(c[0],{t:c[0],l:c[1],h:c[2],o:c[3],c:c[4],v:c[5]});await sleep(150)}
 return [...out.values()].sort((a,b)=>a.t-b.t)}
const h1=await hist(3600,200);fs.writeFileSync('h1.json',JSON.stringify(h1));console.log('1h',h1.length,new Date(h1[0].t*1000).toISOString());
const m15=await hist(900,90);fs.writeFileSync('m15.json',JSON.stringify(m15));console.log('15m',m15.length,new Date(m15[0].t*1000).toISOString());
