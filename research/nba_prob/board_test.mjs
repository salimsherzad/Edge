// REAL-BOARD PAST TEST (v12.79, Dec 19, Fable builder, target T1). Run: node research/nba_prob/board_test.mjs
// Every graded pick of the real daily board (data/sports/results.json: Claude's picks with Claude's own chance and the result) is scored
// against the player model's chance for the SAME player, stat and target. For each day the model is fitted ONLY on games before that day.
// Honest limits, said in the output: (1) this is a replay - the model here knows who really sat out that night (the live engine reads the
// injury report before the game instead); (2) picks the model cannot rate (two-stat combos, player not in the box score) are left out and
// counted. The live, frozen-before-the-game record is kept by scripts/board_check.mjs; only that record can switch the board over.
// Newest 60 graded days (each day needs its own model fit, about 3 s).
// Output: data/sports/board_check_past.json (re-run every night by the Learning robot).
import fs from 'node:fs';
import { buildSamples, fit, lineChance } from '../../scripts/prob_model.mjs';
import { allRows } from '../../scripts/prob_rows.mjs';
import { parseTarget, isPair, nameKey, score, scoreMix } from '../../scripts/board_check_lib.mjs';
const ROOT = new URL('../../', import.meta.url), rj = p => JSON.parse(fs.readFileSync(new URL(p, ROOT), 'utf8'));
const picks = (rj('data/sports/results.json').picks || []).filter(p => p.sport === 'NBA' && (p.result === 'hit' || p.result === 'miss') && p.prob > 0);
const { samples } = buildSamples(allRows());
const days = [...new Set(picks.map(p => p.date))].sort().slice(-60), rows = [], left = { combo: 0, noRow: 0 };
for (const d of days) { const M = fit(samples.filter(s => s.d < d)), today = new Map(samples.filter(s => s.d === d).map(s => [nameKey(s.p), s]));
  for (const p of picks) { if (p.date !== d) continue; const tg = parseTarget(p.target); if (!tg || isPair(p.target)) { left.combo++; continue; } // two-stat picks keep their own record (prob_pairs_lib.mjs), not this one const s = today.get(nameKey(p.player)); if (!s) { left.noRow++; continue; }
    rows.push({ d, kind: p.kind, k: tg.k, pb: +p.prob, pm: +lineChance(M, s, tg.k, tg.n).toFixed(4), y: p.result === 'hit' ? 1 : 0 }); } }
const S = score(rows), MX = scoreMix(rows), pc = v => (100 * v).toFixed(1) + '%';
// said vs hit in bands of each chance (is "90%" really 90%?)
const bands = key => [[0, 0.6], [0.6, 0.7], [0.7, 0.8], [0.8, 0.9], [0.9, 1.01]].map(([lo, hi]) => { const a = rows.filter(x => x[key] >= lo && x[key] < hi); return { from: lo, to: Math.min(1, hi), n: a.length, said: a.length ? +(a.reduce((s, x) => s + x[key], 0) / a.length).toFixed(4) : null, hit: a.length ? +(a.reduce((s, x) => s + x.y, 0) / a.length).toFixed(4) : null }; });
// luck check on the ranking: how often does a random third of each day's picks hit as often as the model's top third?
let asGood = 0; const N = 2000; { const byDay = days.map(d => rows.filter(x => x.d === d)); for (let i = 0; i < N; i++) { let t = 0, w = 0; for (const L of byDay) { const k = Math.floor(L.length / 3), a = L.slice(); for (let j = 0; j < k; j++) { const q = j + Math.floor(Math.random() * (a.length - j)); [a[j], a[q]] = [a[q], a[j]]; t++; w += a[j].y; } } if (t && w / t >= S.all.model.topRate) asGood++; } }
const out = { updated: new Date().toISOString(), kind: 'replay', picks: picks.length, used: rows.length, left, ...S, verdict: S.passed ? 'In the replay of past days the model meets every check of the rule.' : 'In the replay of past days the model does not meet every check of the rule.', bands: { board: bands('pb'), model: bands('pm') }, randomAsGood: +(asGood / N).toFixed(3), mix: MX,
  note: 'Replay of past days: the model was fitted only on games before each day, but it knew who really sat out that night. It is a guide, not the test: only the live record (frozen before the games) can switch the board over.' };
fs.writeFileSync(new URL('data/sports/board_check_past.json', ROOT), JSON.stringify(out) + '\n');
console.log(`days ${S.days} (${S.from} .. ${S.to}), picks ${picks.length}, used ${rows.length}, left out: combos ${left.combo}, not in box score ${left.noRow}`);
console.log(`hit ${pc(S.all.hit)} | Claude said ${pc(S.all.board.said)} sq ${S.all.board.sq} log ${S.all.board.log} top third ${S.all.board.top[1]} of ${S.all.board.top[0]} = ${pc(S.all.board.topRate)}`);
console.log(`           | model  said ${pc(S.all.model.said)} sq ${S.all.model.sq} log ${S.all.model.log} top third ${pc(S.all.model.topRate)} | luck units ${S.t} | random third as good ${asGood} of ${N}`);
S.halves.forEach((h, i) => console.log(`half ${i + 1}: n ${h.n} hit ${pc(h.hit)} | Claude sq ${h.board.sq} log ${h.board.log} top ${pc(h.board.topRate)} | model sq ${h.model.sq} log ${h.model.log} top ${pc(h.model.topRate)}`));
for (const [k, v] of Object.entries(S.kinds)) console.log(`${k}: n ${v.n} hit ${pc(v.hit)} Claude said ${pc(v.board)} model said ${pc(v.model)}`);
for (const key of ['board', 'model']) console.log(key, out.bands[key].map(b => `${b.from}-${b.to}: n ${b.n} said ${b.said} hit ${b.hit}`).join(' | '));
if (MX.n) console.log(`mix (half Claude, half model): sq ${MX.all.mix.sq} log ${MX.all.mix.log} top ${pc(MX.all.mix.topRate)} | luck units vs Claude ${MX.tClaude}, vs model ${MX.tModel} | ${MX.verdict}`);
console.log('checks', JSON.stringify(S.checks), '\n' + S.verdict);
