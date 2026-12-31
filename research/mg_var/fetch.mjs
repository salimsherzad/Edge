// Data for the leader-gap order test (rules: scripts/mg_var_lib.mjs). Free public data, no key, read only.
//  1. OKX BTC-USDT 1-second candles of a finished UTC day (public history, about 290 pages a day) -> data/okx/DAY.json
//  2. Coinbase BTC-USD: every public trade of the day, kept as the last price of each second (about 2,000 pages a day) -> data/cb/DAY.json
//  3. Kalshi: the day's settled KXBTC15M windows + every public trade around each gap moment (3 s before to 61 s after) -> data/ticks/
// Days: PAST=1 -> the past-test days; else from FRESH_FROM to yesterday (UTC) that are not in data/mg_var_ledger.json yet, oldest first,
// at most MAXDAYS (default 2) a run. A day whose files are not all there is tried again on the next run (test.mjs only counts complete days). About 8 minutes a day.
import fs from 'node:fs';
import { PAST_DAYS, FRESH_FROM, fires, needRanges } from '../../scripts/mg_var_lib.mjs'; import { DIR, dayAdd, prices, secOfDay } from './load.mjs';
const LED = new URL('../../data/mg_var_ledger.json', import.meta.url), API = 'https://api.elections.kalshi.com/trade-api/v2', CB = 'https://api.coinbase.com/api/v3/brokerage/market/products/BTC-USD/ticker';
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function gj(u, tries = 7) { for (let a = 0; a < tries; a++) { try { const r = await fetch(u, { signal: AbortSignal.timeout(20000), headers: { 'User-Agent': 'edge-desk-research' } }); if (r.ok) return await r.json(); if (r.status === 429) await sleep(700 * (a + 1)); } catch (e) { } await sleep(300 * (a + 1)); } return null; }
for (const d of ['okx', 'cb', 'ticks/tr']) fs.mkdirSync(`${DIR}/${d}`, { recursive: true });
const led = fs.existsSync(LED) ? JSON.parse(fs.readFileSync(LED, 'utf8')) : { days: {} }, yest = dayAdd(new Date().toISOString().slice(0, 10), -1), want = [];
for (let d = FRESH_FROM; d <= yest; d = dayAdd(d, 1)) if (!led.days[d]) want.push(d);
const todo = process.env.PAST === '1' ? PAST_DAYS : (process.env.DAYS ? process.env.DAYS.split(',') : want).slice(0, +(process.env.MAXDAYS || 2)); console.log('days to fetch:', todo.join(' ') || 'none');

// OKX BTC-USDT 1-second candles (public history, 300 a page, newest first): the close of every second = the leader the live lab reads.
async function okx(day) { const f = `${DIR}/okx/${day}.json`; if (fs.existsSync(f)) return true; const T0 = Date.parse(day + 'T00:00:00Z'), S = new Map(), tops = []; for (let t = T0 + 300e3; t <= T0 + 864e5; t += 300e3) tops.push(t);
  let i = 0, ok = true, g = Date.now();
  const worker = async () => { for (;;) { const top = tops[i++]; if (top == null || !ok) return; const w = Math.max(0, g - Date.now()); g = Math.max(g, Date.now()) + 130; if (w) await sleep(w);
      const j = await gj(`https://www.okx.com/api/v5/market/history-candles?instId=BTC-USDT&bar=1s&after=${top}&limit=300`, 10); if (!j || j.code !== '0' || !Array.isArray(j.data)) { ok = false; return; }
      for (const c of j.data) { const s = Math.round((+c[0] - T0) / 1000); if (s >= 0 && s < 86400 && +c[4] > 0) S.set(s, +c[4]); } } };
  await Promise.all(Array.from({ length: 4 }, worker)); if (!ok || S.size < 80000) { console.error('OKX 1-second prices', day, 'not complete:', S.size); return false; }
  fs.writeFileSync(f, JSON.stringify({ ok: 1, day, s: [...S].sort((x, y) => x[0] - y[0]) })); console.log('okx', day, S.size, 'seconds'); return true; }

// Coinbase public market-trades list: the newest 1,000 trades inside a time range. The day is read in 60-second pieces; a piece with
// 1,000+ trades is read again from its oldest trade back until it is whole. Kept: the last trade (highest id) of every second.
const PACE0 = +(process.env.CBMS || 90); let gate = Date.now(), pace = PACE0; // ms between requests in all; slows down when Coinbase says "too many"
async function cbPage(s, e) { for (let a = 0; a < 10; a++) { const w = Math.max(0, gate - Date.now()); gate = Math.max(gate, Date.now()) + pace; if (w) await sleep(w);
    try { const r = await fetch(`${CB}?limit=1000&start=${s}&end=${e}`, { signal: AbortSignal.timeout(20000), headers: { 'User-Agent': 'edge-desk-research' } }); if (r.ok) { const j = await r.json(); if (Array.isArray(j.trades)) { pace = Math.max(PACE0, pace * 0.98); return j.trades; } }
      if (r.status === 429) { pace = Math.min(400, pace * 1.3); await sleep(1000 * (a + 1)); } } catch (e) { } await sleep(300 * (a + 1)); } return null; }
