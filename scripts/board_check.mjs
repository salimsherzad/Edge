// BOARD CHECK, live part (v12.79, Dec 19, Fable builder, target T1 - the switch-over hook). Runs in the sports robot right after the
// board is built. Rules and scoring: scripts/board_check_lib.mjs. SHADOW until the rule passes; then it switches by itself.
//  1. For every pick on today's real board (data/sports/NBA.json, picked by Claude) it works out the player model's chance for the same
//     player, stat and target, from the model numbers frozen for today (data/sports/prob_ledger.json). A pick is saved, and may still
//     change, only until ITS game starts; after that it is locked. Nothing is ever filled in after a game began.
//  2. Earlier days are graded with the board's own results (data/sports/results.json): same picks, same results, two chances.
//  3. data/sports/board_check.json gets the running record, the past-days replay (research/nba_prob/board_test.mjs, nightly) and "on".
//     on = true only when the fixed rule passes on the live record. While on, the app's "Best overs" list and Salim's tickets
//     (scripts/my_tickets.mjs, scripts/parlays.mjs) rank a pick by the model's chance; Claude still chooses the players and targets.
//     If the live record falls back under the rule, on turns false again by itself.
// Run: node scripts/board_check.mjs   Free data only, no key, nothing is bet.
import { readJSON, writeJSON, nyDate } from './lib.mjs';
import { modelChance, pickKey, score, scoreMix, settleDay, isPair, RULE } from './board_check_lib.mjs';
import { boardSigs } from './sports_timer.mjs';
const OUT = 'data/sports/board_check.json', LED = 'data/sports/board_check_ledger.json', KEEP = 150;
const now = +process.env.BOARD_CHECK_NOW || Date.now(), today = nyDate(now), // BOARD_CHECK_NOW: a pretend clock, only for trying the script out
  r4 = v => +(+v).toFixed(4);
const B = readJSON('data/sports/NBA.json', null), PL = (readJSON('data/sports/prob_ledger.json', { days: {} }).days || {})[today] || null;
const RES = readJSON('data/sports/results.json', { picks: [] }), PAST = readJSON('data/sports/board_check_past.json', null);
const L = readJSON(LED, { started: today, rule: RULE, days: {}, done: {} });

// ---------- 1. today's picks, locked game by game ----------
let seen = 0, rated = 0, locked = 0;
if (B && B.date === today && PL) { const day = L.days[today] || (L.days[today] = { rows: {} });
  for (const g of B.games || []) { const open = g.state === 'pre' && Date.parse(g.start) > now; // his game has not started
    const here = new Set();
    for (const kind of ['solid', 'safe', 'elevated']) for (const p of g[kind] || []) { seen++; const key = pickKey(p.player, p.target); here.add(key);
      if (!open) { if (day.rows[key]) locked++; continue; }
      const pm = modelChance(PL, p.player, p.target); if (pm == null || !(+p.hit_prob > 0)) { delete day.rows[key]; continue; }
      day.rows[key] = { g: String(g.id), p: p.player, tg: p.target, kind, pb: r4(+p.hit_prob), pm, at: new Date(now).toISOString() }; rated++; }
    // a pick Claude took off the board before the game started is not a pick any more
    if (open) for (const [key, r] of Object.entries(day.rows)) if (r.g === String(g.id) && !here.has(key)) delete day.rows[key]; }
  if (!Object.keys(day.rows).length) delete L.days[today]; }

// ---------- 2. grade earlier days with the board's own results ----------
const resOf = new Map(); for (const p of RES.picks || []) if (p.sport === 'NBA') resOf.set(p.date + '|' + pickKey(p.player, p.target), p.result);
// the day's FINAL board (archived by the sports robot the next morning): which picks were still on it
const finalOf = d => { const h = readJSON(`data/sports/history/NBA-${d}.json`, null); if (!h || !Array.isArray(h.games)) return null; const s = new Set(); for (const g of h.games) for (const kind of ['solid', 'safe', 'elevated']) for (const p of g[kind] || []) s.add(pickKey(p.player, p.target)); return s; };
L.cover = L.cover || {};
for (const [d, day] of Object.entries(L.days)) { if (d >= today) continue; const rows = Object.values(day.rows || {}), fin = finalOf(d);
  const S = settleDay(rows, r => resOf.get(d + '|' + pickKey(r.p, r.tg)), fin), old = (Date.parse(today) - Date.parse(d)) / 864e5 >= 4;
  if (S.open && !old) continue; // the board has not graded that day yet (after 4 days whatever is graded is used)
  L.done[d] = S.done; delete L.days[d];
  // how much of the final board the model saw in time: final picks with a result vs the ones rated before their game
  const finalN = [...resOf.keys()].filter(k => k.startsWith(d + '|') && /^(hit|miss)$/.test(resOf.get(k))).length; L.cover[d] = [finalN, S.done.length, S.dropped, S.voided];
  console.log('board check: graded', d, S.done.length, 'picks;', finalN, 'on the final board,', S.dropped, 'replaced after our last look,', S.voided, 'void'); }
