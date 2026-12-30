// PLAYER PAGES (Target T2 item 5, v12.31, Dec 13) - runs by itself in the sports robot right after the player-probability engine.
// Writes data/sports/player_pages.json: for every player in tonight's model list, the history the app shows when Salim taps his name
// (hit rates last 5 / 10 / 20 / season, vs tonight's opponent, home or away, with tonight's missing teammates out, opponent defense
// vs his position, minutes, last 10 games). Display only: no pick or bet rule reads this file. Rules: scripts/player_pages_lib.mjs.
// Run: node scripts/player_pages.mjs   Free ESPN box scores from the tracker, no key.
import fs from 'node:fs';
import path from 'node:path';
import { readJSON, ROOT } from './lib.mjs';
import { allRows, seasonRows } from './prob_rows.mjs';
import { buildPages } from './player_pages_lib.mjs';

const prob = readJSON('data/sports/prob.json', null);
if (!prob || !(prob.games || []).length) { console.log('player pages: no model games tonight, nothing to do'); process.exit(0); }
const rows = allRows(), seasonStart = seasonRows().reduce((m, r) => r.d < m ? r.d : m, '9999');
const players = buildPages(rows, seasonStart, prob);
const through = rows.reduce((m, r) => r.d > m ? r.d : m, '');
// written on one line (no spaces): 135 players = about 150 KB instead of 390 KB for the phone
fs.writeFileSync(path.join(ROOT, 'data/sports/player_pages.json'), JSON.stringify({ updated: new Date().toISOString(), date: prob.date, seasonStart, through,
  note: 'History behind each player page (ESPN box scores). Game = [date, opponent, home, started, minutes, points, rebounds, assists, threes, missing-teammate bits]; his last 20 games also carry [shots tried, threes tried, free throws tried, shots made]. sh = season totals [games, shots tried, made, threes tried, made, free throws tried, made]. Display only.',
  players }) + '\n');
console.log('player pages:', Object.keys(players).length, 'players for', prob.date, '| box scores through', through);
