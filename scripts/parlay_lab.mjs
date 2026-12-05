// PARLAY LAB (v10.11, Dec 4, Salim): tries THOUSANDS of ticket-building rules on paper to find what actually wins,
// because Salim's big-ticket method (20 legs) keeps losing. No money anywhere.
// Data: every NBA player box score this season (data/sports/tracker/games.json, free ESPN data).
// For each game day, legs are built ONLY from games before that day (no peeking): for each regular player and stat, the
// highest line hit in 8/10 (Safest), 6/10 (Safe) or 5/10 (Elevated) of his last 10 games, with the board's own cushions
// (Safest <= 80% of the 10-game average and <= 65% of the season average, 60% for points; Safe <= 90% / 85%).
// Then each RULE builds that day's ticket(s): how many legs, which tier, which stats, how much cushion, starters only or not,
// minimum minutes, how many legs per game. A leg whose player didn't play is removed (FanDuel voids it).
// HONESTY: (1) with this many rules some will look great by luck, so rules are picked on the FIRST half of the days and
// judged on the SECOND half; only rules good in both count. (2) The top rules are FROZEN with a date and then tracked only on
// days after that (forward test) - that is the real proof. (3) No odds data yet: a 2-leg ticket wins often but pays little.
// Output: data/sports/parlay_lab.json. Run: node scripts/parlay_lab.mjs (daily in the sports robot, ~10-30 s).
import { readJSON, writeJSON } from './lib.mjs';

const OUT = 'data/sports/parlay_lab.json';
const rows = (readJSON('data/sports/tracker/games.json', { rows: [] }).rows || []);
const STATS = { points: r => r.pts, rebounds: r => r.reb, assists: r => r.ast, threes: r => r.tpm, PRA: r => r.pts + r.reb + r.ast,
  'pts+reb': r => r.pts + r.reb, 'pts+ast': r => r.pts + r.ast, 'reb+ast': r => r.reb + r.ast };
const MIN = { points: 8, rebounds: 4, assists: 3, threes: 1, PRA: 15, 'pts+reb': 12, 'pts+ast': 12, 'reb+ast': 6 };
const COMBO = new Set(['PRA', 'pts+reb', 'pts+ast', 'reb+ast']);

// ---- 1. legs per day, from earlier games only ----
const byP = new Map(); for (const r of rows) { if (!byP.has(r.p)) byP.set(r.p, []); byP.get(r.p).push(r); }
const legsByDay = new Map();
const best = (v, bar) => { const v5 = v.slice(0, 5); let b = null; for (let t = 1; t <= Math.max(...v); t++) { if (v.filter(x => x >= t).length / v.length >= bar && v5.filter(x => x >= t).length / v5.length >= bar) b = t; } return b; };
for (const [p, gs] of byP) { gs.sort((a, b) => a.d < b.d ? -1 : 1);
  for (let i = 0; i < gs.length; i++) { const today = gs[i]; const prev = gs.slice(0, i).filter(g => !g.dnp).reverse(); if (prev.length < 10) continue;
    const last10 = prev.slice(0, 10), minAvg = last10.reduce((s, g) => s + (g.min || 0), 0) / 10; if (minAvg < 20) continue; // regular rotation players only
    const starter = last10.filter(g => g.st).length >= 7;
    for (const [stat, f] of Object.entries(STATS)) { const v = last10.map(f), avg10 = v.reduce((s, x) => s + x, 0) / 10; if (avg10 < MIN[stat] * 1.2) continue;
      const seasonAvg = prev.map(f).reduce((s, x) => s + x, 0) / prev.length;
      for (const [tier, bar, c10, cs] of [['solid', 0.8, 0.8, /^(points|pts\+ast)$/.test(stat) ? 0.6 : 0.65], ['safe', 0.6, 0.9, 0.85], ['elevated', 0.5, null, null]]) {
        let t = best(v, bar); if (t == null || t < MIN[stat]) continue;
        if (c10) t = Math.min(t, Math.floor(avg10 * c10), Math.floor(seasonAvg * cs)); if (t < MIN[stat]) continue;
        const leg = { d: today.d, g: today.g, p, stat, tier, line: t, ratio: t / seasonAvg, r10: v.filter(x => x >= t).length / 10, starter, minAvg,
          res: today.dnp ? 'void' : f(today) >= t ? 'hit' : 'miss', combo: COMBO.has(stat) };
        if (!legsByDay.has(today.d)) legsByDay.set(today.d, []); legsByDay.get(today.d).push(leg); } } } }
