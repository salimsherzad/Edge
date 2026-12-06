import fs from 'fs';
const D='/home/claude/edge/research/kalshi_lab/data/';
const B=JSON.parse(fs.readFileSync(D+'btc1m.json')),R=JSON.parse(fs.readFileSync(D+'feats.json')).sort((a,b)=>a.t-b.t);
const bi=new Map(B.map((b,i)=>[b[0],i]));const fee=p=>Math.ceil(0.07*p*(1-p)*100)/100;
const P=[0,1,2,3,4].map(k=>R[Math.floor(k*R.length/5)].t).concat(Infinity),days=(R.at(-1).t-R[0].t)/86400;
const HR=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'numeric',hourCycle:'h23'});const et=t=>+HR.format(new Date(t*1000));
const rng=i=>B[i][2]-B[i][3];const out=[];
for(const N of[3,5,10])for(const k of[0,0.3,0.5])for(const tr of[0,1])for(const eve of[0,1])for(const co of[0,0.95])for(const mmset of[[3,5,7,9,10,11,12],[5,7,9,10]]){const xs=[];
 for(const r of R){const o=r.t,j0=bi.get(o);if(j0==null||j0<80)continue;if(eve&&et(o)<16)continue;
  for(const mm of mmset){const s=r.snaps[mm];if(!s)continue;const j=j0+mm-1;if(!B[j])continue;
   let hi=-1e9,lo=1e9;for(let q=j-N;q<j;q++){hi=Math.max(hi,B[q][2]);lo=Math.min(lo,B[q][3])}let a=0;for(let q=j-14;q<j;q++)a+=rng(q)/14;
   const c=B[j][4];const dn=c<lo-k*a&&c<B[j-3][4]&&c<B[j-1][4]&&B[j-1][4]<B[j-2][4]&&s.press<0&&(!tr||r.tr15<0);
   const up=c>hi+k*a&&c>B[j-3][4]&&c>B[j-1][4]&&B[j-1][4]>B[j-2][4]&&s.press>0&&(!tr||r.tr15>0);
   const d=dn?-1:up?1:0;if(!d)continue;const ask=d>0?s.ya:1-s.yb;if(!(ask>=0.6&&ask<=0.75))continue;
   let pnl=null;if(co)for(let q=mm;q<14;q++){const kq=r.path[q];if(!kq)continue;const bid=d>0?kq[1]:1-kq[0];if(bid>=co){pnl=bid-ask-fee(ask)-fee(bid);break}}
   if(pnl==null)pnl=((d>0)===(r.res==='yes')?1:0)-ask-fee(ask);xs.push({t:o,pnl});break}}
 const st=a=>({n:a.length,avg:a.length?a.reduce((s,x)=>s+x.pnl,0)/a.length:0,win:a.length?a.filter(x=>x.pnl>0).length/a.length:0});
 const per=[0,1,2,3,4].map(q=>st(xs.filter(x=>x.t>=P[q]&&x.t<P[q+1])));out.push({N,k,tr,eve,co,mm:mmset.length,all:st(xs),per,w:per.filter(p=>p.n>=5&&p.avg>0).length})}
const show=x=>`break N${x.N} k${x.k} | 15m-trend ${x.tr?'yes':'no'} | 4pm+ ${x.eve?'yes':'no'} | ${x.co?'cash 95':'hold'} | ${x.all.n} bets ${(x.all.n/days).toFixed(1)}/day ${(x.all.win*100|0)}% won ${(x.all.avg*100).toFixed(1)}c | ${x.per.map(p=>(p.avg*100).toFixed(1)+'('+p.n+')').join(' ')}`;
const ok=out.filter(x=>x.all.n>=30);console.log('rules',out.length,'with n>=30:',ok.length);
for(const x of ok.sort((a,b)=>b.all.avg-a.all.avg).slice(0,8))console.log(show(x));
console.log('positive 4+/5 periods:',ok.filter(x=>x.w>=4&&x.all.avg>0).length);
const av=a=>a.reduce((s,x)=>s+x.all.avg,0)/a.length;console.log('average c/bet across all',(av(ok)*100).toFixed(2),'| with all filters on (trend+eve):',(av(ok.filter(x=>x.tr&&x.eve))*100).toFixed(2));
