// ALL-SPORTS VALUE SCANNER (v11.56, Dec 8, Salim: "work on the sports, make a bot, pull out the best odds and bets from all different
// kinds of sports, not just NBA"). The top sports trader on Kalshi (gondolier.ai, +$3.15M in sports on $293M volume) wins by PRICE, not
// by guessing winners. So this compares Kalshi's game-winner prices with a sportsbook's line for the same game, in every league both cover:
//   NBA, NFL, NHL, men's college basketball, college football, Premier League, Champions League, La Liga, Bundesliga, MLS.
// Sportsbook line = DraftKings moneyline from ESPN's free scoreboard, with the bookmaker's margin removed (de-vigged) -> a fair chance.
// A Kalshi side is VALUE when its ask + Kalshi's fee is at least 3c below that fair chance. DraftKings isn't the sharpest book, so a gap
// is a lead, not proof; the paper record decides.
// PAPER ONLY: $10 on each value side at the Kalshi ask, re-priced every run until the game starts (the last price before start counts),
// graded from Kalshi's own result. Output: data/sports/sports_value.json (Sports tab). Run: node scripts/sports_value.mjs
import { readJSON, writeJSON, getJSON, sleep } from './lib.mjs';

const K = 'https://api.elections.kalshi.com/trade-api/v2', ESPN = 'https://site.api.espn.com/apis/site/v2/sports', now = Date.now(), STAKE = 10, EDGE = 0.03;
const LEAGUES = [
  { name: 'NBA', espn: 'basketball/nba', series: 'KXNBAGAME' }, { name: 'NFL', espn: 'football/nfl', series: 'KXNFLGAME' },
  { name: 'NHL', espn: 'hockey/nhl', series: 'KXNHLGAME' }, { name: 'NCAAB', espn: 'basketball/mens-college-basketball', series: 'KXNCAAMBGAME', groups: 50 },
  { name: 'NCAAF', espn: 'football/college-football', series: 'KXNCAAFGAME' }, { name: 'EPL', espn: 'soccer/eng.1', series: 'KXEPLGAME', draw: true },
  { name: 'UCL', espn: 'soccer/uefa.champions', series: 'KXUCLGAME', draw: true }, { name: 'La Liga', espn: 'soccer/esp.1', series: 'KXLALIGAGAME', draw: true },
  { name: 'Bundesliga', espn: 'soccer/ger.1', series: 'KXBUNDESLIGAGAME', draw: true }, { name: 'MLS', espn: 'soccer/usa.1', series: 'KXMLSGAME', draw: true }];
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const imp = o => { const v = +String(o || '').replace('EVEN', '+100'); if (!v) return null; return v > 0 ? 100 / (v + 100) : -v / (-v + 100); };
const etDate = iso => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(iso));
const kDate = d => { const [y, m, da] = d.split('-'); return y.slice(2) + ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][+m - 1] + da; };
const fee = p => Math.ceil(0.07 * p * (1 - p) * 100) / 100; // Kalshi taker fee per contract (rounded up to a cent)
async function kget(url) { for (let i = 0; i < 5; i++) { try { return await getJSON(url, 1); } catch { await sleep(2000 * (i + 1)); } } return null; }

// ---- sportsbook fair chances (today + next 2 days) ----
async function espnGames(L) { const out = [];
  for (let d = 0; d < 3; d++) { const day = new Date(now + d * 86400e3), ds = etDate(day.toISOString()).replace(/-/g, '');
    const j = await kget(`${ESPN}/${L.espn}/scoreboard?dates=${ds}${L.groups ? '&groups=' + L.groups + '&limit=300' : ''}`); await sleep(300); if (!j) continue;
    for (const e of j.events || []) { const c = (e.competitions || [])[0] || {}, st = (e.status || {}).type || {}; if (st.state !== 'pre') continue;
      const ml = ((c.odds || [])[0] || {}).moneyline; if (!ml) continue; const cur = s => ml[s] && ((ml[s].close || {}).odds || (ml[s].open || {}).odds);
      const team = ha => (c.competitors || []).find(x => x.homeAway === ha) || {};
      const H = team('home'), A = team('away'), ph = imp(cur('home')), pa = imp(cur('away')), pd = L.draw ? imp(cur('draw')) : 0; if (!ph || !pa || (L.draw && !pd)) continue;
      const sum = ph + pa + pd; out.push({ league: L.name, id: e.id, name: e.shortName, start: e.date, day: etDate(e.date), book: (((c.odds || [])[0] || {}).provider || {}).name || 'book',
        teams: [H, A].map((t, i) => ({ side: i ? 'away' : 'home', abbr: (t.team || {}).abbreviation || '', names: [(t.team || {}).location, (t.team || {}).displayName, (t.team || {}).shortDisplayName, (t.team || {}).name].filter(Boolean).map(norm), fair: (i ? pa : ph) / sum, line: cur(i ? 'away' : 'home') })),
        drawFair: L.draw ? pd / sum : null, drawLine: L.draw ? cur('draw') : null }); } }
  return out; }
