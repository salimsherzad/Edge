// Close-market rule at different times (Dec 9, Salim: "why 3 minutes, why not 4, 5 or 6?"): price close (30-70c), buy the side the crowd
// bought cheap early (bigger payout owed, taker trades minutes 0-8). Decision at 6:00/5:00/4:00/3:00/2:00/1:00 left. Usage: node close_cheap_times.cjs <dir>
const fs=require('fs');const S=process.argv[2];const load=re=>{const a={};for(const f of fs.readdirSync(S))if(re.test(f))Object.assign(a,JSON.parse(fs.readFileSync(S+'/'+f)));return a};
const A=load(/^agg15_/),C=JSON.parse(fs.readFileSync(S+'/c15.json')),L=load(/^late(_\d+)?\.json$/);const fee=p=>Math.ceil(7*p*(1-p))/100;
const pn=a=>a.length?a.reduce((s,b)=>s+(b.won?1:0)-b.p-fee(b.p),0)/a.length*100:NaN;
for(const [sec,nm] of [[540,'6:00'],[600,'5:00'],[660,'4:00'],[720,'3:00'],[780,'2:00'],[840,'1:00']])for(const [lo,hi] of [[0.3,0.7],[0.4,0.6]]){const g=[],kg=[];
 for(const [t,m] of Object.entries(A)){const c=[...(C[t]||[]),...((L[t]||{}).c||[])].find(x=>x[0]===sec);if(!c||!c[1]||!c[2])continue;let Y=0,N=0,Yd=0,Nd=0;for(let i=0;i<9;i++){Y+=m.A[i][0];N+=m.A[i][1];Yd+=m.A[i][2];Nd+=m.A[i][3]}
  const big=(Y-Yd)>=(N-Nd)?1:-1,res=m.res==='yes'?1:-1,ya=c[1],na=+(1-c[2]).toFixed(2),p=big>0?ya:na,q=big>0?na:ya;if(p>=lo&&p<=hi){g.push({t:m.o,p,won:big===res});kg.push({t:m.o,p:q,won:big!==res});}}
 g.sort((a,b)=>a.t-b.t);const n=g.length,th=[0,1,2].map(i=>pn(g.slice(Math.floor(i*n/3),Math.floor((i+1)*n/3))).toFixed(1));
 let beat=0;for(let s=0;s<2000;s++){const r=g.map(b=>Math.random()<0.5?b:{p:+(1-b.p+0.01).toFixed(2),won:!b.won});if(pn(r)>=pn(g))beat++;}
 console.log(`${nm} left, close ${lo*100}-${hi*100}c: crowd-cheap side ${n} bets won ${(100*g.filter(b=>b.won).length/n).toFixed(0)}% paid ${(100*g.reduce((s,b)=>s+b.p,0)/n).toFixed(0)}c -> ${pn(g).toFixed(1)}c/bet thirds ${th.join(' / ')} luck ${(100*beat/2000).toFixed(0)}% | Kalshi side ${pn(kg).toFixed(1)}c`);}
