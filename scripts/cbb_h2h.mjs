// COLLEGE BASKETBALL HEAD-TO-HEAD · TODAY'S GAMES (v13.02, Dec 23, Fable builder, target T0 "other leagues"; Salim's Dec 11 spec, now for
// men's college basketball). Runs in the sports robot. For today's games that have not started (tomorrow's when today's are under way or
// over), both teams' 7 players with the most minutes, one by one:
//  - his LAST 5 GAMES AGAINST THIS OPPONENT (the most recent ones on file, whatever their date, on any team he was on) with date, result,
//    started or bench, and the targets he reached in most of them;
//  - his last 5 games overall, his season line and his main job (PTS / REB / AST);
//  - "what changed": starting now or back on the bench, more or fewer minutes lately, just back after missing games, a different school
//    than in those games; and for the whole team: regulars who stopped playing, what the opponent allows, the sportsbook line, rest.
// College has ~360 teams and they rarely meet: most players have 0-2 games against today's opponent, and the card says so plainly.
// Nothing is filled in advance: each run fetches the box scores it still misses for today's teams (top-25 teams first, then games with a
// sportsbook line), at most BUDGET per run, and keeps them (scripts/cbb_box.mjs), so every later run is small.
// Data: ESPN (free). Output: data/sports/cbb_h2h.json (app: Sports > NCAAB > "Head-to-head · today").
// Facts for Salim to weigh: no pick, no bet, nothing is traded.
// v13.63 (Dec 30): every note is now TESTED on the past college games on file, every run (scripts/cbb_notes_lib.mjs: the card and the test
// share the same condition functions). A note gets a color only when the test found its direction (REAL / LIKELY on points); a note the
// test did not find turns grey and says so. The whole table is written into the file as 'measured' (app: "What the notes are worth").
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, readJSON, getJSON } from './lib.mjs';
import { readBox, writeBox, boxSize, readSched, writeSched, teamGames, addGames, pool, API, P, nyDay } from './cbb_box.mjs';
import { r1, indexBox, abbrMap, lineOf, avgOf, targetsOf, roleOf, dayBefore, daysBetween, teamLine, fileAvg, orderGames, seasonOf } from './cbb_h2h_lib.mjs';
import { measureNotes, tested, startFlag, minFlag, missFlag, goneFresh, defFlag, spreadFlag, restFlag } from './cbb_notes_lib.mjs';
const OUT = 'data/sports/cbb_h2h.json', SKIP = 'data/sports/cbb/skip.json', now = Date.now(), prev = readJSON(OUT, null), today = nyDay(now);
const BUDGET = +process.env.CBB_BUDGET || 600, MAXG = 30, SHOWN = 7, PAST = 3, T0 = Date.now(), DEADLINE = T0 + 140e3;
const sbOf = d => getJSON(`${API}/scoreboard?dates=${d.replace(/-/g, '')}&groups=50&limit=400`);
const SB = await sbOf(today); let season = (SB.season && SB.season.year) || (((SB.events || [])[0] || {}).season || {}).year || null;
const evOf = sb => (sb.events || []).map(e => ({ e, c: e.competitions && e.competitions[0] })).filter(x => x.c && (x.c.competitors || []).length === 2 && [2, 3].includes(x.e.season && x.e.season.type));
let evs = evOf(SB), day = today;
if (!evs.some(x => x.c.status.type.state === 'pre')) { const tm = nyDay(now + 864e5); try { const S2 = await sbOf(tm), e2 = evOf(S2); if (e2.length) { evs = [...evs.filter(x => x.c.status.type.state === 'in'), ...e2]; day = tm; season = season || (S2.season && S2.season.year); } } catch (e) { } }
// A day with no college games at all (Dec 24-26) has no season on its scoreboard, and tomorrow's has it only on each game: take it from the
// games we show, else every game was left 'for a later run' and the box stayed empty (found Dec 26: 4 games waiting, 0 cards, all day).
season = season || seasonOf(evs.map(x => x.e));
const pre = evs.filter(x => x.c.status.type.state === 'pre'), live = evs.filter(x => x.c.status.type.state === 'in');
const rankOf = t => { const r = t.curatedRank && +t.curatedRank.current; return r >= 1 && r <= 25 ? r : null; };

// ---------- 1. box scores: fetch what is missing for today's teams, most interesting games first ----------
const B = readBox(), S = readSched(), skip = readJSON(SKIP, {}) || {}, have = id => !!B.games[id] || !!skip[id];
const mo = new Date(now).getUTCMonth(), types = mo === 2 || mo === 3 ? [2, 3] : [2]; // March / April: conference and national tournaments too
const curOf = new Map(); let schedDirty = false;
async function teamNeeds(id) { // this season's finished games (fresh every run) + earlier seasons (read once, kept)
  if (!curOf.has(id)) { try { curOf.set(id, await teamGames(id, season, types)); } catch (e) { curOf.set(id, null); } }
  S[id] = S[id] || {}; for (let s = season - PAST; s < season; s++) if (!S[id][s]) { try { S[id][s] = (await teamGames(id, s, [2, 3])).map(g => [g[0], g[1]]); schedDirty = true; } catch (e) { } }
  return curOf.get(id) || []; }
