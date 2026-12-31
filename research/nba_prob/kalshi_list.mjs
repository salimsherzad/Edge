// KALSHI'S EARLY LIST (Target T1, Dec 31, v13.69; follow-up to level_test.mjs "listed or not" and Ultron's unlisted_probe.mjs UL1).
// Run: node research/nba_prob/kalshi_list.mjs   (about 1 minute the first time, ~20 s a night after)   Output: data/sports/kalshi_list.json
// Why: on 17 price days the player model was too HIGH on players Kalshi does not list, even at the same usual minutes (UL1). But the
// list used there was saved near tip-off, so it may only be late news. Two questions:
//   1. TIMING: how much of Kalshi's player list is already there 3+ (and 6+) hours before each player's tip-off?
//   2. Does the EARLY list (known hours before the game) still split the players: model said vs really hit, same usual minutes?
// plus a forward check of the simplest possible use (multiply the chance of not-early players by their past hit / said).
//
// EVERYTHING BELOW WAS FIXED BEFORE THE FIRST RUN (id KL1, numbers in scripts/kalshi_list_lib.mjs). Do not tune (a new number = a new id):
//  - Early = the player has a line in the saved price day (data/sports/price_moves/DATE.json.gz) first seen 3+ hours before HIS tip-off.
//    Late = listed, first seen under 3 hours before. Never = not listed. Only players who played are counted (box score).
//  - Model = scripts/prob_model.mjs as it runs (no extra inputs), fitted on earlier games only: the first run refits every 7 game days,
//    later nightly runs fit once on all games before the new day. Lines 0.35x .. 1.9x his level (as level_test.mjs / UL1).
//  - Buckets = usual minutes (average of his last 10 games): 0-15, 15-22, 22-28, 28+.
//  - A counted day is saved in the file and never counted again (a ledger), so every later day is a new day.
//  - Forward check: chance x (hit / said of late + never players in the same bucket on all EARLIER days; needs 5 earlier days and 300
//    lines; kept inside 0.60 .. 1.10). 'passed' only with 10+ days from Dec 31 on, lower miss on those days, on all days, in both
//    halves, on 60%+ of the days, and t 2+ per day. A pass changes NOTHING by itself: it only says "worth a model-input trial".
//  - ADDED AFTER THE FIRST RUN (not part of the rule, cannot pass anything): 'upper' = the same forward check on players never listed
//    by tip-off, i.e. what the list would be worth if the tip-off list were known hours before.
import fs from 'node:fs'; import zlib from 'node:zlib';
import { buildSamples, fit, mean, pLine, KEYS, LINES, OPT } from '../../scripts/prob_model.mjs';
import { allRows, gameOdds } from '../../scripts/prob_rows.mjs';
import { ID, EARLY_H, EARLIER_H, BK, BKN, bk, MIN_DAYS, MIN_LINES, F_LO, F_HI, FRESH_FROM, NEED, firstSeen, groupOf, cell, addLine, addCell, missOf, factorOf, forward } from '../../scripts/kalshi_list_lib.mjs';
const OUT = 'data/sports/kalshi_list.json', PDIR = 'data/sports/price_moves', REFIT = 7, r3 = x => x == null ? null : +x.toFixed(3);
OPT.x = {};
let old = null; try { old = JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch { }
const ledger = old && old.id === ID && old.ledger ? old.ledger : {}, timing = old && old.id === ID && old.timing ? old.timing : {};
const priceDays = fs.existsSync(PDIR) ? fs.readdirSync(PDIR).filter(f => /^\d{4}-\d\d-\d\d\.json\.gz$/.test(f)).map(f => f.slice(0, 10)).sort() : [];
const { samples } = buildSamples(allRows(), gameOdds());
const byDay = new Map(); for (const s of samples) { if (!byDay.has(s.d)) byDay.set(s.d, []); byDay.get(s.d).push(s); }
const todo = priceDays.filter(d => !ledger[d] && byDay.has(d));
let M = null, at = -1e9;
todo.forEach((d, i) => { let day; try { day = JSON.parse(zlib.gunzipSync(fs.readFileSync(`${PDIR}/${d}.json.gz`))); } catch { return; }
  const seen = firstSeen(day); if (!seen.size) return;
  if (i - at >= REFIT) { M = fit(samples.filter(s => s.d < d)); at = i; }
  const D = { E: BK.map(cell), L: BK.map(cell), N: BK.map(cell) }; const played = new Set();
  for (const s of byDay.get(d)) { if (!s.l10.length) continue; const um = s.l10.reduce((a, r) => a + (r.min || 0), 0) / s.l10.length, c = D[groupOf(seen, s.p)][bk(um)];
    played.add(String(s.p).normalize('NFD').replace(/[^a-zA-Z]/g, '').toLowerCase()); c.pl++; c.mn += s.min || 0;
    for (const k of KEYS) { const mu = mean(M.beta[k], s.X[k]);
      for (const L of LINES[k]) { if (L < 0.35 * s.base[k] || L > 1.9 * s.base[k]) continue; addLine(c, pLine(M, k, mu, s.em, L, s.dv && s.dv[k]), s.y[k] >= L ? 1 : 0); } } }
  for (const g of ['E', 'L', 'N']) D[g] = D[g].map(c => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, +v.toFixed(4)])));
  ledger[d] = D; const hs = [...seen.values()], pl = [...seen.entries()];
  timing[d] = { listed: hs.length, h3: hs.filter(h => h >= EARLY_H).length, h6: hs.filter(h => h >= EARLIER_H).length, snaps: day.snaps || null, first: day.first || null,
    earlyPlayed: pl.filter(([p, h]) => h >= EARLY_H && played.has(p)).length, earlyNotPlayed: pl.filter(([p, h]) => h >= EARLY_H && !played.has(p)).length };
  console.log(d, 'counted:', hs.length, 'listed,', timing[d].h3, 'early'); });
