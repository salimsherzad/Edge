// NFL HEAD-TO-HEAD · THIS WEEK'S GAMES (v12.82, Dec 20, Fable builder, target T0 "other leagues"; Salim's Dec 11 spec, now for football).
// Runs in the sports robot. For every NFL game of the week that has not started: both teams' quarterbacks, runners and catchers one by one:
//  - his LAST 5 GAMES AGAINST THIS OPPONENT (the 5 most recent, whatever their date, on any team he was on) with date, team and result,
//    his averages in them and the targets he reached in most of them;
//  - his last 5 games overall and his season average;
//  - "what changed": injury report, a different team or a different quarterback than in those games, teammates out, getting the ball more
//    or less lately, the opponent's defense this season (yards given up, rank of 32), the sportsbook line; each with the size MEASURED on
//    every past game in the file when the test found one (scripts/nfl_h2h_lib.mjs measure), and "no clear effect found" when it did not.
// Data: ESPN (free): box scores in data/sports/nfl/box.json.gz (scripts/nfl_box.mjs, topped up here), rosters with positions and injury
// status, the week's games and lines. Output: data/sports/nfl_h2h.json (app: Sports > NFL > "Head-to-head · this week").
// A game that has started keeps the card it had before kick-off. Facts for Salim to weigh: no pick, no bet, nothing is traded.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, readJSON, getJSON } from './lib.mjs';
import { readBox, writeBox, missingIds, addGames, pool, API, P, nyDay } from './nfl_box.mjs';
import { r1, roleOf, roleFrom, indexBox, lineOf, avgOf, targetsOf, defenseRanks, rankWord, measure, measuredFor, M_ROLES, M_CONDS, nextWeek } from './nfl_h2h_lib.mjs';
const OUT = 'data/sports/nfl_h2h.json', now = Date.now(), prev = readJSON(OUT, null);
const SB = await getJSON(`${API}/scoreboard`), season = SB.season && SB.season.year, stype = SB.season && SB.season.type, week = SB.week && SB.week.number;
// WEEK ROLL-OVER (v13.52): ESPN's plain scoreboard stays on the finished week until Tuesday / Wednesday. Once every game of that week
// is over, read the NEXT week's games (nextWeek) so the cards, the model chances and the price check cover Thursday's game from Monday
// night on. Box scores still top up from the finished week (stype / week); only the cards use the next week (showType / showWeek).
let SBW = SB, showType = stype, showWeek = week;
if (season && (SB.events || []).length && !(SB.events || []).some(e => { const st = (((e.competitions || [])[0] || {}).status || {}).type || {}; return st.state === 'pre' || st.state === 'in'; })) { const nw = nextWeek(stype, week);
  if (nw) try { const N = await getJSON(`${API}/scoreboard?dates=${season}&seasontype=${nw[0]}&week=${nw[1]}`); if ((N.events || []).some(e => ((((e.competitions || [])[0] || {}).status || {}).type || {}).state === 'pre')) { SBW = N; showType = nw[0]; showWeek = nw[1]; console.log(`nfl h2h: week ${week} is over, showing ${nw[0] === 3 ? 'playoff round' : 'week'} ${nw[1]}`); } } catch (e) { console.log('nfl h2h: next week not read', String(e.message || e).slice(0, 80)); } }

// ---------- 1. box scores: add finished games the file does not have yet ----------
const B = readBox(); let added = 0;
if (Object.keys(B.games).length < 200) { for (let s = season - 4; s <= season; s++) added += (await addGames(B, await missingIds(B, s))).ok; } // file lost: fill it again (about 30 s)
else if (season && week) { const pages = [[stype, week]]; if (week > 1) pages.push([stype, week - 1]); else if (stype === 3) pages.push([2, 18]); added = (await addGames(B, await missingIds(B, season, pages))).ok; }
if (added) { B.updated = new Date(now).toISOString(); writeBox(B); }
const I = indexBox(B), DEF = defenseRanks(I.games, season), MEAS = measure(I.games);

// ---------- 2. this week's games that have not started ----------
const evs = (SBW.events || []).map(e => ({ e, c: e.competitions[0] })).filter(x => x.c && x.c.competitors.length === 2 && !x.c.competitors.some(t => ['31', '32'].includes(String(t.team.id))));
const pre = evs.filter(x => x.c.status.type.state === 'pre'), live = evs.filter(x => x.c.status.type.state === 'in');
const rosters = new Map();
await pool([...new Set(pre.flatMap(x => x.c.competitors.map(t => String(t.team.id))))], 6, async id => { try { const j = await getJSON(`${API}/teams/${id}/roster`), m = new Map();
  for (const g of j.athletes || []) for (const a of g.items || []) { const inj = (a.injuries || [])[0], st = g.position === 'injuredReserveOrOut' ? (inj && inj.status) || 'Out' : g.position === 'practiceSquad' ? 'Practice squad' : g.position === 'suspended' ? 'Suspended' : (inj && inj.status) || null;
    m.set(String(a.id), { name: a.displayName, pos: a.position && a.position.abbreviation, num: a.jersey || '', status: st && st !== 'Active' ? st : null }); }
  rosters.set(id, m); } catch (e) { console.log('nfl h2h: roster failed', id, String(e.message || e).slice(0, 80)); } });
