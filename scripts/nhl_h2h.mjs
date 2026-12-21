// NHL HEAD-TO-HEAD · TONIGHT'S GAMES (v12.83, Dec 20, Fable builder, target T0 "other leagues"; Salim's Dec 11 spec, now for hockey).
// Runs in the sports robot. For every NHL game today that has not started (tomorrow's games when today's are all under way or over):
// both teams' top 9 forwards, top 4 defensemen and goalies one by one:
//  - his LAST 5 GAMES AGAINST THIS OPPONENT (the 5 most recent, whatever their date, on any team he was on) with date, team and result,
//    his averages in them and the targets he reached in most of them (shots on goal, points, saves ...);
//  - his last 5 games overall and his season average;
//  - "what changed": injury report, a different team than in those games, more or less ice time / power-play time lately, teammates out,
//    second game in two nights (his team or the opponent), how many shots the opponent allows this season (rank of 32), the sportsbook
//    line; each with the size MEASURED on every past game on file when the test found one (scripts/nhl_h2h_lib.mjs measure), and
//    "no clear effect found" when it did not.
// Data: ESPN (free): box scores in data/sports/nhl/box/ (scripts/nhl_box.mjs, topped up here), rosters with positions and injury status,
// the day's games, lines and expected starting goalies. Output: data/sports/nhl_h2h.json (app: Sports > NHL > "Head-to-head · tonight").
// A game that has started keeps the card it had before the puck dropped. Facts for Salim to weigh: no pick, no bet, nothing is traded.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, readJSON, getJSON } from './lib.mjs';
import { readBox, writeBox, missingIds, seasonIds, addGames, pool, API, P, G, nyDay } from './nhl_box.mjs';
import { r1, indexBox, abbrMap, lineOf, avgOf, targetsOf, teamRanks, rankWord, dayBefore, sideOf, measure, measuredFor, M_ROLES, M_CONDS, START } from './nhl_h2h_lib.mjs';
const OUT = 'data/sports/nhl_h2h.json', now = Date.now(), prev = readJSON(OUT, null), today = nyDay(now);
let SB = await getJSON(`${API}/scoreboard?dates=${today.replace(/-/g, '')}`); let season = (SB.season && SB.season.year) || (((SB.events || [])[0] || {}).season || {}).year || null;
const ok2 = x => x.c && x.c.competitors.length === 2 && [2, 3].includes(x.e.season && x.e.season.type), evOf = sb => (sb.events || []).map(e => ({ e, c: e.competitions[0] })).filter(ok2);
let evs = evOf(SB), day = today;
if (!evs.some(x => x.c.status.type.state === 'pre')) { const tm = nyDay(now + 864e5); try { const S2 = await getJSON(`${API}/scoreboard?dates=${tm.replace(/-/g, '')}`), e2 = evOf(S2); if (e2.length) { evs = [...evs.filter(x => x.c.status.type.state === 'in'), ...e2]; day = tm; } } catch (e) { } }

// ---------- 1. box scores: add finished games the files do not have yet ----------
const B = readBox(); let added = 0;
if (Object.keys(B.games).length < 500 && season) { for (let s = season - 3; s <= season; s++) added += (await addGames(B, await seasonIds(B, s))).ok; } // files lost: fill them again (about a minute)
else added = (await addGames(B, await missingIds(B, 3, now))).ok;
if (added) writeBox(B);
const I = indexBox(B); if (!season) season = I.games.length ? I.games[0].s : null;
const AB = abbrMap(I.games); // team id -> short name (newest game on file; tonight's own name is set below)
const RK = teamRanks(I.games, season), MEAS = measure(I.games), nameOf = id => B.names[id] || 'Player ' + id;

// ---------- 2. the games that have not started ----------
const pre = evs.filter(x => x.c.status.type.state === 'pre'), live = evs.filter(x => x.c.status.type.state === 'in');
const rosters = new Map();
await pool([...new Set(pre.flatMap(x => x.c.competitors.map(t => String(t.team.id))))], 6, async id => { try { const j = await getJSON(`${API}/teams/${id}/roster`), m = new Map();
  for (const g of j.athletes || []) for (const a of g.items || []) { const inj = (a.injuries || [])[0], st = (inj && inj.status) || null;
    m.set(String(a.id), { name: a.displayName, pos: a.position && a.position.abbreviation, num: a.jersey || '', status: st && st !== 'Active' ? st : null }); }
  rosters.set(id, m); } catch (e) { console.log('nhl h2h: roster failed', id, String(e.message || e).slice(0, 80)); } });
