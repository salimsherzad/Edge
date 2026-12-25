// OUR 15-MINUTE CALL (v13.26, Dec 25, Salim: "predict where the round CLOSES, up or down, from our own read of all the confluences;
// not where the market is now, everyone can see that in Kalshi"). Pure maths: used by the past test (research/kalshi15_own/call_test.mjs),
// NOTHING here reads Kalshi's price. RESULT Dec 25: these confluences add NOTHING to the position read (see call_test.mjs), so this is NOT used on the board.
// The confluences (all from the coin's own 1-minute candles, known at the moment of the call):
//   z     where the price is against the target, in normal moves for the time left (the old "read")
//   m1 / m3 / m5 / m15   the move of the last 1 / 3 / 5 / 15 minutes, in normal moves (momentum)
//   m60 / m240           the move of the last hour / 4 hours (trend)
//   prev / prev2         how the last round and the round before it closed (+1 up, -1 down)
//   vb    volume burst: the last 3 minutes' volume against the hour's usual, signed by the 3-minute move
//   rp    where the price sits inside the last hour's high-low range (-1 bottom .. +1 top)
// The weights are LEARNED from past rounds only (walk-forward in the test, re-fitted every night for the live board).
import { phi, volOf, time2 } from '../../scripts/kalshi15_own.mjs';
export const FEATS = ['z', 'm1', 'm3', 'm5', 'm15', 'm60', 'm240', 'prev', 'prev2', 'vb', 'rp'];
export const LABEL = { z: 'price vs target', m1: 'last minute', m3: 'last 3 minutes', m5: 'last 5 minutes', m15: 'last 15 minutes', m60: 'last hour (trend)', m240: 'last 4 hours (trend)', prev: 'last round', prev2: 'round before', vb: 'volume burst', rp: 'place in the hour\'s range' };
export const LEFTS = [14, 12, 10, 7, 5, 3]; // minutes left at which a call is made and graded
const clip = (v, a, b) => Math.min(b, Math.max(a, v));
// candles: Map(minute start ts -> [ts, open, high, low, close, volume]); t = the moment of the call (unix s, on a minute); target; minLeft; prev / prev2 = +1 / -1 / 0
export function featsOf(candles, t, target, minLeft, prev, prev2) {
  const c = i => { const b = candles.get(t - i * 60); return b ? b[4] : null; }, px = c(1); if (!(px > 0) || !(target > 0)) return null;
  const cl = []; for (let i = 61; i >= 1; i--) { const v = c(i); if (v != null) cl.push(v); } if (cl.length < 50) return null; const vol = volOf(cl); if (!(vol > 0)) return null;
  const mom = k => { const p = c(k + 1); return p > 0 ? clip(Math.log(px / p) / (vol * Math.sqrt(k)), -6, 6) : 0; };
  let hi = -Infinity, lo = Infinity, v60 = 0, n60 = 0, v3 = 0; for (let i = 1; i <= 60; i++) { const b = candles.get(t - i * 60); if (!b) continue; hi = Math.max(hi, b[2]); lo = Math.min(lo, b[3]); v60 += b[5] || 0; n60++; if (i <= 3) v3 += b[5] || 0; }
  const m3 = mom(3), burst = n60 && v60 > 0 && v3 > 0 ? clip(Math.log((v3 / 3) / (v60 / n60)), -3, 3) : 0;
  return { z: clip(Math.log(px / target) / (vol * Math.sqrt(time2(minLeft))), -8, 8), m1: mom(1), m3, m5: mom(5), m15: mom(15), m60: mom(60), m240: mom(240), prev: prev || 0, prev2: prev2 || 0,
    vb: Math.sign(m3) * Math.max(0, burst), rp: hi > lo ? clip((px - (hi + lo) / 2) / (hi - lo) * 2, -1, 1) : 0, px, vol };
}
export const baseUp = f => phi(f.z); // the old read (second formula): position only
const sig = x => 1 / (1 + Math.exp(-x));
// model = { w: { feat: weight }, b } on the logit scale
export function callUp(model, f) { if (!model || !f) return null; let x = model.b || 0; for (const k of FEATS) x += (model.w[k] || 0) * f[k]; return clip(sig(x), 0.01, 0.99); }
// which confluences push the call, strongest first: [{ k, label, push (logit, + = up) }]
export function whyOf(model, f) { return FEATS.map(k => ({ k, label: LABEL[k], push: +(((model.w[k] || 0) * f[k]) || 0).toFixed(3) })).filter(x => Math.abs(x.push) >= 0.02).sort((a, b) => Math.abs(b.push) - Math.abs(a.push)); }
// logistic fit with a small ridge (Newton steps). rows = [{ f, up }]
export function fit(rows, ridge = 1) { const K = FEATS.length + 1, w = new Array(K).fill(0), X = rows.map(r => [1, ...FEATS.map(k => r.f[k])]);
  for (let it = 0; it < 25; it++) { const g = new Array(K).fill(0), H = Array.from({ length: K }, () => new Array(K).fill(0));
    for (let n = 0; n < X.length; n++) { const x = X[n]; let s = 0; for (let i = 0; i < K; i++) s += w[i] * x[i]; const p = sig(s), d = p - rows[n].up, v = Math.max(1e-6, p * (1 - p)); for (let i = 0; i < K; i++) { g[i] += d * x[i]; for (let j = 0; j <= i; j++) H[i][j] += v * x[i] * x[j]; } }
    for (let i = 0; i < K; i++) { for (let j = 0; j < i; j++) H[j][i] = H[i][j]; if (i) { g[i] += ridge * w[i]; H[i][i] += ridge; } }
    const step = solve(H, g); let mx = 0; for (let i = 0; i < K; i++) { w[i] -= step[i]; mx = Math.max(mx, Math.abs(step[i])); } if (mx < 1e-7) break; }
  const m = { b: +w[0].toFixed(5), w: {} }; FEATS.forEach((k, i) => m.w[k] = +w[i + 1].toFixed(5)); return m; }
function solve(A, b) { const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) { let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r; [M[i], M[p]] = [M[p], M[i]]; const d = M[i][i] || 1e-12; for (let j = i; j <= n; j++) M[i][j] /= d;
    for (let r = 0; r < n; r++) if (r !== i) { const f = M[r][i]; if (f) for (let j = i; j <= n; j++) M[r][j] -= f * M[i][j]; } }
  return M.map(r => r[n]); }
export const fee = p => Math.ceil(0.07 * p * (1 - p) * 100 - 1e-9) / 100;
