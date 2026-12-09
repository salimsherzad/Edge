const fs=require('fs');const E=require('../../engine.js');const B=JSON.parse(fs.readFileSync(process.argv[2])),at=new Map(B.map(r=>[r[0],r]));
// segments in minutes LEFT [from,to], decision minutes left
const DS=[['NOW 40-35/30-25/20-15, decide 15',[[40,35],[30,25],[20,15]],15],
 ['15m-NEW scaled x4: 44-36/36-28/32-24, decide 24',[[44,36],[36,28],[32,24]],24],
 ['44-36/36-28/32-24, decide 15',[[44,36],[36,28],[32,24]],15],
 ['30-25/25-20/20-15, decide 15',[[30,25],[25,20],[20,15]],15],
 ['40-30/30-20/25-15, decide 15',[[40,30],[30,20],[25,15]],15],
 ['35-30/30-25/25-20, decide 20',[[35,30],[30,25],[25,20]],20],
 ['25-20/20-15/18-15, decide 15',[[25,20],[20,15],[18,15]],15]];
const hrs=[];for(const r of B){const h0=r[0];if(h0%3600)continue;const m=[];let ok=true;for(let i=0;i<60;i++){const x=at.get(h0+60*i);if(!x){ok=false;break}m.push(x)}const pv=at.get(h0-60);if(!ok)continue;
 const line=pv?(pv[1]+pv[2]+pv[3]+pv[4])/4:m[0][1];if(m[59][4]===line)continue;hrs.push({h0,m,line,res:m[59][4]>=line?1:-1});}
const t1=hrs[Math.floor(hrs.length/3)].h0,t2=hrs[Math.floor(2*hrs.length/3)].h0;console.log(hrs.length,'hours');
const pc=a=>a.length?(100*a.filter(x=>x.won).length/a.length).toFixed(1):'-';
for(const [nm,segs,dec] of DS){const rows=[];for(const H of hrs){const S=segs.map(([a,z])=>{let u=0,dist=0,last=null,n=0;for(let i=60-a;i<60-z;i++){const x=H.m[i],q=E.minuteShare(x[1],x[2],x[3],x[4],H.line);u+=q.up;dist+=q.dist;last=q.last;n++}return E.ktSeg(u,n-u,dist,last,H.line)});
 const pre=E.ktCall(S,true),p=H.m[60-dec-1][4],same=(p>=H.line?1:-1)===pre.d,kc=E.ktCall(S,same);rows.push({t:H.h0,...kc,won:kc.d===H.res})}
 const a3=rows.filter(x=>x.agree===3),th=a=>[a.filter(x=>x.t<t1),a.filter(x=>x.t>=t1&&x.t<t2),a.filter(x=>x.t>=t2)].map(pc).join('/');
 console.log(nm.padEnd(46),'| all',pc(rows)+'%','| 3/3',pc(a3)+'%',`(${(100*a3.length/rows.length).toFixed(0)}% of hrs) thirds ${th(a3)}`,'| A',pc(rows.filter(x=>x.grade==='A')),'B',pc(rows.filter(x=>x.grade==='B')),'C',pc(rows.filter(x=>x.grade==='C')),'lean',pc(rows.filter(x=>x.agree===2&&x.rate>50)),'leanO',pc(rows.filter(x=>x.agree===2&&x.rate<50)));}
