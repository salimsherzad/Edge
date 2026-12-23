// 15-MINUTE COMBOS: PAST TEST WITH REAL LEG PRICES (v13.11, Dec 23; T9 next build (c): "past test WITH prices for the combo styles").
// Run: node research/kalshi_lab/combo15_past.mjs   (public Kalshi data only, no keys; first run ~20 min, later runs only fetch the new windows)
//   PAGES=3 = how many pages of 1,000 settled markets to read per series on a first run; NOFETCH=1 = only re-count the saved data
// Output: data/combo15_past.json (the app's combo box reads it) + the cache data/combo15_past_cache.json.gz (in data/ so the nightly
// workflow, which saves only data/, keeps it: each night fetches just the new windows)
//
// What it does: for every past 15-minute window of the 28 markets it takes the price Kalshi showed at minute 5 (close of the 1-minute candle
// that ends 5:00 into the window: yes bid / yes ask), builds the SAME tickets the live paper bettor builds (scripts/combo15_lib.mjs buildTickets,
// same rule: favored side 55-93c, spread <= 6c) and grades them with the real results.
// What it can and cannot say: a combo has no public price (market makers quote on request), so this is NOT a profit number. It measures
//   - how often each ticket style really wins (thousands of windows instead of the live test's dozens),
//   - the two fence prices: cheap (leg prices multiplied) and dear (the least likely leg's price),
//   - the BREAK-EVEN price: the most a ticket may cost before it loses money after Kalshi's fee,
//   - 'room': how far up from cheap towards dear a quote may sit and still break even (0% = it must cost the cheap price, 100% = even the dear price pays),
//   - the single legs on their own (bought at the ask): the base everything is built from.
// A style is only worth a real quote request when its break-even price sits clearly above cheap in EVERY period. Rules fixed before the run.
import fs from 'node:fs'; import zlib from 'node:zlib';
import { GROUPS, SERIES, RULE, STYLES, legOf, buildTickets, gradeTicket } from '../../scripts/combo15_lib.mjs';
const K = 'https://api.elections.kalshi.com/trade-api/v2', CACHE = process.env.COMBO15_PAST_CACHE || 'data/combo15_past_cache.json.gz', OUT = process.env.COMBO15_PAST_FILE || 'data/combo15_past.json';
const PAGES = +(process.env.PAGES || 3), PERIODS = 6, MINUTE = 5, sleep = ms => new Promise(r => setTimeout(r, ms));
let last = 0, calls = 0; async function get(path) { for (let i = 0; i < 6; i++) { const w = last + 330 - Date.now(); if (w > 0) await sleep(w); last = Date.now(); calls++;
    try { const r = await fetch(K + path, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(20000) }); if (r.status === 429) { await sleep(2000 * (i + 1)); continue; } if (!r.ok) return null; return await r.json(); } catch (e) { await sleep(1000); } } return null; }

// cache: D[series][close time, seconds] = [result 1 (yes) / 0 (no), yes ask at minute 5, yes bid at minute 5]  (prices null = no candle)
let D = {}; try { D = JSON.parse(zlib.gunzipSync(fs.readFileSync(CACHE))); } catch (e) { }
if (!process.env.NOFETCH) { const t0 = Date.now(); let failed = 0;
  for (const s of SERIES) { const have = (D[s] ||= {}), newest = Math.max(0, ...Object.keys(have).map(Number)), todo = []; let cursor = '';
    for (let p = 0; p < PAGES; p++) { const j = await get(`/markets?series_ticker=${s}&status=settled&limit=1000${cursor ? '&cursor=' + cursor : ''}`); if (!j) { failed++; break; } let old = false;
      for (const m of j.markets || []) { if (m.result !== 'yes' && m.result !== 'no') continue; const c = Date.parse(m.close_time) / 1000, o = Date.parse(m.open_time) / 1000; if (c - o !== 900) continue; if (c <= newest - 86400) old = true; if (!have[c]) todo.push({ t: m.ticker, o, c, r: m.result === 'yes' ? 1 : 0 }); }
      cursor = j.cursor; if (!cursor || old || !(j.markets || []).length) break; }
    todo.sort((a, b) => a.o - b.o); let got = 0;
    // Kalshi allows 10,000 candles a request, counted as markets x minutes between the first open and the last close: fill each request up to that
    for (let i = 0; i < todo.length;) { const g = [todo[i++]]; while (i < todo.length && g.length < 100 && (g.length + 1) * ((todo[i].c - g[0].o) / 60 + 1) <= 9500) g.push(todo[i++]); const j = await get(`/markets/candlesticks?market_tickers=${g.map(x => x.t).join(',')}&start_ts=${g[0].o}&end_ts=${g.at(-1).c}&period_interval=1`); if (!j) { failed++; continue; }
      const by = Object.fromEntries((j.markets || []).map(mk => [mk.market_ticker || mk.ticker, mk.candlesticks || []]));
      for (const x of g) { const cs = by[x.t]; if (!cs) continue; const c = cs.find(k => k.end_period_ts === x.o + MINUTE * 60), ya = c && +c.yes_ask.close_dollars, yb = c && +c.yes_bid.close_dollars; have[x.c] = [x.r, ya > 0 ? ya : null, yb > 0 ? yb : null]; got++; } }
    if (got) fs.writeFileSync(CACHE, zlib.gzipSync(JSON.stringify(D))); // saved after every market, so a run that is cut off keeps what it has
    console.log(s, '| saved', Object.keys(have).length, '| new', got, '|', Math.round((Date.now() - t0) / 1000) + ' s'); }
  console.log('fetch done:', calls, 'requests,', failed, 'failed'); }

