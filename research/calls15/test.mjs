// PRICE TEST OF "OUR CALL · COMMODITIES, FX, RATES" (v13.51, Dec 28). The board has shown a next-round UP / DOWN call for gold, oil, the euro ...
// since Dec 25 (scripts/calls15.mjs), graded only on the free price feed's own candle. Two things were never measured:
//   1. Is the call worth anything once it is PAID FOR at Kalshi's real price and graded on KALSHI'S result (the only result a bet is paid on)?
//   2. Yahoo serves the futures (gold, silver, oil, gas, copper ...) 10 MINUTES LATE, so the server reads an old stretch. Does that cost anything,
//      i.e. would a to-the-minute feed make the same rule better?
// EVERYTHING BELOW WAS FIXED BEFORE THE FIRST RESULT (do not tune it afterwards; a new number = a new test):
//   reading time   1:15 before the round opens (calls15 FREEZE), only candles the server could have had by then
//   feed 'live'    what the server really has: currencies and the 10-year rate to the minute, futures 10 minutes old (DELAY)
//   feed 'fast'    the same rule if the futures were to the minute too (what a faster free feed would give)
//   the call       the exact server code: ownRead on the market's own 1-minute candles, then the follow rule (buildCalls) with tonight's groups file
//   the bet        the called side at Kalshi's price at the end of the round's first minute (yes ask for UP, 1 - yes bid for DOWN) + Kalshi's fee
//   the result     Kalshi's own settled result of that 15-minute market
//   bar            500+ bets, +1.0c or more per $1 contract after the fee, above zero in all 3 thirds of the days, and t >= 3 counted PER ROUND
//                  (the markets of one round move together, so one round is one draw). Same bar as research/next_all/run_test.mjs.
//   judged groups  'live · every call', 'live · commodities', 'live · currencies', 'live · big move (grade A)'. Everything else is shown, not judged.
// Known soft spot, said on the box: the follow groups (which market goes with gold / the euro) come from the same weeks (kalshi15_groups.json).
// Nothing here changes a bet, size or signal rule. Public data only, no keys.
// Run: node research/calls15/test.mjs   (first run ~10 min: 28 days of Yahoo minutes + Kalshi prices; nightly only the new day)
//   NOFETCH=1 = only re-count the saved rounds. Output data/calls15_test.json + the cache data/calls15_cache.json.gz (calls and prices per round:
//   Yahoo keeps 1-minute candles for only 30 days, so the cache is what lets the sample keep growing past that).
import fs from 'node:fs'; import zlib from 'node:zlib'; import { createRequire } from 'node:module';
import { SRC, FREEZE, ownRead, buildCalls } from '../../scripts/calls15.mjs';
import { LIST } from '../../scripts/kalshi15_board.mjs';
import { runFee as fee } from '../../scripts/next_all.mjs';
export const BAR = { bets: 500, per: 0.01, thirds: 3, t: 3 }, DELAY = 600, HIST = 7 * 86400, NEED = 4 * 86400, JUDGED = ['live · every call', 'live · commodities', 'live · currencies', 'live · big move (grade A)'];
const FUT = k => SRC[k] && SRC[k][0] === 'yh' && /=F$/.test(SRC[k][1]); // Yahoo serves these (CME / NYMEX / ICE futures) 10 minutes late
const r3 = v => v == null ? null : +(+v).toFixed(3), r4 = v => v == null ? null : +(+v).toFixed(4), mean = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : null;
const lb = (a, t) => { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m].t < t) lo = m + 1; else hi = m; } return lo; }; // first index with a[i].t >= t
const aggr = (m1, g) => { const out = []; let cur = null; for (const b of m1) { const k = Math.floor(b.t / g) * g; if (!cur || cur.t !== k) { if (cur) out.push(cur); cur = { t: k, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v || 0 }; } else { cur.h = Math.max(cur.h, b.h); cur.l = Math.min(cur.l, b.l); cur.c = b.c; cur.v += b.v || 0; } } if (cur) out.push(cur); return out; };
// what the server would have had: 1-minute candles closed by 'seen' (seconds), the last HIST of them, plus the 15-minute / 1-hour candles built
// from exactly those (the last, unfinished candle is rebuilt from the visible minutes only, so it equals the server's agg(c1))
export function visible(M, seen) { const { c1, f15, f60 } = M, e = lb(c1, seen - 59), t0 = Math.floor((seen - HIST) / 3600) * 3600, b = lb(c1, t0); if (e - b < 60) return null; const vis = c1.slice(b, e), last = vis[vis.length - 1];
  const part = (full, g) => { const k = Math.floor(last.t / g) * g, i0 = lb(full, t0), i1 = lb(full, k), tail = aggr(c1.slice(lb(c1, k), e), g); return full.slice(i0, i1).concat(tail); };
  return { c1: vis, c15: part(f15, 900), c60: part(f60, 3600) }; }
