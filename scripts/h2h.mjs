// HEAD-TO-HEAD FOR EVERY GAME (v11.93, Salim Dec 11: "every day, for every game, each team's players one by one: how they played the last
// 5 times against this same team, with dates, what target they reached, what role they played (points / rebounds / assists), whether
// it was the same every time, and what changed now that could make him play lower or better").
// For every NBA game on today's slate (ET), both teams' current rosters:
//  - h2h: his last 5 games vs tonight's opponent (any team he was on then; DNP / 0-minute games skipped), with started/bench and his
//    main role that night (points, rebounds or assists: the stat furthest above a normal player's level), plus the targets he reached
//    in at least 4 of those games (all of them when he has 3 or fewer).
//  - recent: his last 10 games (any opponent) from the tracker box scores, with last-5 / last-10 averages and the targets he reached
//    in 8+ of the last 10 (v11.94, Salim: "show his recent 10 games too, so I can see the changes between then and tonight").
//  - changes: plain notes on what is different tonight (injury status, teammates or opponents out, starting now vs bench then, minutes,
//    scoring form, a different team then) and which way it could push him. These are reasons to look at, not predictions.
// Free ESPN data, no key. Box scores of finished games never change, so they are cached in data/sports/h2h_cache.json (reruns are fast).
// Run: node scripts/h2h.mjs   (the sports robot runs it after the tracker). Output: data/sports/h2h.json
import { readJSON, writeJSON, getJSON, sleep } from './lib.mjs';
import { unproven } from './h2h_factors_lib.mjs';
import { restNote } from '../research/nba_h2h/rest_test.mjs';
import { noteOf, sgn } from '../research/nba_h2h/notes_test.mjs';
import { woIndex, woSplit, woNote, woBackNote, BACKLONG } from './h2h_wo_lib.mjs';
import { shotGap, shotNote } from './h2h_shot_lib.mjs'; // Jan 1: did his shots fall more / less than usual over the last 5 games
import { fullInjuries } from './espn_inj.mjs'; // v13.72: the game summary shows only the 5 newest injury entries per team
const SJ = readJSON('data/sports/h2h_shot.json', null); // nightly shot test: after a run where his shots fell more / less than usual, does he come back to his level
const WJ = readJSON('data/sports/h2h_wo.json', null); // nightly with / without test: may a player's own gap without a teammate be colored green
const RJ = readJSON('data/sports/h2h_rest.json', null); // nightly rest test: how often regulars sit the second night of a back-to-back, each player's own record
const NJ = readJSON('data/sports/h2h_notes.json', null); // nightly notes test: what really happened in past games when a note like "X out -> more shots" fired
const FX = readJSON('data/sports/h2h_factors.json', null); // nightly reasons test: which 'what changed' reasons really move a player
const SITE = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba';
const today = /^\d{4}-\d{2}-\d{2}$/.test(process.argv[2] || '') ? process.argv[2] : new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); // optional date arg: tomorrow's slate
const OUTF = process.argv[2] ? `data/sports/h2h_${today}.json` : 'data/sports/h2h.json';
const seasonEnd = (() => { const [y, m] = today.split('-').map(Number); return m >= 8 ? y + 1 : y; })(); // ESPN season = the year it ends
const num = x => { const v = parseFloat(x); return isFinite(v) ? v : 0; };
const C = readJSON('data/sports/h2h_cache.json', { box: {}, sched: {} }); if (C.v !== 2) { C.v = 2; C.box = {}; } // v2 adds the position each night
const gj = async u => { try { return await getJSON(u); } catch (e) { return null; } };

async function schedule(team) { const out = []; // finished games, newest first; past seasons are cached for good
  for (let s = seasonEnd; s >= seasonEnd - 4; s--) for (const st of [2, 3]) { const key = `${team}|${s}|${st}`;
    let ev = s < seasonEnd ? C.sched[key] : null;
    if (!ev) { const j = await gj(`${SITE}/teams/${team}/schedule?season=${s}&seasontype=${st}`); ev = ((j && j.events) || []).filter(e => e.competitions[0].status.type.state === 'post').map(e => ({ id: e.id, d: e.date.slice(0, 10), t: e.competitions[0].competitors.map(c => c.team.id) })); if (s < seasonEnd) C.sched[key] = ev; }
    out.push(...ev); }
  return out.sort((a, b) => b.d.localeCompare(a.d)); }
async function box(id) { if (C.box[id]) return C.box[id];
  const j = await gj(`${SITE}/summary?event=${id}`); if (!j || !j.header) return null; const comp = j.header.competitions[0]; if (comp.status && comp.status.type && comp.status.type.state !== 'post') return null;
  const teams = {}; for (const c of comp.competitors) teams[c.team.id] = { a: c.team.abbreviation, s: num(c.score), w: c.winner ? 1 : 0 };
  const P = []; for (const tb of (j.boxscore && j.boxscore.players) || []) for (const s of tb.statistics || []) { const lab = (s.labels || []).map(x => String(x).toUpperCase()), ix = k => lab.indexOf(k);
    for (const a of s.athletes || []) { const v = a.stats || []; if (a.didNotPlay || !v.length || !num(v[ix('MIN')])) continue;
      P.push([a.athlete.id, tb.team.id, a.starter ? 1 : 0, num(v[ix('MIN')]), num(v[ix('PTS')]), num(v[ix('REB')]), num(v[ix('AST')]), num(String(v[ix('3PT')] || '0').split('-')[0]), (a.athlete.position && a.athlete.position.abbreviation) || '']); } }
  const b = { d: comp.date.slice(0, 10), teams, P }; C.box[id] = b; await sleep(60); return b; }
// main role that night: the stat furthest above a typical rotation player (about 12 pts / 6 reb / 4.5 ast)
const role = (p, r, a) => { const s = [['points', p / 12], ['rebounds', r / 6], ['assists', a / 4.5]].sort((x, y) => y[1] - x[1]); return s[0][0]; };
const STEP = { pts: [5, 10, 15, 20, 25, 30, 35], reb: [2, 4, 6, 8, 10, 12, 14], ast: [2, 3, 4, 6, 8, 10], tpm: [1, 2, 3, 4, 5] };
const target = (vals, k, miss = 1) => { if (!vals.length) return null; const need = vals.length >= 4 ? vals.length - miss : vals.length; let best = null;
  for (const t of STEP[k]) if (vals.filter(v => v >= t).length >= need) best = t; return best ? { t: best, hit: vals.filter(v => v >= best).length, of: vals.length } : null; };
const avg = (a, k) => a.length ? +(a.reduce((s, x) => s + x[k], 0) / a.length).toFixed(1) : null;
const most = arr => { const m = {}; for (const x of arr) if (x) m[x] = (m[x] || 0) + 1; const t = Object.entries(m).sort((a, b) => b[1] - a[1]); return t.length ? { top: t[0][0], same: t.length === 1, list: t.map(([k, v]) => `${k} ${v}x`).join(', ') } : null; };
const posName = p => ({ G: 'guard', F: 'forward', C: 'center', PG: 'point guard', SG: 'shooting guard', SF: 'small forward', PF: 'power forward' })[p] || p;
const pg = p => /C/.test(p) ? 'C' : /F/.test(p) ? 'F' : 'G';

