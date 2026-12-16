// QUANTPEDIA "MAX(10) overnight" (outside idea, Dec 16): buy BTC at the NYSE close (4 PM ET) on Friday, Monday or Tuesday when BTC is at a
// 10-day high, sell at the next NYSE open (9:30 AM ET; Friday -> Monday). Source: quantpedia.com/how-to-profitably-trade-bitcoins-overnight-sessions
// (their data 2015-2024). Our test: Coinbase 1h candles, 2 years, $30 per BTC cost, split in thirds, vs the same holds on every other weekday
// close and vs random entry hours with the same holding time. "10-day high" = the 4 PM price is at/above every 4 PM price of the prior 10 days.
// Run: node research/overnight/max10_overnight.mjs  (fetches and caches research/overnight/c60_2y.json; the cache is not committed)
import fs from 'fs';
const F = new URL('./c60_2y.json', import.meta.url), COST = 30, sleep = ms => new Promise(r => setTimeout(r, ms));
let c60;
if (fs.existsSync(F)) c60 = JSON.parse(fs.readFileSync(F)); else { const g = 3600, end = Math.floor(Date.now() / 1000 / g) * g, start = end - 730 * 86400, m = new Map();
  for (let s = start; s < end; s += 300 * g) { const e = Math.min(end, s + 300 * g); for (let k = 0; k < 4; k++) { try { const j = await (await fetch(`https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=${g}&start=${new Date(s * 1000).toISOString()}&end=${new Date(e * 1000).toISOString()}`, { headers: { 'user-agent': 'bt' } })).json(); for (const [t, l, h, o, c] of j) m.set(t, { t, o, h, l, c }); break; } catch (x) { await sleep(1000); } } await sleep(150); }
  c60 = [...m.values()].sort((a, b) => a.t - b.t); fs.writeFileSync(F, JSON.stringify(c60)); }
const fmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23', weekday: 'short', minute: 'numeric' });
const ny = t => { const p = Object.fromEntries(fmt.formatToParts(new Date(t * 1000)).map(x => [x.type, x.value])); return { h: +p.hour, wd: p.weekday }; };
const byT = new Map(c60.map(b => [b.t, b]));
// 4 PM ET price = open of the 16:00 ET hourly bar; 9:30 open ~ midpoint: use open of the 9:00 bar's close (= open of 10:00 bar) minus nothing -> we use the 9:00 bar's open+close average as 9:30 proxy
const closes = c60.filter(b => { const n = ny(b.t); return n.h === 16 && !['Sat', 'Sun'].includes(n.wd); }).map(b => ({ t: b.t, px: b.o, wd: ny(b.t).wd }));
const openAfter = t => { for (let k = t + 3600; k < t + 5 * 86400; k += 3600) { const b = byT.get(k); if (!b) continue; const n = ny(k); if (n.h === 9 && !['Sat', 'Sun'].includes(n.wd)) return { t: k, px: (b.o + b.c) / 2 }; } return null; };
const T = [];
for (let i = 10; i < closes.length; i++) { const c = closes[i], prior = closes.slice(i - 10, i); const hi = c.px >= Math.max(...prior.map(x => x.px)); const o = openAfter(c.t); if (!o) continue;
  T.push({ t: c.t, wd: c.wd, hi, hold: (o.t - c.t) / 3600, pnl: o.px - c.px - COST, ret: (o.px - c.px - COST) / c.px }); }
const thirds = [0, 1, 2].map(k => T[Math.floor(k * T.length / 3)].t).concat(Infinity), by3 = xs => [0, 1, 2].map(k => xs.filter(x => x.t >= thirds[k] && x.t < thirds[k + 1]));
const s = xs => xs.length ? `${String(xs.length).padStart(3)}tr ${String(Math.round(100 * xs.filter(x => x.pnl > 0).length / xs.length)).padStart(3)}% avg ${(100 * xs.reduce((a, x) => a + x.ret, 0) / xs.length).toFixed(2).padStart(6)}% sum ${(100 * xs.reduce((a, x) => a + x.ret, 0)).toFixed(1).padStart(6)}%` : '  0';
const rep = (n, xs) => console.log(n.padEnd(34), by3(xs).map(s).join(' || '), '|| ALL', s(xs));
console.log('data', new Date(c60[0].t * 1000).toISOString().slice(0, 10), '->', new Date(c60.at(-1).t * 1000).toISOString().slice(0, 10), `(close 4 PM ET -> next 9:30 open, $${COST}/BTC)`);
const rule = T.filter(x => x.hi && ['Fri', 'Mon', 'Tue'].includes(x.wd));
rep('RULE: 10-day high, Fri/Mon/Tue', rule); rep('10-day high, Wed/Thu', T.filter(x => x.hi && ['Wed', 'Thu'].includes(x.wd)));
rep('NOT at high, Fri/Mon/Tue', T.filter(x => !x.hi && ['Fri', 'Mon', 'Tue'].includes(x.wd))); rep('every weekday close', T);
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; const R = [];
for (const x of rule) for (let k = 0; k < 20; k++) { const j = 300 + Math.floor(rnd() * (c60.length - 400)), a = c60[j], b = c60[Math.min(c60.length - 1, j + Math.round(x.hold))]; R.push({ t: a.t, pnl: (b.o - a.o - COST) / 20, ret: (b.o - a.o - COST) / a.o }); }
rep('random hours, same holds (x20)', R);
const sum = xs => xs.reduce((a, x) => a + x.ret, 0); const d = by3(rule).map(sum);
const out = { from: new Date(c60[0].t * 1000).toISOString().slice(0, 10), to: new Date(c60.at(-1).t * 1000).toISOString().slice(0, 10), trades: rule.length, winPct: Math.round(100 * rule.filter(x => x.pnl > 0).length / rule.length), avgPct: +(100 * sum(rule) / rule.length).toFixed(2), thirdsSumPct: d.map(x => +(100 * x).toFixed(1)), randomAvgPct: +(100 * sum(R) / R.length).toFixed(2) };
out.pass = out.avgPct > 0 && d.filter(x => x > 0).length >= 2 && out.avgPct > out.randomAvgPct; console.log(JSON.stringify(out));
fs.writeFileSync(new URL('./max10_overnight_results.json', import.meta.url), JSON.stringify(out, null, 1));
