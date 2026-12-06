// Creative search (Salim, Dec 6: "do thousands of ways, create your own rules"). Builds many combined rules from the trader-rule parts,
// SELECTS on the first 60% of the 62 days and VALIDATES on the last 40% (never seen during selection). Real Kalshi prices, Kalshi fees.
import fs from 'fs';
const D=new URL('./data/',import.meta.url).pathname;
const B=JSON.parse(fs.readFileSync(D+'btc1m.json')),R=JSON.parse(fs.readFileSync(D+'feats.json')).sort((a,b)=>a.t-b.t);
const bi=new Map(B.map((b,i)=>[b[0],i]));const fee=p=>Math.ceil(0.07*p*(1-p)*100)/100;
const HR=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'numeric',hourCycle:'h23'}),DW=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',weekday:'short'});
const cut=R[Math.floor(R.length*0.6)].t;
// precompute per market per minute features once
const F=[];for(const r of R){const o=r.t,j0=bi.get(o);if(j0==null||j0<80)continue;const hr=+HR.format(new Date(o*1000)),wk=/Sat|Sun/.test(DW.format(new Date(o*1000)));
 for(const mm of [5,7,9,10]){const s=r.snaps[mm];if(!s)continue;const j=j0+mm-1;if(!B[j])continue;let a=0,v=0;for(let q=j-14;q<j;q++){a+=(B[q][2]-B[q][3])/14;v+=B[q][5]/14}
  const f={t:o,mm,hr,wk,r,s,j,a,v,res:r.res,rng:{}};for(const N of [5,10,20]){let hi=-1e9,lo=1e9;for(let q=j-N;q<j;q++){hi=Math.max(hi,B[q][2]);lo=Math.min(lo,B[q][3])}f.rng[N]=[hi,lo]}F.push(f)}}
const grid=[];for(const N of [5,10,20])for(const k of [0,0.3,0.6])for(const cont of [0,1])for(const flow of [0,1])for(const tr of [0,1,2])for(const viol of [0,1])for(const vol of [0,1])for(const calm of [0,1])for(const win of ['all','eve','nonmorn','wkend'])for(const band of [[0.6,0.75],[0.55,0.7],[0.65,0.8]])for(const co of [0,0.85,0.95])grid.push({N,k,cont,flow,tr,viol,vol,calm,win,band,co});
function inWin(f,w){return w==='all'||(w==='eve'&&f.hr>=16)||(w==='nonmorn'&&(f.hr>=16||f.hr<3))||(w==='wkend'&&f.wk)}
function run(g,sel){const out=[],seen=new Set();for(const f of F){if(sel(f.t)===false||seen.has(f.t))continue;if(!inWin(f,g.win))continue;const {j,a,rng,s,r}=f,c=B[j][4],[hi,lo]=rng[g.N];
 const up=c>hi+g.k*a&&c>B[j-3][4]&&(!g.cont||(c>B[j-1][4]&&B[j-1][4]>B[j-2][4])),dn=c<lo-g.k*a&&c<B[j-3][4]&&(!g.cont||(c<B[j-1][4]&&B[j-1][4]<B[j-2][4]));const d=up?1:dn?-1:0;if(!d)continue;
 if(g.flow&&d*s.press<=0)continue;if(g.tr===1&&d*r.tr15<=0)continue;if(g.tr===2&&(d*r.tr15<=0||d*r.tr60<=0))continue;if(g.viol&&Math.abs(c-B[j][1])<0.6*a)continue;if(g.vol&&B[j][5]<=f.v)continue;if(g.calm&&r.wild)continue;
 const ask=d>0?s.ya:1-s.yb;if(!(ask>=g.band[0]&&ask<=g.band[1]))continue;let p=null;if(g.co)for(let q=f.mm;q<14;q++){const kq=r.path[q];if(!kq)continue;const bid=d>0?kq[1]:1-kq[0];if(bid>=g.co){p=bid-ask-fee(ask)-fee(bid);break}}
 if(p==null)p=((d>0)===(f.res==='yes')?1:0)-ask-fee(ask);out.push({t:f.t,p});seen.add(f.t)}return out}
const st=a=>({n:a.length,avg:a.length?a.reduce((s,x)=>s+x.p,0)/a.length:0,win:a.length?a.filter(x=>x.p>0).length/a.length:0});
const rows=[];for(const g of grid){const A=run(g,t=>t<cut);if(A.length<40)continue;const sa=st(A);if(sa.avg<=0.02)continue;const V=run(g,t=>t>=cut);rows.push({g,sel:sa,val:st(V)})}
console.log('rules tried',grid.length,'| positive (+2c) on the selection 60% with 40+ bets:',rows.length);
const ok=rows.filter(x=>x.val.n>=25&&x.val.avg>0.02).sort((a,b)=>b.val.avg-a.val.avg);
console.log('also positive (+2c) on the unseen 40% with 25+ bets:',ok.length,'| share:',(ok.length/Math.max(1,rows.length)*100).toFixed(0)+'%');
console.log('average validation c/bet of ALL selected rules (the honest number):',(rows.reduce((s,x)=>s+x.val.avg,0)/Math.max(1,rows.length)*100).toFixed(2));
for(const x of ok.slice(0,12))console.log(JSON.stringify(x.g),`| sel ${x.sel.n} bets ${(x.sel.avg*100).toFixed(1)}c ${(x.sel.win*100|0)}% | val ${x.val.n} bets ${(x.val.avg*100).toFixed(1)}c ${(x.val.win*100|0)}%`);
fs.writeFileSync(new URL('./creative_search_result.json',import.meta.url).pathname,JSON.stringify(ok.slice(0,40),null,1));
