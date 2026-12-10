// Dec 9 (Salim: switch to 13-11 / 10-8 / 8-6 minutes left, 15-min AND 1-hour). Grade rates for the 15-min box and the 1-hour box,
// current vs Salim's segments, on Coinbase 1-min (engine.js minuteShare/ktSeg/ktCall), halves. Usage: node seg_switch_check.cjs <btc1m.json>
const fs=require('fs');const E=require('../../engine.js');const B=JSON.parse(fs.readFileSync(process.argv[2])),at=new Map(B.map(r=>[r[0],r]));
const run=(len,lineOf,segsLeft,dec)=>{const rows=[];for(const r of B){const w0=r[0];if(w0%(len*60))continue;const m=[];let ok=true;for(let i=0;i<len;i++){const x=at.get(w0+60*i);if(!x){ok=false;break}m.push(x)}if(!ok)continue;
 const k=lineOf(w0,m);if(k==null||m[len-1][4]===k)continue;const res=m[len-1][4]>=k?1:-1;
 const S=segsLeft.map(([a,b])=>{let u=0,dist=0,last=null,n=0;for(let i=len-a;i<len-b;i++){const x=m[i],q=E.minuteShare(x[1],x[2],x[3],x[4],k);u+=q.up;dist+=q.dist;last=q.last;n++}return E.ktSeg(u,n-u,dist,last,k)});
 const pre=E.ktCall(S,true),same=(m[len-dec-1][4]>=k?1:-1)===pre.d,kc=E.ktCall(S,same);rows.push({t:w0,...kc,same,won:kc.d===res})}
 const mid=rows[rows.length>>1].t,st=f=>{const a=rows.filter(f),r=x=>x.length?(100*x.filter(y=>y.won).length/x.length).toFixed(1):'-';return `${r(a)}% n${a.length} (${(100*a.length/rows.length).toFixed(0)}%) halves ${r(a.filter(x=>x.t<mid))}/${r(a.filter(x=>x.t>=mid))}`};
 return {n:rows.length,all:st(()=>true),agree3:st(x=>x.agree===3),A:st(x=>x.grade==='A'),B:st(x=>x.grade==='B'),C:st(x=>x.grade==='C'),lean:st(x=>x.agree===2&&x.same),leanOther:st(x=>x.agree===2&&!x.same),AB:st(x=>x.grade==='A'||x.grade==='B')}};
const l15=(w0,m)=>m[0][1],l60=(w0,m)=>{const pv=at.get(w0-60);return pv?(pv[1]+pv[2]+pv[3]+pv[4])/4:m[0][1]};
const out={'15m NOW 11-9/9-7/8-6 decide 6':run(15,l15,[[11,9],[9,7],[8,6]],6),'15m SALIM 13-11/10-8/8-6 decide 6':run(15,l15,[[13,11],[10,8],[8,6]],6),
 '1h NOW 40-35/30-25/20-15 decide 15':run(60,l60,[[40,35],[30,25],[20,15]],15),'1h SALIM 13-11/10-8/8-6 decide 6':run(60,l60,[[13,11],[10,8],[8,6]],6),
 '1h NOW segments, decide 6 (same time)':run(60,l60,[[40,35],[30,25],[20,15]],6)};
for(const [k,v] of Object.entries(out)){console.log('\n'+k+' ('+v.n+')');for(const [a,b] of Object.entries(v))if(a!=='n')console.log('  '+a.padEnd(10),b)}
