// KALSHI PRICE HONESTY (Dec 9, Salim: "crack how the system works"). For every 15-min BTC market (research/kalshi_lab/data markets.json + candles.json,
// gunzip first): buy YES or NO at the ASK at 13..2 min left; won% vs price paid, profit per $1 contract after the fee (rounded up), thirds.
// Usage: node research/kalshi_timing/price_honesty.cjs <folder with markets.json and candles.json>
const fs=require('fs');const S=process.argv[2];const C=JSON.parse(fs.readFileSync(S+'/candles.json'));
const M=JSON.parse(fs.readFileSync(S+'/markets.json')).filter(m=>m.res==='yes'||m.res==='no').sort((a,b)=>Date.parse(a.o)-Date.parse(b.o));
const t1=Date.parse(M[Math.floor(M.length/3)].o),t2=Date.parse(M[Math.floor(2*M.length/3)].o);const R=[];
for(const m of M){const o=Date.parse(m.o)/1000,c=C[m.t];if(!c)continue;const y=m.res==='yes'?1:0;
 for(const left of [13,11,9,7,5,3,2]){const r=c.find(x=>x[0]===o+900-left*60);if(!r||!r[1]||!r[2])continue;
  const ya=r[1],na=+(1-r[2]).toFixed(2);for(const [side,ask,won] of [['yes',ya,y],['no',na,1-y]]){if(ask<0.02||ask>0.98)continue;R.push({left,ask,won,th:Date.parse(m.o)<t1?0:Date.parse(m.o)<t2?1:2,spread:+(ya-r[2]).toFixed(2)})}}}
const fee=a=>Math.ceil(7*a*(1-a))/100;const bands=[[0.02,0.1],[0.11,0.2],[0.21,0.3],[0.31,0.4],[0.41,0.5],[0.51,0.6],[0.61,0.7],[0.71,0.8],[0.81,0.9],[0.91,0.98]];
const pnl=a=>a.length?a.reduce((s,x)=>s+x.won-x.ask-fee(x.ask),0)/a.length*100:NaN;
console.log('minutes left | price band: n, won%, paid avg, profit c/bet (thirds)');
const good=[];for(const left of [13,11,9,7,5,3,2]){const line=[];for(const [lo,hi] of bands){const a=R.filter(x=>x.left===left&&x.ask>=lo&&x.ask<=hi);if(a.length<60)continue;const th=[0,1,2].map(t=>pnl(a.filter(x=>x.th===t)));
 const p=pnl(a);line.push(`${Math.round(lo*100)}-${Math.round(hi*100)}c ${a.length} ${(100*a.filter(x=>x.won).length/a.length).toFixed(0)}% ${p>=0?'+':''}${p.toFixed(1)}`);if(th.every(v=>v>0))good.push(`${left} left, ${Math.round(lo*100)}-${Math.round(hi*100)}c: ${a.length} bets, ${p.toFixed(1)}c (${th.map(v=>v.toFixed(1)).join('/')})`)}console.log(left+' left |',line.join(' | '))}
console.log('\nPositive in ALL three periods:',good.length?'\n'+good.join('\n'):'none');
const sp=R.map(x=>x.spread).filter(x=>x>0);console.log('avg spread (yes ask - yes bid):',(sp.reduce((a,b)=>a+b,0)/sp.length*100).toFixed(1)+'c');
console.log('fee per $1 contract at 50c:',fee(0.5)*100+'c, at 80c:',fee(0.8)*100+'c, at 90c:',fee(0.9)*100+'c');
