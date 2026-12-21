// KALSHI 15-MINUTE BOARD (v12.87, Dec 21, Salim: "which coins follow Bitcoin, which are opposite, which are individual; add gold, silver,
// USD / euro, Brent and WTI oil too; real time, UP or DOWN with the percentage for every 15 minutes, in three sections").
// Two parts, both read-only (no orders, no keys):
//  1. LIVE (createBoard, on the always-on server): the open 15-min market of each Kalshi series below (crypto, commodities, FX, Treasuries), its target and Kalshi's
//     live price (YES = UP). The phone cannot read Kalshi (403 for web pages), so server/run.mjs publishes this inside
//     data/kalshi_flow.json ('board') on the 'live' branch, the file the app already reads.
//  2. GROUPS (run as a script, nightly in learn.yml -> data/kalshi15_groups.json): from Kalshi's own settled results of the last ~2 months,
//     how often each market finished its 15 minutes on the SAME side (UP / DOWN) as Bitcoin's market.
// RULE FIXED BEFORE THE APP SHOWED ANYTHING: WITH Bitcoin = same side in 65%+ of windows in BOTH halves of the history; OPPOSITE = 35% or
// less in both halves; everything else = ON ITS OWN (50% is a coin flip). Re-measured every night, so a market changes group by itself.
// This says how markets move TOGETHER in the same 15 minutes. It is not a prediction: Kalshi's price already knows it.
const API = 'https://api.elections.kalshi.com/trade-api/v2';
const sleep = ms => new Promise(r => setTimeout(r, ms));
export const LIST = [
  { k: 'BTC', s: 'KXBTC15M', name: 'Bitcoin', cat: 'crypto' }, { k: 'ETH', s: 'KXETH15M', name: 'Ethereum', cat: 'crypto' }, { k: 'SOL', s: 'KXSOL15M', name: 'Solana', cat: 'crypto' },
  { k: 'XRP', s: 'KXXRP15M', name: 'XRP', cat: 'crypto' }, { k: 'DOGE', s: 'KXDOGE15M', name: 'Dogecoin', cat: 'crypto' }, { k: 'BNB', s: 'KXBNB15M', name: 'BNB', cat: 'crypto' },
  { k: 'HYPE', s: 'KXHYPE15M', name: 'Hyperliquid', cat: 'crypto' }, { k: 'ZEC', s: 'KXZEC15M', name: 'Zcash', cat: 'crypto' },
  { k: 'GOLD', s: 'KXGOLD15M', name: 'Gold', cat: 'commodities' }, { k: 'SILVER', s: 'KXSILVER15M', name: 'Silver', cat: 'commodities' }, { k: 'WTI', s: 'KXWTI15M', name: 'WTI oil (US)', cat: 'commodities' },
  { k: 'BRENT', s: 'KXBRENT15M', name: 'Brent oil', cat: 'commodities' }, { k: 'COPPER', s: 'KXCOPPER15M', name: 'Copper', cat: 'commodities' }, { k: 'NATGAS', s: 'KXNATGAS15M', name: 'Natural gas', cat: 'commodities' },
  { k: 'PLATINUM', s: 'KXPLATINUM15M', name: 'Platinum', cat: 'commodities' }, { k: 'PALLADIUM', s: 'KXPALLADIUM15M', name: 'Palladium', cat: 'commodities' },
  { k: 'EURUSD', s: 'KXEURUSD15M', name: 'Euro vs US dollar', cat: 'fx' }, { k: 'GBPUSD', s: 'KXGBPUSD15M', name: 'British pound vs US dollar', cat: 'fx' }, { k: 'USDJPY', s: 'KXUSDJPY15M', name: 'US dollar vs Japanese yen', cat: 'fx' },
  { k: 'AUDUSD', s: 'KXAUDUSD15M', name: 'Australian dollar vs US dollar', cat: 'fx' }, { k: 'USDCAD', s: 'KXUSDCAD15M', name: 'US dollar vs Canadian dollar', cat: 'fx' },
  { k: 'US2Y', s: 'KX2YRRATE15M', name: '2-year Treasury rate', cat: 'treasuries' }, { k: 'US5Y', s: 'KX5YRRATE15M', name: '5-year Treasury rate', cat: 'treasuries' },
  { k: 'US10Y', s: 'KX10YRRATE15M', name: '10-year Treasury rate', cat: 'treasuries' }, { k: 'US30Y', s: 'KX30YRRATE15M', name: '30-year Treasury rate', cat: 'treasuries' } ];
