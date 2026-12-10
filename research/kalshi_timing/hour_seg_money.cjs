// Dec 9 (Salim: 1-hour box on 13-11 / 10-8 / 8-6 min left, decide 6:00 left). Money at real Kalshi KXBTCD asks (rung nearest the app's
// 1-hour line, within $60), A+B bets (3/3, not C), fee rounded up, robot's 15-92c ask band; current 40-35/30-25/20-15 @ 15:00 left vs Salim's.
// Usage: node hour_seg_money.cjs <btc1m.json> <hourpx.json: {event:{h0,line,k,res,c:[[secFromH0, yesAsk, yesBid]]}}>
const fs=require('fs');const E=require('../../engine.js');const B=JSON.parse(fs.readFileSync(process.argv[2])),at=new Map(B.map(r=>[r[0],r]));const H=Object.values(JSON.parse(fs.readFileSync(process.argv[3])));
const fee=a=>Math.ceil(7*a*(1-a))/100,pn=a=>a.length?a.reduce((s,x)=>s+(x.won?1:0)-x.ask-fee(x.ask),0)/a.length*100:NaN,f=v=>isNaN(v)?'-':(v>=0?'+':'')+v.toFixed(1);
const luck=g=>{let b=0;for(let s=0;s<2000;s++){const r=g.map(x=>Math.random()<0.5?x:{ask:+(1-x.ask+0.01).toFixed(2),won:!x.won});if(pn(r)>=pn(g))b++}return (100*b/2000).toFixed(0)+'%'};
const D={'NOW 40-35/30-25/20-15, decide 15:00':[[[40,35],[30,25],[20,15]],15],'SALIM 13-11/10-8/8-6, decide 6:00':[[[13,11],[10,8],[8,6]],6]};
for(const [nm,[segs,dec]] of Object.entries(D)){const all=[],band=[];let skipped=0;
 for(const h of H){const m=[];let ok=true;for(let i=0;i<60-dec;i++){const x=at.get(h.h0+60*i);if(!x){ok=false;break}m.push(x)}if(!ok)continue;
  const S=segs.map(([a,b])=>{let u=0,dist=0,last=null,n=0;for(let i=60-a;i<60-b;i++){const x=m[i],q=E.minuteShare(x[1],x[2],x[3],x[4],h.line);u+=q.up;dist+=q.dist;last=q.last;n++}return E.ktSeg(u,n-u,dist,last,h.line)});
  const pre=E.ktCall(S,true),same=(m[60-dec-1][4]>=h.line?1:-1)===pre.d,kc=E.ktCall(S,same,E.KTH_RATES);if(kc.agree!==3||kc.grade==='C')continue;
  const c=h.c.find(x=>x[0]===3600-60*dec);if(!c||!c[1]||!c[2]){skipped++;continue}const ask=kc.d>0?c[1]:+(1-c[2]).toFixed(2);const b={t:h.h0,ask,won:kc.d===(h.res==='yes'?1:-1),g:kc.grade};
  if(ask>0&&ask<1)all.push(b);if(ask>=0.15&&ask<=0.92)band.push(b)}
 const th=g=>{g.sort((a,b)=>a.t-b.t);const n=g.length;return [0,1,2].map(i=>f(pn(g.slice(Math.floor(i*n/3),Math.floor((i+1)*n/3))))).join(' / ')};
 const st=(l,g)=>console.log('  '+l.padEnd(26),String(g.length).padStart(5),'won',(100*g.filter(x=>x.won).length/g.length).toFixed(1)+'%','paid',(100*g.reduce((s,x)=>s+x.ask,0)/g.length).toFixed(0)+'c','->',f(pn(g)),'c/bet | thirds',th(g),'| luck',luck(g));
 console.log(nm,`(${H.length} hours with prices, ${skipped} no quote)`);st('A+B, any ask',all);st('A+B, robot band 15-92c',band);st('A only, 15-92c',band.filter(x=>x.g==='A'));st('B only, 15-92c',band.filter(x=>x.g==='B'))}
