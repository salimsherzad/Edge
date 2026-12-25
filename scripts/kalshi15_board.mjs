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
import { ownUp, ownUp2, useOf, maybeSwitch, volOf, confidence, HORIZONS, newRec, addRec } from './kalshi15_own.mjs';
const API = 'https://api.elections.kalshi.com/trade-api/v2';
const sleep = ms => new Promise(r => setTimeout(r, ms));
export const LIST = [
  { k: 'BTC', s: 'KXBTC15M', name: 'Bitcoin', cat: 'crypto' }, { k: 'ETH', s: 'KXETH15M', name: 'Ethereum', cat: 'crypto' }, { k: 'SOL', s: 'KXSOL15M', name: 'Solana', cat: 'crypto' },
  { k: 'XRP', s: 'KXXRP15M', name: 'XRP', cat: 'crypto' }, { k: 'DOGE', s: 'KXDOGE15M', name: 'Dogecoin', cat: 'crypto' }, { k: 'BNB', s: 'KXBNB15M', name: 'BNB', cat: 'crypto' },
  { k: 'HYPE', s: 'KXHYPE15M', name: 'Hyperliquid', cat: 'crypto' }, { k: 'ZEC', s: 'KXZEC15M', name: 'Zcash', cat: 'crypto' }, { k: 'NEAR', s: 'KXNEAR15M', name: 'NEAR', cat: 'crypto' },
  { k: 'GOLD', s: 'KXGOLD15M', name: 'Gold', cat: 'commodities' }, { k: 'SILVER', s: 'KXSILVER15M', name: 'Silver', cat: 'commodities' }, { k: 'WTI', s: 'KXWTI15M', name: 'WTI oil (US)', cat: 'commodities' },
  { k: 'BRENT', s: 'KXBRENT15M', name: 'Brent oil', cat: 'commodities' }, { k: 'COPPER', s: 'KXCOPPER15M', name: 'Copper', cat: 'commodities' }, { k: 'NATGAS', s: 'KXNATGAS15M', name: 'Natural gas', cat: 'commodities' },
  { k: 'PLATINUM', s: 'KXPLATINUM15M', name: 'Platinum', cat: 'commodities' }, { k: 'PALLADIUM', s: 'KXPALLADIUM15M', name: 'Palladium', cat: 'commodities' },
  { k: 'EURUSD', s: 'KXEURUSD15M', name: 'Euro vs US dollar', cat: 'fx' }, { k: 'GBPUSD', s: 'KXGBPUSD15M', name: 'British pound vs US dollar', cat: 'fx' }, { k: 'USDJPY', s: 'KXUSDJPY15M', name: 'US dollar vs Japanese yen', cat: 'fx' },
  { k: 'AUDUSD', s: 'KXAUDUSD15M', name: 'Australian dollar vs US dollar', cat: 'fx' }, { k: 'USDCAD', s: 'KXUSDCAD15M', name: 'US dollar vs Canadian dollar', cat: 'fx' }, { k: 'USDMXN', s: 'KXUSDMXN15M', name: 'US dollar vs Mexican peso', cat: 'fx' },
  { k: 'US2Y', s: 'KX2YRRATE15M', name: '2-year Treasury rate', cat: 'treasuries' }, { k: 'US5Y', s: 'KX5YRRATE15M', name: '5-year Treasury rate', cat: 'treasuries' },
  { k: 'US10Y', s: 'KX10YRRATE15M', name: '10-year Treasury rate', cat: 'treasuries' }, { k: 'US30Y', s: 'KX30YRRATE15M', name: '30-year Treasury rate', cat: 'treasuries' } ];
