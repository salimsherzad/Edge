// Lead test: when the big-exchange Bitcoin price jumps in a few seconds, is the Kalshi 15-min price still stale enough to buy?
// Entry = the price a real taker paid on that side 1-3 s after the jump (dense trades: ~40 a second), fee rounded up, hold to the close.
import fs from 'node:fs';
const DIR=process.env.DIR||new URL('./data',import.meta.url).pathname, fee=p=>Math.ceil(0.07*p*(1-p)*100)/100;
const mk=JSON.parse(fs.readFileSync(DIR+'/k/markets.json')).filter(m=>fs.existsSync(`${DIR}/k/tr/${m.t}.json`)&&(m.res==='yes'||m.res==='no'));
const days=[...new Set(mk.map(m=>new Date(m.o*1000).toISOString().slice(0,10)))].sort();
const PX={};for(const d of days){for(const dd of [d,new Date(Date.parse(d)+864e5).toISOString().slice(0,10)]){if(PX[dd])continue;const f=`${DIR}/bn/BTCUSDT-1s-${dd}.csv`;if(!fs.existsSync(f))continue;const a=new Float64Array(86400);const base=Date.parse(dd)/1000;
 for(const ln of fs.readFileSync(f,'utf8').split('\n')){if(!ln)continue;const c=ln.split(',');let t=+c[0];t=t>1e14?t/1e6:t/1e3;a[Math.round(t-base)]=+c[4];}for(let i=1;i<86400;i++)if(!a[i])a[i]=a[i-1];PX[dd]=a;}}
const px=t=>{const d=new Date(t*1000).toISOString().slice(0,10),a=PX[d];return a?a[Math.floor(t-Date.parse(d)/1000)]:0;};
const WS=[3,5,10,20],THS=[3,5,8],DELAYS=[1,3];
const period=m=>{const d=new Date(m.o*1000).toISOString().slice(0,10);return d<'2026-11-20'?0:d<'2026-12-01'?1:2;};
let CUR='';const R={};const add=(k,per,pnl,p,win,extra)=>{const r=R[k]||(R[k]={n:0,pnl:0,p:0,w:0,per:[[0,0],[0,0],[0,0]],opp:0,stale:0,ns:0,rnd:0,nr:0,mk:{}});r.n++;r.mk[CUR]=(r.mk[CUR]||0)+pnl;r.pnl+=pnl;r.p+=p;r.w+=win;r.per[per][0]++;r.per[per][1]+=pnl;if(extra){r.opp+=extra.opp;if(extra.stale!=null){r.stale+=extra.stale;r.ns++;}if(extra.rnd!=null){r.rnd+=extra.rnd;r.nr++;}}};
let seed=7;const rnd=()=>(seed=(seed*1103515245+12345)%2147483648)/2147483648;
for(const m of mk){CUR=m.t;const rows=JSON.parse(fs.readFileSync(`${DIR}/k/tr/${m.t}.json`));const Y=new Float32Array(900).fill(NaN),N=new Float32Array(900).fill(NaN);for(const r of rows){if(r[1]!=null)Y[r[0]]=r[1];if(r[2]!=null)N[r[0]]=1-r[2];}
 const P=new Float64Array(900);for(let s=0;s<900;s++)P[s]=px(m.o+s);if(!P[0]||!P[899])continue;const per=period(m),yes=m.res==='yes';
 const buy=(d,from)=>{const A=d>0?Y:N;for(let s=from;s<=from+5&&s<900;s++)if(!isNaN(A[s]))return A[s];return null;};
 const before=(d,to)=>{const A=d>0?Y:N;for(let s=to;s>=to-10&&s>=0;s--)if(!isNaN(A[s]))return A[s];return null;};
 for(const W of WS)for(const TH of THS){let last=-999;for(let s=Math.max(120,W);s<=840;s++){const ret=Math.log(P[s]/P[s-W])*1e4;if(Math.abs(ret)<TH||s-last<60)continue;last=s;const d=ret>0?1:-1;
  for(const D of DELAYS){const p=buy(d,s+D);if(p==null)continue;const win=(d>0)===yes?1:0,pnl=win-p-fee(p);const po=buy(-d,s+D),pb=before(d,s-W);
   // control: a random other second of this same market with the same side and no jump test
   const rs=120+Math.floor(rnd()*720),pr=buy(d,rs);
   const ex={opp:po!=null?(1-win)-po-fee(po):0,stale:pb!=null?p-pb:null,rnd:pr!=null?win-pr-fee(pr):null};
   const band=p<0.1?'<10c':p<0.35?'10-35c':p<=0.65?'35-65c':p<=0.9?'65-90c':'>90c';
   add(`W${W} TH${TH} D${D} ALL`,per,pnl,p,win,ex);if(p>=0.1&&p<=0.9)add(`W${W} TH${TH} D${D} 10-90c`,per,pnl,p,win,ex);add(`W${W} TH${TH} D${D} ${band}`,per,pnl,p,win,ex);
   const left=900-s;add(`W${W} TH${TH} D${D} ${left>480?'left>8m':left>180?'left 3-8m':'left 1-3m'}`,per,pnl,p,win,ex);}}}}
const c=x=>(x*100).toFixed(1);const out=[];
const tm=r=>{const v=Object.values(r.mk),n=v.length,mu=v.reduce((a,b)=>a+b,0)/n,sd=Math.sqrt(v.reduce((a,b)=>a+(b-mu)**2,0)/Math.max(1,n-1));return sd?(mu/(sd/Math.sqrt(n))).toFixed(1):'0';};
for(const [k,r] of Object.entries(R))out.push({k,n:r.n,t:tm(r),p12:r.per[0][0]+r.per[1][0]?(r.per[0][1]+r.per[1][1])/(r.per[0][0]+r.per[1][0]):-9,p3:r.per[2][0]?r.per[2][1]/r.per[2][0]:null,n3:r.per[2][0],price:c(r.p/r.n),won:c(r.w/r.n),ev:c(r.pnl/r.n),per:r.per.map(x=>x[0]?c(x[1]/x[0]):'-').join(' / '),opp:c(r.opp/r.n),moved:r.ns?c(r.stale/r.ns):'-',rnd:r.nr?c(r.rnd/r.nr):'-'});
console.log('markets',mk.length,'days',days.length,days[0],days.at(-1));
const show=f=>{for(const o of out.filter(f))console.log(o.k.padEnd(24),'n',String(o.n).padStart(6),'price',o.price,'won',o.won,'EV c',o.ev.padStart(5),'| thirds',o.per,'| opposite',o.opp,'| already moved c',o.moved,'| luck t',o.t);};
console.log('--- 10-90c, by window/threshold/delay');show(o=>o.k.endsWith('10-90c'));
{const c=out.filter(o=>o.k.endsWith('10-90c')&&o.k.includes(' D1 '));const pos=c.filter(o=>+o.ev>0).length;const b=c.slice().sort((a,b)=>b.p12-a.p12)[0];
 console.log(`--- summary: ${pos} of ${c.length} signals above zero after fees (1 s reaction, 10-90c). Walk-forward: best on the first two blocks = ${b.k} (${(b.p12*100).toFixed(1)}c); on the last block it made ${b.p3==null?'-':(b.p3*100).toFixed(1)}c a bet (${b.n3} bets).`);}
console.log('--- price bands and time left for four signals');show(o=>/^(W5 TH5|W3 TH3|W10 TH5|W20 TH5) D1 /.test(o.k));
fs.writeFileSync(new URL('./result.json',import.meta.url).pathname,JSON.stringify({markets:mk.length,days,rows:out},null,1));
