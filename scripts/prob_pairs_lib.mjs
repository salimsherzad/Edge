// TWO-STAT TARGETS (v12.99, Dec 22, Fable builder, target T1): the player model's chance for "points + rebounds", "points + assists"
// and "rebounds + assists" targets. The daily board picks a few of these (27 of the first 684 picks) and the model could not rate them.
// How: the model already has ONE expected number per stat for tonight (scripts/prob_model.mjs). Expected numbers add up, so his
// expected points + rebounds = expected points + expected rebounds. What does NOT add up is the spread (a big scoring night and a big
// rebounding night come together more often than chance, both ride on his minutes), so the width of the curve and the final
// correction are fitted for each pair on the pair's own results in earlier games - the same two steps every single stat gets.
// No new inputs, no change to any single-stat chance. Tested walk-forward: research/nba_prob/pairs_test.mjs.
// Functions only (no files, no network): used by scripts/prob_engine.mjs, scripts/board_check_lib.mjs, the test and the selftest.
import { mean, fitK, platt, fitIso, recal, chance, kOf, OPT } from './prob_model.mjs';
export const PAIRS = { pr: ['pts', 'reb'], pa: ['pts', 'ast'], ra: ['reb', 'ast'] };
export const PKEYS = Object.keys(PAIRS);
export const PNAMES = { pr: 'pts+reb', pa: 'pts+ast', ra: 'reb+ast' };
export const PLINES = { pr: [6, 8, 10, 12, 15, 18, 20, 25, 30, 35, 40], pa: [6, 8, 10, 12, 15, 18, 20, 25, 30, 35, 40], ra: [3, 4, 5, 6, 8, 10, 12, 15, 18] };
export const pairVal = (k, r) => r[PAIRS[k][0]] + r[PAIRS[k][1]];
// his expected number for a pair from the two single expected numbers ({ pts, reb, ast, ... })
export const pairMu = (k, mu) => { const [a, b] = PAIRS[k]; return mu && mu[a] > 0 && mu[b] > 0 ? mu[a] + mu[b] : null; };
// fit the spread and the correction of each pair on earlier games. M = the single-stat model fitted on the SAME samples.
// Returns { k: { pr, pa, ra }, cal: { pr, pa, ra } } (same shapes as M.k / M.cal, so chance / kOf / recal read them as usual).
export function fitPairs(M, samples) { const out = { k: {}, cal: {} }, ems = samples.map(x => x.em);
  for (const s of PKEYS) { const [a, b] = PAIRS[s], mus = samples.map(x => mean(M.beta[a], x.X[a]) + mean(M.beta[b], x.X[b])), y = samples.map(x => x.y[a] + x.y[b]);
    out.k[s] = fitK(mus, y, null, ems);
    const ps = [], ys = []; samples.forEach((x, i) => { const base = x.base[a] + x.base[b]; for (const L of PLINES[s]) { if (L < 0.35 * base || L > 1.9 * base) continue; ps.push(chance(mus[i], kOf(out.k[s], mus[i]), L)); ys.push(y[i] >= L ? 1 : 0); } });
    let c = ps.length > 200 ? platt(ps, ys) : null; if (c && OPT.iso) { const f = fitIso(ps.map(p => recal(c, p)), ys); if (f) c = [c[0], c[1], f[0], f[1]]; } out.cal[s] = c; }
  return out; }
// chance he reaches `line` (whole number) for pair s, from his two expected numbers and the fitted pair spread / correction
export function pairChance(P, s, mu, line) { const m = pairMu(s, mu); if (m == null || !P || !P.k || !P.k[s]) return null; return recal(P.cal[s], chance(m, kOf(P.k[s], m), line)); }