async function coinbase(day) { const f = `${DIR}/cb/${day}.json`; if (fs.existsSync(f)) return true;
  const T0 = Date.parse(day + 'T00:00:00Z') / 1000, S = new Map(), STEP = 60, starts = []; for (let s = T0 - STEP; s < T0 + 86400; s += STEP) starts.push(s); // one piece before midnight = the price the day starts with
  let first = null, firstId = 0, ok = true, i = 0, done = 0, trades = 0, pages = 0;
  const worker = async () => { for (;;) { const s0 = starts[i++]; if (s0 == null || !ok) return; let e = s0 + STEP;
      for (let p = 0; p < 400; p++) { const tr = await cbPage(s0, e); pages++; if (!tr) { ok = false; return; } let oldest = Infinity;
        for (const x of tr) { const t = Date.parse(x.time) / 1000, id = +x.trade_id, s = Math.floor(t - T0); if (t < oldest) oldest = t; if (s < 0) { if (id > firstId) { firstId = id; first = +x.price; } continue; } if (s >= 86400) continue; trades++; const c = S.get(s); if (!c || id > c[0]) S.set(s, [id, +x.price]); }
        if (tr.length < 1000) break; const ne = Math.floor(oldest) + 1; e = ne < e ? ne : e - 1; if (e <= s0) break; }
      if (++done % 300 === 0) console.log('  coinbase', day, done, '/', starts.length, 'pieces,', pages, 'pages'); } };
  await Promise.all(Array.from({ length: +(process.env.CBPAR || 8) }, worker)); if (!ok) { console.error('Coinbase trades', day, 'not complete'); return false; }
  fs.writeFileSync(f, JSON.stringify({ ok: 1, day, pages, first, s: [...S].sort((x, y) => x[0] - y[0]).map(([s, c]) => [s, c[1]]) })); console.log('coinbase', day, pages, 'pages,', S.size, 'seconds with a trade'); return true; }

async function kalshi(day) { const P = prices(day); if (!P) return false; const mf = `${DIR}/ticks/markets_${day}.json`; let mk = fs.existsSync(mf) ? JSON.parse(fs.readFileSync(mf, 'utf8')) : null;
  if (!mk) { mk = []; const from = Date.parse(day + 'T00:00:00Z') / 1000; let c = '', ok = true;
    for (;;) { const j = await gj(`${API}/markets?series_ticker=KXBTC15M&status=settled&min_close_ts=${from + 1}&max_close_ts=${from + 86400}&limit=1000${c ? '&cursor=' + c : ''}`); if (!j) { ok = false; break; }
      for (const m of j.markets || []) mk.push({ t: m.ticker, o: Date.parse(m.open_time) / 1000, c: Date.parse(m.close_time) / 1000, res: m.result }); c = j.cursor; if (!c || !(j.markets || []).length) break; }
    mk = mk.filter(m => (m.res === 'yes' || m.res === 'no') && m.c - m.o === 900).sort((a, b) => a.c - b.c); if (!ok || mk.length < 80) { console.error('Kalshi window list', day, 'incomplete:', mk.length); return false; } // a full day has 96 windows
    fs.writeFileSync(mf, JSON.stringify(mk)); }
  let i = 0, done = 0;
  const worker = async () => { for (;;) { const m = mk[i++]; if (!m) return; const f = `${DIR}/ticks/tr/${m.t}.json`; if (fs.existsSync(f)) { done++; continue; }
      const S = new Map(); let ok = true;
      for (const [a, b] of needRanges(fires(P.lead, P.cb, secOfDay(m.o, day)))) { let c = '';
        for (let p = 0; p < 60 && ok; p++) { const j = await gj(`${API}/markets/trades?ticker=${m.t}&min_ts=${m.o + a}&max_ts=${m.o + b + 1}&limit=1000${c ? '&cursor=' + c : ''}`); if (!j) { ok = false; break; }
          for (const x of j.trades || []) { const s = Math.floor(Date.parse(x.created_time) / 1000 - m.o); if (s < a || s > b) continue; const sd = x.taker_side === 'yes' ? 1 : -1, k = s + '|' + sd + '|' + x.yes_price_dollars; S.set(k, (S.get(k) || 0) + +x.count_fp); }
          c = j.cursor; if (!c || !(j.trades || []).length) break; } }
      if (ok) { fs.writeFileSync(f, JSON.stringify([...S].map(([k, q]) => { const [s, sd, yp] = k.split('|'); return [+s, +sd, +yp, Math.round(q * 100) / 100]; }).sort((a, b) => a[0] - b[0]))); done++; } } };
  await Promise.all(Array.from({ length: +(process.env.PAR || 6) }, worker)); console.log('kalshi', day, 'windows', done, 'of', mk.length); return done === mk.length; }

let bad = 0;
for (const day of todo) { const ok = await okx(day) && await coinbase(day) && (process.env.NOKALSHI === '1' || await kalshi(day)); if (!ok) { bad++; console.error('day not complete:', day); } }
if (bad) { console.error(bad, 'day(s) not complete; tried again next run'); process.exit(1); }
