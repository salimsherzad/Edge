// KALSHI TICKET LAB (v11.54, Dec 8, Salim: "the tickets you give me, try them on Kalshi: 10-15 elevated, 10-15 safest, and 10-15 exactly the
// way you give me the tickets; keep giving me results, improve the mistakes, follow the patterns, targets and history").
// Every day, three groups of tickets are priced with Kalshi's REAL NBA player markets (points, rebounds, assists, threes, PRA) and
// graded from Kalshi's own results:
//   YOURS     = exactly the tickets in data/sports/my_tickets.json (the Safest / Safe / Elevated tickets Salim gets).
//   SAFEST 12 = 12 tickets of 6-8 legs drawn from the day's Safest picks.   ELEVATED 12 = 12 tickets of 10-15 legs (Elevated, then Safe picks).
// Kalshi lists only some lines (points 10/15/20/25..., rebounds and assists in steps of 2, threes 1/2/3...). A leg whose exact line isn't
// listed uses Kalshi's nearest EASIER line (e.g. our 13+ points -> Kalshi 10+): it wins whenever ours wins, costs more, and is marked "~".
// A leg with no Kalshi market at all leaves that ticket unpriced (still graded on our own results).
// PAPER ONLY at the Kalshi ask: $10 a ticket, price = the legs' asks multiplied (Kalshi's own combo price can differ). No demo orders:
// the Kalshi demo account holds $0.62 (every demo order is refused) and combos can't be placed as one order through the API.
// Prices refresh on every run until each day's first game starts, then the day is locked. A past day can be rebuilt from Kalshi's price
// history (the hourly ask before tip-off): node scripts/kalshi_tickets.mjs 2026-12-07
// Output: data/sports/kalshi_tickets.json (shown in the app's Sports tab).
import { readJSON, writeJSON, getJSON, sleep } from './lib.mjs';

const API = 'https://api.elections.kalshi.com/trade-api/v2', STAKE = 10, now = Date.now(), N_GEN = 12;
const SERIES = { points: 'KXNBAPTS', rebounds: 'KXNBAREB', assists: 'KXNBAAST', threes: 'KXNBA3PT', PRA: 'KXNBAPRA' };
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\b(jr|sr|ii|iii|iv)\b/g, '').replace(/[^a-z]/g, '');
const parse = target => { const m = String(target || '').match(/^(\d+)\+\s*(points|rebounds|assists|threes|PRA)\b/i); if (!m) return null; const st = Object.keys(SERIES).find(k => k.toLowerCase() === m[2].toLowerCase()); return { line: +m[1], stat: st }; };
async function kget(url) { for (let i = 0; i < 6; i++) { try { return await getJSON(url, 1); } catch (e) { await sleep(2500 * (i + 1)); } } return null; }

const OUT = readJSON('data/sports/kalshi_tickets.json', null) || { started: new Date(now).toISOString(), days: {} };
const results = readJSON('data/sports/results.json', { picks: [] }), myT = readJSON('data/sports/my_tickets.json', { days: {} }), board = readJSON('data/sports/NBA.json', null);
const grades = new Map(results.picks.map(p => [p.key, p]));

// ---- Kalshi markets for a day: player -> stat -> [{line, ticker, ask, res}] ----
async function marketsFor(date, live) {
  const M = new Map(); const t0 = Date.parse(date + 'T12:00:00Z') / 1000;
  for (const [stat, s] of Object.entries(SERIES)) { let cursor = '', pages = 0;
    do { const q = live ? `status=open` : `min_close_ts=${t0}&max_close_ts=${t0 + 2 * 86400}`;
      const j = await kget(`${API}/markets?series_ticker=${s}&${q}&limit=1000${cursor ? '&cursor=' + cursor : ''}`); if (!j) break;
      for (const m of j.markets || []) { const dc = m.event_ticker.split('-')[1] || ''; if (!dc.startsWith(kDate(date))) continue;
        const name = norm(String(m.yes_sub_title || '').replace(/:\s*\d+\+?\s*$/, '')), line = Math.round(+m.floor_strike + 0.5); if (!name || !line) continue;
        const P = M.get(name) || {}; (P[stat] ||= []).push({ line, ticker: m.ticker, series: s, ask: +m.yes_ask_dollars || null, res: m.result || null, status: m.status, tip: m.expected_expiration_time ? new Date(Date.parse(m.expected_expiration_time) - 3 * 3600e3).toISOString() : null }); /* Kalshi expects the result ~3h after tip-off */ M.set(name, P); }
      cursor = j.cursor; pages++; await sleep(400); } while (cursor && pages < 8); }
  return M; }
