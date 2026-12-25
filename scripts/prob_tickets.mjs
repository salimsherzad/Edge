// MODEL TICKETS (Target T2, v12.03, Dec 11) - runs by itself in the sports robot after the probability engine and the Kalshi prices.
// Every run it: (1) grades its earlier tickets from the tracker box scores, (2) builds tonight's tickets ONLY from the legs with the
// highest model chance (scripts/prob_engine.mjs), in 15 styles: 1 / 2 / 3 / 4 / 6 legs x Safest (90%+ legs) / Safe (80-90%) / Strong
// (70-80%), (3) keeps a running paper record per style and names a LEADING style only when one has really earned it.
// SHADOW MODE (paper, no money): nothing here changes the board or Salim's tickets.
//
// Walk-forward test (research/nba_prob/tickets_test.mjs, Nov 12 - Dec 10, 27 days, model fitted only on earlier games):
//   - The model's tickets won more often than the same builder fed with the board's last-10 ranking in all 15 styles
//     (2 legs safest 91% vs 73%, 4 legs safest 81% vs 54%, 6 legs safest 71% vs 40%), ahead in every third in 6 of 15 styles.
//   - Tickets win a bit LESS often than the legs multiplied say (3 legs safest: said 87%, won 80%): legs are not independent.
//   - REAL PRICES (394 legs with a Kalshi ask before tip-off, Dec 2 - Dec 10): NO value edge found. Where the model was 10+ points
//     above Kalshi's price the legs hit only 39% (price said 54%): the market knew something the box scores did not. Buying every
//     leg the model liked 5+ points more than the price lost 16% after fees. So: win rate here is NOT profit, and a leg Kalshi
//     prices 10+ points below the model is now LEFT OUT of the tickets (and graded separately, so this rule tests itself).
// FULL SEASON (v12.73, Dec 19; same test on last season + this one, 226 days, 6 periods, re-run every night -> data/sports/prob_tickets_test.json):
//   model ahead of the board's ranking in every period in 14 of 15 styles (2 legs safest 90% vs 75%, 4 legs 80% vs 54%, 6 legs 70% vs 40%);
//   tickets win about what the legs multiplied say (6 legs safest: said 70.5%, won 69.7%). Still win rate, not profit.
// Paper money appears only where a real Kalshi price exists for every leg ($10 a ticket, Kalshi fee included; multi-leg = the leg
// prices multiplied, an estimate: FanDuel parlay prices will differ). A style becomes LEADING only with 15+ priced tickets on 7+
// days and a profit in both halves of those days. Until then: no leader.
// Run: node scripts/prob_tickets.mjs   Output: data/sports/prob_tickets.json + data/sports/prob_tickets_ledger.json
import fs from 'node:fs'; import zlib from 'node:zlib';
import { readJSON, writeJSON, ROOT } from './lib.mjs';
import { recal, chance, kOf, KEYS, LINES, STAT } from './prob_model.mjs';
import { STYLES, BANDS, NAMES, candidates, buildTickets, kalshiFee, slideP, tiltP, togetherP } from './prob_tickets_lib.mjs';
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const r3 = x => +x.toFixed(3), r2 = x => +x.toFixed(2), norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z ]/g, '').replace(/\s+/g, ' ').trim();
const STAKE = 10, VETO = 0.10, KSTAT = { points: 'pts', rebounds: 'reb', assists: 'ast', threes: 'tpm', PRA: 'pra' };
const BUCKETS = [['Model below the price', e => e < 0], ['Model 0-5 points above', e => e >= 0 && e < 0.05], ['Model 5-10 points above', e => e >= 0.05 && e < 0.1], ['Model 10+ points above', e => e >= 0.1]];
// names: Kalshi and ESPN write some players differently (accents, Jr., dots), so match on letters only
const nk = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\b(jr|sr|ii|iii|iv)\b/g, '').replace(/[^a-z]/g, '');
const rows = readJSON('data/sports/tracker/games.json', { rows: [] }).rows;
const L = readJSON('data/sports/prob_tickets_ledger.json', { started: today, days: {}, done: {} });

