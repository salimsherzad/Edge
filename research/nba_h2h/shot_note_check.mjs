// Ultron check (Jan 1, 3 PM run) of the v13.75 shot note: which number predicts tonight best for HOT / COLD / SAME, and HOT vs his games 6-10 (before the run). Run: node research/nba_h2h/shot_note_check.mjs
import { allRows } from '../../scripts/prob_rows.mjs';
import { shotGap, L5, MINU } from '../../scripts/h2h_shot_lib.mjs';
const day = d => Math.round(Date.parse(d + 'T00:00:00Z') / 864e5);
const mean = (a, k) => a.reduce((s, x) => s + x[k], 0) / a.length;
const R = allRows().filter(r => r && r.g && r.d && r.p && !r.dnp && r.min > 0).sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:0);
const byP = new Map(); for (const r of R) { if (!byP.has(r.p)) byP.set(r.p, []); byP.get(r.p).push(r); }
const C = [];
for (const a of byP.values()) for (let j = L5 + MINU; j < a.length; j++) { const row=a[j], prev=a.slice(0,j), r10=prev.slice(-10).filter(x=>day(row.d)-day(x.d)<=60);
  if (r10.length<5 || mean(r10.slice(-5),'min')<12) continue; const base=mean(r10,'pts'); if(!(base>0)) continue;
  const sp=shotGap(prev,row.d); if(!sp) continue; const old=r10.slice(0,-5);
  C.push({d:row.d, side:sp.side, got:row.pts||0, l10:base, p5:sp.p5, fair:sp.fair, old: old.length? mean(old,'pts'):null, sea: mean(prev.filter(x=>day(row.d)-day(x.d)<=200),'pts')}); }
C.sort((a,b)=>a.d<b.d?-1:1);
const halves=[C.slice(0,C.length/2|0), C.slice(C.length/2|0)];
for (const [name,s] of [['HOT',1],['COLD',-1],['SAME',0]]) for (const [hi,H] of [['all',C],['1st half',halves[0]],['2nd half',halves[1]]]) { const A=H.filter(c=>c.side===s); const out=[name,hi,A.length];
  for (const k of ['l10','p5','fair','sea']) { const bias=A.reduce((x,c)=>x+c.got-c[k],0)/A.length, mae=A.reduce((x,c)=>x+Math.abs(c.got-c[k]),0)/A.length; out.push(`${k} bias ${bias.toFixed(2)} mae ${mae.toFixed(2)}`); }
  const B=A.filter(c=>c.old!=null); out.push(`vs games6-10 ${(100*(B.reduce((x,c)=>x+c.got,0)/B.reduce((x,c)=>x+c.old,0)-1)).toFixed(1)}% n${B.length}`);
  console.log(out.join(' | ')); }