const isOut = st => /out|injured reserve|doubtful|suspend|practice squad|physically unable|non-football/i.test(st || '');
const pct = v => (v > 0 ? '+' : '') + v + '%', SHOW = 3; // a measured line is written on a card only when it moved yards 3%+ (the table in the app lists every row)

function teamOf(tc, oc, odds) { const id = String(tc.team.id), oid = String(oc.team.id), abbr = tc.team.abbreviation, oabbr = oc.team.abbreviation, R = rosters.get(id) || null;
  const tg = (I.byT.get(id) || []).filter(g => g.s === season), last4 = tg.slice(0, 4), last4ids = new Set(last4.map(g => g.id)), last2ids = new Set(tg.slice(0, 2).map(g => g.id));
  // everyone who touched the ball for this team this season, with his games (newest first) for this team
  const mine = new Map(); for (const g of tg) { const ti = g.tm.findIndex(t => t[0] === id); for (const r of g.p) if (r[P.ti] === ti) { if (!mine.has(r[P.id])) mine.set(r[P.id], []); mine.get(r[P.id]).push({ g, r }); } }
  const cand = []; for (const [pid, es] of mine) { const ro = R ? R.get(pid) : null; if (R && !ro) continue; // not on the roster any more
    const l5 = es.slice(0, 5), rows = l5.map(e => e.r), role = (ro && roleOf(ro.pos)) || roleFrom(rows); if (ro && ro.pos && !roleOf(ro.pos)) continue; // a lineman or defender with one trick play
    const per = k => rows.reduce((a, r) => a + r[k], 0) / rows.length, use = role === 'QB' ? per(P.att) : role === 'RB' ? per(P.car) + per(P.tgt) : per(P.tgt);
    const recent = es.some(e => last4ids.has(e.g.id)), status = ro ? ro.status : null;
    cand.push({ pid, es, role, use, recent, status, out: isOut(status), name: (ro && ro.name) || es[0].r[P.name], pos: (ro && ro.pos) || role, num: (ro && ro.num) || '', usePer: { att: per(P.att), car: per(P.car), tgt: per(P.tgt) } }); }
  const ok = c => (c.role === 'QB' ? c.use >= 10 : c.role === 'RB' ? c.use >= 5 : c.use >= 2.5);
  const qbs = cand.filter(c => c.role === 'QB' && ok(c)).sort((a, b) => (last2ids.has(b.es[0].g.id) ? b.es[0].r[P.att] : 0) - (last2ids.has(a.es[0].g.id) ? a.es[0].r[P.att] : 0) || b.use - a.use);
  const qbNow = qbs.find(c => !c.out) || null, qbSeason = [...cand].filter(c => c.role === 'QB').sort((a, b) => b.es.reduce((s, e) => s + e.r[P.att], 0) - a.es.reduce((s, e) => s + e.r[P.att], 0))[0] || null;
  const pick = (role, n) => cand.filter(c => (role === 'WR' ? c.role === 'WR' || c.role === 'TE' : c.role === role) && ok(c) && c.recent && !c.out).sort((a, b) => b.use - a.use).slice(0, n);
  const shown = [...(qbNow ? [qbNow] : []), ...pick('RB', 3), ...pick('WR', 7)];
  // teammates who carried a real load in the team's last 4 games and are out now
  const gone = cand.filter(c => c.out && c.recent && ok(c));
  const sp = odds && odds.spread != null ? (tc.homeAway === 'home' ? odds.spread : -odds.spread) : null, D = DEF[oid] || {};
  const players = shown.map(c => { const role = c.role, all = I.byP.get(c.pid) || [], vs = all.filter(e => e.g.tm[1 - e.r[P.ti]][0] === oid).slice(0, 5), h2h = vs.map(e => lineOf(e, role)), recent = all.slice(0, 5).map(e => lineOf(e, role));
    const seasonLines = c.es.map(e => lineOf(e, role)), ch = [], add = (s, d = 0) => ch.push({ s, d });
    if (c.status) add(`${c.status} this week (injury report)`, isOut(c.status) ? -1 : 0);
    const other = [...new Set(h2h.filter(x => x.tm !== abbr).map(x => x.tm))]; if (other.length) add(`Some of these games were with ${other.join(' / ')}: different team, different role now`);
    // a different quarterback than in those games (for runners and catchers), and the usual quarterback missing
    if (role !== 'QB' && qbNow) { const thr = vs.filter(e => e.g.tm[e.r[P.ti]][0] === id).map(e => { const ti = e.r[P.ti]; return e.g.p.filter(r => r[P.ti] === ti).sort((a, b) => b[P.att] - a[P.att])[0]; }).filter(r => r && r[P.att] >= 10);
      const diff = thr.filter(r => r[P.id] !== qbNow.pid); if (thr.length && diff.length * 2 > thr.length) add(`Different quarterback now: ${[...new Set(diff.map(r => r[P.name]))].join(' / ')} threw in ${thr.length === 1 ? 'that game' : `${diff.length} of these ${thr.length} games`}, ${qbNow.name} throws now`);
      if (qbSeason && qbSeason.pid !== qbNow.pid && qbSeason.out) add(`${abbr}'s usual quarterback ${qbSeason.name} is out; ${qbNow.name} throws (the passing game can look different)`); }
    // getting the ball more or less lately: last 3 games vs his games before them this season
    { const k = role === 'QB' ? 'att' : role === 'RB' ? 'car' : 'tgt', word = role === 'QB' ? 'passes' : role === 'RB' ? 'carries' : 'targets', a = seasonLines.slice(0, 3), b = seasonLines.slice(3);
      if (a.length === 3 && b.length >= 3) { const x = a.reduce((s, v) => s + v[k], 0) / 3, y = b.reduce((s, v) => s + v[k], 0) / b.length; if (Math.abs(x - y) >= 2 && Math.abs(x - y) >= 0.25 * Math.max(y, 1)) add(`${role === 'QB' ? (x > y ? 'Throwing more' : 'Throwing less') : x > y ? 'Getting the ball more' : 'Getting the ball less'} lately (${r1(x)} ${word} a game in his last 3 vs ${r1(y)} before)`, x > y ? 1 : -1); } }
    // teammates out: the same job, so some of their work can come his way (a plain reason, not measured)
    for (const g of gone) { if (g.pid === c.pid) continue; if (role === 'RB' && g.role === 'RB') add(`${g.name} out (${r1(g.usePer.car)} carries a game) → more carries possible`, 1);
      else if ((role === 'WR' || role === 'TE') && (g.role === 'WR' || g.role === 'TE')) add(`${g.name} out (${r1(g.usePer.tgt)} targets a game) → more targets possible`, 1); }
    // the opponent's defense this season, with the measured size when the test found one
    { const kind = role === 'RB' ? 'rush' : 'pass', d = D[kind], what = kind === 'rush' ? 'rushing yards' : 'passing yards', who = role === 'QB' ? 'quarterbacks' : role === 'RB' ? 'runners' : 'catchers';
      if (d) { const cond = d.r <= 8 ? 'easy' : d.r > d.of - 8 ? 'tough' : null, m = cond ? measuredFor(MEAS, role, cond) : null, base = cond ? `${oabbr} gives up ${cond === 'easy' ? 'a lot of' : 'few'} ${what}: #${d.r} of ${d.of} (${d.avg} a game, ${rankWord(d)})` : `${oabbr} defense, ${what}: #${d.r} of ${d.of} (${d.avg} a game, ${rankWord(d)})`;
        if (!cond) add(`${base}: no clear matchup edge`); else if (m && m.verdict !== 'no') add(`${base} → ${who} made ${pct(m.pct)} yards vs their own average against such defenses (measured${m.verdict === 'leans' ? ', likely' : ''})`, cond === 'easy' ? 1 : -1); else add(`${base}; no clear effect found on past games (tested)`); } }
    // the sportsbook line: big favorite / underdog, high / low total
    if (sp != null && Math.abs(sp) >= 7) { const cond = sp < 0 ? 'fav' : 'dog', m = measuredFor(MEAS, role, cond), base = `${abbr} is a big ${sp < 0 ? 'favorite' : 'underdog'} (${sp > 0 ? '+' : ''}${sp})`;
      if (m && m.verdict !== 'no') add(`${base} → ${role === 'QB' ? 'quarterbacks' : role === 'RB' ? 'runners' : 'catchers'} made ${pct(m.pct)} yards vs their own average in such games (measured${m.verdict === 'leans' ? ', likely' : ''})`, m.pct > 0 ? 1 : -1); else add(`${base}; no clear effect on his yards found on past games (tested)`); }
    if (odds && odds.total != null && (odds.total >= 47.5 || odds.total <= 40.5)) { const cond = odds.total >= 47.5 ? 'high' : 'low', m = measuredFor(MEAS, role, cond), base = `${cond === 'high' ? 'High' : 'Low'}-scoring game expected (total ${odds.total})`;
      if (m && m.verdict !== 'no' && Math.abs(m.pct) >= SHOW) add(`${base} → ${role === 'QB' ? 'quarterbacks' : role === 'RB' ? 'runners' : 'catchers'} made ${pct(m.pct)} yards vs their own average in such games (measured${m.verdict === 'leans' ? ', likely' : ''})`, m.pct > 0 ? 1 : -1); }
    return { id: c.pid, name: c.name, pos: c.pos, role, num: c.num, status: c.status, h2h, recent, sum: avgOf(h2h, role), l5: avgOf(recent, role), season: avgOf(seasonLines, role), targets: targetsOf(h2h, role), targets5: targetsOf(recent, role), changes: ch }; });
  const context = []; if (qbNow) context.push(`Quarterback this week: ${qbNow.name}${qbNow.status ? ' (' + qbNow.status + ')' : ''}${qbSeason && qbSeason.pid !== qbNow.pid ? `; ${qbSeason.name} threw most of the season${qbSeason.status ? ' (' + qbSeason.status + ')' : ''}` : ''}`);
  if (D.pass && D.rush) context.push(`${oabbr} defense this season: passing yards #${D.pass.r} of ${D.pass.of} (${D.pass.avg} a game), rushing yards #${D.rush.r} of ${D.rush.of} (${D.rush.avg} a game). #1 = gives up the most.`);
  if (!R) context.push('Roster not read this run: positions and injury status may be missing.');
  return { id, abbr, name: tc.team.displayName, home: tc.homeAway === 'home', out: gone.map(g => `${g.name} (${g.pos}, ${g.status})`), context, players }; }

