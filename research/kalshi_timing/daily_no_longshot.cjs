// Vision's Dec 9 test: at H hours before the KXBTCD 5pm ET close, buy NO on the rung whose YES ask is nearest 16c (within 10-25c),
// only if NO ask (=1-yes_bid) + rounded fee <= 86c; one rung per event. Compared with the 81-90c favorite rule (one per event, nearest 85c)
// at the same timestamp. Thirds by event date, week-block bootstrap, and a random-rung luck check. Usage: node daily_no_longshot.cjs <kd.json>
const fs=require('fs');const J=JSON.parse(fs.readFileSync(process.argv[2]));const fee=a=>Math.ceil(7*a*(1-a))/100;
const evs=Object.values(J).filter(e=>e.rows.length).sort((a,b)=>a.close-b.close);
const es=evs.map(e=>e.close),t1=es[Math.floor(es.length/3)],t2=es[Math.floor(2*es.length/3)];
function pick(e,H,rule){const t=e.close-H*3600;const c=[];for(const r of e.rows){const k=r.c.find(x=>x[0]===t);if(!k||!k[1]||!k[2])continue;
 const ya=k[1],na=+(1-k[2]).toFixed(2),y=r.res==='yes'?1:0;c.push({ya,na,y})}
 if(rule==='noLS'){const a=c.filter(x=>x.ya>=.10&&x.ya<=.25&&x.na+fee(x.na)<=.86).sort((p,q)=>Math.abs(p.ya-.16)-Math.abs(q.ya-.16))[0];return a&&{ask:a.na,won:1-a.y}}
 if(rule==='fav'){const s=[];for(const x of c){s.push({ask:x.ya,won:x.y},{ask:x.na,won:1-x.y})}const a=s.filter(x=>x.ask>=.81&&x.ask<=.90).sort((p,q)=>Math.abs(p.ask-.85)-Math.abs(q.ask-.85))[0];return a}
 if(rule==='rand'){const s=[];for(const x of c){s.push({ask:x.ya,won:x.y},{ask:x.na,won:1-x.y})}const a=s.filter(x=>x.ask>=.70&&x.ask<=.90);return a.length?a[Math.floor(Math.random()*a.length)]:null}}
const pnl=x=>x.won-x.ask-fee(x.ask);const avg=a=>a.length?a.reduce((s,x)=>s+pnl(x),0)/a.length*100:NaN;const f=v=>isNaN(v)?'-':(v>=0?'+':'')+v.toFixed(1);
function run(rule,H){return evs.map(e=>{const p=pick(e,H,rule);return p&&{...p,e:e.close}}).filter(Boolean)}
function boot(a){const wk=new Map();for(const x of a){const w=Math.floor(x.e/604800);if(!wk.has(w))wk.set(w,[]);wk.get(w).push(x)}const W=[...wk.values()];const m=[];
 for(let i=0;i<2000;i++){const s=[];for(let j=0;j<W.length;j++)s.push(...W[Math.floor(Math.random()*W.length)]);m.push(avg(s))}m.sort((p,q)=>p-q);return [m[50],m[1950]]}
console.log(evs.length,'events',new Date(es[0]*1e3).toISOString().slice(0,10),'to',new Date(es.at(-1)*1e3).toISOString().slice(0,10));
for(const H of [12,8,6,4]){for(const rule of ['noLS','fav']){const a=run(rule,H);const b=boot(a);
 console.log(`${H}h ${rule.padEnd(5)} n ${String(a.length).padStart(3)} won ${(100*a.filter(x=>x.won).length/a.length).toFixed(0)}% paid ${(100*a.reduce((s,x)=>s+x.ask,0)/a.length).toFixed(0)}c -> ${f(avg(a))}c/$1 | thirds ${[a.filter(x=>x.e<t1),a.filter(x=>x.e>=t1&&x.e<t2),a.filter(x=>x.e>=t2)].map(z=>f(avg(z))).join(' / ')} | 90% week-boot [${f(b[0])}, ${f(b[1])}]`)}
 const r=[];for(let i=0;i<1000;i++)r.push(avg(run('rand',H)));r.sort((p,q)=>p-q);console.log(`${H}h random 70-90c side, one per event: median ${f(r[500])}c, 95th pct ${f(r[950])}c`)}
