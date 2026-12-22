// SAME TARGET, TWO PRICES (v12.95, Dec 21; target T2: "where Kalshi or sportsbook prices exist, real value vs the price").
// Runs by itself in the sports robot, right after the sportsbook anchor.
// Why: Kalshi and the sportsbook often price the very same target (sportsbook over 6.5 rebounds = Kalshi "7+ rebounds"). Every test so far
// asked whether a KALSHI bet is cheap. This one asks the other way round: when Kalshi's price disagrees with the sportsbook, is the
// SPORTSBOOK's bet (the one Salim can place on FanDuel / DraftKings) a bargain at its real odds?
// Every run:  a) save tonight's shared targets, both prices read in THIS run (data/sports/book_value/DATE.json); a game that has
//                started keeps the rows saved before its tip,
//             b) grade finished days from the tracker box scores -> data/sports/book_value/DATE.json.gz,
//             c) rebuild data/sports/book_value.json: who was closer on the shared targets, and two FROZEN paper tests at the
//                sportsbook's real prices (book_value_lib.mjs TESTS).
// Days before Dec 21 are paired from older files (book read later than the price): guide only. PROVEN needs 300+ bets on 10+ new days.
// Shadow: nothing here changes the board, the tickets or the combos. Tonight's bets are listed only once a test is PROVEN.
// Run: node scripts/book_value.mjs   Output: data/sports/book_value.json (app: Sports > NBA > Kalshi safest combos > "Same target, two prices")
import fs from 'node:fs'; import zlib from 'node:zlib';
import { snapshot, gradeRows, pairPast, buildValue, tonight, COLS, FRESH_FROM, TESTS } from './book_value_lib.mjs';
const rd = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } }, gz = f => JSON.parse(zlib.gunzipSync(fs.readFileSync(f)));
const DIR = process.env.BVALUE_DIR || 'data/sports/book_value', OUT = process.env.BVALUE_OUT || 'data/sports/book_value.json', now = +process.env.BVALUE_NOW || Date.now();
const KP = rd('data/sports/kalshi_props.json', null), B = rd('data/sports/book_props.json', null), P = rd('data/sports/prob.json', null), TR = rd('data/sports/tracker/games.json', { done: [], rows: [] });
fs.mkdirSync(DIR, { recursive: true });
// a) tonight's shared targets
let today = null, rowsNow = [];
if (P && P.date && P.date >= FRESH_FROM && !fs.existsSync(`${DIR}/${P.date}.json.gz`)) { const f = `${DIR}/${P.date}.json`, prev = rd(f, null), rows = snapshot(KP, B, P, prev ? prev.rows : [], now);
  if (rows.length) { rowsNow = rows; fs.writeFileSync(f, JSON.stringify({ date: P.date, at: new Date(now).toISOString(), src: 'DraftKings player lines via ESPN + Kalshi player lines, read in the same run', cols: COLS.slice(0, 9), rows }));
    today = { date: P.date, games: new Set(rows.map(r => r[0])).size, players: new Set(rows.map(r => r[1])).size, lines: rows.length }; } }
// b) grade finished days (a day still missing a result after 3.5 days is graded with what there is: a postponed game = void rows)
const done = new Set((TR.done || []).map(String)), byGame = new Map(); for (const r of TR.rows || []) { if (!byGame.has(r.g)) byGame.set(r.g, new Map()); byGame.get(r.g).set(r.p, r); }
let gradedNow = 0;
for (const f of fs.readdirSync(DIR).filter(x => /^\d{4}-\d\d-\d\d\.json$/.test(x))) { const j = rd(`${DIR}/${f}`, null); if (!j || !Array.isArray(j.rows) || !j.rows.length) continue;
  const ids = [...new Set(j.rows.map(r => r[0]))], all = ids.every(id => done.has(String(id))), old = now - Date.parse(j.date + 'T12:00:00Z') > 3.5 * 864e5;
  if (!all && !old) continue;
  fs.writeFileSync(`${DIR}/${f}.gz`, zlib.gzipSync(JSON.stringify({ date: j.date, at: j.at, graded: new Date(now).toISOString(), src: j.src, cols: COLS, rows: gradeRows(j.rows, byGame) })));
  fs.unlinkSync(`${DIR}/${f}`); gradedNow++; if (today && today.date === j.date) { today = null; rowsNow = []; } }
