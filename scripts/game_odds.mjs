// REAL GAME LINES FOR EVERY GAME (Target T1, Dec 14): the sportsbook's point spread and game total (ESPN "pickcenter", free, no key)
// for every NBA game in the box-score history (last season + this season). The probability model tests them as inputs
// (scripts/prob_model.mjs: 'tot' = his team's expected points from the real lines, 'spr' = the real spread as blowout risk) in place of
// the team-strength stand-in it had. ESPN keeps the last line before tip-off on finished games, so this file is the closing line.
// Runs by itself every sports-robot run (after the tracker): it only fetches games that are not in the file yet (first run ~1,700
// games, later runs a handful). Games ESPN has no line for are remembered in "none" and not asked again after 3 tries.
// Output: data/sports/tracker/odds.json  { games: { gameId: [home spread (minus = home favorite), game total] }, none: { gameId: tries } }
// Run: node scripts/game_odds.mjs   (MAX=200 env: stop after that many fetches)
import { getJSON, sleep, readJSON, writeJSON } from './lib.mjs';
import { allRows, lineOf } from './prob_rows.mjs';
const SITE = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba', FILE = 'data/sports/tracker/odds.json', MAX = +process.env.MAX || 2500;
const db = readJSON(FILE, { games: {}, none: {} }); db.games ||= {}; db.none ||= {};
const ids = [...new Set(allRows().map(r => r.g))].filter(g => !db.games[g] && (db.none[g] || 0) < 3);
let got = 0, miss = 0, fails = 0, n = 0;
const save = () => { db.updated = new Date().toISOString(); db.count = Object.keys(db.games).length; writeJSON(FILE, db); };
async function one(g) { try { const j = await getJSON(`${SITE}/summary?event=${g}`); const ln = ((j.pickcenter || []).map(lineOf).filter(Boolean))[0]; if (ln) { db.games[g] = ln; delete db.none[g]; got++; } else { db.none[g] = (db.none[g] || 0) + 1; miss++; } } catch { fails++; } }
const todo = ids.slice(0, MAX);
for (let i = 0; i < todo.length; i += 4) { await Promise.all(todo.slice(i, i + 4).map(one)); n += 4; await sleep(80); if (n % 200 === 0) { save(); console.log('game lines:', n, 'of', todo.length); } }
if (todo.length) save();
console.log('game lines: asked', todo.length, '| got', got, '| no line', miss, '| failed', fails, '| total games with a line', Object.keys(db.games).length);