export const WITH = 0.65, OPP = 0.35, MIN_N = 500;
// v12.88: the MAIN market of each category (Salim: "under the main coin write the ones that follow it, the others on the other side")
export const MAIN = { crypto: 'BTC', commodities: 'GOLD', fx: 'EURUSD', treasuries: 'US10Y' };
// NEXT ROUND (v12.88): Kalshi gives the next 15-min market no price until this one ends, so the app's "next 15 minutes" number is our own
// estimate from history: how often a market finished UP right after an UP round and right after a DOWN round (rows = [{ c, r }]).
export function nextStats(rows) { const R = rows.filter(m => m.r === 'yes' || m.r === 'no').sort((x, y) => x.c < y.c ? -1 : 1); let uu = 0, u = 0, du = 0, d = 0;
  for (let i = 1; i < R.length; i++) { if (Date.parse(R[i].c) - Date.parse(R[i - 1].c) !== 900e3) continue; const up = R[i].r === 'yes'; if (R[i - 1].r === 'yes') { u++; if (up) uu++; } else { d++; if (up) du++; } }
  const r3 = v => Math.round(v * 1000) / 1000; return { n: u + d, afterUp: u ? r3(uu / u) : null, afterDown: d ? r3(du / d) : null }; }
// our estimate of UP for the next round in percent: this round's live chance of UP weighs the two histories
export function nextUp(upNow, nx) { if (!nx || nx.afterUp == null || nx.afterDown == null) return null; const p = upNow == null ? 0.5 : upNow / 100; return Math.round((p * nx.afterUp + (1 - p) * nx.afterDown) * 100); }
// Kalshi's chance of UP in percent from one market row: middle of the best YES bid and ask when both are there and close, else the last trade
export function upPct(m) { const b = parseFloat(m.yes_bid_dollars), a = parseFloat(m.yes_ask_dollars), l = parseFloat(m.last_price_dollars);
  if (b > 0 && a < 1 && a >= b && a - b <= 0.15) return Math.round((a + b) / 2 * 100); if (l > 0 && l < 1) return Math.round(l * 100); // an empty side (bid 0 or ask 1.00, as in a round's first seconds) is not a price
  if (a > 0 && a <= 0.03 && !(b > 0)) return 1; if (b >= 0.97 && !(a < 1)) return 99; return null; }
// rows = [{ c: close time, r: 'yes' | 'no' }] of one market and of Bitcoin -> how often the same side, whole / halves / last week / big Bitcoin moves
export function sameStats(btc, rows) { const B = new Map(btc.filter(m => m.r === 'yes' || m.r === 'no').map(m => [m.c, m]));
  const R = rows.filter(m => (m.r === 'yes' || m.r === 'no') && B.has(m.c)).sort((x, y) => x.c < y.c ? -1 : 1), n = R.length; if (!n) return { n: 0 };
  const same = R.map(m => m.r === B.get(m.c).r ? 1 : 0), sh = a => a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length * 1000) / 1000 : null, h = Math.floor(n / 2);
  const mv = R.map((m, i) => { const b = B.get(m.c); return [b.k > 0 && b.v > 0 ? Math.abs(b.v / b.k - 1) : 0, same[i]]; }).sort((x, y) => y[0] - x[0]).slice(0, Math.floor(n / 4)).map(x => x[1]);
  return { n, same: sh(same), half: [sh(same.slice(0, h)), sh(same.slice(h))], week: sh(same.slice(-672)), big: sh(mv), up: sh(R.map(m => m.r === 'yes' ? 1 : 0)), from: R[0].c.slice(0, 10), to: R.at(-1).c.slice(0, 10) }; }
export function groupOf(st) { if (!st || !(st.n >= MIN_N) || st.half.some(v => v == null)) return 'unknown';
  if (st.half.every(v => v >= WITH)) return 'with'; if (st.half.every(v => v <= OPP)) return 'opposite'; return 'own'; }

// ---- live board (server) ----
// Kalshi names every 15-min market SERIES-YYMMMDDHHMM-XX by its closing time in New York (KXBTC15M-26DEC210330-30 closes 3:30 AM). XX is
// usually the minute but not always (the euro market ends in -30 in every round), so the board asks for all four endings of every market
// it has not found yet in this round, in ONE request, and then only for the names it found. No per-market search (v12.87 first searched
// each series by itself; on the server Kalshi refused most of those and only Bitcoin showed).
export function windowTag(nowMs) { const close = Math.floor(nowMs / 900e3) * 900e3 + 900e3;
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: '2-digit', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(close)).map(x => [x.type, x.value]));
  return { close: close / 1000, ev: p.year + p.month.toUpperCase() + p.day + p.hour + p.minute, tag: p.year + p.month.toUpperCase() + p.day + p.hour + p.minute + '-' + p.minute }; }
