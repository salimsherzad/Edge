// 15-MINUTE COMBO BETTOR - runner (v13.07, Dec 23). Rules + the honest limits: scripts/combo15_lib.mjs. PAPER ONLY, public Kalshi data only.
// The always-on server runs this every loop (server/run.mjs); it works only twice per 15-minute window:
//   1. minutes 4-7 of the window: reads the 28 fifteen-minute markets once, builds the window's tickets (5-20 legs each) and writes them down;
//   2. after the window closed: reads each market's result, grades the tickets, updates each style's record and the "do they follow" table.
// Output: data/combo15.json. Run by hand: node scripts/combo15.mjs   (FORCE=1 ignores the minute rule, for a test run)
import { readJSON, writeJSON, sleep } from './lib.mjs';
import { GROUPS, SERIES, RULE, STYLES, legOf, buildTickets, gradeTicket, addResult, addFollow, summary } from './combo15_lib.mjs';
import { askQuotes, haveKeys, bestBuy, betPnl } from './combo15_demo.mjs'; // v13.09: asks the DEMO exchange what each ticket costs; v13.10: takes the quote with $1 of demo money
// v13.10 SAFETY: the server waits for this script every loop. No request may hang (8 s limit each) and the whole run ends after 70 s at the latest,
// so a slow Kalshi answer can never stall the robot's own loop.
setTimeout(() => { console.log('combo15: stopped after 70 s (slow answers); next loop continues'); process.exit(0); }, 70e3).unref();
const FILE = process.env.COMBO15_FILE || 'data/combo15.json', K = 'https://api.elections.kalshi.com/trade-api/v2', KEEP = 200, now = Date.now();
if (!K.startsWith('https://api.elections.kalshi.com/trade-api/v2')) process.exit(1);
// Kalshi allows only a few requests a second per address and the server has other readers: one request every 220 ms, wait and retry on "too many requests"
let lastReq = 0; async function get(path) { for (let i = 0; i < 4; i++) { const w = lastReq + 220 - Date.now(); if (w > 0) await sleep(w); lastReq = Date.now();
    try { const r = await fetch(K + path, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(8000) }); if (r.status === 429) { await sleep(1500 * (i + 1)); continue; } if (!r.ok) return null; return await r.json(); } catch (e) { await sleep(800); } } return null; }
const S = readJSON(FILE, null) || { started: new Date(now).toISOString(), windows: [], tot: {}, follow: {}, windowsDone: 0 }; let changed = false;
const wStart = Math.floor(now / 900e3) * 900e3, mm = (now - wStart) / 60e3, closeIso = new Date(wStart + 900e3).toISOString().replace('.000Z', 'Z');

// 1. this window's tickets
if ((process.env.FORCE || (mm >= RULE.minuteFrom && mm < RULE.minuteTo)) && !S.windows.some(w => w.w === wStart)) { const legs = [];
  for (const s of SERIES) { const j = await get(`/markets?series_ticker=${s}&status=open&limit=4`); const m = j && (j.markets || []).find(x => x.close_time === closeIso && x.status === 'active'); if (m) { const L = legOf(s, m); if (L) legs.push(L); } }
  const tickets = buildTickets(legs);
  // DEMO QUOTES (v13.09): for up to 3 tickets ask Kalshi's demo exchange for a price and write down what the market makers answer
  if (haveKeys() && tickets.length) { try { const tick = Object.fromEntries(legs.map(l => [l.s, l.t])), ev = Object.fromEntries(legs.map(l => [l.s, l.ev])); const n = await askQuotes(tickets, tick, ev), Q = (S.demoQ ||= { asked: 0, answered: 0, refused: 0, lastErr: null });
      for (const t of tickets) { if (!t.demo) continue; if (t.demo.rfq) Q.asked++; else { Q.refused++; Q.lastErr = t.demo.err || null; } const b = bestBuy(t.demo.quotes); if (b != null) { t.demo.price = b; Q.answered++; } }
      { const B = (S.demoBets ||= { sent: 0, filled: 0, settled: 0, won: 0, pnl: 0, lastErr: null }); for (const t of tickets) { const b = t.demo && t.demo.bet; if (!b) continue; if (b.quote) { B.sent++; if (b.fill && b.fill.n > 0) B.filled++; } else B.lastErr = b.err || null; } }
      console.log('combo15: demo quotes asked', n, '| answered', tickets.filter(t => t.demo && t.demo.price != null).length, tickets.filter(t => t.demo && t.demo.err).map(t => t.demo.err).slice(0, 1).join('')); } catch (e) { console.log('combo15: demo quote error', e.message); } }
  S.windows.push({ w: wStart, at: now, minute: +mm.toFixed(1), seen: legs.length, legs: legs.map(l => [l.s, l.t, l.side, l.ask, l.spread, l.ok ? 1 : 0]), tickets });
  changed = true; console.log('combo15: window', closeIso, '|', legs.length, 'markets,', legs.filter(l => l.ok).length, 'usable legs,', tickets.length, 'tickets', tickets.map(t => t.style + ' ' + t.n).join(', ')); }

// 2. grade closed windows (results arrive a few minutes after the close; give up after 3 hours)
for (const W of S.windows) { if (W.done || now < W.w + 900e3 + 150e3) continue; if (W.tried && now - W.tried < 120e3) continue; W.tried = now; changed = true; W.res = W.res || {};
  for (const [s, t] of W.legs) { if (W.res[s]) continue; const j = await get('/markets/' + t), m = j && j.market; if (m && (m.result === 'yes' || m.result === 'no')) W.res[s] = m.result; }
  const missing = W.legs.filter(([s]) => !W.res[s]).length;
  if (missing && now < W.w + 900e3 + 3 * 3600e3) continue;
  for (const t of W.tickets) { const g = gradeTicket(t, W.res); if (!g) { t.void = 1; continue; } t.won = g.won ? 1 : 0; t.miss = g.miss; addResult(S.tot, t, g); }
  // demo combo bets: graded only from Kalshi's own fill record (side, contracts, price)
  for (const t of W.tickets) { const b = t.demo && t.demo.bet; if (!b || !b.fill || !(b.fill.n > 0) || t.void) continue; const B = (S.demoBets ||= { sent: 0, filled: 0, settled: 0, won: 0, pnl: 0, lastErr: null }); b.pnl = betPnl(b.fill, !!t.won); B.settled++; B.won += b.pnl > 0 ? 1 : 0; B.pnl = +(B.pnl + b.pnl).toFixed(2); }
  addFollow(S.follow, W.res); W.done = 1; delete W.tried; S.windowsDone = (S.windowsDone || 0) + 1;
  console.log('combo15: graded', new Date(W.w + 900e3).toISOString(), W.tickets.map(t => t.style + (t.void ? ' void' : t.won ? ' WON' : ' lost (' + t.miss + ' missed)')).join(', ') || 'no tickets'); }

if (changed) { S.windows = S.windows.slice(-KEEP); S.updated = new Date(now).toISOString(); S.rule = RULE; S.styles = STYLES; S.groups = Object.fromEntries(Object.entries(GROUPS).map(([k, g]) => [k, { name: g.name, lead: g.lead, legs: g.legs }])); S.summary = summary(S);
  S.note = 'Paper only. A Kalshi combo has no public price (market makers quote it on request), so each ticket is counted at two prices: cheap (leg prices multiplied) and dear (the price of its least likely leg). The real quote sits between them.';
  writeJSON(FILE, S); }
