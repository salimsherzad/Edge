// TICKET BUILDER shared by the live robot (scripts/prob_tickets.mjs) and the walk-forward test (research/nba_prob/tickets_test.mjs),
// so the robot runs exactly what was tested. Target T2 (Salim, Dec 11): tickets only from the legs with the highest model chance,
// risk spread sensibly, short tickets (1-4 legs) tested next to longer ones.
//
// A LEG = one player, one stat, one line. For each band the leg is the HIGHEST line the model still puts inside the band
// (a real line: at least half of his expected number), so "safest" legs are low lines and "strong" legs are closer to his usual game.
export const BANDS = { safest: [0.9, 1.01], safe: [0.8, 0.9], strong: [0.7, 0.8] };
export const BAND_NAMES = { safest: 'Safest (90%+ legs)', safe: 'Safe (80-90% legs)', strong: 'Strong (70-80% legs)' };
export const SIZES = [1, 2, 3, 4, 6];
export const STYLES = SIZES.flatMap(n => Object.keys(BANDS).map(band => ({ id: `${n}-${band}`, n, band, name: `${n === 1 ? 'Single' : n + ' legs'} · ${BAND_NAMES[band]}` })));
export const NAMES = { pts: 'points', reb: 'rebounds', ast: 'assists', tpm: 'threes', pra: 'pts+reb+ast' };

// players: [{ p, tm, vs, game, st: { stat: { mu, lines: { line: chance } } } }]  ->  legs in the band, best chance first
export function candidates(players, band) { const [lo, hi] = BANDS[band]; const out = [];
  for (const P of players) for (const k of Object.keys(P.st)) { const S = P.st[k]; if (!S) continue;
    const ln = Object.keys(S.lines).map(Number).sort((a, b) => a - b).filter(L => S.lines[L] >= lo && S.lines[L] < hi && L >= 0.5 * S.mu).pop();
    if (ln != null) out.push({ p: P.p, tm: P.tm, vs: P.vs, game: P.game, k, line: ln, chance: S.lines[ln] }); }
  return out.sort((a, b) => b.chance - a.chance || (a.p + a.k < b.p + b.k ? -1 : 1)); }

// up to `max` tickets of n legs: best legs first; one leg per player in a ticket and each player in only one ticket of the style
// (so one bad night can't sink them all); legs spread over the games (a ticket takes at most its fair share from one game, plus one).
export function buildTickets(cands, n, games, max = 3) { const used = new Set(), out = []; const cap = Math.ceil(n / Math.max(1, Math.min(games, n))) + (games > 1 && n > 2 ? 1 : 0);
  for (let t = 0; t < max; t++) { const legs = [], perGame = {}, inT = new Set();
    for (const c of cands) { if (legs.length >= n) break; if (used.has(c.p) || inT.has(c.p)) continue; if ((perGame[c.game] || 0) >= cap) continue; legs.push({ ...c }); inT.add(c.p); perGame[c.game] = (perGame[c.game] || 0) + 1; }
    if (legs.length < n) break; for (const l of legs) used.add(l.p); out.push({ legs, said: legs.reduce((s, l) => s * l.chance, 1) }); }
  return out; }

// Kalshi's taker fee per $1 contract bought at price p: 7% x p x (1 - p) (their published formula; rounded up per order, so this is the floor)
export const kalshiFee = p => 0.07 * p * (1 - p);

// ---------- PICKED-LEG CHECK (v12.78, Dec 19) ----------
// A leg that gets PICKED was chosen because its chance looked high, so part of that height is luck in the estimate: picked legs can
// hit a little less often than said (full-season test: "safe" singles said 89.5%, hit 86.0%). The fix tested here is one number per
// band: a slide of the chance (in log-odds) fitted ONLY on earlier days' picked legs. research/nba_prob/tickets_test.mjs part 3 scores
// it on every later day; a band's slide is KEPT only if the slid chance was the better forecast in EVERY period (both error scores).
const lg = p => Math.log(p / (1 - p)), sg = z => 1 / (1 + Math.exp(-z)), cl = p => Math.min(0.999, Math.max(0.001, p));
export const slideP = (p, s) => s ? sg(lg(cl(p)) + s) : p;
// the slide that makes "said" equal "hit" on these legs ([{ c, hit }]); 0 when there are too few
export function fitSlide(legs, min = 300) { if (legs.length < min) return 0; const hits = legs.reduce((a, l) => a + l.hit, 0); if (hits === 0 || hits === legs.length) return 0;
  let lo = -3, hi = 3; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (legs.reduce((a, l) => a + slideP(l.c, m), 0) > hits) hi = m; else lo = m; } return +((lo + hi) / 2).toFixed(4); }
