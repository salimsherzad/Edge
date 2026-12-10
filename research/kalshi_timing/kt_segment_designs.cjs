// KALSHI FAVORS 15-min segment designs (Dec 9): accuracy on 120 days of Coinbase 1-min + money at real Kalshi asks (70 days), A+B bets only.
// Usage: node kt_segment_designs.cjs <dir with kt/btc1m_120.json, kt/btc1m.json, kt/candles.json, kt/markets.json>
const fs=require('fs');const E=require('../../engine.js');const S=process.argv[2];
const seg=(a,b)=>{const r=[];for(let i=15-a;i<=14-b;i++)r.push(i);return r}; // minutes LEFT a..b -> minute indexes
const D={'OLD 13-12/10-9/8-7 (1m), decide 7':[[2],[5],[7]],'OLD 13-12/10-9/8-7 (1m), decide 6 (real robot)':[[2],[5],[7,]],
 'NOW 11-9/9-7/8-6 (2m), decide 6':[seg(11,9),seg(9,7),seg(8,6)],
 'A 15-12/12-9/9-6 (3m), decide 6':[seg(15,12),seg(12,9),seg(9,6)],
 'B 15-12/12-9/9-5, decide 5':[seg(15,12),seg(12,9),seg(9,5)],
 'C 14-11/11-8/8-5 (3m), decide 5':[seg(14,11),seg(11,8),seg(8,5)],
 'D 14-11/11-9/8-6, decide 6':[seg(14,11),seg(11,9),seg(8,6)],
 'SALIM 13-11/10-8/8-6 (2m), decide 6':[seg(13,11),seg(10,8),seg(8,6)]};
const DEC={};const dec=segs=>DEC[JSON.stringify(segs)]||Math.max(...segs.flat())+1; // decision = minute index after last segment
// 120-day accuracy (Coinbase open as line)
const B=JSON.parse(fs.readFileSync(S+'/kt/btc1m_120.json')),at=new Map(B.map(r=>[r[0],r]));
const W=[];for(const r of B){const w0=r[0];if(w0%900)continue;const m=[];let ok=true;for(let i=0;i<15;i++){const x=at.get(w0+60*i);if(!x){ok=false;break}m.push(x)}if(!ok)continue;const k=m[0][1];if(m[14][4]===k)continue;W.push({w0,m,k,res:m[14][4]>=k?1:-1})}
const call=(m,k,segs)=>{const sg=segs.map(ix=>{let u=0,dist=0,last=null;for(const i of ix){const x=m[i];const q=E.minuteShare(x[1],x[2],x[3],x[4],k);u+=q.up;dist+=q.dist;last=q.last}return E.ktSeg(u,ix.length-u,dist,last,k)});const d=dec(segs),pre=E.ktCall(sg,true),same=(m[d-1][4]>=k?1:-1)===pre.d;return E.ktCall(sg,same)};
// Kalshi money (70 days)
const B7=JSON.parse(fs.readFileSync(S+'/kt/btc1m.json')),at7=new Map(B7.map(r=>[r[0],r]));const C=JSON.parse(fs.readFileSync(S+'/kt/candles.json'));const M=JSON.parse(fs.readFileSync(S+'/kt/markets.json')).filter(m=>m.res==='yes'||m.res==='no').sort((a,b)=>Date.parse(a.o)-Date.parse(b.o));
DEC[JSON.stringify([[2],[5],[7,]])]=9;const fee=a=>Math.ceil(7*a*(1-a))/100,pn=a=>a.length?a.reduce((s,x)=>s+(x.won?1:0)-x.ask-fee(x.ask),0)/a.length*100:NaN,f=v=>(v>=0?'+':'')+v.toFixed(1);
for(const [nm,segs] of Object.entries(D)){const d=dec(segs);
 const R=W.map(w=>({t:w.w0,...call(w.m,w.k,segs),res:w.res})).map(x=>({...x,won:x.d===x.res}));const a3=R.filter(x=>x.agree===3);
 const pc=a=>(100*a.filter(x=>x.won).length/a.length).toFixed(1);
 const K=[];for(const m of M){const o=Date.parse(m.o)/1000,mm=[];let ok=true;for(let i=0;i<d;i++){const x=at7.get(o+60*i);if(!x){ok=false;break}mm.push(x)}if(!ok)continue;const c=(C[m.t]||[]).find(x=>x[0]===o+60*d);if(!c||!c[1]||!c[2])continue;
  const kc=call(mm,m.k,segs);if(kc.agree!==3)continue;const ask=kc.d>0?c[1]:+(1-c[2]).toFixed(2);if(ask<0.15||ask>0.92)continue;K.push({t:o,g:kc.grade,won:kc.d===(m.res==='yes'?1:-1),ask})}
 const t1=K[Math.floor(K.length/3)].t,t2=K[Math.floor(2*K.length/3)].t,AB=K.filter(x=>x.g!=='C');
 console.log(`${nm.padEnd(36)} | right ${pc(R)}% | 3/3 ${pc(a3)}% on ${(100*a3.length/R.length).toFixed(0)}% | A ${pc(R.filter(x=>x.grade==='A'))}% | KALSHI A+B: ${AB.length} bets won ${pc(AB)}% at ${(100*AB.reduce((s,x)=>s+x.ask,0)/AB.length).toFixed(0)}c -> ${f(pn(AB))}c/bet, thirds ${[AB.filter(x=>x.t<t1),AB.filter(x=>x.t>=t1&&x.t<t2),AB.filter(x=>x.t>=t2)].map(a=>f(pn(a))).join(' / ')}`)}
