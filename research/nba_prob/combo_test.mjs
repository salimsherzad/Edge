// PAST-SEASON TEST of the Kalshi safest combos (Target T7 step 2 + 4, Dec 15). Run: node research/nba_prob/combo_test.mjs  (about 1-2 minutes)
// Question: when the robot's combo rule says "all 8 legs hit about 80%", how often did ALL legs really hit on nights it never saw?
// How: walk-forward over every game day since Dec 1 2025. The player model is fitted ONLY on games before that day (refitted every 7 days),
// then that day's legs and combos are built with the exact code the robot runs (scripts/kalshi_combo_lib.mjs pickLegs + buildCombos:
// model 90%+, his own season log agrees, 22+ minutes for YES, not just back from missed games, 6 legs a player at most; games in pairs;
// 25 / 37 / 50 legs) and graded from the box scores. Also reports the real hit rate of legs by safety flag (legFlags). Nothing is tuned on the test days.
// Control ("log"): the same builder, but the leg's chance is the player's plain season hit rate instead of the model (the old board way).
// "indep" = what the win rate would be if the legs of a combo did not move together (each leg at the real hit rate of its tier).
// Honest limits (also written in the output):
//  - no Kalshi prices exist for past seasons, so the price check is not applied and this is win rate, NOT profit;
//  - which lines Kalshi lists is copied from Dec 15 (lines between LO and HI times his expected number; set LIST=all for every grid line);
//  - past days only contain players who really played (live, a late scratch is a void leg) and no injury-report tags.
// DAY COMBO (v12.59): the app's "All games tonight" combo takes the surest legs of the WHOLE night instead of one pair of games. Same walk-forward:
// on every night with 3+ games, the 10 / 15 / 25 / 37 / 50 surest normal legs of all games together (same order as the robot: orderPool, no
// weaker legs), graded; control = the same picker on plain season records. A night without that many sure legs gives no combo of that size.
// Output: data/sports/kalshi_combo_test.json (re-run every night in learn.yml; shown in the app under "Kalshi safest combos").
import fs from 'node:fs';
import { buildSamples, fit, predict, KEYS } from '../../scripts/prob_model.mjs';
import { allRows, gameOdds } from '../../scripts/prob_rows.mjs';
import { pickLegs, buildCombos, orderPool, SIZES, MINP, teamFlags } from '../../scripts/kalshi_combo_lib.mjs';
const START = process.env.START || '2025-12-01', REFIT = 7, NP = 6, LIST = process.env.LIST || 'usual';
// Kalshi's line grid and the usual listed range around the player's expected number (measured from data/sports/kalshi_props.json, Dec 15)
const GRID = { pts: [5, 10, 15, 20, 25, 30, 35, 40], reb: [2, 4, 6, 8, 10, 12, 14, 16, 18], ast: [2, 4, 6, 8, 10, 12, 14], pra: [10, 15, 20, 25, 30, 35, 40, 45, 50, 55] };
const RANGE = { pts: [0.66, 1.72], reb: [0.58, 1.95], ast: [0.83, 2.5], pra: [0.79, 1.28] };
const r3 = x => x == null ? null : +x.toFixed(3), pct = x => x == null ? '  -  ' : (100 * x).toFixed(1) + '%';
const rows = allRows(), { samples } = buildSamples(rows, gameOdds());
// each player's games of the CURRENT season before each day (player_pages format: index 5 / 6 / 7 = points / rebounds / assists)
const rowOf = new Map(); for (const r of rows) rowOf.set(r.d + '|' + r.p, r);
const allDays = [...new Set(rows.map(r => r.d))].sort(), seasonOf = {}; { let s = allDays[0], prev = null; for (const d of allDays) { if (prev && (Date.parse(d) - Date.parse(prev)) / 864e5 > 60) s = d; seasonOf[d] = s; prev = d; } }
const byDay = new Map(); for (const s of samples) { if (!byDay.has(s.d)) byDay.set(s.d, []); byDay.get(s.d).push(s); }
const days = [...byDay.keys()].sort().filter(d => d >= START), per = i => Math.min(NP - 1, Math.floor(i * NP / days.length));
const log = new Map(); // player -> { season, g: [] }
const addLog = d => { for (const s of byDay.get(d) || []) { let L = log.get(s.p); if (!L || L.season !== seasonOf[d]) log.set(s.p, L = { season: seasonOf[d], g: [] }); L.g.push([d, s.opp, 0, 0, s.min, s.y.pts, s.y.reb, s.y.ast, s.y.tpm, 0]); } };
for (const d of [...byDay.keys()].sort()) if (d < START) addLog(d);
const WHO = ['model', 'log'], A = {}; // who -> size -> period -> [combos, won, said, legs, hits]
const legT = {}, add = (o, k, hit, p) => { const a = o[k] ||= [0, 0, 0]; a[0]++; a[1] += hit; a[2] += p; };
const store = []; // model combos, for the "legs moving together" check
const DAYN = [10, 15, 25, 37, 50], DAY = {}, dayPool = [0, 0]; // who -> n -> part -> [nights, won, said, legs, hits, one miss, 2+ misses]; nights with 3+ games, sure legs that night
let M, at = -1e9;
days.forEach((d, i) => { if (i - at >= REFIT) { M = fit(samples.filter(s => s.d < d)); at = i; }
  const today = byDay.get(d), gm = new Map(); for (const s of today) { const r = rowOf.get(d + '|' + s.p); if (!r) continue; if (!gm.has(r.g)) gm.set(r.g, []); gm.get(r.g).push(s); }
  const yOf = new Map(today.map(s => [s.p, s.y]));
  const build = who => [...gm.keys()].sort().map(id => { const ss = gm.get(id), tms = [...new Set(ss.map(s => s.tm))].sort(), props = {}, pages = {};
    const teams = tms.map(tm => ({ abbr: tm, name: tm, players: ss.filter(s => s.tm === tm && log.get(s.p) && log.get(s.p).season === seasonOf[d]).map(s => { const pr = predict(M, s), G = log.get(s.p).g, st = {}; props[s.p] = {}; pages[s.p] = { g: G };
      for (const k of KEYS) { if (!GRID[k]) continue; const mu = pr[k].mu, col = { pts: 5, reb: 6, ast: 7 }, v = g => k === 'pra' ? g[5] + g[6] + g[7] : g[col[k]];
        props[s.p][k] = GRID[k].filter(L => LIST === 'all' || (L >= RANGE[k][0] * mu && L <= RANGE[k][1] * mu)).map(L => [L, 0.95, 0.05]); // price neutral: the price check always passes
        // model: the same line list the live engine writes to prob.json; log: his season hit rate at Kalshi's lines
        st[k] = { lines: who === 'model' ? Object.fromEntries(Object.entries(pr[k].lines).filter(([ln, c]) => c >= 0.03 && (c <= 0.995 || +ln >= 0.35 * mu)).map(([ln, c]) => [ln, r3(c)]))
          : Object.fromEntries(GRID[k].map(L => [L, Math.min(0.98, Math.max(0.02, G.filter(g => v(g) >= L).length / (G.length || 1)))])) }; }
      return { name: s.p, pos: s.pos, status: null, min: Math.round(s.em), st, tf: teamFlags({ b2b: s.b2b, spread: s.expMg, out: (s.missNames || []).length }), ...(s.missed >= 2 ? { back: 1 } : {}) }; }) }));
    return { legs: pickLegs({ id, name: tms.join(' - '), teams }, props, pages) }; });
  for (const who of WHO) { const games = build(who);
    for (const g of games) for (const l of g.legs) { const got = l.k === 'pra' ? yOf.get(l.p).pts + yOf.get(l.p).reb + yOf.get(l.p).ast : yOf.get(l.p)[l.k]; l.hit = (l.side === 'yes') === (got >= l.line) ? 1 : 0; l.band = l.chance >= 0.97 ? '97%+' : l.chance >= 0.95 ? '95-97%' : '90-95%';
      if (who === 'model') { add(legT, 'all', l.hit, l.chance); add(legT, l.side, l.hit, l.chance); add(legT, l.band, l.hit, l.chance); add(legT, 'tier ' + l.tier, l.hit, l.chance); for (const f of l.flags || []) add(legT, 'flag ' + f, l.hit, l.chance); add(legT, (l.flags || []).length ? 'flagged' : 'clean', l.hit, l.chance); add(legT, 'flags ' + Math.min(3, (l.flags || []).length), l.hit, l.chance); { const tfl = (l.flags || []).filter(f => f === 'b2b' || f === 'blowout' || f === 'short'), sh = tfl.length ? 'shaky' : 'ok'; add(legT, 'team ' + sh, l.hit, l.chance); if (l.tier === 1) { add(legT, 't1 team ' + sh, l.hit, l.chance); add(legT, 't1 ' + l.side + ' ' + sh, l.hit, l.chance); for (const f of tfl) add(legT, 't1 ' + f, l.hit, l.chance); } } add(legT, 'stat ' + l.k, l.hit, l.chance); add(legT, 'p' + per(i), l.hit, l.chance); } }
    for (let j = 0; j < games.length; j += 2) { const pool = games.slice(j, j + 2).flatMap(g => g.legs);
      for (const c of buildCombos(pool)) { const won = c.legs.every(l => l.hit) ? 1 : 0, hits = c.legs.filter(l => l.hit).length;
        for (const part of [per(i), 'all']) { const a = ((A[who] ||= {})[c.size] ||= {})[part] ||= [0, 0, 0, 0, 0]; a[0]++; a[1] += won; a[2] += c.said; a[3] += c.legs.length; a[4] += hits; }
        if (who === 'model') store.push({ size: c.size, won, miss: c.legs.length - hits, n: c.legs.length, tiers: c.legs.map(l => l.band + l.side) }); } }
    // the whole night as one pool (app: "All games tonight")
    if (games.length > 2) { const pool = orderPool(games.flatMap(g => g.legs)).filter(l => l.tier !== 2); if (who === 'model') { dayPool[0]++; dayPool[1] += pool.length; }
      for (const n of DAYN) { if (pool.length < n) continue; const pick = pool.slice(0, n), hits = pick.filter(l => l.hit).length, miss = n - hits, said = pick.reduce((a, l) => a * l.chance, 1);
        for (const part of [per(i), 'all']) { const a = ((DAY[who] ||= {})[n] ||= {})[part] ||= [0, 0, 0, 0, 0, 0, 0]; a[0]++; a[1] += miss ? 0 : 1; a[2] += said; a[3] += n; a[4] += hits; a[5] += miss === 1 ? 1 : 0; a[6] += miss >= 2 ? 1 : 0; } } } }
  addLog(d); });