// tickets: [{ d, t (period), id, band, won, legs: [{ key, c, hit }] }] in day order; NP periods. Walk-forward: the slide used on day d is
// fitted on the picked legs (each leg once per band and day) of days before d. Days with no slide yet (too few earlier legs) are not scored.
export function pickedStudy(tickets, NP, min = 300) { const bands = Object.keys(BANDS), days = [...new Set(tickets.map(t => t.d))].sort(), perOf = new Map(tickets.map(t => [t.d, t.t]));
  const legsOf = {}; for (const b of bands) legsOf[b] = new Map(); // band -> day -> unique legs
  for (const t of tickets) { const m = legsOf[t.band]; if (!m.has(t.d)) m.set(t.d, new Map()); for (const l of t.legs) m.get(t.d).set(l.key, l); }
  const slideAt = {}, R = { bands: {}, styles: [], min };
  for (const b of bands) { const past = []; slideAt[b] = new Map(); const P = [...Array(NP)].map(() => ({ n: 0, hit: 0, said: 0, slid: 0, ll0: 0, ll1: 0, sq0: 0, sq1: 0 }));
    for (const d of days) { const today = [...(legsOf[b].get(d) || new Map()).values()]; const s = fitSlide(past, min); if (past.length >= min) { slideAt[b].set(d, s); const a = P[perOf.get(d)];
        for (const l of today) { const p0 = cl(l.c), p1 = cl(slideP(l.c, s)); a.n++; a.hit += l.hit; a.said += p0; a.slid += p1; a.ll0 -= Math.log(l.hit ? p0 : 1 - p0); a.ll1 -= Math.log(l.hit ? p1 : 1 - p1); a.sq0 += (l.hit - p0) ** 2; a.sq1 += (l.hit - p1) ** 2; } }
      past.push(...today); }
    const scored = P.filter(a => a.n >= 100), tot = P.reduce((x, a) => { for (const k in a) x[k] += a[k]; return x; }, { n: 0, hit: 0, said: 0, slid: 0, ll0: 0, ll1: 0, sq0: 0, sq1: 0 });
    const better = scored.filter(a => a.ll1 < a.ll0 && a.sq1 < a.sq0).length, slide = fitSlide(past, min), r = x => +x.toFixed(4);
    R.bands[b] = { legs: tot.n, hit: tot.n ? r(tot.hit / tot.n) : null, said: tot.n ? r(tot.said / tot.n) : null, slid: tot.n ? r(tot.slid / tot.n) : null, logErr: tot.n ? [r(tot.ll0 / tot.n), r(tot.ll1 / tot.n)] : null, sqErr: tot.n ? [r(tot.sq0 / tot.n), r(tot.sq1 / tot.n)] : null,
      periods: P.map(a => a.n ? { n: a.n, hit: r(a.hit / a.n), said: r(a.said / a.n), slid: r(a.slid / a.n), better: a.n >= 100 ? (a.ll1 < a.ll0 && a.sq1 < a.sq0 ? 1 : 0) : null } : { n: 0 }),
      // the very first picks (the single-leg tickets = the 3 highest chances of the band each day): said vs hit, z = gap in luck units (under -2 = more than luck)
      first: (() => { const f = tickets.filter(t => t.band === b && t.legs.length === 1), n = f.length; if (!n) return null; const hit = f.reduce((x, t) => x + t.won, 0) / n, said = f.reduce((x, t) => x + t.legs[0].c, 0) / n; return { n, hit: r(hit), said: r(said), z: +((hit - said) / Math.sqrt(said * (1 - said) / n)).toFixed(2) }; })(),
      better, of: scored.length, keep: scored.length === NP && better === NP, slide, example: r(slideP(b === 'safest' ? 0.95 : b === 'safe' ? 0.89 : 0.79, slide)) }; }
  // whole tickets: "said" (legs multiplied) before / after the slide vs really won, on the scored days. Shown for every band; only kept bands are used live.
  const S = {}; for (const t of tickets) { const s = slideAt[t.band].get(t.d); if (s == null) continue; const a = S[t.id] ||= { id: t.id, band: t.band, n: 0, won: 0, said: 0, slid: 0 }; a.n++; a.won += t.won; a.said += t.legs.reduce((x, l) => x * l.c, 1); a.slid += t.legs.reduce((x, l) => x * slideP(l.c, s), 1); }
  R.styles = Object.values(S).map(a => ({ id: a.id, band: a.band, n: a.n, won: +(a.won / a.n).toFixed(3), said: +(a.said / a.n).toFixed(3), slid: +(a.slid / a.n).toFixed(3) }));
  R.keep = bands.filter(b => R.bands[b].keep); R.slides = Object.fromEntries(R.keep.map(b => [b, R.bands[b].slide]));
  return R; }