for (const d of Object.keys(L.cover)) if (!L.done[d]) delete L.cover[d];
for (const d of Object.keys(L.done).sort().slice(0, -KEEP)) delete L.done[d];

// ---------- 3. the record and the switch ----------
// two-stat picks (pts+reb, pts+ast, reb+ast; rated since v12.99) keep their OWN small record: the fixed rule's record stays the same kind of pick it started with
const rows = [], prow = []; for (const [d, a] of Object.entries(L.done)) for (const [kind, pb, pm, y, , tg] of a) (isPair(tg) ? prow : rows).push({ d, kind, pb, pm, y });
const pairs = (() => { const n = prow.length; if (!n) return { n: 0, days: 0 }; const c = v => Math.min(0.99, Math.max(0.01, v)), av = f => r4(prow.reduce((s, x) => s + f(x), 0) / n);
  return { n, days: new Set(prow.map(x => x.d)).size, hit: av(x => x.y), claude: av(x => x.pb), model: av(x => x.pm), sqClaude: av(x => (c(x.pb) - x.y) ** 2), sqModel: av(x => (c(x.pm) - x.y) ** 2) }; })();
const fresh = score(rows), on = !!fresh.passed, td = L.days[today];
// the half-and-half mix of both chances (v12.84): same live picks, same rule, against Claude AND against the model
const mix = scoreMix(rows), mixOn = !!mix.passed;
// cover: of the final board's graded picks, how many had both chances saved before the game (days graded since v12.98)
const cv = Object.values(L.cover), cover = { days: cv.length, final: cv.reduce((a, x) => a + x[0], 0), rated: cv.reduce((a, x) => a + x[1], 0), replaced: cv.reduce((a, x) => a + x[2], 0) };
const out = { updated: new Date(now).toISOString(), date: today, mode: mixOn ? 'mix' : on ? 'on' : 'shadow', on, mixOn, rule: RULE, started: L.started, fresh, mix, cover, pairs,
  sigs: B && B.date === today ? boardSigs(B, now) : {}, // each not-started game's picks as this run saw them (the server's board follow-up compares it with the live board)
  past: PAST ? { updated: PAST.updated, from: PAST.from, to: PAST.to, days: PAST.days, used: PAST.used, left: PAST.left, all: PAST.all, halves: PAST.halves, kinds: PAST.kinds, t: PAST.t, checks: PAST.checks, bands: PAST.bands, randomAsGood: PAST.randomAsGood, mix: PAST.mix || null, note: PAST.note } : null,
  today: { seen, rated, locked, n: td ? Object.keys(td.rows).length : 0, picks: td ? Object.fromEntries(Object.entries(td.rows).filter(([, r]) => !isPair(r.tg)).map(([k, r]) => [k, r.pm])) : {},
    pairs: td ? Object.fromEntries(Object.entries(td.rows).filter(([, r]) => isPair(r.tg)).map(([k, r]) => [k, r.pm])) : {} }, // pairs: shown next to Claude's chance, never used for ranking
  note: mixOn ? 'A half-and-half mix of Claude\'s chance and the model\'s chance now ranks the board and the tickets: it passed the fixed rule against both on picks saved before the games. Claude still chooses the players and the targets.'
    : on ? 'The model\'s chance now ranks the board and the tickets: it passed the fixed rule on picks it saw before the games. Claude still chooses the players and the targets.'
    : 'In test (shadow): both chances are saved before each game and graded the next day. Claude\'s chance stays in charge until the model passes the fixed rule on these live picks.' };
writeJSON(LED, L); writeJSON(OUT, out);
console.log(`board check: today ${seen} picks on the board, ${rated} rated now, ${locked} locked earlier; live record ${fresh.days} days, ${fresh.all.n || 0} picks; switch ${mixOn ? 'MIX' : on ? 'ON' : 'off'}. ${fresh.verdict} | mix: ${mix.verdict}`);
