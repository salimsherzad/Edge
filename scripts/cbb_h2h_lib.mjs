// COLLEGE BASKETBALL HEAD-TO-HEAD, the sums (v13.02, Dec 23, Fable builder, target T0 "other leagues"). Pure functions, no network:
// scripts/cbb_h2h.mjs feeds them the box-score files (scripts/cbb_box.mjs) and today's games. Tested in scripts/selftest.mjs. Display only.
import { P } from './cbb_box.mjs';
export const r1 = v => Math.round(v * 10) / 10;
export const COLS = ['min', 'pts', 'reb', 'ast', 'tpm'];
// target ladders ("X or more")
export const LADDER = { pts: [4, 6, 8, 10, 12, 15, 18, 20, 25, 30], reb: [2, 3, 4, 5, 6, 8, 10, 12], ast: [1, 2, 3, 4, 5, 6, 8], tpm: [1, 2, 3, 4] };
// Sort the files once: games newest first for every player (by athlete id) and every team (by team id).
export function indexBox(B) { const byP = new Map(), byT = new Map(), games = Object.entries(B.games || {}).map(([id, g]) => ({ id, ...g })).sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : 0));
  const put = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); };
  for (const g of games) { for (const t of g.tm) put(byT, t[0], g); for (const r of g.p) put(byP, r[P.id], { g, r }); }
  return { games, byP, byT }; }
// team id -> today's short name (newest game on file wins), so an old game never shows an old name
export function abbrMap(games) { const m = new Map(); for (const g of games) for (const t of g.tm) if (!m.has(t[0])) m.set(t[0], t[1]); return m; }
// one game of one player as a plain line for the app; ha: H home, A away, N neutral court; st: 1 = he started
export function lineOf(e, ab) { const { g, r } = e, me = g.tm[r[P.ti]], op = g.tm[1 - r[P.ti]], nm = t => (ab && ab.get(t[0])) || t[1];
  return { d: g.d, tm: nm(me), opp: nm(op), ha: g.n ? 'N' : me[3] ? 'H' : 'A', res: (me[2] > op[2] ? 'W ' : 'L ') + me[2] + '-' + op[2], st: r[P.st], min: r[P.min], pts: r[P.pts], reb: r[P.reb], ast: r[P.ast], tpm: r[P.tpm] }; }
export const avgOf = lines => { if (!lines.length) return null; const o = { n: lines.length, st: lines.filter(x => x.st).length }; for (const k of COLS) o[k] = r1(lines.reduce((a, x) => a + x[k], 0) / lines.length); return o; };
// "The targets he reached in most of them": per stat, the highest step he reached in all but one of the games (all of them when 3 or fewer).
export function targetsOf(lines) { const n = lines.length, out = []; if (n < 2) return out; const need = n >= 4 ? n - 1 : n;
  for (const [k, steps] of Object.entries(LADDER)) { let best = null; for (const t of steps) { const hit = lines.filter(x => x[k] >= t).length; if (hit >= need) best = { k, t, hit, of: n }; } if (best) out.push(best); }
  return out; }
// his main job from his season line: the number that stands out most next to an ordinary regular (12 points, 6 rebounds, 3.5 assists)
export function roleOf(a) { if (!a) return null; const s = [['PTS', a.pts / 12], ['REB', a.reb / 6], ['AST', a.ast / 3.5]].sort((x, y) => y[1] - x[1]); return s[0][1] > 0 ? s[0][0] : null; }
export const dayBefore = d => new Date(Date.parse(d + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10);
export const daysBetween = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
// What a team allows and scores a game this season, from its games on file: { n, pa: points allowed, pf: points scored, ra: rebounds allowed, t3a: threes allowed }
export function teamLine(games, id, season) { let n = 0, pa = 0, pf = 0, ra = 0, t3 = 0;
  for (const g of games) { if (g.s !== season) continue; const i = g.tm.findIndex(t => t[0] === id); if (i < 0) continue; n++; pf += g.tm[i][2]; pa += g.tm[1 - i][2]; for (const r of g.p) if (r[P.ti] === 1 - i) { ra += r[P.reb]; t3 += r[P.tpm]; } }
  return n ? { n, pa: r1(pa / n), pf: r1(pf / n), ra: r1(ra / n), t3a: r1(t3 / n) } : null; }
// the average team-game of the season in the files: { n: team-games, pts, reb, t3 }
export function fileAvg(games, season) { let n = 0, pts = 0, reb = 0, t3 = 0; for (const g of games) { if (g.s !== season) continue; for (let i = 0; i < 2; i++) { n++; pts += g.tm[i][2]; for (const r of g.p) if (r[P.ti] === i) { reb += r[P.reb]; t3 += r[P.tpm]; } } }
  return n ? { n, pts: r1(pts / n), reb: r1(reb / n), t3: r1(t3 / n) } : null; }
// Which of today's games get cards first when a run cannot fetch everything: top-25 teams, then games with a sportsbook line, then by start time.
export function orderGames(list) { return [...list].sort((a, b) => (a.rank ? 0 : 1) - (b.rank ? 0 : 1) || (a.odds ? 0 : 1) - (b.odds ? 0 : 1) || (a.time < b.time ? -1 : a.time > b.time ? 1 : 0)); }
// The season of a list of ESPN scoreboard games (2027 = 2026-27): the first one that carries it, or null. Used when the scoreboard itself has none.
export function seasonOf(events) { for (const e of events || []) { const y = e && e.season && +e.season.year; if (y > 2000) return y; } return null; }
