// SALIM'S TICKETS (Dec 6, Salim: "build tickets for me, 6 to 15 legs, safe and elevated"; "elevated around 10 to 15 legs,
// the safest around 7-8"). Built from today's published NBA board (data/sports/NBA.json), paper-tracked, NO money.
//  - SAFEST and SAFE tickets: 6, 7, 8 and 10 legs from that tier, strongest first, spread over games.
//  - ELEVATED tickets: 10, 12, 14 and 15 legs: a Safest base plus Safe and Elevated picks for a bigger payout.
//  - PRA OVER (and a PRA UNDER experiment): see praTickets below.
// One leg per player per ticket. Each ticket shows its chance on paper (our leg chances multiplied) and a "real-record" chance
// that uses each tier's actual hit rate from our graded results, so the number isn't flattering.
// Rebuilt on every run until the day's first game starts (late scratches drop out of the board, then out of the tickets);
// after that the day is locked and graded leg by leg from data/sports/results.json (a DNP leg is removed, like FanDuel).
// Output: data/sports/my_tickets.json (shown in the app's Sports tab). Run: node scripts/my_tickets.mjs
import { readJSON, writeJSON } from './lib.mjs';
import { boxScore, grade as gradePick } from './nba.mjs';
import { rankChance } from './board_check_lib.mjs';
// SWITCH-OVER HOOK (v12.79, target T1): while data/sports/board_check.json says on (the player model passed the fixed rule on live board
// picks), a leg's chance here is the model's chance for that pick; otherwise Claude's own chance, as before. Same players, same targets.
const BCHK = readJSON('data/sports/board_check.json', null);

const board = readJSON('data/sports/NBA.json', null);
const results = readJSON('data/sports/results.json', { picks: [] });
const grades = new Map(results.picks.map(p => [p.key, p]));
const OUT = readJSON('data/sports/my_tickets.json', null) || { days: {} };
// HOW TICKETS ARE BUILT (Salim, Dec 6 night): walk the games in start order, split them into 3 groups (about 2 games each, the last group
// takes any extra game), and build ONE ticket per group per tier, team by team:
//   3 SAFEST tickets: 6-10 legs, Safest picks only.   3 SAFE tickets: 6-10 legs, Safe picks only.
//   3 ELEVATED tickets: 10-15 legs: Elevated picks + PRA Over picks (players we expect to beat their PRA line) + Safe picks to fill.
// A group short of legs borrows the best unused legs from the other games. One leg per player per ticket.
const real = {}; for (const k of ['solid', 'safe', 'elevated']) { const a = results.picks.filter(p => p.kind === k && (p.result === 'hit' || p.result === 'miss')); real[k] = a.length >= 10 ? a.filter(p => p.result === 'hit').length / a.length : null; }
const SIZE = { Safest: [10, 15], Safe: [10, 15], Elevated: [10, 15] }; // v11.56 (Salim Dec 8): every ticket 10-15 legs (was Safest/Safe 6-10)

