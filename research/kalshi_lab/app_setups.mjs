// APP SETUP BETS AT REAL KALSHI PRICES (Dec 5, Salim: "the Bets tab shows windows in profit, why not train the robot like that?")
// The app's Bets tab scores its A/A+ "setup bets" against the app's OWN estimated chance over the last 16 hours. This replays the
// same setup engine (engine.js E.setup, closed 1-min candles only, BTC + ETH + SOL like the app) over every settled Kalshi 15-min
// Bitcoin market we have, and buys the setup's side at Kalshi's REAL ask at that minute (fee included), held to the result.
// Run: node research/kalshi_lab/fetch.mjs && node research/kalshi_lab/app_setups.mjs   (fetches ETH/SOL 1-min the first time)
import fs from 'fs'; import zlib from 'zlib'; import vm from 'node:vm';
const D = new URL('./data/', import.meta.url).pathname;
const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL('../../engine.js', import.meta.url), 'utf8'), ctx); const E = ctx.window.E;
const load = n => fs.existsSync(D + n) ? JSON.parse(fs.readFileSync(D + n)) : JSON.parse(zlib.gunzipSync(fs.readFileSync(D + n + '.gz')));
const sleep = ms => new Promise(z => setTimeout(z, ms));
async function get(url) { for (let a = 0; a < 6; a++) { try { const r = await fetch(url); if (r.ok) return await r.json(); } catch (e) { } await sleep(800 * (a + 1)); } return null; }
const M = load('markets.json'), C = load('candles.json'), B = load('btc1m.json');
async function coin(prod) { const f = D + prod.toLowerCase() + '1m.json'; let A = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f)) : []; const m = new Map(A.map(b => [b[0], b]));
  const end = B.at(-1)[0] + 60; for (let t = A.length ? A.at(-1)[0] - 3600 : B[0][0]; t < end; t += 300 * 60) { const e = Math.min(end, t + 300 * 60);
    const j = await get(`https://api.exchange.coinbase.com/products/${prod}-USD/candles?granularity=60&start=${new Date(t * 1000).toISOString()}&end=${new Date(e * 1000).toISOString()}`);
    for (const [ts, lo, hi, op, cl, v] of j || []) m.set(ts, [ts, op, hi, lo, cl, v]); await sleep(110); }
  A = [...m.values()].sort((a, b) => a[0] - b[0]); fs.writeFileSync(f, JSON.stringify(A)); return A; }
const ETH = await coin('ETH'), SOL = await coin('SOL');
const obj = a => a.map(([t, o, h, l, c, v]) => ({ t, o, h, l, c, v }));
const b1 = obj(B), e1 = obj(ETH), s1 = obj(SOL);
const roll = (arr, sec) => { const out = [], m = new Map(); for (const b of arr) { const k = Math.floor(b.t / sec) * sec; let x = m.get(k); if (!x) { x = { t: k, o: b.o, h: b.h, l: b.l, c: b.c, v: 0 }; m.set(k, x); out.push(x); } x.h = Math.max(x.h, b.h); x.l = Math.min(x.l, b.l); x.c = b.c; x.v += b.v; } return out; };
const b5 = roll(b1, 300), b15 = roll(b1, 900), b60 = roll(b1, 3600), b6h = roll(b1, 21600), e15 = roll(e1, 900), s15 = roll(s1, 900);
const lb = (arr, t) => { let lo = 0, hi = arr.length - 1, r = -1; while (lo <= hi) { const x = (lo + hi) >> 1; if (arr[x].t <= t) { r = x; lo = x + 1; } else hi = x - 1; } return r; };
const closed = (arr, T, g, n) => { const k = lb(arr, T - g); return k < 0 ? [] : arr.slice(Math.max(0, k - n + 1), k + 1); };
const fee = p => Math.ceil(0.07 * p * (1 - p) * 100) / 100;
const bets = []; let lastSweep = null, t0 = Date.now();
for (const m of M) { const o = Date.parse(m.o) / 1000, cs = C[m.t]; if (!cs || cs.length < 5) continue; if (lb(b1, o) < 400) continue;
  for (let mm = 1; mm <= 11; mm++) { const T = o + mm * 60; // decide with candles closed by T
    const c1 = closed(b1, T, 60, 300); if (c1.length < 120) continue;
    const su = E.setup({ c1, c5: closed(b5, T, 300, 150), c60: closed(b60, T, 3600, 250), c6h: closed(b6h, T, 21600, 120), eth1: closed(e1, T, 60, 300), btc15: closed(b15, T, 900, 120), eth15: closed(e15, T, 900, 120), sol15: closed(s15, T, 900, 120), flowDir: 0, nowMs: T * 1000 });
    if (!su || su.sweepT === lastSweep) continue; lastSweep = su.sweepT; if (su.grade === 'B') continue;
    let k = null; for (const c of cs) { if (c[0] <= T) k = c; else break; } if (!k || !k[1] || !k[2]) continue;
    const ask = su.dir > 0 ? k[1] : +(1 - k[2]).toFixed(2); if (!(ask > 0.03 && ask < 0.97)) continue;
    const won = (su.dir > 0) === (m.res === 'yes'); bets.push({ t: o, mm, grade: su.grade, dir: su.dir, ask, won, pnl: (won ? 1 : 0) - ask - fee(ask) }); break; } }
const S = xs => { const n = xs.length; return n ? `${n} bets, won ${Math.round(xs.filter(x => x.won).length / n * 100)}%, ${(xs.reduce((a, x) => a + x.pnl, 0) / n * 100).toFixed(1)}c/bet` : '0'; };
const th = [0, 1, 2].map(k => bets.slice(Math.floor(k * bets.length / 3), Math.floor((k + 1) * bets.length / 3)));
console.log(`app A/A+ setups on Kalshi 15-min markets (${new Date(M[0].o).toISOString().slice(0, 10)} to ${M.at(-1).o.slice(0, 10)}), ${((Date.now() - t0) / 1000).toFixed(0)}s`);
console.log('all          ', S(bets), '| thirds', th.map(S).join(' || '));
for (const g of ['A+', 'A']) console.log(('grade ' + g).padEnd(13), S(bets.filter(b => b.grade === g)));
for (const [lo, hi] of [[0, 0.3], [0.3, 0.5], [0.5, 0.7], [0.7, 1]]) console.log(`price ${lo}-${hi}`.padEnd(13), S(bets.filter(b => b.ask >= lo && b.ask < hi)));
for (const r of [[1, 3], [4, 7], [8, 11]]) console.log(`minute ${r[0]}-${r[1]}`.padEnd(13), S(bets.filter(b => b.mm >= r[0] && b.mm <= r[1])));
fs.writeFileSync(new URL('app_setups_result.json', import.meta.url), JSON.stringify({ run: new Date().toISOString(), n: bets.length, bets: bets.slice(-2000) }));
