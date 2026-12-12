// Box-score rows for the probability model: last season (data/sports/tracker/history_2025.json.gz, built once by
// scripts/history_backfill.mjs) + this season (the tracker, updated every run). Same row format, oldest first.
import fs from 'node:fs'; import zlib from 'node:zlib'; import path from 'node:path';
import { ROOT, readJSON } from './lib.mjs';
export function historyRows() { try { return JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(ROOT, 'data/sports/tracker/history_2025.json.gz'))).toString()).rows || []; } catch { return []; } }
export function seasonRows() { return readJSON('data/sports/tracker/games.json', { rows: [] }).rows; }
// all rows; games already in the tracker are never doubled
export function allRows() { const now = seasonRows(), have = new Set(now.map(r => r.g)); return historyRows().filter(r => !have.has(r.g)).concat(now); }
