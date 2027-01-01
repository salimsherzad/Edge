// NBA PLAYERS · WHO TO TRUST (v11.86, Salim Dec 9): every game of the day, every player of both teams (expected starters + bench), split
// into 3 groups from real ESPN box scores (no AI, no guessing):
//   STARS (don't trust): each team's top 2 scorers over the last 10 games (15+ pts), or anyone at 22+ a game. They sit on top of the
//     betting apps, their lines are set high, and they "mess up everything".
//   STEADY (bet these): not a star, plays (8+ of the team's last 10 games), steady minutes (12+ a game, swing small), and clears at least one
//     line in 8+ of the last 10 team games (a DNP counts as a miss). Even a bench guy who makes 5+ points almost every night is here.
//   SHAKY (can't trust): low or swinging minutes, misses games, no line he clears 8/10, or questionable tonight.
//   OUT: listed out / doubtful tonight.
// "Playing more": last 3 games' minutes vs his last-10 average (+4 or more = up). Starters = ESPN depth chart (first at each position),
// marked confirmed once ESPN posts the game's starting lineup. Writes data/sports/nba_players.json. Usage: node scripts/nba_players.mjs
import { getJSON, sleep, writeJSON } from './lib.mjs';
import { roster, lastGames } from './nba.mjs';
import { fullInjuries } from './espn_inj.mjs';

const SITE = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba';
const avg = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0;
const sd = a => { const m = avg(a); return a.length ? Math.sqrt(avg(a.map(x => (x - m) ** 2))) : 0; };
const LINES = [['pts', 'pts', g => g.pts, 5], ['reb', 'reb', g => g.reb, 3], ['ast', 'ast', g => g.ast, 2], ['tpm', '3s', g => g.tpm, 1], ['pra', 'PRA', g => g.pts + g.reb + g.ast, 8]];

async function teamLast10(teamId) { // ids of the team's last 10 completed games
  const j = await getJSON(`${SITE}/teams/${teamId}/schedule`); await sleep(120);
  return (j.events || []).filter(e => e.competitions && e.competitions[0].status.type.completed).sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).slice(0, 10).map(e => String(e.id));
}
async function starters(teamId, eventSummary) {
  // confirmed lineup (ESPN posts it near tip): boxscore.players[].statistics[].athletes[].starter
  const bt = ((eventSummary && eventSummary.boxscore && eventSummary.boxscore.players) || []).find(t => String(t.team && t.team.id) === String(teamId));
  const conf = bt ? (bt.statistics || []).flatMap(s => s.athletes || []).filter(a => a.starter).map(a => String(a.athlete.id)) : [];
  if (conf.length === 5) return { ids: conf, confirmed: true };
  try { const j = await getJSON(`${SITE}/teams/${teamId}/depthcharts`); await sleep(120); const P = (j.depthchart && j.depthchart[0] && j.depthchart[0].positions) || {};
    const ids = []; for (const k of ['pg', 'sg', 'sf', 'pf', 'c']) { const a = (P[k] && P[k].athletes) || []; const x = a.find(z => !ids.includes(String(z.id)) && !(z.injuries || []).some(i => /out/i.test(i.status || ''))); if (x) ids.push(String(x.id)); }
    return { ids, confirmed: false }; } catch { return { ids: [], confirmed: false }; }
}

function grade(p, teamIds) {
  const G = p.games, byId = new Map(G.map(g => [String(g.id), g])), seq = teamIds.map(id => byId.get(id) || null), played = seq.filter(g => g && g.min > 0);
  const mins = played.map(g => g.min), mAvg = avg(mins), mSd = sd(mins), last3 = played.slice(0, 3).map(g => g.min);
  const lines = []; for (const [k, nm, f, lo] of LINES) { let best = null; const vals = seq.map(g => (g && g.min > 0 ? f(g) : -1));
    for (let t = lo; t <= Math.max(lo, ...vals); t++) { const h = vals.filter(v => v >= t).length; if (h >= 8) best = { stat: nm, t, hit: h, of: seq.length }; } if (best) lines.push(best); }
  const main = lines.find(l => l.stat === 'pts') || lines.find(l => l.stat === 'PRA') || lines[0] || null;
  return { gp: played.length, of: seq.length, min: +mAvg.toFixed(1), minLo: mins.length ? Math.min(...mins) : 0, minHi: mins.length ? Math.max(...mins) : 0, minSwing: +(mSd / Math.max(1, mAvg)).toFixed(2),
    trend: last3.length >= 2 ? +(avg(last3) - mAvg).toFixed(1) : 0, pts: +avg(played.map(g => g.pts)).toFixed(1), reb: +avg(played.map(g => g.reb)).toFixed(1), ast: +avg(played.map(g => g.ast)).toFixed(1),
    lines: lines.sort((a, b) => b.hit - a.hit || b.t - a.t).slice(0, 3), main, last5pts: played.slice(0, 5).map(g => g.pts) };
}

