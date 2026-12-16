// VALUE TICKETS (v10.12, Dec 4, Salim): build daily 4/5/7/10-leg tickets that can actually MAKE money, using REAL prices.
// Salim: "even if we win fewer tickets we must still be in profit" -> what matters is our chance vs the price, not the win rate.
// Prices: Kalshi's own NBA player markets (points, rebounds, assists, threes, PRA, pts+reb, pts+ast, reb+ast), free public API.
//   A "Yes" at 80c means the market thinks 80%. We only want legs where OUR chance is clearly higher than the price.
// Our chance: each player's real box scores this season (data/sports/tracker/games.json): last 10 games and the whole season,
//   blended and shrunk toward the middle (no peeking at the game itself).
// Only players on today's researched board facts (not out / doubtful) are used.
// PAPER ONLY. Each game's picks are locked at the last run before tip-off; a $10 paper stake is placed on each ticket and on
// each single leg at the Kalshi ask, and graded from Kalshi's own result (player didn't play -> refund, like FanDuel voids).
// Tickets priced as Kalshi legs multiplied together; FanDuel parlay prices will differ (Salim can type the real FanDuel odds).
// Output: data/sports/value.json (today) and data/sports/value_ledger.json (paper results). Run: node scripts/value.mjs
import { readJSON, writeJSON, getJSON, sleep, dueOf, playerRule } from './lib.mjs';

const API = 'https://api.elections.kalshi.com/trade-api/v2';
const SERIES = { KXNBAPTS: 'points', KXNBAREB: 'rebounds', KXNBAAST: 'assists', KXNBA3PT: 'threes', KXNBAPRA: 'PRA', KXNBAPR: 'pts+reb', KXNBAPA: 'pts+ast', KXNBARA: 'reb+ast' };
const F = { points: r => r.pts, rebounds: r => r.reb, assists: r => r.ast, threes: r => r.tpm, PRA: r => r.pts + r.reb + r.ast, 'pts+reb': r => r.pts + r.reb, 'pts+ast': r => r.pts + r.ast, 'reb+ast': r => r.reb + r.ast };
const SIZES = [4, 5, 7, 10, 15, 20], STAKE = 10, now = Date.now();
// SUGGESTED REAL BET per ticket (Salim, Dec 4: $2 to $50): a quarter of the Kelly bet on a $500 sports bankroll, but capped at $5
// until the paper record proves itself (14+ settled days and paper profit on that ticket size), then up to $50.
const BANKROLL = 500, MIN_BET = 2, MAX_BET = 50, START_CAP = 5;
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\b(jr|sr|ii|iii|iv)\b/g, '').replace(/[^a-z]/g, '');

// ---- our chance for "player gets X+ of stat", from games before today ----
const rows = (readJSON('data/sports/tracker/games.json', { rows: [] }).rows || []).filter(r => !r.dnp);
const byP = new Map(); for (const r of rows) { const k = norm(r.p); if (!byP.has(k)) byP.set(k, []); byP.get(k).push(r); }
for (const a of byP.values()) a.sort((x, y) => x.d < y.d ? 1 : -1); // newest first
export function chance(games, stat, line) { const v = games.map(F[stat]); if (v.length < 8) return null; const l10 = v.slice(0, 10), h10 = l10.filter(x => x >= line).length, hs = v.filter(x => x >= line).length;
  // weight: last 10 games count double; then pull toward 50% by 3 "imaginary" games so small samples don't look perfect
  const hits = 2 * h10 + hs, n = 2 * l10.length + v.length; return (hits + 1.5) / (n + 3); }

const facts = readJSON('data/sports/facts/NBA.json', { games: [] });
const players = new Map(); // norm name -> {name, team, game}
for (const g of facts.games || []) for (const p of g.players || []) if (!/out|doubtful/i.test(p.status || '')) players.set(norm(p.player), { name: p.player, team: p.teamAbbr, game: g, context: p.context || null, lines: p.lines || [] });

