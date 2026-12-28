// NHL PRICE CHECK, the robot step (v13.50, Dec 28, Fable builder). Runs in the sports robot right after the NHL player chances.
// Every run: (1) read Kalshi's open NHL player markets (1+ point / goal / assist: real ask and bid, public, no key), (2) put each price
// next to the model's chance from data/sports/nhl_prob_ledger.json and keep the LAST look before each game starts in
// data/sports/nhl_price_ledger.json, (3) once Kalshi has settled a day, grade it with Kalshi's own results: who was closer, the model or
// the price, and what the fixed paper rules (scripts/nhl_price_lib.mjs: V5 / V10 / ALL) would have made after the fee.
// PAPER ONLY: it reads public prices and writes two data files. It sends no order, uses no key, and changes no pick.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, readJSON, writeJSON, getJSON, sleep, nyDate } from './lib.mjs';
import * as L from './nhl_price_lib.mjs';
const API = 'https://api.elections.kalshi.com/trade-api/v2';
async function kget(url) { for (let i = 0; i < 5; i++) { try { return await getJSON(url, 1); } catch (e) { await sleep(2000 * (i + 1)); } } return null; }
// every open market of the three series -> the market map; null when any series could not be read (then the last saved look stays)
async function openMarkets() { const M = new Map(); for (const [k, s] of Object.entries(L.SERIES)) { let cursor = '', pages = 0; do { const j = await kget(`${API}/markets?series_ticker=${s}&status=open&limit=1000${cursor ? '&cursor=' + cursor : ''}`); if (!j) return null; L.marketMap(j.markets, k, M); cursor = j.cursor; pages++; await sleep(350); } while (cursor && pages < 6); }
  return M; }
// Kalshi's results for a list of tickers (asked per event) -> Map ticker -> 1 / 0 / null (settled without a yes or no = void); a ticker not settled yet is absent
async function resultsFor(tickers) { const res = new Map(), want = new Set(tickers); for (const ev of new Set(tickers.map(L.eventOf))) { let cursor = '', pages = 0; do { const j = await kget(`${API}/markets?event_ticker=${ev}&limit=1000${cursor ? '&cursor=' + cursor : ''}`); if (!j) return null;
      for (const m of j.markets || []) { if (!want.has(m.ticker)) continue; const done = /^(settled|finalized|determined)$/.test(m.status) || !!m.result; if (done) res.set(m.ticker, m.result === 'yes' ? 1 : m.result === 'no' ? 0 : null); }
      cursor = j.cursor; pages++; await sleep(350); } while (cursor && pages < 4); }
  return res; }
if (process.argv[1] && process.argv[1].endsWith('nhl_price.mjs')) { const t0 = Date.now(), P = readJSON('data/sports/nhl_prob_ledger.json', null), H = readJSON('data/sports/nhl_h2h.json', null), now = Date.now();
  if (!P || !P.open) { console.log('nhl price: no model ledger on file, nothing done'); process.exit(0); }
  const waiting = Object.values(P.open).some(o => Date.parse(o.time) > now), M = waiting ? await openMarkets() : new Map(), shorts = Object.fromEntries(((H && H.games) || []).map(g => [g.id, g.short]));
  const S = L.step({ probOpen: P.open, shorts, M, ledger: readJSON('data/sports/nhl_price_ledger.json', null), resultsFor, now, today: nyDate(now) }), G = await S.grade(), led = S.led;
  led.updated = new Date().toISOString(); fs.writeFileSync(path.join(ROOT, 'data/sports/nhl_price_ledger.json'), JSON.stringify(led) + '\n');
  const openRows = Object.values(led.open).filter(o => Date.parse(o.time) > now), gaps = L.gapsOf(led.open, now);
  writeJSON('data/sports/nhl_price.json', { updated: new Date().toISOString(), mode: 'paper', started: led.started, kalshiOk: M !== null,
    note: "The NHL model's chance next to Kalshi's real price for 1+ point / goal / assist. Paper only: no order, no key, no pick changed. Rules fixed Dec 28 before the first graded day.",
    rules: { V5: 'buy the side the model puts 5+ points above its full cost (ask or 1 - bid, fee included)', V10: 'the same with 10+ points', ALL: 'buy YES in every market (baseline)', bar: L.BAR },
    tonight: { games: openRows.length, markets: openRows.reduce((a, o) => a + o.rows.length, 0), value: gaps.count, list: gaps.list, at: openRows.length ? openRows.map(o => o.at).sort().pop() : null },
    record: G.record, last: G.last, waitingForResults: Object.values(led.open).filter(o => !(Date.parse(o.time) > now)).length });
  console.log(`nhl price: Kalshi ${M === null ? 'NOT readable (kept the last look)' : 'ok'}, ${S.saved} game(s) priced now, ${gaps.count} market(s) with 5+ points of value, ${G.graded} day(s) graded now, record ${G.record.days} days · ${((Date.now() - t0) / 1000).toFixed(0)} s`); }
export { openMarkets, resultsFor };
