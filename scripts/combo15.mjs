// 15-MINUTE COMBO BETTOR - runner (v13.07, Dec 23). Rules + the honest limits: scripts/combo15_lib.mjs. PAPER ONLY, public Kalshi data only.
// The always-on server runs this every loop (server/run.mjs); it works only twice per 15-minute window:
//   1. minutes 4-7 of the window: reads the 28 fifteen-minute markets once, builds the window's tickets (5-20 legs each) and writes them down;
//   2. after the window closed: reads each market's result, grades the tickets, updates each style's record and the "do they follow" table.
// Output: data/combo15.json. Run by hand: node scripts/combo15.mjs   (FORCE=1 ignores the minute rule, for a test run)
import { readJSON, writeJSON, sleep } from './lib.mjs';
import { GROUPS, SERIES, RULE, STYLES, legOf, buildTickets, gradeTicket, addResult, addFollow, summary } from './combo15_lib.mjs';
import { askQuotes, haveKeys, bestBuy, betPnl, budgetLeft, lateFill, demoResult, BUDGET_USD } from './combo15_demo.mjs'; // v13.09: asks the DEMO exchange what each ticket costs; v13.10: takes the quote with $1 of demo money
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
  if (haveKeys() && tickets.length) { try { const tick = Object.fromEntries(legs.map(l => [l.s, l.t])), ev = Object.fromEntries(legs.map(l => [l.s, l.ev])); const n = await askQuotes(tickets, tick, ev, budgetLeft(S.demoBets)), Q = (S.demoQ ||= { asked: 0, answered: 0, refused: 0, lastErr: null });
      for (const t of tickets) { if (!t.demo) continue; if (t.demo.rfq) Q.asked++; else { Q.refused++; Q.lastErr = t.demo.err || null; } const b = bestBuy(t.demo.quotes); if (b != null) { t.demo.price = b; Q.answered++; } }
      { const B = (S.demoBets ||= { sent: 0, filled: 0, settled: 0, won: 0, pnl: 0, lastErr: null }); for (const t of tickets) { const b = t.demo && t.demo.bet; if (!b) continue; if (b.quote) { B.sent++; B.lastErr = null; if (b.fill && b.fill.n > 0) B.filled++; } else B.lastErr = b.err || null; } }
      console.log('combo15: demo quotes asked', n, '| answered', tickets.filter(t => t.demo && t.demo.price != null).length, tickets.filter(t => t.demo && t.demo.err).map(t => t.demo.err).slice(0, 1).join('')); } catch (e) { console.log('combo15: demo quote error', e.message); } }
  S.windows.push({ w: wStart, at: now, minute: +mm.toFixed(1), seen: legs.length, legs: legs.map(l => [l.s, l.t, l.side, l.ask, l.spread, l.ok ? 1 : 0]), tickets });
  changed = true; console.log('combo15: window', closeIso, '|', legs.length, 'markets,', legs.filter(l => l.ok).length, 'usable legs,', tickets.length, 'tickets', tickets.map(t => t.style + ' ' + t.n).join(', ')); }

// demo combo bets: money counted only from Kalshi's own fill record (side, contracts, price)
const newB = () => (S.demoBets ||= { sent: 0, filled: 0, settled: 0, won: 0, pnl: 0, lastErr: null });
// v13.15 (Dec 24): a demo combo bet is paid by KALSHI's result for the combo market, not by our own leg grading. When Kalshi's result is
// known it decides (b.kres); until then our grade is used and the bet is looked at again later (fixKres below). B.differ counts bets where
// Kalshi and our grading disagree (the first suspect for the "where the demo money is" gap: $5.55 more on Kalshi than the books on Dec 24).
const settleBet = async t => { const b = t.demo && t.demo.bet; if (!b || !b.fill || !(b.fill.n > 0) || t.void || b.pnl != null || t.won == null) return; const B = newB();
  const kr = await demoResult(t.demo.market); if (kr) { b.kres = kr; if ((kr === 'yes') !== !!t.won) B.differ = (B.differ || 0) + 1; }
  b.pnl = betPnl(b.fill, kr ? kr === 'yes' : !!t.won); B.settled++; B.won += b.pnl > 0 ? 1 : 0; B.pnl = +(B.pnl + b.pnl).toFixed(2); changed = true; };
