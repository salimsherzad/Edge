// EVERY TEST IN ONE PLACE (v13.74, Jan 1, Fable builder; targets T4 + the money rule). The robots run dozens of paper tests, each with its
// own file and its own box in the app. This lib reads the verdict each test ALREADY wrote (it never judges anything itself, it changes no
// test, no pick, no bet) and puts them on one list with three plain states:
//   proven  = the test's own fixed bar was met          (green)
//   testing = still collecting, no verdict yet          (grey)
//   failed  = dropped / no edge / bar not met           (red)
// and two kinds, because they are not the same thing:
//   money    = a paper bet at a real price, after fees  (only these can ever make money)
//   accuracy = "is this forecast closer / does it pick better", no price involved
// Pure functions (no network, no files): scripts/tests_board.mjs reads the files and calls build(); the selftest replays small samples.
export const STATES = ['proven', 'testing', 'failed'];
export const stateOf = s => { s = String(s == null ? '' : s).toLowerCase().trim(); if (/^(proven|passed|pass|confirmed|on|kept)$/.test(s)) return 'proven'; if (/^(dropped|no|rejected|failed|fail|off|noedge|notproven|behind|fell)$/.test(s)) return 'failed'; return 'testing'; };
const num = v => typeof v === 'number' && isFinite(v);
export const pct = v => !num(v) ? null : (v > 0 ? '+' : v < 0 ? '-' : '') + (Math.abs(v * 100) < 10 ? (Math.round(Math.abs(v) * 1000) / 10) : Math.round(Math.abs(v) * 100)) + '%';
export const cents = v => !num(v) ? null : (v > 0 ? '+' : v < 0 ? '-' : '') + (Math.round(Math.abs(v) * 1000) / 10) + '¢';
const nf = n => num(n) ? Math.round(n).toLocaleString('en-US') : '0';
const clip = (s, n = 260) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s; };
const row = (id, label, status, res, have, need) => { const r = { id: String(id), label: clip(label, 110), state: stateOf(status), res: clip(res || '', 200) }; if (num(have) && num(need) && need > 0) { r.have = Math.round(have); r.need = Math.round(need); } return r; };

// "tests" lists written by book_record / book_value / price_study / price_moves / price_blend / book_anchor: { id, label, status, fresh | all | n, roi, t }
const betRow = (t, need, unit = 'bets') => { const f = t.fresh && num(t.fresh.n) ? t.fresh : t.all && num(t.all.n) ? t.all : t, n = f.n || 0, r = pct(f.roi);
  return row(t.id, t.label, t.status, n ? `${nf(n)} paper ${unit} on new days: ${r == null ? 'no result yet' : r + ' per $1'}` : 'no paper bet yet', n, need); };
const betFam = (j, unit) => (j && Array.isArray(j.tests) ? j.tests : []).filter(t => t && t.id).map(t => betRow(t, j.need && (j.need.bets || j.need.legs), unit));
const stageRow = (id, label, st) => st && st.state ? [row(id, label, st.state === 'none' || st.state === 'waiting' ? 'testing' : st.state, st.words)] : [];
// price checks (NHL / NFL): rules { V5: { bets, per, t } }, stage = the file's own verdict for V5
const priceRules = (j, names) => { const R = j && j.record, out = []; if (!R || !R.rules) return out; const bar = (R.stage && R.stage.bar) || (j.rules && j.rules.bar) || {}, st = R.stage && R.stage.state;
  for (const id of Object.keys(R.rules)) { const r = R.rules[id]; if (!r || !num(r.bets)) continue; const enough = R.days >= (bar.days || 10) && r.bets >= (bar.bets || 300);
    const status = id === 'V5' && st ? (st === 'waiting' || st === 'early' ? 'testing' : st) : !enough ? 'testing' : r.per > 0 && r.t >= (bar.t || 2) ? 'proven' : 'dropped';
    out.push(row(id, names[id] || id, status, r.bets ? `${nf(r.bets)} paper bets: ${cents(r.per)} per $1 bet after the fee` : 'no paper bet yet', r.bets, bar.bets || 300)); }
  return out; };
