import fs from 'fs';
const D='/home/claude/edge/research/kalshi_lab/data/';
const B=JSON.parse(fs.readFileSync(D+'btc1m.json')),R=JSON.parse(fs.readFileSync(D+'feats.json')).sort((a,b)=>a.t-b.t);
const bi=new Map(B.map((b,i)=>[b[0],i]));const fee=p=>Math.ceil(0.07*p*(1-p)*100)/100;
const P=[0,1,2,3,4].map(k=>R[Math.floor(k*R.length/5)].t).concat(Infinity);
const days=(R.at(-1).t-R[0].t)/86400;
// B row: [t,o,h,l,c,v]
const rng=i=>B[i][2]-B[i][3];
const grid=[];for(const N of[5,10,20])for(const k of[0.3,0.5,1.0])for(const mom of[0,1])for(const [lo,hi] of[[0.55,0.8],[0.03,0.97]])for(const mm0 of[[3,13],[5,10]])grid.push({N,k,mom,lo,hi,mm0});
const out=[];
for(const g of grid){const xs=[];
 for(const r of R){const o=r.t,j0=bi.get(o);if(j0==null||j0<80)continue;
  for(let mm=g.mm0[0];mm<=g.mm0[1];mm++){const pk=r.path[mm-1];if(!pk||!pk[0]||!pk[1])continue;const j=j0+mm-1;if(!B[j])continue;
   let hiN=-1e9,loN=1e9;for(let q=j-g.N;q<j;q++){hiN=Math.max(hiN,B[q][2]);loN=Math.min(loN,B[q][3])}
   let a=0;for(let q=j-14;q<j;q++)a+=rng(q)/14;const c=B[j][4],body=Math.abs(B[j][4]-B[j][1]),rg=rng(j)||1e-9;
   let d=0;if(c<loN-g.k*a&&(!g.mom||(body/rg>=0.6&&rg>=1.2*a&&B[j][4]<B[j-1][4]&&B[j-1][4]<B[j-2][4])))d=-1;
   else if(c>hiN+g.k*a&&(!g.mom||(body/rg>=0.6&&rg>=1.2*a&&B[j][4]>B[j-1][4]&&B[j-1][4]>B[j-2][4])))d=1;
   if(!d)continue;const ask=d>0?pk[0]:1-pk[1];if(!(ask>=g.lo&&ask<=g.hi&&ask>0.03))continue;
   xs.push({t:o,pnl:((d>0)===(r.res==='yes')?1:0)-ask-fee(ask)});break}}
 const st=a=>({n:a.length,avg:a.length?a.reduce((s,x)=>s+x.pnl,0)/a.length:0,win:a.length?a.filter(x=>x.pnl>0).length/a.length:0});
 const per=[0,1,2,3,4].map(k=>st(xs.filter(x=>x.t>=P[k]&&x.t<P[k+1])));out.push({g,all:st(xs),per,wins:per.filter(p=>p.n>=8&&p.avg>0).length,perDay:+(xs.length/days).toFixed(1)})}
const show=x=>`N${x.g.N} k${x.g.k} mom${x.g.mom} ${Math.round(x.g.lo*100)}-${Math.round(x.g.hi*100)}c min${x.g.mm0} | ${x.all.n} bets ${x.perDay}/day ${(x.all.win*100|0)}% won ${(x.all.avg*100).toFixed(1)}c/bet | ${x.per.map(p=>(p.avg*100).toFixed(1)+'('+p.n+')').join(' ')}`;
console.log('rules',out.length);console.log('--- his price band 55-80c, sorted by c/bet:');for(const x of out.filter(x=>x.g.lo===0.55&&x.all.n>=40).sort((a,b)=>b.all.avg-a.all.avg).slice(0,8))console.log(show(x));
console.log('--- worst in band:');for(const x of out.filter(x=>x.g.lo===0.55&&x.all.n>=40).sort((a,b)=>a.all.avg-b.all.avg).slice(0,3))console.log(show(x));
console.log('--- any price (control):');for(const x of out.filter(x=>x.g.lo===0.03&&x.all.n>=40).sort((a,b)=>b.all.avg-a.all.avg).slice(0,4))console.log(show(x));
const p=out.filter(x=>x.all.avg>0&&x.wins>=4&&x.all.n>=40);console.log('positive in 4+ of 5 periods & n>=40:',p.length);for(const x of p)console.log(show(x));
