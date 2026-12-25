// WALK-FORWARD TEST of tickets built from the player-probability model (Target T2). Run: node research/nba_prob/tickets_test.mjs
// FULL SEASON since v12.73 (Dec 19): last season + this one (scripts/prob_rows.mjs allRows), Dec 1 2025 -> now, split in 6 periods.
// For every test day the model is fitted ONLY on games before that day (refitted every 7 days before Nov 12 2026, every day after; the
// same schedule as research/nba_prob/history_test.mjs); the tickets are then built for that day with the exact code the robot runs
// (scripts/prob_tickets_lib.mjs) and graded from the box scores. Nothing is tuned on the test days.
//  1) TICKET WIN RATE per style (legs x band), by period: model picks vs the SAME builder fed with the board's own way of
//     ranking (plain last-10 hit rate), and vs what the model said (the legs' chances multiplied = "as if legs were independent").
//  2) REAL PRICES: every leg we have a real Kalshi ask for before tip-off (data/sports/kalshi_tickets.json + value_ledger.json,
//     from Dec 2 2026): what $1 on each leg returned after Kalshi's fee, split by how far the model's chance is above the price.
// Honest limits: past days only contain players who really played (live, a late scratch voids the ticket leg); "teammates out" in
// past games is who really sat (live it is the injury report); win rate is not profit (no sportsbook parlay prices exist here).
// Output: data/sports/prob_tickets_test.json (nightly in learn.yml; the ticket robot and the app read it). START=YYYY-MM-DD runs a
// shorter test and saves nothing. research/nba_prob/tickets_results.json is the first, 28-day run (Dec 11), kept for the record.
import fs from 'node:fs';
import { buildSamples, fit, predict, lineChance, KEYS, LINES, STAT } from '../../scripts/prob_model.mjs';
import { STYLES, candidates, buildTickets, kalshiFee, pickedStudy, tiltStudy, togetherStudy, BAND_NAMES } from '../../scripts/prob_tickets_lib.mjs';
import { allRows } from '../../scripts/prob_rows.mjs';
const J = f => JSON.parse(fs.readFileSync(new URL('../../' + f, import.meta.url)));
const rows = allRows();
const FULL = '2025-12-01', START = process.env.START || FULL, DAILY = '2026-11-12', NP = 6;
const { samples } = buildSamples(rows);
const byDay = new Map(); for (const s of samples) { if (!byDay.has(s.d)) byDay.set(s.d, []); byDay.get(s.d).push(s); }
const days = [...byDay.keys()].sort().filter(d => d >= START);
const per = d => Math.min(NP - 1, Math.floor(days.indexOf(d) * NP / days.length));
const pct = x => x == null ? '   - ' : (100 * x).toFixed(1) + '%';
const T = {}; // style -> who -> period -> [tickets, won, saidSum, legs, legHits]
const add = (id, who, t, tk) => { for (const part of [t, 'all']) { const a = ((T[id] ||= {})[who] ||= {})[part] ||= [0, 0, 0, 0, 0]; a[0]++; a[1] += tk.won; a[2] += tk.said; a[3] += tk.legs.length; a[4] += tk.legs.filter(l => l.hit).length; } };
const PICKED = []; // every model ticket of every test day (legs with the chance said and hit / miss): input of part 3
const Ms = {}; const sampleOf = new Map(); let M, at = -1e9, fits = 0;
days.forEach((d, i) => { if (i - at >= (d >= DAILY ? 1 : 7)) { M = fit(samples.filter(s => s.d < d)); at = i; fits++; } Ms[d] = M; const today = byDay.get(d); const games = new Set(today.map(s => [s.tm, s.opp].sort().join('-'))).size;
  const mk = who => today.filter(s => s.em >= 18).map(s => { sampleOf.set(d + '|' + s.p, s); const pr = predict(M, s); const n = s.l10.length; const st = {};
    for (const k of KEYS) { const vals = s.l10.map(STAT[k]); st[k] = { mu: pr[k].mu, lines: Object.fromEntries(LINES[k].map(L => [L, who === 'model' ? pr[k].lines[L] : (vals.filter(v => v >= L).length + 1) / (n + 2)])) }; }
    return { p: s.p, tm: s.tm, vs: s.opp, game: [s.tm, s.opp].sort().join('-'), st, y: s.y }; });
  for (const who of ['model', 'board']) { const players = mk(who), yOf = new Map(players.map(p => [p.p, p.y]));
    for (const S of STYLES) { const tks = buildTickets(candidates(players, S.band), S.n, games, 3);
      for (const tk of tks) { for (const l of tk.legs) l.hit = yOf.get(l.p)[l.k] >= l.line; tk.won = tk.legs.every(l => l.hit) ? 1 : 0; add(S.id, who, per(d), tk);
        if (who === 'model') PICKED.push({ d, t: per(d), id: S.id, band: S.band, won: tk.won, legs: tk.legs.map(l => ({ key: l.p + '|' + l.k + '|' + l.line, c: l.chance, hit: l.hit ? 1 : 0, tm: l.tm, game: l.game })) }); } } } });
