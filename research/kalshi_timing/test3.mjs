process.chdir(new URL('./', import.meta.url).pathname);
import fs from 'fs';
const M=JSON.parse(fs.readFileSync('markets.json')).sort((a,b)=>Date.parse(a.o)-Date.parse(b.o)).filter(m=>m.res==='yes'||m.res==='no');
const C=JSON.parse(fs.readFileSync('candles.json')); const mv=M.map(m=>Math.abs(m.ev-m.k)); const med=a=>{const s=[...a].sort((x,y)=>x-y);return s[Math.floor(s.length/2)]};
const fee=p=>Math.ceil(0.07*p*(1-p)*100)/100; const rows=[];
M.forEach((m,i)=>{ const cs=C[m.t]; if(!cs||cs.length<5||i<700) return; const o=Date.parse(m.o)/1000;
  const at=min=>{let r=null;for(const c of cs){if(c[0]<=o+min*60) r=c; else break;} return r&&r[1]&&r[2]?{mid:(r[1]+r[2])/2}:null;};
  const L=q=>q?(q.mid>0.5?'yes':q.mid<0.5?'no':null):null; const a=L(at(3)),b=L(at(7)); if(!a||a!==b) return;
  // per-minute candles after the 8-min-left mark: [minute, close cost, best (lowest) cost inside the minute] for the favored side
  const after=cs.filter(c=>c[0]>o+7*60&&c[0]<=o+14*60).map(c=>{const mn=Math.round((c[0]-o)/60); return a==='yes'?[mn,c[1],c[3]]:[mn,c[2]?1-c[2]:null,c[4]?1-c[4]:null];});
  rows.push({t:o,s:a,won:a===m.res,after,wild:mv.slice(i-8,i).reduce((x,y)=>x+y,0)/8>1.5*med(mv.slice(i-672,i))}); });
const third=[0,1,2].map(k=>rows[Math.floor(k*rows.length/3)].t).concat(Infinity); const days=(rows.at(-1).t-rows[0].t)/86400;
function run(nm,X,mode,last=14,flt=()=>true){ const all=[]; console.log(nm.padEnd(42),'|',[0,1,2].map(k=>{const bs=[];
  for(const r of rows.filter(r=>r.t>=third[k]&&r.t<third[k+1]&&flt(r))){ let p=null;
    for(const [mn,cl,lo] of r.after){ if(mn>last) break; if(mode==='see'&&cl&&cl<=X){p=cl;break;} if(mode==='limit'&&lo&&lo<=X){p=X;break;} }
    if(p&&p>0.02) bs.push({won:r.won,p}); }
  all.push(...bs); const n=bs.length; if(!n) return '-'; const w=bs.filter(b=>b.won).length, pnl=bs.reduce((a,b)=>a+(b.won?1:0)-b.p-fee(b.p),0); return `${(w/n*100).toFixed(0)}% @${Math.round(bs.reduce((a,b)=>a+b.p,0)/n*100)}c ${pnl>=0?'+':''}${(pnl/n*100).toFixed(1)}c (${n})`;}).join(' | '),'| per day',(all.length/days).toFixed(1)); }
console.log('windows where 12 & 8 agree:',rows.length,'of ~',Math.round(days*96),'| days',days.toFixed(0));
for(const X of [0.6,0.55,0.5]){ run(`wait for <=${X*100}c, buy when seen`,X,'see'); run(`  resting limit at ${X*100}c`,X,'limit'); }
console.log('-- only until 4 min left'); for(const X of [0.6,0.55,0.5]) run(`wait <=${X*100}c by 4 left, buy when seen`,X,'see',11);
console.log('-- normal markets only'); for(const X of [0.6,0.55]) run(`wait <=${X*100}c, normal`,X,'see',14,r=>!r.wild);
console.log('-- wild markets only'); for(const X of [0.6,0.55]) run(`wait <=${X*100}c, wild`,X,'see',14,r=>r.wild);
