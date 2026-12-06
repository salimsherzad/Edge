// The same rules on BIGGER time frames for futures trading and scalping (not Kalshi betting). Salim, Dec 6.
// Rules: range break + momentum + continuation + volume-pressure agrees + higher-timeframe trend agrees + strong candle + volume above average.
// Costs: $30 per BTC round trip (Plus500 micro estimate used everywhere in this repo). Stop 1 ATR, target 1.5 / 2 / 3 ATR, time exit.
// Periods: 5 equal parts; selection = first 60%, validation = last 40%.
import fs from 'fs';
const B=JSON.parse(fs.readFileSync(new URL('./kalshi_lab/data/btc1m.json',import.meta.url).pathname));
function agg(m){const o=[];for(let i=0;i+m<=B.length;i+=m){const s=B.slice(i,i+m);if(s[m-1][0]-s[0][0]!==(m-1)*60)continue;o.push({t:s[0][0],o:s[0][1],h:Math.max(...s.map(x=>x[2])),l:Math.min(...s.map(x=>x[3])),c:s[m-1][4],v:s.reduce((a,x)=>a+x[5],0)})}return o}
const COST=30,out=[];
for(const [tf,m] of [['5m',5],['15m',15],['1h',60]]){const C=agg(m),T0=C[0].t,TE=C.at(-1).t,cut=T0+(TE-T0)*0.6,P=[0,1,2,3,4].map(k=>T0+(TE-T0)*k/5).concat(Infinity);
 const atr=[];for(let i=0;i<C.length;i++){let s=0,n=0;for(let q=Math.max(1,i-13);q<=i;q++){s+=C[q].h-C[q].l;n++}atr.push(s/Math.max(1,n))}
 const sma=[];for(let i=0;i<C.length;i++){let s=0,n=0;for(let q=Math.max(0,i-49);q<=i;q++){s+=C[q].c;n++}sma.push(s/n)}
 for(const N of [10,20])for(const k of [0.3,0.6])for(const trend of [0,1])for(const viol of [0,1])for(const tp of [1.5,2,3])for(const hold of [8,24]){
  const xs=[];let busy=-1;for(let i=60;i<C.length-hold-1;i++){if(i<busy)continue;const c=C[i];let hi=-1e9,lo=1e9,va=0;for(let q=i-N;q<i;q++){hi=Math.max(hi,C[q].h);lo=Math.min(lo,C[q].l)}for(let q=i-14;q<i;q++)va+=C[q].v/14;const a=atr[i-1];
   const up=c.c>hi+k*a&&c.c>C[i-3].c&&c.c>C[i-1].c&&C[i-1].c>C[i-2].c,dn=c.c<lo-k*a&&c.c<C[i-3].c&&c.c<C[i-1].c&&C[i-1].c<C[i-2].c;const d=up?1:dn?-1:0;if(!d)continue;
   let pv=0,vv=0;for(let q=i-4;q<=i;q++){pv+=C[q].v*Math.sign(C[q].c-C[q].o);vv+=C[q].v}if(d*pv<=0)continue;if(trend&&d*(c.c-sma[i])<=0)continue;if(viol&&Math.abs(c.c-c.o)<0.6*a)continue;if(c.v<=va)continue;
   const e=c.c,stop=e-d*a,tgt=e+d*tp*a;let px=null,xi=i;for(let q=i+1;q<=i+hold;q++){const x=C[q];if(d>0?x.l<=stop:x.h>=stop){px=stop;xi=q;break}if(d>0?x.h>=tgt:x.l<=tgt){px=tgt;xi=q;break}if(q===i+hold){px=x.c;xi=q}}
   xs.push({t:c.t,p:(px-e)*d-COST});busy=xi+1}
  const st=a=>({n:a.length,avg:a.length?a.reduce((s,x)=>s+x.p,0)/a.length:0,win:a.length?a.filter(x=>x.p>0).length/a.length:0,sum:a.reduce((s,x)=>s+x.p,0)});
  const sel=st(xs.filter(x=>x.t<cut)),val=st(xs.filter(x=>x.t>=cut)),per=[0,1,2,3,4].map(q=>st(xs.filter(x=>x.t>=P[q]&&x.t<P[q+1])));
  out.push({tf,N,k,trend,viol,tp,hold,all:st(xs),sel,val,per,w:per.filter(p=>p.n>=3&&p.avg>0).length})}}
const ok=out.filter(x=>x.all.n>=30);console.log('rules',out.length,'with 30+ trades',ok.length,'| avg $/trade per BTC, all rules:',(ok.reduce((s,x)=>s+x.all.avg,0)/ok.length).toFixed(1));
for(const tf of ['5m','15m','1h']){const a=ok.filter(x=>x.tf===tf);console.log(tf,'rules',a.length,'avg $/trade',(a.reduce((s,x)=>s+x.all.avg,0)/a.length).toFixed(1),'| positive overall',a.filter(x=>x.all.avg>0).length,'| positive in sel AND val',a.filter(x=>x.sel.avg>0&&x.val.avg>0&&x.val.n>=10).length)}
const best=ok.filter(x=>x.sel.avg>0&&x.val.avg>0&&x.val.n>=10).sort((a,b)=>b.val.avg-a.val.avg).slice(0,8);
for(const x of best)console.log(`${x.tf} N${x.N} k${x.k} trend${x.trend} viol${x.viol} tp${x.tp} hold${x.hold} | all ${x.all.n} trades ${(x.all.win*100|0)}% won $${x.all.avg.toFixed(0)}/BTC | sel $${x.sel.avg.toFixed(0)}(${x.sel.n}) val $${x.val.avg.toFixed(0)}(${x.val.n}) | periods ${x.per.map(p=>p.avg.toFixed(0)+'('+p.n+')').join(' ')}`);
