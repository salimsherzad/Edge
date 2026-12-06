// ONE combined gate from Salim's trader rules 1-57. A bet needs a confluence score (of 10 checks) and price 60-75c, minutes 5-10.
// Only two knobs vary: the minimum score and the exit. Real Kalshi prices, Kalshi fees. 5 equal periods.
import fs from 'fs';
const D=new URL('./data/',import.meta.url).pathname;
const B=JSON.parse(fs.readFileSync(D+'btc1m.json')),R=JSON.parse(fs.readFileSync(D+'feats.json')).sort((a,b)=>a.t-b.t);
const bi=new Map(B.map((b,i)=>[b[0],i]));const fee=p=>Math.ceil(0.07*p*(1-p)*100)/100;
const P=[0,1,2,3,4].map(k=>R[Math.floor(k*R.length/5)].t).concat(Infinity),days=(R.at(-1).t-R[0].t)/86400;
const rng=i=>B[i][2]-B[i][3];
const cand=[]; // one candidate per market: first minute (5,7,9,10) where score is highest
for(const r of R){const o=r.t,j0=bi.get(o);if(j0==null||j0<80)continue;let best=null;
 for(const mm of [5,7,9,10]){const s=r.snaps[mm];if(!s)continue;const j=j0+mm-1;if(!B[j])continue;
  let hi=-1e9,lo=1e9;for(let q=j-10;q<j;q++){hi=Math.max(hi,B[q][2]);lo=Math.min(lo,B[q][3])}let a=0,v=0;for(let q=j-14;q<j;q++){a+=rng(q)/14;v+=B[q][5]/14}
  const c=B[j][4],dn=c<lo-0.3*a,up=c>hi+0.3*a;const d=dn?-1:up?1:0;if(!d)continue;
  const ask=d>0?s.ya:1-s.yb;if(!(ask>=0.6&&ask<=0.75))continue;
  const mom=d*(c-B[j-3][4])>0,cont=d*(c-B[j-1][4])>0&&d*(B[j-1][4]-B[j-2][4])>0,flow=d*s.press>0,flowStrong=d*s.press>0.3;
  const t15=d*r.tr15>0,t60=d*r.tr60>0,viol=Math.abs(c-B[j][1])>=0.6*a,vol=B[j][5]>v,edge=(d>0?s.pUp:1-s.pUp)-ask>=0,calm=!r.wild;
  const score=[mom,cont,flow,flowStrong,t15,t60,viol,vol,edge,calm].filter(Boolean).length+1; // +1 for the zone/range break itself
  if(!best||score>best.score)best={t:o,mm,d,ask,score,r};break_:0;}
 if(best)cand.push(best)}
const exits={hold:null,'cash85':0.85,'cash90':0.9,'cash95':0.95};
function pnl(x,co){const{r,d,ask,mm}=x;if(co)for(let q=mm;q<14;q++){const kq=r.path[q];if(!kq)continue;const bid=d>0?kq[1]:1-kq[0];if(bid>=co)return bid-ask-fee(ask)-fee(bid)}
 return ((d>0)===(r.res==='yes')?1:0)-ask-fee(ask)}
const st=a=>({n:a.length,avg:a.length?a.reduce((s,x)=>s+x.p,0)/a.length:0,win:a.length?a.filter(x=>x.p>0).length/a.length:0});
const rows=[];
for(const min of [6,7,8,9,10,11])for(const [en,co] of Object.entries(exits)){
 // daily cap: max 25 bets per UTC day, max 6 per hour
 const xs=[],dayN={},hrN={};for(const x of cand.filter(x=>x.score>=min)){const dk=Math.floor(x.t/86400),hk=Math.floor(x.t/3600);if((dayN[dk]||0)>=25||(hrN[hk]||0)>=6)continue;dayN[dk]=(dayN[dk]||0)+1;hrN[hk]=(hrN[hk]||0)+1;xs.push({t:x.t,p:pnl(x,co)})}
 const per=[0,1,2,3,4].map(q=>st(xs.filter(x=>x.t>=P[q]&&x.t<P[q+1])));rows.push({min,en,all:st(xs),per,w:per.filter(p=>p.n>=5&&p.avg>0).length})}
console.log('markets with a break + 60-75c:',cand.length,'| days',days.toFixed(0));
for(const x of rows)console.log(`score>=${x.min} ${x.en.padEnd(6)} | ${String(x.all.n).padStart(4)} bets ${(x.all.n/days).toFixed(1)}/day ${(x.all.win*100|0)}% won ${(x.all.avg*100).toFixed(1)}c/bet | periods ${x.per.map(p=>(p.avg*100).toFixed(1)+'('+p.n+')').join(' ')} | +periods ${x.w}/5`);
fs.writeFileSync(new URL('./all_rules_one_gate_result.json',import.meta.url).pathname,JSON.stringify(rows,null,1));
// Split view (post-hoc, so treat as a lead, not proof): evening ET 4pm-12am vs the rest, weekend vs weekday, for score>=6 hold and cash85.
const HR=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'numeric',hourCycle:'h23'}),DW=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',weekday:'short'});
for(const [lab,f] of [['evening 4pm-12am ET',x=>HR.format(new Date(x.t*1000))>=16],['other hours',x=>HR.format(new Date(x.t*1000))<16],['weekend',x=>/Sat|Sun/.test(DW.format(new Date(x.t*1000)))],['weekday',x=>!/Sat|Sun/.test(DW.format(new Date(x.t*1000)))]])
 for(const min of [6,8])for(const [en,co] of [['hold',null],['cash85',0.85]]){const xs=cand.filter(x=>x.score>=min&&f(x)).map(x=>({t:x.t,p:pnl(x,co)}));const s=st(xs);const per=[0,1,2,3,4].map(q=>st(xs.filter(x=>x.t>=P[q]&&x.t<P[q+1])));
  console.log(`${lab.padEnd(20)} score>=${min} ${en.padEnd(6)} | ${s.n} bets ${(s.win*100|0)}% won ${(s.avg*100).toFixed(1)}c | ${per.map(p=>(p.avg*100).toFixed(1)+'('+p.n+')').join(' ')}`)}
