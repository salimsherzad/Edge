// OUR OWN 15-MINUTE READ (v12.88, Dec 21, Salim: "we don't follow Kalshi; do our own reading from the real price and confluences; Kalshi's
// price is one confluence to make sure; confidence low / medium / high"). Pure maths here (used by the server board, the past test and
// the selftest); the live part is in scripts/kalshi15_board.mjs.
// THE READ: chance the market finishes ABOVE its target = distance of the real price from the target, counted in "normal moves for the
// time that is left", through the bell curve. Tested on Kalshi's own results: research/kalshi15_own/past_test.mjs.
export function phi(z) { const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2), p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; }
// size of a normal 1-minute move = standard deviation of the one-minute moves between these closes (oldest first)
export function volOf(closes) { const r = []; for (let i = 1; i < closes.length; i++) if (closes[i] > 0 && closes[i - 1] > 0) r.push(Math.log(closes[i] / closes[i - 1])); if (r.length < 20) return null; const m = r.reduce((a, b) => a + b, 0) / r.length; return Math.sqrt(r.reduce((a, b) => a + (b - m) ** 2, 0) / (r.length - 1)); }
// our chance of UP (0..1). minLeft = minutes to the close; +0.5 because Kalshi settles on the average of the last minute.
export function ownUp(px, target, vol, minLeft) { if (!(px > 0) || !(target > 0) || !(vol > 0) || !(minLeft >= 0)) return null; return phi(Math.log(px / target) / (vol * Math.sqrt(minLeft + 0.5))); }
// CONFIDENCE from the confluences that agree with our side: Kalshi's price on the same side, and the category's main market on the same
// side (for a market that follows it). HIGH = our chance 80%+ and every available confluence agrees; MEDIUM = 65%+ and Kalshi agrees;
// otherwise LOW. (The last 3 minutes' direction was tested and left out: right only 52-55% near the target, worse than the read itself.)
// Fixed before the first live round was graded.
export function confidence(up, c) { const side = up >= 50 ? 1 : -1, strong = Math.max(up, 100 - up), ag = [c.kalshi, c.main].filter(v => v != null), all = ag.length > 0 && ag.every(v => v === side);
  return strong >= 80 && all ? 'high' : strong >= 65 && c.kalshi === side ? 'medium' : 'low'; }
// self-grading record: one finished market's snapshots (own / Kalshi chance of UP in percent at 10, 5 and 2 minutes left) against the result
export const HORIZONS = [10, 5, 2];
export function newRec() { return { since: new Date().toISOString().slice(0, 10), h: Object.fromEntries(HORIZONS.map(L => [L, { n: 0, o: 0, k: 0, ob: 0, kb: 0 }])), conf: { high: { n: 0, r: 0 }, medium: { n: 0, r: 0 }, low: { n: 0, r: 0 } } }; }
export function addRec(rec, snaps, up) { for (const L of HORIZONS) { const s = snaps && snaps[L]; if (!s || s.o == null || s.k == null) continue; const H = rec.h[L]; H.n++; if ((s.o >= 50) === (up === 1)) H.o++; if ((s.k >= 50) === (up === 1)) H.k++;
    H.ob = +(H.ob + (s.o / 100 - up) ** 2).toFixed(4); H.kb = +(H.kb + (s.k / 100 - up) ** 2).toFixed(4); if (L === 5 && rec.conf[s.c]) { rec.conf[s.c].n++; if ((s.o >= 50) === (up === 1)) rec.conf[s.c].r++; } }
  return rec; }