// OUR OWN READ (v12.88): for the coins (real 1-minute prices from Coinbase, free) the board also works out our own chance of UP from the real
// price, the target and the time left (scripts/kalshi15_own.mjs, tested in research/kalshi15_own), with a confidence from the confluences
// that agree (Kalshi's price, Bitcoin's side). It grades itself: our read and Kalshi's price are saved at 10 / 5 / 2 minutes left and
// checked against Kalshi's result ('rec'). Commodities, FX and Treasuries have no free live price here yet: they show Kalshi's price only.
export const OWN = LIST.filter(x => x.cat === 'crypto').map(x => x.k);
export function createBoard(opt = {}) {
  const get = opt.get || (async u => { for (let a = 0; a < 2; a++) { try { const r = await fetch(u, { signal: AbortSignal.timeout(8000) }); if (r.ok) return await r.json(); if (r.status === 404) return null; } catch (e) { } await sleep(1500); } return null; });
  // last ~60 one-minute closes of a coin, oldest first (the last one is the price now)
  // (the &t= keeps a cache from answering with minutes-old candles; candles older than 2 minutes are refused: no read is better than a stale one)
  const getPx = opt.getPx || (async k => { try { const r = await fetch(`https://api.exchange.coinbase.com/products/${k}-USD/candles?granularity=60&t=${Date.now()}`, { signal: AbortSignal.timeout(6000), headers: { 'user-agent': 'edge-robot', 'cache-control': 'no-cache' } }); if (!r.ok) return null; const j = await r.json(); if (!Array.isArray(j) || j.length < 30) return null;
      const c = j.slice(0, 62).sort((a, b) => a[0] - b[0]); if (Date.now() / 1000 - c.at(-1)[0] > 130) return null; return c.map(x => x[4]); } catch (e) { return null; } });
  let M = new Map(), win = 0, dirty = false, at = 0, lastWide = 0, lastPx = 0, pend = [], rec = (opt.prev && opt.prev.rec && opt.prev.rec.h) ? opt.prev.rec : newRec();
  // v12.90: a restart used to lose the snapshots taken so far in this round and the rounds still waiting for Kalshi's result, and published an
  // empty board for a few seconds. The snapshots now ride in the saved file ('sn') and come back after a restart; until Kalshi's first
  // answer the board keeps showing the last saved rows of the SAME round (never an older round).
  const boot = opt.prev && Array.isArray(opt.prev.rows) ? opt.prev : null, sn0 = opt.prev && opt.prev.sn && typeof opt.prev.sn === 'object' ? opt.prev.sn : null, t00 = (opt.now ? opt.now() : Date.now()) / 1000;
  if (sn0 && Array.isArray(sn0.pend)) pend = sn0.pend.filter(g => g && g.close > t00 - 1800 && Array.isArray(g.rows)).map(g => ({ close: g.close, rows: g.rows.filter(r => r && r.tk && r.snaps && !r.done).map(r => ({ tk: r.tk, snaps: r.snaps })) })).filter(g => g.rows.length).slice(-4);
  async function own(now) { if (now - lastPx < 14) return; lastPx = now; const ks = OWN.filter(k => M.has(k)); if (!ks.length) return;
    const P = await Promise.all(ks.map(k => getPx(k)));
    ks.forEach((k, i) => { const m = M.get(k), c = P[i]; if (!c || c.length < 30) return; const vol = volOf(c.slice(0, -1)), left = Math.max(0, (m.close - now) / 60), pc = p => p == null ? null : Math.min(99, Math.max(1, Math.round(p * 100))), a = pc(ownUp(c.at(-1), m.strike, vol, left)), b2 = pc(ownUp2(c.at(-1), m.strike, vol, left)); if (a == null) return; const v = useOf(rec) === 2 && b2 != null ? b2 : a; // v13.21: both formulas every time; the board shows the one in charge
      if (v !== m.own) dirty = true; m.own = v; m.ownA = a; m.ownB = b2; m.px = c.at(-1); });
    const b = M.get('BTC'), bs = b && b.own != null ? (b.own >= 50 ? 1 : -1) : null;
    for (const k of ks) { const m = M.get(k); if (m.own == null) continue; m.conf = confidence(m.own, { kalshi: m.up == null ? null : (m.up >= 50 ? 1 : -1), main: k === 'BTC' ? null : bs });
      const left = (m.close - now) / 60; for (const L of HORIZONS) if (left <= L && left > L - 1.5 && !(m.snaps ||= {})[L]) m.snaps[L] = { o: m.own, k: m.up, c: m.conf, ...(m.ownA != null && m.ownB != null ? { a: m.ownA, b: m.ownB } : {}) }; } }
  async function grade(now) { const g = pend.find(x => now > x.close + 90 && now - (x.tried || 0) > 60); if (!g) return; g.tried = now;
    const j = await get(`${API}/markets?limit=200&tickers=${g.rows.map(r => r.tk).join(',')}`);
    for (const y of (j && j.markets) || []) { const r = g.rows.find(z => z.tk === y.ticker); if (!r || r.done || (y.result !== 'yes' && y.result !== 'no')) continue; addRec(rec, r.snaps, y.result === 'yes' ? 1 : 0); r.done = 1; dirty = true; }
    if (maybeSwitch(rec, new Date(now * 1000).toISOString().slice(0, 10))) dirty = true; // v13.21: the last-minute formula takes over by itself once it has won on 2,000+ new rounds
    if (g.rows.every(r => r.done) || now > g.close + 1800) pend = pend.filter(x => x !== g); }
  async function tick(nowMs = Date.now()) { const now = nowMs / 1000, W = windowTag(nowMs);
    if (W.close !== win) { let old = [...M.values()].filter(m => m.snaps).map(m => ({ tk: m.tk, snaps: m.snaps })); if (!win && sn0 && sn0.win && sn0.win < W.close && sn0.win > now - 1800 && sn0.cur && !pend.some(g => g.close === sn0.win)) { old = Object.values(sn0.cur).filter(r => r && r.tk && r.snaps).map(r => ({ tk: r.tk, snaps: r.snaps })); if (old.length) pend.push({ close: sn0.win, rows: old }); old = []; } // restarted across a round's end: the saved round still gets graded
      if (old.length) pend.push({ close: win, rows: old }); pend = pend.slice(-4); win = W.close; M = new Map(); dirty = true; lastWide = 0; }
    const names = [...M.values()].map(m => m.tk), missing = LIST.filter(x => !M.has(x.k));
    if (missing.length && now - lastWide >= 30) { lastWide = now; for (const x of missing) for (const e of ['00', '15', '30', '45']) names.push(`${x.s}-${W.ev}-${e}`); } // not found yet: all four endings, at most every 30 s
    if (names.length) { const j = await get(`${API}/markets?limit=200&tickers=${names.join(',')}`);
      for (const y of (j && j.markets) || []) { const x = LIST.find(z => String(y.ticker).startsWith(z.s + '-' + W.ev + '-')); if (!x || y.floor_strike == null || Math.round(Date.parse(y.close_time) / 1000) !== W.close) continue;
        const u = upPct(y), m = M.get(x.k); if (!m) { const was = sn0 && sn0.win === W.close && sn0.cur && sn0.cur[x.k] && sn0.cur[x.k].tk === y.ticker ? sn0.cur[x.k].snaps : null; M.set(x.k, { k: x.k, tk: y.ticker, up: u, strike: +y.floor_strike, close: W.close, ...(was ? { snaps: { ...was } } : {}) }); dirty = true; } else if (u != null && u !== m.up) { m.up = u; dirty = true; } }
      if (j) at = Math.round(now); }
    try { await own(now); } catch (e) { } try { await grade(now); } catch (e) { } }
  const snOf = () => ({ win, cur: Object.fromEntries([...M.values()].filter(m => m.snaps).map(m => [m.k, { tk: m.tk, snaps: m.snaps }])), pend: pend.map(g => ({ close: g.close, rows: g.rows.filter(r => !r.done).map(r => ({ tk: r.tk, snaps: r.snaps })) })) });
  return { tick, get dirty() { return dirty; }, clean() { dirty = false; }, get ready() { return at > 0; },
    state() { if (!at && boot && boot.rows.length && boot.rows.every(r => r.close === windowTag(opt.now ? opt.now() : Date.now()).close)) return { t: boot.t || 0, rows: boot.rows, rec, sn: sn0 || snOf() }; // before the first answer after a start: the last saved rows of this same round
      return { t: at, rows: LIST.map(x => M.get(x.k)).filter(Boolean).map(m => ({ k: m.k, up: m.up, strike: m.strike, close: m.close, ...(m.own != null ? { own: m.own, conf: m.conf, px: m.px } : {}) })), rec, sn: snOf() }; } }; }