for (const s of samples) if (s.d >= START) sampleOf.set(s.d + '|' + s.p, s);
const pDays = [...Array(NP).keys()].map(t => days.filter(d => per(d) === t));
const R = { updated: new Date().toISOString(), from: days[0], to: days[days.length - 1], days: days.length, fits, periods: pDays.map(a => ({ from: a[0], to: a[a.length - 1], days: a.length })), styles: [], prices: null };
console.log(`test days ${days.length} (${days[0]} .. ${days[days.length - 1]}), ${fits} fits, ${NP} periods\n\n1) TICKET WIN RATE by style: model picks vs board-rule picks (same builder), periods then all; "said" = model legs multiplied`);
for (const S of STYLES) { const m = T[S.id]?.model || {}, b = T[S.id]?.board || {}; const r = a => a && a[0] ? a[1] / a[0] : null;
  const row = { id: S.id, name: S.name, n: S.n, band: S.band, tickets: m.all?.[0] || 0, win: r(m.all), said: m.all ? m.all[2] / m.all[0] : null, legHit: m.all ? m.all[4] / m.all[3] : null, boardTickets: b.all?.[0] || 0, boardWin: r(b.all), boardLegHit: b.all ? b.all[4] / b.all[3] : null,
    periods: [...Array(NP).keys()].map(t => ({ n: m[t]?.[0] || 0, win: r(m[t]), said: m[t] ? m[t][2] / m[t][0] : null, boardN: b[t]?.[0] || 0, boardWin: r(b[t]) })) };
  row.ahead = row.periods.filter(t => t.win != null && t.boardWin != null && t.win > t.boardWin).length; row.of = NP; row.aheadAllThirds = row.ahead === NP; // old name kept for older app copies: now "ahead in every period"
  row.underSaid = row.periods.filter(t => t.win != null && t.win < t.said).length; // periods where tickets won less often than the legs multiplied said
  row.worst = Math.min(...row.periods.map(t => t.win ?? 1)); row.needsPay = row.win ? +(1 / row.win).toFixed(2) : null; row.needsPayWorst = row.worst ? +(1 / row.worst).toFixed(2) : null;
  for (const k of ['win', 'said', 'legHit', 'boardWin', 'boardLegHit', 'worst']) if (row[k] != null) row[k] = +row[k].toFixed(3); for (const t of row.periods) for (const k of ['win', 'said', 'boardWin']) if (t[k] != null) t[k] = +t[k].toFixed(3);
  R.styles.push(row);
  console.log(S.id.padEnd(8), `model n${String(row.tickets).padStart(4)} win ${pct(row.win)} (said ${pct(row.said)}, legs ${pct(row.legHit)})  board n${String(row.boardTickets).padStart(4)} win ${pct(row.boardWin)} (legs ${pct(row.boardLegHit)})  periods model ${row.periods.map(t => pct(t.win)).join(' / ')}  board ${row.periods.map(t => pct(t.boardWin)).join(' / ')}  ahead ${row.ahead} of ${NP}, under "said" in ${row.underSaid}`); }