// one round: the calls the board would have frozen for the round that opens at s. feed = 'live' | 'fast'
export function callsFor(E, groups, MK, s, feed) { const nowS = s - FREEZE, reads = {};
  for (const x of groups) { const M = MK[x.k]; if (!M) { reads[x.k] = { x: 'no live price' }; continue; } const V = visible(M, nowS - (feed === 'live' && FUT(x.k) ? DELAY : 0)); reads[x.k] = V && V.c1[0].t <= nowS - NEED ? ownRead(E, 'yh', V.c1, V.c15, V.c60, nowS) : { x: 'no live price' }; }
  return buildCalls(groups, reads); }
export const pack = c => !c || !c.s ? null : c.s + (c.g || 'C') + (c.sp ? 's' : c.f ? 'f' : ''); // 'uA', 'dBs' (split), 'uFf' (follows)
// bets = [{ s, k, cat, call: 'uA..', up: 1 | 0, ask, bid }] -> one group's numbers (pnl per $1 contract after the fee; t per round)
export function stat(B, cut, flip) { const third = s => { const d = Math.floor(s / 86400); return d < cut[0] ? 0 : d < cut[1] ? 1 : 2; };
  const X = B.map(b => { const d = (b.call[0] === 'u') !== !!flip, hit = d === !!b.up ? 1 : 0, ok = b.ask > 0.02 && b.ask < 0.98 && b.bid > 0.02 && b.bid < 0.98 && b.ask >= b.bid, price = !ok ? null : d ? b.ask : +(1 - b.bid).toFixed(4); return { s: b.s, th: third(b.s), hit, price, pnl: price == null ? null : hit - price - fee(price) }; }), P = X.filter(x => x.pnl != null);
  const rs = new Map(); for (const x of P) (rs.get(x.s) || rs.set(x.s, []).get(x.s)).push(x.pnl); const rm = [...rs.values()].map(mean), m = mean(rm), sd = rm.length > 1 ? Math.sqrt(rm.reduce((a, v) => a + (v - m) ** 2, 0) / (rm.length - 1)) : null;
  const th = [0, 1, 2].map(i => ({ per: r4(mean(P.filter(x => x.th === i).map(x => x.pnl))), n: P.filter(x => x.th === i).length }));
  const o = { n: X.length, hit: r3(mean(X.map(x => x.hit))), bets: P.length, rounds: rm.length, price: r3(mean(P.map(x => x.price))), need: r3(mean(P.map(x => x.price + fee(x.price)))), per: r4(mean(P.map(x => x.pnl))), perRound: r4(m), perThirds: th.map(t => t.per), nThirds: th.map(t => t.n), t: sd ? +(m / (sd / Math.sqrt(rm.length))).toFixed(1) : null };
  o.pass = !!(o.bets >= BAR.bets && o.per >= BAR.per && o.perThirds.every(v => v > 0) && o.t >= BAR.t); return o; }
export function verdictOf(out) { const J = JUDGED.map(k => [k, out.groups[k]]).filter(x => x[1]), pass = J.filter(x => x[1].pass).map(x => x[0]), all = out.groups['live · every call'], fa = out.groups['fast · commodities'], li = out.groups['live · commodities'];
  const c = v => (v >= 0 ? '+' : '') + (v * 100).toFixed(1) + '¢';
  const words = !all || !all.bets ? 'No rounds counted yet.' : pass.length ? 'PASSED the bar on past rounds (' + pass.join('; ') + '): it runs as a practice record next, never real money by itself.'
    : 'NOT PROVEN. Paid for at Kalshi\'s real price, every call together made ' + c(all.per) + ' a $1 bet after the fee (' + all.bets.toLocaleString('en-US') + ' bets, right ' + Math.round(all.hit * 100) + ' of 100, needed ' + Math.round(all.need * 100) + '). It stays a lean, not a bet.';
  const feed = fa && li && fa.bets && li.bets ? 'Late feed check: with to-the-minute prices the commodity calls would have made ' + c(fa.per) + ' a bet instead of ' + c(li.per) + ' (right ' + Math.round(fa.hit * 100) + ' vs ' + Math.round(li.hit * 100) + ' of 100)' + (fa.pass ? ': a faster feed is worth finding.' : ': a faster feed alone would not turn it into a winning bet.') : '';
  return { pass, words, feed }; }