const ev = (await getJSON(`${SITE}/scoreboard`)).events || [];
const out = { updated: new Date().toISOString(), date: ev[0] ? ev[0].date.slice(0, 10) : null, rules: 'Stars = top 2 scorers per team (15+) or 22+ a game. Steady = not a star, played 8+ of last 10, 12+ min with small swing, clears a line 8+/10 (DNP = miss). Shaky = the rest. Out = out/doubtful tonight.', games: [] };
for (const e of ev) {
  const comp = e.competitions[0], st = comp.status.type; let summ = null; try { summ = await fullInjuries(await getJSON(`${SITE}/summary?event=${e.id}`), async u => { try { return await getJSON(u); } catch (x) { return null; } }); await sleep(120); } catch { }
  const inj = {}; for (const t of (summ && summ.injuries) || []) for (const x of t.injuries || []) { const id = x.athlete && String(x.athlete.id); if (id) inj[id] = x.status || 'injured'; }
  const game = { id: e.id, name: e.name, short: e.shortName, start: e.date, state: st.state, teams: [] };
  for (const c of comp.competitors.sort((a, b) => (a.homeAway === 'away' ? -1 : 1))) {
    const tid = c.team.id; let R = [], T10 = [], SP = { ids: [], confirmed: false };
    try { [R, T10, SP] = [await roster(tid), await teamLast10(tid), await starters(tid, summ)]; } catch (err) { console.log('team error', c.team.abbreviation, err.message); }
    const P = [];
    for (const a of R) { let games = []; try { games = await lastGames(a.id, 25); } catch { } const g = grade({ games }, T10); P.push({ id: a.id, name: a.name, pos: a.pos, status: inj[a.id] || a.inj || '', starter: SP.ids.includes(a.id), ...g }); }
    const top2 = P.filter(p => p.gp >= 3).sort((a, b) => b.pts - a.pts).slice(0, 2).filter(p => p.pts >= 15).map(p => p.id);
    for (const p of P) { const why = [], out = /out|doubtful/i.test(p.status);
      if (out) { p.group = 'out'; p.why = p.status; continue; }
      if (top2.includes(p.id) || p.pts >= 22) { p.group = 'star'; p.why = `star: ${p.pts} pts a game, top of his team: lines set high, often misses`; continue; }
      if (p.gp < 8) why.push(`played ${p.gp} of last ${p.of}`); if (p.min < 12) why.push(`only ${p.min} min`); if (p.minSwing > 0.3) why.push(`minutes swing ${p.minLo}-${p.minHi}`);
      if (!p.main) why.push('no line he clears 8/10'); if (/question|day-to-day|probable/i.test(p.status)) why.push(p.status.toLowerCase());
      p.group = why.length ? 'shaky' : 'steady'; p.why = why.length ? why.join(', ') : `steady: ${p.min} min, clears ${p.main.t}+ ${p.main.stat} in ${p.main.hit}/${p.main.of}`; }
    const ord = { star: 0, steady: 1, shaky: 2, out: 3 };
    P.sort((a, b) => (b.starter - a.starter) || ord[a.group] - ord[b.group] || b.min - a.min);
    game.teams.push({ id: tid, abbr: c.team.abbreviation, name: c.team.displayName, home: c.homeAway === 'home', startersConfirmed: SP.confirmed, players: P.filter(p => p.gp > 0 || p.starter || p.status) });
    console.log(e.shortName, c.team.abbreviation, P.length, 'players');
  }
  out.games.push(game);
}
writeJSON('data/sports/nba_players.json', out); console.log('nba players done', out.games.length, 'games');
