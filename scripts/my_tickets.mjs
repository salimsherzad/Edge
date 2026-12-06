// SALIM'S TICKETS (Dec 6, Salim: "build tickets for me, 6 to 15 legs, safe and elevated"; "elevated around 10 to 15 legs,
// the safest around 7-8"). Built from today's published NBA board (data/sports/NBA.json), paper-tracked, NO money.
//  - SAFEST tickets: 6, 7 and 8 legs, Safest picks only, strongest first, spread over games (max 2 legs per game).
//  - ELEVATED tickets: 10, 12 and 15 legs: a Safest base plus Safe and Elevated picks for a bigger payout.
// One leg per player per ticket. Each ticket shows its chance on paper (our leg chances multiplied) and a "real-record" chance
// that uses each tier's actual hit rate from our graded results, so the number isn't flattering.
// Rebuilt on every run until the day's first game starts (late scratches drop out of the board, then out of the tickets);
// after that the day is locked and graded leg by leg from data/sports/results.json (a DNP leg is removed, like FanDuel).
// Output: data/sports/my_tickets.json (shown in the app's Sports tab). Run: node scripts/my_tickets.mjs
import { readJSON, writeJSON } from './lib.mjs';

const board = readJSON('data/sports/NBA.json', null);
const results = readJSON('data/sports/results.json', { picks: [] });
const grades = new Map(results.picks.map(p => [p.key, p]));
const OUT = readJSON('data/sports/my_tickets.json', null) || { days: {} };
const PLAN = [
  { type: 'Safest', n: 6, mix: { solid: 6 } }, { type: 'Safest', n: 7, mix: { solid: 7 } }, { type: 'Safest', n: 8, mix: { solid: 8 } },
  { type: 'Elevated', n: 10, mix: { solid: 6, safe: 3, elevated: 1 } }, { type: 'Elevated', n: 12, mix: { solid: 6, safe: 4, elevated: 2 } },
  { type: 'Elevated', n: 15, mix: { solid: 7, safe: 5, elevated: 3 } }];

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
    tickets.push({ type: P.type, n: P.n, name: `${P.type} ${P.n}-leg`, legs: legs.map(({ gameId, ...l }) => l), chancePaper: +paper.toFixed(4), chanceRecord: +rec.toFixed(4), games: new Set(legs.map(l => l.game)).size });
  }
  return tickets;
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
for (const D of Object.values(OUT.days)) for (const t of D.tickets || []) grade(t);
const done = Object.values(OUT.days).flatMap(D => D.tickets || []).filter(t => t.result !== 'pending');
const rec = {}; for (const t of done) { const r = (rec[t.name] ||= { tickets: 0, won: 0, missedPerLoss: 0 }); r.tickets++; if (t.result === 'won') r.won++; else r.missedPerLoss += t.miss; }
for (const r of Object.values(rec)) r.missedPerLoss = r.tickets - r.won ? +(r.missedPerLoss / (r.tickets - r.won)).toFixed(1) : 0;
OUT.note = 'Paper only. Safest 6-8 legs and Elevated 10-15 legs, built from the published NBA board (Salim, Dec 6).';
OUT.realLegRates = Object.fromEntries(Object.entries(real).map(([k, v]) => [k, v == null ? null : +v.toFixed(3)]));
OUT.record = rec; OUT.updated = new Date().toISOString();
const keep = Object.keys(OUT.days).sort().slice(-30); OUT.days = Object.fromEntries(keep.map(d => [d, OUT.days[d]]));
writeJSON('data/sports/my_tickets.json', OUT);
const today = board && OUT.days[board.date]; console.log('my tickets', board && board.date, today ? today.tickets.map(t => `${t.name} ${(t.chancePaper * 100).toFixed(1)}%`).join(' | ') : 'none');