// c) the study: guide days (paired afterwards from the two older files) + the days saved here
const days = [], PP = 'data/sports/prob_prices', BL = 'data/sports/book_lines';
for (const f of (fs.existsSync(PP) ? fs.readdirSync(PP) : []).filter(x => /^\d{4}-\d\d-\d\d\.json\.gz$/.test(x) && x.slice(0, 10) < FRESH_FROM).sort()) { const d = f.slice(0, 10);
  if (!fs.existsSync(`${BL}/${d}.json.gz`)) continue; try { const rows = pairPast(gz(`${PP}/${f}`).legs, gz(`${BL}/${d}.json.gz`).rows); if (rows.length) days.push({ date: d, rows }); } catch (e) { console.log('book value: unreadable past day', d, e.message); } }
for (const f of fs.readdirSync(DIR).filter(x => x.endsWith('.json.gz')).sort()) { try { const j = gz(`${DIR}/${f}`); if (j.date >= FRESH_FROM) days.push({ date: j.date, rows: j.rows }); } catch (e) { console.log('book value: unreadable', f); } }
const S = buildValue(days), prevOut = rd(OUT, null);
if (!today && prevOut && prevOut.today && P && prevOut.today.date === P.date && fs.existsSync(`${DIR}/${P.date}.json`)) { today = prevOut.today; rowsNow = (rd(`${DIR}/${P.date}.json`, {}).rows) || []; }
let tn = null; if (today && rowsNow.length) { const proven = S.tests.filter(t => t.status === 'proven').sort((a, b) => a.need - b.need)[0];
  tn = { date: today.date, lines: rowsNow.length, fire: Object.fromEntries(TESTS.map(T => [T.id, tonight(rowsNow, T.need).length])), list: proven ? tonight(rowsNow, proven.need).slice(0, 15) : [] }; }
fs.writeFileSync(OUT, JSON.stringify({ updated: new Date().toISOString(), mode: 'shadow', src: 'DraftKings player lines via ESPN (free, real over / under prices) + Kalshi NBA player lines (real ask and bid), graded from the box scores', today, ...S, tonight: tn,
  note: 'A shared target = the sportsbook\'s over / under line and Kalshi\'s line for the same player, stat and number. Kalshi\'s opinion is the middle of its buy and sell price (only when they are at most ' + Math.round(S.maxSpread * 100) + '¢ apart). A paper bet of $1 goes on the sportsbook side that Kalshi\'s price says pays too much, at the sportsbook\'s real odds. Days before ' + FRESH_FROM + ' are a guide only: there the sportsbook\'s line was read up to a few hours later than Kalshi\'s price. Paper only; nothing else in the app uses this yet.' }));
console.log('book value:', today ? `${today.date} saved ${today.lines} shared targets (${today.players} players, ${today.games} games)` : 'no new targets', '| graded now', gradedNow, '|', S.days, 'days,', S.lines, 'targets | error guide kalshi', S.err.guide.kalshi, 'book', S.err.guide.book, '| new days kalshi', S.err.fresh.kalshi, 'book', S.err.fresh.book, '|', S.tests.map(t => `${t.id} new ${t.fresh.n} bets back ${t.fresh.roi == null ? '-' : (1 + t.fresh.roi).toFixed(3)} / guide ${t.guide.n} back ${t.guide.roi == null ? '-' : (1 + t.guide.roi).toFixed(3)} ${t.status}`).join(', '), '| tonight', tn ? JSON.stringify(tn.fire) + ' of ' + tn.lines : '-');
