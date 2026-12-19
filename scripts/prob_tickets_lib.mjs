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