// ---- Kalshi game markets, grouped by event ----
async function kalshiEvents(series) { const ev = new Map(); let cursor = '', pages = 0;
  do { const j = await kget(`${K}/markets?series_ticker=${series}&status=open&limit=1000${cursor ? '&cursor=' + cursor : ''}`); if (!j) break;
    for (const m of j.markets || []) { const E = ev.get(m.event_ticker) || []; E.push({ ticker: m.ticker, code: m.ticker.split('-').at(-1), name: norm(m.yes_sub_title), label: m.yes_sub_title, ask: +m.yes_ask_dollars || null, bid: +m.yes_bid_dollars || null }); ev.set(m.event_ticker, E); }
    cursor = j.cursor; pages++; await sleep(300); } while (cursor && pages < 6);
  return ev; }
const sameTeam = (km, t) => { const c = norm(km.code), a = norm(t.abbr); if (c && a && (c === a || (c.length >= 2 && a.length >= 2 && (c.startsWith(a) || a.startsWith(c))))) return true;
  return t.names.some(n => n && km.name && (n === km.name || n.startsWith(km.name) || km.name.startsWith(n))); };

const OUT = readJSON('data/sports/sports_value.json', null) || { started: new Date(now).toISOString(), bets: {} };
const scan = [];
for (const L of LEAGUES) { let games = [], ev = new Map();
  try { games = await espnGames(L); ev = await kalshiEvents(L.series); } catch (e) { console.log(L.name, e.message); continue; }
  for (const g of games) { const dc = kDate(g.day); let match = null;
    for (const [et, mk] of ev) { if (!et.includes('-' + dc)) continue; const tm = g.teams.map(t => mk.find(m => m.code !== 'TIE' && sameTeam(m, t))); if (tm[0] && tm[1] && tm[0] !== tm[1]) { match = { et, mk, tm }; break; } }
    if (!match) continue;
    const sides = g.teams.map((t, i) => ({ label: match.tm[i].label, ticker: match.tm[i].ticker, fair: t.fair, line: t.line, ask: match.tm[i].ask }));
    if (L.draw) { const tie = match.mk.find(m => m.code === 'TIE'); if (tie) sides.push({ label: 'Draw', ticker: tie.ticker, fair: g.drawFair, line: g.drawLine, ask: tie.ask }); }
    for (const s of sides) { if (!(s.ask > 0.02 && s.ask < 0.98)) continue; s.edge = +(s.fair - s.ask - fee(s.ask)).toFixed(3);
      scan.push({ league: L.name, game: g.name, start: g.start, book: g.book, ...s, fair: +s.fair.toFixed(3) }); } }
  console.log(L.name, 'games with a line', games.length, 'kalshi events', ev.size); }

// ---- paper bets: value sides, re-priced until the start; one entry per Kalshi side ----
for (const s of scan) { const b = OUT.bets[s.ticker]; if (Date.parse(s.start) <= now) continue;
  if (s.edge >= EDGE) OUT.bets[s.ticker] = { ...s, stake: STAKE, n: +(STAKE / s.ask).toFixed(2), priced: new Date(now).toISOString() };
  else if (b && !b.res) delete OUT.bets[s.ticker]; } // the gap closed before the start: no bet
for (const b of Object.values(OUT.bets)) { if (b.res || Date.parse(b.start) > now - 2 * 3600e3) continue; const j = await kget(`${K}/markets/${b.ticker}`); const m = (j && j.market) || {};
  if (m.result === 'yes' || m.result === 'no') { b.res = m.result; b.pnl = m.result === 'yes' ? +(b.n * (1 - b.ask) - b.n * fee(b.ask)).toFixed(2) : -STAKE; } else if (m.result) { b.res = 'void'; b.pnl = 0; } await sleep(250); }
const done = Object.values(OUT.bets).filter(b => b.res === 'yes' || b.res === 'no'), byL = {};
for (const b of done) { const s = (byL[b.league] ||= { bets: 0, won: 0, pnl: 0 }); s.bets++; if (b.res === 'yes') s.won++; s.pnl = +(s.pnl + b.pnl).toFixed(2); }
OUT.summary = { bets: done.length, won: done.filter(b => b.res === 'yes').length, staked: done.length * STAKE, pnl: +done.reduce((a, b) => a + b.pnl, 0).toFixed(2), avgEdge: done.length ? +(done.reduce((a, b) => a + b.edge, 0) / done.length).toFixed(3) : null, open: Object.values(OUT.bets).filter(b => !b.res).length, byLeague: byL };
OUT.today = scan.sort((a, b) => b.edge - a.edge).slice(0, 40); OUT.scanned = scan.length; OUT.updated = new Date(now).toISOString();
OUT.note = 'Kalshi game-winner ask vs the sportsbook moneyline (DraftKings via ESPN) with its margin removed. Edge = fair chance - ask - Kalshi fee. Value = edge 3c+. Paper $10 per value side, graded from Kalshi results.';
const keep = Object.entries(OUT.bets).sort((a, b) => Date.parse(b[1].start) - Date.parse(a[1].start)).slice(0, 1500); OUT.bets = Object.fromEntries(keep);
writeJSON('data/sports/sports_value.json', OUT);
console.log('sports value: scanned', scan.length, 'sides; value', scan.filter(s => s.edge >= EDGE).length, JSON.stringify(OUT.summary));
