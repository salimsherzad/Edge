import fs from 'fs'; const D=new URL('./', import.meta.url).pathname;
const M=JSON.parse(fs.readFileSync(D+'markets.json')).filter(m=>m.res==='yes'||m.res==='no'); const C=JSON.parse(fs.readFileSync(D+'candles.json')); const Z=JSON.parse(fs.readFileSync(D+'zones.json'));
const fee=p=>Math.ceil(0.07*p*(1-p)*100)/100; const rows=[];
for(const m of M){ const o=Date.parse(m.o)/1000; const z=Z[o]; const cs=C[m.t]; if(!z||!cs) continue;
  const at=min=>{let r=null;for(const c of cs){if(c[0]<=o+min*60) r=c; else break;} return r&&r[1]&&r[2]?{ask:r[1],bid:r[2],mid:(r[1]+r[2])/2}:null;};
  rows.push({t:o,res:m.res,z:z.z,tr:z.tr60,p:{1:at(1),2:at(2),3:at(3),7:at(7)}}); }
rows.sort((a,b)=>a.t-b.t); const third=[0,1,2].map(k=>rows[Math.floor(k*rows.length/3)].t).concat(Infinity);
const side=d=>d>0?'yes':'no', cost=(q,s)=>s==='yes'?q.ask:+(1-q.bid).toFixed(4), lead=q=>q?(q.mid>0.5?'yes':q.mid<0.5?'no':null):null;
function run(nm,f,maxP=0.6){ console.log(nm.padEnd(46),'|',[0,1,2].map(k=>{const bs=[];for(const r of rows.filter(r=>r.t>=third[k]&&r.t<third[k+1])){const b=f(r); if(!b||!b.q) continue; const p=cost(b.q,b.s); if(!(p>0.02&&p<=maxP)) continue; bs.push({won:b.s===r.res,p});}
 const n=bs.length; if(!n) return '-'; const w=bs.filter(b=>b.won).length, pnl=bs.reduce((a,b)=>a+(b.won?1:0)-b.p-fee(b.p),0); return `${(w/n*100).toFixed(1)}% @${Math.round(bs.reduce((a,b)=>a+b.p,0)/n*100)}c ${pnl>=0?'+':''}${(pnl/n*100).toFixed(1)}c (${n})`;}).join(' | ')); }
console.log('rows',rows.length,'zone rows',rows.filter(r=>r.z).length, 'days', ((rows.at(-1).t-rows[0].t)/86400).toFixed(0));
run('LAB now: zone bounce, buy at 1 min in (<=60c)',r=>r.z&&{s:side(r.z),q:r.p[1]});
run('zone bounce, buy at 2 min in',r=>r.z&&{s:side(r.z),q:r.p[2]});
run('zone + 1h trend agree, 1 min in',r=>r.z&&r.z===r.tr&&{s:side(r.z),q:r.p[1]});
run('zone, side leading at 12 left, buy then',r=>r.z&&lead(r.p[3])===side(r.z)&&{s:side(r.z),q:r.p[3]},0.9);
run('zone, leading at 12 AND 8 left, buy at 8',r=>r.z&&lead(r.p[3])===side(r.z)&&lead(r.p[7])===side(r.z)&&{s:side(r.z),q:r.p[7]},0.9);
run('zone, NOT leading at 8 left (cheap), buy',r=>r.z&&lead(r.p[7])&&lead(r.p[7])!==side(r.z)&&{s:side(r.z),q:r.p[7]},0.6);