const games = []; for (const { e, c } of pre) { try { const o = (c.odds || [])[0] || null, home = c.competitors.find(t => t.homeAway === 'home'), away = c.competitors.find(t => t.homeAway === 'away');
    const m = o ? /^([A-Z]{2,4})\s+(-?\d+(?:\.\d+)?)$/.exec(String(o.details || '').trim()) : null, hs = m ? (m[1] === home.team.abbreviation ? -Math.abs(+m[2]) : Math.abs(+m[2])) : null;
    const odds = o ? { line: o.details || null, total: o.overUnder != null ? +o.overUnder : null, spread: hs, fav: hs == null || hs === 0 ? null : hs < 0 ? 'home' : 'away' } : null;
    const hid = String(home.team.id), aid = String(away.team.id), series = (I.byT.get(hid) || []).filter(g => g.tm.some(t => t[0] === aid)).slice(0, 5).map(g => { const w = g.tm[0][2] === g.tm[1][2] ? 'tie' : g.tm[0][2] > g.tm[1][2] ? g.tm[0][1] : g.tm[1][1]; return { d: g.d, score: `${g.tm[0][1]} ${g.tm[0][2]} - ${g.tm[1][1]} ${g.tm[1][2]}`, win: w }; });
    games.push({ id: e.id, name: e.name, short: e.shortName, time: c.date, day: nyDay(c.date), odds, series, teams: [teamOf(home, away, odds), teamOf(away, home, odds)] }); } catch (err) { console.log('nfl h2h: game failed', e.shortName, String(err && err.message || err).slice(0, 120)); } }