// ---- today's Kalshi player markets ----
// EVERY line Kalshi lists (v12.25, target T2): saved to data/sports/kalshi_props.json so the model tickets (scripts/prob_tickets.mjs) can
// carry a real price on most legs, not only the 80 best-looking ones kept in value.json. Free public API, the same requests as before.
const MKEY = { points: 'pts', rebounds: 'reb', assists: 'ast', threes: 'tpm', PRA: 'pra', 'pts+reb': 'pr', 'pts+ast': 'pa', 'reb+ast': 'ra' }, MON = { JAN: '01', FEB: '02', MAR: '03', APR: '04', MAY: '05', JUN: '06', JUL: '07', AUG: '08', SEP: '09', OCT: '10', NOV: '11', DEC: '12' };
const gameDay = tk => { const m = /-(\d\d)([A-Z]{3})(\d\d)/.exec(String(tk || '')); return m && MON[m[2]] ? `20${m[1]}-${MON[m[2]]}-${m[3]}` : null; };
const farProps = {}; const props = {}; let propN = 0, propFail = 0; // "player name|game day" -> { stat: [[line, ask, bid], ...] }
const legs = [];
for (const [series, stat] of Object.entries(SERIES)) { let cursor = '', pages = 0;
  do { let j; try { j = await getJSON(`${API}/markets?series_ticker=${series}&status=open&limit=1000${cursor ? '&cursor=' + cursor : ''}`); } catch (e) { console.log('kalshi', series, e.message); propFail++; break; }
    for (const m of j.markets || []) { const name = String(m.yes_sub_title || '').replace(/:\s*\d+\+?\s*$/, '');
      const ask = +m.yes_ask_dollars, bid = +m.yes_bid_dollars, line = Math.round(+m.floor_strike + 0.5); if (!line) continue;
      // v12.52: lines priced at 2c or less / 99c or more were thrown away here. They are the SAFEST legs for a combo (a far-away NO, a very
      // low YES), so they are now saved in their own list ('far') for scripts/kalshi_combo.mjs. Everything else below is unchanged.
      if (!(ask > 0.02 && ask < 0.99)) { const gd = gameDay(m.event_ticker || m.ticker); if (name && gd && (ask > 0 || bid > 0)) ((farProps[name + '|' + gd] ||= {})[MKEY[stat]] ||= []).push([line, ask > 0 ? ask : 1, bid > 0 ? bid : 0]); continue; }
      { const gd = gameDay(m.event_ticker || m.ticker); if (name && gd) { ((props[name + '|' + gd] ||= {})[MKEY[stat]] ||= []).push([line, ask, bid > 0 ? bid : 0]); propN++; } }
      const P = players.get(norm(name)); if (!P) continue;
      let games = byP.get(norm(name)) || []; const notes = [];
      // TEAMMATES BACK (Dec 4 rule): for scoring stats, judge him only on games his returning teammates also played.
      const scoring = /^(points|PRA|pts\+ast|pts\+reb)$/.test(stat), back = (P.context && P.context.teammatesReturning) || [];
      if (scoring && back.length) { const withG = new Set(); for (const tm of back) for (const r of byP.get(norm(tm)) || []) withG.add(r.g); const w = games.filter(r => withG.has(r.g)); if (w.length >= 8) games = w; notes.push('teammates back: ' + back.join(', ')); }
      let p = chance(games, stat, line); if (p == null) continue;
      // UPS AND DOWNS: 3 good games in a row -> the next game hits less (54% vs ~61% in tests); bad last game on normal minutes -> small bounce-back (64%).
      const pat = ((P.lines.find(l => l.stat === stat) || {}).pattern || {}).tag;
      if (pat === 'HOT') { p *= 0.9; notes.push('due for a lower game (3 good in a row)'); } else if (pat === 'BOUNCE-BACK') { p = Math.min(0.97, p * 1.04); notes.push('bounce-back spot'); } else if (pat === 'LOW MINUTES') { p *= 0.9; notes.push('low minutes last game'); }
      const due = dueOf(P.lines, stat); if (due === 'down') notes.push('due for a lower game: left off tickets'); else if (due === 'up') notes.push('due for a better game');
      p = Math.min(0.95, p); // same 95% cap as nba.mjs (Vision, Dec 7: legs up to 96.6% exported)
      legs.push({ ticker: m.ticker, player: P.name, team: P.team, game: P.game.short, gameId: P.game.id, start: P.game.start, stat, line, target: `${line}+ ${stat}`, ask, bid, p: +p.toFixed(3), edge: +(p - ask).toFixed(3), due, notes: notes.join('; ') || null }); }
    cursor = j.cursor; pages++; if (cursor) await sleep(250); } while (cursor && pages < 5); }

