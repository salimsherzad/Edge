// Vision's Dec 11 question: several bets inside ONE 15-min window share ONE result. Does "first bet of the window only" do better than
// "every bet" (up to one a minute), and how big is the luck check when each window counts once?
// Same data and rules as test.mjs (jump on Binance 1-second prices, buy the jump side at the price a real taker paid 1 s later, 10-90c,
// fee rounded up, held to the close). Run after fetch_binance.sh + fetch.mjs:  DIR=... node research/kalshi_lead/first_only.mjs
import fs from 'node:fs';
const DIR = process.env.DIR || new URL('./data', import.meta.url).pathname, fee = p => Math.ceil(0.07 * p * (1 - p) * 100) / 100;
const mk = JSON.parse(fs.readFileSync(DIR + '/k/markets.json')).filter(m => fs.existsSync(`${DIR}/k/tr/${m.t}.json`) && (m.res === 'yes' || m.res === 'no'));
const days = [...new Set(mk.map(m => new Date(m.o * 1000).toISOString().slice(0, 10)))].sort();
const PX = {}; for (const d of days) for (const dd of [d, new Date(Date.parse(d) + 864e5).toISOString().slice(0, 10)]) { if (PX[dd]) continue; const f = `${DIR}/bn/BTCUSDT-1s-${dd}.csv`; if (!fs.existsSync(f)) continue; const a = new Float64Array(86400), base = Date.parse(dd) / 1000;
  for (const ln of fs.readFileSync(f, 'utf8').split('\n')) { if (!ln) continue; const c = ln.split(','); let t = +c[0]; t = t > 1e14 ? t / 1e6 : t / 1e3; a[Math.round(t - base)] = +c[4]; } for (let i = 1; i < 86400; i++) if (!a[i]) a[i] = a[i - 1]; PX[dd] = a; }
const px = t => { const d = new Date(t * 1000).toISOString().slice(0, 10), a = PX[d]; return a ? a[Math.floor(t - Date.parse(d) / 1000)] : 0; };
const period = m => { const d = new Date(m.o * 1000).toISOString().slice(0, 10); return d < '2026-11-20' ? 0 : d < '2026-12-01' ? 1 : 2; };
const SIG = []; for (const W of [3, 5, 10, 20]) for (const TH of [3, 5, 8]) SIG.push({ W, TH, k: `${TH}+ in ${W}s` });
const LIVE = new Set(['8+ in 3s', '8+ in 5s', '5+ in 10s', '5+ in 20s']); // the 4 jump signals on the live lab
// per signal, per window: list of bet pnl in time order
const R = {}; for (const s of SIG) R[s.k] = [];
let used = 0;
for (const m of mk) { const rows = JSON.parse(fs.readFileSync(`${DIR}/k/tr/${m.t}.json`)); const Y = new Float32Array(900).fill(NaN), N = new Float32Array(900).fill(NaN); for (const r of rows) { if (r[1] != null) Y[r[0]] = r[1]; if (r[2] != null) N[r[0]] = 1 - r[2]; }
  const P = new Float64Array(900); for (let s = 0; s < 900; s++) P[s] = px(m.o + s); if (!P[0] || !P[899]) continue; used++; const per = period(m), yes = m.res === 'yes';
  const buy = (d, from) => { const A = d > 0 ? Y : N; for (let s = from; s <= from + 5 && s < 900; s++) if (!isNaN(A[s])) return A[s]; return null; };
  for (const { W, TH, k } of SIG) { let last = -999; const bets = []; for (let s = Math.max(120, W); s <= 840; s++) { const ret = Math.log(P[s] / P[s - W]) * 1e4; if (Math.abs(ret) < TH || s - last < 60) continue; last = s; const d = ret > 0 ? 1 : -1, p = buy(d, s + 1); if (p == null || p < 0.1 || p > 0.9) continue; const win = (d > 0) === yes ? 1 : 0; bets.push({ pnl: win - p - fee(p), d, win }); }
    if (bets.length) R[k].push({ per, bets }); } }