const kDate = d => { const [y, mo, da] = d.split('-'); return y.slice(2) + ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][+mo - 1] + da; };
function mapLeg(l, M) { const p = parse(l.target); if (!p) return null; const L = ((M.get(norm(l.player)) || {})[p.stat] || []).filter(x => x.line <= p.line).sort((a, b) => b.line - a.line)[0];
  return L ? { ticker: L.ticker, series: L.series, kLine: L.line, exact: L.line === p.line, ask: L.ask, res: L.res, tip: L.tip } : null; }
// price before tip-off from Kalshi's hourly history (past days only)
async function histAsk(k, start) { const e = Math.floor(Date.parse(start) / 1000), j = await kget(`${API}/series/${k.series}/markets/${k.ticker}/candlesticks?start_ts=${e - 6 * 3600}&end_ts=${e}&period_interval=60`); await sleep(1200);
  const C = ((j && j.candlesticks) || []).filter(c => c.yes_ask && c.yes_ask.close_dollars != null); const v = C.length ? +C.at(-1).yes_ask.close_dollars : null; return v > 0 && v < 1 ? v : null; }

// ---- generated tickets: 12 per tier, seeded, weighted by our chance, one leg per player, spread over games ----
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function genTickets(pool, sizes, tag, seed) { const out = [], R = rng(seed), games = new Set(pool.map(l => l.gameId)).size || 1, seen = new Set();
  for (let i = 0; i < N_GEN * 3 && out.length < N_GEN; i++) { const n = sizes[out.length % sizes.length], cap = Math.ceil(n / games) + 1;
    const order = pool.map(l => ({ l, r: Math.pow(R(), 1 / Math.max(0.05, l.prob || 0.5)) })).sort((a, b) => b.r - a.r).map(x => x.l); // weighted shuffle: likelier legs first more often
    const legs = [], P = new Set(), G = new Map(); for (const l of order) { if (legs.length >= n) break; if (P.has(l.player) || (G.get(l.gameId) || 0) >= cap) continue; legs.push(l); P.add(l.player); G.set(l.gameId, (G.get(l.gameId) || 0) + 1); }
    if (legs.length < n) continue; const sig = legs.map(l => l.key).sort().join(); if (seen.has(sig)) continue; seen.add(sig);
    out.push({ name: `${tag} #${out.length + 1}`, type: tag, n, legs: legs.map(l => ({ ...l })) }); }
  return out; }

function priceTicket(t) { const ok = t.legs.every(l => l.k && l.k.ask); t.onKalshi = t.legs.filter(l => l.k).length; t.easier = t.legs.filter(l => l.k && !l.k.exact).length;
  t.price = ok ? +t.legs.reduce((s, l) => s * l.k.ask, 1).toFixed(5) : null; t.pays = t.price ? +(STAKE / t.price).toFixed(2) : null; t.ourChance = +t.legs.reduce((s, l) => s * (l.prob || 0.5), 1).toFixed(4); return t; }