// ---- tickets: best value legs, one per player, spread over games, only legs we think hit 70%+ ----
// Score = edge (our chance minus price). A ticket's chance and price are the legs multiplied (legs in different games).
function ticket(n, pool) { const t = [], usedP = new Set(), perG = new Map(), cap = Math.max(1, Math.ceil(n / Math.max(1, new Set(pool.map(l => l.gameId)).size)) + 1);
  for (const l of pool) { if (t.length >= n) break; if (usedP.has(l.player) || (perG.get(l.gameId) || 0) >= cap) continue; t.push(l); usedP.add(l.player); perG.set(l.gameId, (perG.get(l.gameId) || 0) + 1); }
  if (t.length < n) return null; // game order (Dec 7, Salim): first game's legs first, then the next game, so he never scrolls back
  const ord = new Map((facts.games || []).map((g, i) => [g.id, i])); t.sort((a, b) => (Date.parse(a.start) || 0) - (Date.parse(b.start) || 0) || (ord.get(a.gameId) ?? 99) - (ord.get(b.gameId) ?? 99));
  const chanceAll = t.reduce((s, l) => s * l.p, 1), price = t.reduce((s, l) => s * l.ask, 1);
  return { n, legs: t, chance: +chanceAll.toFixed(4), price: +price.toFixed(4), pays: +(1 / price).toFixed(2), ev: +(chanceAll / price - 1).toFixed(3) }; }
function suggestBet(t, proven) { if (!t) return null; const b = t.pays - 1, kelly = (t.chance * b - (1 - t.chance)) / b; if (!(kelly > 0)) return { bet: 0, why: 'no value: skip' };
  const cap = proven ? MAX_BET : START_CAP; const bet = Math.max(MIN_BET, Math.min(cap, Math.round(BANKROLL * kelly / 4)));
  return { bet, why: proven ? `quarter-Kelly on a $${BANKROLL} bankroll` : `paper record not proven yet: max $${START_CAP}` }; }
const pool = legs.filter(l => playerRule((facts.games || []).find(g => String(g.id) === String(l.gameId)), l.player, l.target).ok && l.due !== 'down' && l.p >= 0.7 && l.edge >= 0.03 && Date.parse(l.start) > now).sort((a, b) => b.edge - a.edge || b.p - a.p);
// No stake suggestions (Dec 7, Vision: export still carried $2/$5 after the app stopped showing them). suggestBet() kept for later.
const tickets = Object.fromEntries(SIZES.map(n => { const t = ticket(n, pool); if (t) t.suggest = { bet: 0, why: 'paper only until the paper record is in profit' }; return [n, t]; }));
const singles = pool.slice(0, 15);
const today = facts.date;
// today's games only (a team on a back-to-back can have tomorrow's lines open too); if Kalshi did not answer, the old file is kept
if (propN && !propFail) { const pl = {}; for (const [key, st] of Object.entries(props)) { const [name, gd] = key.split('|'); if (gd !== today) continue; for (const a of Object.values(st)) a.sort((x, y) => x[0] - y[0]); pl[name] = st; }
  const fr = {}; for (const [key, st] of Object.entries(farProps)) { const [name, gd] = key.split('|'); if (gd !== today) continue; for (const a of Object.values(st)) a.sort((x, y) => x[0] - y[0]); fr[name] = st; }
  writeJSON('data/sports/kalshi_props.json', { far: fr, farLines: Object.values(fr).reduce((s, st) => s + Object.values(st).reduce((n, a) => n + a.length, 0), 0), updated: new Date(now).toISOString(), date: today, note: 'Every NBA player line Kalshi lists for today\'s games: player -> stat -> [line ("line or more"), ask, bid] in dollars. pts / reb / ast / tpm (threes) / pra / pr / pa / ra.', players: Object.keys(pl).length, lines: Object.values(pl).reduce((s, st) => s + Object.values(st).reduce((n, a) => n + a.length, 0), 0), props: pl }); }