// by ticket size, safest band: how much lower the real win rate is than the legs multiplied (legs of one night move together)
R.sizes = [...new Set(STYLES.map(S => S.n))].map(n => { const a = R.styles.filter(s => s.n === n); return { n, bands: Object.fromEntries(a.map(s => [s.band, { win: s.win, said: s.said, gap: +(s.win - s.said).toFixed(3), ahead: s.ahead }])) }; });
R.allAhead = R.styles.filter(s => s.ahead === NP).length; R.verdict = `${R.days} days the model never saw, ${NP} periods: the model's tickets won more often than the board's way of ranking in every period in ${R.allAhead} of ${R.styles.length} styles.`;
console.log(R.verdict);

// ---------- 3) PICKED LEGS: do the legs that get picked hit as often as the model said? (v12.78) ----------
// A picked leg was chosen because its chance looked high (the 1-safe style said 89.5%, won 86.0% in part 1). Tested fix: one slide per
// band, fitted on earlier days' picked legs only (scripts/prob_tickets_lib.mjs pickedStudy). KEPT only if the slid chance is the better
// forecast in every one of the 6 periods on both scores (rule fixed before the first run). The ticket robot applies kept slides by itself.
if (START === FULL) { const K = R.picked = pickedStudy(PICKED, NP); console.log('\n3) PICKED LEGS: said vs really hit (walk-forward slide per band; scored days only)');
  for (const [b, x] of Object.entries(K.bands)) console.log(b.padEnd(7), `legs ${x.legs}  hit ${pct(x.hit)}  said ${pct(x.said)}  slid ${pct(x.slid)}  log error ${x.logErr.join(' -> ')}  better in ${x.better} of ${x.of}  ${x.keep ? 'KEPT' : 'not kept'}  slide now ${x.slide}  | first picks n${x.first.n} hit ${pct(x.first.hit)} said ${pct(x.first.said)} z ${x.first.z}  | periods hit/said ${x.periods.map(t => t.n ? pct(t.hit) + '/' + pct(t.said) : '-').join('  ')}`);
  const far = Math.max(...Object.values(K.bands).map(x => Math.abs(x.hit - x.said)));
  K.verdict = K.keep.length ? `Picked legs in ${K.keep.map(b => BAND_NAMES[b]).join(', ')} hit a little differently than said in every period: tickets now also show the corrected chance.`
    : `Picked legs hit as often as the model said (within ${(100 * far).toFixed(1)} points in every group, ${Object.values(K.bands).reduce((a, x) => a + x.legs, 0).toLocaleString('en-US')} legs on days the model never saw). No correction passed the test, so none is used.`;
  console.log(K.verdict);
  // SECOND TRY (v13.01, the one allowed follow-up; no third version): a tilt inside the band (level + slope on the chance, fitted on earlier
  // days' picked legs only; scripts/prob_tickets_lib.mjs tiltStudy). Same bar, fixed before the run: better in all 6 periods on both scores.
  const TL = K.tilt = tiltStudy(PICKED, NP); console.log('\n3b) SECOND TRY: tilt inside the band (level + slope), walk-forward');
  for (const [b, x] of Object.entries(TL.bands)) console.log(b.padEnd(7), `legs ${x.legs}  hit ${pct(x.hit)}  said ${pct(x.said)}  tilted ${pct(x.tilt)}  log error ${x.logErr.join(' -> ')}  sq error ${x.sqErr.join(' -> ')}  better in ${x.better} of ${x.of}  ${x.keep ? 'KEPT' : 'not kept'}  [a, b] now ${JSON.stringify(x.w)}  | first picks n${x.first.n} hit ${pct(x.first.hit)} said ${pct(x.first.said)} (z ${x.first.z}) tilted ${pct(x.first.tilt)} (z ${x.first.zTilt})  | periods better ${x.periods.map(t => t.better ?? '-').join(' ')}`);
  TL.verdict = TL.keep.length ? `Second try passed for ${TL.keep.map(b => BAND_NAMES[b]).join(', ')}: pulling the highest chances toward the group's middle was the better forecast in every period, so tickets there now also show the corrected chance.`
    : `Second try (pull the highest chances of a group toward its middle) did not pass either: better in ${Object.values(TL.bands).map(x => x.better + ' of ' + x.of).join(' / ')} periods (safest / safe / strong). No correction is used; the search for one stops here.`;
  console.log(TL.verdict);
  // ---------- 4) LEGS MOVING TOGETHER (v13.24): do legs of one night win and lose together, and does a ticket's "said" need a correction? ----------
  // Link per kind of pair (teammates / same game other team / different games), measured on earlier days' picked legs only
  // (scripts/prob_tickets_lib.mjs togetherStudy). Rule fixed before the first run: the corrected ticket chance is KEPT only if it was
  // the better forecast of real ticket results in all 6 periods on both scores. The ticket robot applies a kept correction by itself.
  const G = R.together = togetherStudy(PICKED, NP); const KN = { team: 'two teammates', opp: 'same game, other team', other: 'different games' }; console.log('\n4) LEGS MOVING TOGETHER: pairs of picked legs, both hit vs "each on his own"; link (0 = on their own)');
  for (const [k, x] of Object.entries(G.kinds)) console.log(KN[k].padEnd(22), `pairs ${String(x.pairs).padStart(7)}  both hit ${pct(x.both)}  on their own ${pct(x.alone)}  link ${x.rho}  | periods link ${x.periods.map(t => t.rho ?? '-').join(' / ')}`);
  console.log('tickets of 2+ legs    ', `n ${G.tickets.n}  won ${pct(G.tickets.won)}  said ${pct(G.tickets.said)}  corrected ${pct(G.tickets.together)}  log error ${G.tickets.logErr.join(' -> ')}  sq error ${G.tickets.sqErr.join(' -> ')}  better in ${G.better} of ${G.of}  ${G.keep ? 'KEPT' : 'not kept'}`);
  for (const [n, x] of Object.entries(G.sizes)) console.log(`  ${n} legs`.padEnd(22), `n ${x.n}  won ${pct(x.won)}  said ${pct(x.said)}  corrected ${pct(x.together)}  log error ${x.logErr.join(' -> ')}`);
  console.log('  periods better', G.periods.map(t => t.better ?? '-').join(' '), ' won / said / corrected', G.periods.map(t => t.n ? pct(t.won) + ' / ' + pct(t.said) + ' / ' + pct(t.together) : '-').join('   '));
  const gap = Math.abs(G.tickets.won - G.tickets.said);
  G.verdict = G.keep ? `Legs of one night do move together enough to matter: the corrected "all hit" chance was the better forecast in every period, so tickets now also show it.`
    : `Tickets won ${(100 * G.tickets.won).toFixed(1)}% where the legs multiplied said ${(100 * G.tickets.said).toFixed(1)}% (${G.tickets.n.toLocaleString('en-US')} tickets of 2+ legs on days the model never saw${gap < 0.01 ? ': within 1 point' : ''}). A correction for legs moving together was the better forecast in only ${G.better} of ${G.of} periods, so none is used.`;
  console.log(G.verdict); }

