// DOES KALSHI "CLOSE IT IN ITS OWN FAVOR" IN THE LAST MINUTES? (Dec 9, Salim). 15-min BTC windows, real Kalshi data.
// Kalshi's side = the side whose winners would be paid LESS (payout owed = contracts - dollars paid, taker trades minutes 0-8).
// Test 1: when the official settlement disagrees with Coinbase (late flips), who did it hurt? Manipulation in Kalshi's favor -> flips
//         mostly against the big-payout side. Test 2: in the last 3/2/1 minutes, does the big-payout side win LESS than its Kalshi price says?
// Data: flow_agg.mjs, late-minute candles + official expiration value (late_*.json), Coinbase 1-min (btc1m.json). Usage: node last_minute_test.cjs <dir>
const fs=require('fs');const S=process.argv[2];
const load=re=>{const a={};for(const f of fs.readdirSync(S))if(re.test(f))Object.assign(a,JSON.parse(fs.readFileSync(S+'/'+f)));return a};
const A=load(/^agg15_/),L=load(/^late(_\d+)?\.json$/),B=new Map(JSON.parse(fs.readFileSync(S+'/btc1m.json')).map(r=>[r[0],r]));
const fee=a=>Math.ceil(7*a*(1-a))/100,pc=(w,n)=>n?(100*w/n).toFixed(0)+'%':'-';const R=[];
for(const [t,m] of Object.entries(A)){const l=L[t];if(!l||!l.exp)continue;let Y=0,N=0,Yd=0,Nd=0;for(let i=0;i<9;i++){Y+=m.A[i][0];N+=m.A[i][1];Yd+=m.A[i][2];Nd+=m.A[i][3]}
 const big=(Y-Yd)>=(N-Nd)?1:-1,res=m.res==='yes'?1:-1,exp=+l.exp,last=B.get(m.o+840),pre=B.get(m.o-60);
 const cbEnd=last?(last[1]+last[2]+last[3]+last[4])/4:null,cbStart=pre?(pre[1]+pre[2]+pre[3]+pre[4])/4:null;
 const ask=sec=>{const c=(l.c||[]).find(x=>x[0]===sec);return c&&c[1]&&c[2]?{y:c[1],n:+(1-c[2]).toFixed(3)}:null};
 R.push({t:m.o,k:m.k,res,big,exp,cbEnd,cbStart,a3:ask(720),a2:ask(780),a1:ask(840),gap:(Y-Yd+N-Nd)?Math.abs((Y-Yd)-(N-Nd))/((Y-Yd)+(N-Nd)):0});}
console.log(`${R.length} windows ${new Date(Math.min(...R.map(x=>x.t))*1e3).toISOString().slice(0,10)} to ${new Date(Math.max(...R.map(x=>x.t))*1e3).toISOString().slice(0,10)}`);
// sanity: official value vs strike = result
console.log('official settlement value matches the result in',pc(R.filter(x=>(x.exp>=x.k?1:-1)===x.res).length,R.length));
console.log('big-payout side (crowd bought cheap) won',pc(R.filter(x=>x.big===x.res).length,R.length),'| Kalshi side won',pc(R.filter(x=>x.big!==x.res).length,R.length));
// Test 1: Coinbase (last-minute average vs line) vs official result
const cb=R.filter(x=>x.cbEnd&&x.k);const dis=cb.filter(x=>(x.cbEnd>=x.k?1:-1)!==x.res);
console.log(`\nTEST 1 - Coinbase says one way, official result the other: ${dis.length} of ${cb.length} (${pc(dis.length,cb.length)})`);
console.log('  of those flips, went AGAINST the big-payout side (good for "Kalshi"):',pc(dis.filter(x=>x.res!==x.big).length,dis.length),`(${dis.filter(x=>x.res!==x.big).length}/${dis.length}; 50% = random)`);
console.log('  avg distance Coinbase-vs-line in those flips: $'+(dis.reduce((s,x)=>s+Math.abs(x.cbEnd-x.k),0)/(dis.length||1)).toFixed(0),'| official minus Coinbase avg: $'+(cb.reduce((s,x)=>s+(x.exp-x.cbEnd),0)/cb.length).toFixed(1),'(abs $'+(cb.reduce((s,x)=>s+Math.abs(x.exp-x.cbEnd),0)/cb.length).toFixed(1)+')');
// signed: official - coinbase toward Kalshi's side?
const tw=cb.map(x=>(x.exp-x.cbEnd)*(-x.big));console.log('  official vs Coinbase, pushed toward Kalshi side by avg $'+(tw.reduce((a,b)=>a+b,0)/tw.length).toFixed(2),'(0 = no push); toward Kalshi side in',pc(tw.filter(v=>v>0).length,tw.length));
// Test 2: late calibration, big-payout side vs its price
console.log('\nTEST 2 - last minutes: does the big-payout side win less than its Kalshi price says? (buy at the ask, fee incl.)');
for(const [k,nm] of [['a3','3:00 left'],['a2','2:00 left'],['a1','1:00 left']]){for(const [lo,hi,bn] of [[0.02,0.98,'all prices'],[0.3,0.7,'close (30-70c)'],[0.1,0.3,'cheap 10-30c'],[0.7,0.9,'favorite 70-90c']]){
  const g=R.filter(x=>x[k]).map(x=>{const p=x.big>0?x[k].y:x[k].n;return {p,won:x.big===x.res}}).filter(b=>b.p>=lo&&b.p<=hi);
  const h=R.filter(x=>x[k]).map(x=>{const p=x.big>0?x[k].n:x[k].y;return {p,won:x.big!==x.res}}).filter(b=>b.p>=lo&&b.p<=hi);
  const st=a=>a.length?`${String(a.length).padStart(3)} paid ${(100*a.reduce((s,b)=>s+b.p,0)/a.length).toFixed(0)}c won ${pc(a.filter(b=>b.won).length,a.length).padStart(4)} -> ${((a.reduce((s,b)=>s+(b.won?1:0)-b.p-fee(b.p),0)/a.length)*100).toFixed(1)}c/bet`:'  -';
  console.log(`  ${nm} ${bn.padEnd(16)} big-payout side: ${st(g).padEnd(40)} | Kalshi side: ${st(h)}`);}}
// thirds + luck check for the one lead (big-payout side, close 30-70c, late)
console.log('\nLEAD CHECK (big-payout side when price is close, 30-70c): thirds and luck');
for(const [k,nm] of [['a3','3:00 left'],['a2','2:00 left'],['a1','1:00 left']]){const g=R.filter(x=>x[k]).map(x=>({t:x.t,p:x.big>0?x[k].y:x[k].n,won:x.big===x.res,x})).filter(b=>b.p>=0.3&&b.p<=0.7).sort((a,b)=>a.t-b.t);
 const pn=a=>a.length?(a.reduce((s,b)=>s+(b.won?1:0)-b.p-fee(b.p),0)/a.length*100):NaN;const n=g.length,th=[0,1,2].map(i=>pn(g.slice(Math.floor(i*n/3),Math.floor((i+1)*n/3))).toFixed(1));
 let beat=0;for(let s=0;s<2000;s++){const r=g.map(b=>{const side=Math.random()<0.5;return {p:side?b.p:+(1-b.p+0.01).toFixed(2),won:side?b.won:!b.won}});if(pn(r)>=pn(g))beat++;}
 console.log(`  ${nm}: ${n} bets ${pn(g).toFixed(1)}c/bet, thirds ${th.join(' / ')}; random side did as well ${(100*beat/2000).toFixed(0)}% of the time`);}
