// NY MORNING FAVORITE CHECK (Dec 10, Vision's open test): favorite = side with ask 55-95c at 6:00 / 5:00 left; 8 AM-noon ET vs other hours,
// fee rounded up, halves, other hours re-weighted to the same price mix, whole-day bootstrap. Usage (gunzip kalshi_lab/data first):
// node morning_favorite_check.cjs <folder with markets.json + candles.json> <from ISO> <to ISO>
const fs=require('fs');const D=process.argv[2];const C=JSON.parse(fs.readFileSync(D+'/candles.json'));
const M=JSON.parse(fs.readFileSync(D+'/markets.json')).filter(m=>m.res==='yes'||m.res==='no');
const fee=p=>Math.ceil(7*p*(1-p))/100;const fmt=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'numeric',hour12:false,year:'numeric',month:'2-digit',day:'2-digit'});
const cut=Date.parse(process.argv[3]||'2026-11-16T00:00:00Z'),end=Date.parse(process.argv[4]||'2026-12-01T00:00:00Z');
for(const left of [6,5]){const R=[];
for(const m of M){const oms=Date.parse(m.o);if(oms<cut||oms>=end)continue;const o=oms/1000,c=C[m.t];if(!c)continue;const r=c.find(x=>x[0]===o+900-left*60);if(!r||!r[1]||!r[2])continue;
 const ya=r[1],na=+(1-r[2]).toFixed(2);let side,p;if(ya>=0.55&&ya<=0.95){side='yes';p=ya}else if(na>=0.55&&na<=0.95){side='no';p=na}else continue;
 const won=(m.res===side)?1:0;const parts=Object.fromEntries(fmt.formatToParts(new Date(oms)).map(x=>[x.type,x.value]));const h=+parts.hour%24;
 R.push({t:oms,day:parts.year+parts.month+parts.day,h,p,won,net:won-p-fee(p),band:Math.min(3,Math.floor((p-0.55)/0.1))});}
R.sort((a,b)=>a.t-b.t);
const st=a=>a.length?`${a.length} bets won ${(100*a.reduce((s,x)=>s+x.won,0)/a.length).toFixed(0)}% paid ${(100*a.reduce((s,x)=>s+x.p,0)/a.length).toFixed(0)}c net ${(100*a.reduce((s,x)=>s+x.net,0)/a.length).toFixed(1)}c`:'0';
const inB=R.filter(x=>x.h>=8&&x.h<12),out=R.filter(x=>!(x.h>=8&&x.h<12));
const half=a=>{const n=a.length;return [a.slice(0,n/2|0),a.slice(n/2|0)]};
console.log(`\n${left}:00 left, ${new Date(cut).toISOString().slice(0,10)}..${new Date(end).toISOString().slice(0,10)}`);
console.log(' 8-12 ET :',st(inB),'| halves',half(inB).map(a=>st(a).split('net ')[1]).join(' / '));
console.log(' other   :',st(out),'| halves',half(out).map(a=>st(a).split('net ')[1]).join(' / '));
// matched on ask band: reweight 'other' to inB band mix
const bandNet=b=>{const a=out.filter(x=>x.band===b);return a.length?a.reduce((s,x)=>s+x.net,0)/a.length:0};
const matched=inB.reduce((s,x)=>s+bandNet(x.band),0)/inB.length;console.log(' other, matched to 8-12 price mix: net',(100*matched).toFixed(1)+'c');
// day bootstrap: P(inB mean net <= 0)
const days=[...new Set(inB.map(x=>x.day))];const byD=Object.fromEntries(days.map(d=>[d,inB.filter(x=>x.day===d)]));let neg=0;
for(let s=0;s<4000;s++){let S=0,N=0;for(let i=0;i<days.length;i++){const a=byD[days[Math.random()*days.length|0]];for(const x of a){S+=x.net;N++}}if(S/N<=0)neg++}
console.log(' day-bootstrap chance 8-12 net <= 0:',(100*neg/4000).toFixed(0)+'%', days.length,'days');}
