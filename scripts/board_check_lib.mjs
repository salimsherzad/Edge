// BOARD CHECK (v12.79, Dec 19, Fable builder, target T1): the switch-over test on the REAL board.
// The daily board ("Best overs today", data/sports/NBA.json) is picked by Claude from research, and every pick carries Claude's own chance
// (hit_prob). The player model (scripts/prob_engine.mjs) gives its own chance for the very same player, stat and target. This file scores
// both on the same picks with the same results (the board's own grading, data/sports/results.json), so the question "whose chance should
// rank the board and build the tickets?" is answered by a record, not by opinion.
// Functions only (no files, no network): used by scripts/board_check.mjs (live, frozen before the first game), by
// research/nba_prob/board_test.mjs (past days, model fitted on earlier games only) and by scripts/selftest.mjs.
import { chance, kOf, recal } from './prob_model.mjs';
const r4 = v => +(+v).toFixed(4);
// "7+ rebounds" / "Over 8.5 rebounds" / "20+ PRA" -> { n: whole number he must reach, k: the model's stat key }; null = the model has no such stat
const KEY = [[/^(pts\+reb\+ast|pra)$/i, 'pra'], [/^points?$/i, 'pts'], [/^rebounds?$/i, 'reb'], [/^assists?$/i, 'ast'], [/^(threes?|3-pointers?|three-pointers?|3pm|made threes)$/i, 'tpm']];
export function parseTarget(target) { const t = String(target || '').trim(); let m = t.match(/^(\d+(?:\.\d+)?)\s*\+\s*(.+)$/), n = null, s = null;
  if (m) { n = Math.ceil(+m[1]); s = m[2]; } else if ((m = t.match(/^over\s+(\d+(?:\.\d+)?)\s+(.+)$/i))) { n = Math.floor(+m[1]) + 1; s = m[2]; }
  if (n == null || !(n > 0)) return null; s = s.trim(); const hit = KEY.find(([re]) => re.test(s)); return hit ? { n, k: hit[1] } : null; }
// one spelling for a player's name in both files (accents, dots, Jr. / III)
export const nameKey = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\b(jr|sr|ii|iii|iv)\b\.?/g, '').replace(/[^a-z]/g, '');
export const pickKey = (player, target) => nameKey(player) + '|' + String(target || '').toLowerCase().replace(/\s+/g, ' ').trim();

// model chance for one board pick from the frozen model day: his expected number + the spread and correction fitted that day
export function modelChance(D, player, target) { const tg = parseTarget(target); if (!D || !tg) return null; const want = nameKey(player), pl = (D.players || []).find(p => nameKey(p.p) === want);
  if (!pl || !(pl.mu && pl.mu[tg.k] > 0)) return null; const mu = pl.mu[tg.k]; return r4(recal(D.cal[tg.k], chance(mu, kOf(D.k[tg.k], mu, pl.dv && pl.dv[tg.k]), tg.n))); }

