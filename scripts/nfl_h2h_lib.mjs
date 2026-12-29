// NFL HEAD-TO-HEAD, the sums (v12.82, Dec 20, Fable builder, target T0 "other leagues"). Pure functions, no network: scripts/nfl_h2h.mjs
// feeds them the box-score file (scripts/nfl_box.mjs) and this week's games. Tested in scripts/selftest.mjs. Display only: no pick, no bet.
import { P } from './nfl_box.mjs';
export const r1 = v => Math.round(v * 10) / 10;
export const roleOf = pos => (pos === 'QB' ? 'QB' : pos === 'RB' || pos === 'FB' ? 'RB' : pos === 'TE' ? 'TE' : pos === 'WR' ? 'WR' : null);
// role when the roster has no position for him: from what he did in his last games
export const roleFrom = rows => { const s = k => rows.reduce((a, r) => a + r[k], 0); return s(P.att) >= 10 * rows.length ? 'QB' : s(P.car) > s(P.tgt) ? 'RB' : 'WR'; };
// the numbers shown for each role, and the target ladders ("X or more")
export const COLS = { QB: ['cmp', 'att', 'pyd', 'ptd', 'int', 'ryd'], RB: ['car', 'ryd', 'rec', 'cyd', 'scr', 'td'], WR: ['tgt', 'rec', 'cyd', 'td'], TE: ['tgt', 'rec', 'cyd', 'td'] };
export const LADDER = { QB: { pyd: [150, 175, 200, 225, 250, 275, 300], ptd: [1, 2, 3], cmp: [15, 18, 20, 22, 25], ryd: [10, 20, 30, 40] },
  RB: { ryd: [25, 40, 50, 60, 75, 100], car: [8, 10, 12, 15, 18, 20], rec: [1, 2, 3, 4, 5], scr: [40, 50, 60, 75, 100, 125], td: [1] },
  WR: { rec: [2, 3, 4, 5, 6, 7, 8], cyd: [20, 30, 40, 50, 60, 75, 100], td: [1] } }; LADDER.TE = LADDER.WR;
// Sort the file once: games newest first for every player (by athlete id) and every team (by team id). Pro Bowl "teams" (31 / 32) are left out.
export function indexBox(B) { const byP = new Map(), byT = new Map(), games = Object.entries(B.games || {}).map(([id, g]) => ({ id, ...g })).filter(g => !g.tm.some(t => t[0] === '31' || t[0] === '32')).sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : 0));
  for (const g of games) { for (const t of g.tm) { if (!byT.has(t[0])) byT.set(t[0], []); byT.get(t[0]).push(g); }
    for (const r of g.p) { if (!byP.has(r[P.id])) byP.set(r[P.id], []); byP.get(r[P.id]).push({ g, r }); } }
  return { games, byP, byT }; }
// one game of one player as a plain line for the app (only his role's numbers)
export function lineOf(e, role) { const { g, r } = e, me = g.tm[r[P.ti]], op = g.tm[1 - r[P.ti]], td = r[P.rtd] + r[P.ctd];
  const all = { cmp: r[P.cmp], att: r[P.att], pyd: r[P.pyd], ptd: r[P.ptd], int: r[P.int], car: r[P.car], ryd: r[P.ryd], tgt: r[P.tgt], rec: r[P.rec], cyd: r[P.cyd], scr: r[P.ryd] + r[P.cyd], td };
  const o = { d: g.d, tm: me[1], opp: op[1], ha: me[3] ? 'H' : 'A', res: (me[2] > op[2] ? 'W ' : me[2] < op[2] ? 'L ' : 'T ') + me[2] + '-' + op[2] }; for (const k of COLS[role]) o[k] = all[k]; return o; }
export const avgOf = (lines, role) => { if (!lines.length) return null; const o = { n: lines.length }; for (const k of COLS[role]) o[k] = r1(lines.reduce((a, x) => a + x[k], 0) / lines.length); return o; };
// "The targets he reached in most of them": per stat, the highest step he reached in all but one of the games (all of them when 3 or fewer).
export function targetsOf(lines, role) { const n = lines.length, out = []; if (n < 2) return out; const need = n >= 4 ? n - 1 : n;
  for (const [k, steps] of Object.entries(LADDER[role])) { let best = null; for (const t of steps) { const hit = lines.filter(x => x[k] >= t).length; if (hit >= need) best = { k, t, hit, of: n }; } if (best) out.push(best); }
  return out; }
