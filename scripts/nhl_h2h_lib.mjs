// NHL HEAD-TO-HEAD, the sums (v12.83, Dec 20, Fable builder, target T0 "other leagues"). Pure functions, no network: scripts/nhl_h2h.mjs
// feeds them the box-score files (scripts/nhl_box.mjs) and tonight's games. Tested in scripts/selftest.mjs. Display only: no pick, no bet.
import { P, G } from './nhl_box.mjs';
import { verdictOf } from './nfl_h2h_lib.mjs';
export { verdictOf };
export const r1 = v => Math.round(v * 10) / 10;
// the numbers shown for each role (F forward, D defenseman, G goalie), and the target ladders ("X or more")
export const COLS = { F: ['toi', 'g', 'a', 'pts', 's'], D: ['toi', 'g', 'a', 'pts', 's', 'bs'], G: ['sa', 'sv', 'ga'] };
export const LADDER = { F: { s: [1, 2, 3, 4, 5], pts: [1, 2], g: [1], a: [1] }, D: { s: [1, 2, 3, 4], pts: [1], bs: [1, 2, 3], a: [1] }, G: { sv: [18, 20, 22, 25, 28, 30, 35] } };
export const START = 50 * 60; // a goalie "started" when he played 50+ minutes
// Sort the files once: games newest first for every skater, every goalie (by athlete id) and every team (by team id).
export function indexBox(B) { const byP = new Map(), byG = new Map(), byT = new Map(), games = Object.entries(B.games || {}).map(([id, g]) => ({ id, ...g })).sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : 0));
  const put = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); };
  for (const g of games) { for (const t of g.tm) put(byT, t[0], g); for (const r of g.p) put(byP, r[P.id], { g, r }); for (const r of g.g) put(byG, r[G.id], { g, r }); }
  return { games, byP, byG, byT }; }
// one game of one player as a plain line for the app (only his role's numbers)
// A team keeps its id when its short name changes (Utah was "UTAH" in 2024-25, "UTA" since): 'ab' (team id -> today's short name, abbrMap)
// makes old games carry today's name, so the app shows one name and "he was on a different team" is never said about the same team.
export function abbrMap(games) { const m = new Map(); for (const g of games) for (const t of g.tm) if (!m.has(t[0])) m.set(t[0], t[1]); return m; } // games newest first
export function lineOf(e, role, ab) { const { g, r } = e, me = g.tm[r[0]], op = g.tm[1 - r[0]], nm = t => (ab && ab.get(t[0])) || t[1];
  const o = { d: g.d, tm: nm(me), opp: nm(op), ha: me[3] ? 'H' : 'A', res: (me[2] > op[2] ? 'W ' : 'L ') + me[2] + '-' + op[2] };
  if (role === 'G') { o.sa = r[G.sa]; o.sv = r[G.sv]; o.ga = r[G.ga]; o.toi = Math.round(r[G.toi] / 60); }
  else { o.toi = r1(r[P.toi] / 60); o.g = r[P.g]; o.a = r[P.a]; o.pts = r[P.g] + r[P.a]; o.s = r[P.s]; o.pp = r1(r[P.pp] / 60); if (role === 'D') o.bs = r[P.bs]; }
  return o; }
export const avgOf = (lines, role) => { if (!lines.length) return null; const o = { n: lines.length }; for (const k of COLS[role]) o[k] = r1(lines.reduce((a, x) => a + x[k], 0) / lines.length); return o; };
// "The targets he reached in most of them": per stat, the highest step he reached in all but one of the games (all of them when 3 or fewer).
export function targetsOf(lines, role) { const n = lines.length, out = []; if (n < 2) return out; const need = n >= 4 ? n - 1 : n;
  for (const [k, steps] of Object.entries(LADDER[role])) { let best = null; for (const t of steps) { const hit = lines.filter(x => x[k] >= t).length; if (hit >= need) best = { k, t, hit, of: n }; } if (best) out.push(best); }
  return out; }
