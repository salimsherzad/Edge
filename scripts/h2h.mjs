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
const SITE = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba';
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const seasonEnd = (() => { const [y, m] = today.split('-').map(Number); return m >= 8 ? y + 1 : y; })(); // ESPN season = the year it ends
const num = x => { const v = parseFloat(x); return isFinite(v) ? v : 0; };
const C = readJSON('data/sports/h2h_cache.json', { box: {}, sched: {} });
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
      P.push([a.athlete.id, tb.team.id, a.starter ? 1 : 0, num(v[ix('MIN')]), num(v[ix('PTS')]), num(v[ix('REB')]), num(v[ix('AST')]), num(String(v[ix('3PT')] || '0').split('-')[0])]); } }
  const b = { d: comp.date.slice(0, 10), teams, P }; C.box[id] = b; await sleep(60); return b; }
// main role that night: the stat furthest above a typical rotation player (about 12 pts / 6 reb / 4.5 ast)
const role = (p, r, a) => { const s = [['points', p / 12], ['rebounds', r / 6], ['assists', a / 4.5]].sort((x, y) => y[1] - x[1]); return s[0][0]; };
const STEP = { pts: [5, 10, 15, 20, 25, 30, 35], reb: [2, 4, 6, 8, 10, 12, 14], ast: [2, 3, 4, 6, 8, 10], tpm: [1, 2, 3, 4, 5] };
const target = (vals, k, miss = 1) => { if (!vals.length) return null; const need = vals.length >= 4 ? vals.length - miss : vals.length; let best = null;
  for (const t of STEP[k]) if (vals.filter(v => v >= t).length >= need) best = t; return best ? { t: best, hit: vals.filter(v => v >= best).length, of: vals.length } : null; };
const avg = (a, k) => a.length ? +(a.reduce((s, x) => s + x[k], 0) / a.length).toFixed(1) : null;

const track = readJSON('data/sports/tracker/games.json', { rows: [] }).rows.filter(r => !r.dnp && r.min);
const recentOf = name => track.filter(r => r.p === name).sort((a, b) => b.d.localeCompare(a.d)).slice(0, 10).map(r => ({ d: r.d, opp: r.opp, ha: r.ha, st: r.st, min: r.min, pts: r.pts, reb: r.reb, ast: r.ast, tpm: r.tpm }));