// THE RULE (fixed on Dec 19, before the first fresh day was graded; a different number = a new rule with a new record from zero).
// The model takes over the ranking of the board only when, on picks it saw BEFORE the games:
//   - 10+ days and 300+ graded picks,
//   - its chance is the better forecast than Claude's own chance (squared error AND log error lower) overall and in both halves of the days,
//   - the picks it ranks highest each day (top third) hit at least as often as Claude's top third, overall and in both halves,
//   - the forecast gap is more than luck (2+ luck units, counted by day).
export const RULE = { days: 10, picks: 300, t: 2, top: 1 / 3 };
const clampP = p => Math.min(0.99, Math.max(0.01, +p));
// rows = [{ d, kind, pb (Claude's chance), pm (model's chance), y (1 hit / 0 miss) }]
export function score(rows) { const R = (rows || []).filter(x => x && (x.y === 0 || x.y === 1) && x.pb > 0 && x.pm > 0), days = [...new Set(R.map(x => x.d))].sort();
  const part = a => { const n = a.length; if (!n) return { n: 0 }; let sb = 0, sm = 0, lb = 0, lm = 0, h = 0, qb = 0, qm = 0; for (const x of a) { const b = clampP(x.pb), m = clampP(x.pm); sb += (b - x.y) ** 2; sm += (m - x.y) ** 2; lb -= Math.log(x.y ? b : 1 - b); lm -= Math.log(x.y ? m : 1 - m); h += x.y; qb += b; qm += m; }
    // top third of each day, by each chance (ties: the other order is not used; the pick list order decides)
    const top = key => { let t = 0, w = 0; for (const d of new Set(a.map(x => x.d))) { const L = a.filter(x => x.d === d), k = Math.floor(L.length * RULE.top); if (k < 1) continue; for (const x of L.map((x, i) => [x, i]).sort((p, q) => q[0][key] - p[0][key] || p[1] - q[1]).slice(0, k)) { t++; w += x[0].y; } } return [t, w]; };
    const tb = top('pb'), tm = top('pm');
    return { n, hit: r4(h / n), board: { said: r4(qb / n), sq: r4(sb / n), log: r4(lb / n), top: tb, topRate: tb[0] ? r4(tb[1] / tb[0]) : null }, model: { said: r4(qm / n), sq: r4(sm / n), log: r4(lm / n), top: tm, topRate: tm[0] ? r4(tm[1] / tm[0]) : null } }; };
  const all = part(R), half = days.length >> 1, H = [part(R.filter(x => days.indexOf(x.d) < half)), part(R.filter(x => days.indexOf(x.d) >= half))];
  // luck units: per-day sum of (Claude's squared error - the model's), plus = the model was closer that day
  const dd = days.map(d => R.filter(x => x.d === d).reduce((s, x) => s + (clampP(x.pb) - x.y) ** 2 - (clampP(x.pm) - x.y) ** 2, 0)), mu = dd.reduce((a, b) => a + b, 0) / (dd.length || 1), sd = Math.sqrt(dd.reduce((a, b) => a + (b - mu) ** 2, 0) / Math.max(1, dd.length - 1));
  const t = dd.length >= 3 && sd > 0 ? r4(mu / (sd / Math.sqrt(dd.length))) : 0;
  const kinds = {}; for (const k of ['solid', 'safe', 'elevated']) { const a = R.filter(x => x.kind === k); if (a.length) { const p = part(a); kinds[k] = { n: p.n, hit: p.hit, board: p.board.said, model: p.model.said }; } }
  const better = p => p.n > 0 && p.model.sq < p.board.sq && p.model.log < p.board.log, topOk = p => p.n > 0 && p.model.topRate != null && p.model.topRate >= p.board.topRate;
  const checks = { days: days.length >= RULE.days, picks: all.n >= RULE.picks, forecast: better(all), halves: H.every(better), top: topOk(all) && H.every(topOk), luck: t >= RULE.t };
  const passed = Object.values(checks).every(Boolean), enough = checks.days && checks.picks;
  const pc = v => (100 * v).toFixed(1) + '%';
  const verdict = !all.n ? 'No graded picks yet.'
    : passed ? `MODEL TAKES OVER: on ${all.n} picks in ${days.length} days the model's chance was the better forecast in both halves, its top picks hit ${pc(all.model.topRate)} vs ${pc(all.board.topRate)}, and the gap is more than luck.`
    : !enough ? `In test: ${days.length} of ${RULE.days} days, ${all.n} of ${RULE.picks} picks graded. So far ${better(all) ? 'the model' : 'Claude'} has the better forecast.`
    : `Claude's chance stays in charge: the model ${better(all) ? 'is ahead overall but not on every check' : 'is not the better forecast'} (${Object.entries(checks).filter(([, v]) => !v).map(([k]) => k).join(', ')} not met).`;
  return { days: days.length, from: days[0] || null, to: days[days.length - 1] || null, all, halves: H, kinds, t, checks, passed, verdict }; }
// which chance ranks a board pick: the model's when the switch is on and it has one for this pick, else Claude's
export const rankChance = (pick, check) => { const m = check && check.on && check.today && check.today.picks ? check.today.picks[pickKey(pick.player, pick.target)] : null; return m > 0 ? m : +pick.hit_prob || 0; };