function build(b) {
  const now = Date.now(), games = (b.games || []).filter(g => g.state === 'pre' && Date.parse(g.start) > now).sort((x, y) => Date.parse(x.start) - Date.parse(y.start) || String(x.id).localeCompare(String(y.id)));
  if (!games.length) return [];
  const legOf = (g, k, p) => ({ key: b.date + '|' + g.id + '|' + p.player + '|' + p.target, player: p.player, target: p.target, game: g.short, gameId: g.id, start: g.start, team: p.team || '', kind: k, prob: p.hit_prob ? Math.min(0.95, rankChance(p, BCHK)) : null }); // 10/10 samples show 100%; capped at 95%
  const pra = praLegs(b, games); // PRA Over legs count as Elevated
  const nG = Math.min(3, games.length), groups = []; let i = 0; for (let k = 0; k < nG; k++) { const size = Math.floor(games.length / nG) + (k >= nG - games.length % nG ? 1 : 0); groups.push(games.slice(i, i + size)); i += size; }
  const tierLegs = (gs, kinds) => gs.flatMap(g => kinds.flatMap(k => k === 'pra' ? pra.filter(l => l.gameId === g.id) : (g[k] || []).map(p => legOf(g, k, p))));
  // NO OVERLAP (Salim, Dec 6 night): the 3 Safest tickets never share a player, nor do the 3 Safe tickets, so one bad game can't sink
  // two tickets at once. Safe tickets also try to avoid the Safest players first. Only if a slate is too small, a player may come back
  // with a DIFFERENT target. Elevated tickets share a small CORE (the 3 legs we're most confident about) and are different otherwise.
  const tickets = [], best = L => L.sort((x, y) => (y.prob || 0) - (x.prob || 0)), allPlayers = {};
  const byGame = L => L.sort((x, y) => Date.parse(x.start) - Date.parse(y.start) || x.game.localeCompare(y.game) || x.team.localeCompare(y.team) || (y.prob || 0) - (x.prob || 0));
  for (const [type, kinds, fill] of [['Safest', ['solid'], ['safe']], ['Safe', ['safe'], ['solid']], ['Elevated', ['elevated', 'pra'], ['safe', 'solid']]]) { /* v11.56: a tier too small for 10 legs is topped up from the next tier */ const [min0, max] = SIZE[type];
    // small slate (e.g. 2 games, 8 players): one leg per player can't reach 10, so the ticket takes every available player (never under 5)
    const nP = new Set(tierLegs(games, [...kinds, ...fill]).map(l => l.player)).size, min = Math.max(5, Math.min(min0, nP));
    const takenP = new Set(), takenK = new Set(), soft = type === 'Safe' ? (allPlayers.Safest || new Set()) : new Set();
    const core = type === 'Elevated' ? best(tierLegs(games, kinds)).filter((l, i, A) => A.findIndex(x => x.player === l.player || x.gameId === l.gameId) === i).slice(0, 3).map(l => ({ ...l, core: true })) : [];
    groups.forEach((gs, gi) => { const used = new Set(), legs = [];
      const add = (L, cap, lvl) => { for (const l of L) { if (legs.length >= cap) break; if (used.has(l.player) || takenK.has(l.key)) continue; if (lvl >= 1 && takenP.has(l.player)) continue; if (lvl >= 2 && soft.has(l.player)) continue; legs.push(l); used.add(l.player); } };
      add(core, max, 0);
      const other = games.filter(g => !gs.includes(g));
      // own games first (Safe: players not on a Safest ticket, then any), then other games, then (last resort) a reused player on a new target
      for (const lvl of [2, 1]) { add(best(tierLegs(gs, kinds)), max, lvl); for (const f of fill) if (legs.length < min) add(best(tierLegs(gs, [f])), min, lvl); }
      for (const lvl of [2, 1, 0]) { if (legs.length >= min) break; add(best(tierLegs(other, kinds)), min, lvl); for (const f of fill) if (legs.length < min) add(best(tierLegs(other, [f])), min, lvl); }
      if (legs.length < min) return; byGame(legs);
      for (const l of legs) if (!l.core) { takenP.add(l.player); takenK.add(l.key); }
      const paper = legs.reduce((s, l) => s * (l.prob || 0.5), 1), rec = legs.reduce((s, l) => s * (real[l.kind] ?? l.prob ?? 0.5), 1);
      tickets.push({ type, n: legs.length, name: `${type} #${gi + 1} (${gs.map(g => g.short).join(', ')})`, legs, chancePaper: +paper.toFixed(4), chanceRecord: +rec.toFixed(4), games: new Set(legs.map(l => l.game)).size }); });
    allPlayers[type] = takenP; }
  return tickets;
}
// PRA OVER / PRA UNDER (Salim, Dec 6 night: "one ticket of the players you think will go OVER their PRA target; sometimes try UNDER").
// From the box-score facts (data/sports/facts/NBA.json), never from guesses:
//  OVER: starters (30+ min) with a PRA line, not banned / injured / questionable, PRA not HOT, no star teammate returning. Score favors a
//        BOUNCE-BACK spot (64% in tests), teammates OUT (more usage), big minutes and a line that hit often. Target = his Elevated PRA line.
//  (Salim, Dec 6 night: no separate PRA tickets, the PRA Over legs go into the Elevated tickets; the Under experiment is dropped.)
function praLegs(b, games) {
  const F = readJSON('data/sports/facts/NBA.json', null); if (!F || F.date !== b.date) return [];
  const banned = new Set((readJSON('data/sports/banned.json', { players: [] }).players || []).filter(x => !x.stats || /points|PRA/i.test(String(x.stats))).map(x => x.player.toLowerCase()));
  const live = new Set(games.map(g => String(g.id))), over = [], under = [];
  for (const g of F.games || []) { if (!live.has(String(g.id))) continue; const inj = Object.keys(g.injuries || {}).map(x => x.toLowerCase());
    const bg = (b.games || []).find(x => String(x.id) === String(g.id)) || {}; const q = (bg.injuries || []).filter(x => /question|doubt|out|day-to-day/i.test(x)).map(x => x.split(' (')[0].toLowerCase());
    for (const p of g.players || []) { const nm = p.player.toLowerCase(); if (banned.has(nm) || inj.includes(nm) || q.includes(nm) || (p.min5 || 0) < 24) continue; const drops = (g.unexplainedDrops || []).filter(x => x.startsWith(p.player + ' ')).length; if (drops) continue;
      const ln = (p.lines || []).find(l => l.stat === 'PRA'); if (!ln || !ln.avg10) continue; const tag = ln.pattern && ln.pattern.tag, ctx = p.context || {};
      const key = (t) => b.date + '|' + g.id + '|' + p.player + '|' + t;
      if (tag === 'HOT') continue; if (false) { const line = Math.floor(ln.avg10) + 0.5; under.push({ key: key(`Under ${line} PRA`), player: p.player, target: `Under ${line} PRA`, game: g.short, gameId: g.id, start: g.start, kind: 'elevated', prob: 0.54, score: (p.min5 || 0) / 40 }); continue; }
      const ref = ln.elevated || ln.safe; if (!ref || (p.min5 || 0) < 30 || (ctx.teammatesReturning || []).length) continue; const r = ref.rate || 0.5;
      const score = r + (tag === 'BOUNCE-BACK' ? 0.15 : 0) + 0.05 * Math.min(2, (ctx.teammatesOut || []).length) + ((p.min5 || 0) - 30) / 100;
      over.push({ key: key(ref.target), player: p.player, target: ref.target, game: g.short, gameId: g.id, start: g.start, kind: 'elevated', prob: Math.min(0.75, r), score, why: (tag === 'BOUNCE-BACK' ? 'bounce-back spot · ' : '') + `${ref.l10} last 10, avg ${ln.avg10}` }); } }
  return over.sort((x, y) => y.score - x.score).slice(0, 14).map(({ score, ...l }) => ({ ...l, team: '', kind: 'elevated', pra: true }));
}
function grade(T) { let hit = 0, miss = 0, voided = 0, open = 0;
  for (const l of T.legs) { const r = grades.get(l.key); l.result = r ? r.result : null; l.actual = r ? r.actual : null; if (!r) open++; else if (r.result === 'hit') hit++; else if (r.result === 'miss') miss++; else voided++; }
  return Object.assign(T, { hit, miss, voided, open, result: miss ? 'lost' : open ? 'pending' : 'won' }); }