// labs with rows { id, label, status, past: { ev }, fresh: { n, ev } } (ev = dollars per $1 contract)
const labRows = (j, k = 'ev') => (j && Array.isArray(j.rows) ? j.rows : []).filter(r => r && r.id && r.status).map((r, i) => { const f = r.fresh || {}, p = r.past || {};
  return row(r.id + (r.mode ? ':' + r.mode : '') + (j.rows.findIndex(x => x.id === r.id && x.mode === r.mode) !== i ? ':' + i : ''), r.label, r.status, `past test ${cents(p[k]) || 'n/a'} a bet${f.n ? `, ${nf(f.n)} new bets ${cents(f[k])}` : ''}`); });
const passRow = (id, label, j) => j && typeof j.pass === 'boolean' ? [row(id, label, j.pass ? 'passed' : 'failed', j.verdict || j.words)] : [];

// One entry per family: id, area, name (what the box is called in plain words), kind, file (whose 'updated' is shown), rows(J) -> members.
export const FAMILIES = [
  { id: 'prob', area: 'NBA', kind: 'accuracy', name: 'Player model: does it pick better than counting his last 10 games?', file: 'sports/prob.json', rows: J => stageRow('T1', 'Model\'s best picks vs the counting rule (new days)', J['sports/prob.json'] && J['sports/prob.json'].record && J['sports/prob.json'].record.stage) },
  { id: 'inputs', area: 'NBA', kind: 'accuracy', name: 'New inputs for the player model (each on trial next to the live model)', file: 'sports/prob_trial.json', rows: J => { const T = J['sports/prob_trial.json'], O = J['sports/prob_third_trial.json'], out = [];
      for (const s of (T && Array.isArray(T.summary) ? T.summary : [])) out.push(row(s.id, (s.labels || [s.id]).join(' + '), s.status === 'trial' ? 'testing' : s.status, s.now ? `day ${s.days} of ${s.next}: ${s.now.t > 0 ? 'ahead of' : 'behind'} the live model so far` : 'no graded day yet', s.days, s.next));
      const x = O && O.trial; if (x && x.status) { const v = x.verdict || {}, d = Object.keys(x.days || {}).length; out.push(row('older', 'One more past season to learn from', x.status === 'trial' ? 'testing' : x.status, v.now ? `day ${d} of ${v.next}: ${v.now.t > 0 ? 'ahead of' : 'behind'} the live model so far` : 'no graded day yet', d, v.next)); }
      return out; } },
  { id: 'board', area: 'NBA', kind: 'accuracy', name: 'Model chance vs Claude\'s chance on the daily board picks', file: 'sports/board_check.json', rows: J => { const j = J['sports/board_check.json'], f = j && j.fresh; if (!f || !num(f.days)) return []; const R = j.rule || {}, done = f.days >= (R.days || 10) && f.all && f.all.n >= (R.picks || 300);
      return [row('B2', 'Is the model the better forecast on the board\'s own picks?', f.passed ? 'passed' : done ? 'failed' : 'testing', f.verdict, f.days, R.days || 10)]; } },
  { id: 'anchor', area: 'NBA', kind: 'accuracy', name: 'Does the sportsbook\'s line make our chance more exact?', file: 'sports/book_anchor.json', rows: J => { const j = J['sports/book_anchor.json'], P = J['sports/book_pick.json'], out = [];
      if (j && j.slide && j.slide.status) out.push(row('slide', 'Our chance moved toward the sportsbook\'s line vs our chance alone', j.slide.status, `closer on ${j.slide.wonDays} of ${j.slide.days} new days`));
      if (P && P.status) out.push(row(P.id || 'BP1', 'Safest picks chosen with the sportsbook\'s line vs by the model alone', P.status === 'on' ? 'proven' : P.status, P.words, P.fresh && P.fresh.days, 10));
      return out; } },
  { id: 'tickets', area: 'NBA', kind: 'money', name: 'Model tickets (1 to 4 legs) at Kalshi\'s real prices', file: 'sports/prob_tickets.json', rows: J => { const j = J['sports/prob_tickets.json'], S = j && j.record && j.record.styles;
      return (Array.isArray(S) ? S : []).filter(s => s && s.id).map(s => row(s.id, s.name, s.proven ? 'proven' : 'testing', `won ${s.won} of ${s.tickets}` + (s.priced ? `; ${nf(s.priced)} with a real price: ${pct(s.roi)} per $1` : '; no real price yet'), s.priced, 15)); } },
  { id: 'price', area: 'NBA', kind: 'money', name: 'Buy on Kalshi where the model disagrees with the price', file: 'sports/price_study.json', rows: J => betFam(J['sports/price_study.json']) },
  { id: 'moves', area: 'NBA', kind: 'money', name: 'Buy early, or follow a price that moved during the day', file: 'sports/price_moves.json', rows: J => betFam(J['sports/price_moves.json']) },
  { id: 'blend', area: 'NBA', kind: 'money', name: 'Buy where a mix of model + price (+ sportsbook) sees value', file: 'sports/price_blend.json', rows: J => betFam(J['sports/price_blend.json']).concat(betFam(J['sports/book_anchor.json'])) },
  { id: 'book', area: 'NBA', kind: 'money', name: 'Bets at the sportsbook\'s own prices (DraftKings lines)', file: 'sports/book_record.json', rows: J => betFam(J['sports/book_record.json'], 'bets').concat(betFam(J['sports/book_value.json'])) },
  { id: 'shotprice', area: 'NBA', kind: 'money', name: 'Bet on "his shots fell more / less than usual" at Kalshi\'s price', file: 'sports/shot_price.json', rows: J => betFam(J['sports/shot_price.json']) },
  { id: 'rest', area: 'NBA', kind: 'money', name: 'Orders waiting at the buyers\' price on player lines (past season)', file: 'sports/rest_props_test.json', rows: J => { const j = J['sports/rest_props_test.json']; return (j && Array.isArray(j.cells) ? j.cells : []).filter(c => c && c.band && c.status && c.status !== 'sum').map(c => row(c.side + ':' + c.band, `${String(c.side).toUpperCase()} priced ${c.band}`, c.status, `${nf(c.n)} filled orders: ${cents(c.ev)} each`)); } },
  { id: 'nhl', area: 'NHL', kind: 'accuracy', name: 'NHL skater + goalie models vs counting', file: 'sports/nhl_prob.json', rows: J => stageRow('skaters', 'Skaters: model\'s best picks vs counting his last 10 games', J['sports/nhl_prob.json'] && J['sports/nhl_prob.json'].record && J['sports/nhl_prob.json'].record.stage).concat(stageRow('goalies', 'Goalie saves: model\'s best picks vs counting his last 10 starts', J['sports/nhl_goalie.json'] && J['sports/nhl_goalie.json'].record && J['sports/nhl_goalie.json'].record.stage)) },
  { id: 'nhlprice', area: 'NHL', kind: 'money', name: 'NHL: buy on Kalshi where the model sees value', file: 'sports/nhl_price.json', rows: J => priceRules(J['sports/nhl_price.json'], { V5: 'Model 5+ points above the full cost', V10: 'Model 10+ points above the full cost' }) },
  { id: 'nfl', area: 'NFL', kind: 'accuracy', name: 'NFL player model vs counting', file: 'sports/nfl_prob.json', rows: J => stageRow('players', 'Model\'s best picks vs counting his last games', J['sports/nfl_prob.json'] && J['sports/nfl_prob.json'].record && J['sports/nfl_prob.json'].record.stage) },
  { id: 'nflprice', area: 'NFL', kind: 'money', name: 'NFL: buy on Kalshi where the model sees value', file: 'sports/nfl_price.json', rows: J => priceRules(J['sports/nfl_price.json'], { V5: 'Model 5+ points above the full cost', V10: 'Model 10+ points above the full cost' }) },
  { id: 'lead', area: 'Kalshi 15-min', kind: 'money', name: 'Live lab: jumps, waiting buyers and the "big exchange is ahead" gap', file: 'live:lead_lab.json', rows: J => { const j = J['live:lead_lab.json'], out = []; if (!j) return out; const need = j.need && j.need.wnd;
      for (const s of (Array.isArray(j.signals) ? j.signals : [])) if (s && s.id) out.push(row(s.id, s.label, s.status, `${nf(s.n)} paper bets in ${nf(s.wnd)} rounds: ${cents(s.ev)} a bet after fees`, s.wnd, need));
      for (const s of (j.follow && Array.isArray(j.follow.rows) ? j.follow.rows : [])) if (s && s.id) out.push(row(s.id + ':follow', s.label + ' (second look on new rounds)', s.status, `${nf(s.n)} filled orders in ${nf(s.wnd)} rounds: ${cents(s.ev)} each`, s.wnd, j.follow.need && j.follow.need.wnd));
      return out; } },
  { id: 'mg', area: 'Kalshi 15-min', kind: 'money', name: 'Other ways to play the gap, order flow, futures vs spot', file: 'mg_var.json', rows: J => { const P = J['perp_test.json'], out = labRows(J['mg_var.json']).concat(labRows(J['spot_flow.json']));
      for (const r of (P && Array.isArray(P.rows) ? P.rows : [])) for (const side of ['with', 'against']) { const f = r && r.fresh && r.fresh[side]; if (f && f.status) out.push(row(r.id + ':' + side, `${r.label} (bet ${side} it)`, f.status, `${nf(f.bets)} new bets: ${num(f.ev_c) ? (f.ev_c > 0 ? '+' : '') + f.ev_c + '¢' : 'n/a'} each`)); }
      return out; } },
  { id: 'calls15', area: 'Kalshi 15-min', kind: 'money', name: 'The 15-minute page\'s own calls, paid for at Kalshi\'s price', file: 'calls15_test.json', rows: J => { const j = J['calls15_test.json'], G = j && j.groups; const keep = j && Array.isArray(j.judged) && j.judged.length ? j.judged : null; /* the groups the test itself judges (not its controls) */ return G && typeof G === 'object' ? Object.keys(G).filter(k => G[k] && num(G[k].bets) && (!keep || keep.includes(k))).map(k => row(k, k.replace(/^live · /, '').replace(/^./, c => c.toUpperCase()), G[k].pass ? 'passed' : 'failed', `${nf(G[k].bets)} paper bets at Kalshi's price: ${cents(G[k].per)} per $1 bet after the fee`)) : []; } },
  { id: 'crowd', area: 'Coinbase', kind: 'money', name: 'Crowd signal: 24 conditions that could filter its trades', file: 'crowd_conf.json', rows: J => { const j = J['crowd_conf.json']; return (j && Array.isArray(j.rows) ? j.rows : []).filter(r => r && r.id && r.status).map(r => row(r.id, r.label, r.status, r.past ? `${nf(r.past.n)} older trades: ${r.past.per > 0 ? '+' : r.past.per < 0 ? '-' : ''}$${Math.abs(Math.round(r.past.per))} a trade after cost` : '')); } },
  { id: 'second', area: 'Coinbase', kind: 'money', name: 'Search for a second trading signal', file: 'cb_premium.json', rows: J => passRow('premium', 'Follow the US buyers (Coinbase price above Binance)', J['cb_premium.json']).concat(passRow('funding', 'Bet against the futures fee', J['funding_ext.json']), passRow('xsmom', 'Hold the coins that rose most over 3 weeks', J['xs_mom.json'])) },
];

