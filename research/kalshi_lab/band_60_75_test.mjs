import fs from 'fs';import {SIDES,FILTS,MINS,sim,stat,name} from './rules.mjs';
const R=JSON.parse(fs.readFileSync('./data/feats.json')).sort((a,b)=>a.t-b.t);
const P=[0,1,2,3,4].map(k=>R[Math.floor(k*R.length/5)].t).concat(Infinity),days=(R.at(-1).t-R[0].t)/86400;
const out=[];
for(const [lo,hi] of [[0.6,0.75],[0.55,0.8]])for(const mins of['5-7','9-10','any'])for(const side of Object.keys(SIDES))for(const filt of Object.keys(FILTS))for(const co of[0,0.9]){
 const u={side,filt,mins,minP:lo,maxP:hi,edge:-1,co},xs=sim(R,u);if(xs.length<80)continue;const per=[0,1,2,3,4].map(k=>stat(xs.filter(x=>x.t>=P[k]&&x.t<P[k+1])));
 out.push({n:name(u),all:stat(xs),per,wins:per.filter(p=>p.n>=10&&p.avg>0).length,perDay:+(xs.length/days).toFixed(1)})}
console.log('tried',out.length,'rules in his band, markets',R.length,'days',days.toFixed(0));
const best=out.filter(x=>x.all.avg>0).sort((a,b)=>b.all.avg-a.all.avg);console.log('positive overall:',best.length);
for(const x of best.slice(0,10))console.log(x.n.padEnd(78),(x.all.avg*100).toFixed(1)+'c/bet',x.all.n,'bets',(x.all.win*100|0)+'% won',x.perDay+'/day','periods',x.per.map(p=>(p.avg*100).toFixed(1)).join(' '),'wins',x.wins);
const rnd=out.filter(x=>x.n.startsWith('back under')&&x.n.includes('| none |'));
const none=out.filter(x=>x.n.includes('| none |')&&x.n.includes('hold')&&x.n.includes('60-75')&&x.n.includes('min any'));console.log('--- plain, no filter, 60-75c, hold, any minute:');for(const x of none)console.log(x.n.padEnd(70),(x.all.avg*100).toFixed(1)+'c/bet',x.all.n,'bets',(x.all.win*100|0)+'% won');
const allpos4=out.filter(x=>x.wins>=4&&x.all.avg>0);console.log('rules positive in 4+ of 5 periods:',allpos4.length);for(const x of allpos4.slice(0,8))console.log(x.n.padEnd(78),(x.all.avg*100).toFixed(1)+'c',x.all.n,'bets',x.perDay+'/day');
fs.writeFileSync('/tmp/claude-0/bucko_result.json',JSON.stringify({tried:out.length,positive:best.length,pass45:allpos4.length,top:best.slice(0,20)},null,1));
