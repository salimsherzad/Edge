// KALSHI PAYOUT-OWED TEST (Dec 9, Salim: "it's not how many contracts, it's which side people bought CHEAP: a cheap contract pays 3-4x,
// so Kalshi's side pays more there; count the price"). Per side: payout owed if that side wins = contracts - dollars paid (the takers' profit).
// Rule: bet the side with the SMALLER payout owed (Kalshi's side). Compared with simply buying the favorite at the same moment (same markets).
// Data: flow_agg.mjs (taker contracts + dollars per minute, 0-8) + flow_c15.mjs (real 1-min asks). Usage: node payout_test.cjs <dir with flow/>
const fs=require('fs');const S=process.argv[2];
const load=re=>{const a={};for(const f of fs.readdirSync(S))if(re.test(f))Object.assign(a,JSON.parse(fs.readFileSync(S+'/'+f)));return a};
const A=load(/^agg15_/),C=JSON.parse(fs.readFileSync(S+'/c15.json'));const E=require('../../engine.js');
const B1=fs.existsSync(S+'/btc1m.json')?new Map(JSON.parse(fs.readFileSync(S+'/btc1m.json')).map(r=>[r[0],r])):new Map();
// minutes rule (the app's KALSHI FAVORS 15-min call): segments E.KT_SEGS, price side at 6:00 left
const ktOf=m=>{const mm=[];for(let i=0;i<9;i++){const x=B1.get(m.o+60*i);if(!x)return null;mm.push(x)}const sg=E.KT_SEGS.map(ix=>{let u=0,d=0,dist=0,l=null;for(const i of ix){const x=mm[i],q=E.minuteShare(x[1],x[2],x[3],x[4],m.k);u+=q.up;d+=1-q.up;dist+=q.dist;l=q.last}return E.ktSeg(u,d,dist,l,m.k)});
 const pre=E.ktCall(sg,true),same=(mm[8][4]>=m.k?1:-1)===pre.d,k=E.ktCall(sg,same);return {d:k.d,grade:k.grade||(same?'lean':'leanOther'),sh:sg.reduce((a,x)=>a+(x.d===k.d?x.share:1-x.share),0)/3};};