// files every family reads (key = path under data/, 'live:' = the server's live branch)
export const FILES = ['sports/prob.json', 'sports/prob_trial.json', 'sports/prob_third_trial.json', 'sports/board_check.json', 'sports/book_anchor.json', 'sports/book_pick.json', 'sports/prob_tickets.json', 'sports/price_study.json', 'sports/price_moves.json', 'sports/price_blend.json', 'sports/book_record.json', 'sports/book_value.json', 'sports/shot_price.json', 'sports/rest_props_test.json', 'sports/nhl_prob.json', 'sports/nhl_goalie.json', 'sports/nhl_price.json', 'sports/nfl_prob.json', 'sports/nfl_price.json', 'live:lead_lab.json', 'mg_var.json', 'spot_flow.json', 'perp_test.json', 'calls15_test.json', 'crowd_conf.json', 'cb_premium.json', 'funding_ext.json', 'xs_mom.json'];

const count = rows => { const c = { proven: 0, testing: 0, failed: 0 }; for (const r of rows) c[r.state]++; return c; };
// closest to a verdict first: a running test that has not filled its bar yet, largest share first (a full bar that is still 'testing' waits on days or on its luck check)
const near = r => r.state === 'testing' && r.need && r.have > 0 && r.have < r.need ? r.have / r.need : -1;
export function build(J, now, prev) {
  const fams = [], unread = [];
  for (const F of FAMILIES) { let rows = []; try { rows = F.rows(J) || []; } catch (e) { rows = []; }
    const src = J[F.file], t = src && Date.parse(src.updated); if (!rows.length) { unread.push(F.name); continue; }
    fams.push({ id: F.id, area: F.area, kind: F.kind, name: F.name, updated: isFinite(t) ? new Date(t).toISOString() : null, ...count(rows), rows }); }
  // a family that could not be read this run keeps its last list for up to 3 days (marked old) so the counts do not jump; after that it is "not read"
  if (prev && Array.isArray(prev.families)) for (const f of prev.families) { const F = FAMILIES.find(x => x.id === f.id); if (F && !fams.some(x => x.id === f.id) && Array.isArray(f.rows) && f.rows.length && f.updated && now - Date.parse(f.updated) < 3 * 86400000) { fams.push({ ...f, old: true }); const i = unread.indexOf(F.name); if (i >= 0) unread.splice(i, 1); } }
  fams.sort((a, b) => FAMILIES.findIndex(x => x.id === a.id) - FAMILIES.findIndex(x => x.id === b.id));
  const all = fams.flatMap(f => f.rows.map(r => ({ ...r, fam: f.id, kind: f.kind, area: f.area, famName: f.name })));
  const money = count(all.filter(r => r.kind === 'money')), acc = count(all.filter(r => r.kind === 'accuracy'));
  const next = all.filter(r => near(r) >= 0).sort((a, b) => near(b) - near(a)).slice(0, 6).map(r => ({ key: r.fam + '/' + r.id, label: r.label, area: r.area, kind: r.kind, have: r.have, need: r.need, res: r.res }));
  return { updated: new Date(now).toISOString(), money, accuracy: acc, total: all.length, words: headline(money, acc), next, proven: all.filter(r => r.state === 'proven').map(r => ({ key: r.fam + '/' + r.id, label: r.label, area: r.area, kind: r.kind, res: r.res })), families: fams, unread }; }