// what a combo would win if its legs were independent: each leg at the real hit rate of its tier
const rate = k => legT[k] && legT[k][0] ? legT[k][1] / legT[k][0] : null;
const indepOf = c => c.tiers.reduce((a, t) => a * (rate(t.replace(/yes|no/, '')) ?? 0.95), 1);
const R = { updated: new Date().toISOString(), from: days[0], to: days[days.length - 1], days: days.length, periods: NP, lines: LIST, minChance: MINP, sizes: [], legs: {}, notes: [] };
console.log(`combo test: ${days.length} game days ${days[0]} .. ${days[days.length - 1]}, lines: ${LIST}\n`);
for (const S of SIZES) { const m = A.model?.[S.id] || {}, b = A.log?.[S.id] || {}, w = a => a && a[0] ? a[1] / a[0] : null, cs = store.filter(c => c.size === S.id);
  const row = { id: S.id, name: S.name, combos: m.all?.[0] || 0, won: m.all?.[1] || 0, win: r3(w(m.all)), said: m.all ? r3(m.all[2] / m.all[0]) : null, indep: cs.length ? r3(cs.reduce((a, c) => a + indepOf(c), 0) / cs.length) : null,
    legsAvg: m.all ? +(m.all[3] / m.all[0]).toFixed(1) : null, legHit: m.all ? r3(m.all[4] / m.all[3]) : null, oneMiss: cs.length ? r3(cs.filter(c => c.miss === 1).length / cs.length) : null, twoPlus: cs.length ? r3(cs.filter(c => c.miss >= 2).length / cs.length) : null,
    periods: [...Array(NP).keys()].map(t => ({ n: m[t]?.[0] || 0, win: r3(w(m[t])), said: m[t] ? r3(m[t][2] / m[t][0]) : null, logWin: r3(w(b[t])) })),
    log: { combos: b.all?.[0] || 0, win: r3(w(b.all)), legHit: b.all ? r3(b.all[4] / b.all[3]) : null } };
  row.aheadOfLogEveryPeriod = row.periods.every(p => p.win != null && p.logWin != null && p.win > p.logWin);
  row.needsPay = row.win ? +(1 / row.win).toFixed(2) : null; // the combo must pay at least this much per $1 to break even
  row.maxLegCost = row.win && row.legsAvg ? r3(Math.pow(row.win, 1 / row.legsAvg)) : null; // break-even price per leg if the combo is priced like its legs multiplied
  R.sizes.push(row);
  console.log(S.name.padEnd(9), `n${String(row.combos).padStart(4)} legs ${row.legsAvg}  ALL HIT ${pct(row.win)}  (said ${pct(row.said)}, if independent ${pct(row.indep)})  legs hit ${pct(row.legHit)}  one miss ${pct(row.oneMiss)}  2+ ${pct(row.twoPlus)}  break-even leg price ${row.maxLegCost}`);
  console.log('          periods model', row.periods.map(p => pct(p.win)).join(' / '), ' said', row.periods.map(p => pct(p.said)).join(' / '), '\n          control (season log instead of model): n' + row.log.combos, 'all hit', pct(row.log.win), 'legs', pct(row.log.legHit), ' periods', row.periods.map(p => pct(p.logWin)).join(' / '), row.aheadOfLogEveryPeriod ? ' -> model AHEAD in every period' : ''); }