// ---------- 1. grade earlier days ----------
const rowOf = new Map(); for (const r of rows) rowOf.set(r.d + '|' + r.p, r); const haveDay = new Set(rows.map(r => r.d));
for (const [d, D] of Object.entries(L.days)) { if (d >= today || !haveDay.has(d)) continue;
  const val = (p, k) => { const r = rowOf.get(d + '|' + p); return !r || r.dnp || !(r.min > 0) ? null : STAT[k](r); };
  const res = { styles: {}, veto: [0, 0, 0], priced: BUCKETS.map(() => [0, 0, 0]), tickets: {} };
  for (const [id, tks] of Object.entries(D.styles || {})) { const a = res.styles[id] = [0, 0, 0, 0, 0, 0, 0]; res.tickets[id] = []; // tickets, won, said, legs, leg hits, priced tickets, paper $ on those
    for (const tk of tks) { const legs = tk.legs.map(l => { const y = val(l.p, l.k); return { ...l, got: y, hit: y == null ? null : y >= l.line ? 1 : 0 }; }); const live = legs.filter(l => l.hit != null);
      if (!live.length) { res.tickets[id].push({ legs, said: tk.said, result: 'void' }); continue; } // nobody played: no ticket
      const won = live.every(l => l.hit) ? 1 : 0; a[0]++; a[1] += won; a[2] += live.reduce((s, l) => s * l.chance, 1); a[3] += live.length; a[4] += live.filter(l => l.hit).length;
      let pnl = null; if (live.every(l => l.ask > 0)) { const price = live.reduce((s, l) => s * (l.ask + kalshiFee(l.ask)), 1); pnl = r2(won ? STAKE * (1 / price - 1) : -STAKE); a[5]++; a[6] = r2(a[6] + pnl); }
      res.tickets[id].push({ legs, said: tk.said, result: won ? 'won' : 'lost', pnl }); } }
  for (const v of D.veto || []) { const y = val(v.p, v.k); if (y == null) continue; res.veto[0]++; res.veto[1] += y >= v.line ? 1 : 0; res.veto[2] = r3(res.veto[2] + v.chance); }
  // PRICE HISTORY (v12.25): every line that had a real Kalshi price before tip-off, with what the model said and what he got, kept
  // one small file per day (data/sports/prob_prices/DATE.json.gz) so later tests can ask "does the price know more than the model?"
  if ((D.priced || []).length) { try { fs.mkdirSync(ROOT + '/data/sports/prob_prices', { recursive: true }); fs.writeFileSync(ROOT + '/data/sports/prob_prices/' + d + '.json.gz', zlib.gzipSync(JSON.stringify({ date: d, at: D.at, cols: ['player', 'stat', 'line', 'model chance', 'ask', 'bid', 'got (null = did not play)'], legs: D.priced.map(x => [x.p, x.k, x.line, x.chance, x.ask, x.bid ?? null, val(x.p, x.k)]) }))); } catch (e) { console.log('model tickets: price history not saved', e.message); } }
  for (const x of D.priced || []) { const y = val(x.p, x.k); if (y == null) continue; const fee = kalshiFee(x.ask), e = x.chance - x.ask - fee, b = BUCKETS.findIndex(B => B[1](e)); const hit = y >= x.line ? 1 : 0; res.priced[b][0]++; res.priced[b][1] += hit; res.priced[b][2] = r3(res.priced[b][2] + hit / (x.ask + fee) - 1); }
  L.done[d] = res; delete L.days[d]; console.log('model tickets: graded', d, Object.entries(res.styles).map(([id, a]) => `${id} ${a[1]}/${a[0]}`).join(', ')); }