const order = orderGames(pre.map(x => ({ x, rank: x.c.competitors.some(rankOf), odds: !!(x.c.odds || [])[0], time: x.c.date })));
const chosen = [], want = new Set(); let left = BUDGET, waiting = 0;
for (const { x } of order) { if (!season || chosen.length >= MAXG || left <= 0 || Date.now() > DEADLINE) { waiting++; continue; }
  const [a, b] = x.c.competitors.map(t => String(t.team.id)), need = new Set();
  const [ga, gb] = await Promise.all([teamNeeds(a), teamNeeds(b)]);
  for (const g of [...ga, ...gb]) if (!have(g[0]) && !want.has(g[0])) need.add(g[0]);
  for (const [t, o] of [[a, b], [b, a]]) for (let s = season - PAST; s < season; s++) for (const g of (S[t] && S[t][s]) || []) if (g[1] === o && !have(g[0]) && !want.has(g[0])) need.add(g[0]); // earlier meetings of these two
  if (need.size > left) { waiting++; continue; } // too many box scores for this run: a later run takes it
  left -= need.size; for (const id of need) want.add(id); chosen.push(x); }
const got = want.size ? await addGames(B, [...want], skip) : { ok: 0, bad: 0 };
if (got.ok) writeBox(B);
if (schedDirty) writeSched(S);
if (got.bad) { fs.mkdirSync(path.join(ROOT, path.dirname(SKIP)), { recursive: true }); fs.writeFileSync(path.join(ROOT, SKIP), JSON.stringify(skip) + '\n'); }
const I = indexBox(B), AB = abbrMap(I.games), FA = season ? fileAvg(I.games, season) : null, nameOf = id => B.names[id] || 'Player ' + id;
for (const { c } of evs) for (const t of c.competitors) if (t.team && t.team.abbreviation) AB.set(String(t.team.id), t.team.abbreviation);
// the notes test on everything on file (about 2 s); if it ever fails the cards still come out, with untested grey notes
let MEAS = null; try { MEAS = measureNotes(I.games); } catch (e) { console.log('cbb h2h: notes test failed', String(e && e.message || e).slice(0, 120)); }
const T = (id, s, team) => tested(MEAS, id, s, team);

// ---------- 2. rosters (name, position, class year, jersey) ----------
const rosters = new Map();
await pool([...new Set(chosen.flatMap(x => x.c.competitors.map(t => String(t.team.id))))], 6, async id => { try { const j = await getJSON(`${API}/teams/${id}/roster`, 2), m = new Map();
  for (const a of j.athletes || []) { const inj = (a.injuries || [])[0], st = (inj && inj.status) || null; m.set(String(a.id), { name: a.displayName, pos: (a.position && a.position.abbreviation) || '', num: a.jersey || '', yr: (a.experience && a.experience.displayValue) || '', status: st && st !== 'Active' ? st : null }); }
  if (m.size >= 5) rosters.set(id, m); } catch (e) { console.log('cbb h2h: roster failed', id, String(e.message || e).slice(0, 80)); } });
const isOut = st => /out|suspend|season/i.test(st || ''), seasonName = s => `${s - 1}-${String(s).slice(2)}`;

