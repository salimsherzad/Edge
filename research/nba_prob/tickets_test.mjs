// WALK-FORWARD TEST of tickets built from the player-probability model (Target T2). Run: node research/nba_prob/tickets_test.mjs
// For every test day the model is fitted ONLY on games before that day; the tickets are then built for that day with the exact code
// the robot runs (scripts/prob_tickets_lib.mjs) and graded from the box scores. Nothing is tuned on the test days.
//  1) TICKET WIN RATE per style (legs x band), by third of the test: model picks vs the SAME builder fed with the board's own way of
//     ranking (plain last-10 hit rate), and vs what the model said (the legs' chances multiplied = "as if legs were independent").
//  2) REAL PRICES: every leg we have a real Kalshi ask for before tip-off (data/sports/kalshi_tickets.json + value_ledger.json,
//     Dec 2 - Dec 10): what $1 on each leg returned after Kalshi's fee, split by how far the model's chance is above the price.
// Honest limits: past days only contain players who really played (live, a late scratch voids the ticket leg); "teammates out" in
// past games is who really sat (live it is the injury report); win rate is not profit (no sportsbook parlay prices exist here).
// Output: research/nba_prob/tickets_results.json
import fs from 'node:fs';
import { buildSamples, fit, predict, lineChance, KEYS, LINES, STAT } from '../../scripts/prob_model.mjs';
import { STYLES, candidates, buildTickets, kalshiFee } from '../../scripts/prob_tickets_lib.mjs';
const J = f => JSON.parse(fs.readFileSync(new URL('../../' + f, import.meta.url)));
const rows = J('data/sports/tracker/games.json').rows;
const START = process.env.START || '2026-11-12';
const { samples } = buildSamples(rows);
const days = [...new Set(samples.map(s => s.d))].sort().filter(d => d >= START);
const third = d => Math.min(2, Math.floor(days.indexOf(d) * 3 / days.length));
const pct = x => x == null ? '   - ' : (100 * x).toFixed(1) + '%';
const T = {}; // style -> who -> third -> [tickets, won, saidSum, legs, legHits]
const add = (id, who, t, tk) => { for (const part of [t, 'all']) { const a = ((T[id] ||= {})[who] ||= {})[part] ||= [0, 0, 0, 0, 0]; a[0]++; a[1] += tk.won; a[2] += tk.said; a[3] += tk.legs.length; a[4] += tk.legs.filter(l => l.hit).length; } };
const Ms = {}; const sampleOf = new Map();
for (const d of days) { const M = fit(samples.filter(s => s.d < d)); Ms[d] = M; const today = samples.filter(s => s.d === d); const games = new Set(today.map(s => [s.tm, s.opp].sort().join('-'))).size;
  const mk = who => today.filter(s => s.em >= 18).map(s => { sampleOf.set(d + '|' + s.p, s); const pr = predict(M, s); const n = s.l10.length; const st = {};
    for (const k of KEYS) { const vals = s.l10.map(STAT[k]); st[k] = { mu: pr[k].mu, lines: Object.fromEntries(LINES[k].map(L => [L, who === 'model' ? pr[k].lines[L] : (vals.filter(v => v >= L).length + 1) / (n + 2)])) }; }
    return { p: s.p, tm: s.tm, vs: s.opp, game: [s.tm, s.opp].sort().join('-'), st, y: s.y }; });
  for (const who of ['model', 'board']) { const players = mk(who);
    for (const S of STYLES) { const tks = buildTickets(candidates(players, S.band), S.n, games, 3);
      for (const tk of tks) { for (const l of tk.legs) l.hit = players.find(p => p.p === l.p).y[l.k] >= l.line; tk.won = tk.legs.every(l => l.hit) ? 1 : 0; add(S.id, who, third(d), tk); } } } }