console.log('\nLEGS (model rule, every leg picked):');
for (const k of ['all', 'yes', 'no', '90-95%', '95-97%', '97%+', 'tier 1', 'tier 2', 'clean', 'flagged', 'flags 0', 'flags 1', 'flags 2', 'flags 3', 'flag small', 'flag swing', 'flag mins', 'flag seen', 'flag boom', 'flag recent', 'flag role', 'flag b2b', 'flag blowout', 'flag short', 'team ok', 'team shaky', 't1 team ok', 't1 team shaky', 't1 b2b', 't1 blowout', 't1 short', 't1 yes ok', 't1 yes shaky', 't1 no ok', 't1 no shaky', 'stat pts', 'stat reb', 'stat ast', 'stat tpm', 'stat pra', ...[...Array(NP).keys()].map(t => 'p' + t)]) { const a = legT[k]; if (!a) continue; R.legs[k] = { n: a[0], hit: r3(a[1] / a[0]), said: r3(a[2] / a[0]) }; console.log(k.padEnd(9), `n${String(a[0]).padStart(6)}  hit ${pct(a[1] / a[0])}  said ${pct(a[2] / a[0])}`); }
// the whole-night combo
{ const w = a => a && a[0] ? a[1] / a[0] : null; R.day = { nights: dayPool[0], poolAvg: dayPool[0] ? +(dayPool[1] / dayPool[0]).toFixed(1) : null, sizes: [] };
  console.log(`\nALL GAMES OF A NIGHT (3+ games): ${dayPool[0]} nights, ${R.day.poolAvg} sure legs a night on average`);
  for (const n of DAYN) { const m = DAY.model?.[n] || {}, b = DAY.log?.[n] || {}, a = m.all;
    const row = { n, nights: a ? a[0] : 0, won: a ? a[1] : 0, win: r3(w(a)), said: a ? r3(a[2] / a[0]) : null, legHit: a ? r3(a[4] / a[3]) : null, oneMiss: a ? r3(a[5] / a[0]) : null, twoPlus: a ? r3(a[6] / a[0]) : null,
      periods: [...Array(NP).keys()].map(t => ({ n: m[t]?.[0] || 0, win: r3(w(m[t])), said: m[t] ? r3(m[t][2] / m[t][0]) : null, logN: b[t]?.[0] || 0, logWin: r3(w(b[t])) })), log: { nights: b.all?.[0] || 0, win: r3(w(b.all)), legHit: b.all ? r3(b.all[4] / b.all[3]) : null } };
    row.aheadOfLogEveryPeriod = row.periods.every(p => p.win != null && p.logWin != null && p.win > p.logWin);
    row.needsPay = row.win ? +(1 / row.win).toFixed(2) : null; row.maxLegCost = row.win ? r3(Math.pow(row.win, 1 / n)) : null; R.day.sizes.push(row);
    console.log(String(n).padStart(3) + ' surest', `nights ${String(row.nights).padStart(3)}  ALL HIT ${pct(row.win)} (said ${pct(row.said)})  legs hit ${pct(row.legHit)}  one miss ${pct(row.oneMiss)}  2+ ${pct(row.twoPlus)}  break-even leg price ${row.maxLegCost}`);
    console.log('           periods model', row.periods.map(p => pct(p.win) + ' n' + p.n).join(' / '), '\n           control (season log): nights ' + row.log.nights, 'all hit', pct(row.log.win), 'legs', pct(row.log.legHit), ' periods', row.periods.map(p => pct(p.logWin)).join(' / '), row.aheadOfLogEveryPeriod ? ' -> model AHEAD in every period' : ''); } }
const s8 = R.sizes[0], mx = R.sizes[2];
R.verdict = s8.combos ? `Past season, ${R.days} nights the model had never seen: the ${s8.name} combo hit ALL legs ${Math.round(100 * s8.win)}% of the time (it said ${Math.round(100 * s8.said)}%), the ${mx.name} combo ${Math.round(100 * mx.win)}% (said ${Math.round(100 * mx.said)}%). Single legs hit ${Math.round(100 * R.legs.all.hit)}%. Safe, never 100%.` : 'No combos in the test.';
R.notes = ['No Kalshi prices exist for past seasons: this is how often the combos WON, not profit. A combo only makes money if it pays more than "needsPay".',
  'Lines offered = the lines Kalshi usually lists around a player\'s expected number (copied from Dec 15).', 'Past days only contain players who really played; injury-report tags are not known for the past.'];
console.log('\n' + R.verdict);
if (START === '2025-12-01' && LIST === 'usual') fs.writeFileSync(new URL('../../data/sports/kalshi_combo_test.json', import.meta.url), JSON.stringify(R) + '\n');