// ---------- 3. one team's side of a game ----------
function teamOf(tc, oc, odds, gday, neutral) { const id = String(tc.team.id), oid = String(oc.team.id), abbr = tc.team.abbreviation || AB.get(id) || id, oabbr = oc.team.abbreviation || AB.get(oid) || oid, R = rosters.get(id) || null, home = tc.homeAway === 'home';
  const tg = (I.byT.get(id) || []).filter(g => g.s === season), last3 = new Set(tg.slice(0, 3).map(g => g.id)), pos = new Map(tg.map((g, i) => [g.id, i]));
  const mine = new Map(); for (const g of tg) { const ti = g.tm.findIndex(t => t[0] === id); for (const r of g.p) if (r[P.ti] === ti) { if (!mine.has(r[P.id])) mine.set(r[P.id], []); mine.get(r[P.id]).push({ g, r }); } }
  const cand = []; for (const [pid, es] of mine) { const ro = R ? R.get(pid) : null; if (R && !ro) continue; // not on the roster any more
    const l5 = es.slice(0, 5), per = k => l5.reduce((a, e) => a + e.r[k], 0) / l5.length, at = es.map(e => pos.get(e.g.id)); // at: which of the team's games he played (0 = the last one)
    cand.push({ pid, es, at, min: per(P.min), pts: per(P.pts), recent: es.some(e => last3.has(e.g.id)), status: ro ? ro.status : null, name: (ro && ro.name) || nameOf(pid), pos: (ro && ro.pos) || '', num: (ro && ro.num) || '', yr: (ro && ro.yr) || '' }); }
  const shown = cand.filter(c => c.recent && !isOut(c.status)).sort((a, b) => b.min - a.min).slice(0, SHOWN);
  // regulars (18+ minutes a game) who played in the team's last 10 games but not in its newest one(s)
  const gone = cand.filter(c => c.min >= 18 && c.at[0] >= 1 && c.at[0] < 10 && (c.at[0] >= 2 || isOut(c.status))).sort((a, b) => b.min - a.min).slice(0, 4);
  const players = shown.map(c => { const all = I.byP.get(c.pid) || [], vs = all.filter(e => e.g.tm[1 - e.r[P.ti]][0] === oid).slice(0, 5), h2h = vs.map(e => lineOf(e, AB)), recent = all.slice(0, 5).map(e => lineOf(e, AB)), sl = c.es.map(e => lineOf(e, AB));
    const ch = [], add = (s, d = 0) => ch.push({ s, d });
    if (c.status) add(`${c.status} (injury report)`, isOut(c.status) ? -1 : 0);
    const other = [...new Set(h2h.filter(x => x.tm !== abbr).map(x => x.tm))]; if (other.length) add(`Some of these games were with ${other.join(' / ')}: different school, different role now`);
    const before = all.find(e => e.g.tm[e.r[P.ti]][0] !== id); if (before && !other.length) add(`Played for ${AB.get(before.g.tm[before.r[P.ti]][0]) || before.g.tm[before.r[P.ti]][1]} before (${seasonName(before.g.s)})`);
    // starting now / back on the bench: his last 3 games vs his games before them
    { const sf = startFlag(sl), mf = minFlag(sl), put = t => add(t.s, t.d);
      if (sf === 'startNow') put(T(sf, `Starting now (started his last 3 games, came off the bench in most games before)`)); else if (sf === 'benchNow') put(T(sf, `Off the bench now (did not start his last 3 games, started most games before)`));
      if (mf) put(T(mf.id, `Playing ${mf.x > mf.y ? 'more' : 'less'} lately (${r1(mf.x)} minutes a game in his last 3 vs ${r1(mf.y)} before)`)); }
    // missed games: c.at = positions of his games in the team's list (0 = newest)
    { const ms = missFlag(c.at), first = ms.missed; if (first >= 1) { const t = T('missed', `Did not play in ${abbr}'s last ${first === 1 ? 'game' : first + ' games'}`); add(t.s, t.d); }
      if (ms.back) { const t = T('back', `Just back after missing ${ms.back.gap} games (${ms.back.k} game${ms.back.k > 1 ? 's' : ''} since): his minutes may still be limited`); add(t.s, t.d); } }
    const season_ = avgOf(sl);
    return { id: c.pid, name: c.name, pos: c.pos, num: c.num, yr: c.yr, status: c.status, role: roleOf(season_), starts: season_ ? `${season_.st} of ${season_.n}` : '', h2h, recent, sum: avgOf(h2h), l5: avgOf(recent), season: season_, targets: targetsOf(h2h), targets5: targetsOf(recent), changes: ch }; });
  // what is the same for the whole team today
  const context = [], ctx = (s, d = 0) => context.push({ s, d });
  for (const g of gone) { const n = g.at[0], base = `${g.name} (${r1(g.min)} minutes, ${r1(g.pts)} points a game) has not played in ${abbr}'s last ${n === 1 ? 'game' : n + ' games'}${g.status ? ' · ' + g.status : ''}`;
    if (n >= 5) ctx(`${base}: out for a while, the recent numbers of his teammates already include that.`, 0);
    else if (goneFresh(g.min, n)) { const t = T('mateOut', `${base}: if he is out again, his minutes and shots go to teammates`, 1); ctx(t.s, t.d); }
    else ctx(`${base}: if he is out again, his minutes and shots go to teammates (a one-game absence is not tested).`, 0); }
  const OL = teamLine(I.games, oid, season);
  if (OL && OL.n >= 4 && FA && FA.n >= 60) { const d = OL.pa - FA.pts, w = d >= 6 ? 'more than most' : d <= -6 ? 'fewer than most' : 'about average';
    const base = `${oabbr} allows ${OL.pa} points and ${OL.ra} rebounds a game this season (${OL.n} games): ${w} (teams in our files: ${FA.pts} points, ${FA.reb} rebounds). Not adjusted for how strong their opponents were`, fl = defFlag(OL.pa, FA.pts);
    if (fl) { const t = T(fl, base, 1); ctx(t.s, t.d); } else ctx(base + '.', 0); }
  { const fl = odds ? spreadFlag(odds.spread, home) : null; if (fl) { const t = T(fl, `${abbr} is a ${Math.abs(odds.spread)}-point ${fl === 'bigFav' ? 'favorite' : 'underdog'} (in a one-sided game the starters can sit late)`, 1); ctx(t.s, t.d); } }
  if (tg.length) { const rest = daysBetween(tg[0].d, gday), fl = restFlag(tg[0].d, gday); if (fl === 'b2b') { const t = T(fl, `${abbr} also played yesterday: second game in two days`, 1); ctx(t.s, t.d); } else if (fl === 'rest8') { const t = T(fl, `${abbr} has not played for ${rest} days`, 1); ctx(t.s, t.d); } }
  if (neutral) ctx('Neutral court: nobody is at home.');
  if (!R) ctx('Roster not read this run: positions and class years may be missing.');
  if (tg.length < 3) ctx(`Only ${tg.length} game${tg.length === 1 ? '' : 's'} of ${abbr} on file this season.`);
  return { id, abbr, name: tc.team.displayName || abbr, home: home && !neutral, rank: rankOf(tc), rec: ((tc.records || [])[0] || {}).summary || '', games: tg.length, context, players }; }