const doneDays = Object.keys(L.done).sort(); for (const d of doneDays.slice(0, -14)) delete L.done[d].tickets; // keep the file small: ticket detail for 14 days, tallies forever
// past test: the full-season run (research/nba_prob/tickets_test.mjs, nightly in learn.yml, v12.73); the first 28-day run is the fallback
const T = readJSON('data/sports/prob_tickets_test.json', null) || readJSON('research/nba_prob/tickets_results.json', null);
// PICKED-LEG CHECK (v12.78): the nightly test also asks whether picked legs hit as often as said, and keeps a slide per band only when it
// was the better forecast in every period. Kept slides are applied here by themselves (ticket.honest = the corrected chance); none kept = nothing changes.
const SL = (T && T.picked && T.picked.slides) || {};
// SECOND TRY (v13.01): a tilt inside the band (level + slope). A kept tilt takes the place of the slide for that band; none kept = nothing changes.
const TL = (T && T.picked && T.picked.tilt && T.picked.tilt.tilts) || {};
const honestP = (c, band) => TL[band] ? tiltP(c, TL[band]) : slideP(c, SL[band]);
// LEGS MOVING TOGETHER (v13.24): the nightly test measures how much two legs of one night win and lose together (teammates / same game /
// different games) and keeps a correction of the ticket's "all hit" chance only when it was the better forecast in every period.
// A kept correction is applied here by itself (ticket.together); not kept = nothing changes.
const TG = (T && T.together && T.together.keep && T.together.rho) || null;
const rec = { days: doneDays.length, from: doneDays[0] || null, to: doneDays[doneDays.length - 1] || null, styles: [], priced: [], veto: null, lead: null };
const half = doneDays.length >> 1;
for (const S of STYLES) { const tot = ds => ds.reduce((a, d) => { const v = (L.done[d].styles || {})[S.id]; return v ? a.map((x, i) => x + v[i]) : a; }, [0, 0, 0, 0, 0, 0, 0]); const a = tot(doneDays), h1 = tot(doneDays.slice(0, half)), h2 = tot(doneDays.slice(half));
  const pricedDays = doneDays.filter(d => ((L.done[d].styles || {})[S.id] || [])[5] > 0).length; const t = T && T.styles.find(x => x.id === S.id);
  const row = { id: S.id, name: S.name, n: S.n, band: S.band, tickets: a[0], won: a[1], win: a[0] ? r3(a[1] / a[0]) : null, said: a[0] ? r3(a[2] / a[0]) : null, legs: a[3], legHits: a[4], needsPay: a[1] ? r2(a[0] / a[1]) : null,
    priced: a[5], pnl: r2(a[6]), roi: a[5] ? r3(a[6] / (a[5] * STAKE)) : null, pricedDays, test: t ? { tickets: t.tickets, win: t.win, said: t.said, boardWin: t.boardWin, needsPay: t.needsPay, aheadAllThirds: t.aheadAllThirds, ...(t.of ? { ahead: t.ahead, of: t.of, worst: t.worst, needsPayWorst: t.needsPayWorst } : {}) } : null };
  row.proven = a[5] >= 15 && pricedDays >= 7 && a[6] > 0 && h1[6] > 0 && h2[6] > 0; rec.styles.push(row); }
const lead = rec.styles.filter(s => s.proven).sort((a, b) => b.roi - a.roi)[0]; rec.lead = lead ? lead.id : null;
rec.priced = BUCKETS.map((B, i) => { const a = doneDays.reduce((s, d) => { const v = (L.done[d].priced || [])[i] || [0, 0, 0]; return [s[0] + v[0], s[1] + v[1], s[2] + v[2]]; }, [0, 0, 0]); return { name: B[0], n: a[0], hit: a[0] ? r3(a[1] / a[0]) : null, roi: a[0] ? r3(a[2] / a[0]) : null }; });
{ const a = doneDays.reduce((s, d) => { const v = L.done[d].veto || [0, 0, 0]; return [s[0] + v[0], s[1] + v[1], s[2] + v[2]]; }, [0, 0, 0]); rec.veto = { n: a[0], hit: a[0] ? r3(a[1] / a[0]) : null, said: a[0] ? r3(a[2] / a[0]) : null }; }
rec.verdict = !doneDays.length ? 'No graded days yet. The first results arrive after tonight\'s games.' : lead ? `Leading style: ${lead.name} (paper profit at real Kalshi prices on ${lead.pricedDays} days, both halves).` : `In test: ${doneDays.length} day${doneDays.length === 1 ? '' : 's'} graded. No style has earned the lead yet (needs 15+ priced tickets on 7+ days and a profit in both halves).`;

