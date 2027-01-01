// INJURY TAG LOG (v13.19, Dec 24; target T1). Runs by itself in the sports robot, right after the tracker.
// Why: "Day-To-Day", "Questionable", "Out" on the injury list is the most direct news about a player's night, but the robot only ever saw
// today's list, so the tag could never be tested as a model input (fable_targets T1: "needs a HISTORY of reports first").
// Every run:  a) for today's and tomorrow's NBA games that have NOT started: read the injury list (ESPN game summary, free) and save every
//                player's tag with the time it was first seen and every later change -> data/sports/injury_log/DATE.json
//             b) once a day's games are in the tracker box scores: grade every listed player (played or not, minutes and
//                points + rebounds + assists against his usual level) and the teams' other regulars as the comparison group
//             c) rebuild data/sports/injury_log.json: what each tag really meant so far (app: Sports > NBA > Head-to-head > "Injury tags")
// Counting only. Nothing here changes the board, the model, the tickets or the combos. The test as a model input comes after 30 game days.
// Run: node scripts/injury_log.mjs   (INJ_DIR / INJ_OUT / INJ_NOW for tests)
import fs from 'node:fs';
import { readList, mergeGame, gradeGame, summarize, todayView, etDate, norm } from './injury_log_lib.mjs';
import { fullInjuries } from './espn_inj.mjs'; // v13.72 (Jan 1 2027): the game summary shows only the 5 newest entries per team, so long-term outs fell to 'Off list'
const rd = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const DIR = process.env.INJ_DIR || 'data/sports/injury_log', OUT = process.env.INJ_OUT || 'data/sports/injury_log.json', now = +process.env.INJ_NOW || Date.now(), nowIso = new Date(now).toISOString();
const SITE = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba';
const gj = async u => { for (let i = 0; i < 3; i++) { try { const r = await fetch(u, { headers: { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15', accept: 'application/json' } }); if (r.ok) return await r.json(); } catch (e) { } await new Promise(r => setTimeout(r, 700 * (i + 1))); } return null; };
fs.mkdirSync(DIR, { recursive: true });
const today = etDate(nowIso), tomorrow = etDate(new Date(now + 864e5).toISOString()), files = {}, load = d => files[d] || (files[d] = rd(`${DIR}/${d}.json`, null) || { date: d, src: 'ESPN game summary injury list, read before tip-off', games: {} });

// a) the lists of games not started yet
let looked = 0, failed = 0;
for (const d of [today, tomorrow]) { const sb = await gj(`${SITE}/scoreboard?dates=${d.replace(/-/g, '')}`); if (!sb) { failed++; continue; }
  for (const ev of sb.events || []) { const c = ev.competitions && ev.competitions[0]; if (!c || !c.status || c.status.type.state !== 'pre' || Date.parse(ev.date) <= now) continue; // started = the last look before tip stays
    const day = load(etDate(ev.date)); if (day.graded) continue; const summ = await fullInjuries(await gj(`${SITE}/summary?event=${ev.id}`), gj); if (summ && summ.injFull && summ.injFull.league && !day.full) day.full = nowIso; // day.full = first look that used the full list if (!summ || !Array.isArray(summ.injuries)) { failed++; continue; }
    day.games[ev.id] = mergeGame(day.games[ev.id], readList(summ), nowIso, { name: ev.shortName, start: ev.date, teams: c.competitors.map(x => x.team.abbreviation) }); looked++; } }
for (const [d, day] of Object.entries(files)) if (Object.keys(day.games).length) fs.writeFileSync(`${DIR}/${d}.json`, JSON.stringify(day));

// b) grade finished days from the tracker box scores (a day still short of a box score after 3.5 days is graded with what there is)
const TR = rd('data/sports/tracker/games.json', { done: [], rows: [] }), done = new Set((TR.done || []).map(String)), idx = { byP: new Map(), byG: new Map() };
for (const r of TR.rows || []) { const k = norm(r.p); if (!idx.byP.has(k)) idx.byP.set(k, []); idx.byP.get(k).push(r); if (!idx.byG.has(r.g)) idx.byG.set(r.g, []); idx.byG.get(r.g).push(r); }
let gradedNow = 0; const days = [];
for (const f of fs.readdirSync(DIR).filter(x => /^\d{4}-\d\d-\d\d\.json$/.test(x)).sort()) { const day = rd(`${DIR}/${f}`, null); if (!day || !day.games) continue; const ids = Object.keys(day.games);
  if (!day.graded && ids.length && day.date < today && (ids.every(id => done.has(id)) || now - Date.parse(day.date + 'T12:00:00Z') > 3.5 * 864e5)) { const rows = [], base = { n: 0, played: 0, min: 0, uMin: 0, pra: 0, uPra: 0 }; let voids = 0;
    for (const id of ids) { const r = gradeGame(id, day.games[id], day.date, idx); if (r.void) { voids++; continue; } rows.push(...r.rows); for (const k in base) base[k] = +(base[k] + r.base[k]).toFixed(1); }
    Object.assign(day, { graded: nowIso, rows, base, voids }); fs.writeFileSync(`${DIR}/${f}`, JSON.stringify(day)); gradedNow++; }
  days.push(day); }

// c) the record
const cur = days.find(d => d.date === today && !d.graded) || days.find(d => d.date === tomorrow && !d.graded) || null;
const out = summarize(days, cur ? todayView(cur.date, cur) : null, nowIso); out.lastRun = { looked, failed, gradedNow };
fs.writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n');
console.log(`injury log: ${looked} game lists read${failed ? `, ${failed} reads failed` : ''}, ${gradedNow} day(s) graded now; record ${out.days} game days, ${out.regulars} tagged regulars${out.today ? `; ${out.today.date}: ${out.today.listed} players listed in ${out.today.games.length} games` : ''}`);
