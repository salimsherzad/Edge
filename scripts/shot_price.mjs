// DOES KALSHI'S PRICE ALREADY KNOW "HIS SHOTS FELL MORE THAN USUAL"? (v13.76, Jan 1; target T2: real value vs the price.)
// Runs by itself in the sports robot, after the ticket robot has graded yesterday's prices.
// The head-to-head cards say when a player's last 5 games look strong only because more of his shots fell than usual, and the nightly
// test found he then scores UNDER his last 10 (hot) or ABOVE it (cold). Whether that is MONEY depends on Kalshi's price: this script
// places the paper bets of the fixed rule SP1 (scripts/shot_price_lib.mjs: one points line per player per day, NO after a hot run,
// YES after a cold run, real ask / bid + fee) on every graded price day and keeps the count.
// Days before Jan 1 are a guide only. PROVEN needs 150+ bets on 10+ new days, both halves up, above the control, t 2+.
// Shadow: nothing here changes the board, the chances, the tickets or the combos. Tonight's names are listed only once a test is PROVEN.
// Run: node scripts/shot_price.mjs   Output: data/sports/shot_price.json (app: Sports > Head-to-head > blue shot box, "At Kalshi's price")
import fs from 'node:fs'; import zlib from 'node:zlib';
import { allRows } from './prob_rows.mjs';
import { buildStudy, gamesBy, tonight, ID, FRESH_FROM } from './shot_price_lib.mjs';
const rd = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } }, gz = f => JSON.parse(zlib.gunzipSync(fs.readFileSync(f)));
const DIR = process.env.PRICE_DIR || 'data/sports/prob_prices', OUT = process.env.SHOTP_OUT || 'data/sports/shot_price.json';
const G = gamesBy(allRows()), days = [];
for (const f of (fs.existsSync(DIR) ? fs.readdirSync(DIR) : []).filter(x => /^\d{4}-\d\d-\d\d\.json\.gz$/.test(x)).sort()) { try { const j = gz(`${DIR}/${f}`); if (Array.isArray(j.legs) && j.legs.length) days.push({ date: j.date || f.slice(0, 10), legs: j.legs }); } catch (e) { console.log('shot price: unreadable day', f, e.message); } }
const S = buildStudy(days, G), KP = rd('data/sports/kalshi_props.json', null), P = rd('data/sports/prob.json', null);
let tn = null; if (KP && KP.date && KP.props && P && P.date === KP.date && !days.some(d => d.date === KP.date)) { const L = tonight(KP.date, KP.props, G), proven = new Set(S.tests.filter(t => t.status === 'proven').map(t => t.id));
  tn = { date: KP.date, hot: L.filter(x => x.test === 'HN').length, cold: L.filter(x => x.test === 'CY').length, list: proven.size ? L.filter(x => proven.has(x.test)).slice(0, 20) : [] }; }
fs.writeFileSync(OUT, JSON.stringify({ updated: new Date().toISOString(), mode: 'shadow', src: 'Kalshi NBA player lines (real ask and bid, saved before tip-off) + ESPN box scores', ...S, tonight: tn,
  note: `Rule ${ID}, fixed before the first run: one points line per player per day (the one priced closest to 50¢), NO when his shots fell 15%+ more than his usual over his last 5 games, YES when they fell 15%+ less. $1 paper bets at Kalshi's real price with its fee; a player who sits is a refund. Days before ${FRESH_FROM} are a guide only. Paper only; nothing else in the app uses this.` }));
console.log('shot price:', S.days, 'price days', S.from, '->', S.to, '| players hot', S.players.hot, 'same', S.players.same, 'cold', S.players.cold, '|', S.tests.map(t => `${t.id} guide ${t.guide.n} bets back ${t.guide.roi == null ? '-' : (1 + t.guide.roi).toFixed(3)} (ctl ${t.guide.ctl == null ? '-' : (1 + t.guide.ctl).toFixed(3)}, t ${t.guide.t}) / new ${t.fresh.n} back ${t.fresh.roi == null ? '-' : (1 + t.fresh.roi).toFixed(3)} ${t.status}`).join(' | '), '| tonight', tn ? `${tn.hot} hot, ${tn.cold} cold` : '-');