const fee=a=>Math.ceil(7*a*(1-a))/100,pn=a=>a.length?a.reduce((s,x)=>s+(x.won?1:0)-x.ask-fee(x.ask),0)/a.length*100:NaN,f=v=>isNaN(v)?'  -  ':(v>=0?'+':'')+v.toFixed(1);
const pc=a=>a.length?(100*a.filter(x=>x.won).length/a.length).toFixed(0)+'%':'-';
const thirds=a=>{const s=[...a].sort((x,y)=>x.t-y.t),n=s.length;return [0,1,2].map(i=>f(pn(s.slice(Math.floor(i*n/3),Math.floor((i+1)*n/3))))).join(' / ')};
const row=(nm,a)=>console.log('  '+nm.padEnd(58),String(a.length).padStart(4),'won',pc(a).padStart(4),'paid',a.length?(100*a.reduce((s,x)=>s+x.ask,0)/a.length).toFixed(0)+'c':'-','->',f(pn(a)).padStart(5),'c/bet | thirds',thirds(a));
for(const [dec,nm] of [[540,'6:00 left (what the box locks)'],[480,'7:00 left']]){const R=[];
 for(const [t,m] of Object.entries(A)){const c=(C[t]||[]).find(x=>x[0]===dec);if(!c||!c[1]||!c[2])continue;let Y=0,N=0,Yd=0,Nd=0;for(let i=0;i<dec/60;i++){Y+=m.A[i][0];N+=m.A[i][1];Yd+=m.A[i][2];Nd+=m.A[i][3]}
  if(Y+N<100)continue;const res=m.res==='yes'?1:-1,ya=c[1],na=+(1-c[2]).toFixed(2),PU=Y-Yd,PD=N-Nd,mid=(ya+1-na)/2;
  R.push({t:m.o,res,ya,na,PU,PD,owe:(PU-PD)/(PU+PD||1),fav:mid>=0.5?1:-1,favP:Math.max(mid,1-mid),avgU:Yd/(Y||1),avgD:Nd/(N||1),kt:dec===540?ktOf(m):null});}
 const bet=(x,d)=>({t:x.t,ask:d>0?x.ya:x.na,won:d===x.res});const ok=b=>b.ask>=0.05&&b.ask<=0.95;
 console.log(`\n15-MIN, decide at ${nm}: ${R.length} markets, ${new Date(Math.min(...R.map(x=>x.t))*1e3).toISOString().slice(0,10)} to ${new Date(Math.max(...R.map(x=>x.t))*1e3).toISOString().slice(0,10)}`);
 const big=x=>Math.sign(x.owe);
 console.log('  side Kalshi would pay MORE on (bigger payout owed) won:',pc(R.map(x=>({won:big(x)===x.res}))),'| it was the cheap (non-favorite) side in',pc(R.map(x=>({won:big(x)===-x.fav}))),'of markets');
 console.log('  avg price people paid: on the side with bigger payout owed',(100*R.reduce((s,x)=>s+(big(x)>0?x.avgU:x.avgD),0)/R.length).toFixed(0)+'c, other side',(100*R.reduce((s,x)=>s+(big(x)>0?x.avgD:x.avgU),0)/R.length).toFixed(0)+'c');
 row('BASELINE: buy the favorite (any market)',R.map(x=>bet(x,x.fav)).filter(ok));
 for(const th of [0,0.2,0.4,0.6]){const g=R.filter(x=>Math.abs(x.owe)>=th);row(`SALIM: side Kalshi pays LESS on, gap>=${th*100}%`,g.map(x=>bet(x,-big(x))).filter(ok));row(`   follow the side Kalshi pays MORE on, gap>=${th*100}%`,g.map(x=>bet(x,big(x))).filter(ok));}
 console.log('  -- split by how expensive the favorite is (= how far price is from the line) --');
 for(const [lo,hi] of [[0.5,0.6],[0.6,0.7],[0.7,0.8],[0.8,0.9],[0.9,0.99]]){const g=R.filter(x=>x.favP>=lo&&x.favP<hi);
  row(`fav ${lo*100}-${hi*100}c: buy favorite (all)`,g.map(x=>bet(x,x.fav)).filter(ok));
  row(`fav ${lo*100}-${hi*100}c: favorite AND Kalshi pays less on it`,g.filter(x=>-big(x)===x.fav).map(x=>bet(x,x.fav)).filter(ok));
  row(`fav ${lo*100}-${hi*100}c: favorite, payout gap>=40% against cheap side`,g.filter(x=>-big(x)===x.fav&&Math.abs(x.owe)>=0.4).map(x=>bet(x,x.fav)).filter(ok));
  row(`fav ${lo*100}-${hi*100}c: cheap side when Kalshi pays less on IT`,g.filter(x=>-big(x)===-x.fav).map(x=>bet(x,-x.fav)).filter(ok));}
 if(dec===540){console.log('  -- MINUTES RULE (Kalshi favors time call) + payout owed --');const K=R.filter(x=>x.kt);
  for(const gr of [['A','B'],['A'],['B'],['C'],['lean'],['leanOther']]){const g=K.filter(x=>gr.includes(x.kt.grade));row(`minutes rule ${gr.join('+')}: alone`,g.map(x=>bet(x,x.kt.d)).filter(ok));row(`minutes rule ${gr.join('+')}: + Kalshi pays LESS on that side`,g.filter(x=>-big(x)===x.kt.d).map(x=>bet(x,x.kt.d)).filter(ok));row(`minutes rule ${gr.join('+')}: + Kalshi pays MORE on that side`,g.filter(x=>big(x)===x.kt.d).map(x=>bet(x,x.kt.d)).filter(ok));}
  const close=K.filter(x=>x.kt.sh<0.65);row('CLOSE minutes (avg time share <65%): minutes side',close.map(x=>bet(x,x.kt.d)).filter(ok));row('CLOSE minutes: side Kalshi pays LESS on',close.map(x=>bet(x,-big(x))).filter(ok));row('CLOSE minutes: favorite by price',close.map(x=>bet(x,x.fav)).filter(ok));}
 // luck check: shuffle the payout sign within price bands, best-rule distribution
 const rule=Rr=>pn(Rr.filter(x=>Math.abs(x.owe)>=0.4).map(x=>bet(x,-Math.sign(x.owe))).filter(ok));const real=rule(R);let beat=0;const NS=500;
 for(let s=0;s<NS;s++){const bands={};for(const x of R){const k=Math.floor(x.favP*10);(bands[k]=bands[k]||[]).push(x.owe)}for(const k in bands)bands[k].sort(()=>Math.random()-0.5);const idx={};
  const Rs=R.map(x=>{const k=Math.floor(x.favP*10);idx[k]=(idx[k]||0);return {...x,owe:bands[k][idx[k]++]}});if(rule(Rs)>=real)beat++;}
 console.log(`  luck check (gap>=40%, Kalshi-pays-less side): real ${f(real)}c; shuffled payout within price bands beat it ${(100*beat/NS).toFixed(0)}% of the time`);}
