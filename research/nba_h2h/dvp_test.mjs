// Walk-forward test of opponent defense vs position + overall (Dec 11): does a player beat his last-10 average more often vs easy defenses?
// Run from the repo root: node research/nba_h2h/dvp_test.mjs
import fs from 'fs';
const rows=JSON.parse(fs.readFileSync('data/sports/tracker/games.json')).rows.filter(r=>!r.dnp&&r.min).sort((a,b)=>a.d.localeCompare(b.d));
const pg=p=>/C/.test(p)?'C':/F/.test(p)?'F':'G';
const dates=[...new Set(rows.map(r=>r.d))].sort();
const byP=new Map();const res={};const team={};
const K=['pts','reb','ast','tpm'];
for(const d of dates){ if(d<'2026-11-10'){} 
  const prior=rows.filter(r=>r.d<d);
  // dvp ranks walk-forward
  const m=new Map();for(const r of prior){if(r.min<10)continue;for(const k of K){const key=r.opp+'|'+pg(r.pos)+'|'+k;const a=m.get(key)||{s:0,n:0};a.s+=r[k]*36/r.min;a.n++;m.set(key,a)}}
  const rank={};for(const P of['G','F','C'])for(const k of K){const L=[...m].filter(([key,a])=>key.endsWith('|'+P+'|'+k)&&a.n>=25).map(([key,a])=>[key.split('|')[0],a.s/a.n]).sort((x,y)=>y[1]-x[1]);L.forEach(([t],i)=>rank[t+'|'+P+'|'+k]={r:i+1,of:L.length})}
  // team pts allowed rank
  const tp=new Map();const gm=new Map();for(const r of prior){const key=r.opp;tp.set(key,(tp.get(key)||0)+r.pts);gm.set(key+'|'+r.g,1)}
  const gc={};for(const k of gm.keys()){const t=k.split('|')[0];gc[t]=(gc[t]||0)+1}
  const TL=[...tp].map(([t,s])=>[t,s/gc[t]]).sort((a,b)=>b[1]-a[1]);const trank={};TL.forEach(([t],i)=>trank[t]={r:i+1,of:TL.length});
  for(const r of rows.filter(x=>x.d===d)){const h=(byP.get(r.p)||[]).slice(-10);
    if(h.length>=5&&d>='2026-11-12'){const mn=h.reduce((s,x)=>s+x.min,0)/h.length; if(mn>=15) for(const k of K){const av=h.reduce((s,x)=>s+x[k],0)/h.length;if(k==='tpm'&&av<1)continue;if(k==='ast'&&av<2)continue;
      const dr=rank[r.opp+'|'+pg(r.pos)+'|'+k];if(!dr||dr.of<20)continue;const b=dr.r<=6?'easy6':dr.r<=10?'easy10':dr.r>dr.of-6?'tough6':dr.r>dr.of-10?'tough10':'mid';
      const tr=trank[r.opp];const tb=tr&&tr.of>=20?(tr.r<=8?'Teasy':tr.r>tr.of-8?'Ttough':'Tmid'):'T?';
      for(const key of [k+'|'+b,k+'|'+tb,'ALL|'+b,'ALL|'+tb, 'ALL|'+b+'+'+tb]){const o=res[key]||{n:0,over:0,diff:0};o.n++;if(r[k]>av)o.over++;o.diff+=(r[k]-av)/Math.max(av,1);res[key]=o}}}
    if(!byP.has(r.p))byP.set(r.p,[]);byP.get(r.p).push(r);}
}
for(const [k,o] of Object.entries(res).sort())console.log(k.padEnd(28),o.n,'over%',(100*o.over/o.n).toFixed(1),'avg diff%',(100*o.diff/o.n).toFixed(1));
