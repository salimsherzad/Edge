// MEASURED REASONS (Target T0, Dec 18): turns the reasons test (research/nba_h2h/factors_test.mjs -> data/sports/h2h_factors.json) into plain
// "what moves him tonight" lines for one player. Only reasons the test marked PROVEN or LEANS for that stat are shown, with the size the
// model gives them for THIS player tonight (all else equal). Used by the engine (scripts/prob_engine.mjs -> prob.json players[].moves),
// read by the Head-to-head box in the app. Display only: it changes no chance, no pick and no ticket.
export const MOVE_STATS = ['pts', 'reb', 'ast', 'tpm'];
const SKIP = new Set(['start']); // starter vs bench is his role, not something that changes tonight
// FX = the factors file, beta = { stat: [...] } (fitted model), X = { stat: [...] } (his inputs tonight). Returns up to `max` lines, biggest
// first, one per reason, kept short for prob.json: [plain label, { pts: +9, reb: +8 } (percent), 1 = proven / 0 = leans].
// The label is the plain side of the reason ("teammates out" / "teammates back"); when the stats point different ways (weak defense for
// rebounds, tough for points) the reason's neutral name is used and each stat keeps its own sign.
export function movesOf(FX, beta, X, max = 4, minPct = 2) { const out = []; if (!FX || !Array.isArray(FX.factors) || !beta || !X) return out;
  for (const f of FX.factors) { if (SKIP.has(f.id)) continue; const e = {}, labels = new Set(); let proven = 0;
    for (const k of MOVE_STATS) { const st = f.stats && f.stats[k]; if (!st || st.verdict === 'no' || !beta[k] || !X[k]) continue; const x = X[k][f.i]; if (!x) continue;
      const pct = Math.round(100 * (Math.exp(beta[k][f.i] * x) - 1)); if (Math.abs(pct) < minPct) continue; const label = f.bin || x > 0 ? f.hi : f.lo; if (!label) continue;
      e[k] = pct; labels.add(label); if (st.verdict === 'proven') proven = 1; }
    const vals = Object.values(e); if (!vals.length) continue; out.push({ r: [labels.size === 1 ? [...labels][0] : f.name, e, proven], m: Math.max(...vals.map(Math.abs)) }); }
  return out.sort((a, b) => b.m - a.m).slice(0, max).map(x => x.r); }
// is a reason unproven for every stat? (h2h.mjs then says so instead of calling it a risk). Unknown / no file = false (old wording stays).
export const unproven = (FX, id) => { const f = FX && Array.isArray(FX.factors) ? FX.factors.find(x => x.id === id) : null; return !!f && f.best === 'no'; };
