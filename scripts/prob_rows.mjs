// Box-score rows for the probability model: last season (data/sports/tracker/history_2025.json.gz, built once by
// scripts/history_backfill.mjs) + this season (the tracker, updated every run). Same row format, oldest first.
import fs from 'node:fs'; import zlib from 'node:zlib'; import path from 'node:path';
import { ROOT, readJSON } from './lib.mjs';
export function historyRows() { try { return JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(ROOT, 'data/sports/tracker/history_2025.json.gz'))).toString()).rows || []; } catch { return []; } }
export function seasonRows() { return readJSON('data/sports/tracker/games.json', { rows: [] }).rows; }
// all rows; games already in the tracker are never doubled
export function allRows() { const now = seasonRows(), have = new Set(now.map(r => r.g)); return historyRows().filter(r => !have.has(r.g)).concat(now); }
// real game lines: { gameId: [home spread (minus = home favorite), game total] } (scripts/game_odds.mjs); {} when the file is not there yet
export function gameOdds() { return readJSON('data/sports/tracker/odds.json', { games: {} }).games || {}; }
// one line from ESPN's pickcenter entry: [home spread, game total] or null. The home spread is minus when the home team is the favorite.
export function lineOf(pc) { if (!pc) return null; const sp = Math.abs(+pc.spread), ou = +pc.overUnder; if (!isFinite(sp) || !(ou > 150 && ou < 300) || sp > 30) return null;
  const homeFav = !!(pc.homeTeamOdds && pc.homeTeamOdds.favorite), awayFav = !!(pc.awayTeamOdds && pc.awayTeamOdds.favorite); if (sp > 0 && homeFav === awayFav) return null;
  return [homeFav ? -sp : sp, ou]; }
