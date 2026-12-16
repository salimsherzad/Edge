// SPORTSBOOK LINE RECORD (v12.49, Dec 16; targets T1 / T2). Runs by itself in the sports robot, right after scripts/book_props.mjs.
// Why: the sportsbook's own line is the best free opinion on a player there is, and nobody keeps its history for free. From today the robot
// keeps it, and checks it against the box score every day, so three questions get an honest, growing answer:
//   1) Salim's idea, "the side the sportsbook's odds lean to is the likelier side": how often does that side really hit, and does it pay
//      at the book's own prices?
//   2) When our player model and the sportsbook disagree, who is right?
//   3) Would betting the model against the sportsbook make money? Three FROZEN paper tests (book_record_lib.mjs TESTS), each PROVEN only
//      with 300+ legs on 10+ days, profit in both halves, ahead of the other side, luck check t >= 2. Until then: IN TEST. Paper only.
// Every run:  a) save today's lines (+ the model's chance at the same line) to data/sports/book_lines/DATE.json; a started game keeps
//                its pre-game rows,
//             b) grade every saved day whose games are finished from the tracker box scores -> data/sports/book_lines/DATE.json.gz
//                (the training data for using the book line as a model input later),
//             c) rebuild data/sports/book_record.json (app: Sports > NBA > Kalshi safest combos > "Sportsbook lines: are they right?").
// Run: node scripts/book_record.mjs
import fs from 'node:fs'; import zlib from 'node:zlib';
import { snapshot, gradeRows, buildRecord, COLS } from './book_record_lib.mjs';
const rd = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const DIR = process.env.BOOK_DIR || 'data/sports/book_lines', OUT = process.env.BOOK_OUT || 'data/sports/book_record.json', now = +process.env.BOOK_NOW || Date.now();
const B = rd('data/sports/book_props.json', null), P = rd('data/sports/prob.json', null), TR = rd('data/sports/tracker/games.json', { done: [], rows: [] });
fs.mkdirSync(DIR, { recursive: true });
// a) today's lines
let today = null;
if (B && B.date && Object.keys(B.games || {}).length && !fs.existsSync(`${DIR}/${B.date}.json.gz`)) { const f = `${DIR}/${B.date}.json`, prev = rd(f, null), rows = snapshot(B, P, prev ? prev.rows : [], now);
  if (rows.length) { fs.writeFileSync(f, JSON.stringify({ date: B.date, at: new Date().toISOString(), src: B.src, cols: COLS.slice(0, 8), games: Object.fromEntries(Object.entries(B.games).map(([id, g]) => [id, g.name])), rows }));
    today = { date: B.date, games: Object.keys(B.games).length, players: new Set(rows.map(r => r[1])).size, lines: rows.length, withModel: rows.filter(r => r[7] != null).length }; } }
// b) grade finished days (a day still missing a result after 3 days is graded with what there is: a postponed game = void rows)
const done = new Set((TR.done || []).map(String)), byGame = new Map(); for (const r of TR.rows || []) { if (!byGame.has(r.g)) byGame.set(r.g, new Map()); byGame.get(r.g).set(r.p, r); }
let gradedNow = 0;
for (const f of fs.readdirSync(DIR).filter(x => /^\d{4}-\d\d-\d\d\.json$/.test(x))) { const j = rd(`${DIR}/${f}`, null); if (!j || !Array.isArray(j.rows)) continue;
  const ids = [...new Set(j.rows.map(r => r[0]))], all = ids.every(id => done.has(String(id))), old = now - Date.parse(j.date + 'T12:00:00Z') > 3.5 * 864e5;
  if (!all && !old) continue; const rows = gradeRows(j.rows, byGame);
  fs.writeFileSync(`${DIR}/${f}.gz`, zlib.gzipSync(JSON.stringify({ date: j.date, at: j.at, graded: new Date().toISOString(), src: j.src, cols: COLS, games: j.games, rows })));
  fs.unlinkSync(`${DIR}/${f}`); gradedNow++; if (today && today.date === j.date) today = null; }
// c) the record
const days = []; for (const f of fs.readdirSync(DIR).filter(x => x.endsWith('.json.gz')).sort()) { try { const j = JSON.parse(zlib.gunzipSync(fs.readFileSync(`${DIR}/${f}`))); days.push({ date: j.date, rows: j.rows }); } catch (e) { console.log('book record: unreadable', f); } }
const rec = buildRecord(days), prevOut = rd(OUT, null);
if (!today && prevOut && prevOut.today && B && prevOut.today.date === B.date && fs.existsSync(`${DIR}/${B.date}.json`)) today = prevOut.today;
fs.writeFileSync(OUT, JSON.stringify({ updated: new Date().toISOString(), mode: 'paper', src: 'DraftKings player lines via ESPN (free), graded from the box scores', started: '2026-12-16', today, ...rec,
  note: 'Every sportsbook player line is saved before the game and checked against the box score the next day. "back" = what $1 on the lean side brought back on average at the sportsbook\'s own prices. The model tests are paper bets with frozen rules; none counts as proven before 300 legs on 10 days.' }));
console.log('book record:', today ? `${today.date} saved ${today.lines} lines (${today.players} players, ${today.withModel} with a model chance)` : 'no new lines', '| graded now', gradedNow, '| record', rec.days, 'days,', rec.legs, 'legs, lean side hit', rec.lean.rate, '| tests', rec.tests.map(t => `${t.id} ${t.n} ${t.roi} ${t.status}`).join(', '));