// ---- groups (script) ----
async function settled(series, days) { const since = Math.floor(Date.now() / 1000) - days * 86400; let cur = '', all = [];
  for (let p = 0; p < 15; p++) { let j = null; for (let a = 0; a < 6 && !j; a++) { try { const r = await fetch(`${API}/markets?series_ticker=${series}&status=settled&min_close_ts=${since}&limit=1000${cur ? '&cursor=' + cur : ''}`, { signal: AbortSignal.timeout(30000) }); if (r.ok) j = await r.json(); else await sleep(2500 * (a + 1)); } catch (e) { await sleep(2500 * (a + 1)); } }
    if (!j) break; all.push(...(j.markets || []).map(m => ({ c: m.close_time, r: m.result, k: +m.floor_strike, v: +m.expiration_value }))); cur = j.cursor; if (!cur || !(j.markets || []).length) break; await sleep(350); }
  return all; }
const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop());
if (isMain) { const fs = await import('node:fs'), DAYS = +(process.argv[2] || 70), out = new URL('../data/kalshi15_groups.json', import.meta.url);
  const btc = await settled('KXBTC15M', DAYS); if (btc.length < MIN_N) { console.log('too little Bitcoin history from Kalshi (' + btc.length + '): keeping the old file'); process.exit(0); }
  let old = null; try { old = JSON.parse(fs.readFileSync(out, 'utf8')); } catch (e) { }
  const H = { BTC: btc }; for (const x of LIST) { if (x.k !== 'BTC') H[x.k] = await settled(x.s, DAYS); }
  const rows = []; for (const x of LIST) { const R = H[x.k], was = old && (old.rows || []).find(r => r.k === x.k), mainK = MAIN[x.cat], isMain = mainK === x.k;
    const st = x.k === 'BTC' ? { n: btc.length } : sameStats(btc, R);
    if (R.length < MIN_N && was) { rows.push({ ...was, stale: true }); console.log(x.k, 'no fresh history: kept the old row'); continue; }
    const g = x.k === 'BTC' ? 'main' : groupOf(st), ls = isMain ? null : sameStats(H[mainK], R), lead = isMain ? null : { main: mainK, group: groupOf(ls), n: ls.n, same: ls.same, half: ls.half, week: ls.week };
    rows.push({ k: x.k, name: x.name, cat: x.cat, main: isMain, group: g, ...st, lead, next: nextStats(R), changed: was && was.lead && lead && was.lead.group !== lead.group ? { from: was.lead.group, at: new Date().toISOString().slice(0, 10) } : (was && was.changed) || null });
    console.log(x.k.padEnd(9), isMain ? 'MAIN     ' : (lead.group + ' ' + mainK).padEnd(15), isMain ? '' : `same ${lead.same} halves ${lead.half}`, `| vs BTC ${st.same ?? '-'} | next UP after UP ${rows.at(-1).next.afterUp} after DOWN ${rows.at(-1).next.afterDown}`); }
  const J = { updated: new Date().toISOString(), days: DAYS, btcWindows: btc.length, rule: { with: WITH, opposite: OPP, minWindows: MIN_N, text: 'WITH Bitcoin = same side in 65%+ of 15-minute windows in both halves of the history; OPPOSITE = 35% or less in both halves; else ON ITS OWN' },
    main: MAIN, list: LIST.map(x => ({ k: x.k, name: x.name, cat: x.cat })), rows, source: 'Kalshi settled results of each 15-minute market' };
  fs.writeFileSync(out, JSON.stringify(J, null, 1) + '\n'); }
