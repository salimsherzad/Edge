const fs=require('fs');const E=require('../../engine.js');const S=process.argv[2];
const B=JSON.parse(fs.readFileSync(S+'/btc1m.json')),at=new Map(B.map(r=>[r[0],r]));
const C=JSON.parse(fs.readFileSync(S+'/candles.json'));const M=JSON.parse(fs.readFileSync(S+'/markets.json')).filter(m=>m.res==='yes'||m.res==='no').sort((a,b)=>Date.parse(a.o)-Date.parse(b.o));
const D={'NOW 13-12/10-9/8-7':[[2],[5],[7]],'NEW 11-9/9-7/8-6':[[4,5],[6,7],[7,8]]};
for(const [nm,segs] of Object.entries(D)){const r=[];
 for(const m of M){const o=Date.parse(m.o)/1000,k=m.k,mm=[];let ok=true;for(let i=0;i<9;i++){const x=at.get(o+60*i);if(!x){ok=false;break}mm.push(x)}if(!ok)continue;const c6=(C[m.t]||[]).find(x=>x[0]===o+540);if(!c6||!c6[1]||!c6[2])continue;
  const sg=segs.map(ix=>{let u=0,dist=0,last=null;for(const i of ix){const x=mm[i];const q=E.minuteShare(x[1],x[2],x[3],x[4],k);u+=q.up;dist+=q.dist;last=q.last}return E.ktSeg(u,ix.length-u,dist,last,k)});
  const pre=E.ktCall(sg,true),same=(mm[8][4]>=k?1:-1)===pre.d,kc=E.ktCall(sg,same);if(kc.agree!==3)continue;const ask=kc.d>0?c6[1]:+(1-c6[2]).toFixed(2);
  r.push({t:o,g:kc.grade,won:kc.d===(m.res==='yes'?1:-1),ask});}
 const t1=r[Math.floor(r.length/3)].t,t2=r[Math.floor(2*r.length/3)].t;
 const st=a=>{if(!a.length)return '     -';const p=a.reduce((s,x)=>s+((x.won?1:0)-x.ask-Math.ceil(7*x.ask*(1-x.ask))/100),0)/a.length*100;return `${String(a.length).padStart(5)} bets won ${(100*a.filter(x=>x.won).length/a.length).toFixed(0)}% avg ${(a.reduce((s,x)=>s+x.ask,0)/a.length*100).toFixed(0)}c -> ${p>=0?'+':''}${p.toFixed(1)}c`};
 const th=a=>[a.filter(x=>x.t<t1),a.filter(x=>x.t>=t1&&x.t<t2),a.filter(x=>x.t>=t2)].map(b=>{if(!b.length)return '-';const p=b.reduce((s,x)=>s+((x.won?1:0)-x.ask-Math.ceil(7*x.ask*(1-x.ask))/100),0)/b.length*100;return (p>=0?'+':'')+p.toFixed(1)}).join(' / ');
 console.log('\n'+nm+' (3/3 agree, price at 6:00 left, fee rounded up)');
 for(const [lab,f] of [['ask 15-50c',x=>x.ask<=0.5],['ask 51-60c',x=>x.ask>0.5&&x.ask<=0.6],['ask 61-65c',x=>x.ask>0.6&&x.ask<=0.65],['ask 66-70c',x=>x.ask>0.65&&x.ask<=0.7],['ask 71-80c',x=>x.ask>0.7&&x.ask<=0.8],['ask 81-92c',x=>x.ask>0.8&&x.ask<=0.92],['CAP <=60c',x=>x.ask<=0.6],['CAP <=65c',x=>x.ask<=0.65],['CAP <=70c',x=>x.ask<=0.7],['A+B only, <=70c',x=>x.g!=='C'&&x.ask<=0.7],['A+B only, all',x=>x.g!=='C'&&x.ask<=0.92]]){const a=r.filter(x=>x.ask>=0.15&&f(x));console.log('  '+lab.padEnd(17),st(a),'| thirds',th(a));}}
