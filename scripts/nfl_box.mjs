// NFL BOX SCORES (v12.82, Dec 20, Fable builder, target T0 "other leagues"): every finished NFL game's passing / rushing / receiving lines,
// free from ESPN, kept in one small file (data/sports/nfl/box.json.gz) so the NFL head-to-head (scripts/nfl_h2h.mjs) can look up each
// player's last games against this week's opponent, on any team he was on. The sports robot only adds games that are not in the file yet
// (a normal run reads 1-2 pages and 0-16 box scores); the first fill (several seasons) was done once: node scripts/nfl_box.mjs 2022
// Display data only: nothing here picks, bets or trades.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { ROOT, getJSON } from './lib.mjs';
export const BOX = 'data/sports/nfl/box.json.gz', API = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl';
export const nyDay = d => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(d));
export function readBox() { try { return JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(ROOT, BOX))).toString('utf8')); } catch { return { updated: null, games: {} }; } }
export function writeBox(B) { const p = path.join(ROOT, BOX); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, zlib.gzipSync(JSON.stringify(B), { level: 9 })); }
const num = v => { const n = parseFloat(String(v == null ? '' : v).replace(/,/g, '')); return Number.isFinite(n) ? n : 0; };
// The sportsbook line as [home spread (minus = home is the favorite), game total], or null. ESPN gives "BUF -3.5" + an over/under.
export function lineOf(pc, home, away) { if (!pc) return null; const tot = num(pc.overUnder) || null, m = /^([A-Z]{2,4})\s+(-?\d+(?:\.\d+)?)$/.exec(String(pc.details || '').trim());
  let sp = null; if (m) { const v = -Math.abs(+m[2]); sp = m[1] === home ? v : m[1] === away ? -v : null; } else if (/^even$/i.test(String(pc.details || '').trim())) sp = 0;
  return sp == null && tot == null ? null : [sp, tot]; }
// One ESPN game summary -> one small row, or null when the game is not final / has no player lines.
//  row = { d: New York date, s: season, t: 2 regular / 3 playoffs, w: week, tm: [[team id, abbr, points, 1 = home], x2], ln: [home spread, total] | null,
//          p: [[team index, athlete id, name, completions, pass attempts, pass yards, pass TD, interceptions, carries, rush yards, rush TD,
//               catches, catch yards, catch TD, targets], ...] }
export const P = { ti: 0, id: 1, name: 2, cmp: 3, att: 4, pyd: 5, ptd: 6, int: 7, car: 8, ryd: 9, rtd: 10, rec: 11, cyd: 12, ctd: 13, tgt: 14 };
export function parseGame(j) { const c = j && j.header && j.header.competitions && j.header.competitions[0]; if (!c || !c.status || !c.status.type || !c.status.type.completed) return null;
  const tm = c.competitors.map(x => [String(x.team.id), x.team.abbreviation, num(x.score), x.homeAway === 'home' ? 1 : 0]); if (tm.length !== 2) return null;
  const idx = Object.fromEntries(tm.map((t, i) => [t[0], i])), rows = new Map();
  const row = (ti, a) => { const k = ti + '|' + a.id; if (!rows.has(k)) rows.set(k, [ti, String(a.id), a.displayName, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]); return rows.get(k); };
  for (const T of (j.boxscore && j.boxscore.players) || []) { const ti = idx[String(T.team.id)]; if (ti == null) continue;
    for (const g of T.statistics || []) { const L = g.labels || [], at = n => L.indexOf(n);
      for (const a of g.athletes || []) { if (!a.athlete || !a.athlete.id) continue; const s = a.stats || [], v = n => (at(n) >= 0 ? num(s[at(n)]) : 0);
        if (g.name === 'passing') { const r = row(ti, a.athlete), ca = String(s[at('C/ATT')] || '').split('/'); r[P.cmp] = num(ca[0]); r[P.att] = num(ca[1]); r[P.pyd] = v('YDS'); r[P.ptd] = v('TD'); r[P.int] = v('INT'); }
        else if (g.name === 'rushing') { const r = row(ti, a.athlete); r[P.car] = v('CAR'); r[P.ryd] = v('YDS'); r[P.rtd] = v('TD'); }
        else if (g.name === 'receiving') { const r = row(ti, a.athlete); r[P.rec] = v('REC'); r[P.cyd] = v('YDS'); r[P.ctd] = v('TD'); r[P.tgt] = v('TGTS'); } } } }
  if (!rows.size) return null; const home = tm.find(t => t[3]), away = tm.find(t => !t[3]);
  return { d: nyDay(c.date), s: j.header.season.year, t: j.header.season.type, w: j.header.week || 0, tm, ln: lineOf((j.pickcenter || [])[0], home && home[1], away && away[1]), p: [...rows.values()] }; }
// run `fn` over `items`, `n` at a time
export async function pool(items, n, fn) { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; await fn(items[k], k); } })); }
// Finished game ids of one season (regular weeks 1-18 + playoff weeks 1-5) that are not in the file yet. `weeks` limits the pages read.
export async function missingIds(B, season, weeks) { const pages = weeks || [...Array.from({ length: 18 }, (_, i) => [2, i + 1]), ...[1, 2, 3, 4, 5].map(w => [3, w])], ids = [];
  await pool(pages, 4, async ([t, w]) => { let j; try { j = await getJSON(`${API}/scoreboard?dates=${season}&seasontype=${t}&week=${w}`); } catch { return; }
    for (const e of j.events || []) { const c = e.competitions && e.competitions[0]; if (c && c.status && c.status.type && c.status.type.completed && !B.games[e.id] && !/pro bowl/i.test(e.name || '')) ids.push(e.id); } });
  return ids; }
export async function addGames(B, ids, log = () => { }) { let ok = 0, bad = 0;
  await pool(ids, 6, async id => { try { const g = parseGame(await getJSON(`${API}/summary?event=${id}`)); if (g) { B.games[id] = g; ok++; } else bad++; } catch (e) { bad++; } if ((ok + bad) % 100 === 0) log(`  ${ok + bad} of ${ids.length}`); });
  return { ok, bad }; }

// Run by hand for the first fill: node scripts/nfl_box.mjs 2022   (seasons 2022 .. now). The robot's top-up lives in scripts/nfl_h2h.mjs.
if (process.argv[1] && process.argv[1].endsWith('nfl_box.mjs')) { const B = readBox(), now = new Date(), cur = now.getUTCMonth() >= 7 ? now.getUTCFullYear() : now.getUTCFullYear() - 1, from = +process.argv[2] || cur;
  for (let s = from; s <= cur; s++) { const ids = await missingIds(B, s); const r = await addGames(B, ids, console.log); console.log(`season ${s}: ${ids.length} new games, ${r.ok} saved, ${r.bad} without player lines`); }
  B.updated = now.toISOString(); writeBox(B); console.log('NFL box scores:', Object.keys(B.games).length, 'games in', BOX, (fs.statSync(path.join(ROOT, BOX)).size / 1024).toFixed(0) + ' KB'); }