// bets settled on our own grade (before v13.15, or Kalshi had no result yet): read Kalshi's result once it exists and correct the money (at most 6 a run)
const fixKres = async () => { if (!haveKeys()) return; let looks = 0; for (const W of S.windows) for (const t of W.tickets || []) { const b = t.demo && t.demo.bet; if (!b || b.pnl == null || b.kres || !b.fill || !(b.fill.n > 0) || looks >= 6) continue; looks++;
    const kr = await demoResult(t.demo.market); if (!kr) continue; const B = newB(), np = betPnl(b.fill, kr === 'yes'); b.kres = kr; changed = true;
    if (np !== b.pnl) { B.differ = (B.differ || 0) + 1; B.won += (np > 0 ? 1 : 0) - (b.pnl > 0 ? 1 : 0); B.pnl = +(B.pnl - b.pnl + np).toFixed(2); console.log('combo15: Kalshi settled', t.style, 'as', kr, '- money corrected', b.pnl, '->', np); b.pnl = np; } } };
// v13.12 LATE FILLS: a bet that was accepted but had no fill on the record at the first look (6 s later) is looked up once more, 2+ minutes on
// (at most 4 a run). If Kalshi did fill it, it is counted like any other bet (and settled right here when its window is already graded).
if (haveKeys()) { let looks = 0; for (const W of S.windows) for (const t of W.tickets || []) { const b = t.demo && t.demo.bet; if (!b || !b.quote || (b.fill && b.fill.n > 0) || b.re || now < W.at + 120e3 || looks >= 4) continue; looks++;
    const f = await lateFill(t.demo.market); if (!f) continue; b.re = 1; changed = true; if (f.n > 0) { b.fill = f; b.late = 1; newB().filled++; console.log('combo15: late demo fill found', t.style, f.n, 'at', f.price); if (W.done) await settleBet(t); } } }

// 2. grade closed windows (results arrive a few minutes after the close; give up after 3 hours)
for (const W of S.windows) { if (W.done || now < W.w + 900e3 + 150e3) continue; if (W.tried && now - W.tried < 120e3) continue; W.tried = now; changed = true; W.res = W.res || {};
  for (const [s, t] of W.legs) { if (W.res[s]) continue; const j = await get('/markets/' + t), m = j && j.market; if (m && (m.result === 'yes' || m.result === 'no')) W.res[s] = m.result; }
  const missing = W.legs.filter(([s]) => !W.res[s]).length;
  if (missing && now < W.w + 900e3 + 3 * 3600e3) continue;
  for (const t of W.tickets) { const g = gradeTicket(t, W.res); if (!g) { t.void = 1; continue; } t.won = g.won ? 1 : 0; t.miss = g.miss; addResult(S.tot, t, g); }
  for (const t of W.tickets) await settleBet(t); // demo combo bets: graded only from Kalshi's own fill record
  addFollow(S.follow, W.res); W.done = 1; delete W.tried; S.windowsDone = (S.windowsDone || 0) + 1;
  console.log('combo15: graded', new Date(W.w + 900e3).toISOString(), W.tickets.map(t => t.style + (t.void ? ' void' : t.won ? ' WON' : ' lost (' + t.miss + ' missed)')).join(', ') || 'no tickets'); }

await fixKres();
// the combos' own demo budget (v13.12): stakes of filled bets still waiting for a result, and what is left of the $25
if (S.demoBets) { const B = S.demoBets, open = S.windows.flatMap(W => (W.tickets || []).filter(t => { const b = t.demo && t.demo.bet; return b && b.fill && b.fill.n > 0 && b.pnl == null && !t.void && !W.done; }).map(t => t.demo.bet.fill)), o = +open.reduce((a, f) => a + f.n * f.price + (f.fee || 0), 0).toFixed(2);
  if (B.openUsd !== o || B.budget !== BUDGET_USD || B.left !== budgetLeft({ ...B, openUsd: o })) { B.openUsd = o; B.budget = BUDGET_USD; B.left = budgetLeft(B); changed = true; } }
if (changed) { S.windows = S.windows.slice(-KEEP); S.updated = new Date(now).toISOString(); S.rule = RULE; S.styles = STYLES; S.groups = Object.fromEntries(Object.entries(GROUPS).map(([k, g]) => [k, { name: g.name, lead: g.lead, legs: g.legs }])); S.summary = summary(S);
  S.note = 'Paper only. A Kalshi combo has no public price (market makers quote it on request), so each ticket is counted at two prices: cheap (leg prices multiplied) and dear (the price of its least likely leg). The real quote sits between them.';
  writeJSON(FILE, S); }
