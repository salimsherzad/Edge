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