if (board && board.date && (board.games || []).length) {
  const first = Math.min(...board.games.map(g => Date.parse(g.start)).filter(Boolean)), D = OUT.days[board.date];
  if (!D || !D.locked) {
    if (Date.now() < first || process.env.MT_FORCE === '1') { const t = build(board); if (t.length || !D) OUT.days[board.date] = { built: new Date().toISOString(), tickets: t }; }
    else if (D) D.locked = true;
  }
}
// Legs that are not board picks (PRA Over/Under) are graded here from ESPN box scores once their game is final (3h+ after tip-off).
const box = new Map();
for (const D of Object.values(OUT.days)) for (const t of D.tickets || []) for (const l of t.legs) { if (grades.has(l.key) || l.selfGraded || !l.gameId || Date.now() - Date.parse(l.start) < 3 * 3600e3) continue;
  try { if (!box.has(l.gameId)) box.set(l.gameId, await boxScore(l.gameId)); const bx = box.get(l.gameId); if (!bx || !Object.keys(bx).length) continue; const r = gradePick(l, bx); if (r.result === 'void' && r.why === 'no box score') continue; grades.set(l.key, r); l.selfGraded = r; } catch (e) { } }
for (const D of Object.values(OUT.days)) for (const t of D.tickets || []) for (const l of t.legs) if (l.selfGraded && !grades.has(l.key)) grades.set(l.key, l.selfGraded);
for (const D of Object.values(OUT.days)) for (const t of D.tickets || []) grade(t);
const done = Object.values(OUT.days).flatMap(D => D.tickets || []).filter(t => t.result !== 'pending');
const rec = {}; for (const t of done) { const r = (rec[t.name] ||= { tickets: 0, won: 0, missedPerLoss: 0 }); r.tickets++; if (t.result === 'won') r.won++; else r.missedPerLoss += t.miss; }
for (const r of Object.values(rec)) r.missedPerLoss = r.tickets - r.won ? +(r.missedPerLoss / (r.tickets - r.won)).toFixed(1) : 0;
OUT.note = 'Paper only. 3 Safest (6-10 legs), 3 Safe (6-10) and 3 Elevated (10-15, with PRA Over legs) tickets, games walked in order, built from the published NBA board (Salim, Dec 6).';
OUT.realLegRates = Object.fromEntries(Object.entries(real).map(([k, v]) => [k, v == null ? null : +v.toFixed(3)]));
OUT.record = rec; OUT.updated = new Date().toISOString();
const keep = Object.keys(OUT.days).sort().slice(-30); OUT.days = Object.fromEntries(keep.map(d => [d, OUT.days[d]]));
writeJSON('data/sports/my_tickets.json', OUT);
const today = board && OUT.days[board.date]; console.log('my tickets', board && board.date, today ? today.tickets.map(t => `${t.name} ${(t.chancePaper * 100).toFixed(1)}%`).join(' | ') : 'none');
