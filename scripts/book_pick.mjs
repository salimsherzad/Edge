// SPORTSBOOK-COUNTED PICKS (v13.49, Dec 28; target T2 "tickets only from the legs with the highest chance"). Runs by itself in the
// sports robot, right after the sportsbook anchor (scripts/book_anchor.mjs), and reads only that step's files. No request to anyone.
// Why: the anchor test says our model, slid to agree with DraftKings' line, forecasts every line better than the model alone
// (error 0.1606 vs 0.1674 on the first days). Tickets use only the safest few legs, so this asks the ticket question directly:
// each day, the 10 safest legs per band picked BY THE MODEL ALONE next to the 10 picked WITH THE SPORTSBOOK COUNTED IN (same
// players, same Kalshi lines, read at the same moment before tip), graded from the box scores the next day.
// The rule is fixed in scripts/book_pick_lib.mjs (new days from Dec 28; verdict at 10 / 20 / 30 game days). SHADOW: nothing uses it
// until status = 'on'; then scripts/prob_tickets.mjs rates the legs of players the sportsbook prices with the slid chance by itself.
// Run: node scripts/book_pick.mjs   Output: data/sports/book_pick.json (app: Sports > NBA > Model tickets > "Picking legs with the sportsbook counted in")
import fs from 'node:fs'; import zlib from 'node:zlib';
import { buildPick, tonightPicks, BAND_NAMES, FRESH_FROM } from './book_pick_lib.mjs';
const rd = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } }, gz = f => JSON.parse(zlib.gunzipSync(fs.readFileSync(f)));
const DIR = process.env.ANCHOR_DIR || 'data/sports/book_anchor', OUT = process.env.PICK_OUT || 'data/sports/book_pick.json';
const days = []; for (const f of (fs.existsSync(DIR) ? fs.readdirSync(DIR) : []).filter(x => /^\d{4}-\d\d-\d\d\.json\.gz$/.test(x)).sort()) { try { const j = gz(`${DIR}/${f}`); if (Array.isArray(j.rows) && j.rows.length) days.push({ date: j.date, rows: j.rows }); } catch (e) { console.log('book picks: unreadable', f); } }
const A = rd('data/sports/book_anchor.json', null), prev = rd(OUT, null), slide = A && A.slide ? A.slide.status : null;
const S = buildPick(days, slide, prev);
// tonight: the newest ungraded day file (display only; a game that has started keeps the rows saved before its tip)
let tn = null; { const f = (fs.existsSync(DIR) ? fs.readdirSync(DIR) : []).filter(x => /^\d{4}-\d\d-\d\d\.json$/.test(x)).sort().pop(), j = f ? rd(`${DIR}/${f}`, null) : null;
  if (j && Array.isArray(j.rows) && j.rows.length) tn = { date: j.date, at: j.at, players: new Set(j.rows.map(r => r[1])).size, picks: tonightPicks(j.rows) }; }
fs.writeFileSync(OUT, JSON.stringify({ updated: new Date().toISOString(), mode: 'shadow', src: 'data/sports/book_anchor day files: Kalshi player lines + DraftKings player lines read in the same run, graded from the box scores',
  anchor: slide, bands: BAND_NAMES, ...S, tonight: tn,
  note: 'Each day: the ' + S.top + ' safest legs per band (one per player, the highest Kalshi line still inside the band) picked two ways from the same lines: by our model alone, and by our model moved to agree with the sportsbook\'s line. Hit = he reached the line; a player who did not play is no bet. "Back per $1" = paper money at Kalshi\'s real ask with the fee, single legs. Days before ' + FRESH_FROM + ' existed when the rule was written: guide only. Hit rate is not profit.' }));
const sh = t => `model ${t.m.all.hit == null ? '-' : (100 * t.m.all.hit).toFixed(1) + '%'} of ${t.m.all.n} | with book ${t.b.all.hit == null ? '-' : (100 * t.b.all.hit).toFixed(1) + '%'} of ${t.b.all.n}`;
console.log('book picks:', days.length, 'graded days | new days', S.fresh.days, sh(S.fresh), '| guide days', S.guide.days, sh(S.guide), '| status', S.status, '| tonight', tn ? tn.date + ' ' + Object.values(tn.picks).reduce((s, x) => s + x.length, 0) + ' picks' : '-');
