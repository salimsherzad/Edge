// Nightly data for the spot-flow test (rules: scripts/spot_flow_lib.mjs). Free public data, no key, read only.
//  - Binance BTCUSDT 1-second candles of a finished UTC day (public data files, data.binance.vision) -> data/bn/BTCUSDT-1s-DAY.csv
//  - every public Kalshi trade of every 4th KXBTC15M window of that day (pickWindows: the quarter-hour rotates by day) (same row format as research/kalshi_lead/fetch_ticks.mjs) -> data/ticks/
// Days: from FRESH_FROM to yesterday (UTC) that are not in data/spot_flow_ledger.json yet, oldest first, at most MAXDAYS (default 2) a run.
// A day whose files are not all there is simply tried again the next night (test.mjs only counts complete days). Saved under research/spot_flow/data (not committed).
import fs from 'node:fs'; import { execFileSync } from 'node:child_process'; import { FRESH_FROM, pickWindows } from '../../scripts/spot_flow_lib.mjs';
const DIR = process.env.DIR || new URL('./data', import.meta.url).pathname, LED = new URL('../../data/spot_flow_ledger.json', import.meta.url), API = 'https://api.elections.kalshi.com/trade-api/v2';
const sleep = ms => new Promise(r => setTimeout(r, ms)), dayAdd = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
async function gj(u) { for (let a = 0; a < 7; a++) { try { const r = await fetch(u, { signal: AbortSignal.timeout(20000) }); if (r.ok) return await r.json(); if (r.status === 429) await sleep(1500 * (a + 1)); } catch (e) { } await sleep(400 * (a + 1)); } return null; }
fs.mkdirSync(DIR + '/bn', { recursive: true }); fs.mkdirSync(DIR + '/ticks/tr', { recursive: true });
const led = fs.existsSync(LED) ? JSON.parse(fs.readFileSync(LED, 'utf8')) : { days: {} }, yest = dayAdd(new Date().toISOString().slice(0, 10), -1), want = [];
for (let d = FRESH_FROM; d <= yest; d = dayAdd(d, 1)) if (!led.days[d]) want.push(d);
const todo = (process.env.DAYS ? process.env.DAYS.split(',') : want).slice(0, +(process.env.MAXDAYS || 2)); console.log('days to fetch:', todo.join(' ') || 'none');
async function binance(day) { const f = `${DIR}/bn/BTCUSDT-1s-${day}.csv`; if (fs.existsSync(f) && fs.statSync(f).size > 1e6) return true;
  const z = `${DIR}/bn/${day}.zip`; try { const r = await fetch(`https://data.binance.vision/data/spot/daily/klines/BTCUSDT/1s/BTCUSDT-1s-${day}.zip`, { signal: AbortSignal.timeout(120000) }); if (!r.ok) { console.error('Binance file', day, 'answer', r.status); return false; }
    fs.writeFileSync(z, Buffer.from(await r.arrayBuffer())); fs.writeFileSync(f, execFileSync('unzip', ['-p', z], { maxBuffer: 3e8 })); fs.unlinkSync(z); return fs.statSync(f).size > 1e6; } catch (e) { console.error('Binance file', day, String(e.message || e).slice(0, 120)); return false; } }
let bad = 0;
for (const day of todo) { if (!(await binance(dayAdd(day, -1))) || !(await binance(day))) { bad++; continue; }
  const mf = `${DIR}/ticks/markets_${day}.json`; let mk = fs.existsSync(mf) ? JSON.parse(fs.readFileSync(mf, 'utf8')) : null;
  if (!mk) { mk = []; const from = Date.parse(day + 'T00:00:00Z') / 1000; let c = '', ok = true;
    for (;;) { const j = await gj(`${API}/markets?series_ticker=KXBTC15M&status=settled&min_close_ts=${from + 1}&max_close_ts=${from + 86400}&limit=1000${c ? '&cursor=' + c : ''}`); if (!j) { ok = false; break; }
      for (const m of j.markets || []) mk.push({ t: m.ticker, o: Date.parse(m.open_time) / 1000, c: Date.parse(m.close_time) / 1000, res: m.result }); c = j.cursor; if (!c || !(j.markets || []).length) break; }
    mk = mk.filter(m => m.res === 'yes' || m.res === 'no').sort((a, b) => a.c - b.c); if (!ok || mk.length < 80) { console.error('Kalshi window list', day, 'incomplete:', mk.length); bad++; continue; } // a full day has 96 windows
    mk = pickWindows(mk, day); fs.writeFileSync(mf, JSON.stringify(mk)); }
  let i = 0, done = 0;
  const worker = async () => { for (;;) { const m = mk[i++]; if (!m) return; const f = `${DIR}/ticks/tr/${m.t}.json`; if (fs.existsSync(f)) { done++; continue; }
      const S = new Map(); let c = '', ok = true;
      for (let p = 0; p < 120; p++) { const j = await gj(`${API}/markets/trades?ticker=${m.t}&min_ts=${m.o + 50}&max_ts=${m.o + 850}&limit=1000${c ? '&cursor=' + c : ''}`); if (!j) { ok = false; break; }
        for (const x of j.trades || []) { const s = Math.floor(Date.parse(x.created_time) / 1000 - m.o), sd = x.taker_side === 'yes' ? 1 : -1, k = s + '|' + sd + '|' + x.yes_price_dollars; S.set(k, (S.get(k) || 0) + +x.count_fp); }
        c = j.cursor; if (!c || !(j.trades || []).length) break; }
      if (ok) { fs.writeFileSync(f, JSON.stringify([...S].map(([k, q]) => { const [s, sd, yp] = k.split('|'); return [+s, +sd, +yp, Math.round(q * 100) / 100]; }).sort((a, b) => a[0] - b[0]))); done++; } } };
  await Promise.all(Array.from({ length: +(process.env.PAR || 6) }, worker)); console.log(day, 'windows', done, 'of', mk.length); if (done < mk.length) bad++; }
if (bad) { console.error(bad, 'day(s) not complete; tried again next run'); process.exit(1); }
