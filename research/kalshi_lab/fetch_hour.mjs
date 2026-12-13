// KALSHI LAB, 1-hour data (no keys; Kalshi public API). Run AFTER fetch.mjs (it needs the fresh Coinbase 1-min file).
// For every settled hour of KXBTCD ("BTC above $X at H:00", rungs $100 apart, each market opens at the start of its hour) it keeps ONE
// rung: the one nearest the BTC price when the hour started (the last Coinbase 1-min close before the hour = the app's 1-hour line).
// data/hmarkets.json  [{ t ticker, o open, c close, k strike, res yes/no, ev settle price, line }]
// data/hcandles.json  { ticker: [[end_ts, yes_ask_close, yes_bid_close], ...] }  (Kalshi 1-minute candles)
// Starts from the committed snapshot (data/h*.json.gz) and only fetches hours it does not have. Kalshi keeps about 2 months of these.
import fs from 'fs'; import zlib from 'zlib';
const D = new URL('./data/', import.meta.url).pathname, API = 'https://api.elections.kalshi.com/trade-api/v2';
const load = n => fs.existsSync(D + n) ? JSON.parse(fs.readFileSync(D + n)) : fs.existsSync(D + n + '.gz') ? JSON.parse(zlib.gunzipSync(fs.readFileSync(D + n + '.gz'))) : null;
const sleep = ms => new Promise(z => setTimeout(z, ms));
// null = the request failed (try again next run); a real empty answer comes back as an object
async function get(url) { for (let a = 0; a < 4; a++) { try { const r = await fetch(url, { signal: AbortSignal.timeout(20000) }); if (r.ok) return await r.json(); if (r.status === 404 || r.status === 400) return {}; if (process.env.HDEBUG) console.log(r.status, url.slice(40, 120)); } catch (e) { if (process.env.HDEBUG) console.log(e.message); } await sleep(1500 * (a + 1)); } return null; }
const B = load('btc1m.json'); if (!B) { console.log('no btc1m.json: run fetch.mjs first'); process.exit(1); }
const bc = new Map(B.map(b => [b[0], b[4]]));
const M = load('hmarkets.json') || [], C = load('hcandles.json') || {}, EMPTY = new Set(load('hempty.json') || []);
const have = new Set(M.map(m => Date.parse(m.c) / 1000));
const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const evTicker = closeSec => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: '2-digit', month: 'numeric', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(closeSec * 1000)).map(x => [x.type, x.value])); return `KXBTCD-${p.year}${MON[+p.month - 1]}${p.day}${p.hour}`; };
const DAYS = +process.env.HDAYS || 75, now = Math.floor(Date.now() / 1000), end = Math.floor((now - 1800) / 3600) * 3600, start = Math.max(end - DAYS * 86400, B[0][0] + 6 * 3600);
let added = 0, fail = 0, none = 0; const t0 = Date.now(), LIMIT = (+process.env.HMINUTES || 20) * 60000, late = () => Date.now() - t0 > LIMIT;
const save = () => { M.sort((a, b) => Date.parse(a.c) - Date.parse(b.c)); fs.writeFileSync(D + 'hmarkets.json', JSON.stringify(M)); fs.writeFileSync(D + 'hcandles.json', JSON.stringify(C)); fs.writeFileSync(D + 'hempty.json', JSON.stringify([...EMPTY].sort())); };
const keep = (m, c, line) => { M.push({ t: m.ticker, o: m.open_time, c: m.close_time, k: m.floor_strike, res: m.result, ev: +m.expiration_value, line }); have.add(c); added++; };
const ok = (m, c) => m.floor_strike != null && (m.result === 'yes' || m.result === 'no') && Date.parse(m.close_time) / 1000 === c;
// fast way: rungs sit on ...99.99 every $100, so the nearest rung's ticker is known; ask for 20 hours' tickers in one small request
const want = []; for (let c = end; c >= start; c -= 3600) { if (have.has(c) || EMPTY.has(c)) continue; const line = bc.get(c - 3660); if (line == null) continue; want.push({ c, line, t: `${evTicker(c)}-T${(Math.round((line + 0.01) / 100) * 100 - 0.01).toFixed(2)}` }); }
const slow = [];
for (let i = 0; i < want.length; i += 20) { if (late()) break; const g = want.slice(i, i + 20), j = await get(`${API}/markets?tickers=${g.map(x => x.t).join(',')}&limit=100`); await sleep(350);
  if (!j) { fail++; continue; } const by = new Map((j.markets || []).map(m => [m.ticker, m]));
  for (const x of g) { const m = by.get(x.t); if (m && ok(m, x.c)) keep(m, x.c, x.line); else if (!m) slow.push(x); } }
// slow way for hours the guess missed (other rung spacing, or no market that hour): read the whole hour's ladder, about 1 request a second
console.log('fast way found', added, 'of', want.length, '| to look up the slow way', slow.length); save();
let nS = 0; for (const x of slow) { if (late()) { console.log('time limit: the rest next run'); break; } if (++nS % 100 === 0) { console.log('slow', nS, 'of', slow.length); save(); }
  const j = await get(`${API}/markets?event_ticker=${evTicker(x.c)}&limit=1000`); await sleep(1100);
  if (!j) { fail++; if (fail > 25) break; continue; }
  const ms = (j.markets || []).filter(m => ok(m, x.c));
  if (!ms.length) { none++; if (x.c < now - 3 * 86400) EMPTY.add(x.c); continue; } // no hourly market that hour (or not settled yet)
  ms.sort((a, b) => Math.abs(a.floor_strike - x.line) - Math.abs(b.floor_strike - x.line)); keep(ms[0], x.c, x.line); }
M.sort((a, b) => Date.parse(a.c) - Date.parse(b.c));
// candles, 8 hours' markets a request
const todo = M.filter(m => !C[m.t]);
save(); console.log('candles to fetch', todo.length);
const row = c => [c.end_period_ts, +c.yes_ask.close_dollars || null, +c.yes_bid.close_dollars || null], cs = x => Date.parse(x.c) / 1000;
// only the market's last hour is asked for (the 5 PM rung is a daily market that opens much earlier)
for (let i = 0; i < todo.length; i += 8) { if (Date.now() - t0 > LIMIT * 1.5) break; if (i % 400 === 0 && i) save(); const g = todo.slice(i, i + 8), s = Math.min(...g.map(cs)) - 3600, e = Math.max(...g.map(cs));
  if ((e - s) / 60 * g.length > 9000) { for (const x of g) { const j = await get(`${API}/markets/candlesticks?market_tickers=${x.t}&start_ts=${cs(x) - 3600}&end_ts=${cs(x)}&period_interval=1`); for (const mk of (j && j.markets) || []) C[mk.market_ticker || mk.ticker] = (mk.candlesticks || []).map(row); await sleep(200); } continue; }
  const j = await get(`${API}/markets/candlesticks?market_tickers=${g.map(x => x.t).join(',')}&start_ts=${s}&end_ts=${e}&period_interval=1`); if (!j) continue;
  for (const mk of j.markets || []) C[mk.market_ticker || mk.ticker] = (mk.candlesticks || []).map(row).filter(c => c[0] > cs(g.find(x => x.t === (mk.market_ticker || mk.ticker)) || g[0]) - 3600 - 1);
  await sleep(200); }
save();
console.log('hours', M.length, M[0]?.c, '->', M.at(-1)?.c, '| new', added, '| no market', none, '| failed', fail, '| candles', Object.keys(C).length);
