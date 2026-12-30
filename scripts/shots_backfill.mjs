// SHOT ATTEMPTS FOR THE PAST-SEASON FILES (Target T1, Dec 30): adds fg / fga / tpa / fta (scripts/shots_lib.mjs) to every played row of
// data/sports/tracker/history_2025.json.gz (and history_2024.json.gz with FILE=...). Resumable: run it again and it only fetches the
// games still missing. This season's file (games.json) is filled by the tracker itself, a few hundred games a run.
// Run: node scripts/shots_backfill.mjs   |   FILE=data/sports/tracker/history_2024.json.gz node scripts/shots_backfill.mjs
// JSONFILE=path: fill a plain .json file with the same shape instead (used once to test on a local copy of games.json).
import fs from 'node:fs'; import zlib from 'node:zlib'; import path from 'node:path';
import { getJSON, sleep, ROOT } from './lib.mjs'; import { fillShots } from './shots_lib.mjs';
const plain = process.env.JSONFILE, FILE = path.join(ROOT, plain || process.env.FILE || 'data/sports/tracker/history_2025.json.gz');
const db = JSON.parse(plain ? fs.readFileSync(FILE, 'utf8') : zlib.gunzipSync(fs.readFileSync(FILE)).toString());
const save = () => fs.writeFileSync(FILE, plain ? JSON.stringify(db) : zlib.gzipSync(JSON.stringify(db)));
let total = 0;
for (;;) { const r = await fillShots(db, { getJSON, sleep, max: 100, ms: 600000 }); total += r.filled; save(); console.log('shots backfill:', path.basename(FILE), 'filled', total, 'left', r.left); if (!r.filled || !r.left) break; }
const pl = db.rows.filter(r => !r.dnp && r.min > 0); console.log('rows with shots', pl.filter(r => r.fga != null).length, 'of', pl.length, 'played rows');
