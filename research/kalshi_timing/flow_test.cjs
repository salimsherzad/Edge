// KALSHI BET FLOW TEST (Dec 9): taker UP/DOWN contracts and dollars vs result, at real Kalshi asks. Data: flow_agg.mjs (15 min), flowh.mjs (1 hour), flow_c15.mjs (asks).
const fs=require('fs');const E=require('../../engine.js');const S=process.argv[2]+'/flow',K=process.argv[2];
const load=re=>{const a={};for(const f of fs.readdirSync(S))if(re.test(f))Object.assign(a,JSON.parse(fs.readFileSync(S+'/'+f)));return a};
const fee=a=>Math.ceil(7*a*(1-a))/100,pn=a=>a.length?a.reduce((s,x)=>s+(x.won?1:0)-x.ask-fee(x.ask),0)/a.length*100:NaN,f=v=>isNaN(v)?'-':(v>=0?'+':'')+v.toFixed(1),pc=a=>a.length?(100*a.filter(x=>x.won).length/a.length).toFixed(0)+'%':'-';
const B=JSON.parse(fs.readFileSync(K+'/kt/btc1m_120.json')),at=new Map(B.map(r=>[r[0],r]));
const halves=(a,fn)=>{const s=[...a].sort((x,y)=>x.t-y.t),m=s[Math.floor(s.length/2)]?.t;return [s.filter(x=>x.t<m),s.filter(x=>x.t>=m)].map(fn).join('/')};
const row=(nm,a)=>console.log('  '+nm.padEnd(46),String(a.length).padStart(4),'won',pc(a).padStart(4),'paid',a.length?(100*a.reduce((s,x)=>s+x.ask,0)/a.length).toFixed(0)+'c':'-','->',f(pn(a)).padStart(5),'c | halves',halves(a,b=>f(pn(b))));
// ---------- 15 min ----------
const A=load(/^agg15_/),C=fs.existsSync(S+'/c15.json')?JSON.parse(fs.readFileSync(S+'/c15.json')):{};
for(const [dec,nm] of [[540,'6:00 left (flow minutes 0-8)'],[480,'7:00 left (flow 0-7)']]){const R=[];
 for(const [t,m] of Object.entries(A)){const c=(C[t]||[]).find(x=>x[0]===dec);if(!c||!c[1]||!c[2])continue;const nmin=dec/60;let Y=0,N=0,Yd=0,Nd=0;for(let i=0;i<nmin;i++){Y+=m.A[i][0];N+=m.A[i][1];Yd+=m.A[i][2];Nd+=m.A[i][3]}
  const res=m.res==='yes'?1:-1,imb=(Y-N)/(Y+N||1),imbd=(Yd-Nd)/(Yd+Nd||1),ya=c[1],na=+(1-c[2]).toFixed(2),priceSide=(ya+ (1-na))/2>=0.5?1:-1;
  // KT time side (segments 11-9/9-7/8-6) if Coinbase 1-min available
  let kt=null;const mm=[];for(let i=0;i<9;i++){const x=at.get(m.o+60*i);if(!x)break;mm.push(x)}if(mm.length===9){const sg=E.KT_SEGS.map(ix=>{let u=0,d=0,l=null;for(const i of ix){const x=mm[i],q=E.minuteShare(x[1],x[2],x[3],x[4],m.k);u+=q.up;d+=q.dist;l=q.last}return E.ktSeg(u,ix.length-u,d,l,m.k)});const pre=E.ktCall(sg,true),same=(mm[8][4]>=m.k?1:-1)===pre.d;kt=E.ktCall(sg,same)}
  const mid=(ya+(1-na))/2,ex=(Yd/(Yd+Nd||1))-mid;R.push({t:m.o,res,imb,imbd,ya,na,priceSide,kt,ex});}
 const bet=(x,d)=>({t:x.t,ask:d>0?x.ya:x.na,won:d===x.res});const ok=b=>b.ask>=0.15&&b.ask<=0.92;
 console.log(`\n15-MIN, decide at ${nm}: ${R.length} markets (${new Date(Math.min(...R.map(x=>x.t))*1e3).toISOString().slice(0,16)} to ${new Date(Math.max(...R.map(x=>x.t))*1e3).toISOString().slice(0,16)})`);
 console.log('  how often the side with MORE taker contracts won:',pc(R.map(x=>({won:Math.sign(x.imb)===x.res}))),'| more taker $:',pc(R.map(x=>({won:Math.sign(x.imbd)===x.res}))),'| flow side = price side:',pc(R.map(x=>({won:Math.sign(x.imb)===x.priceSide}))));
 for(const th of [0,0.1,0.2,0.3]){row(`FOLLOW more-contracts side, |imb|>=${th}`,R.filter(x=>Math.abs(x.imb)>=th).map(x=>bet(x,Math.sign(x.imb))).filter(ok));row(`FADE (Salim: other side), |imb|>=${th}`,R.filter(x=>Math.abs(x.imb)>=th).map(x=>bet(x,-Math.sign(x.imb))).filter(ok));}
 for(const th of [0,0.2])row(`FOLLOW more-$ side, |imb$|>=${th}`,R.filter(x=>Math.abs(x.imbd)>=th).map(x=>bet(x,Math.sign(x.imbd))).filter(ok)),row(`FADE more-$ side, |imb$|>=${th}`,R.filter(x=>Math.abs(x.imbd)>=th).map(x=>bet(x,-Math.sign(x.imbd))).filter(ok));
 for(const th of [0.03,0.06,0.1])row(`FOLLOW extra $ pressure vs price, >=${th}`,R.filter(x=>Math.abs(x.ex)>=th).map(x=>bet(x,Math.sign(x.ex))).filter(ok)),row(`FADE extra $ pressure, >=${th}`,R.filter(x=>Math.abs(x.ex)>=th).map(x=>bet(x,-Math.sign(x.ex))).filter(ok));
 if(dec===540){const kk=R.filter(x=>x.kt&&x.kt.agree===3&&x.kt.grade!=='C');row('KT A+B alone (same markets)',kk.map(x=>bet(x,x.kt.d)).filter(ok));row('KT A+B + flow AGREES',kk.filter(x=>Math.sign(x.imb)===x.kt.d).map(x=>bet(x,x.kt.d)).filter(ok));row('KT A+B + flow AGAINST',kk.filter(x=>Math.sign(x.imb)!==x.kt.d).map(x=>bet(x,x.kt.d)).filter(ok));}}