writeJSON('data/sports/value.json', { updated: new Date(now).toISOString(), date: today, note: 'Paper only. Prices = Kalshi asks; chance = box scores (last 10 + season). EV = what $1 returns on average if our chances are right (+0.10 = +10%).',
  marketsMatched: legs.length, valueLegs: pool.length, tickets, singles, allLegs: legs.sort((a, b) => b.edge - a.edge).slice(0, 80) });

// ---- paper ledger: lock each game's picks at the last run before tip, settle from Kalshi's result ----
const L = readJSON('data/sports/value_ledger.json', null) || { started: new Date(now).toISOString(), note: 'Paper only: $10 per ticket and per single at the Kalshi ask.', days: {} };
const D = (L.days[today] ||= { tickets: {}, singles: [] });
const started = l => Date.parse(l.start) <= now;
if (!D.locked) { // keep refreshing until the first game of the day starts, then freeze the day's tickets
  const first = Math.min(...(facts.games || []).map(g => Date.parse(g.start)).filter(Boolean));
  if (Number.isFinite(first) && now < first) { D.tickets = Object.fromEntries(Object.entries(tickets).filter(([, t]) => t).map(([n, t]) => [n, { ...t, stake: STAKE }])); D.singles = singles.map(l => ({ ...l, stake: STAKE })); D.lastPriced = new Date(now).toISOString(); }
  else if (Number.isFinite(first) && D.lastPriced) D.locked = true; }
async function result(tk) { try { const j = await getJSON(`${API}/markets/${tk}`); const m = j.market || {}; return m.status === 'finalized' || m.status === 'settled' || m.result ? (m.result || null) : null; } catch { return null; } }
for (const [d, Day] of Object.entries(L.days)) { if (Day.settled) continue; let open = 0;
  for (const l of [...Day.singles, ...Object.values(Day.tickets).flatMap(t => t.legs)]) { if (l.res) continue; const r = await result(l.ticker); await sleep(120); if (r === 'yes' || r === 'no') l.res = r; else if (r) l.res = 'void'; else open++; }
  for (const s of Day.singles) if (s.res && s.pnl == null) s.pnl = s.res === 'void' ? 0 : s.res === 'yes' ? +(s.stake * (1 / s.ask - 1)).toFixed(2) : -s.stake;
  for (const t of Object.values(Day.tickets)) { if (t.pnl != null) continue; const live = t.legs.filter(l => l.res !== 'void'); if (t.legs.some(l => l.res === 'no')) { t.result = 'lost'; t.pnl = -t.stake; }
    else if (t.legs.every(l => l.res)) { const price = live.reduce((s, l) => s * l.ask, 1); t.result = live.length ? 'won' : 'void'; t.pnl = live.length ? +(t.stake * (1 / price - 1)).toFixed(2) : 0; } }
  if (!open && (Day.locked || d < today)) Day.settled = true; } // past days settle once every leg is graded (Vision, Dec 6: daysSettled stuck at 0)
const sum = arr => { const done = arr.filter(x => x.pnl != null && x.result !== 'void' && x.res !== 'void'); const won = done.filter(x => x.pnl > 0).length, pnl = done.reduce((s, x) => s + x.pnl, 0);
  return { bets: done.length, won, pnl: +pnl.toFixed(2), roi: done.length ? +(pnl / (done.length * STAKE)).toFixed(3) : null }; };
const allDays = Object.values(L.days);
L.summary = { singles: sum(allDays.flatMap(d => d.singles)), ...Object.fromEntries(SIZES.map(n => [n + ' legs', sum(allDays.map(d => d.tickets[n]).filter(Boolean))])),
  daysWithAWinningTicket: allDays.filter(d => Object.values(d.tickets).some(t => t.result === 'won')).length, daysSettled: allDays.filter(d => d.settled).length };
L.updated = new Date(now).toISOString(); writeJSON('data/sports/value_ledger.json', L);
console.log(`value: ${legs.length} Kalshi legs matched, ${pool.length} with value; tickets ${SIZES.map(n => `${n}:${tickets[n] ? 'EV ' + tickets[n].ev + ', pays x' + tickets[n].pays : '-'}`).join(' ')}; ledger ${JSON.stringify(L.summary)}`);
