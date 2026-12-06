import fs from 'fs';import vm from 'node:vm';
const D='/home/claude/edge/research/kalshi_lab/data/';
const ctx={window:{}};vm.createContext(ctx);vm.runInContext(fs.readFileSync('/home/claude/edge/engine.js','utf8'),ctx);const E=ctx.window.E;
const B=JSON.parse(fs.readFileSync(D+'btc1m.json')),R=JSON.parse(fs.readFileSync(D+'feats.json')).sort((a,b)=>a.t-b.t),M=JSON.parse(fs.readFileSync(D+'markets.json'));
const strike=new Map(M.map(m=>[Date.parse(m.o)/1000,m.k]));
const bi=new Map(B.map((b,i)=>[b[0],i]));
const roll=sec=>{const out=[],m=new Map();for(const [t,o,h,l,c,v] of B){const k=Math.floor(t/sec)*sec;let b=m.get(k);if(!b){b={t:k,o,h,l,c,v:0};m.set(k,b);out.push(b)}b.h=Math.max(b.h,h);b.l=Math.min(b.l,l);b.c=c;b.v+=v}return out};
const c15=roll(900),c60=roll(3600);const lb=(a,t)=>{let lo=0,hi=a.length-1,r=-1;while(lo<=hi){const x=(lo+hi)>>1;if(a[x].t<=t){r=x;lo=x+1}else hi=x-1}return r};
const zc=new Map();const zonesAt=o=>{const h=Math.floor(o/3600)*3600;if(zc.has(h))return zc.get(h);const i60=lb(c60,h-3600),i15=lb(c15,h-900);let K=null;if(i60>=120&&i15>=120)K=E.keyZones(c15.slice(i15-119,i15+1),c60.slice(i60-119,i60+1),c60[i60].c,null,null);zc.set(h,K);return K};
const fee=p=>Math.ceil(0.07*p*(1-p)*100)/100;
const P=[0,1,2,3,4].map(k=>R[Math.floor(k*R.length/5)].t).concat(Infinity);
const res={};const add=(name,t,pnl)=>{(res[name]||=[]).push({t,pnl})};
for(const r of R){const o=r.t,j0=bi.get(o);if(j0==null)continue;const K=zonesAt(o);const px0=B[j0][1];
 const dz=K&&[K.dem.near,K.dem.strong].filter(z=>z&&z.bot<px0&&px0-z.bot<2500).sort((a,b)=>b.bot-a.bot)[0];const sz=K&&[K.sup.near,K.sup.strong].filter(z=>z&&z.top>px0&&z.top-px0<2500).sort((a,b)=>a.top-b.top)[0];
 for(const mm of [5,7,9,10]){const s=r.snaps[mm];if(!s)continue;const j=j0+mm-1;const px=B[j][4];
  // zone break so far in this window: a 1-min CLOSE beyond the zone edge, now still beyond it
  let dBrk=false,uBrk=false;if(dz){for(let q=j0;q<=j;q++)if(B[q][4]<dz.bot){dBrk=true;break}dBrk=dBrk&&px<dz.bot}
  if(sz){for(let q=j0;q<=j;q++)if(B[q][4]>sz.top){uBrk=true;break}uBrk=uBrk&&px>sz.top}
  const ask=d=>d>0?s.ya:1-s.yb;const win=d=>((d>0)===(r.res==='yes')?1:0);
  const mdown=px<B[j-3][4],mup=px>B[j-3][4];
  const cond={
   'A break+momentum+pressure (his idea)':()=>dBrk&&mdown&&s.press<0?-1:uBrk&&mup&&s.press>0?1:0,
   'B break only':()=>dBrk?-1:uBrk?1:0,
   'C momentum+pressure only (no zone)':()=>mdown&&s.press<0?-1:mup&&s.press>0?1:0,
   'D break + momentum + pressure + 15m trend agrees':()=>dBrk&&mdown&&s.press<0&&r.tr15<0?-1:uBrk&&mup&&s.press>0&&r.tr15>0?1:0};
  for(const [n,f] of Object.entries(cond)){const d=f();if(!d)continue;const a=ask(d);if(!(a>=0.55&&a<=0.8))continue;add(n+' @'+(mm<=7?'5-7':'9-10'),o,win(d)-a-fee(a))}}}
// one bet per market per rule family
for(const [n,xs] of Object.entries(res)){const seen=new Set(),u=[];for(const x of xs){if(seen.has(x.t))continue;seen.add(x.t);u.push(x)}
 const st=a=>({n:a.length,avg:a.length?a.reduce((s,x)=>s+x.pnl,0)/a.length:0,win:a.length?a.filter(x=>x.pnl>0).length/a.length:0});
 const per=[0,1,2,3,4].map(k=>st(u.filter(x=>x.t>=P[k]&&x.t<P[k+1])));const all=st(u);
 console.log(n.padEnd(58),all.n,'bets',(all.win*100|0)+'% won',(all.avg*100).toFixed(1)+'c/bet','| periods',per.map(p=>(p.avg*100).toFixed(1)+'('+p.n+')').join(' '))}
