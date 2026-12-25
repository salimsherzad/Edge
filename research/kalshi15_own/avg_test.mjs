// OUR OWN 15-MINUTE READ, SECOND FORMULA (Dec 24): "the last minute". Kalshi settles a 15-minute market on the AVERAGE price of its last
// 60 seconds, not on the last price. The first formula (v12.88) counted the time left as minutes + 0.5, which is too long: an average over
// the last minute moves like a price that stops about 2/3 of a minute BEFORE the close. The live record said the same thing: with 2 minutes
// left our read said 75% where 87% happened (too careful), and Kalshi's own price was more accurate.
// FIXED BEFORE THE FIRST RUN (do not change after seeing results; a new idea = a new letter):
//   A = now:      time = minutes left + 0.5
//   B = average:  time = minutes left - 2/3, no fitted number (inside the last minute the live formula uses ((1 - left)^3 + left^3) / 3:
//       not tested here, the test reads at 10 / 5 / 2 minutes)
//   C = B + one fitted number: the move size x c, c from 0.70 to 1.20 in steps of 0.05, chosen on EARLIER rounds only (walk-forward:
//       the history is cut in 6 parts; part i uses the c that had the lowest error on all parts before it; part 1 uses c = 1)
//   Judged at 10 / 5 / 2 minutes left on Kalshi's own Bitcoin targets and results, error = Brier, paired by round.
//   SWITCH to B if B's error is lower than A's in every one of the 6 parts at 5 and 2 minutes and not higher overall at 10 minutes.
//   SWITCH to C (instead of B) only if C beats B in at least 5 of parts 2-6 at every horizon; then the live c is the one chosen on all rounds.
//   Kalshi's middle price is shown next to them: the read is a second look, not a tip, whatever happens here.
// RESULT Dec 24 (6,421 rounds, Sep 28 - Dec 24): B lower in 6 of 6 parts at 5 min (t -3.8) and at 2 min (t -8.6); at 10 min B is HIGHER by
// 0.00002 (t 0.24, a tie) -> by the rule above B does NOT replace A on the past test. C: not ahead (0 of 5 at 10 min). Kalshi's price stays
// more accurate than all three. So B runs next to A on every live round (rec.t2) and takes over only by the live rule T2_RULE.
// Data: research/kalshi_lab/data (markets, 1-minute Kalshi quotes, Coinbase 1-minute closes). Run: node research/kalshi15_own/avg_test.mjs
import fs from 'fs'; import zlib from 'zlib';
import { phi, volOf, time2 } from '../../scripts/kalshi15_own.mjs';
const D = (process.argv[2] || new URL('../kalshi_lab/data', import.meta.url).pathname) + '/';
const load = n => JSON.parse(fs.existsSync(D + n) ? fs.readFileSync(D + n) : zlib.gunzipSync(fs.readFileSync(D + n + '.gz')));
const M = load('markets.json').sort((a, b) => Date.parse(a.c) - Date.parse(b.c)), K = load('candles.json'), P = new Map(load('btc1m.json').map(b => [b[0], b[4]]));
const mean = a => a.reduce((s, x) => s + x, 0) / a.length, tOf = a => { const m = mean(a), sd = Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); return sd ? m / (sd / Math.sqrt(a.length)) : 0; };
const clip = p => Math.min(0.99, Math.max(0.01, p)), r4 = x => +x.toFixed(4), PARTS = 6, CS = Array.from({ length: 11 }, (_, i) => +(0.7 + i * 0.05).toFixed(2));
const timeA = L => L + 0.5, timeB = time2; // B = the live second formula (scripts/kalshi15_own.mjs time2)
const pOf = (x, tm, c) => clip(phi(x.d / (x.vol * c * Math.sqrt(tm))));
const out = { updated: new Date().toISOString(), coin: 'BTC', from: null, to: null, parts: PARTS, rule: 'B replaces A if lower error in all 6 parts at 5 and 2 min and not higher overall at 10 min; C replaces B only if ahead in 5 of parts 2-6 at every horizon', left: {} };
const win = { B: true, C: true }; let cAll = {};
for (const L of [10, 5, 2]) { const R = [];
  for (const m of M) { const c = Date.parse(m.c) / 1000, t = c - L * 60, q = K[m.t]; if (!(m.k > 0) || (m.res !== 'yes' && m.res !== 'no')) continue;
    const a = []; for (let i = 61; i >= 1; i--) { const v = P.get(t - i * 60); if (v != null) a.push(v); } if (a.length < 50 || P.get(t - 60) == null) continue;
    const vol = volOf(a); if (!(vol > 0)) continue; const q0 = q && q.find(x => x[0] === t), k = q0 && q0[1] > 0 && q0[2] > 0 && q0[1] > q0[2] ? (q0[1] + q0[2]) / 2 : null;
    R.push({ c, d: Math.log(a.at(-1) / m.k), vol, k, up: m.res === 'yes' ? 1 : 0 }); }
  const c0 = R[0].c, span = (R.at(-1).c - c0) / PARTS + 1, part = x => Math.floor((x.c - c0) / span), err = (A, f) => mean(A.map(x => (f(x) - x.up) ** 2));
  const fA = x => pOf(x, timeA(L), 1), fB = x => pOf(x, timeB(L), 1);
  // C: walk-forward choice of c
  const cOf = []; for (let i = 0; i < PARTS; i++) { const before = R.filter(x => part(x) < i); let best = 1, bb = Infinity; if (before.length >= 300) for (const c of CS) { const v = err(before, x => pOf(x, timeB(L), c)); if (v < bb) { bb = v; best = c; } } cOf.push(best); }
  let bestAll = 1, bbAll = Infinity; for (const c of CS) { const v = err(R, x => pOf(x, timeB(L), c)); if (v < bbAll) { bbAll = v; bestAll = c; } } cAll[L] = bestAll;
  const fC = x => pOf(x, timeB(L), cOf[part(x)]);
  const rows = Array.from({ length: PARTS }, (_, i) => { const A = R.filter(x => part(x) === i), Kq = A.filter(x => x.k != null); return { n: A.length, A: r4(err(A, fA)), B: r4(err(A, fB)), C: r4(err(A, fC)), c: cOf[i], kalshi: Kq.length ? r4(err(Kq, x => x.k)) : null, Bsame: Kq.length ? r4(err(Kq, fB)) : null }; });
  const cal = f => [0.5, 0.6, 0.7, 0.8, 0.9].map(lo => { const A = R.filter(x => { const s = Math.max(f(x), 1 - f(x)); return s >= lo && s < lo + 0.1 + (lo === 0.9 ? 0.01 : 0); }); return { said: A.length ? Math.round(mean(A.map(x => Math.max(f(x), 1 - f(x)))) * 100) : null, was: A.length ? Math.round(A.filter(x => (f(x) >= 0.5) === (x.up === 1)).length / A.length * 100) : null, n: A.length }; });
  const Kq = R.filter(x => x.k != null), dBA = R.map(x => (fB(x) - x.up) ** 2 - (fA(x) - x.up) ** 2), dCB = R.filter(x => part(x) > 0).map(x => (fC(x) - x.up) ** 2 - (fB(x) - x.up) ** 2);
  const bAhead = rows.filter(r => r.B < r.A).length, cAhead = rows.slice(1).filter(r => r.C < r.B).length;
  if (L === 10 ? !(err(R, fB) <= err(R, fA)) : bAhead < PARTS) win.B = false; if (cAhead < 5) win.C = false;
  out.from ||= new Date(R[0].c * 1000).toISOString().slice(0, 10); out.to = new Date(R.at(-1).c * 1000).toISOString().slice(0, 10);
  out.left[L] = { rounds: R.length, A: r4(err(R, fA)), B: r4(err(R, fB)), C: r4(err(R, fC)), kalshi: r4(err(Kq, x => x.k)), Asame: r4(err(Kq, fA)), Bsame: r4(err(Kq, fB)), Csame: r4(err(Kq, fC)), kalshiRounds: Kq.length,
    BvsA: { t: +tOf(dBA).toFixed(2), partsAhead: bAhead }, CvsB: { t: +tOf(dCB).toFixed(2), partsAhead: cAhead, of: PARTS - 1, cAll: bestAll }, BvsKalshi: { t: +tOf(Kq.map(x => (fB(x) - x.up) ** 2 - (x.k - x.up) ** 2)).toFixed(2) }, CvsKalshi: { t: +tOf(Kq.map(x => (fC(x) - x.up) ** 2 - (x.k - x.up) ** 2)).toFixed(2) },
    cal: { A: cal(fA), B: cal(fB), C: cal(fC) }, rows };
  const x = out.left[L]; console.log(`${L} min: ${x.rounds} rounds | error A ${x.A} B ${x.B} C ${x.C} | same rounds as Kalshi (${x.kalshiRounds}): A ${x.Asame} B ${x.Bsame} C ${x.Csame} Kalshi ${x.kalshi} | B<A in ${bAhead}/6 (t ${x.BvsA.t}) | C<B in ${cAhead}/5 (t ${x.CvsB.t}) c by part ${cOf} all ${bestAll}`);
  for (const n of ['A', 'B', 'C']) console.log('   ', n, 'said -> was:', x.cal[n].map(b => `${b.said}->${b.was} (${b.n})`).join('  ')); }
out.verdict = { B: win.B, C: win.B && win.C, use: win.B ? (win.C ? 'C' : 'B') : 'A', c: win.B && win.C ? cAll : null };
console.log('VERDICT', JSON.stringify(out.verdict));
fs.writeFileSync(new URL('avg_test_results.json', import.meta.url), JSON.stringify(out, null, 1));