export function headline(m, a) { const tot = m.proven + m.testing + m.failed;
  const first = m.proven ? `${m.proven} of ${tot} money tests ${m.proven === 1 ? 'is' : 'are'} PROVEN on paper` : `No money test is proven yet (0 of ${tot})`;
  return `${first}: ${m.testing} still running, ${m.failed} failed. Forecast tests: ${a.proven} passed, ${a.testing} running, ${a.failed} failed.`; }

// The log: the first time a test is seen its state is only remembered; afterwards every change of state is written down with its day,
// so a verdict never passes unseen. Kept by the robot (newest 60 changes).
export function logUpdate(log, out, now) { const L = { states: { ...((log && log.states) || {}) }, changes: ((log && log.changes) || []).slice() }, at = new Date(now).toISOString(), seen = new Set();
  for (const f of out.families) for (const r of f.rows) { const key = f.id + '/' + r.id, was = L.states[key]; seen.add(key);
    if (was && was !== r.state) L.changes.unshift({ at, key, area: f.area, kind: f.kind, label: r.label, from: was, to: r.state, res: r.res });
    L.states[key] = r.state; }
  L.changes = L.changes.slice(0, 60); return L; }
export const recent = (log, now, days = 7) => ((log && log.changes) || []).filter(c => now - Date.parse(c.at) <= days * 86400000);