// ---------- PICKED-LEG CHECK, SECOND TRY: A TILT INSIDE THE BAND (v13.01, Dec 22) ----------
// The slide above failed (0 / 0 / 1 of 6 periods) because the bands are honest as a whole; the gap sits only in the day's very top
// picks of the safe band (said 89.5%, hit 86.0%). A slide moves every leg alike, so it cannot fix that. This is the ONE allowed
// follow-up: two numbers per band, chance' = sigmoid(a + b x logit(chance)), fitted ONLY on earlier days' picked legs. b under 1 pulls
// the highest chances of the band down toward its middle. Same bar, fixed before the run: KEPT only if it is the better forecast in
// every period on both error scores. If it fails too, the search stops here (no third version).
export const tiltP = (p, w) => w ? sg(w[0] + w[1] * lg(cl(p))) : p;
// [a, b] fitted on these legs ([{ c, hit }]) by plain logistic regression (Newton); null when too few or when the chances do not vary.
// b is held between 0 and 2 (a band is narrow, so a wild slope is noise); at a limit only the level is fitted.
export function fitTilt(legs, min = 300) { if (legs.length < min) return null; const hits = legs.reduce((a, l) => a + l.hit, 0); if (hits === 0 || hits === legs.length) return null;
  const xs = legs.map(l => lg(cl(l.c))), m = xs.reduce((a, x) => a + x, 0) / xs.length, sd = Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / xs.length); if (!(sd > 1e-6)) return null;
  let a = m, b = 1; for (let it = 0; it < 30; it++) { let g0 = 0, g1 = 0, h00 = 0, h01 = 0, h11 = 0; for (let i = 0; i < xs.length; i++) { const u = xs[i] - m, q = sg(a + b * u), e = legs[i].hit - q, w = q * (1 - q); g0 += e; g1 += e * u; h00 += w; h01 += w * u; h11 += w * u * u; }
    const det = h00 * h11 - h01 * h01; if (!(det > 1e-12)) break; const da = (h11 * g0 - h01 * g1) / det, db = (h00 * g1 - h01 * g0) / det; a += Math.max(-1, Math.min(1, da)); b += Math.max(-1, Math.min(1, db)); if (Math.abs(da) + Math.abs(db) < 1e-9) break; }
  if (!(b >= 0 && b <= 2) || !isFinite(a)) { b = !(b >= 0) ? 0 : 2; let lo = -8, hi = 8; for (let i = 0; i < 50; i++) { a = (lo + hi) / 2; if (xs.reduce((s, x) => s + sg(a + b * (x - m)), 0) > hits) hi = a; else lo = a; } }
  return [+(a - b * m).toFixed(4), +b.toFixed(4)]; }
