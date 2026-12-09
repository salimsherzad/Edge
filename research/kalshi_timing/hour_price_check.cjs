// 1-HOUR PRICE CHECK TEST (Dec 9, Salim: "same as the 15-min box, pop up BET UP / DOWN at 5-6 minutes left"). KXBTCD hourly, rung nearest
// the line. Crowd-cheap side = bigger payout owed (taker contracts - dollars, 5-min buckets before the decision). Bet only when close (30-70c).
// Data: flowh2.mjs. Usage: node hour_price_check.cjs <dir>
const fs=require('fs');const S=process.argv[2];const H={};for(const f of fs.readdirSync(S))if(/^aggH_/.test(f))Object.assign(H,JSON.parse(fs.readFileSync(S+'/'+f)));
const fee=p=>Math.ceil(7*p*(1-p))/100,pn=a=>a.length?a.reduce((s,b)=>s+(b.won?1:0)-b.p-fee(b.p),0)/a.length*100:NaN;
const LH={};for(const f of fs.readdirSync(S))if(/^lateh_/.test(f))Object.assign(LH,JSON.parse(fs.readFileSync(S+'/'+f)));for(const [e,c] of Object.entries(LH))if(H[e])H[e].c=[...(H[e].c||[]),...c];
console.log(Object.keys(H).length,'hours');
const th=g=>{g.sort((a,b)=>a.t-b.t);const n=g.length;return [0,1,2].map(i=>pn(g.slice(Math.floor(i*n/3),Math.floor((i+1)*n/3))).toFixed(1)).join(' / ')};
const luck=g=>{let b=0;for(let s=0;s<2000;s++){const r=g.map(x=>Math.random()<0.5?x:{p:+(1-x.p+0.01).toFixed(2),won:!x.won});if(pn(r)>=pn(g))b++}return (100*b/2000).toFixed(0)+'%'};
const st=(nm,g)=>console.log('  '+nm.padEnd(34),String(g.length).padStart(4),'won',g.length?(100*g.filter(b=>b.won).length/g.length).toFixed(0)+'%':'-','paid',g.length?(100*g.reduce((s,b)=>s+b.p,0)/g.length).toFixed(0)+'c':'-','->',pn(g).toFixed(1),'c/bet | thirds',th(g),'| luck',luck(g));
for(const [sec,nm] of [[1800,'30:00'],[2400,'20:00'],[2700,'15:00'],[3000,'10:00'],[3240,'6:00'],[3300,'5:00'],[3420,'3:00']]){const nb=Math.min(10,Math.floor(sec/300));
 const cc=[],kk=[],fv=[],cc4=[];
 for(const m of Object.values(H)){const c=(m.c||[]).find(x=>x[0]===sec);if(!c||!c[1]||!c[2])continue;let Y=0,N=0,Yd=0,Nd=0;for(let i=0;i<nb;i++){Y+=m.A[i][0];N+=m.A[i][1];Yd+=m.A[i][2];Nd+=m.A[i][3]}if(Y+N<50)continue;
  const big=(Y-Yd)>=(N-Nd)?1:-1,res=m.res==='yes'?1:-1,ya=c[1],na=+(1-c[2]).toFixed(2),p=big>0?ya:na,q=big>0?na:ya,fav=(ya+c[2])/2>=0.5?1:-1;
  if(p>=0.3&&p<=0.7){cc.push({t:m.h0,p,won:big===res});kk.push({t:m.h0,p:q,won:big!==res});}if(p>=0.4&&p<=0.6)cc4.push({t:m.h0,p,won:big===res});
  const fp=fav>0?ya:na;if(fp>=0.05&&fp<=0.95)fv.push({t:m.h0,p:fp,won:fav===res});}
 console.log(`\n${nm} left (flow from minutes 0-${nb*5})`);st('crowd-cheap side, close 30-70c',cc);st('crowd-cheap side, close 40-60c',cc4);st("Kalshi's side, close 30-70c",kk);st('favorite (any price)',fv);}