if (process.argv[1] && process.argv[1].endsWith('calls15/test.mjs')) {
  const E = createRequire(import.meta.url)('../../engine.js'), root = new URL('../../', import.meta.url), CACHE = new URL(process.env.CALLS15_CACHE || 'data/calls15_cache.json.gz', root), OUT = new URL(process.env.CALLS15_FILE || 'data/calls15_test.json', root);
  const GJ = JSON.parse(fs.readFileSync(new URL('data/kalshi15_groups.json', root), 'utf8')), groups = GJ.rows.filter(x => x.cat !== 'crypto'), SER = Object.fromEntries(LIST.map(x => [x.k, x.s])), KS = groups.map(x => x.k).filter(k => SRC[k] && SRC[k][0] === 'yh' && SER[k]);
  const sleep = ms => new Promise(r => setTimeout(r, ms)), now = Math.floor(Date.now() / 1000), DAYS = +(process.env.DAYS || 28);
  let C = { K: {}, R: {} }; try { C = JSON.parse(zlib.gunzipSync(fs.readFileSync(CACHE))); C.K ||= {}; C.R ||= {}; } catch (e) { }
  const note = { yahoo: {}, kalshi: {}, stale: [] };
  if (!process.env.NOFETCH) {
    // ---- 1. Yahoo 1-minute candles (7 days a request, kept 30 days) ----
    const MK = {}; for (const k of KS) { const by = new Map(); let bad = 0;
        for (let d = DAYS; d > 0; d -= 7) { const p1 = now - d * 86400, p2 = Math.min(now, p1 + 7 * 86400); let j = null;
          for (let i = 0; i < 3 && !j; i++) { try { const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(SRC[k][1])}?interval=1m&period1=${p1}&period2=${p2}`, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(20000) }); if (r.ok) j = await r.json(); else await sleep(1500 * (i + 1)); } catch (e) { await sleep(1500); } }
          const r = j && j.chart && j.chart.result && j.chart.result[0], q = r && r.indicators && r.indicators.quote && r.indicators.quote[0]; if (!q || !r.timestamp) { bad++; continue; }
          r.timestamp.forEach((t, i) => { if (q.close[i] != null) { const tt = Math.floor(t / 60) * 60; by.set(tt, { t: tt, o: q.open[i] ?? q.close[i], h: q.high[i] ?? q.close[i], l: q.low[i] ?? q.close[i], c: q.close[i], v: q.volume[i] || 0 }); } }); await sleep(250); }
        const c1 = [...by.values()].sort((a, b) => a.t - b.t); note.yahoo[k] = { bars: c1.length, failed: bad }; if (c1.length > 500) MK[k] = { c1, f15: aggr(c1, 900), f60: aggr(c1, 3600) }; else note.stale.push(k + ' (no candles)'); }
    // ---- 2. the calls, round by round (a round is computed once and kept) ----
    const first = Math.min(...Object.values(MK).map(M => M.c1[0].t)), from = Math.ceil((first + NEED) / 900) * 900, to = Math.floor((now - 3600) / 900) * 900; let made = 0;
    if (Object.keys(MK).length) for (let s = from; s <= to; s += 900) { if (C.R[s]) continue; const o = {}; for (const feed of ['live', 'fast']) { const rows = callsFor(E, groups, MK, s, feed), p = {}; for (const k of KS) { const c = pack(rows[k]); if (c) p[k] = c; } o[feed] = p; } if (Object.keys(o.live).length || Object.keys(o.fast).length) { C.R[s] = o; made++; } }
    if (process.env.CHECK && Object.keys(MK).length) { let n = 0, bad = 0; for (let s = from; s <= to; s += 900 * 37) for (const k of KS) { const V = visible(MK[k], s - FREEZE - (FUT(k) ? DELAY : 0)); if (!V) continue; const A = ownRead(E, 'yh', V.c1, V.c15, V.c60, s - FREEZE), B = ownRead(E, 'yh', V.c1, null, null, s - FREEZE); n++; if (JSON.stringify(A) !== JSON.stringify(B)) bad++; } console.log('CHECK: fast candles vs the server\'s own build:', n, 'reads,', bad, 'different'); }
    console.log('calls: new rounds', made, '| kept', Object.keys(C.R).length);
    // ---- 3. Kalshi: result + price after the first minute of every round we have a call for ----
    const API = 'https://api.elections.kalshi.com/trade-api/v2'; let last = 0, reqs = 0, failed = 0;
    const get = async path => { for (let i = 0; i < 6; i++) { const w = last + 330 - Date.now(); if (w > 0) await sleep(w); last = Date.now(); reqs++; try { const r = await fetch(API + path, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(20000) }); if (r.status === 429) { await sleep(2000 * (i + 1)); continue; } if (!r.ok) return null; return await r.json(); } catch (e) { await sleep(1000); } } return null; };
    const want = Object.keys(C.R).map(Number);
    for (const k of KS) { const have = (C.K[k] ||= {}), fresh = !Object.keys(have).length, need = new Set(want.filter(s => !have[s] && (fresh || s > now - 4 * 86400) && ((C.R[s].live[k]) || (C.R[s].fast[k])))), low = Math.min(...need), todo = []; /* a round Kalshi never listed is not asked for again after 4 days */ let cursor = '', pages = 0;
      while (need.size && pages < 6) { const j = await get(`/markets?series_ticker=${SER[k]}&status=settled&limit=1000${cursor ? '&cursor=' + cursor : ''}`); pages++; if (!j) { failed++; break; } let old = false;
        for (const m of j.markets || []) { const o = Date.parse(m.open_time) / 1000, c = Date.parse(m.close_time) / 1000; if (o < low) old = true; if (c - o !== 900 || o % 900 || (m.result !== 'yes' && m.result !== 'no') || !need.has(o)) continue; need.delete(o); todo.push({ t: m.ticker, o, c, r: m.result === 'yes' ? 1 : 0 }); }
        cursor = j.cursor; if (!cursor || old || !(j.markets || []).length) break; }
      todo.sort((a, b) => a.o - b.o); let got = 0;
      for (let i = 0; i < todo.length;) { const g = [todo[i++]]; while (i < todo.length && g.length < 100 && (g.length + 1) * ((todo[i].c - g[0].o) / 60 + 1) <= 9500) g.push(todo[i++]);
        const j = await get(`/markets/candlesticks?market_tickers=${g.map(x => x.t).join(',')}&start_ts=${g[0].o}&end_ts=${g.at(-1).c}&period_interval=1`); if (!j) { failed++; continue; }
        const by = Object.fromEntries((j.markets || []).map(mk => [mk.market_ticker || mk.ticker, mk.candlesticks || []]));
        for (const x of g) { const cs = by[x.t] || [], c = cs.find(q => q.end_period_ts >= x.o + 60 && q.end_period_ts <= x.o + 120), ya = c && c.yes_ask && +c.yes_ask.close_dollars, yb = c && c.yes_bid && +c.yes_bid.close_dollars; have[x.o] = [x.r, ya > 0 ? ya : null, yb > 0 ? yb : null]; got++; } }
      note.kalshi[k] = { rounds: Object.keys(have).length, new: got }; if (got) fs.writeFileSync(CACHE, zlib.gzipSync(JSON.stringify(C))); console.log(k.padEnd(9), 'Kalshi rounds', Object.keys(have).length, '| new', got); }
    console.log('Kalshi requests', reqs, '| failed', failed); note.failed = failed; fs.writeFileSync(CACHE, zlib.gzipSync(JSON.stringify(C)));
    // ---- 4. feed check: does Yahoo's own candle close on the same side as Kalshi's result? (same contract / index or not) ----
    note.same = {}; for (const k of KS) { const M = MK[k], have = C.K[k] || {}; if (!M) continue; let n = 0, a = 0; for (const s of Object.keys(have).map(Number)) { const i = lb(M.c1, s), o = M.c1[i], j = lb(M.c1, s + 900) - 1, e = M.c1[j]; if (!o || !e || o.t >= s + 300 || e.t < s + 540 || e.c === o.o) continue; n++; if ((e.c > o.o) === !!have[s][0]) a++; } if (n) note.same[k] = { n, same: r3(a / n) }; }
    C.same = { ...(C.same || {}), ...note.same }; fs.writeFileSync(CACHE, zlib.gzipSync(JSON.stringify(C)));
  }
  // ---- the count ----
  const catOf = Object.fromEntries(groups.map(x => [x.k, x.cat])), bets = { live: [], fast: [] };
  for (const s of Object.keys(C.R).map(Number).sort((a, b) => a - b)) for (const feed of ['live', 'fast']) for (const [k, call] of Object.entries(C.R[s][feed] || {})) { const K = C.K[k] && C.K[k][s]; if (!K) continue; bets[feed].push({ s, k, cat: catOf[k], call, up: K[0], ask: K[1], bid: K[2] }); }
  const days = [...new Set(bets.live.concat(bets.fast).map(b => Math.floor(b.s / 86400)))].sort((a, b) => a - b), cut = [days[Math.floor(days.length / 3)], days[Math.floor(2 * days.length / 3)]];
  const L = bets.live, F = bets.fast, g = (B, f) => B.filter(f), G = {
    'live · every call': [L], 'live · commodities': [g(L, b => b.cat === 'commodities')], 'live · currencies': [g(L, b => b.cat === 'fx')], 'live · rates': [g(L, b => b.cat === 'treasuries')],
    'live · big move (grade A)': [g(L, b => b.call[1] === 'A')], 'live · medium reason (grade B)': [g(L, b => b.call[1] === 'B')], 'live · weak (grade C)': [g(L, b => b.call[1] === 'C')],
    'live · follows its main market': [g(L, b => b.call[2] === 'f')], 'live · SPLIT (own reason against the main)': [g(L, b => b.call[2] === 's')],
    'live · commodities · big move': [g(L, b => b.cat === 'commodities' && b.call[1] === 'A')], 'live · currencies · big move': [g(L, b => b.cat === 'fx' && b.call[1] === 'A')],
    'live · the OTHER side of every call': [L, 1],
    'fast · every call': [F], 'fast · commodities': [g(F, b => b.cat === 'commodities')], 'fast · commodities · big move': [g(F, b => b.cat === 'commodities' && b.call[1] === 'A')] };
  const out = { updated: new Date().toISOString(), from: days.length ? new Date(days[0] * 86400000).toISOString().slice(0, 10) : null, to: days.length ? new Date(days.at(-1) * 86400000).toISOString().slice(0, 10) : null, days: days.length, rounds: new Set(L.map(b => b.s)).size, calls: L.length, bar: BAR, judged: JUDGED, delayMin: DELAY / 60,
    rule: 'call frozen 1:15 before the round opens with the server\'s own code; bought at Kalshi\'s price after the round\'s first minute + fee; graded on Kalshi\'s result; t counted per round. live = futures prices 10 minutes old (what the free feed gives), fast = to the minute',
    groups: Object.fromEntries(Object.entries(G).map(([k, [B, fl]]) => [k, stat(B, cut, fl)])),
    markets: Object.fromEntries(KS.map(k => { const a = stat(g(L, b => b.k === k), cut), f = stat(g(F, b => b.k === k), cut), sm = (C.same || {})[k]; return [k, { n: a.n, hit: a.hit, bets: a.bets, per: a.per, fastHit: f.hit, fastPer: f.per, late: FUT(k) ? DELAY / 60 : 0, same: sm ? sm.same : null }]; })),
    fetch: process.env.NOFETCH ? undefined : note };
  Object.assign(out, verdictOf(out)); if (!process.env.NOFETCH && (note.stale.length || note.failed)) out.stale = true;
  fs.writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n');
  for (const [k, v] of Object.entries(out.groups)) console.log(k.padEnd(46), 'n', String(v.n).padStart(6), 'hit', v.hit, 'bets', String(v.bets).padStart(6), 'paid', v.price, 'per', v.per, 'thirds', JSON.stringify(v.perThirds), 't', v.t, v.pass ? 'PASS' : '');
  console.log(out.words); console.log(out.feed);
}
