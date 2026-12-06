import fs from 'fs';
const D=JSON.parse(fs.readFileSync('/tmp/claude-0/data.json'));const c15=D.c15,c60=D.c60;const FEE=30;
console.log('15m',c15.length,'1h',c60.length,new Date(c60[0].t*1000).toISOString().slice(0,10),new Date(c60.at(-1).t*1000).toISOString().slice(0,10));
const atr=(c,n=14)=>{const o=[];let a=0;c.forEach((b,i)=>{const p=c[i-1];const tr=p?Math.max(b.h-b.l,Math.abs(b.h-p.c),Math.abs(b.l-p.c)):b.h-b.l;a=i?(a*(n-1)+tr)/n:tr;o.push(a)});return o};
const ema=(x,n)=>{const k=2/(n+1);const o=[];x.forEach((v,i)=>o.push(i?v*k+o[i-1]*(1-k):v));return o};
const A60=atr(c60),e200=ema(c60.map(b=>b.c),200),e50=ema(c60.map(b=>b.c),50);
const piv=(c,k,hi,w=3)=>{for(let j=1;j<=w;j++){if(hi?c[k-j].h>=c[k].h||c[k+j].h>c[k].h:c[k-j].l<=c[k].l||c[k+j].l<c[k].l)return false}return true};
const i15=t=>{let lo=0,hi=c15.length-1,r=-1;while(lo<=hi){const m=(lo+hi)>>1;if(c15[m].t<=t){r=m;lo=m+1}else hi=m-1}return r};
const sess=h=>h<8?'Asia 00-08':h<13?'London 08-13':h<21?'NewYork 13-21':'Late 21-24';
// events: BOS on 1h
const ev=[];for(let i=40;i<c60.length-4;i++){let sh=null,sl=null;for(let k=i-4;k>=i-40&&(sh==null||sl==null);k--){if(sh==null&&piv(c60,k,true))sh=c60[k].h;if(sl==null&&piv(c60,k,false))sl=c60[k].l}
 const b=c60[i],p=c60[i-1];const d=sh!=null&&b.c>sh&&p.c<=sh?1:sl!=null&&b.c<sl&&p.c>=sl?-1:0;if(d)ev.push({i,d,lvl:d>0?sh:sl,t:b.t+3600,a:A60[i],hr:new Date(b.t*1000).getUTCHours(),tr:b.c>e200[i]?1:-1})}
function run(P){const tr=[];let busy=0;for(const e of ev){if(P.filt&&!P.filt(e))continue;if(e.t<busy)continue;let ent=null,t0=e.t;
  if(P.mode==='now'){ent={px:c60[e.i].c,t:e.t}}
  else{const j0=i15(e.t);for(let j=j0+1;j<Math.min(c15.length,j0+1+P.wait*4);j++){const b=c15[j];if(e.d>0?b.c<e.lvl-P.dead*e.a:b.c>e.lvl+P.dead*e.a)break; if(e.d>0?b.l<=e.lvl+P.tol*e.a:b.h>=e.lvl-P.tol*e.a){ent={px:e.lvl+e.d*P.tol*e.a*0,t:b.t+900,j};break}}}
  if(!ent)continue;const sd=P.sk*e.a,stop=ent.px-e.d*sd,tp=ent.px+e.d*P.tk*sd;let ex=null,j=i15(ent.t)||0;if(P.mode!=='now')j=ent.j;
  for(let k=j+(P.mode==='now'?1:1);k<Math.min(c15.length,j+1+P.hold*4);k++){const b=c15[k];if(e.d>0?b.l<=stop:b.h>=stop){ex=stop;busy=b.t+900;break}if(e.d>0?b.h>=tp:b.l<=tp){ex=tp;busy=b.t+900;break}}
  if(ex==null){const b=c15[Math.min(c15.length-1,j+P.hold*4)];ex=b.c;busy=b.t+900}
  tr.push({t:e.t,r:(e.d*(ex-ent.px)-FEE)/sd,hr:e.hr})}
 return tr}
const days=(c60.at(-1).t-c60[0].t)/86400,mid=(c60[0].t+c60.at(-1).t)/2;
const S=tr=>{const n=tr.length,s=tr.reduce((a,x)=>a+x.r,0);return{n,w:n?tr.filter(x=>x.r>0).length/n:0,e:n?s/n:0,sum:s}};
const rows=[];
for(const mode of['now','retest'])for(const sk of[1,1.5,2])for(const tk of[1.5,2,3])for(const trendF of[0,1])for(const sessF of['all','London 08-13','NewYork 13-21','Asia 00-08','Late 21-24','Lon+NY'])for(const [wait,tol,dead] of(mode==='now'?[[0,0,0]]:[[4,0.2,0.8],[8,0.3,1.0],[12,0.5,1.0]])){
 const P={mode,sk,tk,wait,tol,dead,hold:12,filt:e=>(!trendF||e.d===e.tr)&&(sessF==='all'||(sessF==='Lon+NY'?(sess(e.hr).startsWith('London')||sess(e.hr).startsWith('New')):sess(e.hr)===sessF))};
 const tr=run(P),a=S(tr.filter(x=>x.t<mid)),b=S(tr.filter(x=>x.t>=mid));rows.push({mode,sk,tk,trendF,sessF,wait,tol,n:tr.length,perDay:+(tr.length/days).toFixed(2),a,b,all:S(tr)})}
console.log('combos',rows.length);
const ok=rows.filter(r=>r.a.n>=15&&r.b.n>=15&&r.a.e>0.05&&r.b.e>0.05).sort((x,y)=>Math.min(y.a.e,y.b.e)-Math.min(x.a.e,x.b.e));
console.log('pass both halves',ok.length);for(const r of ok.slice(0,12))console.log(r.mode,'sl',r.sk,'tp',r.tk,'trend',r.trendF,r.sessF,'wait',r.wait,'tol',r.tol,'| trades/day',r.perDay,'n',r.n,'| H1 win',(r.a.w*100|0)+'% exp',r.a.e.toFixed(2),'| H2 win',(r.b.w*100|0)+'% exp',r.b.e.toFixed(2),'| total R',r.all.sum.toFixed(1));
const base=rows.filter(r=>r.mode==='now'&&r.sessF==='all'&&!r.trendF&&r.sk===1.5&&r.tk===3)[0];console.log('baseline immediate BOS',JSON.stringify(base.all),'perDay',base.perDay);
const bs={};for(const r of rows.filter(r=>r.sk===1.5&&r.tk===2&&!r.trendF&&r.mode==='retest'&&r.wait===8))bs[r.sessF]={n:r.all.n,win:+(r.all.w*100).toFixed(0),exp:+r.all.e.toFixed(2)};console.log('retest by session (sl1.5,tp2)',JSON.stringify(bs));
const bn={};for(const r of rows.filter(r=>r.sk===1.5&&r.tk===2&&!r.trendF&&r.mode==='now'))bn[r.sessF]={n:r.all.n,win:+(r.all.w*100).toFixed(0),exp:+r.all.e.toFixed(2)};console.log('immediate by session',JSON.stringify(bn));
fs.writeFileSync('/tmp/claude-0/rt_top.json',JSON.stringify({tested:rows.length,pass:ok.length,top:ok.slice(0,30)},null,1));