// ---------- hourly ----------
const H=load(/^aggH_/);
for(const [off,nb,nm] of [[2700,9,'15:00 left (flow 0-45 min)'],[3000,10,'10:00 left (flow 0-50 min)']]){const R=[];
 for(const [e,m] of Object.entries(H)){const c=(m.c||[]).find(x=>x[0]===off);if(!c||!c[1]||!c[2])continue;let Y=0,N=0;for(let i=0;i<nb;i++){Y+=m.A[i][0];N+=m.A[i][1]}
  const res=m.res==='yes'?1:-1;let kt=null;const segs=[1200,1800,2400].map(a=>{let u=0,d=0,l=null,n=0;for(let t=m.h0+a;t<m.h0+a+300;t+=60){const x=at.get(t);if(!x)continue;const q=E.minuteShare(x[1],x[2],x[3],x[4],m.k);u+=q.up;d+=q.dist;l=q.last;n++}return n?E.ktSeg(u,n-u,d,l,m.k):null});
  const b15=at.get(m.h0+2640);if(segs.every(Boolean)&&b15){const pre=E.ktCall(segs,true,E.KTH_RATES),same=(b15[4]>=m.k?1:-1)===pre.d;kt=E.ktCall(segs,same,E.KTH_RATES)}
  R.push({t:m.h0,res,imb:(Y-N)/(Y+N||1),ya:c[1],na:+(1-c[2]).toFixed(2),kt,vol:Y+N});}
 const bet=(x,d)=>({t:x.t,ask:d>0?x.ya:x.na,won:d===x.res});const ok=b=>b.ask>=0.15&&b.ask<=0.92;
 console.log(`\nHOURLY (rung nearest the line), decide at ${nm}: ${R.length} hours`);
 console.log('  side with MORE taker contracts won:',pc(R.map(x=>({won:Math.sign(x.imb)===x.res}))));
 for(const th of [0,0.1,0.2,0.3]){row(`FOLLOW more-contracts side, |imb|>=${th}`,R.filter(x=>Math.abs(x.imb)>=th).map(x=>bet(x,Math.sign(x.imb))).filter(ok));row(`FADE (other side), |imb|>=${th}`,R.filter(x=>Math.abs(x.imb)>=th).map(x=>bet(x,-Math.sign(x.imb))).filter(ok));}
 const kk=R.filter(x=>x.kt&&x.kt.agree===3&&x.kt.grade!=='C');row('KTH A+B alone',kk.map(x=>bet(x,x.kt.d)).filter(ok));row('KTH A+B + flow AGREES',kk.filter(x=>Math.sign(x.imb)===x.kt.d).map(x=>bet(x,x.kt.d)).filter(ok));row('KTH A+B + flow AGAINST',kk.filter(x=>Math.sign(x.imb)!==x.kt.d).map(x=>bet(x,x.kt.d)).filter(ok));}
