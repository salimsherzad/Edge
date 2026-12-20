// NHL BOX SCORES (v12.83, Dec 20, Fable builder, target T0 "other leagues"): every finished NHL game's skater and goalie lines, free from
// ESPN, kept in small month files (data/sports/nhl/box/YYYY-MM.json.gz) so the NHL head-to-head (scripts/nhl_h2h.mjs) can look up each player's last
// games against tonight's opponent, on any team he was on. The sports robot only adds games that are not in the file yet (a normal run
// reads one page and 0-16 box scores); the first fill (several seasons) was done once: node scripts/nhl_box.mjs 2024
// Display data only: nothing here picks, bets or trades.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { ROOT, getJSON } from './lib.mjs';
export const DIR = 'data/sports/nhl/box', API = 'https://site.api.espn.com/apis/site/v2/sports/hockey/nhl';
export const nyDay = d => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(d));
// One file per month of games (data/sports/nhl/box/2026-12.json.gz): a daily top-up rewrites only this month's small file, older months never change.
export function readBox() { const B = { names: {}, games: {}, dirty: new Set() }; let fl = []; try { fl = fs.readdirSync(path.join(ROOT, DIR)).filter(f => /^\d{4}-\d{2}\.json\.gz$/.test(f)).sort(); } catch { }
  for (const f of fl) { try { const j = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(ROOT, DIR, f))).toString('utf8')); Object.assign(B.names, j.names || {}); Object.assign(B.games, j.games || {}); } catch (e) { console.log('nhl box: could not read', f); } }
  return B; }
// writes the months that got new games (B.dirty); returns how many files were written
export function writeBox(B) { const dir = path.join(ROOT, DIR); fs.mkdirSync(dir, { recursive: true }); const by = new Map(); for (const [id, g] of Object.entries(B.games)) { const m = g.d.slice(0, 7); if (!B.dirty.has(m)) continue; if (!by.has(m)) by.set(m, { names: {}, games: {} }); const o = by.get(m); o.games[id] = g; for (const r of [...g.p, ...g.g]) o.names[r[1]] = B.names[r[1]] || ''; }
  for (const [m, o] of by) fs.writeFileSync(path.join(dir, m + '.json.gz'), zlib.gzipSync(JSON.stringify(o), { level: 9 })); B.dirty.clear(); return by.size; }
export function boxSize() { try { return fs.readdirSync(path.join(ROOT, DIR)).reduce((s, f) => s + fs.statSync(path.join(ROOT, DIR, f)).size, 0); } catch { return 0; } }
const num = v => { const n = parseFloat(String(v == null ? '' : v).replace(/,/g, '')); return Number.isFinite(n) ? n : 0; };
// "18:32" -> seconds on the ice
export const secs = v => { const m = /^(\d+):(\d{1,2})$/.exec(String(v || '').trim()); return m ? +m[1] * 60 + +m[2] : 0; };
// The sportsbook line as [home money line (minus = home is the favorite), game total], or null.
export function lineOf(pc) { if (!pc) return null; const tot = num(pc.overUnder) || null, ml = pc.homeTeamOdds && Number.isFinite(+pc.homeTeamOdds.moneyLine) && +pc.homeTeamOdds.moneyLine !== 0 ? +pc.homeTeamOdds.moneyLine : null;
  return ml == null && tot == null ? null : [ml, tot]; }
