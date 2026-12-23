// COLLEGE BASKETBALL BOX SCORES (v13.02, Dec 23, Fable builder, target T0 "other leagues"): finished men's college games, every player's
// line, free from ESPN, kept in small month files (data/sports/cbb/box/YYYY-MM.json.gz) for the college head-to-head (scripts/cbb_h2h.mjs).
// College has ~360 teams, so nothing is filled in advance: the robot fetches only the games of teams that PLAY TODAY (their season so far +
// their earlier meetings with today's opponent), a limited number per run, and keeps them, so the files grow by themselves.
// Display data only: nothing here picks, bets or trades.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { ROOT, getJSON, readJSON } from './lib.mjs';
export const DIR = 'data/sports/cbb/box', SCHED = 'data/sports/cbb/sched.json', API = 'https://site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball';
export const nyDay = d => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(d));
export function readBox() { const B = { names: {}, games: {}, dirty: new Set() }; let fl = []; try { fl = fs.readdirSync(path.join(ROOT, DIR)).filter(f => /^\d{4}-\d{2}\.json\.gz$/.test(f)).sort(); } catch { }
  for (const f of fl) { try { const j = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(ROOT, DIR, f))).toString('utf8')); Object.assign(B.names, j.names || {}); Object.assign(B.games, j.games || {}); } catch (e) { console.log('cbb box: could not read', f); } }
  return B; }
// writes only the months that got new games (B.dirty); returns how many files were written
export function writeBox(B) { const dir = path.join(ROOT, DIR); fs.mkdirSync(dir, { recursive: true }); const by = new Map();
  for (const [id, g] of Object.entries(B.games)) { const m = g.d.slice(0, 7); if (!B.dirty.has(m)) continue; if (!by.has(m)) by.set(m, { names: {}, games: {} }); const o = by.get(m); o.games[id] = g; for (const r of g.p) o.names[r[1]] = B.names[r[1]] || ''; }
  for (const [m, o] of by) fs.writeFileSync(path.join(dir, m + '.json.gz'), zlib.gzipSync(JSON.stringify(o), { level: 9 })); B.dirty.clear(); return by.size; }
export function boxSize() { try { return fs.readdirSync(path.join(ROOT, DIR)).reduce((s, f) => s + fs.statSync(path.join(ROOT, DIR, f)).size, 0); } catch { return 0; } }
const num = v => { const n = parseFloat(String(v == null ? '' : v).replace(/,/g, '')); return Number.isFinite(n) ? n : 0; };
const made = v => { const m = /^(\d+)-(\d+)$/.exec(String(v || '').trim()); return m ? [+m[1], +m[2]] : [0, 0]; };
// One ESPN game summary -> one small row, or null when the game is not final / has no player lines.
//  row = { d: New York date, s: season (2027 = 2026-27), t: 2 regular / 3 tournaments, n: 1 = neutral court, tm: [[team id, short name, points, 1 = home], x2],
//          sp: [home spread (minus = home is the favorite), game total] | null,
//          p: everyone who played [[team index, athlete id, 1 = started, minutes, points, rebounds, assists, threes made, threes tried, shots made, shots tried, steals, blocks, turnovers], ...] }
export const P = { ti: 0, id: 1, st: 2, min: 3, pts: 4, reb: 5, ast: 6, tpm: 7, tpa: 8, fgm: 9, fga: 10, stl: 11, blk: 12, to: 13 };
export function parseGame(j, names = {}) { const c = j && j.header && j.header.competitions && j.header.competitions[0]; if (!c || !c.status || !c.status.type || !c.status.type.completed) return null;
  const st = j.header.season || {}; if (st.type !== 2 && st.type !== 3) return null;
  const tm = (c.competitors || []).map(x => [String(x.team.id), x.team.abbreviation || x.team.shortDisplayName || String(x.team.id), num(x.score), x.homeAway === 'home' ? 1 : 0]); if (tm.length !== 2) return null;
  const idx = Object.fromEntries(tm.map((t, i) => [t[0], i])), p = [], nm = {};
  for (const T of (j.boxscore && j.boxscore.players) || []) { const ti = idx[String(T.team.id)]; if (ti == null) continue;
    for (const grp of T.statistics || []) { const K = grp.keys || [], at = n => K.indexOf(n);
      for (const a of grp.athletes || []) { if (!a.athlete || !a.athlete.id || a.didNotPlay) continue; const s = a.stats || [], v = n => (at(n) >= 0 ? num(s[at(n)]) : 0), mins = v('minutes'); if (!(mins > 0)) continue;
        const id = String(a.athlete.id), t3 = made(s[at('threePointFieldGoalsMade-threePointFieldGoalsAttempted')]), fg = made(s[at('fieldGoalsMade-fieldGoalsAttempted')]); nm[id] = a.athlete.displayName || '';
        p.push([ti, id, a.starter ? 1 : 0, mins, v('points'), v('rebounds'), v('assists'), t3[0], t3[1], fg[0], fg[1], v('steals'), v('blocks'), v('turnovers')]); } } }
  if (p.filter(r => r[0] === 0).length < 5 || p.filter(r => r[0] === 1).length < 5) return null; // small-school games without player lines
  Object.assign(names, nm); const pc = (j.pickcenter || [])[0] || null, spr = pc && Number.isFinite(+pc.spread) ? +pc.spread : null, tot = pc && num(pc.overUnder) ? num(pc.overUnder) : null;
  return { d: nyDay(c.date), s: st.year, t: st.type, n: c.neutralSite ? 1 : 0, tm, sp: spr == null && tot == null ? null : [spr, tot], p }; }
// run `fn` over `items`, `n` at a time
export async function pool(items, n, fn) { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; await fn(items[k], k); } })); }
// A team's finished games of one season as [[game id, opponent team id, New York date], ...] (regular season, plus tournaments when asked).
export async function teamGames(team, season, types = [2]) { const out = [];
  for (const ty of types) { const j = await getJSON(`${API}/teams/${team}/schedule?season=${season}&seasontype=${ty}`);
    for (const e of j.events || []) { const c = e.competitions && e.competitions[0]; if (!c || !c.status || !c.status.type || !c.status.type.completed) continue; const o = (c.competitors || []).find(x => String(x.team && x.team.id) !== String(team)); if (o) out.push([String(e.id), String(o.team.id), nyDay(e.date)]); } }
  return out; }
// Earlier seasons never change, so each team's list is read once and kept in data/sports/cbb/sched.json: { team id: { season: [[game id, opponent id], ...] } }.
export function readSched() { return readJSON(SCHED, {}) || {}; }
export function writeSched(S) { fs.mkdirSync(path.join(ROOT, path.dirname(SCHED)), { recursive: true }); fs.writeFileSync(path.join(ROOT, SCHED), JSON.stringify(S) + '\n'); }
// fetch the box scores in `ids`; a game ESPN has no player lines for goes to `skip` so it is not asked for again
export async function addGames(B, ids, skip = {}) { let ok = 0, bad = 0;
  await pool(ids, 8, async id => { try { const g = parseGame(await getJSON(`${API}/summary?event=${id}`, 2), B.names); if (g) { B.games[id] = g; B.dirty.add(g.d.slice(0, 7)); ok++; } else { skip[id] = 1; bad++; } } catch (e) { bad++; } });
  return { ok, bad }; }
