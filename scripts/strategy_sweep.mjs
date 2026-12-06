import fs from 'fs';
const FEE=30; // $ per BTC round trip
const ema=(a,n)=>{const k=2/(n+1);const o=[];let p=a[0];for(const x of a){p=x*k+p*(1-k);o.push(p)}return o};
const atrA=(c,n=14)=>{const o=[];let p=c[0].h-c[0].l;for(let i=0;i<c.length;i++){const tr=i?Math.max(c[i].h-c[i].l,Math.abs(c[i].h-c[i-1].c),Math.abs(c[i].l-c[i-1].c)):c[0].h-c[0].l;p=(p*(n-1)+tr)/n;o.push(p)}return o};
const rsi=(cl,n)=>{const o=[50];let g=0,l=0;for(let i=1;i<cl.length;i++){const d=cl[i]-cl[i-1];const G=Math.max(d,0),L=Math.max(-d,0);if(i<=n){g+=G/n;l+=L/n}else{g=(g*(n-1)+G)/n;l=(l*(n-1)+L)/n}o.push(l===0?100:100-100/(1+g/l))}return o};
function st(c,n,m){const a=atrA(c,n);const dir=[];let fu=0,fl=0,d=1;for(let i=0;i<c.length;i++){const hl=(c[i].h+c[i].l)/2,u=hl+m*a[i],lo=hl-m*a[i];if(i===0){fu=u;fl=lo}else{fu=(u<fu||c[i-1].c>fu)?u:fu;fl=(lo>fl||c[i-1].c<fl)?lo:fl;if(d===1&&c[i].c<fl)d=-1;else if(d===-1&&c[i].c>fu)d=1}dir.push(d)}return dir}
function sim(c,A,ent,sk,tk,mh){ // ent[i]=+1/-1 signal at close of bar i, enter at open i+1
 const tr=[];let i=0;while(i<c.length-2){const s=ent[i];if(!s){i++;continue}const e=c[i+1].o,a=A[i];const stop=e-s*sk*a,tp=tk?e+s*tk*a:null;let ex=null,j=i+1;
  for(;j<Math.min(c.length,i+1+mh);j++){const b=c[j];if(s===1){if(b.l<=stop){ex=stop;break}if(tp&&b.h>=tp){ex=tp;break}}else{if(b.h>=stop){ex=stop;break}if(tp&&b.l<=tp){ex=tp;break}}}
  if(ex===null){j=Math.min(j,c.length-1);ex=c[j].c}
  const R=sk*a;tr.push({i:i+1,r:(s*(ex-e)-FEE)/R});i=j+1}
 return tr}
