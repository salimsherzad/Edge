// WHERE DOES KALSHI'S PRICE KNOW MORE THAN OUR PLAYER MODEL? (v13.66, Dec 31; target T1). Runs by itself in the sports robot, right
// after scripts/price_blend.mjs. Rules (all fixed before the first run) are in scripts/prob_gap_lib.mjs.
// Reads every graded Kalshi player line (data/sports/prob_prices/DATE.json.gz) + the box scores (tracker), puts each line into groups
// (stat, price band, starter / bench, usual minutes, teammates out, back from a missed game, second night in a row, model above / below
// the price, and - after the game - how many minutes he really played) and counts per group how much closer the price was than the model.
// COUNTING ONLY: nothing here changes a chance, a pick, a ticket or a bet. It tells the builder where the next model work has to go.
// Run: node scripts/prob_gap.mjs   Output: data/sports/prob_gap.json (app: Sports > NBA > Kalshi safest combos > "Where does the price know more than our model?")
import fs from 'node:fs'; import zlib from 'node:zlib';
import { sample } from './price_blend_lib.mjs';
import { allRows } from './prob_rows.mjs';
import { index, groupsOf, study, words, ID } from './prob_gap_lib.mjs';
const DIR = process.env.PRICE_DIR || 'data/sports/prob_prices', OUT = process.env.GAP_OUT || 'data/sports/prob_gap.json';
const ctx = index(allRows()), L = []; let noCtx = 0, files = 0;
for (const f of (fs.existsSync(DIR) ? fs.readdirSync(DIR) : []).filter(x => /^\d{4}-\d\d-\d\d\.json\.gz$/.test(x)).sort()) {
  try { const j = JSON.parse(zlib.gunzipSync(fs.readFileSync(`${DIR}/${f}`))), date = j.date || f.slice(0, 10); if (!Array.isArray(j.legs)) continue; files++; const memo = new Map();
    for (const r of j.legs) { const s = sample(date, r); if (!s) continue; if (!memo.has(r[0])) memo.set(r[0], ctx(r[0], date)); const c = memo.get(r[0]); if (!c) noCtx++;
      const eM = (s.m - s.y) ** 2, eP = (s.mid - s.y) ** 2; L.push({ d: date, c: s.c, gap: eM - eP, eM, eP, m: s.m, p: s.mid, y: s.y, g: groupsOf(s, c) }); } } catch (e) { console.log('price gap: unreadable', f, e.message); } }
const S = study(L);
fs.writeFileSync(OUT, JSON.stringify({ updated: new Date().toISOString(), mode: 'counting', src: 'Kalshi NBA player lines (real ask and bid saved before the first tip-off) + the player model, graded from the box scores; what was known about each player comes from box scores before that day only', ...S, noBox: noCtx, words: words(S),
  note: '"Miss" = average squared miss of the chance (lower is better). Gap = model miss minus price miss. A group is marked only when its gap differs from all other lines by a luck check counted per player-night, in the same direction in both halves of the days (FOUND = t 3+, LIKELY = t 2+). About 30 groups are checked, so one or two LIKELY marks by luck are normal. Rules fixed before the first run (id ' + ID + '). Counting only: no chance, pick, ticket or bet uses this.' }));
console.log('price gap:', files, 'day files,', S.all.n, 'lines,', S.all.nights, 'player-nights | model', S.all.model, 'price', S.all.price, 'gap', S.all.gap, `(t ${S.all.t})`, '| no box-score read for', noCtx, 'lines | level alarm:', S.level.drift ? `${S.level.drift} for ${S.level.run} days (model ${S.level.last.model} price ${S.level.last.price} hit ${S.level.last.hit})` : 'none', '| marks:', S.fams.flatMap(F => F.rows.filter(r => r.mark).map(r => `${F.id}.${r.key} ${r.mark} t ${r.t}`)).join(', ') || 'none');