// ---- the count ----
const fee = p => RULE.fee * p * (1 - p), pct = (a, b) => b ? +(100 * a / b).toFixed(1) : null, r1 = x => x == null ? null : +x.toFixed(1), r3 = x => +x.toFixed(3);
// profit per $1 staked for a list of [price, won] (flat $1 a ticket, Kalshi's fee on top)
const roi = rows => rows.length ? rows.reduce((a, [p, w]) => a + ((w ? 1 : 0) - p - fee(p)) / p, 0) / rows.length : null;
// break-even single price for a win rate w: w - p - fee(p) = 0
const breakEven = w => { let lo = 0, hi = 1; for (let i = 0; i < 40; i++) { const p = (lo + hi) / 2; (w - p - fee(p) > 0) ? lo = p : hi = p; } return lo; };
// 'room': the share of the way from cheap to dear at which the style's tickets together make exactly nothing (each ticket priced cheap + room x (dear - cheap))
const roomOf = T => { const tot = x => T.reduce((a, t) => { const p = Math.min(0.99, Math.max(0.01, t.cheap + x * (t.dear - t.cheap))); return a + ((t.won ? 1 : 0) - p - fee(p)) / p; }, 0); if (!T.length) return null; if (tot(0) <= 0) return 0; if (tot(1) >= 0) return 1; let lo = 0, hi = 1; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; tot(m) > 0 ? lo = m : hi = m; } return lo; };
const times = [...new Set(SERIES.flatMap(s => Object.keys(D[s] || {})))].map(Number).sort((a, b) => a - b);
const byStyle = Object.fromEntries(Object.keys(STYLES).map(k => [k, []])), legRows = []; let used = 0;
for (const c of times) { const legs = [], res = {};
  for (const s of SERIES) { const v = (D[s] || {})[c]; if (!v || v[1] == null || v[2] == null) continue; const L = legOf(s, { yes_ask_dollars: v[1], yes_bid_dollars: v[2], ticker: s + '@' + c }); if (L) { legs.push(L); res[s] = v[0] ? 'yes' : 'no'; } }
  if (!legs.length) continue; used++;
  for (const L of legs) if (L.ok) legRows.push({ c, g: Object.keys(GROUPS).find(k => GROUPS[k].legs.includes(L.s)), ask: L.ask, won: res[L.s] === L.side });
  for (const t of buildTickets(legs)) { const g = gradeTicket(t, res); if (!g || !byStyle[t.style]) continue; byStyle[t.style].push({ c, n: t.n, cheap: Math.max(0.01, t.cheap), dear: t.dear, won: g.won, miss: g.miss }); } }
