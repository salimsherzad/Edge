import fs from 'fs';
const start=Date.parse('2026-08-11T00:00:00Z')/1000, end=Math.floor(Date.now()/1000/60)*60; const out=new Map();
const jobs=[]; for(let s=start;s<end;s+=300*60) jobs.push(s);
async function get(s){ const e=Math.min(s+300*60-60,end); for(let a=0;a<6;a++){ try{ const r=await fetch(`https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=60&start=${new Date(s*1000).toISOString()}&end=${new Date(e*1000).toISOString()}`); if(r.ok){ for(const x of await r.json()) out.set(x[0],[x[0],x[3],x[2],x[1],x[4],x[5]]); return; } await new Promise(z=>setTimeout(z,1000*(a+1))); }catch(err){ await new Promise(z=>setTimeout(z,1000*(a+1))); } } console.log('fail',s); }
let i=0; await Promise.all([0,1,2,3].map(async()=>{ while(i<jobs.length){ const s=jobs[i++]; await get(s); await new Promise(z=>setTimeout(z,120)); } }));
const arr=[...out.values()].sort((a,b)=>a[0]-b[0]); fs.writeFileSync('btc1m.json',JSON.stringify(arr)); console.log(arr.length, jobs.length);
