process.chdir(new URL('./', import.meta.url).pathname);
import fs from 'fs';
const M=JSON.parse(fs.readFileSync('markets.json')).sort((a,b)=>Date.parse(a.o)-Date.parse(b.o)).filter(m=>m.res==='yes'||m.res==='no');
const C=JSON.parse(fs.readFileSync('candles.json')), Z=JSON.parse(fs.readFileSync('zones.json')); const mv=M.map(m=>Math.abs(m.ev-m.k)); const med=a=>{const s=[...a].sort((x,y)=>x-y);return s[Math.floor(s.length/2)]};
const fee=p=>Math.ceil(0.07*p*(1-p)*100)/100; const rows=[];
const hr=t=>+new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'numeric',hourCycle:'h23'}).format(new Date(t*1000));
M.forEach((m,i)=>{ const cs=C[m.t]; const o=Date.parse(m.o)/1000; const z=Z[o]; if(!cs||cs.length<5||i<700||!z) return;
  const at=min=>{let r=null;for(const c of cs){if(c[0]<=o+min*60) r=c; else break;} return r&&r[1]&&r[2]?r:null;};
  const mid=r=>r?(r[1]+r[2])/2:null, L=r=>{const x=mid(r);return x==null?null:x>0.5?'yes':x<0.5?'no':null};
  const a=L(at(3)),b=L(at(7)); if(!a||a!==b) return; const d=a==='yes'?1:-1; const fav=r=>a==='yes'?r[1]:1-r[2];
  const p8=fav(at(7)); // price of the favored side at 8 left
  // dip window: 6 to 4 min left (minutes 9,10,11), buy at the close of the first minute where favored cost <= X
  const dip=cs.filter(c=>c[0]>o+8*60&&c[0]<=o+11*60&&c[1]&&c[2]).map(c=>fav(c));
  const h=hr(o); rows.push({t:o,won:a===m.res,dip,p8,wild:mv.slice(i-8,i).reduce((x,y)=>x+y,0)/8>1.5*med(mv.slice(i-672,i)),
    zone:z.z===d?'with':z.z===-d?'against':'none',tr60:z.tr60===d,tr15:z.tr15===d,sess:h<3||h>=20?'Asia':h<8?'London':h<16?'NY':'Evening',p8b:p8>=0.8?'8-left 80c+':p8>=0.7?'8-left 70-79c':'8-left <70c'}); });
const third=[0,1,2].map(k=>rows[Math.floor(k*rows.length/3)].t).concat(Infinity); const days=(rows.at(-1).t-rows[0].t)/86400;
const res=[]; function run(nm,X,flt){ const per=[0,1,2].map(k=>{const bs=[]; for(const r of rows.filter(r=>r.t>=third[k]&&r.t<third[k+1]&&flt(r))){ const p=r.dip.find(x=>x<=X&&x>0.05); if(p) bs.push({won:r.won,p}); }
  const n=bs.length, w=bs.filter(b=>b.won).length, pnl=bs.reduce((a,b)=>a+(b.won?1:0)-b.p-fee(b.p),0); return {n,w,pnl,pc:bs.reduce((a,b)=>a+b.p,0)};});
  const N=per.reduce((a,x)=>a+x.n,0); res.push({nm:nm+' <='+Math.round(X*100)+'c',per,N,tot:per.reduce((a,x)=>a+x.pnl,0)/Math.max(1,N)}); }
const conds={all:()=>true,normal:r=>!r.wild,wild:r=>r.wild,'zone with':r=>r.zone==='with','zone against':r=>r.zone==='against','no zone':r=>r.zone==='none','1h trend with':r=>r.tr60,'1h trend against':r=>!r.tr60,'15m trend with':r=>r.tr15,'15m trend against':r=>!r.tr15,'both trends with':r=>r.tr15&&r.tr60,'normal + both trends':r=>!r.wild&&r.tr15&&r.tr60,'normal + 1h with':r=>!r.wild&&r.tr60,'normal + zone with':r=>!r.wild&&r.zone==='with',Asia:r=>r.sess==='Asia',London:r=>r.sess==='London',NY:r=>r.sess==='NY',Evening:r=>r.sess==='Evening','8-left 80c+':r=>r.p8b==='8-left 80c+','8-left 70-79c':r=>r.p8b==='8-left 70-79c','8-left <70c':r=>r.p8b==='8-left <70c','80c+ + both trends':r=>r.p8b==='8-left 80c+'&&r.tr15&&r.tr60,'80c+ + normal':r=>r.p8b==='8-left 80c+'&&!r.wild};
for(const [k,f] of Object.entries(conds)) for(const X of [0.7,0.6,0.5]) run(k,X,f);
res.sort((a,b)=>b.tot-a.tot); console.log('favored windows',rows.length,'days',days.toFixed(0));
for(const r of res) console.log((r.per.every(x=>x.pnl>0)?'ALL+ ':'     ')+r.nm.padEnd(30),'n',String(r.N).padStart(4),'avg',(r.tot*100).toFixed(1).padStart(6)+'c','|',r.per.map(x=>x.n?`${Math.round(x.w/x.n*100)}%@${Math.round(x.pc/x.n*100)}c ${(x.pnl/x.n*100).toFixed(1)}c (${x.n})`:'-').join(' | '));
