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
    H.ob = +(H.ob + (s.o / 100 - up) ** 2).toFixed(4); H.kb = +(H.kb + (s.k / 100 - up) ** 2).toFixed(4); if (L === 5 && rec.conf[s.c]) { rec.conf[s.c].n++; if ((s.o >= 50) === (up === 1)) rec.conf[s.c].r++; }
    if (s.a != null && s.b != null) { const T = (rec.t2 ||= newT2()).h[L]; T.n++; T.a = +(T.a + (s.a / 100 - up) ** 2).toFixed(4); T.b = +(T.b + (s.b / 100 - up) ** 2).toFixed(4); T.k = +(T.k + (s.k / 100 - up) ** 2).toFixed(4); if ((s.a >= 50) === (up === 1)) T.ar++; if ((s.b >= 50) === (up === 1)) T.br++; } }
  return rec; }
// SECOND FORMULA "THE LAST MINUTE" (v13.21, Dec 24). Kalshi settles on the AVERAGE price of the market's last 60 seconds. An average over
// the last minute moves like a price that stops 2/3 of a minute before the close, so the time that counts is minutes left - 2/3 (the first
// formula used + 0.5: too long, so it was too careful late in the round). Inside the last minute, knowing only the latest price:
// ((1 - left)^3 + left^3) / 3. No fitted number. Past test research/kalshi15_own/avg_test.mjs (6,421 Bitcoin rounds, 6 periods): lower
// error in 6 of 6 periods with 5 and 2 minutes left, a tie with 10 minutes left (the rule fixed before the run asked "not higher at 10":
// it was higher by 0.00002, so it did NOT take over on the past test). It runs NEXT TO the first formula on every live round instead and
// takes over by itself only if it wins on new rounds (rule below, fixed before the first new round; do NOT change it afterwards).
export function time2(minLeft) { return minLeft >= 1 ? minLeft - 2 / 3 : ((1 - minLeft) ** 3 + minLeft ** 3) / 3; }
export function ownUp2(px, target, vol, minLeft) { if (!(px > 0) || !(target > 0) || !(vol > 0) || !(minLeft >= 0)) return null; return phi(Math.log(px / target) / (vol * Math.sqrt(time2(minLeft)))); }
export const T2_RULE = { need: 2000, tie10: 0.005 }; // 2,000+ new rounds at each of 10 / 5 / 2 minutes; lower error at 5 AND 2; at 10 not more than 0.5% higher
export function newT2() { return { since: new Date().toISOString().slice(0, 10), h: Object.fromEntries(HORIZONS.map(L => [L, { n: 0, a: 0, b: 0, k: 0, ar: 0, br: 0 }])) }; }
// verdict of the live side-by-side run: 'counting' until every horizon has the rounds, then 'ahead' (the new formula takes over) or 'not ahead'
export function t2Verdict(rec) { const T = rec && rec.t2; if (!T || !T.h) return { state: 'counting', n: 0, need: T2_RULE.need }; const n = Math.min(...HORIZONS.map(L => (T.h[L] || {}).n || 0));
  if (n < T2_RULE.need) return { state: 'counting', n, need: T2_RULE.need }; const ok = T.h[5].b < T.h[5].a && T.h[2].b < T.h[2].a && T.h[10].b <= T.h[10].a * (1 + T2_RULE.tie10); return { state: ok ? 'ahead' : 'not ahead', n, need: T2_RULE.need }; }
// which formula the board shows: the first until the live run says 'ahead'; once switched it stays (rec.use = 2, rec.sw = day + rounds)
export function useOf(rec) { return rec && rec.use === 2 ? 2 : 1; }
export function maybeSwitch(rec, day) { if (useOf(rec) === 2) return false; const v = t2Verdict(rec); if (v.state !== 'ahead') return false; rec.use = 2; rec.sw = { day, n: v.n }; return true; }