const track = readJSON('data/sports/tracker/games.json', { rows: [] }).rows.filter(r => !r.dnp && r.min);
const recentOf = name => track.filter(r => r.p === name).sort((a, b) => b.d.localeCompare(a.d)).slice(0, 10).map(r => ({ d: r.d, tm: r.tm, opp: r.opp, ha: r.ha, st: r.st, pos: r.pos, min: r.min, pts: r.pts, reb: r.reb, ast: r.ast, tpm: r.tpm, role: role(r.pts, r.reb, r.ast) }));
const gamesOf = name => track.filter(r => r.p === name && r.d < today).sort((a, b) => a.d.localeCompare(b.d)); // oldest first, with shot numbers (for the shot read)
const WIX = woIndex(track); // who played each team game: a player's own games with / without a teammate
const teamDates = new Map(); for (const r of track) { if (!teamDates.has(r.tm)) teamDates.set(r.tm, new Set()); teamDates.get(r.tm).add(r.d); }
// OPPONENT DEFENSE VS POSITION (season so far, from the tracker box scores): points / rebounds / assists per 36 minutes each team allows
// to guards, forwards and centers; rank 1 = allows the most. Used for "opponent gives up a lot / little to his position".
const DEF = (() => { const m = new Map(); for (const r of track) { if (r.min < 10) continue; for (const k of ['pts', 'reb', 'ast', 'tpm']) { const key = r.opp + '|' + pg(r.pos) + '|' + k; const a = m.get(key) || { s: 0, n: 0 }; a.s += r[k] * 36 / r.min; a.n++; m.set(key, a); } }
  const rank = {}; for (const P of ['G', 'F', 'C']) for (const k of ['pts', 'reb', 'ast', 'tpm']) { const L = [...m.entries()].filter(([key, a]) => key.endsWith('|' + P + '|' + k) && a.n >= 25).map(([key, a]) => [key.split('|')[0], a.s / a.n]).sort((x, y) => y[1] - x[1]);
    L.forEach(([t], i) => { rank[t + '|' + P + '|' + k] = { r: i + 1, of: L.length }; }); } return rank; })();
const SK = { points: 'pts', rebounds: 'reb', assists: 'ast' };
// OPPONENT OVERALL DEFENSE (Salim, Dec 11: "because of the overall team, is it toughest or not"): points / rebounds / assists / threes each
// team allows per game to the whole other team; rank 1 = allows the most (easiest), last = allows the least (toughest).
const TDEF = (() => { const tot = new Map(), gms = new Map(); for (const r of track) { gms.set(r.opp + '|' + r.g, 1); for (const k of ['pts', 'reb', 'ast', 'tpm']) tot.set(r.opp + '|' + k, (tot.get(r.opp + '|' + k) || 0) + r[k]); }
  const gc = {}; for (const key of gms.keys()) { const t = key.split('|')[0]; gc[t] = (gc[t] || 0) + 1; } const rank = {};
  for (const k of ['pts', 'reb', 'ast', 'tpm']) { const L = Object.keys(gc).filter(t => gc[t] >= 5).map(t => [t, (tot.get(t + '|' + k) || 0) / gc[t]]).sort((x, y) => y[1] - x[1]);
    L.forEach(([t, v], i) => { rank[t + '|' + k] = { r: i + 1, of: L.length, pg: +v.toFixed(1) }; }); } return rank; })();
// MATCHUP LEAN for every player and every stat (Salim, Dec 11: "every player, every game, every day: will he go over or under because of
// who he plays"). Score = opponent rank vs his position (top 6 easiest +2, top 10 +1, bottom 10 -1, bottom 6 -2) + opponent overall rank
// (top 8 +1, bottom 8 -1). +2 or more = leans OVER his last-10 average, -2 or less = leans UNDER, else no clear lean.
// Walk-forward test (Dec 11, 9,113 player-stats Nov 12 - Dec 10, ranks built only from earlier games, research/nba_h2h/dvp_test.mjs):
// easiest-6 vs his position: 45.8% beat his last-10 average, output +6.4% vs average; toughest-6: 40.8%, -2.7%; toughest position AND
// toughest team: 39.9%, -5.5%. A real but small nudge (about 5 points of hit rate), not a lock.
const MSC = (dr, tr) => { let s = 0; if (dr && dr.of >= 20) s += dr.r <= 6 ? 2 : dr.r <= 10 ? 1 : dr.r > dr.of - 6 ? -2 : dr.r > dr.of - 10 ? -1 : 0; if (tr && tr.of >= 20) s += tr.r <= 8 ? 1 : tr.r > tr.of - 8 ? -1 : 0; return s; };
const tierTxt = d => !d ? '' : d.r <= 6 ? 'one of the easiest' : d.r <= 10 ? 'easier than most' : d.r > d.of - 6 ? 'one of the toughest' : d.r > d.of - 10 ? 'tougher than most' : 'about average';

