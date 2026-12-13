// Fetch every public trade of settled KXBTC15M windows (Kalshi public API, no keys) for the resting-order test (maker_test.mjs).
// Saved per window as rows [second into the window, taker side (1 = bought YES, -1 = bought NO), YES price, contracts], summed per second+side+price.
// Env: BLOCKS=2026-12-11,2026-12-12 (days, UTC), STRIDE=3 (every 3rd window), PAR=6, OUT=dir. About 40,000 trades a window, so it is slow.
import fs from 'node:fs';
const API = 'https://api.elections.kalshi.com/trade-api/v2', sleep = ms => new Promise(r => setTimeout(r, ms));
async function gj(u) { for (let a = 0; a < 7; a++) { try { const r = await fetch(u, { signal: AbortSignal.timeout(20000) }); if (r.ok) return await r.json(); if (r.status === 429) await sleep(1500 * (a + 1)); } catch (e) { } await sleep(400 * (a + 1)); } return null; }
const BLOCKS = (process.env.BLOCKS || '').split(',').filter(Boolean), STRIDE = +(process.env.STRIDE || 3), OUT = process.env.OUT || new URL('./data/ticks', import.meta.url).pathname;
if (!BLOCKS.length) { console.log('set BLOCKS=YYYY-MM-DD,...'); process.exit(1); }
fs.mkdirSync(OUT + '/tr', { recursive: true }); let mk = [];
if (fs.existsSync(OUT + '/markets.json')) mk = JSON.parse(fs.readFileSync(OUT + '/markets.json'));
else { for (const d of BLOCKS) { const from = Date.parse(d + 'T00:00:00Z') / 1000; let c = '';
    for (;;) { const j = await gj(`${API}/markets?series_ticker=KXBTC15M&status=settled&min_close_ts=${from + 1}&max_close_ts=${from + 86400}&limit=1000${c ? '&cursor=' + c : ''}`); if (!j) break;
      for (const m of j.markets || []) mk.push({ t: m.ticker, o: Date.parse(m.open_time) / 1000, c: Date.parse(m.close_time) / 1000, res: m.result }); c = j.cursor; if (!c || !(j.markets || []).length) break; } }
  mk = mk.filter(m => m.res === 'yes' || m.res === 'no').sort((a, b) => a.c - b.c).filter((m, i) => i % STRIDE === 0); fs.writeFileSync(OUT + '/markets.json', JSON.stringify(mk)); }
console.log('windows', mk.length);
let i = 0, done = 0;
async function worker() { for (;;) { const m = mk[i++]; if (!m) return; const f = `${OUT}/tr/${m.t}.json`; if (fs.existsSync(f)) { done++; continue; }
    const S = new Map(); let c = '', ok = true, n = 0;
    for (let p = 0; p < 120; p++) { const j = await gj(`${API}/markets/trades?ticker=${m.t}&min_ts=${m.o + 50}&max_ts=${m.o + 850}&limit=1000${c ? '&cursor=' + c : ''}`); if (!j) { ok = false; break; }
      for (const x of j.trades || []) { const s = Math.floor(Date.parse(x.created_time) / 1000 - m.o), sd = x.taker_side === 'yes' ? 1 : -1, k = s + '|' + sd + '|' + x.yes_price_dollars; S.set(k, (S.get(k) || 0) + +x.count_fp); n++; }
      c = j.cursor; if (!c || !(j.trades || []).length) break; }
    if (ok) fs.writeFileSync(f, JSON.stringify([...S].map(([k, q]) => { const [s, sd, yp] = k.split('|'); return [+s, +sd, +yp, Math.round(q * 100) / 100]; }).sort((a, b) => a[0] - b[0])));
    done++; if (done % 20 === 0) console.log(done, '/', mk.length, n); } }
await Promise.all(Array.from({ length: +(process.env.PAR || 6) }, worker)); console.log('done', done);
