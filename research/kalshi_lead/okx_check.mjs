import fs from 'node:fs';
// OKX 1s candles for 2026-12-10 14:00-14:30 UTC vs Binance 1s: are the two "leaders" the same thing second by second?
const t0=Date.parse('2026-12-10T14:00:00Z'),t1=t0+1800e3;const ok={};let after=t1;
for(let i=0;i<40&&after>t0;i++){const j=await (await fetch(`https://www.okx.com/api/v5/market/history-candles?instId=BTC-USDT&bar=1s&after=${after}&limit=100`)).json();if(!j.data||!j.data.length)break;for(const c of j.data)ok[+c[0]/1000]=+c[4];after=+j.data.at(-1)[0];await new Promise(r=>setTimeout(r,120));}
const bn={};for(const ln of fs.readFileSync(new URL('./data/bn/BTCUSDT-1s-2026-12-10.csv',import.meta.url).pathname,'utf8').split('\n')){if(!ln)continue;const c=ln.split(',');bn[Math.round(+c[0]/1e6)]=+c[4];}
const ts=Object.keys(ok).map(Number).filter(t=>bn[t]&&ok[t-5]&&bn[t-5]).sort();let sx=0,sy=0,sxx=0,syy=0,sxy=0,n=0,agree=0,big=0;
for(const t of ts){const x=Math.log(ok[t]/ok[t-5])*1e4,y=Math.log(bn[t]/bn[t-5])*1e4;sx+=x;sy+=y;sxx+=x*x;syy+=y*y;sxy+=x*y;n++;if(Math.abs(y)>=3){big++;if(Math.sign(x)===Math.sign(y)&&Math.abs(x)>=1.5)agree++;}}
console.log('seconds',n,'corr of 5s moves',((sxy/n-sx/n*sy/n)/Math.sqrt((sxx/n-(sx/n)**2)*(syy/n-(sy/n)**2))).toFixed(3),'Binance 3bp+ jumps',big,'OKX same way',agree);