export const WITH = 0.65, OPP = 0.35, MIN_N = 500;
// Kalshi's chance of UP in percent from one market row: middle of the best YES bid and ask when both are there and close, else the last trade
export function upPct(m) { const b = parseFloat(m.yes_bid_dollars), a = parseFloat(m.yes_ask_dollars), l = parseFloat(m.last_price_dollars);
  if (a > 0 && b >= 0 && a >= b && a - b <= 0.15) return Math.round((a + b) / 2 * 100); if (l > 0 && l < 1) return Math.round(l * 100); return null; }
// rows = [{ c: close time, r: 'yes' | 'no' }] of one market and of Bitcoin -> how often the same side, whole / halves / last week / big Bitcoin moves
export function sameStats(btc, rows) { const B = new Map(btc.filter(m => m.r === 'yes' || m.r === 'no').map(m => [m.c, m]));
  const R = rows.filter(m => (m.r === 'yes' || m.r === 'no') && B.has(m.c)).sort((x, y) => x.c < y.c ? -1 : 1), n = R.length; if (!n) return { n: 0 };
  const same = R.map(m => m.r === B.get(m.c).r ? 1 : 0), sh = a => a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length * 1000) / 1000 : null, h = Math.floor(n / 2);
  const mv = R.map((m, i) => { const b = B.get(m.c); return [b.k > 0 && b.v > 0 ? Math.abs(b.v / b.k - 1) : 0, same[i]]; }).sort((x, y) => y[0] - x[0]).slice(0, Math.floor(n / 4)).map(x => x[1]);
  return { n, same: sh(same), half: [sh(same.slice(0, h)), sh(same.slice(h))], week: sh(same.slice(-672)), big: sh(mv), up: sh(R.map(m => m.r === 'yes' ? 1 : 0)), from: R[0].c.slice(0, 10), to: R.at(-1).c.slice(0, 10) }; }
export function groupOf(st) { if (!st || !(st.n >= MIN_N) || st.half.some(v => v == null)) return 'unknown';
  if (st.half.every(v => v >= WITH)) return 'with'; if (st.half.every(v => v <= OPP)) return 'opposite'; return 'own'; }

// ---- live board (server) ----
// Kalshi names every 15-min market SERIES-YYMMMDDHHMM-MM by its closing time in New York (KXBTC15M-26DEC210330-30 closes 3:30 AM), so the
// board needs no search: ONE request every tick with all the names of the window that is open now. (v12.87 first searched each series by
// itself, 25 requests per window; on the server Kalshi refused most of them and only Bitcoin showed. Fixed the same day.)
export function windowTag(nowMs) { const close = Math.floor(nowMs / 900e3) * 900e3 + 900e3;
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: '2-digit', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(close)).map(x => [x.type, x.value]));
  return { close: close / 1000, tag: p.year + p.month.toUpperCase() + p.day + p.hour + p.minute + '-' + p.minute }; }