// same walk-forward scoring as pickedStudy, with the tilt of earlier days' picked legs. Also: the day's very top picks (single-leg tickets)
// on the scored days, said / tilted / really hit (z = gap in luck units), because that is the spot the tilt is meant to fix.
export function tiltStudy(tickets, NP, min = 300) { const bands = Object.keys(BANDS), days = [...new Set(tickets.map(t => t.d))].sort(), perOf = new Map(tickets.map(t => [t.d, t.t])), r = x => +x.toFixed(4);
  const R = { bands: {}, min }, Z = () => ({ n: 0, hit: 0, said: 0, tilt: 0, ll0: 0, ll1: 0, sq0: 0, sq1: 0 });
  for (const b of bands) { const legsOf = new Map(), firstOf = new Map(); for (const t of tickets) if (t.band === b) { if (!legsOf.has(t.d)) legsOf.set(t.d, new Map()); for (const l of t.legs) legsOf.get(t.d).set(l.key, l); if (t.legs.length === 1) { if (!firstOf.has(t.d)) firstOf.set(t.d, []); firstOf.get(t.d).push(t.legs[0]); } }
    const past = [], P = [...Array(NP)].map(Z), F = { n: 0, hit: 0, said: 0, tilt: 0 };
    for (const d of days) { const today = [...(legsOf.get(d) || new Map()).values()]; if (past.length >= min) { const w = fitTilt(past, min), a = P[perOf.get(d)];
        for (const l of today) { const p0 = cl(l.c), p1 = cl(tiltP(l.c, w)); a.n++; a.hit += l.hit; a.said += p0; a.tilt += p1; a.ll0 -= Math.log(l.hit ? p0 : 1 - p0); a.ll1 -= Math.log(l.hit ? p1 : 1 - p1); a.sq0 += (l.hit - p0) ** 2; a.sq1 += (l.hit - p1) ** 2; }
        for (const l of firstOf.get(d) || []) { F.n++; F.hit += l.hit; F.said += cl(l.c); F.tilt += cl(tiltP(l.c, w)); } }
      past.push(...today); }
    const scored = P.filter(a => a.n >= 100), tot = P.reduce((x, a) => { for (const k in a) x[k] += a[k]; return x; }, Z()), better = scored.filter(a => a.ll1 < a.ll0 && a.sq1 < a.sq0).length, w = fitTilt(past, min);
    const zOf = (hit, said, n) => +((hit - said) / Math.sqrt(said * (1 - said) / n)).toFixed(2), [lo, hi] = BANDS[b], top = Math.min(hi, 0.99) - 0.005;
    R.bands[b] = { legs: tot.n, hit: tot.n ? r(tot.hit / tot.n) : null, said: tot.n ? r(tot.said / tot.n) : null, tilt: tot.n ? r(tot.tilt / tot.n) : null, logErr: tot.n ? [r(tot.ll0 / tot.n), r(tot.ll1 / tot.n)] : null, sqErr: tot.n ? [r(tot.sq0 / tot.n), r(tot.sq1 / tot.n)] : null,
      periods: P.map(a => a.n ? { n: a.n, hit: r(a.hit / a.n), said: r(a.said / a.n), tilt: r(a.tilt / a.n), better: a.n >= 100 ? (a.ll1 < a.ll0 && a.sq1 < a.sq0 ? 1 : 0) : null } : { n: 0 }),
      first: F.n ? { n: F.n, hit: r(F.hit / F.n), said: r(F.said / F.n), tilt: r(F.tilt / F.n), z: zOf(F.hit / F.n, F.said / F.n, F.n), zTilt: zOf(F.hit / F.n, F.tilt / F.n, F.n) } : null,
      better, of: scored.length, keep: scored.length === NP && better === NP && !!w, w, example: w ? { low: [r(lo + 0.005), r(tiltP(lo + 0.005, w))], top: [r(top), r(tiltP(top, w))] } : null }; }
  R.keep = bands.filter(b => R.bands[b].keep); R.tilts = Object.fromEntries(R.keep.map(b => [b, R.bands[b].w]));
  return R; }

// ---------- LEGS MOVING TOGETHER (v13.24, Dec 25; T2 NEXT 4) ----------
// A ticket's "said" is its legs' chances multiplied, which is only right when the legs win and lose on their own. Legs of one night
// can move together: two teammates share one ball, both teams share one game pace, and a whole night can run high or low. Measured
// here per KIND of pair: 'team' (two teammates), 'opp' (same game, other team), 'other' (different games, same night). The link is
// one number per kind, rho = how much more (or less) often two legs hit TOGETHER than their own chances say (0 = on their own),
// measured ONLY on earlier days' picked legs. The corrected ticket chance multiplies every pair's factor onto "said".
// Rule fixed before the first run: the corrected chance is KEPT only if it was the better forecast of real ticket results in EVERY
// period on both error scores. The ticket robot applies a kept correction by itself (ticket.together); not kept = nothing changes.
export const KINDS = ['team', 'opp', 'other'];
export const kindOf = (a, b) => a.game === b.game ? (a.tm === b.tm ? 'team' : 'opp') : 'other';
const RHO_LO = -0.2, RHO_HI = 0.5;
// chance that ALL legs hit, with the pair links: said x product over pairs of (1 + rho x sqrt(qa qb / (pa pb))). legs: [{ c, tm, game }]
export function togetherP(legs, rho) { let p = legs.reduce((s, l) => s * cl(l.c), 1); if (!rho) return p;
  for (let i = 0; i < legs.length; i++) for (let j = i + 1; j < legs.length; j++) { const a = cl(legs[i].c), b = cl(legs[j].c), r = Math.max(RHO_LO, Math.min(RHO_HI, rho[kindOf(legs[i], legs[j])] || 0)); p *= Math.max(0.5, 1 + r * Math.sqrt((1 - a) * (1 - b) / (a * b))); }
  return Math.min(0.999, Math.max(0.001, p)); }
