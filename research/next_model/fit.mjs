// NEXT-ROUND MODEL (v13.37, Salim Dec 26: "always give me UP or DOWN with a percentage, find a way"). A chance of UP for the next 15-minute
// round of each of the nine coins, from the only things that showed any signal on past rounds: how big the last move was (own coin, Bitcoin,
// the whole market), how many rounds in a row went the same way, RSI. Honest test = walk-forward: the weights for a block of days are fitted
// on earlier days only. Output: research/next_model/results.json (weights + how often calls of each sureness were right on days it never saw).
// Run: node research/next_model/fit.mjs   (free Coinbase 15-minute candles, about 2 minutes). Hit rate only: no price, no money claim.
import fs from 'fs';
export const COINS = ['BTC', 'ETH', 'SOL', 'XRP', 'DOGE', 'BNB', 'HYPE', 'ZEC', 'NEAR'], PAGES = +(process.env.PAGES || 20), FOLDS = 6;
const clip = (v, a) => Math.max(-a, Math.min(a, v));
// features from what the board already has for every coin (mv = this round's move in normal-size units, rsi) + streak; mk = mean mv of all coins, bt = Bitcoin's mv
export function feats(mv, rsi, streak, mk, bt) { const m = clip(mv, 3), M = clip(mk, 3), B = clip(bt, 3), r = clip(((rsi == null ? 50 : rsi) - 50) / 50, 1), s = clip(streak || 0, 5);
  return [1, m, M, B, r, s / 5, m * Math.abs(M), m * Math.abs(s) / 5, Math.abs(m) > 1 ? Math.sign(m) : 0, Math.abs(M) > 1 ? Math.sign(M) : 0]; }
