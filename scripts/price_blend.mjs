// PRICE + MODEL MIX (v12.70, Dec 18; targets T2 / T1 "use the Kalshi price as a model input"). Runs by itself in the sports robot,
// right after scripts/price_study.mjs.
// Why: the price study showed Kalshi's price is closer to what happens than our player model. The money question is narrower:
// does the model know ANYTHING the price does not? If it does, price and model together must forecast better than the price alone on
// days the mix never saw, and only then can a value bet exist. If it does not, the honest chance to show for a leg is Kalshi's price.
// How: every graded Kalshi player line (data/sports/prob_prices/DATE.json.gz). For each day the mix (how much to trust price vs model)
// is fitted ONLY on the days before it, then scored on that day: forecast error of price / model / mix, and two FROZEN paper tests
// (price_blend_lib.mjs TESTS: buy the side the mix puts 1 / 3+ points above its full cost, fee included).
// Days up to Dec 17 were seen when the rules were written, so PROVEN needs 10+ days from Dec 18 on. Until then: IN TEST, shadow.
// Nothing here changes the board, the tickets or the combos. Tonight's qualifying lines are listed only once a test is PROVEN.
// Run: node scripts/price_blend.mjs   Output: data/sports/price_blend.json (app: Sports > NBA > Kalshi safest combos > "Does our model know more than the price?")
import fs from 'node:fs'; import zlib from 'node:zlib';
import { buildBlend, tonight, TESTS } from './price_blend_lib.mjs';
const DIR = process.env.PRICE_DIR || 'data/sports/prob_prices', OUT = process.env.BLEND_OUT || 'data/sports/price_blend.json';
const rj = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const days = [];
for (const f of (fs.existsSync(DIR) ? fs.readdirSync(DIR) : []).filter(x => /^\d{4}-\d\d-\d\d\.json\.gz$/.test(x)).sort()) {
  try { const j = JSON.parse(zlib.gunzipSync(fs.readFileSync(`${DIR}/${f}`))); if (Array.isArray(j.legs)) days.push({ date: j.date || f.slice(0, 10), rows: j.legs }); } catch (e) { console.log('price mix: unreadable', f, e.message); } }
const S = buildBlend(days);
// tonight: Kalshi's listed lines + the model's chance for the same line (only when both files are for the same day and the mix exists)
let tn = null; try { const KP = rj('data/sports/kalshi_props.json'), P = rj('data/sports/prob.json');
  if (S.now && KP && P && KP.date === P.date && KP.props) { const nk = s => String(s).normalize('NFD').replace(/[^a-zA-Z]/g, '').toLowerCase(), M = new Map();
    for (const g of P.games || []) for (const t of g.teams || []) for (const p of t.players || []) M.set(nk(p.name), p.st || {});
    const all = tonight(S.now, KP.props, (name, stat, line) => { const st = M.get(nk(name)), v = st && st[stat] && st[stat].lines && st[stat].lines[line]; return v >= 0 && v <= 1 ? v : null; });
    const proven = S.tests.filter(t => t.status === 'proven').sort((a, b) => a.need - b.need)[0];
    tn = { date: KP.date, lines: all.length, fire: Object.fromEntries(TESTS.map(T => [T.id, all.filter(x => x.edge >= T.need - 1e-9).length])), list: proven ? all.filter(x => x.edge >= proven.need - 1e-9).slice(0, 15) : [] }; } } catch (e) { console.log('price mix: tonight failed', e.message); }
fs.writeFileSync(OUT, JSON.stringify({ updated: new Date().toISOString(), mode: 'shadow', src: 'Kalshi NBA player lines (real ask and bid saved before the first tip-off) + the player model, graded from the box scores', ...S, tonight: tn,
  note: 'For every day the mix of price and model is fitted only on the days before it, then scored on that day. "Error" = average squared miss of the chance (lower is better). The tests have fixed rules; days before ' + S.freshFrom + ' were seen before the rules were written and cannot prove anything. Paper only; nothing else in the app uses the mix yet.' }));
console.log('price mix:', S.days, 'days,', S.lines, 'lines | model share', S.now ? S.now.share + ' (t ' + S.now.t + ')' : '-', '| forward error price', S.fwd.price, 'model', S.fwd.model, 'mix', S.fwd.mix, `(${S.wonDays} of ${S.checkedDays} days)`, '|', S.status, '| tests', S.tests.map(t => `${t.id} ${t.all.n} bets back ${t.all.roi == null ? '-' : (1 + t.all.roi).toFixed(3)} (fresh ${t.fresh.n}) ${t.status}`).join(', '), '| tonight', tn ? JSON.stringify(tn.fire) + ' of ' + tn.lines : '-');