const days = Object.keys(ledger).sort();
const tab = ds => { const T = { E: BK.map(cell), L: BK.map(cell), N: BK.map(cell) }; for (const d of ds) for (const g of ['E', 'L', 'N']) BK.forEach((_, b) => addCell(T[g][b], ledger[d][g][b]));
  const row = c => ({ players: c.pl, lines: c.n, said: r3(c.n ? c.p / c.n : null), hit: r3(c.n ? c.y / c.n : null), diff: r3(c.n ? (c.p - c.y) / c.n : null), minTonight: c.pl ? +(c.mn / c.pl).toFixed(1) : null });
  const out = { days: ds.length, from: ds[0] || null, to: ds[ds.length - 1] || null };
  for (const g of ['E', 'L', 'N']) { out[g] = BK.map((_, b) => ({ bucket: BKN[b], ...row(T[g][b]) })); out[g + 'all'] = row(T[g].reduce((a, c) => addCell(a, c), cell())); }
  const no = BK.map((_, b) => addCell(addCell(cell(), T.L[b]), T.N[b])); out.notEarly = BK.map((_, b) => ({ bucket: BKN[b], ...row(no[b]) })); out.notEarlyAll = row(no.reduce((a, c) => addCell(a, c), cell()));
  return out; };
const h = Math.floor(days.length / 2), all = tab(days), halves = [tab(days.slice(0, h)), tab(days.slice(h))], fresh = tab(days.filter(d => d >= FRESH_FROM));
const highDays = days.filter(d => { const c = cell(); BK.forEach((_, b) => { addCell(c, ledger[d].L[b]); addCell(c, ledger[d].N[b]); }); return c.p > c.y; }).length;
const tm = Object.values(timing), tsum = k => tm.reduce((s, x) => s + (x[k] || 0), 0);
const time = { days: tm.length, listed: tsum('listed'), share3: r3(tsum('h3') / (tsum('listed') || 1)), share6: r3(tsum('h6') / (tsum('listed') || 1)),
  earlyPlayedShare: r3(tsum('earlyPlayed') / ((tsum('earlyPlayed') + tsum('earlyNotPlayed')) || 1)), worstDay3: r3(Math.min(...tm.map(x => x.h3 / (x.listed || 1)))) };