// tickets: [{ d, t (period), id, band, won, legs: [{ key, c, hit, tm, game }] }] in day order. minPairs = earlier pairs needed per kind.
export function togetherStudy(tickets, NP, minPairs = 1000) { const days = [...new Set(tickets.map(t => t.d))].sort(), perOf = new Map(tickets.map(t => [t.d, t.t])), r = x => +x.toFixed(4);
  const legsOf = new Map(); // day -> band -> unique legs (pairs are counted inside one band of one day, each pair once)
  for (const t of tickets) { if (!legsOf.has(t.d)) legsOf.set(t.d, {}); const m = legsOf.get(t.d)[t.band] ||= new Map(); for (const l of t.legs) m.set(l.key, l); }
  const Z = () => ({ n: 0, num: 0, den: 0, both: 0, exp: 0 }), past = Object.fromEntries(KINDS.map(k => [k, Z()])), perKind = Object.fromEntries(KINDS.map(k => [k, [...Array(NP)].map(Z)]));
  const rhoNow = () => KINDS.every(k => past[k].n >= minPairs) ? Object.fromEntries(KINDS.map(k => [k, Math.max(RHO_LO, Math.min(RHO_HI, past[k].num / past[k].den))])) : null;
  const S = () => ({ n: 0, won: 0, said: 0, tog: 0, ll0: 0, ll1: 0, sq0: 0, sq1: 0 }), P = [...Array(NP)].map(S), sizes = {}, byDay = new Map(); for (const t of tickets) { if (!byDay.has(t.d)) byDay.set(t.d, []); byDay.get(t.d).push(t); }
  for (const d of days) { const rho = rhoNow(), t = perOf.get(d);
    if (rho) for (const tk of byDay.get(d)) { if (tk.legs.length < 2) continue; const p0 = Math.min(0.999, Math.max(0.001, tk.legs.reduce((s, l) => s * cl(l.c), 1))), p1 = togetherP(tk.legs, rho);
      for (const a of [P[t], sizes[tk.legs.length] ||= S()]) { a.n++; a.won += tk.won; a.said += p0; a.tog += p1; a.ll0 -= Math.log(tk.won ? p0 : 1 - p0); a.ll1 -= Math.log(tk.won ? p1 : 1 - p1); a.sq0 += (tk.won - p0) ** 2; a.sq1 += (tk.won - p1) ** 2; } }
    for (const m of Object.values(legsOf.get(d))) { const L = [...m.values()]; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i], b = L[j], k = kindOf(a, b), pa = cl(a.c), pb = cl(b.c);
      for (const x of [past[k], perKind[k][t]]) { x.n++; x.num += (a.hit - pa) * (b.hit - pb); x.den += Math.sqrt(pa * (1 - pa) * pb * (1 - pb)); x.both += a.hit && b.hit ? 1 : 0; x.exp += pa * pb; } } } }
  const scored = P.filter(a => a.n >= 100), better = scored.filter(a => a.ll1 < a.ll0 && a.sq1 < a.sq0).length, tot = P.reduce((x, a) => { for (const k in a) x[k] += a[k]; return x; }, S()), rho = rhoNow();
  const row = a => a.n ? { n: a.n, won: r(a.won / a.n), said: r(a.said / a.n), together: r(a.tog / a.n), logErr: [r(a.ll0 / a.n), r(a.ll1 / a.n)], sqErr: [r(a.sq0 / a.n), r(a.sq1 / a.n)] } : { n: 0 };
  const R = { minPairs, kinds: Object.fromEntries(KINDS.map(k => { const x = past[k]; return [k, { pairs: x.n, both: x.n ? r(x.both / x.n) : null, alone: x.n ? r(x.exp / x.n) : null, rho: x.den ? r(x.num / x.den) : null,
      periods: perKind[k].map(y => y.n ? { pairs: y.n, both: r(y.both / y.n), alone: r(y.exp / y.n), rho: y.den ? r(y.num / y.den) : null } : { pairs: 0 }) }]; })),
    tickets: row(tot), periods: P.map(a => ({ ...row(a), better: a.n >= 100 ? (a.ll1 < a.ll0 && a.sq1 < a.sq0 ? 1 : 0) : null })), sizes: Object.fromEntries(Object.entries(sizes).map(([n, a]) => [n, row(a)])), better, of: scored.length };
  R.keep = scored.length === NP && better === NP && !!rho; R.rho = R.keep ? Object.fromEntries(KINDS.map(k => [k, r(rho[k])])) : null;
  return R; }