const yday = new Date(Date.parse(today + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10);
const sb = await gj(`${SITE}/scoreboard?dates=${today.replace(/-/g, '')}`); const games = [], INJ = { league: true, added: 0, stale: 0 }; // INJ: players the league injury page added to the games' short lists (espn_inj.mjs)
for (const ev of (sb && sb.events) || []) {
  const comp = ev.competitions[0], cs = comp.competitors; if (cs.length !== 2) continue;
  const summ = await fullInjuries(await gj(`${SITE}/summary?event=${ev.id}`), gj); const inj = {}; for (const t of (summ && summ.injuries) || []) for (const i of t.injuries || []) inj[i.athlete.id] = i.status || 'Out'; if (summ && summ.injFull) { INJ.league = INJ.league && summ.injFull.league; INJ.added += summ.injFull.added; INJ.stale += summ.injFull.stale; }
  const pc = ((summ && summ.pickcenter) || [])[0]; const odds = pc ? { line: pc.details || '', total: pc.overUnder || null, spread: Math.abs(+pc.spread || 0), fav: pc.homeTeamOdds && pc.homeTeamOdds.favorite ? 'home' : 'away' } : null;
  const sides = [];
  for (const c of cs) { const me = c.team.id, them = cs.find(x => x !== c).team.id, sched = await schedule(them), ros = await gj(`${SITE}/teams/${me}/roster`);
    const players = ((ros && ros.athletes) || []).map(a => ({ id: a.id, name: a.displayName, pos: (a.position && a.position.abbreviation) || '', num: a.jersey || '', status: inj[a.id] || null, h2h: [] }));
    const want = new Map(players.map(p => [p.id, p]));
    for (let i = 0; i < sched.length && i < 400; i += 6) { if (![...want.values()].some(p => p.h2h.length < 5)) break;
      const bx = await Promise.all(sched.slice(i, i + 6).map(e => box(e.id)));
      for (const b of bx) { if (!b) continue; for (const [pid, tid, st, min, pts, reb, ast, tpm, pos] of b.P) { const p = want.get(pid); if (!p || p.h2h.length >= 5 || tid === them) continue;
        const my = b.teams[tid], op = b.teams[them]; if (!op) continue; p.h2h.push({ d: b.d, tm: my.a, res: `${my.w ? 'W' : 'L'} ${my.s}-${op.s}`, st, pos: pos || '', min, pts, reb, ast, tpm, role: role(pts, reb, ast) }); } } }
    sides.push({ id: me, abbr: c.team.abbreviation, name: c.team.displayName, home: c.homeAway === 'home', players }); }
  // series: last 5 meetings of the two teams
  const s0 = await schedule(sides[0].id), series = [];
  for (const e of s0) { if (series.length >= 5) break; if (!e.t.includes(sides[1].id)) continue; const b = await box(e.id); if (!b) continue; const T = Object.values(b.teams); series.push({ d: b.d, score: T.map(t => `${t.a} ${t.s}`).join(' - '), win: (T.find(t => t.w) || {}).a }); }
  // who is out tonight, with their usual role (from their last 5 games), so teammates' notes can say what the absence means for them
  const outs = side => side.players.filter(p => p.status && /out|doubtful/i.test(p.status)).map(p => { const r = recentOf(p.name).slice(0, 5); return r.length && avg(r, 'min') >= 18 ? { name: p.name, pos: pg(p.pos), role: most(r.map(x => x.role)).top, pts: avg(r, 'pts'), reb: avg(r, 'reb'), ast: avg(r, 'ast'), min: avg(r, 'min'), missed: r[0].tm === side.abbr ? [...(teamDates.get(side.abbr) || [])].filter(d => d > r[0].d).length : null } : null; }).filter(Boolean);
  // who is BACK tonight (Dec 30): a regular (18+ min over his last 5) whose last game was for this team, who missed the team's last 3-20 games and is not Out / Doubtful now
  const backs = side => { const td = [...(teamDates.get(side.abbr) || [])]; return side.players.filter(p => !(p.status && /out|doubtful/i.test(p.status))).map(p => { const r = recentOf(p.name).slice(0, 5); if (!r.length || r[0].tm !== side.abbr || avg(r, 'min') < 18) return null; const missed = td.filter(d => d > r[0].d).length; return missed >= BACKLONG && missed <= 20 ? { name: p.name, min: avg(r, 'min'), missed, status: p.status || null } : null; }).filter(Boolean); }; // shorter absences are left off the card: the test's rule covers 3+ only and the note would always be grey
  for (const S of sides) { const O = sides.find(x => x !== S), mineOut = outs(S), mineBack = backs(S), theirOut = outs(O), b2b = (teamDates.get(S.abbr) || new Set()).has(yday);
    const fav = odds && odds.spread ? ((odds.fav === 'home') === S.home) : null;
    S.out = S.players.filter(p => p.status).map(p => `${p.name} (${p.status})`);
    const teamRest = b2b && RJ && RJ.verdict && RJ.verdict !== 'no' && RJ.all ? `Played yesterday (back-to-back): regulars sat ${Math.round(RJ.all.b2b.pct)}% of these games vs ${Math.round(RJ.all.rest.pct)}% of other nights (tested); check who is confirmed in. Players who did play showed no drop in past games (tested)` : null;
    S.context = [teamRest ? teamRest : b2b ? (unproven(FX, 'b2b') ? 'Played yesterday (back-to-back): stars may be rested (watch the injury report); players who did play showed no drop in past games (tested)' : 'Played yesterday (back-to-back): legs can be tired, stars may rest or play fewer minutes') : null,
      odds && odds.spread >= 9 ? (fav ? `Big favorite (${odds.line}): if it becomes a blowout, starters can sit the 4th quarter` : `Big underdog (${odds.line}): blowout risk, starters may play fewer minutes`) : null,
      odds && odds.total ? (odds.total >= 232 ? `High game total ${odds.total}: fast game, more points for both teams` : odds.total <= 214 ? `Low game total ${odds.total}: slow game, fewer points` : `Game total ${odds.total} (normal)`) : null,
      mineOut.length ? `Out tonight: ${mineOut.map(o => `${o.name} (${o.pts} pts, ${o.reb} reb, ${o.ast} ast)`).join(', ')}` : null,
      theirOut.length ? `${O.abbr} missing: ${theirOut.map(o => `${o.name} (${o.pts} pts, ${o.reb} reb, ${o.ast} ast)`).join(', ')}` : null,
      TDEF[O.abbr + '|pts'] ? `${O.abbr} defense overall: allows ${['pts', 'reb', 'ast', 'tpm'].map(k => { const d = TDEF[O.abbr + '|' + k]; return d ? `${d.pg} ${({ pts: 'pts', reb: 'reb', ast: 'ast', tpm: 'threes' })[k]} (#${d.r} of ${d.of})` : ''; }).filter(Boolean).join(', ')} a game; #1 = allows the most. Points: ${tierTxt(TDEF[O.abbr + '|pts'])}` : null].filter(Boolean);
    // new or returning players since the last meeting: played for this team lately but not in the last meeting (or just came back)
    const lastMeet = series[0] && series[0].d; const dates = [...(teamDates.get(S.abbr) || [])].sort().reverse();
    S.newSince = lastMeet ? S.players.filter(p => { const r = recentOf(p.name); return r.length >= 2 && r[0].tm === S.abbr && !p.h2h.some(x => x.d === lastMeet) && avg(r.slice(0, 5), 'min') >= 15; }).map(p => p.name) : [];
    for (const p of S.players) { const g = p.h2h, r10 = recentOf(p.name).filter(x => x.tm === S.abbr || true), r = r10.slice(0, 5); p.recent = r10; // r = last 5 (form), r10 = last 10
      const line = a => a.length ? { n: a.length, pts: avg(a, 'pts'), reb: avg(a, 'reb'), ast: avg(a, 'ast'), tpm: avg(a, 'tpm'), min: avg(a, 'min'), started: a.filter(x => x.st).length } : null;
      const role5 = most(r.map(x => x.role)), pos5 = most(r.map(x => x.pos));
      // LIKELY RANGE TONIGHT (Salim, Dec 11): two lines per stat from his last 10 games (last 5 weighted more): SAFE = the level he reached about
      // 9 times in 10, ELEVATED = about 7 in 10. Calibrated on 8,400 player-stat games this season (research/nba_h2h/range_calib.py): rules
      // picked on the first half of the season, checked on the second: safe 89% / 89% / 88% / 89% (pts / reb / ast / 3PM), elevated 66-72%.
      // Nothing is 100%: even the safe line misses about 1 time in 10 (injury, blowout, foul trouble).
      if (r10.length >= 5 && avg(r10, 'min') >= 12 && !/out/i.test(p.status || '')) { const Z = { pts: [1.25, 0.45], reb: [1.0, 0.3], ast: [0.85, 0.15], tpm: [0.55, -0.05] }, rg = { safe: {}, elev: {}, max: {} }, ZC = { pts: 0.9, reb: 1.0, ast: 1.1, tpm: 1.4 };
        for (const k of ['pts', 'reb', 'ast', 'tpm']) { const v = r10.map(x => x[k]), m10 = v.reduce((a, b) => a + b, 0) / v.length, m5 = v.slice(0, 5).reduce((a, b) => a + b, 0) / Math.min(5, v.length), m = 0.55 * m5 + 0.45 * m10;
          const sd = Math.max(Math.sqrt(v.reduce((a, b) => a + (b - m10) ** 2, 0) / v.length), 0.15 * m, 0.5); rg.safe[k] = Math.max(0, Math.floor(m - Z[k][0] * sd)); rg.elev[k] = Math.max(rg.safe[k], Math.floor(m - Z[k][1] * sd));
          // MAX (Salim, Dec 11: "a good range and a max range"): the high end he reaches about 1 game in 4 (walk-forward check, research/nba_h2h/ceiling_test.mjs:
          // first half 25-28%, second half 22-24%, vs weak defenses 26-29%).
          rg.max[k] = Math.max(rg.elev[k] + 1, Math.floor(m + ZC[k] * sd)); }
        p.range = rg; }
      p.form = { l5: line(r), l10: line(r10), role: role5 && role5.top, roleSame: role5 && role5.same, roles: role5 && role5.list, pos: pos5 && pos5.top,
        targets10: ['pts', 'reb', 'ast', 'tpm'].map(k => [k, target(r10.map(x => x[k]), k, r10.length >= 8 ? 2 : 1)]).filter(([, t]) => t).map(([k, t]) => ({ k, ...t })) };
      const rh = most(g.map(x => x.role)), ph = most(g.map(x => x.pos));
      p.sum = g.length ? { pts: avg(g, 'pts'), reb: avg(g, 'reb'), ast: avg(g, 'ast'), tpm: avg(g, 'tpm'), min: avg(g, 'min'), started: g.filter(x => x.st).length, n: g.length,
        role: rh.top, roleSame: rh.same, roles: rh.list, pos: ph ? ph.top : '', posSame: ph ? ph.same : true,
        targets: ['pts', 'reb', 'ast', 'tpm'].map(k => [k, target(g.map(x => x[k]), k)]).filter(([, t]) => t).map(([k, t]) => ({ k, ...t })) } : null;
      // expected role tonight = his role lately, nudged by who is out
      let exp = role5 ? role5.top : rh ? rh.top : null; const why = [];
      const ch = [], up = s => ch.push({ s, d: 1 }), dn = s => ch.push({ s, d: -1 }), nt = s => ch.push({ s, d: 0 });
      // Dec 21 (research/nba_h2h/notes_test.mjs, nightly): a rule-of-thumb note now ends with what really happened in past games; a note the
      // test did not find (or an absence already inside his recent numbers) is written grey instead of green / red. No file = old wording.
      const meas = (id, head, old, col, missed = null) => { const m = noteOf(NJ, id, missed); if (!m) return col(`${head} → ${old}`); if (m.v === 'no' || m.v === 'in') return nt(`${head}: ${m.t}`); col(`${head} → ${m.t}`); };
      if (p.status) (/out/i.test(p.status) ? dn : nt)(`${p.status} tonight (injury report)`);
      const playing = !/out/i.test(p.status || ''), mins = r.length ? avg(r, 'min') : 0, myPg = pg(p.pos);
      if (r.length && g.length) { const rm = avg(r, 'min'), hm = p.sum.min, rs = r.filter(x => x.st).length >= 3, hs = p.sum.started >= Math.ceil(g.length / 2);
        if (rs && !hs) up('Starting now; came off the bench in most of these games → more minutes'); if (!rs && hs) dn('Coming off the bench now; started most of these games → fewer minutes');
        if (rm - hm >= 5) up(`Playing more lately (${rm} min vs ${hm} in these games)`); if (hm - rm >= 5) dn(`Playing less lately (${rm} min vs ${hm} in these games)`);
        const rp = avg(r, 'pts'); if (rp - p.sum.pts >= 5) up(`Scoring more lately (${rp} pts last 5 vs ${p.sum.pts} in these games)`); if (p.sum.pts - rp >= 5) dn(`Scoring less lately (${rp} pts last 5 vs ${p.sum.pts} in these games)`);
        if (role5 && rh && role5.top !== rh.top) nt(`Role shift: mostly ${rh.top} vs ${O.abbr}, mostly ${role5.top} in his last 5`);
        if (ph && p.pos && ph.top && ph.top !== p.pos) nt(`Position shift: played ${posName(ph.top)} in these games, listed ${posName(p.pos)} now`);
        const other = [...new Set(g.filter(x => x.tm !== S.abbr).map(x => x.tm))]; if (other.length) nt(`Some of these games were with ${other.join('/')}: different team, different role now`); }
      if (r.length && r[0].tm !== S.abbr) nt(`New on this team (his last game was with ${r[0].tm}): role still settling`);
      // back from missing games: his last game is older than the team's last 3 games
      if (r.length && dates.length >= 3 && r[0].d < dates[2] && playing) { const missed = dates.filter(d => d > r[0].d).length; const bm = noteOf(NJ, 'back'), bp = noteOf(NJ, 'backPts'), real = x => x && (x.v === 'real' || x.v === 'leans');
        if (real(bm)) dn(`Missed the team's last ${missed} games → if he plays: ${sgn(bm.pct)} minutes${real(bp) ? `, ${sgn(bp.pct)} points` : ''} vs his usual in the first game back (past games, tested)`);
        else nt(`Missed the team's last ${missed} games; if he plays, minutes may be limited and teammates may get fewer shots`); }
      // Dec 29 (scripts/h2h_wo_lib.mjs + research/nba_h2h/wo_note_test.mjs, nightly): his OWN games this season without / with each regular
      // teammate who is out tonight (5+ with, 3+ without), biggest-minutes absences first, up to 2. Facts; green only when the test allows it.
      if (playing && mins >= 12) { const W = []; for (const o of mineOut.slice().sort((x, y) => y.min - x.min)) { if (o.name === p.name || W.length >= 2) continue; const sp = woSplit(WIX, p.name, S.abbr, o.name, today); if (!sp) continue;
        ch.push(woNote(WJ, o.name, sp, o.missed)); W.push({ name: o.name, missed: o.missed, ...sp }); } if (W.length) p.wo = W; }
      // Dec 30: the other direction, a regular teammate who is BACK tonight after missing games (up to 2, biggest minutes first). Red only when the nightly test allows it.
      if (playing && mins >= 12) { const B = []; for (const o of mineBack.slice().sort((x, y) => y.min - x.min)) { if (o.name === p.name || B.length >= 2) continue; const sp = woSplit(WIX, p.name, S.abbr, o.name, today); if (!sp) continue;
        ch.push(woBackNote(WJ, o.name, sp, o.missed, o.status)); B.push({ name: o.name, missed: o.missed, ...sp }); } if (B.length) p.wback = B; }
      // Jan 1 (scripts/h2h_shot_lib.mjs + research/nba_h2h/shot_note_test.mjs, nightly): points per shot tried over his last 5 games vs his own usual.
      // A note only when the gap is 15%+; red / green only when the nightly test allows it. Same player rule as the test (12+ min, 5+ recent games).
      if (playing && mins >= 12 && r10.length >= 5) { const sp = shotGap(gamesOf(p.name), today), sn = shotNote(SJ, sp); if (sn) { ch.push(sn); p.shot = sp; } }
      if (playing && mins >= 18) {
        for (const o of mineOut) { if (o.name === p.name) continue;
          if (o.role === 'assists' && myPg === 'G') { meas('passOut', `${o.name} out (main passer, ${o.ast} ast)`, 'more ball in his hands', up, o.missed); if (exp !== 'assists' && avg(r, 'ast') >= 4) { exp = 'assists'; why.push(`${o.name} out`); } }
          else if (o.role === 'rebounds' && myPg !== 'G') { meas('rebOut', `${o.name} out (main rebounder, ${o.reb} reb)`, 'more rebounds possible', up, o.missed); if (exp !== 'rebounds' && avg(r, 'reb') >= 6) { exp = 'rebounds'; why.push(`${o.name} out`); } }
          else if (o.pts >= 14) meas('scoreOut', `${o.name} out (${o.pts} pts)`, 'more shots for him possible', up, o.missed); }
        for (const o of theirOut) { if (o.role === 'rebounds' && myPg !== 'G') meas('oppReb', `${O.abbr} missing ${o.name} (${o.reb} reb)`, 'easier rebounds', up, o.missed); else if (o.pts >= 16 && o.pos === myPg) meas('oppPos', `${O.abbr} missing ${o.name} at his position`, 'softer matchup', up, o.missed); }
        // Dec 18 (research/nba_h2h/factors_test.mjs, nightly): a reason the test could not prove is said in plain words as unproven (grey), not as a red risk
        // Dec 18 (research/nba_h2h/rest_test.mjs, nightly): the real back-to-back risk is that he sits; his own record + the league rate
        const rn = b2b && mins >= 28 ? restNote(RJ, p.name) : null;
        if (rn) (rn.risk ? dn : nt)(rn.t + (unproven(FX, 'b2b') ? '. If he plays: no drop found in past games (tested)' : ''));
        else if (b2b && mins >= 30) { if (unproven(FX, 'b2b')) nt('Back-to-back tonight: he could be rested (watch the injury report). If he plays: no drop found in past games (tested)'); else dn('Back-to-back tonight: tired legs, possible rest or fewer minutes'); }
        if (odds && odds.spread >= 9 && fav === false && mins >= 28) { if (unproven(FX, 'blow')) nt(`Team is a big underdog (${odds.line}): starters can sit late in a blowout, but lopsided games did not lower players' numbers in past games (tested)`); else dn(`Team is a big underdog (${odds.line}): blowout risk`); }
        if (odds && odds.spread >= 11 && fav === true && mins >= 28) { if (unproven(FX, 'blow')) nt(`Team is a big favorite (${odds.line}): starters may sit if it gets out of hand, but lopsided games did not lower players' numbers in past games (tested)`); else dn(`Team is a big favorite (${odds.line}): starters may sit if it gets out of hand`); } }
      // EVERY PLAYER, EVERY STAT (Salim, Dec 11): form lately even without games vs this team (last 5 vs last 10), a bench player getting
      // the minutes of a teammate out at his position, and the opponent's defense vs his position AND overall for each stat, with a lean.
      if (playing && r10.length >= 3) { const SN = { pts: 'points', reb: 'rebounds', ast: 'assists', tpm: 'threes' };
        if (!g.length && r10.length >= 7) { const m5 = avg(r, 'min'), m10 = avg(r10, 'min'), p5 = avg(r, 'pts'), p10 = avg(r10, 'pts');
          if (m5 - m10 >= 4) meas('minUp', `Playing more lately (${m5} min last 5 vs ${m10} last 10)`, 'it usually carries on', up); if (m10 - m5 >= 4) meas('minDn', `Playing less lately (${m5} min last 5 vs ${m10} last 10)`, 'it usually carries on', dn);
          if (p5 - p10 >= 4) meas('hot', `Scoring more lately (${p5} pts last 5 vs ${p10} last 10)`, 'hot run', up); if (p10 - p5 >= 4) meas('cold', `Scoring less lately (${p5} pts last 5 vs ${p10} last 10)`, 'cold run', dn); }
        if (mins < 18) for (const o of mineOut) if (o.name !== p.name && o.pos === myPg) meas('benchPos', `${o.name} out at his position (${o.min} min)`, 'more minutes possible', up, o.missed);
        const a10 = k => avg(r10, k), M = [];
        for (const k of ['pts', 'reb', 'ast', 'tpm']) { const dr = DEF[O.abbr + '|' + myPg + '|' + k] || null, tr = TDEF[O.abbr + '|' + k] || null; if (!dr && !tr) continue;
          const sc = MSC(dr, tr), lean = sc >= 2 ? 'over' : sc <= -2 ? 'under' : 'even';
          M.push({ k, avg10: a10(k), pos: dr, team: tr, score: sc, lean, safe: p.range ? p.range.safe[k] : null, elev: p.range ? p.range.elev[k] : null });
          // a note for every stat he really produces (not 0.3 assists): position rank and overall rank, said plainly either way
          if ((k === 'ast' && a10('ast') < 1.5) || (k === 'tpm' && a10('tpm') < 0.8) || (k === 'pts' && a10('pts') < 3) || (k === 'reb' && a10('reb') < 1.5)) continue;
          const bits = [dr && dr.of >= 20 ? `vs ${posName(myPg)}s #${dr.r} of ${dr.of} (${tierTxt(dr)})` : null, tr && tr.of >= 20 ? `overall #${tr.r} of ${tr.of} (${tierTxt(tr)}, ${tr.pg} a game)` : null].filter(Boolean).join('; ');
          const head = lean === 'over' ? `${O.abbr} gives up a lot of ${SN[k]}` : lean === 'under' ? `${O.abbr} gives up few ${SN[k]}` : `${SN[k][0].toUpperCase() + SN[k].slice(1)}: no clear matchup edge`;
          const tail = lean === 'over' ? ` → leans OVER his ${a10(k)} average` : lean === 'under' ? ` → leans UNDER his ${a10(k)} average` : '';
          (lean === 'over' ? up : lean === 'under' ? dn : nt)(`${head}: ${bits}${tail}`); }
        p.def = { vs: O.abbr, pos: posName(myPg), ranks: Object.fromEntries(['pts', 'reb', 'ast', 'tpm'].map(k => [k, DEF[O.abbr + '|' + myPg + '|' + k] || null])), team: Object.fromEntries(['pts', 'reb', 'ast', 'tpm'].map(k => [k, TDEF[O.abbr + '|' + k] || null])) };
        p.matchup = M; }
      p.tonight = exp ? { role: exp, why: why.join(', ') } : null;
      p.changes = ch; }
    // MATCHUP EDGES (Salim, Dec 11: "highlight the players likely to make more points / rebounds / assists because the other team allows
    // a lot of it, and the same for where it is tough"): for each stat, the opponent's rank vs his position; players who play 20+ minutes
    // and really produce that stat (10+ pts, 4+ reb, 3+ ast, 1.2+ 3PM over the last 10) are listed when the rank is top 8 (easy) or bottom 8.
    { const VOL = { pts: 10, reb: 4, ast: 3, tpm: 1.2 }, SN = { pts: 'points', reb: 'rebounds', ast: 'assists', tpm: 'threes' }; S.edges = []; S.tough = [];
      for (const p of S.players) { if (/out/i.test(p.status || '') || !p.recent.length || avg(p.recent, 'min') < 20) continue; const myPg = pg(p.pos);
        for (const k of ['pts', 'reb', 'ast', 'tpm']) { const d = DEF[O.abbr + '|' + myPg + '|' + k], a10 = avg(p.recent, k); if (!d || d.of < 20 || a10 < VOL[k]) continue;
          const e = { player: p.name, stat: SN[k], k, rank: d.r, of: d.of, pos: posName(myPg), avg10: a10, elev: p.range ? p.range.elev[k] : null, safe: p.range ? p.range.safe[k] : null, status: p.status || null };
          if (d.r <= 8) S.edges.push(e); else if (d.r > d.of - 8) S.tough.push(e); } }
      S.edges.sort((x, y) => x.rank - y.rank || y.avg10 - x.avg10); S.tough.sort((x, y) => y.rank - x.rank || y.avg10 - x.avg10); }
    // OPPONENT WEAK SPOTS → WHO ON THIS TEAM CAN USE THEM (Salim, Dec 11: "if one team gives more rebounds / assists / points / threes, show
    // in the other team which players are more likely to get them, with a good range and a max range, and the reasons"). A weak spot = the
    // opponent is top 8 (of 30) in giving that stat to a position, or top 8 overall. Players listed only when they really produce that stat
    // (last 10: 6+ pts, 2.5+ reb, 2+ ast or 1+ threes, 15+ min; role players too, Salim Dec 11), most productive first, up to 6 per spot. Good = his elevated line (about 7 in
    // 10; vs weak defenses 63-74% in the walk-forward test), Max = about 1 game in 4.
    { const SN = { pts: 'points', reb: 'rebounds', ast: 'assists', tpm: 'threes' }, VOL = { pts: 14, reb: 5, ast: 4, tpm: 2 } /* Salim Dec 11: only players who put up real numbers (no 2-rebound guards) */, spots = [];
      for (const k of ['pts', 'reb', 'ast', 'tpm']) { const tr = TDEF[O.abbr + '|' + k]; const posW = ['G', 'F', 'C'].map(P => ({ P, d: DEF[O.abbr + '|' + P + '|' + k] })).filter(x => x.d && x.d.of >= 20 && x.d.r <= 8);
        const teamW = tr && tr.of >= 20 && tr.r <= 8; if (!posW.length && !teamW) continue;
        const cands = []; for (const p of S.players) { if (/out/i.test(p.status || '') || !p.range || (p.recent || []).length < 5) continue; const P = pg(p.pos), dw = posW.find(x => x.P === P);
          if (!dw && !teamW) continue; const r10 = p.recent, r5 = r10.slice(0, 5), a10 = avg(r10, k), a5 = avg(r5, k), m10 = avg(r10, 'min'); if (a10 < VOL[k] || m10 < 15) continue;
          const good = p.range.elev[k], max = p.range.max[k], hitG = r10.filter(x => x[k] >= good).length, hitM = r10.filter(x => x[k] >= max).length, best = Math.max(...r10.map(x => x[k]));
          const why = [dw ? `${O.abbr} gives ${posName(P)}s the #${dw.d.r} most ${SN[k]} of ${dw.d.of} teams` : null, teamW ? `${O.abbr} allows ${tr.pg} ${SN[k]} a game overall (#${tr.r} most)` : null,
            `averages ${a10} ${SN[k]} in his last 10 (${a5} last 5), best ${best}`, `reached ${good}+ in ${hitG} of 10 and ${max}+ in ${hitM} of 10`].filter(Boolean);
          if (p.sum && p.sum.n >= 2) { const hv = p.h2h.map(x => x[k]); why.push(`vs ${O.abbr}: ${p.sum[k]} a game in his last ${p.sum.n} meetings (best ${Math.max(...hv)})`); }
          const mup = avg(r5, 'min') - m10; if (mup >= 3) why.push(`minutes going up (${avg(r5, 'min')} last 5 vs ${m10} last 10)`); if (mup <= -3) why.push(`careful: minutes going down (${avg(r5, 'min')} last 5 vs ${m10} last 10)`);
          for (const o of outs(S)) if (o.name !== p.name && (o.pos === P || o.role === SN[k])) why.push(`${o.name} is out (${o[k] ?? ''} ${SN[k]} a game) → more for him`);
          if (p.status) why.push(`careful: ${p.status} on the injury report`);
          cands.push({ player: p.name, team: S.abbr, vs: O.abbr, k, stat: SN[k], pos: posName(P), status: p.status || null, avg10: a10, avg5: a5, good, max, hitG, hitM, rk: Math.min(dw ? dw.d.r : 99, teamW ? tr.r : 99), both: !!(dw && teamW), minUp: mup, why }); }
        cands.sort((x, y) => y.avg10 - x.avg10);
        spots.push({ k, stat: SN[k], where: [...posW.map(x => `#${x.d.r} vs ${posName(x.P)}s`), teamW ? `#${tr.r} overall (${tr.pg} a game)` : null].filter(Boolean).join(', '), players: cands.slice(0, 6) }); }
      S.weak = spots.filter(s => s.players.length); S.weakOf = O.abbr; }
    // STOOD OUT VS THIS OPPONENT (Salim, Dec 11: "from each team pull out the 1, 2 or 3 players who performed very well / were elevated in their
    // last 5 games against the same opponent, whether in assists, rebounds or points"). A player qualifies in a stat when, over his last 3-5
    // games vs tonight's opponent, he averaged a real amount (12+ pts, 5+ reb, 4+ ast, 2+ threes) AND clearly more than his normal level now
    // (last 10 games: +3 pts / +1.5 reb / +1.5 ast / +0.8 threes and at least 15% more), with the median game clearing it too, and
    // 15+ minutes a game now. Best 3 per team by how far above normal. History, not a
    // tested edge: matchups repeat for real reasons (size, scheme, who guards him) but 3-5 old games are a small sample.
    { const SN = { pts: 'points', reb: 'rebounds', ast: 'assists', tpm: 'threes' }, MINV = { pts: 15, reb: 6, ast: 5, tpm: 2 }, GAP = { pts: 3, reb: 1.5, ast: 1.5, tpm: 0.8 }, out = [];
      for (const p of S.players) { const g = p.h2h || [], r10 = p.recent || []; if (/out/i.test(p.status || '') || g.length < 3 || r10.length < 3) continue;
        if (avg(r10.slice(0, 5), 'min') < 15) continue; // must play real minutes now
        for (const k of ['pts', 'reb', 'ast', 'tpm']) { const vo = avg(g, k), vn = avg(r10, k), srt = g.map(x => x[k]).sort((x, y) => x - y), med = srt[Math.floor(srt.length / 2)];
          // the median must clear the bar too, so one huge night years ago cannot carry it
          if (vo < MINV[k] || vo - vn < Math.max(GAP[k], 0.15 * vn) || med - vn < Math.max(GAP[k], 0.15 * vn) * 0.8) continue;
          const tg = target(g.map(x => x[k]), k), why = [`${vo} ${SN[k]} a game in his last ${g.length} vs ${O.abbr} vs ${vn} in his last 10 overall`, `vs ${O.abbr}: ${g.map(x => x[k]).join(', ')} (newest first)`];
          if (tg) why.push(`reached ${tg.t}+ in ${tg.hit} of ${tg.of} of those games`);
          const other = [...new Set(g.filter(x => x.tm !== S.abbr).map(x => x.tm))]; if (other.length) why.push(`careful: some of these games were with ${other.join('/')}`);
          const mo = avg(g, 'min'), mn = avg(r10.slice(0, 5), 'min'); if (mn - mo >= 4) why.push(`plays more now (${mn} min vs ${mo} then)`); if (mo - mn >= 4) why.push(`careful: plays less now (${mn} min vs ${mo} then)`);
          if (g[g.length - 1].d < String(seasonEnd - 2) + '-07-01') why.push(`careful: oldest game is from ${g[g.length - 1].d.slice(0, 4)}`);
          const dr = DEF[O.abbr + '|' + pg(p.pos) + '|' + k]; if (dr && dr.of >= 20) why.push(`this season ${O.abbr} is #${dr.r} of ${dr.of} in ${SN[k]} given to ${posName(pg(p.pos))}s (${tierTxt(dr)})`);
          out.push({ player: p.name, pos: posName(pg(p.pos)), status: p.status || null, k, stat: SN[k], vsAvg: vo, nowAvg: vn, n: g.length, games: g.map(x => ({ d: x.d, v: x[k] })), good: p.range ? p.range.elev[k] : null, max: p.range ? p.range.max[k] : null, lift: +((vo - vn) / Math.max(vn, 1)).toFixed(2), why }); } }
      out.sort((x, y) => y.lift - x.lift); const seen = new Set(); S.standouts = [];
      for (const c of out) { if (seen.has(c.player + c.k)) continue; if ([...seen].filter(x => x.startsWith(c.player)).length) continue; seen.add(c.player + c.k); S.standouts.push(c); if (S.standouts.length >= 3) break; } }
    S.players.sort((a, b) => (b.recent.length ? avg(b.recent.slice(0, 5), 'min') : -1) - (a.recent.length ? avg(a.recent.slice(0, 5), 'min') : -1)); }
  // BEST MAX PICKS (Salim, Dec 11: "just 1 or 2 players from each team that can reach the max target because of the other team's weakness,
  // so I can build a ticket from them"). From every weak-spot candidate: score = how often he already reached that max in his last 10 (main
  // part) + how weak the opponent is there (rank 1 = best; both position and overall weak = extra) + minutes going up; injury-listed players
  // and falling minutes count against. Top 2 per team. The max line is a stretch target: about 1 game in 4 even here (see the test notes).
  const pickScore = c => c.hitM / 10 + 0.04 * (9 - Math.min(c.rk, 9)) + (c.both ? 0.1 : 0) + (c.minUp >= 3 ? 0.05 : c.minUp <= -3 ? -0.1 : 0) - (c.status ? 0.15 : 0);
  // Salim (Dec 11, later): "only one or two players from each team, the ones who can get a big number (like 10 rebounds or 10 assists)".
  // So the best picks need real volume in that stat (last 10: 15+ pts, 5+ reb, 4+ ast or 2+ threes); role players stay in the weak-spot list.
  const BIG = { pts: 15, reb: 5, ast: 4, tpm: 2 };
  const bestMax = []; for (const S of sides) { const all = (S.weak || []).flatMap(w => w.players).filter(c => c.avg10 >= BIG[c.k]).map(c => ({ ...c, score: +pickScore(c).toFixed(3) })).sort((x, y) => y.score - x.score); const seen = new Set();
    for (const c of all) { if (seen.has(c.player)) continue; seen.add(c.player); bestMax.push(c); if (seen.size >= 2) break; } }
  bestMax.sort((x, y) => y.score - x.score);
  // EVERYTHING CONSIDERED (Salim, Dec 11: "each team is weak against a specific position; consider their recent games AND the last 5 games
  // against the same team; consider everything"). Every player-stat with real volume (BIG) is scored on three things together:
  //  - defense: opponent rank vs HIS position (+2 top 6, +1 top 10, -1 bottom 10, -2 bottom 6) + opponent overall (+1 top 8, -1 bottom 8)
  //  - recent form: last 5 vs last 10 (+1 if 15%+ higher, -1 if 15%+ lower) and how often he hit his max lately (max hits / 10 x 2)
  //  - head-to-head: typical (median) game vs this opponent vs his normal now (+2 if 30%+ higher, +1 if 15%+, -1 if 15%+ lower; 3+ games)
  // Big volume only (15+ pts, 5+ reb, 4+ ast, 2+ threes over the last 10) and it must be the other team weak spot (defense part 1+); top 2 per team by total. The defense part is tested (see MSC), the mix is not yet.
  const allPicks = []; for (const S of sides) { const O = sides.find(x => x !== S), list = [];
    for (const p of S.players) { if (/out/i.test(p.status || '') || !p.range || (p.recent || []).length < 5) continue; const r10 = p.recent, r5 = r10.slice(0, 5), P = pg(p.pos);
      if (avg(r5, 'min') < 15) continue;
      const VOLP = { G: { pts: 12, reb: 3, ast: 4, tpm: 1.5 }, F: { pts: 12, reb: 5, ast: 3, tpm: 1.5 }, C: { pts: 12, reb: 6, ast: 2.5, tpm: 1.5 } }[P]; // real volume for HIS position
      for (const k of ['pts', 'reb', 'ast', 'tpm']) { const a10 = avg(r10, k), a5 = avg(r5, k); if (a10 < BIG[k]) continue;
        const dr = DEF[O.abbr + '|' + P + '|' + k], tr = TDEF[O.abbr + '|' + k], dS = MSC(dr, tr); if (dS < 1) continue; // must be the other team's weak spot
        const fS = a5 >= a10 * 1.15 ? 1 : a5 <= a10 * 0.85 ? -1 : 0, max = p.range.max[k], good = p.range.elev[k], hitM = r10.filter(x => x[k] >= max).length, hitG = r10.filter(x => x[k] >= good).length;
        const g = p.h2h || []; let hS = 0, med = null; if (g.length >= 3) { const srt = g.map(x => x[k]).sort((x, y) => x - y); med = srt[Math.floor(srt.length / 2)]; hS = med >= a10 * 1.3 ? 2 : med >= a10 * 1.15 ? 1 : med <= a10 * 0.85 ? -1 : 0; }
        const score = +(dS + fS + hS + hitM / 5).toFixed(2); 
        const SN = { pts: 'points', reb: 'rebounds', ast: 'assists', tpm: 'threes' }, why = [];
        why.push(`DEFENSE: ${O.abbr} ${dr && dr.of >= 20 ? `#${dr.r} of ${dr.of} in ${SN[k]} given to ${posName(P)}s (${tierTxt(dr)})` : 'no position rank'}${tr && tr.of >= 20 ? `, #${tr.r} overall (${tr.pg} a game)` : ''}`);
        why.push(`RECENT: ${a5} last 5, ${a10} last 10; hit ${good}+ in ${hitG} of 10 and ${max}+ in ${hitM} of 10${fS > 0 ? ' (trending up)' : fS < 0 ? ' (trending down)' : ''}`);
        why.push(g.length ? `VS ${O.abbr}: ${g.map(x => x[k]).join(', ')} in his last ${g.length} (newest first)${hS > 0 ? ' - above his normal' : hS < 0 ? ' - below his normal' : ''}${[...new Set(g.filter(x => x.tm !== S.abbr).map(x => x.tm))].length ? ' (some with another team)' : ''}` : `VS ${O.abbr}: no games yet`);
        if (p.status) why.push(`careful: ${p.status} on the injury report`);
        list.push({ player: p.name, team: S.abbr, vs: O.abbr, pos: posName(P), status: p.status || null, k, stat: SN[k], good, max, hitG, hitM, avg10: a10, score, parts: { defense: dS, form: fS, h2h: hS }, why }); } }
    list.sort((x, y) => y.score - x.score); const seen = new Set(); for (const c of list) { if (seen.has(c.player)) continue; seen.add(c.player); allPicks.push(c); if (seen.size >= 2) break; } }

  // LIKELY UNDER (Salim, Dec 11: "main players who usually perform normal or good, but against this opponent go a little low because they are
  // tough"). Main players only (24+ min lately, real volume for his position). Score = toughness of the defense vs HIS position and overall
  // (-MSC) + how low his typical game vs this team is (median 15%+ below his normal +1, 30%+ +2) + falling form (+1). Needs a tough defense
  // (MSC -1 or lower) and a total of 3+; top 2 per team. The line shown is his last-10 average: the pick is UNDER that.
  // Tested part (Nov 12 - Dec 10): players fall short of their last-10 average about 57% of the time overall and about 60% vs the toughest
  // position + team defenses; sportsbook lines sit lower than the average, so the real edge is smaller. The full mix is not tested yet.
  const unders = []; for (const S of sides) { const O = sides.find(x => x !== S), list = [];
    for (const p of S.players) { if (/out/i.test(p.status || '') || (p.recent || []).length < 5) continue; const r10 = p.recent, r5 = r10.slice(0, 5), P = pg(p.pos); if (avg(r5, 'min') < 24) continue;
      const VOLP = { G: { pts: 12, reb: 3, ast: 4, tpm: 1.5 }, F: { pts: 12, reb: 5, ast: 3, tpm: 1.5 }, C: { pts: 12, reb: 6, ast: 2.5, tpm: 1.5 } }[P];
      for (const k of ['pts', 'reb', 'ast', 'tpm']) { const a10 = avg(r10, k), a5 = avg(r5, k); if (a10 < VOLP[k]) continue;
        const dr = DEF[O.abbr + '|' + P + '|' + k], tr = TDEF[O.abbr + '|' + k], dS = MSC(dr, tr); if (dS > -1) continue;
        const g = p.h2h || []; let hS = 0, med = null; if (g.length >= 3) { const srt = g.map(x => x[k]).sort((x, y) => x - y); med = srt[Math.floor(srt.length / 2)]; hS = med <= a10 * 0.7 ? 2 : med <= a10 * 0.85 ? 1 : med >= a10 * 1.15 ? -1 : 0; }
        const fS = a5 <= a10 * 0.85 ? 1 : a5 >= a10 * 1.15 ? -1 : 0, score = -dS + hS + fS; if (score < 3) continue;
        const SN = { pts: 'points', reb: 'rebounds', ast: 'assists', tpm: 'threes' }, below = r10.filter(x => x[k] < a10).length;
        const why = [`DEFENSE: ${O.abbr} ${dr && dr.of >= 20 ? `#${dr.r} of ${dr.of} in ${SN[k]} given to ${posName(P)}s (${tierTxt(dr)})` : 'no position rank'}${tr && tr.of >= 20 ? `, #${tr.r} overall (${tr.pg} a game)` : ''}`,
          `RECENT: ${a5} last 5, ${a10} last 10; under ${a10} in ${below} of his last 10${fS > 0 ? ' (trending down)' : fS < 0 ? ' (careful: trending up)' : ''}`,
          g.length ? `VS ${O.abbr}: ${g.map(x => x[k]).join(', ')} in his last ${g.length} (newest first)${hS > 0 ? ' - below his normal' : hS < 0 ? ' - careful: above his normal' : ''}` : `VS ${O.abbr}: no games yet`];
        list.push({ player: p.name, team: S.abbr, vs: O.abbr, pos: posName(P), status: p.status || null, k, stat: SN[k], line: a10, med, score, why }); } }
    list.sort((x, y) => y.score - x.score); const seen = new Set(); for (const c of list) { if (seen.has(c.player)) continue; seen.add(c.player); unders.push(c); if (seen.size >= 2) break; } }
  games.push({ id: ev.id, name: ev.name, time: ev.date, odds, series, teams: sides, bestMax, picks: allPicks, unders });
  console.log('h2h:', ev.name, sides.map(s => s.players.filter(p => p.h2h.length).length + ' players with h2h').join(' / '));
}
writeJSON(OUTF, { updated: new Date().toISOString(), date: today, note: 'Last 5 games vs tonight\'s opponent (any team he was on), last 10 games overall, targets reached in most meetings, main role, and what changed. ESPN box scores.', injFull: INJ, games });
{ const ids = Object.keys(C.box); if (ids.length > 6000) for (const k of ids.sort((a, b) => C.box[a].d.localeCompare(C.box[b].d)).slice(0, ids.length - 6000)) delete C.box[k]; } // keep the cache bounded
writeJSON('data/sports/h2h_cache.json', C);
console.log('h2h: wrote', games.length, 'games; cached boxes', Object.keys(C.box).length);