const fw = forward(ledger), fwN = forward(ledger, ['N']), nextF = BK.map((_, b) => r3(factorOf(ledger, '9999-12-31', b)));
const pc = v => (100 * v).toFixed(1) + '%', mid = all.notEarly[1], midE = all.E[1], mid2 = all.notEarly[2], midE2 = all.E[2];
const words = `Kalshi's player list is known early: ${pc(time.share3)} of the players it lists are already there 3+ hours before their game (${pc(time.share6)} 6+ hours before; ${time.days} days). ` +
  `Players NOT on that early list who still played reached the model's targets less often than the model said: said ${pc(all.notEarlyAll.said)}, hit ${pc(all.notEarlyAll.hit)} (${all.notEarlyAll.lines.toLocaleString()} lines, model too high on ${highDays} of ${days.length} days). ` +
  `Same usual minutes, early-listed vs not: 15-22 min ${midE.diff > 0 ? '+' : ''}${(100 * midE.diff).toFixed(1)} vs ${mid.diff > 0 ? '+' : ''}${(100 * mid.diff).toFixed(1)} points; 22-28 min ${midE2.diff > 0 ? '+' : ''}${(100 * midE2.diff).toFixed(1)} vs ${mid2.diff > 0 ? '+' : ''}${(100 * mid2.diff).toFixed(1)}. ` +
  (fw.all.days ? `Forward check (chance cut by the earlier days' hit / said): miss ${fw.all.base} -> ${fw.all.corr} on ${fw.all.days} days, better on ${fw.all.better}; new days since Dec 31: ${fw.fresh.days} of ${NEED.fresh} needed. ` : '') +
  `Stage: ${fw.stage}. Nothing in the model, picks or tickets uses this yet.`;
const outJ = { id: ID, mode: 'counting', updated: new Date().toISOString(), from: days[0] || null, to: days[days.length - 1] || null, days: days.length,
  fixed: { earlyHours: EARLY_H, buckets: BKN, minDays: MIN_DAYS, minLines: MIN_LINES, lo: F_LO, hi: F_HI, freshFrom: FRESH_FROM, need: NEED },
  time, all, halves, fresh, highDays, forward: fw, nextFactor: nextF,
  upper: { note: 'Added AFTER the first run, an upper bound only: the same forward check on players Kalshi never listed by tip-off (not known 3 hours before). It cannot pass anything.', all: fwN.all, half: fwN.half, fresh: fwN.fresh }, words,
  note: 'Early = first seen on Kalshi\'s list 3+ hours before his tip-off (price days saved by the Sports robot). Said / hit = the player model fitted on earlier games only, every line 0.35x-1.9x his level, players who played. diff = said - hit (plus = model too high). Each day is counted once and kept. Rules fixed before the first run (id KL1); the first 17 days were already known when the rule was written (found on them), days from Dec 31 are new.',
  timing, ledger };
fs.writeFileSync(OUT, JSON.stringify(outJ));
console.log(words); for (const g of ['E', 'notEarly', 'L', 'N']) for (const r of all[g]) console.log(g.padEnd(9), JSON.stringify(r));
console.log('halves notEarly', JSON.stringify(halves.map(x => x.notEarly.map(r => r.diff))), 'E', JSON.stringify(halves.map(x => x.E.map(r => r.diff)))); console.log('upper (never listed)', JSON.stringify(fwN.all), JSON.stringify(fwN.half)); console.log('forward', JSON.stringify(fw.all), JSON.stringify(fw.half), fw.stage, 'next factor', nextF);