// ---------- 2) real Kalshi prices ----------
const SER = { KXNBAPTS: 'pts', KXNBAREB: 'reb', KXNBAAST: 'ast', KXNBA3PT: 'tpm', KXNBAPRA: 'pra' }, STATK = { points: 'pts', rebounds: 'reb', assists: 'ast', threes: 'tpm', PRA: 'pra' };
const priced = new Map();
const KT = J('data/sports/kalshi_tickets.json'); for (const [d, D] of Object.entries(KT.days)) for (const l of Object.values(D.legs || {})) { const k = l.k; if (!k || !SER[k.series] || !(k.ask > 0) || !/^(yes|no)$/.test(k.res || '')) continue; priced.set(k.ticker, { d, p: l.player, k: SER[k.series], line: k.kLine, ask: k.ask, yes: k.res === 'yes' }); }
const VL = J('data/sports/value_ledger.json'); for (const [d, D] of Object.entries(VL.days)) for (const s of [...(D.singles || []), ...Object.values(D.tickets || {}).flatMap(t => t.legs || [])]) { if (!STATK[s.stat] || !(s.ask > 0) || !/^(yes|no)$/.test(s.res || '')) continue; if (!priced.has(s.ticker)) priced.set(s.ticker, { d, p: s.player, k: STATK[s.stat], line: s.line, ask: s.ask, yes: s.res === 'yes', oldP: s.p }); else priced.get(s.ticker).oldP = s.p; }
const legs = []; for (const x of priced.values()) { if (x.d < DAILY) continue; const s = sampleOf.get(x.d + '|' + x.p), M = Ms[x.d]; if (!s || !M) continue; const pm = lineChance(M, s, x.k, x.line); const fee = kalshiFee(x.ask); legs.push({ ...x, pm, edge: pm - x.ask - fee, ret: (x.yes ? 1 : 0) / (x.ask + fee) - 1 }); }
const pd = [...new Set(legs.map(l => l.d))].sort(); const half = d => pd.indexOf(d) < pd.length / 2 ? 0 : 1;
const sumr = a => ({ n: a.length, hit: a.length ? +(a.filter(l => l.yes).length / a.length).toFixed(3) : null, price: a.length ? +(a.reduce((s, l) => s + l.ask, 0) / a.length).toFixed(3) : null, model: a.length ? +(a.reduce((s, l) => s + l.pm, 0) / a.length).toFixed(3) : null, roi: a.length ? +(a.reduce((s, l) => s + l.ret, 0) / a.length).toFixed(3) : null });
console.log(`\n2) REAL KALSHI PRICES: ${legs.length} priced legs with a model chance, ${pd.length} days (${pd[0]} .. ${pd[pd.length - 1]}); ROI = per $1 staked on each leg at the ask, after the fee`);
R.prices = { legs: legs.length, days: pd, from: pd[0], to: pd[pd.length - 1], buckets: [] };
for (const [name, f] of [['all priced legs', l => true], ['model below the price (edge < 0)', l => l.edge < 0], ['edge 0 to 5 pts', l => l.edge >= 0 && l.edge < 0.05], ['edge 5 to 10 pts', l => l.edge >= 0.05 && l.edge < 0.1], ['edge 10+ pts', l => l.edge >= 0.1], ['edge 5+ pts', l => l.edge >= 0.05], ['edge 5+ pts and chance 70%+', l => l.edge >= 0.05 && l.pm >= 0.7]]) {
  const a = legs.filter(f), row = { name, ...sumr(a), firstHalf: sumr(a.filter(l => half(l.d) === 0)), secondHalf: sumr(a.filter(l => half(l.d) === 1)) }; R.prices.buckets.push(row);
  console.log(name.padEnd(34), `n${String(row.n).padStart(4)} hit ${pct(row.hit)} price ${pct(row.price)} model ${pct(row.model)} ROI ${row.roi == null ? '-' : (row.roi > 0 ? '+' : '') + pct(row.roi)}   halves: n${row.firstHalf.n} ${pct(row.firstHalf.roi)} | n${row.secondHalf.n} ${pct(row.secondHalf.roi)}`); }
