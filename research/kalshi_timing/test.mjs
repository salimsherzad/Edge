process.chdir(new URL('./', import.meta.url).pathname);
import fs from 'fs';
const M=JSON.parse(fs.readFileSync('markets.json')).sort((a,b)=>Date.parse(a.o)-Date.parse(b.o)).filter(m=>m.res==='yes'||m.res==='no');
const C=JSON.parse(fs.readFileSync('candles.json'));
const mv=M.map(m=>Math.abs(m.ev-m.k)); const med=a=>{const s=[...a].sort((x,y)=>x-y);return s[Math.floor(s.length/2)]};
const rows=[];
M.forEach((m,i)=>{ const cs=C[m.t]; if(!cs||cs.length<5||i<700) return; const o=Date.parse(m.o)/1000;
  const at=min=>{ let r=null; for(const c of cs){ if(c[0]<=o+min*60) r=c; else break; } return r&&r[1]&&r[2]?{ask:r[1],bid:r[2],mid:(r[1]+r[2])/2}:null; };
  const wild = mv.slice(i-8,i).reduce((a,b)=>a+b,0)/8 > 1.5*med(mv.slice(i-672,i));
  rows.push({t:o,res:m.res,wild,p:[3,7,10,11,12].reduce((a,k)=>(a[k]=at(k),a),{})}); });
const lead=q=>q?(q.mid>0.5?'yes':q.mid<0.5?'no':null):null; const cost=(q,s)=>s==='yes'?q.ask:+(1-q.bid).toFixed(4);
const fee=p=>Math.ceil(0.07*p*(1-p)*100)/100; // Kalshi fee per contract, rounded up to the cent
const third=[0,1,2].map(k=>rows[Math.floor(k*rows.length/3)].t).concat(Infinity);
function run(nm,f,maxP=0.99){ const res=[0,1,2].map(k=>{ const bs=[]; for(const r of rows.filter(r=>r.t>=third[k]&&r.t<third[k+1])){ const b=f(r); if(!b) continue; const p=cost(b.q,b.s); if(!(p>0.01&&p<=maxP)) continue; bs.push({won:b.s===r.res,p}); }
  const n=bs.length; if(!n) return '-'; const w=bs.filter(b=>b.won).length; const pnl=bs.reduce((a,b)=>a+(b.won?1:0)-b.p-fee(b.p),0);
  return `${(w/n*100).toFixed(1)}% won, paid ${Math.round(bs.reduce((a,b)=>a+b.p,0)/n*100)}c, ${pnl>=0?'+':''}${(pnl/n*100).toFixed(1)}c/bet (${n})`; });
  console.log(nm.padEnd(44),'|',res.join(' | ')); }
const days=(rows.at(-1).t-rows[0].t)/86400; console.log('markets',rows.length,'days',days.toFixed(0),'wild share',(rows.filter(r=>r.wild).length/rows.length).toFixed(2));
for(const [lbl,flt] of [['ALL',()=>true],['NORMAL',r=>!r.wild],['WILD',r=>r.wild]]){ console.log('==',lbl); const g=f=>r=>flt(r)?f(r):null;
 const agree=r=>{const a=lead(r.p[3]),b=lead(r.p[7]); return a&&a===b?a:null;};
 run('leader at 12 left, buy then',g(r=>{const s=lead(r.p[3]);return s&&{s,q:r.p[3]}}));
 run('leader at 8 left, buy then',g(r=>{const s=lead(r.p[7]);return s&&{s,q:r.p[7]}}));
 run('12&8 agree, buy at 8 left',g(r=>{const s=agree(r);return s&&{s,q:r.p[7]}}));
 run('12&8 agree, buy at 5 left',g(r=>{const s=agree(r);return s&&r.p[10]&&{s,q:r.p[10]}}));
 run('12&8 agree, buy at 4 left',g(r=>{const s=agree(r);return s&&r.p[11]&&{s,q:r.p[11]}}));
 run('12&8 agree, flipped at 5 left: buy dip',g(r=>{const s=agree(r);return s&&r.p[10]&&lead(r.p[10])&&lead(r.p[10])!==s&&{s,q:r.p[10]}}));
 run('12&8 agree, dip at 5, back by 3.5: buy',g(r=>{const s=agree(r);return s&&r.p[10]&&r.p[12]&&lead(r.p[10])!==s&&lead(r.p[12])===s&&{s,q:r.p[12]}}));
 run('12&8 agree, buy at 8 left, max 60c',g(r=>{const s=agree(r);return s&&{s,q:r.p[7]}}),0.6);
 run('12&8 agree, buy at 8 left, max 75c',g(r=>{const s=agree(r);return s&&{s,q:r.p[7]}}),0.75);
 run('12&8 agree, flip at 5 left, max 60c',g(r=>{const s=agree(r);return s&&r.p[10]&&lead(r.p[10])!==s&&{s,q:r.p[10]}}),0.6);
}