export const prob = (w, x) => { let z = 0; for (let i = 0; i < w.length; i++) z += w[i] * x[i]; return 1 / (1 + Math.exp(-z)); };
export function fit(X, Y, l2 = 1e-3, it = 400, lr = 0.5) { const n = X.length, d = X[0].length, w = new Array(d).fill(0); for (let k = 0; k < it; k++) { const g = new Array(d).fill(0); for (let i = 0; i < n; i++) { const e = prob(w, X[i]) - Y[i]; for (let j = 0; j < d; j++) g[j] += e * X[i][j]; } for (let j = 0; j < d; j++) w[j] -= lr * (g[j] / n + l2 * w[j]); } return w; }
export const BANDS = [[0.5, 0.52], [0.52, 0.54], [0.54, 0.56], [0.56, 0.58], [0.58, 1.01]];
export const bandOf = p => { const q = Math.max(p, 1 - p); return BANDS.findIndex(b => q >= b[0] && q < b[1]); };
if (process.argv[1] && process.argv[1].endsWith('fit.mjs')) {
  const sleep = ms => new Promise(r => setTimeout(r, ms)), D = {};
  for (const k of COINS) { const all = new Map(); let end = Math.floor(Date.now() / 900e3) * 900;
    for (let pg = 0; pg < PAGES; pg++) { const start = end - 299 * 900; let a = null; for (let t = 0; t < 5 && !Array.isArray(a); t++) { try { a = await fetch(`https://api.exchange.coinbase.com/products/${k}-USD/candles?granularity=900&start=${new Date(start * 1e3).toISOString()}&end=${new Date(end * 1e3).toISOString()}`, { headers: { 'User-Agent': 'edge-desk-research' } }).then(x => x.json()); } catch (e) { } if (!Array.isArray(a)) await sleep(800); }
      if (!Array.isArray(a)) { console.error(k, 'candles not fetched'); process.exit(1); } if (!a.length) break; for (const x of a) all.set(x[0], x); end = start + 900; await sleep(180); }
    const now = Math.floor(Date.now() / 900e3) * 900; D[k] = new Map([...all.values()].filter(x => x[0] < now).sort((a, b) => a[0] - b[0]).map(x => [x[0], x])); console.log(k, D[k].size, 'rounds'); }
  // per coin, per round start t: mv / rsi / streak of the round BEFORE t (all closed), result of round t
  const F = {}; for (const k of COINS) { const c = [...D[k].values()], f = new Map();
    for (let i = 32; i < c.length; i++) { let ok = true; for (let j = i - 31; j <= i; j++) if (c[j][0] - c[j - 1][0] !== 900) { ok = false; break; } if (!ok) continue;
      let a15 = 0; for (let j = i - 15; j < i - 1; j++) a15 += Math.max(c[j][2] - c[j][1], Math.abs(c[j][2] - c[j - 1][4]), Math.abs(c[j][1] - c[j - 1][4])); a15 = a15 / 14 || 1;
      const mv = (c[i - 1][4] - c[i - 1][3]) / a15; let g = 0, l = 0; for (let j = i - 15; j < i - 1; j++) { const d = c[j][4] - c[j - 1][4]; if (d > 0) g += d; else l -= d; } const rsi = l === 0 ? 100 : 100 - 100 / (1 + g / l);
      const d1 = Math.sign(c[i - 1][4] - c[i - 1][3]); let st = d1 ? 1 : 0; for (let j = i - 2; j > i - 7 && d1; j--) { if (Math.sign(c[j][4] - c[j][3]) === d1) st++; else break; }
      f.set(c[i][0], { mv, rsi, streak: st * d1, y: Math.sign(c[i][4] - c[i][3]) }); } F[k] = f; }
  const rows = []; for (const t of F.BTC.keys()) { const g = COINS.map(k => F[k].get(t)); if (g.some(x => !x)) continue; const mk = g.reduce((s, x) => s + clip(x.mv, 3), 0) / g.length, bt = g[0].mv;
    g.forEach((x, i) => { if (x.y) rows.push({ t, k: COINS[i], x: feats(x.mv, x.rsi, x.streak, mk, bt), y: x.y > 0 ? 1 : 0, old: x.mv ? -Math.sign(x.mv) : 0 }); }); }
  rows.sort((a, b) => a.t - b.t); const days = [...new Set(rows.map(r => Math.floor(r.t / 86400)))], per = Math.ceil(days.length / FOLDS), fold = r => Math.floor(days.indexOf(Math.floor(r.t / 86400)) / per);
  const test = []; for (let f = 1; f < FOLDS; f++) { const tr = rows.filter(r => fold(r) < f), te = rows.filter(r => fold(r) === f); if (!tr.length || !te.length) continue; const w = fit(tr.map(r => r.x), tr.map(r => r.y)); for (const r of te) test.push({ ...r, p: prob(w, r.x), f }); }
  const pc = (a, b) => b ? Math.round(a / b * 1000) / 10 : null, hit = r => (r.p >= 0.5 ? 1 : 0) === r.y;
  const bands = BANDS.map((b, i) => { const R = test.filter(r => bandOf(r.p) === i), w = R.filter(hit).length; return { from: b[0], to: Math.min(1, b[1]), n: R.length, right: pc(w, R.length), said: R.length ? Math.round(R.reduce((s, r) => s + Math.max(r.p, 1 - r.p), 0) / R.length * 1000) / 10 : null, folds: [1, 2, 3, 4, 5].map(f => { const Q = R.filter(r => r.f === f); return pc(Q.filter(hit).length, Q.length); }) }; });
  const oldR = test.filter(r => r.old), w = fit(rows.map(r => r.x), rows.map(r => r.y));
  const out = { updated: new Date().toISOString(), mode: 'hit rate only', from: new Date(rows[0].t * 1e3).toISOString().slice(0, 10), to: new Date(rows.at(-1).t * 1e3).toISOString().slice(0, 10), days: days.length, rounds: rows.length, tested: test.length,
    names: ['base', 'own move', 'market move', 'Bitcoin move', 'RSI', 'rounds in a row', 'own x market', 'own x in a row', 'own big', 'market big'], w: w.map(v => +v.toFixed(4)),
    all: { n: test.length, right: pc(test.filter(hit).length, test.length), folds: [1, 2, 3, 4, 5].map(f => { const Q = test.filter(r => r.f === f); return pc(Q.filter(hit).length, Q.length); }) },
    oldRule: { n: oldR.length, right: pc(oldR.filter(r => (r.old > 0 ? 1 : 0) === r.y).length, oldR.length) }, bands,
    coins: Object.fromEntries(COINS.map(k => { const R = test.filter(r => r.k === k); return [k, { n: R.length, right: pc(R.filter(hit).length, R.length) }]; })),
    note: 'Walk-forward: every tested round was called with weights fitted on earlier days only. "right" = the next 15-minute Coinbase candle closed on the called side. No Kalshi price or fee in here: a hit rate, not money.' };
  fs.writeFileSync(new URL('results.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
  console.log(JSON.stringify({ days: out.days, rounds: out.rounds, tested: out.tested, all: out.all, oldRule: out.oldRule, coins: out.coins }, null, 0)); for (const b of bands) console.log(`sure ${b.from}-${b.to}: ${b.n} calls, said ${b.said}%, right ${b.right}%, by block ${b.folds.join(' / ')}`); console.log('weights', out.names.map((n, i) => n + ' ' + out.w[i]).join(' | ')); }
