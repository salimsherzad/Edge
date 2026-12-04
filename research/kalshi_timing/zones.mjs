import fs from 'fs'; import vm from 'node:vm';
const R=new URL('../', import.meta.url).pathname;
const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(R+'../engine.js', 'utf8'), ctx); const E = ctx.window.E;
const { c15, c60 } = JSON.parse(fs.readFileSync(R+'data.json'));
const lb = (arr, t, g = 0) => { let lo = 0, hi = arr.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m].t + g <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
const atrAt = t => { const i = lb(c60, t, 3600); const c = c60.slice(Math.max(0, i - 14), i + 1); return c.reduce((s, b) => s + b.h - b.l, 0) / c.length; };
const st60 = E.supertrend(c60).dir, st15 = E.supertrend(c15).dir;
const KZ = []; const start=Date.parse('2026-09-20')/1000;
for (let i = 140; i < c60.length; i++) { const t = c60[i].t + 3600; if(t<start) continue; const i15 = lb(c15, t, 900); KZ.push({ t, K: E.keyZones(c15.slice(i15 - 119, i15 + 1), c60.slice(i - 119, i + 1), c60[i].c, null, null) }); }
const out={};
for (let j = 600; j < c15.length; j++) { const b = c15[j], t = b.t; if(t<start+3600) continue; const ki = lb(KZ, t); if (ki < 0) continue; const K = KZ[ki].K, a = atrAt(t), p = b.o;
  const dem = K.dem.strong || K.dem.near, sup = K.sup.strong || K.sup.near;
  const nd = dem && p >= dem.bot && p <= dem.top + 0.25 * a, ns = sup && p <= sup.top && p >= sup.bot - 0.25 * a;
  out[t]={z: nd && !ns ? 1 : ns && !nd ? -1 : 0, tr60: st60[lb(c60,t,3600)], tr15: st15[j-1]}; }
fs.writeFileSync(new URL('zones.json', import.meta.url),JSON.stringify(out)); console.log(Object.keys(out).length);