for (const { e } of live) { const old = prev && (prev.games || []).find(g => g.id === e.id); if (old) games.push({ ...old, started: 1 }); } // started: keep the card as it was before kick-off
games.sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0));

const rule = 'For every past game of a player with 4+ earlier games that season and a real job (quarterback 20+ passes a game, runner 8+ carries, catcher 4+ targets): his yards that day next to his own average before that day; the condition is only what was known before the game. HOLDS = 3+ seasons, the same direction in every season, 2%+ overall. LEANS = all seasons but one. Otherwise NOT CLEAR.';
const seasons = [...new Set(I.games.map(g => g.s))].sort();
fs.writeFileSync(path.join(ROOT, OUT), JSON.stringify({ updated: new Date(now).toISOString(), season, week: showWeek, weekName: showType === 3 ? 'Playoffs, round ' + showWeek : 'Week ' + showWeek,
  note: 'Each player\'s last 5 games vs this week\'s opponent (any team he was on), his last 5 games, the targets he reached in most of them, and what changed. ESPN box scores. Facts to weigh, not picks.',
  box: { games: I.games.length, from: seasons[0], to: seasons[seasons.length - 1], added }, games,
  measured: { rule, roles: M_ROLES, conds: M_CONDS, rows: MEAS, games: I.games.filter(g => g.t === 2).length } }) + '\n'); // one line: the file is read by the app on a phone
console.log(`nfl h2h: ${showType === 3 ? 'playoff round' : 'week'} ${showWeek}, ${games.length} games not finished (${pre.length} not started, ${live.length} going), ${games.reduce((s, g) => s + g.teams.reduce((a, t) => a + t.players.length, 0), 0)} players, ${added} box scores added (${I.games.length} on file), ${MEAS.filter(r => r.verdict === 'holds').length} measured reasons hold`);