// ---------- 2. tonight ----------
const P = readJSON('data/sports/prob.json', null), PL = readJSON('data/sports/prob_ledger.json', { days: {} }).days[today], V = readJSON('data/sports/value.json', null), KP = readJSON('data/sports/kalshi_props.json', null);
const out = { updated: new Date().toISOString(), date: today, mode: 'shadow',
  note: 'Paper tickets built only from the legs with the highest model chance. In test (shadow): graded every day; win rate is not profit. Paper money is shown only where a real Kalshi price exists for every leg (multi-leg = leg prices multiplied, an estimate).',
  test: T ? { from: T.from, to: T.to, days: T.days, ...(T.periods ? { updated: T.updated, periods: T.periods.length, allAhead: T.allAhead, styles: T.styles.length } : {}), ...(T.together ? { together: { keep: T.together.keep, verdict: T.together.verdict, better: T.together.better, of: T.together.of, tickets: T.together.tickets, sizes: T.together.sizes, kinds: Object.fromEntries(Object.entries(T.together.kinds).map(([k, x]) => [k, { pairs: x.pairs, both: x.both, alone: x.alone, rho: x.rho }])) } } : {}), ...(T.picked ? { picked: { keep: T.picked.keep, verdict: T.picked.verdict, bands: Object.fromEntries(Object.entries(T.picked.bands).map(([k, x]) => [k, { legs: x.legs, hit: x.hit, said: x.said, better: x.better, of: x.of, keep: x.keep, first: x.first }])), ...(T.picked.tilt ? { tilt: { keep: T.picked.tilt.keep, verdict: T.picked.tilt.verdict, bands: Object.fromEntries(Object.entries(T.picked.tilt.bands).map(([k, x]) => [k, { legs: x.legs, better: x.better, of: x.of, keep: x.keep, first: x.first, example: x.example }])) } } : {}) } } : {}), prices: T.prices ? { legs: T.prices.legs, from: T.prices.from, to: T.prices.to, buckets: T.prices.buckets.map(b => ({ name: b.name, n: b.n, hit: b.hit, price: b.price, model: b.model, roi: b.roi })) } : null } : null,
  record: rec, today: null, last: null };