// This season's teams: shots on goal allowed a game (sa, rank 1 = allows the most = easiest for shooters), shots taken a game (sf, rank 1 =
// shoots the most = busiest night for the goalie) and goals allowed a game (ga, rank 1 = allows the most).
const shotsOf = (g, i) => g.p.reduce((a, r) => a + (r[P.ti] === i ? r[P.s] : 0), 0);
export function teamRanks(games, season) { const T = new Map();
  for (const g of games) { if (g.s !== season || g.t !== 2) continue; for (let i = 0; i < 2; i++) { const id = g.tm[i][0], o = T.get(id) || { n: 0, sa: 0, sf: 0, ga: 0 }; o.n++; o.sa += shotsOf(g, 1 - i); o.sf += shotsOf(g, i); o.ga += g.tm[1 - i][2]; T.set(id, o); } }
  const out = {}; for (const kind of ['sa', 'sf', 'ga']) { const a = [...T.entries()].filter(([, o]) => o.n >= 5).map(([id, o]) => [id, o[kind] / o.n]).sort((x, y) => y[1] - x[1]);
    a.forEach(([id, v], i) => { (out[id] = out[id] || {})[kind] = { r: i + 1, of: a.length, avg: r1(v) }; }); }
  return out; }
export const rankWord = d => (d.r <= 4 ? 'one of the most' : d.r <= 8 ? 'more than most' : d.r > d.of - 4 ? 'one of the fewest' : d.r > d.of - 8 ? 'fewer than most' : 'about average');
export const dayBefore = d => new Date(Date.parse(d + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10);
// big favorite / underdog from the home money line: about -200 or shorter on his side
export const sideOf = (ml, home) => (ml == null ? null : (home ? ml <= -200 : ml >= 165) ? 'fav' : (home ? ml >= 165 : ml <= -200) ? 'dog' : 'mid');

// ---------- MEASURED: which game conditions really moved players, on every past game on file ----------
// For every regular-season game of a player with a real job (forward 12+ minutes a game, defenseman 16+, each with 10+ earlier games
// that season; goalie who starts, with 5+ earlier starts): his number that day next to his own average BEFORE that day. Conditions are
// also only what was known before the game (the opponent's shots so far, the sportsbook line, who played the night before).
// Effect of a condition = players in it vs all players the same season. HOLDS = 3+ seasons, the same direction in every season, 2%+
// overall. LEANS = all seasons but one. Else NOT CLEAR. Nothing is tuned: the rule is the NFL one (scripts/nfl_h2h_lib.mjs verdictOf).
export const M_ROLES = { F: 'Forwards · shots on goal', FP: 'Forwards · points (goals + assists)', D: 'Defensemen · shots on goal', G: 'Goalies · saves' };
export const M_CONDS = { easy: 'vs a team that allows a lot of shots (8 most)', tough: 'vs a team that allows few shots (8 fewest)', busy: 'vs a team that shoots a lot (8 most)', quiet: 'vs a team that shoots little (8 fewest)',
  home: 'at home', b2b: 'his team also played the night before', oppb2b: 'the opponent played the night before', fav: 'his team is a big favorite (about -200 or more)', dog: 'his team is a big underdog (about +165 or more)',
  high: 'high-scoring game expected (total 6.5+)', low: 'low-scoring game expected (total 5.5 or less)' };
export function measure(games, minN = 40) { const acc = {}, add = (role, cond, s, a, b) => { const o = ((acc[role] = acc[role] || {})[cond] = acc[role][cond] || {}); const x = (o[s] = o[s] || { a: 0, b: 0, n: 0 }); x.a += a; x.b += b; x.n++; };
  const bySeason = new Map(); for (const g of [...games].reverse()) if (g.t === 2) { if (!bySeason.has(g.s)) bySeason.set(g.s, []); bySeason.get(g.s).push(g); } // oldest first
  for (const [s, gs] of bySeason) { const D = new Map(), PL = new Map(), GL = new Map(), last = new Map();
    for (const g of gs) { const ranks = {}; for (const kind of ['sa', 'sf']) { const a = [...D.entries()].filter(([, o]) => o.n >= 8).map(([id, o]) => [id, o[kind] / o.n]).sort((x, y) => y[1] - x[1]); if (a.length >= 24) a.forEach(([id], i) => { (ranks[id] = ranks[id] || {})[kind] = i < 8 ? 'top' : i >= a.length - 8 ? 'bot' : 'mid'; }); }
      const yest = dayBefore(g.d), b2b = [last.get(g.tm[0][0]) === yest, last.get(g.tm[1][0]) === yest];
      const conds = (role, ti, a, b) => { const me = g.tm[ti], op = g.tm[1 - ti]; add(role, 'all', s, a, b); add(role, me[3] ? 'home' : 'away', s, a, b); if (b2b[ti]) add(role, 'b2b', s, a, b); if (b2b[1 - ti]) add(role, 'oppb2b', s, a, b);
        const rk = ranks[op[0]] && ranks[op[0]][role === 'G' ? 'sf' : 'sa']; if (rk) { add(role, 'allDef', s, a, b); if (rk !== 'mid') add(role, role === 'G' ? (rk === 'top' ? 'busy' : 'quiet') : rk === 'top' ? 'easy' : 'tough', s, a, b); }
        if (g.ln && g.ln[0] != null) { const sd = sideOf(g.ln[0], !!me[3]); add(role, 'allSpr', s, a, b); if (sd !== 'mid') add(role, sd, s, a, b); }
        if (g.ln && g.ln[1] != null) { add(role, 'allTot', s, a, b); if (g.ln[1] >= 6.5) add(role, 'high', s, a, b); else if (g.ln[1] <= 5.5) add(role, 'low', s, a, b); } };
      for (const r of g.p) { const pr = PL.get(r[P.id]); if (pr && pr.n >= 10 && pr.toi / pr.n >= (r[P.d] ? 16 : 12) * 60) { if (pr.s > 0) conds(r[P.d] ? 'D' : 'F', r[P.ti], r[P.s], pr.s / pr.n); if (!r[P.d] && pr.pts > 0) conds('FP', r[P.ti], r[P.g] + r[P.a], pr.pts / pr.n); } }
      for (const r of g.g) { const pr = GL.get(r[G.id]); if (r[G.toi] >= START && pr && pr.n >= 5) conds('G', r[G.ti], r[G.sv], pr.sv / pr.n); }
      for (let i = 0; i < 2; i++) { const o = D.get(g.tm[i][0]) || { n: 0, sa: 0, sf: 0 }; o.n++; o.sa += shotsOf(g, 1 - i); o.sf += shotsOf(g, i); D.set(g.tm[i][0], o); last.set(g.tm[i][0], g.d); }
      for (const r of g.p) { const o = PL.get(r[P.id]) || { n: 0, toi: 0, s: 0, pts: 0 }; o.n++; o.toi += r[P.toi]; o.s += r[P.s]; o.pts += r[P.g] + r[P.a]; PL.set(r[P.id], o); }
      for (const r of g.g) if (r[G.toi] >= START) { const o = GL.get(r[G.id]) || { n: 0, sv: 0 }; o.n++; o.sv += r[G.sv]; GL.set(r[G.id], o); } } }
  const BASE = { easy: 'allDef', tough: 'allDef', busy: 'allDef', quiet: 'allDef', fav: 'allSpr', dog: 'allSpr', home: 'all', b2b: 'all', oppb2b: 'all', high: 'allTot', low: 'allTot' }, rows = [];
  for (const role of Object.keys(M_ROLES)) for (const cond of Object.keys(M_CONDS)) { const C = (acc[role] || {})[cond] || {}, A = (acc[role] || {})[BASE[cond]] || {}; let ta = 0, tb = 0, tn = 0, ba = 0, bb = 0; const per = [];
    for (const s of Object.keys(C).sort()) { const x = C[s], y = A[s]; if (!y || x.n < minN || !(x.b > 0) || !(y.b > 0)) continue; per.push([+s, r1(100 * ((x.a / x.b) / (y.a / y.b) - 1)), x.n]); ta += x.a; tb += x.b; tn += x.n; ba += y.a; bb += y.b; }
    if (!per.length) continue; const pct = r1(100 * ((ta / tb) / (ba / bb) - 1)), same = per.filter(p => Math.sign(p[1]) === Math.sign(pct) && p[1] !== 0).length;
    rows.push({ role, cond, pct, n: tn, seasons: per, verdict: verdictOf(per.length, same, pct) }); }
  return rows; }
export const measuredFor = (rows, role, cond) => (rows || []).find(x => x.role === role && x.cond === cond) || null;