const stats=(tr,lo,hi)=>{const t=tr.filter(x=>x.i>=lo&&x.i<hi);const n=t.length;const sum=t.reduce((s,x)=>s+x.r,0);return{n,w:n?t.filter(x=>x.r>0).length/n:0,exp:n?sum/n:0,sum}};
function run(name,c,bpd){const cl=c.map(x=>x.c),A=atrA(c),N=c.length,mid=Math.floor(N/2);const res=[];
 const e200=ema(cl,200),e50=ema(cl,50);const sigs=[];
 for(const [f,s] of [[5,13],[9,21],[12,26],[20,50],[21,55]]){const F=ema(cl,f),S=ema(cl,s);for(const filt of [0,1]){const e=cl.map((_,i)=>{if(!i)return 0;const x=F[i]>S[i]&&F[i-1]<=S[i-1]?1:F[i]<S[i]&&F[i-1]>=S[i-1]?-1:0;if(filt&&x&&x!==(cl[i]>e200[i]?1:-1))return 0;return x});sigs.push([`EMA${f}/${s}${filt?'+trend200':''}`,e])}}
 for(const n of [10,20,40,80]){for(const filt of [0,1]){const e=cl.map((_,i)=>{if(i<n)return 0;let hi=-1e9,lo=1e9;for(let k=i-n;k<i;k++){hi=Math.max(hi,c[k].h);lo=Math.min(lo,c[k].l)}let x=cl[i]>hi?1:cl[i]<lo?-1:0;if(filt&&x&&x!==(cl[i]>e200[i]?1:-1))return 0;return x});sigs.push([`Donchian${n}${filt?'+trend200':''}`,e])}}
 for(const n of [2,7,14]){const R=rsi(cl,n);for(const [lo,hi] of [[10,90],[20,80],[30,70]]){for(const filt of [0,1]){const e=cl.map((_,i)=>{let x=R[i]<lo?1:R[i]>hi?-1:0;if(filt&&x&&x!==(cl[i]>e50[i]?1:-1))return 0;return x});sigs.push([`RSI${n} ${lo}/${hi}${filt?'+trend50':''}`,e])}}}
 for(const [n,m] of [[7,2],[10,3],[14,3],[10,2]]){const d=st(c,n,m);sigs.push([`Supertrend${n},${m}`,d.map((x,i)=>i&&x!==d[i-1]?x:0)])}
 for(const [tf,ts] of [[20,50],[50,200]]){const F=ema(cl,tf),S=ema(cl,ts);const e=cl.map((_,i)=>{if(i<2)return 0;const up=F[i]>S[i];const dip=cl[i-1]<F[i-1]&&cl[i]>F[i];const rip=cl[i-1]>F[i-1]&&cl[i]<F[i];return up&&dip?1:!up&&rip?-1:0});sigs.push([`Pullback EMA${tf} in ${tf}/${ts} trend`,e])}
 for(const [nm,e0] of sigs)for(const dirs of ['both','long','short']){const e=e0.map(x=>dirs==='both'||(dirs==='long'&&x>0)||(dirs==='short'&&x<0)?x:0);
  for(const sk of [0.75,1,1.5,2,3])for(const tk of [0,1,1.5,2,3,4])for(const mh of [bpd/2,bpd,bpd*3]){const tr=sim(c,A,e,sk,tk,Math.round(mh));const a=stats(tr,0,mid),b=stats(tr,mid,N);res.push({tf:name,rule:nm,dirs,stop:sk,tp:tk,maxBars:Math.round(mh),a,b,all:stats(tr,0,N)})}}
 return res}
const out={};
const h1=JSON.parse(fs.readFileSync('h1.json')),m15=JSON.parse(fs.readFileSync('m15.json'));
const h4=[];for(const x of h1){const b=Math.floor(x.t/14400)*14400;const l=h4[h4.length-1];if(l&&l.t===b){l.h=Math.max(l.h,x.h);l.l=Math.min(l.l,x.l);l.c=x.c}else h4.push({...x,t:b,o:x.o})}
let all=[...run('15m',m15,96),...run('1h',h1,24),...run('4h',h4,6)];
console.log('combos tested',all.length);
const pass=all.filter(r=>r.a.n>=12&&r.b.n>=12&&r.a.exp>0.1&&r.b.exp>0.1).sort((x,y)=>Math.min(y.a.exp,y.b.exp)-Math.min(x.a.exp,x.b.exp));
console.log('pass both halves (n>=12 each, exp>0.1R each, after $30 fee):',pass.length);
for(const r of pass.slice(0,15))console.log(r.tf,r.rule,r.dirs,'sl',r.stop,'tp',r.tp,'max',r.maxBars,'| H1 n',r.a.n,'win',(r.a.w*100|0)+'%','exp',r.a.exp.toFixed(2),'| H2 n',r.b.n,'win',(r.b.w*100|0)+'%','exp',r.b.exp.toFixed(2));
// luck check: share of passing among all, expected by chance if random ~ P(both>0.1)
const posBoth=all.filter(r=>r.a.exp>0&&r.b.exp>0).length;console.log('positive both halves',posBoth,'of',all.length);
fs.writeFileSync('sweep_top.json',JSON.stringify({tested:all.length,passBoth:pass.length,top:pass.slice(0,40)},null,1));
