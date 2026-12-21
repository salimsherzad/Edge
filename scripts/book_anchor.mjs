// SPORTSBOOK ANCHOR (v12.92, Dec 21; targets T1 / T2: "test the sportsbook line as a model input", open since the line record began Dec 16).
// Runs by itself in the sports robot, right after the sportsbook line record.
// Why: so far every test said the same thing: Kalshi's price is closer to what happens than our player model (price mix: the model
// counts for 0%), and the sportsbook is closer than our model too (line record). The one opinion not yet tested AGAINST KALSHI'S PRICE is
// the sportsbook itself. If DraftKings' line knows something Kalshi's price does not, a mix of the two must forecast better than the
// price alone on days it never saw; only then can a value bet exist. If not, that is the honest answer.
// Every run:  a) pair tonight's Kalshi player lines with the sportsbook's line for the same player and stat, both read in THIS run,
//                and save them (data/sports/book_anchor/DATE.json); a game that has started keeps the rows saved before its tip,
//             b) grade finished days from the tracker box scores -> data/sports/book_anchor/DATE.json.gz,
//             c) rebuild data/sports/book_anchor.json: forecast error of Kalshi's price / our model / the model slid to the book's line /
//                price + book mix (fitted on earlier days only), and two FROZEN paper tests (book_anchor_lib.mjs TESTS).
// Days before Dec 21 are paired from older files (book read later than the price): guide only. PROVEN needs 10+ days from Dec 21 on.
// Shadow: nothing here changes the board, the tickets or the combos. Tonight's lines are listed only once a test is PROVEN.
// Run: node scripts/book_anchor.mjs   Output: data/sports/book_anchor.json (app: Sports > NBA > Kalshi safest combos > "Does the sportsbook know more than Kalshi's price?")
import fs from 'node:fs'; import zlib from 'node:zlib';
import { snapshot, gradeRows, pairPast, buildAnchor, tonight, COLS, FRESH_FROM, TESTS } from './book_anchor_lib.mjs';
const rd = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } }, gz = f => JSON.parse(zlib.gunzipSync(fs.readFileSync(f)));
const DIR = process.env.ANCHOR_DIR || 'data/sports/book_anchor', OUT = process.env.ANCHOR_OUT || 'data/sports/book_anchor.json', now = +process.env.ANCHOR_NOW || Date.now();
const KP = rd('data/sports/kalshi_props.json', null), B = rd('data/sports/book_props.json', null), P = rd('data/sports/prob.json', null), TR = rd('data/sports/tracker/games.json', { done: [], rows: [] });
fs.mkdirSync(DIR, { recursive: true });
// a) tonight's pairs
let today = null, rowsNow = [];
if (P && P.date && P.date >= FRESH_FROM && !fs.existsSync(`${DIR}/${P.date}.json.gz`)) { const f = `${DIR}/${P.date}.json`, prev = rd(f, null), rows = snapshot(KP, B, P, prev ? prev.rows : [], now);
  if (rows.length) { rowsNow = rows; fs.writeFileSync(f, JSON.stringify({ date: P.date, at: new Date(now).toISOString(), src: 'Kalshi player lines + DraftKings player lines via ESPN, read in the same run', cols: COLS.slice(0, 10), rows }));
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
  if (!fs.existsSync(`${BL}/${d}.json.gz`)) continue; try { const rows = pairPast(gz(`${PP}/${f}`).legs, gz(`${BL}/${d}.json.gz`).rows); if (rows.length) days.push({ date: d, rows }); } catch (e) { console.log('book anchor: unreadable past day', d, e.message); } }
for (const f of fs.readdirSync(DIR).filter(x => x.endsWith('.json.gz')).sort()) { try { const j = gz(`${DIR}/${f}`); if (j.date >= FRESH_FROM) days.push({ date: j.date, rows: j.rows }); } catch (e) { console.log('book anchor: unreadable', f); } }
const S = buildAnchor(days), prevOut = rd(OUT, null);
if (!today && prevOut && prevOut.today && P && prevOut.today.date === P.date && fs.existsSync(`${DIR}/${P.date}.json`)) { today = prevOut.today; rowsNow = (rd(`${DIR}/${P.date}.json`, {}).rows) || []; }
let tn = null; if (S.now && today && rowsNow.length) { const all = tonight(S.now, rowsNow), proven = S.tests.filter(t => t.status === 'proven').sort((a, b) => a.need - b.need)[0];
  tn = { date: today.date, lines: all.length, fire: Object.fromEntries(TESTS.map(T => [T.id, all.filter(x => x.edge >= T.need - 1e-9).length])), list: proven ? all.filter(x => x.edge >= proven.need - 1e-9).slice(0, 15) : [] }; }
fs.writeFileSync(OUT, JSON.stringify({ updated: new Date().toISOString(), mode: 'shadow', src: 'Kalshi NBA player lines (real ask and bid) + DraftKings player lines via ESPN (free), graded from the box scores', today, ...S, tonight: tn,
  note: 'The sportsbook prices one line per player and stat. Our model\'s curve is slid to agree with the sportsbook at that line, which gives a "sportsbook chance" for every Kalshi line. For each day the mix of Kalshi\'s price and that chance is fitted only on earlier days, then scored on that day. "Error" = average squared miss of the chance (lower is better). Days before ' + FRESH_FROM + ' are a guide only: there the sportsbook\'s line was read up to a few hours later than Kalshi\'s price, which flatters the sportsbook. Paper only; nothing else in the app uses this yet.' }));
console.log('book anchor:', today ? `${today.date} paired ${today.lines} lines (${today.players} players, ${today.games} games)` : 'no new pairs', '| graded now', gradedNow, '|', S.days, 'days,', S.lines, 'lines | book share', S.now ? S.now.share + ' (t ' + S.now.t + ')' : '-', '| forward error price', S.fwd.price, 'own model', S.fwd.own, 'book-slid', S.fwd.book, 'mix', S.fwd.mix, `(${S.wonDays} of ${S.checkedDays} days)`, '|', S.status, '| tests', S.tests.map(t => `${t.id} ${t.all.n} bets back ${t.all.roi == null ? '-' : (1 + t.all.roi).toFixed(3)} (fresh ${t.fresh.n}) ${t.status}`).join(', '), '| tonight', tn ? JSON.stringify(tn.fire) + ' of ' + tn.lines : '-');