const games = []; for (const { e, c } of chosen) { try { const o = (c.odds || [])[0] || null, home = c.competitors.find(t => t.homeAway === 'home'), away = c.competitors.find(t => t.homeAway === 'away');
    const odds = o ? { line: o.details || null, total: o.overUnder != null ? +o.overUnder : null, spread: Number.isFinite(+o.spread) && o.spread != null ? +o.spread : null } : null, gday = nyDay(c.date), neutral = !!c.neutralSite;
    const hid = String(home.team.id), aid = String(away.team.id), nm = t => AB.get(t[0]) || t[1], series = (I.byT.get(hid) || []).filter(g => g.tm.some(t => t[0] === aid)).slice(0, 5).map(g => ({ d: g.d, score: `${nm(g.tm[0])} ${g.tm[0][2]} - ${nm(g.tm[1])} ${g.tm[1][2]}`, win: nm(g.tm[g.tm[0][2] > g.tm[1][2] ? 0 : 1]) }));
    games.push({ id: e.id, name: e.name, short: e.shortName, time: c.date, day: gday, odds, neutral: neutral ? 1 : 0, conf: c.conferenceCompetition ? 1 : 0, series, teams: [teamOf(home, away, odds, gday, neutral), teamOf(away, home, odds, gday, neutral)] }); } catch (err) { console.log('cbb h2h: game failed', e.shortName, String(err && err.message || err).slice(0, 160)); } }
// a game that has started, or one this run had no room for, keeps the card it had
for (const { e, c } of [...live, ...pre]) { if (games.some(g => g.id === e.id)) continue; const old = prev && (prev.games || []).find(g => g.id === e.id); if (old) games.push(c.status.type.state === 'in' ? { ...old, started: 1 } : old); }
games.sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0));

const seasons = [...new Set(I.games.map(g => g.s))].sort();
fs.writeFileSync(path.join(ROOT, OUT), JSON.stringify({ updated: new Date(now).toISOString(), date: day, season,
  note: 'Each player\'s last 5 games vs today\'s opponent (the ones on file, any team he was on), his last 5 games, the targets he reached in most of them, and what changed. College teams meet rarely, so many players have no earlier game vs this opponent. ESPN box scores. Facts to weigh, not picks. Every note is tested on the past college games on file (see measured): a note has a color only when the test found its direction.',
  measured: MEAS,
  box: { games: I.games.length, from: seasons[0] || null, to: seasons[seasons.length - 1] || null, added: got.ok, kb: Math.round(boxSize() / 1024) },
  cover: { day: pre.length + live.length, waitingToStart: pre.length, shown: games.length, later: Math.max(0, pre.length - games.filter(g => !g.started).length), order: 'top-25 teams first, then games with a sportsbook line, then by start time' }, games }) + '\n'); // one line: read by the app on a phone
console.log(`cbb h2h: ${day}, ${games.length} games with cards (${pre.length} not started, ${live.length} going, ${waiting} left for a later run), ${games.reduce((s, g) => s + g.teams.reduce((a, t) => a + t.players.length, 0), 0)} players, ${got.ok} box scores added, ${got.bad} without player lines (${I.games.length} on file, ${Math.round(boxSize() / 1024)} KB), ${Math.round((Date.now() - T0) / 1000)} s`);