function gradeTicket(t) { let miss = 0, open = 0, voided = 0;
  for (const l of t.legs) { const kr = l.k && l.k.res, g = grades.get(l.key); // Kalshi's result pays; our own grade for legs not on Kalshi
    l.result = kr === 'yes' ? 'hit' : kr === 'no' ? 'miss' : kr ? 'void' : g ? g.result : null; if (g && g.actual != null) l.actual = g.actual;
    if (l.result === 'miss') miss++; else if (l.result === 'void') voided++; else if (l.result !== 'hit') open++; }
  t.miss = miss; t.result = miss ? 'lost' : open ? 'pending' : 'won';
  if (t.price && t.result !== 'pending') { const live = t.legs.filter(l => l.result !== 'void'), price = live.reduce((s, l) => s * l.k.ask, 1); t.pnl = t.result === 'lost' ? -STAKE : +(STAKE / price - STAKE).toFixed(2); } else t.pnl = null; return t; }

async function buildDay(date, live) {
  const D = (OUT.days[date] ||= { groups: {} }); if (D.locked && !process.env.KT_FORCE) return D;
  // pool: today's board while it is live; a past day from the graded results file
  let pool = []; if (live && board && board.date === date) { for (const g of board.games || []) for (const k of ['solid', 'safe', 'elevated']) for (const p of g[k] || []) pool.push({ key: date + '|' + g.id + '|' + p.player + '|' + p.target, player: p.player, target: p.target, game: g.short, gameId: g.id, start: g.start, kind: k, prob: p.hit_prob ? Math.min(0.95, +p.hit_prob) : p.prob || null }); }
  else pool = results.picks.filter(p => p.date === date && p.result !== 'void').map(p => ({ key: p.key, player: p.player, target: p.target, game: p.game, gameId: p.key.split('|')[1], start: null, kind: p.kind, prob: p.prob }));
  const yours = ((myT.days[date] || {}).tickets || []).map(t => ({ name: t.name, type: t.type, n: t.n, legs: t.legs.map(l => ({ key: l.key, player: l.player, target: l.target, game: l.game, gameId: l.gameId, start: l.start, kind: l.kind, prob: l.prob })) }));
  const starts = new Map(yours.flatMap(t => t.legs).filter(l => l.start).map(l => [String(l.gameId), l.start])); for (const l of pool) if (!l.start) l.start = starts.get(String(l.gameId)) || null;
  const M = await marketsFor(date, live); const all = [...pool, ...yours.flatMap(t => t.legs)];
  const kOf = new Map(); for (const l of all) if (!kOf.has(l.key)) kOf.set(l.key, mapLeg(l, M));
  if (!live) for (const [key, k] of kOf) if (k) { const l = all.find(x => x.key === key); if (!l.start && k.tip) l.start = k.tip; k.ask = l.start ? await histAsk(k, l.start) : null; }
  for (const l of all) l.k = kOf.get(l.key) ? { ...kOf.get(l.key) } : null;
  const priced = pool.filter(l => l.k && l.k.ask), seed = +date.replace(/-/g, '');
  D.groups = { yours: yours.map(priceTicket), safest: genTickets(priced.filter(l => l.kind === 'solid'), [6, 7, 8], 'Safest', seed).map(priceTicket),
    elevated: genTickets(priced.filter(l => l.kind === 'elevated').concat(priced.filter(l => l.kind === 'safe')), [10, 12, 14, 15], 'Elevated', seed + 7).map(priceTicket) };
  // if there aren't enough Elevated legs, the 10-15 leg tickets are filled from Safe picks (the pool above is Elevated first, then Safe)
  D.legsMatched = [...kOf.values()].filter(Boolean).length; D.legsTotal = kOf.size; D.built = new Date(now).toISOString(); D.source = live ? 'live Kalshi asks' : 'Kalshi hourly ask before tip-off';
  return D; }