for (const s of samples) if (s.d >= START) sampleOf.set(s.d + '|' + s.p, s);
const R = { from: days[0], to: days[days.length - 1], days: days.length, styles: [], prices: null };
console.log(`test days ${days.length} (${days[0]} .. ${days[days.length - 1]})\n\n1) TICKET WIN RATE by style: model picks vs board-rule picks (same builder), thirds then all; "said" = model legs multiplied`);
for (const S of STYLES) { const m = T[S.id]?.model || {}, b = T[S.id]?.board || {}; const r = a => a && a[0] ? a[1] / a[0] : null;
  const row = { id: S.id, name: S.name, n: S.n, band: S.band, tickets: m.all?.[0] || 0, win: r(m.all), said: m.all ? m.all[2] / m.all[0] : null, legHit: m.all ? m.all[4] / m.all[3] : null, boardTickets: b.all?.[0] || 0, boardWin: r(b.all), boardLegHit: b.all ? b.all[4] / b.all[3] : null, thirds: [0, 1, 2].map(t => ({ n: m[t]?.[0] || 0, win: r(m[t]), boardN: b[t]?.[0] || 0, boardWin: r(b[t]) })) };
  row.aheadAllThirds = row.thirds.every(t => t.win != null && t.boardWin != null && t.win > t.boardWin); row.needsPay = row.win ? +(1 / row.win).toFixed(2) : null;
  for (const k of ['win', 'said', 'legHit', 'boardWin', 'boardLegHit']) if (row[k] != null) row[k] = +row[k].toFixed(3); for (const t of row.thirds) for (const k of ['win', 'boardWin']) if (t[k] != null) t[k] = +t[k].toFixed(3);
  R.styles.push(row);
  console.log(S.id.padEnd(8), `model n${String(row.tickets).padStart(3)} win ${pct(row.win)} (said ${pct(row.said)}, legs ${pct(row.legHit)})  board n${String(row.boardTickets).padStart(3)} win ${pct(row.boardWin)} (legs ${pct(row.boardLegHit)})  thirds model ${row.thirds.map(t => pct(t.win)).join(' / ')}  board ${row.thirds.map(t => pct(t.boardWin)).join(' / ')}  ${row.aheadAllThirds ? 'AHEAD in all thirds' : ''}`); }

// ---------- 2) real Kalshi prices ----------
const SER = { KXNBAPTS: 'pts', KXNBAREB: 'reb', KXNBAAST: 'ast', KXNBA3PT: 'tpm', KXNBAPRA: 'pra' }, STATK = { points: 'pts', rebounds: 'reb', assists: 'ast', threes: 'tpm', PRA: 'pra' };
const priced = new Map();
const KT = J('data/sports/kalshi_tickets.json'); for (const [d, D] of Object.entries(KT.days)) for (const l of Object.values(D.legs || {})) { const k = l.k; if (!k || !SER[k.series] || !(k.ask > 0) || !/^(yes|no)$/.test(k.res || '')) continue; priced.set(k.ticker, { d, p: l.player, k: SER[k.series], line: k.kLine, ask: k.ask, yes: k.res === 'yes' }); }
const VL = J('data/sports/value_ledger.json'); for (const [d, D] of Object.entries(VL.days)) for (const s of [...(D.singles || []), ...Object.values(D.tickets || {}).flatMap(t => t.legs || [])]) { if (!STATK[s.stat] || !(s.ask > 0) || !/^(yes|no)$/.test(s.res || '')) continue; if (!priced.has(s.ticker)) priced.set(s.ticker, { d, p: s.player, k: STATK[s.stat], line: s.line, ask: s.ask, yes: s.res === 'yes', oldP: s.p }); else priced.get(s.ticker).oldP = s.p; }
const legs = []; for (const x of priced.values()) { const s = sampleOf.get(x.d + '|' + x.p), M = Ms[x.d]; if (!s || !M) continue; const pm = lineChance(M, s, x.k, x.line); const fee = kalshiFee(x.ask); legs.push({ ...x, pm, edge: pm - x.ask - fee, ret: (x.yes ? 1 : 0) / (x.ask + fee) - 1 }); }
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
if (START === '2026-11-12') fs.writeFileSync(new URL('./tickets_results.json', import.meta.url), JSON.stringify(R, null, 1) + '\n');