// This season's defenses: yards a game each team gives up through the air and on the ground, with a rank (1 = gives up the most = easiest).
export function defenseRanks(games, season) { const T = new Map();
  for (const g of games) { if (g.s !== season || g.t !== 2) continue; for (let i = 0; i < 2; i++) { const id = g.tm[i][0], o = T.get(id) || { n: 0, pass: 0, rush: 0 }; o.n++;
    for (const r of g.p) if (r[P.ti] === 1 - i) { o.pass += r[P.pyd]; o.rush += r[P.ryd]; } T.set(id, o); } }
  const out = {}; for (const kind of ['pass', 'rush']) { const a = [...T.entries()].filter(([, o]) => o.n >= 3).map(([id, o]) => [id, o[kind] / o.n]).sort((x, y) => y[1] - x[1]);
    a.forEach(([id, v], i) => { (out[id] = out[id] || {})[kind] = { r: i + 1, of: a.length, avg: Math.round(v) }; }); }
  return out; }
export const rankWord = d => (d.r <= 4 ? 'one of the easiest' : d.r <= 8 ? 'easier than most' : d.r > d.of - 4 ? 'one of the toughest' : d.r > d.of - 8 ? 'tougher than most' : 'about average');

// ---------- MEASURED: which game conditions really moved players, on every past game in the file ----------
// For every regular-season game of a player with 4+ earlier games that season and a real job (QB 20+ passes a game, runner 8+ carries,
// catcher 4+ targets): his yards that day next to his own average BEFORE that day. Conditions are also only what was known before the
// game (the defense's yards allowed so far, the sportsbook line). Effect of a condition = players in it vs all players the same season.
// HOLDS = 3+ seasons, the same direction in every season, 2%+ overall. LEANS = all seasons but one. Else NOT CLEAR. Nothing is tuned.
export const M_ROLES = { QB: 'Quarterbacks (passing yards)', RB: 'Runners (rushing yards)', REC: 'Catchers (receiving yards)' };
export const M_CONDS = { easy: 'vs a defense that gives up a lot (8 easiest)', tough: 'vs a defense that gives up little (8 toughest)', fav: 'his team is a big favorite (7+ points)', dog: 'his team is a big underdog (7+ points)',
  home: 'at home', high: 'high-scoring game expected (total 47.5+)', low: 'low-scoring game expected (total 40.5 or less)' };