// ---- run: today (live until the first game) + any day asked on the command line (rebuilt from history) ----
const today = board && board.date; const back = process.argv.slice(2).filter(a => /^\d{4}-\d{2}-\d{2}$/.test(a));
for (const d of back) { delete OUT.days[d]; await buildDay(d, false); OUT.days[d].locked = true; }
if (today && (board.games || []).length) { const first = Math.min(...board.games.map(g => Date.parse(g.start)).filter(Boolean)), D = OUT.days[today];
  if (!D || !D.locked) { if (now < first) await buildDay(today, true); else if (D) D.locked = true; } }
// grade: refresh Kalshi results for legs whose game started 3h+ ago
const need = new Map(); for (const D of Object.values(OUT.days)) for (const g of Object.values(D.groups || {})) for (const t of g) for (const l of t.legs) if (l.k && !l.k.res && l.start && now - Date.parse(l.start) > 3 * 3600e3) need.set(l.k.ticker, null);
for (const tk of need.keys()) { const j = await kget(`${API}/markets/${tk}`); const m = (j && j.market) || {}; if (m.result) need.set(tk, m.result); await sleep(300); }
for (const D of Object.values(OUT.days)) for (const g of Object.values(D.groups || {})) for (const t of g) { for (const l of t.legs) if (l.k && !l.k.res && need.get(l.k.ticker)) l.k.res = need.get(l.k.ticker); gradeTicket(t); }

// ---- summary: per group, and a leg study (do our picks win more often than Kalshi's price says?) ----
const sumG = name => { const T = Object.values(OUT.days).flatMap(D => (D.groups || {})[name] || []), done = T.filter(t => t.result !== 'pending'), P = done.filter(t => t.pnl != null);
  return { tickets: T.length, graded: done.length, won: done.filter(t => t.result === 'won').length, priced: P.length, staked: P.length * STAKE, pnl: +P.reduce((s, t) => s + t.pnl, 0).toFixed(2), avgMissPerLoss: done.filter(t => t.result === 'lost').length ? +(done.filter(t => t.result === 'lost').reduce((s, t) => s + t.miss, 0) / done.filter(t => t.result === 'lost').length).toFixed(1) : null }; };
const legSeen = new Map(); for (const D of Object.values(OUT.days)) for (const g of Object.values(D.groups || {})) for (const t of g) for (const l of t.legs) if (l.k && l.k.ask && (l.result === 'hit' || l.result === 'miss')) legSeen.set(l.key, l);
const study = {}; for (const l of legSeen.values()) { const s = (study[l.kind] ||= { legs: 0, hit: 0, sumAsk: 0, sumOurs: 0, pnl1: 0 }); s.legs++; if (l.result === 'hit') s.hit++; s.sumAsk += l.k.ask; s.sumOurs += l.prob || 0; s.pnl1 += (l.result === 'hit' ? 1 : 0) - l.k.ask; }
for (const s of Object.values(study)) { s.hitRate = +(s.hit / s.legs).toFixed(3); s.kalshiSays = +(s.sumAsk / s.legs).toFixed(3); s.weSaid = +(s.sumOurs / s.legs).toFixed(3); s.perDollarSingle = +(s.pnl1 / s.sumAsk).toFixed(3); delete s.sumAsk; delete s.sumOurs; delete s.pnl1; }
OUT.summary = { yours: sumG('yours'), safest: sumG('safest'), elevated: sumG('elevated') }; OUT.legStudy = study;
OUT.note = 'Paper only at Kalshi asks, $10 a ticket. "~" legs use Kalshi\'s nearest easier line. Leg study: hitRate vs kalshiSays (the average price) shows whether our picks beat the market; perDollarSingle = what $1 on each leg alone returned.';
OUT.updated = new Date(now).toISOString(); const keep = Object.keys(OUT.days).sort().slice(-30); OUT.days = Object.fromEntries(keep.map(d => [d, OUT.days[d]]));
writeJSON('data/sports/kalshi_tickets.json', OUT);
console.log('kalshi tickets', JSON.stringify(OUT.summary), JSON.stringify(study));