// One ESPN game summary -> one small row, or null when the game is not final / has no player lines.
//  row = { d: New York date, s: season (2027 = 2026-27), t: 2 regular / 3 playoffs, tm: [[team id, abbr, goals, 1 = home], x2], ln: [home money line, total] | null,
//          p: skaters [[team index, athlete id, 0 forward / 1 defenseman, seconds on ice, goals, assists, shots on goal, power-play seconds, blocked shots, hits], ...],
//          g: goalies who played [[team index, athlete id, shots against, saves, goals against, seconds on ice], ...] }; names of everyone are in B.names[id]
export const P = { ti: 0, id: 1, d: 2, toi: 3, g: 4, a: 5, s: 6, pp: 7, bs: 8, ht: 9 }, G = { ti: 0, id: 1, sa: 2, sv: 3, ga: 4, toi: 5 };
export function parseGame(j, names = {}) { const c = j && j.header && j.header.competitions && j.header.competitions[0]; if (!c || !c.status || !c.status.type || !c.status.type.completed) return null;
  const st = j.header.season || {}; if (st.type !== 2 && st.type !== 3) return null; // no pre-season, no All-Star games
  const tm = c.competitors.map(x => [String(x.team.id), x.team.abbreviation, num(x.score), x.homeAway === 'home' ? 1 : 0]); if (tm.length !== 2) return null;
  const idx = Object.fromEntries(tm.map((t, i) => [t[0], i])), p = [], g = [];
  for (const T of (j.boxscore && j.boxscore.players) || []) { const ti = idx[String(T.team.id)]; if (ti == null) continue;
    for (const grp of T.statistics || []) { const K = grp.keys || [], at = n => K.indexOf(n);
      for (const a of grp.athletes || []) { if (!a.athlete || !a.athlete.id) continue; const s = a.stats || [], v = n => (at(n) >= 0 ? num(s[at(n)]) : 0), t = n => (at(n) >= 0 ? secs(s[at(n)]) : 0), id = String(a.athlete.id);
        if (grp.name === 'forwards' || grp.name === 'defenses') { if (!t('timeOnIce')) continue; names[id] = a.athlete.displayName; p.push([ti, id, grp.name === 'defenses' ? 1 : 0, t('timeOnIce'), v('goals'), v('assists'), v('shotsTotal'), t('powerPlayTimeOnIce'), v('blockedShots'), v('hits')]); }
        else if (grp.name === 'goalies') { if (!t('timeOnIce')) continue; names[id] = a.athlete.displayName; g.push([ti, id, v('shotsAgainst'), v('saves'), v('goalsAgainst'), t('timeOnIce')]); } } } }
  if (p.length < 20) return null;
  return { d: nyDay(c.date), s: st.year, t: st.type, tm, ln: lineOf((j.pickcenter || [])[0]), p, g }; }
// run `fn` over `items`, `n` at a time
export async function pool(items, n, fn) { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; await fn(items[k], k); } })); }
const ymd = d => d.toISOString().slice(0, 10).replace(/-/g, '');
// Finished regular-season / playoff game ids of the last `days` days that are not in the file yet (one small page per day: the robot's top-up).
export async function missingIds(B, days = 3, now = Date.now()) { const ids = new Set();
  await pool(Array.from({ length: days + 1 }, (_, i) => ymd(new Date(now - i * 864e5))), 4, async d => { let j; try { j = await getJSON(`${API}/scoreboard?dates=${d}`); } catch { return; }
    for (const e of j.events || []) { const c = e.competitions && e.competitions[0], ty = e.season && e.season.type; if (c && c.status && c.status.type && c.status.type.completed && (ty === 2 || ty === 3) && !B.games[e.id]) ids.add(e.id); } });
  return [...ids]; }
// The same for a whole season, from every team's schedule page (first fill, or after the file was lost).
export async function seasonIds(B, season) { const ids = new Set(), T = await getJSON(`${API}/teams?limit=60`), teams = (((T.sports || [])[0] || {}).leagues || [])[0].teams.map(t => String(t.team.id));
  await pool(teams.flatMap(t => [[t, 2], [t, 3]]), 6, async ([t, ty]) => { let j; try { j = await getJSON(`${API}/teams/${t}/schedule?season=${season}&seasontype=${ty}`); } catch { return; }
    for (const e of j.events || []) { const c = e.competitions && e.competitions[0]; if (c && c.status && c.status.type && c.status.type.completed && !B.games[e.id]) ids.add(e.id); } });
  return [...ids]; }
export async function addGames(B, ids, log = () => { }) { let ok = 0, bad = 0;
  await pool(ids, 8, async id => { try { const g = parseGame(await getJSON(`${API}/summary?event=${id}`), B.names); if (g) { B.games[id] = g; B.dirty.add(g.d.slice(0, 7)); ok++; } else bad++; } catch (e) { bad++; } if ((ok + bad) % 250 === 0) log(`  ${ok + bad} of ${ids.length}`); });
  return { ok, bad }; }
// Run by hand for the first fill: node scripts/nhl_box.mjs 2024   (seasons 2023-24 .. now). The robot's top-up lives in scripts/nhl_h2h.mjs.
if (process.argv[1] && process.argv[1].endsWith('nhl_box.mjs')) { const B = readBox(), now = new Date(), cur = now.getUTCMonth() >= 8 ? now.getUTCFullYear() + 1 : now.getUTCFullYear(), from = +process.argv[2] || cur;
  for (let s = from; s <= cur; s++) { const ids = await seasonIds(B, s); const r = await addGames(B, ids, console.log); console.log(`season ${s}: ${ids.length} new games, ${r.ok} saved, ${r.bad} without player lines`); }
  const files = writeBox(B); console.log('NHL box scores:', Object.keys(B.games).length, 'games,', files, 'month files written in', DIR, (boxSize() / 1024).toFixed(0) + ' KB in all'); }
