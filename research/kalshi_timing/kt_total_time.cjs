// "Where did BTC spend MORE TIME over the first N minutes" -> bet that side at (15-N) min left. Accuracy (120 days) + money at real Kalshi asks (70 days).
const fs=require('fs');const E=require('../../engine.js');const S=process.argv[2];
const B=JSON.parse(fs.readFileSync(S+'/kt/btc1m_120.json')),at=new Map(B.map(r=>[r[0],r]));
const W=[];for(const r of B){const w0=r[0];if(w0%900)continue;const m=[];let ok=true;for(let i=0;i<15;i++){const x=at.get(w0+60*i);if(!x){ok=false;break}m.push(x)}if(!ok)continue;const k=m[0][1];if(m[14][4]===k)continue;W.push({w0,m,k,res:m[14][4]>=k?1:-1})}
const side=(m,k,N)=>{let u=0;for(let i=0;i<N;i++){const x=m[i];u+=E.minuteShare(x[1],x[2],x[3],x[4],k).up}return {d:u>N/2?1:u<N/2?-1:(m[N-1][4]>=k?1:-1),share:Math.max(u,N-u)/N}};
const B7=JSON.parse(fs.readFileSync(S+'/kt/btc1m.json')),at7=new Map(B7.map(r=>[r[0],r]));const C=JSON.parse(fs.readFileSync(S+'/kt/candles.json'));const M=JSON.parse(fs.readFileSync(S+'/kt/markets.json')).filter(m=>m.res==='yes'||m.res==='no').sort((a,b)=>Date.parse(a.o)-Date.parse(b.o));
const fee=a=>Math.ceil(7*a*(1-a))/100,pn=a=>a.length?a.reduce((s,x)=>s+(x.won?1:0)-x.ask-fee(x.ask),0)/a.length*100:NaN,f=v=>(v>=0?'+':'')+v.toFixed(1),pc=a=>(100*a.filter(x=>x.won).length/a.length).toFixed(1);
console.log('N min | decide at | more-time side right | price-side-now right | Kalshi: bets, won, avg price, c/bet (thirds) | only when 70%+ of time on one side');
for(const N of [6,7,8,9,10,11,12]){const R=W.map(w=>{const s=side(w.m,w.k,N);return {won:s.d===w.res,now:(w.m[N-1][4]>=w.k?1:-1)===w.res,share:s.share}});
 const K=[];for(const m of M){const o=Date.parse(m.o)/1000,mm=[];let ok=true;for(let i=0;i<N;i++){const x=at7.get(o+60*i);if(!x){ok=false;break}mm.push(x)}if(!ok)continue;const c=(C[m.t]||[]).find(x=>x[0]===o+60*N);if(!c||!c[1]||!c[2])continue;
  const s=side(mm,m.k,N),ask=s.d>0?c[1]:+(1-c[2]).toFixed(2);if(ask<0.15||ask>0.92)continue;K.push({t:o,won:s.d===(m.res==='yes'?1:-1),ask,share:s.share})}
 const t1=K[Math.floor(K.length/3)].t,t2=K[Math.floor(2*K.length/3)].t,th=a=>[a.filter(x=>x.t<t1),a.filter(x=>x.t>=t1&&x.t<t2),a.filter(x=>x.t>=t2)].map(b=>f(pn(b))).join('/'),K7=K.filter(x=>x.share>=0.7);
 console.log(`${String(N).padStart(2)} min | ${15-N}:00 left | ${pc(R)}% | ${(100*R.filter(x=>x.now).length/R.length).toFixed(1)}% | ${K.length} won ${pc(K)}% at ${(100*K.reduce((s,x)=>s+x.ask,0)/K.length).toFixed(0)}c -> ${f(pn(K))}c (${th(K)}) | 70%+: ${K7.length} won ${pc(K7)}% at ${(100*K7.reduce((s,x)=>s+x.ask,0)/K7.length).toFixed(0)}c -> ${f(pn(K7))}c (${th(K7)})`)}
