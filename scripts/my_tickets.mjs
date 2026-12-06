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

const board = readJSON('data/sports/NBA.json', null);
const results = readJSON('data/sports/results.json', { picks: [] });
const grades = new Map(results.picks.map(p => [p.key, p]));
const OUT = readJSON('data/sports/my_tickets.json', null) || { days: {} };
// Sizes (Salim, Dec 6 night): Safest 6/7/8/10, Safe 6/7/8/10, Elevated 10/12/14/15. Safe tickets = Safe picks first, topped up with Safest.
const PLAN = [
  ...[6, 7, 8, 10].map(n => ({ type: 'Safest', n, mix: { solid: n } })),
  ...[6, 7, 8, 10].map(n => ({ type: 'Safe', n, mix: { safe: n } })),
  { type: 'Elevated', n: 10, mix: { solid: 5, safe: 3, elevated: 2 } }, { type: 'Elevated', n: 12, mix: { solid: 5, safe: 4, elevated: 3 } },
  { type: 'Elevated', n: 14, mix: { solid: 6, safe: 4, elevated: 4 } }, { type: 'Elevated', n: 15, mix: { solid: 6, safe: 5, elevated: 4 } }];
// Each tier's real leg hit rate so far (graded board picks, DNPs void).
const real = {}; for (const k of ['solid', 'safe', 'elevated']) { const a = results.picks.filter(p => p.kind === k && (p.result === 'hit' || p.result === 'miss')); real[k] = a.length >= 10 ? a.filter(p => p.result === 'hit').length / a.length : null; }