const c = x => (x >= 0 ? '+' : '') + (x * 100).toFixed(1);
// cluster t: the window is the unit. ev = total pnl / total bets; se from window sums.
function stat(wins, pick) { let n = 0, pnl = 0, w = 0; const G = []; const per = [[0, 0], [0, 0], [0, 0]]; for (const g of wins) { const b = pick(g.bets); if (!b.length) continue; let S = 0; for (const x of b) { S += x.pnl; w += x.win; } n += b.length; pnl += S; G.push([S, b.length]); per[g.per][0] += b.length; per[g.per][1] += S; }
  const ev = n ? pnl / n : 0; let res = 0; for (const [S, k] of G) res += (S - k * ev) ** 2; const se = G.length > 1 ? Math.sqrt(G.length / (G.length - 1) * res) / n : 0;
  // naive t: every bet as if separate
  let q = 0; for (const g of wins) for (const x of pick(g.bets)) q += (x.pnl - ev) ** 2; const naive = n > 1 ? ev / (Math.sqrt(q / (n - 1)) / Math.sqrt(n)) : 0;
  return { n, windows: G.length, perWin: G.length ? +(n / G.length).toFixed(1) : 0, won: n ? +(w / n * 100).toFixed(1) : 0, ev: +(ev * 100).toFixed(2), thirds: per.map(x => x[0] ? c(x[1] / x[0]) : '-').join(' / '), t: +(se ? ev / se : 0).toFixed(2), naiveT: +naive.toFixed(2) }; }
const out = [];
console.log('windows used', used, 'days', days.length, days[0], days.at(-1));
console.log('signal        | every bet: n  windows  bets/window  EV c  thirds  luck t (window)  naive t | first bet only: n  EV c  thirds  luck t | later bets only: n  EV c | first bet agrees with result of later bets');
for (const { k } of SIG) { const all = stat(R[k], b => b), first = stat(R[k], b => b.slice(0, 1)), later = stat(R[k], b => b.slice(1));
  // how often do the later bets in a window point the same way as the first one (same side = same result)
  let same = 0, tot = 0; for (const g of R[k]) for (const x of g.bets.slice(1)) { tot++; if (x.d === g.bets[0].d) same++; }
  out.push({ signal: k, live: LIVE.has(k), all, first, later, laterSameSide: tot ? +(same / tot * 100).toFixed(0) : null });
  console.log((LIVE.has(k) ? '* ' : '  ') + k.padEnd(11), '|', String(all.n).padStart(5), String(all.windows).padStart(4), String(all.perWin).padStart(4), c(all.ev / 100).padStart(6), all.thirds, 't', all.t, 'naive', all.naiveT, '|', String(first.n).padStart(4), c(first.ev / 100).padStart(6), first.thirds, 't', first.t, '|', String(later.n).padStart(5), c(later.ev / 100).padStart(6), '| later same side', out.at(-1).laterSameSide + '%'); }
const pos = o => out.filter(o).length;
console.log(`--- above zero after fees: every bet ${pos(o => o.all.ev > 0)} of ${out.length}, first bet only ${pos(o => o.first.ev > 0)} of ${out.length}; first better than every bet in ${pos(o => o.first.ev > o.all.ev)} of ${out.length}; best window luck t: every ${Math.max(...out.map(o => o.all.t))}, first ${Math.max(...out.map(o => o.first.t))}`);
console.log(`--- naive luck check (bets as separate) vs window luck check: naive is ${(out.reduce((a, o) => a + Math.abs(o.all.naiveT), 0) / out.reduce((a, o) => a + Math.abs(o.all.t), 0)).toFixed(2)}x bigger on average`);
fs.writeFileSync(new URL('./first_only.json', import.meta.url).pathname, JSON.stringify({ windows: used, days, rows: out }, null, 1));