// luck check for the edge 5+ bucket: random legs of the same count from all priced legs
{ const a = legs.filter(l => l.edge >= 0.05), got = a.reduce((s, l) => s + l.ret, 0) / (a.length || 1); let better = 0; const N = 5000; for (let i = 0; i < N; i++) { let s = 0; for (let j = 0; j < a.length; j++) s += legs[Math.floor(Math.random() * legs.length)].ret; if (s / (a.length || 1) >= got) better++; } R.prices.luck = { randomAsGoodAsEdge5: +(better / N).toFixed(3) }; console.log('luck check: random legs as good as the edge-5+ legs in', better, 'of', N, 'tries'); }
// the old value rule on the legs it priced itself (chance from last 10 + season): same split
{ const a = legs.filter(l => l.oldP != null && l.oldP - l.ask >= 0.05); const row = sumr(a); R.prices.oldRule = row; console.log('old value rule, its own edge 5+ legs'.padEnd(34), `n${String(row.n).padStart(4)} hit ${pct(row.hit)} price ${pct(row.price)} ROI ${pct(row.roi)}`); }
if (START === FULL && !process.env.NOSAVE) fs.writeFileSync(new URL('../../data/sports/prob_tickets_test.json', import.meta.url), JSON.stringify(R) + '\n');