const days = [...legsByDay.keys()].sort().filter(d => new Set(legsByDay.get(d).map(l => l.g)).size >= 2);

// ---- 2. the rules (every combination of these knobs) ----
const KNOBS = { n: [2, 3, 4, 5, 6, 8, 10, 12, 15, 20], tier: ['solid', 'safe', 'elevated', 'solid+safe'], cushion: [0.5, 0.6, 0.7, 9], minMin: [0, 30],
  starters: [false, true], stats: ['all', 'singles', 'points', 'rebounds', 'assists', 'threes', 'combos'], perGame: [1, 2, 99], sort: ['cushion', 'r10'], tickets: [1, 3] };
const rules = []; (function gen(i, cur) { const ks = Object.keys(KNOBS); if (i === ks.length) { rules.push({ ...cur }); return; } for (const v of KNOBS[ks[i]]) gen(i + 1, { ...cur, [ks[i]]: v }); })(0, {});
const ruleId = r => `n${r.n}-${r.tier}-c${r.cushion}-m${r.minMin}-${r.starters ? 'st' : 'all'}-${r.stats}-g${r.perGame}-${r.sort}-t${r.tickets}`;
const okStat = (r, l) => r.stats === 'all' || (r.stats === 'singles' ? !l.combo : r.stats === 'combos' ? l.combo : l.stat === r.stats);

const poolCache = new Map();
function ticketsFor(r, legs) { // build up to r.tickets disjoint tickets of r.n legs
  const ck = `${legs[0].d}|${r.tier}|${r.cushion}|${r.minMin}|${r.starters}|${r.stats}|${r.sort}`; let pool = poolCache.get(ck);
  if (!pool) { pool = legs.filter(l => (r.tier === 'solid+safe' ? l.tier !== 'elevated' : l.tier === r.tier) && l.ratio <= r.cushion && l.minAvg >= r.minMin && (!r.starters || l.starter) && okStat(r, l));
  pool.sort(r.sort === 'cushion' ? (a, b) => a.ratio - b.ratio || b.r10 - a.r10 : (a, b) => b.r10 - a.r10 || a.ratio - b.ratio); poolCache.set(ck, pool); }
  const usedP = new Set(), out = [];
  for (let k = 0; k < r.tickets; k++) { const t = [], perG = new Map();
    for (const l of pool) { if (t.length >= r.n) break; if (usedP.has(l.p)) continue; if ((perG.get(l.g) || 0) >= r.perGame) continue; t.push(l); usedP.add(l.p); perG.set(l.g, (perG.get(l.g) || 0) + 1); }
    if (t.length < r.n) break; out.push(t); }
  return out; }
const gradeT = t => { const live = t.filter(l => l.res !== 'void'); return live.length < 2 ? 'void' : live.every(l => l.res === 'hit') ? 'won' : 'lost'; };

function score(r, ds) { let tk = 0, won = 0, dayN = 0, dayWin = 0;
  for (const d of ds) { const T = ticketsFor(r, legsByDay.get(d)); if (!T.length) continue; dayN++; let w = 0; for (const t of T) { const g = gradeT(t); if (g === 'void') continue; tk++; if (g === 'won') { won++; w++; } } if (w) dayWin++; }
  return { days: dayN, tickets: tk, won, winRate: tk ? won / tk : 0, dayWinRate: dayN ? dayWin / dayN : 0 }; }

// ---- 3. score every rule: discovery half, check half, all days ----
const half = Math.floor(days.length / 2), A = days.slice(0, half), B = days.slice(half);
const minDays = Math.max(4, Math.floor(half * 0.6));
const scored = [];
for (const r of rules) { const a = score(r, A); if (a.days < minDays) continue; const b = score(r, B); if (b.days < Math.max(3, Math.floor(B.length * 0.6))) continue;
  scored.push({ id: ruleId(r), rule: r, first: a, second: b, all: score(r, days) }); }
