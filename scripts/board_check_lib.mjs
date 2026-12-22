// BOARD CHECK (v12.79, Dec 19, Fable builder, target T1): the switch-over test on the REAL board.
// The daily board ("Best overs today", data/sports/NBA.json) is picked by Claude from research, and every pick carries Claude's own chance
// (hit_prob). The player model (scripts/prob_engine.mjs) gives its own chance for the very same player, stat and target. This file scores
// both on the same picks with the same results (the board's own grading, data/sports/results.json), so the question "whose chance should
// rank the board and build the tickets?" is answered by a record, not by opinion.
// Functions only (no files, no network): used by scripts/board_check.mjs (live, frozen before the first game), by
// research/nba_prob/board_test.mjs (past days, model fitted on earlier games only) and by scripts/selftest.mjs.
import { chance, kOf, recal } from './prob_model.mjs';
import { PAIRS, pairChance } from './prob_pairs_lib.mjs';
const r4 = v => +(+v).toFixed(4);
// "7+ rebounds" / "Over 8.5 rebounds" / "20+ PRA" -> { n: whole number he must reach, k: the model's stat key }; null = the model has no such stat
// two-stat targets (v12.99): 'pr' / 'pa' / 'ra' are rated with scripts/prob_pairs_lib.mjs and kept in their OWN record (isPair), never in the fixed rule's picks
const S1 = { p: '(?:pts|points?)', r: '(?:reb|rebs|rebounds?)', a: '(?:ast|asts|assists?)' }, two = (x, y) => new RegExp(`^(?:${S1[x]}\\s*\\+\\s*${S1[y]}|${S1[y]}\\s*\\+\\s*${S1[x]})$`, 'i');
const KEY = [[two('p', 'r'), 'pr'], [two('p', 'a'), 'pa'], [two('r', 'a'), 'ra'], [/^(pts\+reb\+ast|pra)$/i, 'pra'], [/^points?$/i, 'pts'], [/^rebounds?$/i, 'reb'], [/^assists?$/i, 'ast'], [/^(threes?|3-pointers?|three-pointers?|3pm|made threes)$/i, 'tpm']];
export function parseTarget(target) { const t = String(target || '').trim(); let m = t.match(/^(\d+(?:\.\d+)?)\s*\+\s*(.+)$/), n = null, s = null;
  if (m) { n = Math.ceil(+m[1]); s = m[2]; } else if ((m = t.match(/^over\s+(\d+(?:\.\d+)?)\s+(.+)$/i))) { n = Math.floor(+m[1]) + 1; s = m[2]; }
  if (n == null || !(n > 0)) return null; s = s.trim(); const hit = KEY.find(([re]) => re.test(s)); return hit ? { n, k: hit[1] } : null; }
export const isPair = target => { const t = parseTarget(target); return !!(t && PAIRS[t.k]); };
// one spelling for a player's name in both files (accents, dots, Jr. / III)
export const nameKey = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\b(jr|sr|ii|iii|iv)\b\.?/g, '').replace(/[^a-z]/g, '');
export const pickKey = (player, target) => nameKey(player) + '|' + String(target || '').toLowerCase().replace(/\s+/g, ' ').trim();

// model chance for one board pick from the frozen model day: his expected number + the spread and correction fitted that day
export function modelChance(D, player, target) { const tg = parseTarget(target); if (!D || !tg) return null; const want = nameKey(player), pl = (D.players || []).find(p => nameKey(p.p) === want);
  if (pl && PAIRS[tg.k]) { const p = D.k && D.k[tg.k] ? pairChance({ k: D.k, cal: D.cal }, tg.k, pl.mu, tg.n) : null; return p == null ? null : r4(p); } // a day saved before v12.99 has no pair spread: not rated
  if (!pl || !(pl.mu && pl.mu[tg.k] > 0)) return null; const mu = pl.mu[tg.k]; return r4(recal(D.cal[tg.k], chance(mu, kOf(D.k[tg.k], mu, pl.dv && pl.dv[tg.k]), tg.n))); }