function build(b) {
  const now = Date.now(), games = (b.games || []).filter(g => g.state === 'pre' && Date.parse(g.start) > now);
  const pool = { solid: [], safe: [], elevated: [] };
  for (const g of games) for (const k of ['solid', 'safe', 'elevated']) for (const p of g[k] || [])
    pool[k].push({ key: b.date + '|' + g.id + '|' + p.player + '|' + p.target, player: p.player, target: p.target, game: g.short, gameId: g.id, start: g.start, kind: k, prob: p.hit_prob ? Math.min(0.95, +p.hit_prob) : null }); // 10/10 samples show 100%; capped at 95%
  for (const k in pool) pool[k].sort((x, y) => (y.prob || 0) - (x.prob || 0));
  const tickets = [];
  for (const P of PLAN) {
    const cap = Math.max(2, Math.ceil(P.n / Math.max(1, games.length)) + 1), legs = [], perG = new Map(), used = new Set();
    for (const k of ['solid', 'safe', 'elevated']) { let need = P.mix[k] || 0;
      for (const l of pool[k]) { if (!need) break; if (used.has(l.player) || (perG.get(l.gameId) || 0) >= cap) continue; legs.push(l); used.add(l.player); perG.set(l.gameId, (perG.get(l.gameId) || 0) + 1); need--; } }
    // short of a tier (small slate): fill from the next safer tier so the ticket still reaches its size
    for (const k of ['solid', 'safe', 'elevated']) for (const l of pool[k]) { if (legs.length >= P.n) break; if (used.has(l.player) || (perG.get(l.gameId) || 0) >= cap + 1) continue; legs.push(l); used.add(l.player); perG.set(l.gameId, (perG.get(l.gameId) || 0) + 1); }
    if (legs.length < P.n) continue;
    const paper = legs.reduce((s, l) => s * (l.prob || 0.5), 1), rec = legs.reduce((s, l) => s * (real[l.kind] ?? l.prob ?? 0.5), 1);
    tickets.push({ type: P.type, n: P.n, name: `${P.type} ${P.n}-leg`, legs, chancePaper: +paper.toFixed(4), chanceRecord: +rec.toFixed(4), games: new Set(legs.map(l => l.game)).size });
  }
  return tickets.concat(praTickets(b, games));
}
// PRA OVER / PRA UNDER (Salim, Dec 6 night: "one ticket of the players you think will go OVER their PRA target; sometimes try UNDER").
// From the box-score facts (data/sports/facts/NBA.json), never from guesses:
//  OVER: starters (30+ min) with a PRA line, not banned / injured / questionable, PRA not HOT, no star teammate returning. Score favors a
//        BOUNCE-BACK spot (64% in tests), teammates OUT (more usage), big minutes and a line that hit often. Target = his Elevated PRA line.
//  UNDER: experiment. Players whose PRA is tagged HOT (3 big games in a row; the next game was lower 54% of the time in tests).
//        Target = "Under" his 10-game PRA average. Paper only, to learn whether unders pay.
function praTickets(b, games) {
  const F = readJSON('data/sports/facts/NBA.json', null); if (!F || F.date !== b.date) return [];
  const banned = new Set((readJSON('data/sports/banned.json', { players: [] }).players || []).filter(x => !x.stats || /points|PRA/i.test(String(x.stats))).map(x => x.player.toLowerCase()));
  const live = new Set(games.map(g => String(g.id))), over = [], under = [];
  for (const g of F.games || []) { if (!live.has(String(g.id))) continue; const inj = Object.keys(g.injuries || {}).map(x => x.toLowerCase());
    const bg = (b.games || []).find(x => String(x.id) === String(g.id)) || {}; const q = (bg.injuries || []).filter(x => /question|doubt|out|day-to-day/i.test(x)).map(x => x.split(' (')[0].toLowerCase());
    for (const p of g.players || []) { const nm = p.player.toLowerCase(); if (banned.has(nm) || inj.includes(nm) || q.includes(nm) || (p.min5 || 0) < 24) continue; const drops = (g.unexplainedDrops || []).filter(x => x.startsWith(p.player + ' ')).length; if (drops) continue;
      const ln = (p.lines || []).find(l => l.stat === 'PRA'); if (!ln || !ln.avg10) continue; const tag = ln.pattern && ln.pattern.tag, ctx = p.context || {};
      const key = (t) => b.date + '|' + g.id + '|' + p.player + '|' + t;
      if (tag === 'HOT') { const line = Math.floor(ln.avg10) + 0.5; under.push({ key: key(`Under ${line} PRA`), player: p.player, target: `Under ${line} PRA`, game: g.short, gameId: g.id, start: g.start, kind: 'elevated', prob: 0.54, score: (p.min5 || 0) / 40 }); continue; }
      const ref = ln.elevated || ln.safe; if (!ref || (p.min5 || 0) < 30 || (ctx.teammatesReturning || []).length) continue; const r = ref.rate || 0.5;
      const score = r + (tag === 'BOUNCE-BACK' ? 0.15 : 0) + 0.05 * Math.min(2, (ctx.teammatesOut || []).length) + ((p.min5 || 0) - 30) / 100;
      over.push({ key: key(ref.target), player: p.player, target: ref.target, game: g.short, gameId: g.id, start: g.start, kind: 'elevated', prob: Math.min(0.75, r), score, why: (tag === 'BOUNCE-BACK' ? 'bounce-back spot · ' : '') + `${ref.l10} last 10, avg ${ln.avg10}` }); } }
  const pick = (L, n) => { L.sort((x, y) => y.score - x.score); const out = [], per = new Map(); for (const l of L) { if (out.length >= n) break; if ((per.get(l.gameId) || 0) >= 2) continue; out.push(l); per.set(l.gameId, (per.get(l.gameId) || 0) + 1); } return out; };
  const T = []; const o = pick(over, 8), u = pick(under, 6);
  if (o.length >= 4) T.push({ type: 'PRA', n: o.length, name: `PRA Over ${o.length}-leg`, legs: o.map(({ score, ...l }) => l), chancePaper: +o.reduce((s, l) => s * l.prob, 1).toFixed(4), chanceRecord: +o.reduce((s, l) => s * l.prob, 1).toFixed(4), games: new Set(o.map(l => l.game)).size });
  if (u.length >= 3) T.push({ type: 'PRA', n: u.length, name: `PRA Under ${u.length}-leg (experiment)`, legs: u.map(({ score, ...l }) => l), chancePaper: +u.reduce((s, l) => s * l.prob, 1).toFixed(4), chanceRecord: +u.reduce((s, l) => s * l.prob, 1).toFixed(4), games: new Set(u.map(l => l.game)).size });
  return T;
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
OUT.note = 'Paper only. Safest and Safe 6-10 legs, Elevated 10-15 legs, PRA Over and PRA Under tickets, built from the published NBA board (Salim, Dec 6).';
OUT.realLegRates = Object.fromEntries(Object.entries(real).map(([k, v]) => [k, v == null ? null : +v.toFixed(3)]));
OUT.record = rec; OUT.updated = new Date().toISOString();
const keep = Object.keys(OUT.days).sort().slice(-30); OUT.days = Object.fromEntries(keep.map(d => [d, OUT.days[d]]));
writeJSON('data/sports/my_tickets.json', OUT);
const today = board && OUT.days[board.date]; console.log('my tickets', board && board.date, today ? today.tickets.map(t => `${t.name} ${(t.chancePaper * 100).toFixed(1)}%`).join(' | ') : 'none');