export function createBoard(opt = {}) {
  const get = opt.get || (async u => { for (let a = 0; a < 2; a++) { try { const r = await fetch(u, { signal: AbortSignal.timeout(8000) }); if (r.ok) return await r.json(); if (r.status === 404) return null; } catch (e) { } await sleep(1500); } return null; });
  let M = new Map(), win = 0, dirty = false, at = 0;
  async function tick(nowMs = Date.now()) { const now = nowMs / 1000, W = windowTag(nowMs); if (W.close !== win) { win = W.close; M = new Map(); dirty = true; }
    const j = await get(`${API}/markets?limit=100&tickers=${LIST.map(x => x.s + '-' + W.tag).join(',')}`); if (!j) return;
    for (const y of j.markets || []) { const x = LIST.find(z => y.ticker === z.s + '-' + W.tag); if (!x || y.floor_strike == null || !(Date.parse(y.close_time) / 1000 > now)) continue;
      const u = upPct(y), m = M.get(x.k); if (!m) { M.set(x.k, { k: x.k, up: u, strike: +y.floor_strike, close: Math.round(Date.parse(y.close_time) / 1000) }); dirty = true; } else if (u != null && u !== m.up) { m.up = u; dirty = true; } }
    at = Math.round(now); }
  return { tick, get dirty() { return dirty; }, clean() { dirty = false; },
    state() { return { t: at, rows: LIST.map(x => M.get(x.k)).filter(Boolean).map(m => ({ k: m.k, up: m.up, strike: m.strike, close: m.close })) }; } }; }

// ---- groups (script) ----
async function settled(series, days) { const since = Math.floor(Date.now() / 1000) - days * 86400; let cur = '', all = [];
  for (let p = 0; p < 15; p++) { let j = null; for (let a = 0; a < 6 && !j; a++) { try { const r = await fetch(`${API}/markets?series_ticker=${series}&status=settled&min_close_ts=${since}&limit=1000${cur ? '&cursor=' + cur : ''}`, { signal: AbortSignal.timeout(30000) }); if (r.ok) j = await r.json(); else await sleep(2500 * (a + 1)); } catch (e) { await sleep(2500 * (a + 1)); } }
    if (!j) break; all.push(...(j.markets || []).map(m => ({ c: m.close_time, r: m.result, k: +m.floor_strike, v: +m.expiration_value }))); cur = j.cursor; if (!cur || !(j.markets || []).length) break; await sleep(350); }
  return all; }
const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop());
if (isMain) { const fs = await import('node:fs'), DAYS = +(process.argv[2] || 70), out = new URL('../data/kalshi15_groups.json', import.meta.url);
  const btc = await settled('KXBTC15M', DAYS); if (btc.length < MIN_N) { console.log('too little Bitcoin history from Kalshi (' + btc.length + '): keeping the old file'); process.exit(0); }
  let old = null; try { old = JSON.parse(fs.readFileSync(out, 'utf8')); } catch (e) { }
  const rows = []; for (const x of LIST) { if (x.k === 'BTC') continue; const R = await settled(x.s, DAYS), st = sameStats(btc, R), was = old && (old.rows || []).find(r => r.k === x.k);
    if (!(st.n >= MIN_N) && was) { rows.push({ ...was, stale: true }); console.log(x.k, 'no fresh history: kept the old row'); continue; }
    const g = groupOf(st); rows.push({ k: x.k, name: x.name, cat: x.cat, group: g, ...st, changed: was && was.group !== g ? { from: was.group, at: new Date().toISOString().slice(0, 10) } : (was && was.changed) || null });
    console.log(x.k.padEnd(7), g.padEnd(9), `same ${st.same} halves ${st.half} last week ${st.week} big BTC moves ${st.big} (${st.n} windows)`); }
  const J = { updated: new Date().toISOString(), days: DAYS, btcWindows: btc.length, rule: { with: WITH, opposite: OPP, minWindows: MIN_N, text: 'WITH Bitcoin = same side in 65%+ of 15-minute windows in both halves of the history; OPPOSITE = 35% or less in both halves; else ON ITS OWN' },
    list: LIST.map(x => ({ k: x.k, name: x.name, cat: x.cat })), rows, source: 'Kalshi settled results of each 15-minute market' };
  fs.writeFileSync(out, JSON.stringify(J, null, 1) + '\n'); console.log('with', rows.filter(r => r.group === 'with').map(r => r.k).join(' '), '| opposite', rows.filter(r => r.group === 'opposite').map(r => r.k).join(' ') || '-', '| own', rows.filter(r => r.group === 'own').map(r => r.k).join(' ')); }