const span = times.length ? [times[0], times.at(-1)] : [0, 0], cut = i => span[0] + (span[1] - span[0] + 1) * i / PERIODS, perOf = c => Math.min(PERIODS - 1, Math.floor((c - span[0]) / ((span[1] - span[0] + 1) / PERIODS)));
const styleRow = (k, T) => { if (!T.length) return { style: k, name: STYLES[k], n: 0 }; const w = T.filter(t => t.won).length / T.length, cheap = T.reduce((a, t) => a + t.cheap, 0) / T.length, dear = T.reduce((a, t) => a + t.dear, 0) / T.length;
  const per = Array.from({ length: PERIODS }, (_, i) => { const P = T.filter(t => perOf(t.c) === i); if (P.length < 20) return { n: P.length }; const pw = P.filter(t => t.won).length / P.length; return { n: P.length, winPct: r1(100 * pw), cheap: r1(100 * P.reduce((a, t) => a + t.cheap, 0) / P.length), room: r1(100 * roomOf(P)) }; });
  const room = roomOf(T), rooms = per.filter(p => p.room != null).map(p => p.room);
  return { style: k, name: STYLES[k], n: T.length, legs: r1(T.reduce((a, t) => a + t.n, 0) / T.length), winPct: r1(100 * w), miss1Pct: pct(T.filter(t => t.miss === 1).length, T.length), cheap: r1(100 * cheap), dear: r1(100 * dear), breakEven: r1(100 * breakEven(w)),
    room: r1(100 * room), roomMin: rooms.length ? Math.min(...rooms) : null, roiCheap: r3(roi(T.map(t => [t.cheap, t.won]))), roiMid: r3(roi(T.map(t => [(t.cheap + t.dear) / 2, t.won]))), roiDear: r3(roi(T.map(t => [t.dear, t.won]))), periods: per }; };
const rows = Object.keys(STYLES).map(k => styleRow(k, byStyle[k]));
const legSum = L => L.length ? { n: L.length, ask: r1(100 * L.reduce((a, l) => a + l.ask, 0) / L.length), winPct: pct(L.filter(l => l.won).length, L.length), roi: r3(roi(L.map(l => [l.ask, l.won]))), periods: Array.from({ length: PERIODS }, (_, i) => { const P = L.filter(l => perOf(l.c) === i); return P.length ? r3(roi(P.map(l => [l.ask, l.won]))) : null; }) } : { n: 0 };
const legs = { all: legSum(legRows), groups: Object.fromEntries(Object.keys(GROUPS).map(g => [g, { name: GROUPS[g].name, ...legSum(legRows.filter(l => l.g === g)) }])) };
// RULE FIXED BEFORE THE RUN: a style is "worth asking a real price for" only with 300+ tickets, room >= 25% overall AND room >= 10% in every period that has 20+ tickets.
const BAR = { n: 300, room: 25, roomMin: 10 }; for (const r of rows) r.worth = !!(r.n >= BAR.n && r.room >= BAR.room && r.roomMin != null && r.roomMin >= BAR.roomMin);
const worth = rows.filter(r => r.worth).map(r => r.style), iso = t => new Date(t * 1000).toISOString();
const out = { updated: new Date().toISOString(), from: iso(span[0]), to: iso(span[1]), windows: used, minute: MINUTE, periods: PERIODS, periodStarts: Array.from({ length: PERIODS }, (_, i) => iso(cut(i)).slice(0, 10)), rule: RULE, bar: BAR, rows, legs, worth,
  verdict: (worth.length ? `Worth asking a real price for: ${rows.filter(r => r.worth).map(r => `${r.name} (pays only under ${r.breakEven}c)`).join('; ')}. These win far more often than their leg prices multiplied say, because their legs move together. That is not an edge yet: it pays only if a market maker quotes under that price.` : 'No ticket style leaves enough room: each one has to cost about its lowest possible price to break even, and no market maker sells at that price.') + (legs.all.n ? ` The single legs alone ${legs.all.roi < 0 ? 'lose' : 'make'} ${Math.abs(100 * legs.all.roi).toFixed(1)}c per $1, so the legs themselves are priced right.` : ''),
  note: 'Past windows, real leg prices at minute 5, real results. A combo has no public price, so this is not a profit number. cheap = leg prices multiplied, dear = the least likely leg, breakEven = the most a ticket may cost, room = how far from cheap towards dear the price may sit (0 = none).' };
fs.writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n');
console.log(`windows ${used} (${out.from.slice(0, 10)} -> ${out.to.slice(0, 10)}) | single legs: ${legs.all.n}, ask ${legs.all.ask}c, won ${legs.all.winPct}%, per $1 ${legs.all.roi}`);
for (const r of rows) console.log(r.n ? `${r.style.padEnd(7)} ${String(r.n).padStart(5)} tickets, ${r.legs} legs | won ${r.winPct}% (one miss ${r.miss1Pct}%) | cheap ${r.cheap}c, dear ${r.dear}c, break-even ${r.breakEven}c | room ${r.room}% (worst period ${r.roomMin}%) | per $1: cheap ${r.roiCheap}, middle ${r.roiMid}, dear ${r.roiDear}${r.worth ? ' | WORTH A QUOTE' : ''}` : r.style + ' no tickets');
console.log(out.verdict);
