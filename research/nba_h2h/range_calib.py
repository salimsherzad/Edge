# Calibration of the 'likely range' lines (scripts/h2h.mjs): safe ~90%, elevated ~70%. Picked on the first half of the season, checked on the second.
# Run from the repo root after copying data/sports/tracker/games.json to ed/data/sports/tracker/games.json, or edit the path below.
import json,statistics as st,math
R=[r for r in json.load(open('data/sports/tracker/games.json'))['rows'] if not r.get('dnp') and r.get('min')]
by={}
for r in R: by.setdefault(r['p'],[]).append(r)
res={k:[] for k in ['pts','reb','ast','tpm']}
for p,g in by.items():
  g.sort(key=lambda r:r['d'])
  for i in range(10,len(g)):
    prev=g[i-10:i][::-1]; cur=g[i]
    if st.mean(x['min'] for x in prev)<18: continue
    for k in res:
      v=[x[k] for x in prev]; m=0.55*st.mean(v[:5])+0.45*st.mean(v)
      if m < {'pts':6,'reb':3,'ast':2,'tpm':0.8}[k]: continue
      sd=max(st.pstdev(v),0.15*m,0.5)
      res[k].append((m,sd,cur[k],cur['d']))
for z,name in [(1.28,'z1.28'),(1.5,'z1.5'),(1.7,'z1.7'),(0.4,'z0.4'),(0.2,'z0.2'),(0.0,'z0')]:
  out=[]
  for k,L in res.items():
    hits=[a>=math.floor(m-z*sd) for m,sd,a,d in L]; out.append(f"{k} {sum(hits)/len(hits):.2f}")
  print(name,' '.join(out))
print({k:len(v) for k,v in res.items()})
# split halves for chosen
for z in (1.5,0.4):
  for k,L in res.items():
    L2=sorted(L,key=lambda x:x[3]);h=len(L2)//2
    f=lambda S: sum(a>=math.floor(m-z*sd) for m,sd,a,d in S)/len(S)
    print(z,k,round(f(L2[:h]),3),round(f(L2[h:]),3))
print('---grid')
for k,L in res.items():
  L2=sorted(L,key=lambda x:x[3]);h=len(L2)//2
  f=lambda S,z: sum(a>=math.floor(m-z*sd) for m,sd,a,d in S)/len(S)
  best={}
  for tgt in (0.9,0.7):
    zs=[x/20 for x in range(-20,40)]; z=min(zs,key=lambda z:abs(f(L2[:h],z)-tgt))  # pick on first half
    best[tgt]=(z,round(f(L2[:h],z),3),round(f(L2[h:],z),3))
  print(k,best)