const pct = x => Math.round(x * 100);
const short = s => ({ id: s.id, rule: s.rule, firstHalf: { days: s.first.days, dayWin: pct(s.first.dayWinRate), ticketWin: pct(s.first.winRate) }, secondHalf: { days: s.second.days, dayWin: pct(s.second.dayWinRate), ticketWin: pct(s.second.winRate) }, all: { days: s.all.days, tickets: s.all.tickets, won: s.all.won, dayWin: pct(s.all.dayWinRate), ticketWin: pct(s.all.winRate) } });
// Salim's goal: at least 1 winning ticket a day. Rank per ticket size by the WORSE of the two halves (luck check).
const bySize = {}; for (const n of KNOBS.n) { const s = scored.filter(x => x.rule.n === n).sort((x, y) => Math.min(y.first.dayWinRate, y.second.dayWinRate) - Math.min(x.first.dayWinRate, x.second.dayWinRate) || y.all.winRate - x.all.winRate);
  bySize[n] = { rulesTested: s.length, best: s.slice(0, 3).map(short), salimLike: s.filter(x => x.rule.stats === 'all' && x.rule.cushion === 9 && x.rule.perGame === 99 && x.rule.minMin === 0 && !x.rule.starters).sort((x, y) => y.all.dayWinRate - x.all.dayWinRate).slice(0, 1).map(short) }; }

// ---- 4. forward test: freeze the top rules once, then grade them only on later days ----
const prev = readJSON(OUT, {});
let frozen = prev.frozen || null;
if (!frozen) { const pick = []; for (const n of [3, 4, 5, 6, 8]) pick.push(...(bySize[n]?.best || []).slice(0, 2).map(x => x.id)); frozen = { on: days.at(-1), rules: pick }; }
const byId = new Map(scored.map(s => [s.id, s.rule])); for (const r of rules) byId.set(ruleId(r), r);
const fwdDays = days.filter(d => d > frozen.on);
const forward = frozen.rules.map(id => { const r = byId.get(id); const s = r ? score(r, fwdDays) : null; return { id, days: s ? s.days : 0, tickets: s ? s.tickets : 0, won: s ? s.won : 0, dayWin: s ? pct(s.dayWinRate) : null }; });
// Today's paper tickets from the frozen rules can't be built here (today's games aren't played yet); the board's
// parlays.mjs builds tickets from the published board. This file reports which RULES to use.

const legRate = t => { const L = days.flatMap(d => legsByDay.get(d)).filter(l => l.tier === t && l.res !== 'void'); return L.length ? +(L.filter(l => l.res === 'hit').length / L.length).toFixed(3) : null; };
const res = { updated: new Date().toISOString(), note: 'Paper only. Rules picked on the first half of the days and checked on the second half; frozen rules are then tracked forward. No odds yet, so short tickets win more but pay less.',
  days: { from: days[0], to: days.at(-1), count: days.length, firstHalf: [A[0], A.at(-1)], secondHalf: [B[0], B.at(-1)] }, rulesTried: rules.length, rulesScored: scored.length,
  legHitRate: { Safest: legRate('solid'), Safe: legRate('safe'), Elevated: legRate('elevated') }, bySize, frozen, forward };
writeJSON(OUT, res);
console.log(`parlay lab: ${rules.length} rules x ${days.length} days (${days[0]} to ${days.at(-1)}), leg hit rates ${JSON.stringify(res.legHitRate)}`);
for (const n of KNOBS.n) { const b = bySize[n].best[0], s = bySize[n].salimLike[0]; if (b) console.log(`${String(n).padStart(2)} legs: best ${b.id} -> days with a win ${b.firstHalf.dayWin}% / ${b.secondHalf.dayWin}% (1st/2nd half), tickets won ${b.all.won}/${b.all.tickets}${s ? ` | plain ${s.all.won}/${s.all.tickets} tickets, win days ${s.all.dayWin}%` : ''}`); }
console.log('forward (frozen on ' + frozen.on + '):', forward.map(f => `${f.id}: ${f.won}/${f.tickets}`).join(' | ') || 'starts tomorrow');