const isOut = st => /out|injured reserve|suspend|long-term/i.test(st || '');
const pct = v => (v > 0 ? '+' : '') + v + '%', SHOW = 3; // a measured line is written on a card only when it moved the number 3%+ (the table in the app lists every row)
const mins = s => r1(s / 60);

function teamOf(tc, oc, odds, gday) { const id = String(tc.team.id), oid = String(oc.team.id), abbr = tc.team.abbreviation, oabbr = oc.team.abbreviation, R = rosters.get(id) || null, home = tc.homeAway === 'home';
  const tg = (I.byT.get(id) || []).filter(g => g.s === season), last3 = new Set(tg.slice(0, 3).map(g => g.id)), last15 = new Set(tg.slice(0, 15).map(g => g.id)), last10 = tg.slice(0, 10);
  const og = (I.byT.get(oid) || []).filter(g => g.s === season), b2b = tg.length && tg[0].d === dayBefore(gday), ob2b = og.length && og[0].d === dayBefore(gday);
  const side = odds && odds.ml != null ? sideOf(odds.ml, home) : null, K = RK[oid] || {}, tot = odds ? odds.total : null;
  // every skater who played for this team this season, with his games (newest first) for this team
  const mine = new Map(); for (const g of tg) { const ti = g.tm.findIndex(t => t[0] === id); for (const r of g.p) if (r[P.ti] === ti) { if (!mine.has(r[P.id])) mine.set(r[P.id], []); mine.get(r[P.id]).push({ g, r }); } }
  const cand = []; for (const [pid, es] of mine) { const ro = R ? R.get(pid) : null; if (R && !ro) continue; // not on the roster any more
    const l5 = es.slice(0, 5), per = k => l5.reduce((a, e) => a + e.r[k], 0) / l5.length, role = ro && ro.pos ? (ro.pos === 'D' ? 'D' : ro.pos === 'G' ? null : 'F') : es[0].r[P.d] ? 'D' : 'F'; if (!role) continue;
    const status = ro ? ro.status : null; cand.push({ pid, es, role, toi: per(P.toi), recent: es.some(e => last3.has(e.g.id)), lately: es.some(e => last15.has(e.g.id)), status, out: isOut(status), name: (ro && ro.name) || nameOf(pid), pos: (ro && ro.pos) || role, num: (ro && ro.num) || '' }); }
  const pick = (role, n) => cand.filter(c => c.role === role && c.recent && !c.out).sort((a, b) => b.toi - a.toi).slice(0, n);
  const shown = [...pick('F', 9), ...pick('D', 4)];
  // regulars (14+ minutes forward, 18+ defenseman) who played in the team's last 15 games and are out now
  const gone = cand.filter(c => c.out && c.lately && c.toi >= (c.role === 'D' ? 18 : 14) * 60).sort((a, b) => b.toi - a.toi);
  // what is the same for every skater of this team tonight
  const common = role => { const ch = [], add = (s, d = 0) => ch.push({ s, d }), who = role === 'D' ? 'defensemen' : 'forwards', mr = role === 'D' ? 'D' : 'F';
    const meas = (cond, base, dirWord) => { const m = measuredFor(MEAS, mr, cond), mp = role === 'F' ? measuredFor(MEAS, 'FP', cond) : null, parts = [];
      if (m && m.verdict !== 'no' && Math.abs(m.pct) >= SHOW) parts.push(`${pct(m.pct)} shots`); if (mp && mp.verdict !== 'no' && Math.abs(mp.pct) >= SHOW) parts.push(`${pct(mp.pct)} points`);
      const lk = [m, mp].some(x => x && x.verdict === 'leans' && Math.abs(x.pct) >= SHOW) ? ', likely' : '';
      if (parts.length) add(`${base} → ${who} made ${parts.join(' and ')} vs their own average ${dirWord} (measured${lk})`, ((m && Math.abs(m.pct) >= SHOW && m.verdict !== 'no' ? m.pct : mp.pct) > 0) ? 1 : -1); else add(`${base}; no clear effect found on past games (tested)`); };
    if (b2b) meas('b2b', `${abbr} also played last night (second game in two nights)`, 'on such nights');
    if (ob2b) meas('oppb2b', `${oabbr} played last night (tired legs possible)`, 'against such teams');
    if (K.sa) { const cond = K.sa.r <= 8 ? 'easy' : K.sa.r > K.sa.of - 8 ? 'tough' : null, base = `${oabbr} allows ${K.sa.avg} shots a game: #${K.sa.r} of ${K.sa.of} (${rankWord(K.sa)})`; if (cond) meas(cond, base, 'against such teams'); else add(`${base}: no clear matchup edge`); }
    if (side === 'fav' || side === 'dog') meas(side, `${abbr} is a big ${side === 'fav' ? 'favorite' : 'underdog'} (line ${odds.line || ''})`, 'in such games');
    if (tot != null && (tot >= 6.5 || tot <= 5.5)) { const cond = tot >= 6.5 ? 'high' : 'low', m = measuredFor(MEAS, role === 'F' ? 'FP' : 'D', cond); if (m && m.verdict !== 'no' && Math.abs(m.pct) >= SHOW) meas(cond, `${cond === 'high' ? 'High' : 'Low'}-scoring game expected (total ${tot})`, 'in such games'); }
    return ch; };
  const CM = { F: common('F'), D: common('D') };
  const players = shown.map(c => { const role = c.role, all = I.byP.get(c.pid) || [], vs = all.filter(e => e.g.tm[1 - e.r[P.ti]][0] === oid).slice(0, 5), h2h = vs.map(e => lineOf(e, role, AB)), recent = all.slice(0, 5).map(e => lineOf(e, role, AB));
    const sl = c.es.map(e => lineOf(e, role, AB)), ch = [], add = (s, d = 0) => ch.push({ s, d }); for (const x of [...h2h, ...recent]) delete x.pp;
    if (c.status) add(`${c.status} (injury report)`, isOut(c.status) ? -1 : 0);
    const other = [...new Set(h2h.filter(x => x.tm !== abbr).map(x => x.tm))]; if (other.length) add(`Some of these games were with ${other.join(' / ')}: different team, different role now`);
    // more or less ice time lately: last 3 games vs his games before them this season
    { const a = sl.slice(0, 3), b = sl.slice(3); if (a.length === 3 && b.length >= 5) { const x = a.reduce((s, v) => s + v.toi, 0) / 3, y = b.reduce((s, v) => s + v.toi, 0) / b.length; if (Math.abs(x - y) >= 1.5) add(`Playing ${x > y ? 'more' : 'less'} lately (${r1(x)} minutes a game in his last 3 vs ${r1(y)} before)`, x > y ? 1 : -1);
        const px = a.reduce((s, v) => s + v.pp, 0) / 3, py = b.reduce((s, v) => s + v.pp, 0) / b.length; if (Math.abs(px - py) >= 1) add(`${px > py ? 'More' : 'Less'} power-play time lately (${r1(px)} minutes a game in his last 3 vs ${r1(py)} before)`, px > py ? 1 : -1); } }
    // regulars out at his position group: some of their minutes can come his way (a plain reason, not measured)
    for (const g of gone.filter(g => g.role === role && g.pid !== c.pid).slice(0, 3)) add(`${g.name} out (${mins(g.toi)} minutes a game) → more ice time possible`, 1);
    ch.push(...CM[role]);
    return { id: c.pid, name: c.name, pos: c.pos, role, num: c.num, status: c.status, h2h, recent, sum: avgOf(h2h, role), l5: avgOf(recent, role), season: avgOf(sl, role), targets: targetsOf(h2h, role), targets5: targetsOf(recent, role), changes: ch }; });
  // goalies: the expected starter (ESPN) first, then whoever started in the team's last 10 games
  const prob = ((tc.probables || [])[0] || null), probId = prob && prob.athlete ? String(prob.athlete.id) : null, probSt = prob && prob.status ? prob.status.name || prob.status.type : null;
  const starts = new Map(); for (const g of last10) { const ti = g.tm.findIndex(t => t[0] === id); for (const r of g.g) if (r[G.ti] === ti && r[G.toi] >= START) starts.set(r[G.id], (starts.get(r[G.id]) || 0) + 1); }
  const gids = [...new Set([...(probId ? [probId] : []), ...[...starts.entries()].sort((a, b) => b[1] - a[1]).map(x => x[0])])].filter(pid => { const ro = R ? R.get(pid) : null; return pid === probId || !R || (ro && !isOut(ro.status)); }).slice(0, 2);
  for (const pid of gids) { const ro = R ? R.get(pid) : null, all = (I.byG.get(pid) || []).filter(e => e.r[G.toi] >= START), vs = all.filter(e => e.g.tm[1 - e.r[G.ti]][0] === oid).slice(0, 5), h2h = vs.map(e => lineOf(e, 'G', AB)), recent = all.slice(0, 5).map(e => lineOf(e, 'G', AB));
    const sl = all.filter(e => e.g.s === season).map(e => lineOf(e, 'G', AB)), ch = [], add = (s, d = 0) => ch.push({ s, d }), n10 = starts.get(pid) || 0;
    if (pid === probId) add(`${/confirm/i.test(probSt || '') ? 'Confirmed' : 'Expected'} to start tonight (ESPN)`, 0); else add(probId ? `Not the expected starter tonight (${nameOf(probId)} is)` : 'Starter not announced yet', probId ? -1 : 0);
    add(`Started ${n10} of ${abbr}'s last ${last10.length} games`);
    if (ro && ro.status) add(`${ro.status} (injury report)`, isOut(ro.status) ? -1 : 0);
    const other = [...new Set(h2h.filter(x => x.tm !== abbr).map(x => x.tm))]; if (other.length) add(`Some of these games were with ${other.join(' / ')}: a different defense in front of him now`);
    const meas = (cond, base, dirWord) => { const m = measuredFor(MEAS, 'G', cond); if (m && m.verdict !== 'no' && Math.abs(m.pct) >= SHOW) add(`${base} → goalies made ${pct(m.pct)} saves vs their own average ${dirWord} (measured${m.verdict === 'leans' ? ', likely' : ''})`, m.pct > 0 ? 1 : -1); else add(`${base}; no clear effect on saves found on past games (tested)`); };
    if (K.sf) { const cond = K.sf.r <= 8 ? 'busy' : K.sf.r > K.sf.of - 8 ? 'quiet' : null, base = `${oabbr} takes ${K.sf.avg} shots a game: #${K.sf.r} of ${K.sf.of} (${rankWord(K.sf)})`; if (cond) meas(cond, base, 'against such teams'); else add(`${base}: no clear matchup edge`); }
    if (b2b) meas('b2b', `${abbr} also played last night (second game in two nights)`, 'on such nights');
    if (ob2b) meas('oppb2b', `${oabbr} played last night`, 'against such teams');
    if (side === 'fav' || side === 'dog') meas(side, `${abbr} is a big ${side === 'fav' ? 'favorite' : 'underdog'} (line ${odds.line || ''})`, 'in such games');
    players.push({ id: pid, name: (ro && ro.name) || nameOf(pid), pos: 'G', role: 'G', num: (ro && ro.num) || '', status: ro ? ro.status : null, starter: pid === probId ? (/confirm/i.test(probSt || '') ? 'confirmed' : 'expected') : null, h2h, recent, sum: avgOf(h2h, 'G'), l5: avgOf(recent, 'G'), season: avgOf(sl, 'G'), targets: targetsOf(h2h, 'G'), targets5: targetsOf(recent, 'G'), changes: ch }); }
  const context = []; if (b2b) context.push(`${abbr} also played last night: second game in two nights.`);
  if (K.sa && K.sf && K.ga) context.push(`${oabbr} this season: allows ${K.sa.avg} shots a game (#${K.sa.r} of ${K.sa.of}), takes ${K.sf.avg} (#${K.sf.r}), allows ${K.ga.avg} goals (#${K.ga.r}). #1 = the most.`);
  if (!R) context.push('Roster not read this run: positions and injury status may be missing.');
  return { id, abbr, name: tc.team.displayName, home, b2b: b2b ? 1 : 0, out: gone.map(g => `${g.name} (${g.pos}, ${g.status})`), context, players }; }

