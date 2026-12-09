// KALSHI DAILY 5PM BTC LADDER TEST (Dec 9, Salim's 'highlight good long-range bets'). Usage: node daily_fetch.mjs <dir>; node daily_test.cjs <dir>/kd.json <btc1m.json>
const fs=require('fs');const J=JSON.parse(fs.readFileSync(process.argv[2]));const B=JSON.parse(fs.readFileSync(process.argv[3]));const P=new Map(B.map(r=>[r[0],r[4]]));
const px=t=>{for(let k=0;k<5;k++){const v=P.get(t-60*k);if(v)return v}return null};
const N=x=>{const t=1/(1+0.2316419*Math.abs(x)),d=0.3989423*Math.exp(-x*x/2),p=d*t*(0.3193815+t*(-0.3565638+t*(1.781478+t*(-1.821256+t*1.330274))));return x>0?1-p:p};
const vol=t=>{const r=[];for(let h=48;h>0;h--){const a=px(t-h*3600),b=px(t-(h-1)*3600);if(a&&b)r.push(Math.log(b/a))}const m=r.reduce((s,x)=>s+x,0)/r.length;return Math.sqrt(r.reduce((s,x)=>s+(x-m)**2,0)/(r.length-1))};
const fee=a=>Math.ceil(7*a*(1-a))/100;const R=[];
const evs=Object.entries(J).filter(([,e])=>e.rows.length).sort((a,b)=>a[1].close-b[1].close);
for(const [tk,e] of evs){for(const H of [12,8,6,4,2]){const t=e.close-H*3600,s=px(t);if(!s)continue;const sg=vol(t)*Math.sqrt(H);
 for(const r of e.rows){const c=r.c.find(x=>x[0]===t);if(!c||!c[1]||!c[2])continue;const pm=N(Math.log(s/r.k)/sg);const y=r.res==='yes'?1:0;
  for(const [side,ask,p,won] of [['yes',c[1],pm,y],['no',+(1-c[2]).toFixed(2),1-pm,1-y]]){if(ask<0.03||ask>0.97)continue;R.push({e:e.close,H,side,ask,p,won,dist:Math.abs(Math.log(s/r.k))/sg})}}}}
const es=[...new Set(R.map(x=>x.e))].sort((a,b)=>a-b),t1=es[Math.floor(es.length/3)],t2=es[Math.floor(2*es.length/3)];
const pn=a=>a.length?(a.reduce((s,x)=>s+x.won-x.ask-fee(x.ask),0)/a.length*100):NaN;const f=v=>isNaN(v)?'-':(v>=0?'+':'')+v.toFixed(1);
const show=(nm,a)=>console.log(nm.padEnd(44),String(a.length).padStart(6),'won',a.length?(100*a.filter(x=>x.won).length/a.length).toFixed(0)+'%':'-','paid',a.length?(100*a.reduce((s,x)=>s+x.ask,0)/a.length).toFixed(0)+'c':'-','->',f(pn(a)),'c | thirds',[a.filter(x=>x.e<t1),a.filter(x=>x.e>=t1&&x.e<t2),a.filter(x=>x.e>=t2)].map(b=>f(pn(b))).join(' / '));
console.log(es.length,'daily 5pm events',new Date(es[0]*1e3).toISOString().slice(0,10),'to',new Date(es.at(-1)*1e3).toISOString().slice(0,10));
console.log('\nKalshi honesty, buy at ask (all hours):');for(const [lo,hi] of [[.03,.1],[.11,.2],[.21,.35],[.36,.5],[.51,.65],[.66,.8],[.81,.9],[.91,.97]])show(`  ask ${Math.round(lo*100)}-${Math.round(hi*100)}c`,R.filter(x=>x.ask>=lo&&x.ask<=hi));
console.log('\nLong shots 10-25c by hours left:');for(const H of [12,8,6,4,2])show(`  ${H}h left, 10-25c`,R.filter(x=>x.H===H&&x.ask>=.1&&x.ask<=.25));
console.log('\nOur volatility model: buy when model chance beats price + fee by:');for(const ed of [0.03,0.05,0.08,0.12])for(const H of [12,6,2])show(`  edge >=${ed*100}c, ${H}h left`,R.filter(x=>x.H===H&&x.p-x.ask-fee(x.ask)>=ed));
console.log('\nModel calibration (all):');for(const [lo,hi] of [[0,.1],[.1,.3],[.3,.5],[.5,.7],[.7,.9],[.9,1]]){const a=R.filter(x=>x.p>=lo&&x.p<hi);console.log(`  model ${lo*100}-${hi*100}%: n ${a.length} won ${(100*a.filter(x=>x.won).length/a.length).toFixed(0)}% avg price ${(100*a.reduce((s,x)=>s+x.ask,0)/a.length).toFixed(0)}c`)}