const sb = await gj(`${SITE}/scoreboard?dates=${today.replace(/-/g, '')}`); const games = [];
for (const ev of (sb && sb.events) || []) {
  const comp = ev.competitions[0], cs = comp.competitors; if (cs.length !== 2) continue;
  const summ = await gj(`${SITE}/summary?event=${ev.id}`); const inj = {}; for (const t of (summ && summ.injuries) || []) for (const i of t.injuries || []) inj[i.athlete.id] = i.status || 'Out';
  const sides = [];
  for (const c of cs) { const me = c.team.id, them = cs.find(x => x !== c).team.id, sched = await schedule(them), ros = await gj(`${SITE}/teams/${me}/roster`);
    const players = ((ros && ros.athletes) || []).map(a => ({ id: a.id, name: a.displayName, pos: (a.position && a.position.abbreviation) || '', num: a.jersey || '', status: inj[a.id] || null, h2h: [] }));
    const want = new Map(players.map(p => [p.id, p]));
    for (let i = 0; i < sched.length && i < 400; i += 6) { if (![...want.values()].some(p => p.h2h.length < 5)) break;
      const bx = await Promise.all(sched.slice(i, i + 6).map(e => box(e.id)));
      for (const b of bx) { if (!b) continue; for (const [pid, tid, st, min, pts, reb, ast, tpm] of b.P) { const p = want.get(pid); if (!p || p.h2h.length >= 5 || tid === them) continue;
        const my = b.teams[tid], op = b.teams[them]; if (!op) continue; p.h2h.push({ d: b.d, tm: my.a, res: `${my.w ? 'W' : 'L'} ${my.s}-${op.s}`, st, min, pts, reb, ast, tpm, role: role(pts, reb, ast) }); } } }
    sides.push({ id: me, abbr: c.team.abbreviation, name: c.team.displayName, home: c.homeAway === 'home', players }); }
  // series: last 5 meetings of the two teams
  const s0 = await schedule(sides[0].id), series = [];
  for (const e of s0) { if (series.length >= 5) break; if (!e.t.includes(sides[1].id)) continue; const b = await box(e.id); if (!b) continue; const T = Object.values(b.teams); series.push({ d: b.d, score: T.map(t => `${t.a} ${t.s}`).join(' - '), win: (T.find(t => t.w) || {}).a }); }
  // per player summary + changes
  const keyOut = side => side.players.filter(p => p.status && /out/i.test(p.status)).map(p => ({ p, r: recentOf(p.name) })).filter(x => x.r.length && avg(x.r, 'pts') >= 14).map(x => x.p.name);
  for (const S of sides) { const O = sides.find(x => x !== S), mineOut = keyOut(S), theirOut = keyOut(O);
    S.out = S.players.filter(p => p.status).map(p => `${p.name} (${p.status})`);
    for (const p of S.players) { const g = p.h2h, r10 = recentOf(p.name), r = r10.slice(0, 5); p.recent = r10; // r = last 5 (form), r10 = last 10
      const line = a => a.length ? { n: a.length, pts: avg(a, 'pts'), reb: avg(a, 'reb'), ast: avg(a, 'ast'), tpm: avg(a, 'tpm'), min: avg(a, 'min'), started: a.filter(x => x.st).length } : null;
      p.form = { l5: line(r), l10: line(r10), targets10: ['pts', 'reb', 'ast', 'tpm'].map(k => [k, target(r10.map(x => x[k]), k, r10.length >= 8 ? 2 : 1)]).filter(([, t]) => t).map(([k, t]) => ({ k, ...t })) };
      const roles = {}; for (const x of g) roles[x.role] = (roles[x.role] || 0) + 1; const top = Object.entries(roles).sort((a, b) => b[1] - a[1]);
      p.sum = g.length ? { pts: avg(g, 'pts'), reb: avg(g, 'reb'), ast: avg(g, 'ast'), tpm: avg(g, 'tpm'), min: avg(g, 'min'), started: g.filter(x => x.st).length, n: g.length,
        role: top[0][0], roleSame: top.length === 1, roles: top.map(([k, v]) => `${k} ${v}x`).join(', '),
        targets: ['pts', 'reb', 'ast', 'tpm'].map(k => [k, target(g.map(x => x[k]), k)]).filter(([, t]) => t).map(([k, t]) => ({ k, ...t })) } : null;
      const ch = [], up = s => ch.push({ s, d: 1 }), dn = s => ch.push({ s, d: -1 }), nt = s => ch.push({ s, d: 0 });
      if (p.status) (/out/i.test(p.status) ? dn : nt)(`${p.status} tonight (injury report)`);
      if (r.length && g.length) { const rm = avg(r, 'min'), hm = p.sum.min, rs = r.filter(x => x.st).length >= 3, hs = p.sum.started >= Math.ceil(g.length / 2);
        if (rs && !hs) up('Starting now; came off the bench in most of these games → more minutes'); if (!rs && hs) dn('Coming off the bench now; started most of these games → fewer minutes');
        if (rm - hm >= 5) up(`Playing more lately (${rm} min vs ${hm} in these games)`); if (hm - rm >= 5) dn(`Playing less lately (${rm} min vs ${hm} in these games)`);
        const rp = avg(r, 'pts'); if (rp - p.sum.pts >= 5) up(`Scoring more lately (${rp} pts last 5 vs ${p.sum.pts} in these games)`); if (p.sum.pts - rp >= 5) dn(`Scoring less lately (${rp} pts last 5 vs ${p.sum.pts} in these games)`);
        const other = [...new Set(g.filter(x => x.tm !== S.abbr).map(x => x.tm))]; if (other.length) nt(`Some of these games were with ${other.join('/')}: different team, different role now`); }
      if (!/out/i.test(p.status || '') && r.length && avg(r, 'min') >= 20) { const tm = mineOut.filter(n => n !== p.name); if (tm.length) up(`Teammate${tm.length > 1 ? 's' : ''} out: ${tm.join(', ')} → more shots/usage possible`); if (theirOut.length) up(`Opponent missing ${theirOut.join(', ')}`); }
      p.changes = ch; }
    S.players.sort((a, b) => (b.recent.length ? avg(b.recent, 'min') : -1) - (a.recent.length ? avg(a.recent, 'min') : -1)); }
  games.push({ id: ev.id, name: ev.name, time: ev.date, series, teams: sides });
  console.log('h2h:', ev.name, sides.map(s => s.players.filter(p => p.h2h.length).length + ' players with h2h').join(' / '));
}
writeJSON('data/sports/h2h.json', { updated: new Date().toISOString(), date: today, note: 'Last 5 games vs tonight\'s opponent (any team he was on), last 10 games overall, targets reached in most meetings, main role, and what changed. ESPN box scores.', games });
{ const ids = Object.keys(C.box); if (ids.length > 6000) for (const k of ids.sort((a, b) => C.box[a].d.localeCompare(C.box[b].d)).slice(0, ids.length - 6000)) delete C.box[k]; } // keep the cache bounded
writeJSON('data/sports/h2h_cache.json', C);
console.log('h2h: wrote', games.length, 'games; cached boxes', Object.keys(C.box).length);