const mlOf = o => { const v = o && o.moneyline && o.moneyline.home && o.moneyline.home.close && o.moneyline.home.close.odds, n = v == null ? NaN : +String(v).replace('+', ''); if (Number.isFinite(n) && n !== 0) return n; const h = o && o.homeTeamOdds && +o.homeTeamOdds.moneyLine; return Number.isFinite(h) && h !== 0 ? h : null; };
for (const { c } of pre) for (const t of c.competitors) if (t.team && t.team.abbreviation) AB.set(String(t.team.id), t.team.abbreviation);
const games = []; for (const { e, c } of pre) { try { const o = (c.odds || [])[0] || null, home = c.competitors.find(t => t.homeAway === 'home'), away = c.competitors.find(t => t.homeAway === 'away');
    const odds = o ? { line: o.details || null, total: o.overUnder != null ? +o.overUnder : null, ml: mlOf(o) } : null, gday = nyDay(c.date);
    const hid = String(home.team.id), aid = String(away.team.id), series = (I.byT.get(hid) || []).filter(g => g.tm.some(t => t[0] === aid)).slice(0, 5).map(g => ({ d: g.d, score: `${AB.get(g.tm[0][0]) || g.tm[0][1]} ${g.tm[0][2]} - ${AB.get(g.tm[1][0]) || g.tm[1][1]} ${g.tm[1][2]}`, win: AB.get(g.tm[g.tm[0][2] > g.tm[1][2] ? 0 : 1][0]) || g.tm[g.tm[0][2] > g.tm[1][2] ? 0 : 1][1] }));
    games.push({ id: e.id, name: e.name, short: e.shortName, time: c.date, day: gday, odds, series, teams: [teamOf(home, away, odds, gday), teamOf(away, home, odds, gday)] }); } catch (err) { console.log('nhl h2h: game failed', e.shortName, String(err && err.message || err).slice(0, 160)); } }