if (P && P.date === today && (P.games || []).length && PL) { const mu = new Map(PL.players.map(x => [x.p, x.mu])); const ask = new Map(), bidOf = new Map(), byPK = new Map(); let priceSrc = null;
  const put = (name, k, line, a, b) => { const pk = nk(name) + '|' + k, key = pk + '|' + line; if (ask.has(key)) return; ask.set(key, a); if (b > 0) bidOf.set(key, b); if (!byPK.has(pk)) byPK.set(pk, []); byPK.get(pk).push(line); };
  // every Kalshi line for today's games (scripts/value.mjs saves them, v12.25); the 80 legs in value.json are the fallback
  if (KP && KP.date === today && Date.now() - Date.parse(KP.updated) < 6 * 3600e3) { priceSrc = 'all Kalshi lines'; for (const [name, st] of Object.entries(KP.props || {})) for (const k of KEYS) for (const [line, a, b] of st[k] || []) if (a > 0 && a < 1) put(name, k, line, a, b); }
  if (!ask.size && V && V.date === today) { priceSrc = 'value legs only'; for (const l of V.allLegs || []) if (KSTAT[l.stat] && l.ask > 0 && l.ask < 1) put(l.player, KSTAT[l.stat], l.line, l.ask, l.bid); }
  const dvOf = new Map(PL.players.map(x => [x.p, x.dv])); const ch = (p, k, line) => recal(PL.cal[k], chance(mu.get(p)[k], kOf(PL.k[k], mu.get(p)[k], dvOf.get(p) && dvOf.get(p)[k]), line));
  const players = [], priced = []; let skipped = 0;
  for (const g of P.games) for (const side of g.teams) { const opp = g.teams.find(x => x !== side); for (const pl of side.players) { if (!mu.has(pl.name)) continue;
    for (const k of KEYS) for (const ln of byPK.get(nk(pl.name) + '|' + k) || []) { const key = nk(pl.name) + '|' + k + '|' + ln, b = bidOf.get(key); priced.push({ p: pl.name, k, line: ln, chance: r3(ch(pl.name, k, ln)), ask: ask.get(key), ...(b ? { bid: b } : {}) }); }
    if (pl.min < 18 || pl.status) { skipped++; continue; } // tickets: regular minutes and no injury tag
    players.push({ p: pl.name, tm: side.abbr, vs: opp.abbr, game: g.id || g.name, st: Object.fromEntries(KEYS.map(k => [k, { mu: mu.get(pl.name)[k], lines: Object.fromEntries(LINES[k].map(ln => [ln, ch(pl.name, k, ln)])) }])) }); } }
  // PRICE CHECK: Kalshi prices one of his lines (one the model gives 50%+) 10+ points below the model -> the market expects less from
  // him in that stat tonight than the box scores do; in the test those legs hit 39% (price said 54%). All his legs in that stat are left out.
  const warn = new Map(); for (const x of priced) if (x.chance >= 0.5 && x.chance - x.ask - kalshiFee(x.ask) >= VETO) { const key = x.p + '|' + x.k, w = warn.get(key); if (!w || x.chance - x.ask > w.chance - w.ask) warn.set(key, x); }
  const veto = [], styles = {}; const priceOf = c => ask.get(nk(c.p) + '|' + c.k + '|' + c.line) || null;
  // where Kalshi prices a line inside the band for the same player and stat, the leg uses that line (highest one), so it carries a real price
  const kLines = (p, k) => byPK.get(nk(p) + '|' + k) || [];
  const withPrice = (c, band) => { const [lo, hi] = BANDS[band]; const ln = kLines(c.p, c.k).filter(x => { const v = ch(c.p, c.k, x); return v >= lo && v < hi; }).sort((a, b) => a - b).pop(); return ln == null ? c : { ...c, line: ln, chance: ch(c.p, c.k, ln) }; };
  for (const S of STYLES) { const cands = candidates(players, S.band).map(c => withPrice(c, S.band)).sort((a, b) => b.chance - a.chance || (a.p + a.k < b.p + b.k ? -1 : 1)).filter(c => { const w = warn.get(c.p + '|' + c.k); if (w) { if (!veto.some(v => v.p === c.p && v.k === c.k && v.line === c.line)) veto.push({ p: c.p, tm: c.tm, k: c.k, line: c.line, chance: r3(c.chance), ask: priceOf(c), kLine: w.line, kChance: w.chance, kAsk: w.ask }); return false; } return true; });
    styles[S.id] = buildTickets(cands, S.n, P.games.length, 3).map(tk => ({ said: r3(tk.said), ...(SL[S.band] || TL[S.band] ? { honest: r3(tk.legs.reduce((x, l) => x * honestP(l.chance, S.band), 1)) } : {}), ...(TG && tk.legs.length > 1 ? { together: r3(togetherP(tk.legs.map(l => ({ c: l.chance, tm: l.tm, game: l.game })), TG)) } : {}), legs: tk.legs.map(l => ({ p: l.p, tm: l.tm, vs: l.vs, k: l.k, line: l.line, chance: r3(l.chance), ask: priceOf(l) })) })); }
  // frozen once the first game of the day has started (same rule as the engine's own ledger)
  const first = Math.min(...P.games.map(g => Date.parse(g.time) || Infinity));
  if (Date.now() < first || !L.days[today]) L.days[today] = { at: out.updated, styles, veto, priced, priceSrc };
  const D = L.days[today]; out.today = { at: D.at, games: P.games.length, players: players.length, skipped, pricedLegs: D.priced.length, pricedPlayers: new Set(D.priced.map(x => x.p)).size, priceSrc: D.priceSrc || null, veto: D.veto,
    styles: STYLES.filter(S => (D.styles[S.id] || []).length).map(S => ({ id: S.id, name: S.name, n: S.n, band: S.band, tickets: D.styles[S.id].map(tk => ({ ...tk, legs: tk.legs.map(l => ({ ...l, stat: NAMES[l.k] })) })) })) };
  console.log('model tickets:', out.today.styles.reduce((s, x) => s + x.tickets.length, 0), 'tickets in', out.today.styles.length, 'styles;', D.priced.length, 'legs with a Kalshi price;', D.veto.length, 'left out by the price check');
} else { out.note = (P && P.date === today && !(P.games || []).length ? 'No NBA games today. ' : 'Tonight\'s games are not loaded yet. ') + out.note; console.log('model tickets: no slate for', today); }
// the last graded day, for the app
{ const d = doneDays.filter(x => L.done[x].tickets).pop(); if (d) out.last = { date: d, styles: STYLES.filter(S => (L.done[d].tickets[S.id] || []).length).map(S => ({ id: S.id, name: S.name, tickets: L.done[d].tickets[S.id].map(tk => ({ ...tk, legs: tk.legs.map(l => ({ ...l, stat: NAMES[l.k] })) })) })) }; }
L.record = rec; writeJSON('data/sports/prob_tickets_ledger.json', L); writeJSON('data/sports/prob_tickets.json', out);
