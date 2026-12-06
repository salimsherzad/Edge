import fs from 'fs';import {SIDES,FILTS,sim,stat,name} from '/home/claude/edge/research/kalshi_lab/rules.mjs';
const R=JSON.parse(fs.readFileSync('/home/claude/edge/research/kalshi_lab/data/feats.json')).sort((a,b)=>a.t-b.t);
const P=[0,1,2,3,4].map(k=>R[Math.floor(k*R.length/5)].t).concat(Infinity),days=(R.at(-1).t-R[0].t)/86400;
const base=[{side:'tr15',filt:'press, ET 4pm-12am',mins:'9-10'},{side:'tr15',filt:'press agree',mins:'any'},{side:'tr15',filt:'press+mom',mins:'any'},{side:'press',filt:'Eve',mins:'9-10'},{side:'tr15',filt:'press agree',mins:'5-7'},{side:'mom',filt:'none',mins:'any'},{side:'tr15',filt:'none',mins:'any'}];
for(const b of base)for(const [lo,hi] of[[0.6,0.75],[0.55,0.8]]){const row=[];
 for(const co of[0,0.9,0.94,0.95,0.97]){const u={...b,minP:lo,maxP:hi,edge:-1,co},xs=sim(R,u);const s=stat(xs);const per=[0,1,2,3,4].map(k=>stat(xs.filter(x=>x.t>=P[k]&&x.t<P[k+1])));row.push(`${co?'co'+Math.round(co*100):'hold'}: ${(s.avg*100).toFixed(1)}c ${per.filter(p=>p.avg>0).length}/5`)}
 const n=sim(R,{...b,minP:lo,maxP:hi,edge:-1,co:0}).length;console.log(`${b.side} | ${b.filt} | ${b.mins} | ${lo*100}-${hi*100}c | ${n} bets ${(n/days).toFixed(1)}/day || ${row.join(' | ')}`)}