// GRADING A SAVED DAY (v12.98, Dec 22). rows = the picks saved before their games; resultOf(row) = the board's own result for that pick
// ('hit' / 'miss' / 'void' / 'pending' / nothing); finalKeys = Set of pickKeys on that day's FINAL board (the archived board), or null
// when it is not known. A pick that was voided (he did not play) or that Claude took off the board after our last look is settled, not
// waited for: before this, one such pick held the whole day back for 4 days (Dec 20: 1 void + 5 replaced picks, 33 good ones waiting).
// Nothing is added here: only picks saved before the game, with the board's own result, are counted.
export function settleDay(rows, resultOf, finalKeys) { const done = []; let open = 0, voided = 0, dropped = 0;
  for (const r of rows || []) { const res = resultOf(r); if (res === 'hit' || res === 'miss') done.push([r.kind, r.pb, r.pm, res === 'hit' ? 1 : 0, r.p, r.tg]);
    else if (res === 'void') voided++; else if (res == null && finalKeys && !finalKeys.has(pickKey(r.p, r.tg))) dropped++; else open++; }
  return { done, open, voided, dropped }; }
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
// THE MIX (v12.84, Dec 20; fixed BEFORE the first live day was graded): a third chance for the same pick = Claude's chance and the model's
// chance mixed half and half (on the log-odds scale; MIXW is fixed - a different weight is a new candidate with a new record from zero).
// Why test it: Claude reads the day's news (late scratches, role changes), the model reads every box score; a mix could be better than
// either. Replay Dec 2-19 (657 picks, research/nba_prob/board_test.mjs): the mix was WORSE than the model alone (squared error 0.1515 vs
// 0.1475, luck units -2.4) and better than Claude alone - but a replay knows who sat out, which hides exactly what Claude adds live.
// So the live record keeps it as a third row. The mix ranks the board only when it passes the SAME fixed rule twice on the live picks:
// against Claude's chance AND against the model's chance. Otherwise the model-or-Claude switch above decides as before.
export const MIXW = 0.5;
const lgt = p => Math.log(clampP(p) / (1 - clampP(p)));
export const mixChance = (pb, pm) => r4(1 / (1 + Math.exp(-(MIXW * lgt(pm) + (1 - MIXW) * lgt(pb)))));
export function scoreMix(rows) { const R = (rows || []).filter(x => x && (x.y === 0 || x.y === 1) && x.pb > 0 && x.pm > 0), M = R.map(x => ({ ...x, mx: mixChance(x.pb, x.pm) }));
  const vb = score(M.map(x => ({ ...x, pm: x.mx }))), vm = score(M.map(x => ({ ...x, pb: x.pm, pm: x.mx }))), n = vb.all.n || 0, passed = !!(vb.passed && vm.passed), enough = vb.checks.days && vb.checks.picks;
  const cut = a => a && a.n ? { n: a.n, mix: a.model, claude: a.board } : { n: 0 }, sq = n ? { mix: vb.all.model.sq, claude: vb.all.board.sq, model: vm.all.board.sq } : null;
  const verdict = !n ? 'No graded picks yet.'
    : passed ? `THE MIX TAKES OVER: on ${n} picks in ${vb.days} days the half-and-half mix was the better forecast than Claude's chance and than the model's chance, in both halves, and by more than luck.`
    : !enough ? `In test: ${vb.days} of ${RULE.days} days, ${n} of ${RULE.picks} picks. So far the mix is ${sq.mix < sq.model ? 'closer than' : 'not closer than'} the model alone and ${sq.mix < sq.claude ? 'closer than' : 'not closer than'} Claude alone.`
    : `The mix does not take over: it ${vm.checks.forecast ? 'is ahead of the model overall but not on every check' : 'is not a better forecast than the model alone'}${vb.passed ? '' : ' and does not pass against Claude\'s chance'}.`;
  return { w: MIXW, n, days: vb.days, all: n ? { n, hit: vb.all.hit, mix: vb.all.model, claude: vb.all.board, model: vm.all.board } : { n: 0 }, halves: vb.halves.map((h, i) => ({ ...cut(h), model: vm.halves[i].n ? vm.halves[i].board : undefined })),
    tClaude: vb.t, tModel: vm.t, checksClaude: vb.checks, checksModel: vm.checks, passed, verdict }; }
// which chance ranks a board pick: the mix when it passed (check.mixOn), else the model's when its switch is on, else Claude's. Without a
// model chance for this pick it is always Claude's.
export const rankChance = (pick, check) => { const m = check && check.today && check.today.picks ? check.today.picks[pickKey(pick.player, pick.target)] : null, c = +pick.hit_prob || 0;
  return !(m > 0) ? c : check.mixOn && c > 0 ? mixChance(c, m) : check.on ? m : c; };