for (const { e } of live) { const old = prev && (prev.games || []).find(g => g.id === e.id); if (old) { for (const T of old.teams || []) { const o = (old.teams.find(x => x !== T) || {}).abbr; if (o) for (const p of T.players || []) for (const x of p.h2h || []) x.opp = o; } games.push({ ...old, started: 1 }); } } // started: keep the card as it was before the puck dropped
games.sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0));

const rule = 'For every past regular-season game of a player with a real job (forward 12+ minutes a game, defenseman 16+, each with 10+ earlier games that season; a starting goalie with 5+ earlier starts): his number that day next to his own average before that day; the condition is only what was known before the game. HOLDS = 3+ seasons, the same direction in every season, 2%+ overall. LIKELY = all seasons but one. Otherwise NOT CLEAR.';
const seasons = [...new Set(I.games.map(g => g.s))].sort();
fs.writeFileSync(path.join(ROOT, OUT), JSON.stringify({ updated: new Date(now).toISOString(), date: day, season,
  note: 'Each player\'s last 5 games vs tonight\'s opponent (any team he was on), his last 5 games, the targets he reached in most of them, and what changed. ESPN box scores. Facts to weigh, not picks.',
  box: { games: I.games.length, from: seasons[0], to: seasons[seasons.length - 1], added }, games,
  measured: { rule, roles: M_ROLES, conds: M_CONDS, rows: MEAS, games: I.games.filter(g => g.t === 2).length } }) + '\n'); // one line: the file is read by the app on a phone
console.log(`nhl h2h: ${day}, ${games.length} games not finished (${pre.length} not started, ${live.length} going), ${games.reduce((s, g) => s + g.teams.reduce((a, t) => a + t.players.length, 0), 0)} players, ${added} box scores added (${I.games.length} on file), ${MEAS.filter(r => r.verdict === 'holds').length} measured reasons hold`);