export function measure(games, minN = 40) { const acc = {}, add = (role, cond, s, a, b) => { const o = ((acc[role] = acc[role] || {})[cond] = acc[role][cond] || {}); const x = (o[s] = o[s] || { a: 0, b: 0, n: 0 }); x.a += a; x.b += b; x.n++; };
  const bySeason = new Map(); for (const g of [...games].reverse()) if (g.t === 2) { if (!bySeason.has(g.s)) bySeason.set(g.s, []); bySeason.get(g.s).push(g); } // oldest first
  for (const [s, gs] of bySeason) { const D = new Map(), PL = new Map();
    for (const g of gs) { const ranks = {}; for (const kind of ['pass', 'rush']) { const a = [...D.entries()].filter(([, o]) => o.n >= 4).map(([id, o]) => [id, o[kind] / o.n]).sort((x, y) => y[1] - x[1]); if (a.length >= 24) a.forEach(([id], i) => { (ranks[id] = ranks[id] || {})[kind] = i < 8 ? 'easy' : i >= a.length - 8 ? 'tough' : 'mid'; }); }
      for (const r of g.p) { const me = g.tm[r[P.ti]], op = g.tm[1 - r[P.ti]], pr = PL.get(r[P.id]);
        if (pr && pr.n >= 4) { const role = pr.att / pr.n >= 20 ? 'QB' : pr.car / pr.n >= 8 ? 'RB' : pr.tgt / pr.n >= 4 ? 'REC' : null;
          if (role) { const key = role === 'QB' ? 'pyd' : role === 'RB' ? 'ryd' : 'cyd', a = r[P[key]], b = pr[key] / pr.n;
            add(role, 'all', s, a, b); const rk = ranks[op[0]] && ranks[op[0]][role === 'RB' ? 'rush' : 'pass']; if (rk) { add(role, 'allDef', s, a, b); if (rk !== 'mid') add(role, rk, s, a, b); }
            add(role, me[3] ? 'home' : 'away', s, a, b);
            if (g.ln && g.ln[0] != null) { const sp = me[3] ? g.ln[0] : -g.ln[0]; add(role, 'allSpr', s, a, b); if (sp <= -7) add(role, 'fav', s, a, b); else if (sp >= 7) add(role, 'dog', s, a, b); }
            if (g.ln && g.ln[1] != null) { add(role, 'allTot', s, a, b); if (g.ln[1] >= 47.5) add(role, 'high', s, a, b); else if (g.ln[1] <= 40.5) add(role, 'low', s, a, b); } } } }
      for (let i = 0; i < 2; i++) { const o = D.get(g.tm[i][0]) || { n: 0, pass: 0, rush: 0 }; o.n++; for (const r of g.p) if (r[P.ti] === 1 - i) { o.pass += r[P.pyd]; o.rush += r[P.ryd]; } D.set(g.tm[i][0], o); }
      for (const r of g.p) { const o = PL.get(r[P.id]) || { n: 0, att: 0, car: 0, tgt: 0, pyd: 0, ryd: 0, cyd: 0 }; o.n++; o.att += r[P.att]; o.car += r[P.car]; o.tgt += r[P.tgt]; o.pyd += r[P.pyd]; o.ryd += r[P.ryd]; o.cyd += r[P.cyd]; PL.set(r[P.id], o); } } }
  const BASE = { easy: 'allDef', tough: 'allDef', fav: 'allSpr', dog: 'allSpr', home: 'all', high: 'allTot', low: 'allTot' }, rows = [];
  for (const role of Object.keys(M_ROLES)) for (const cond of Object.keys(M_CONDS)) { const C = (acc[role] || {})[cond] || {}, A = (acc[role] || {})[BASE[cond]] || {}; let ta = 0, tb = 0, tn = 0, ba = 0, bb = 0; const per = [];
    for (const s of Object.keys(C).sort()) { const x = C[s], y = A[s]; if (!y || x.n < minN || !(x.b > 0) || !(y.b > 0)) continue; per.push([+s, r1(100 * ((x.a / x.b) / (y.a / y.b) - 1)), x.n]); ta += x.a; tb += x.b; tn += x.n; ba += y.a; bb += y.b; }
    if (!per.length) continue; const pct = r1(100 * ((ta / tb) / (ba / bb) - 1)), same = per.filter(p => Math.sign(p[1]) === Math.sign(pct) && p[1] !== 0).length;
    rows.push({ role, cond, pct, n: tn, seasons: per, verdict: verdictOf(per.length, same, pct) }); }
  return rows; }
export const verdictOf = (seasons, same, pct) => (seasons >= 3 && Math.abs(pct) >= 2 && same === seasons ? 'holds' : seasons >= 3 && Math.abs(pct) >= 2 && same === seasons - 1 ? 'leans' : 'no');
export const measuredFor = (rows, role, cond) => (rows || []).find(x => x.role === (role === 'QB' ? 'QB' : role === 'RB' ? 'RB' : 'REC') && x.cond === cond) || null;
// The week after (season type, week): regular season 1-18 (type 2), then the playoffs (type 3: rounds 1, 2, 3, then 5 = Super Bowl;
// 4 is the Pro Bowl). null = nothing to roll to (pre-season, off-season, after the Super Bowl): ESPN's own scoreboard decides then.
export const nextWeek = (stype, week) => (stype === 2 ? (week >= 1 && week < 18 ? [2, week + 1] : week === 18 ? [3, 1] : null) : stype === 3 ? (week >= 1 && week < 3 ? [3, week + 1] : week === 3 ? [3, 5] : null) : null);
