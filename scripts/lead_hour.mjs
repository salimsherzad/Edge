// HOUR LAB (v13.00, Dec 22, Fable builder, target T3 "1-hour KXBTCD rungs"): the lead lab's one live lead, tried on Kalshi's 1-HOUR market.
// The question: "When the big exchange (OKX) is ahead of Coinbase, is Kalshi's 1-hour Bitcoin price still stale enough to buy?"
// Why: on the 15-min market the only test that ever passed a first check is the order left at the bid when the leader is ahead of Coinbase
// (MG in scripts/lead_lab.mjs); paying the ask on the same moments is about break-even. The 1-hour market ("Bitcoin above $X at H:00",
// rungs $100 apart) is a different crowd on the same Bitcoin price. Nothing here was tuned: the gap sizes (3 and 5 hundredths of a
// percent), the 60 seconds an order waits, the 10-90c price range and the PROVEN bar are copied from the 15-min lab as they stand.
// How it works (read-only, no keys, no orders, PAPER only, SHADOW mode: it never tells the robot to bet):
//  - it takes the leader-vs-Coinbase gap from the lead lab's own 1-second price feed (no extra exchange requests);
//  - when the gap is big enough (2:00 to 58:00 left in the hour, once a minute per signal): it reads the real order book of the rung
//    nearest the Coinbase price and (a) paper-buys the gap's side at the real ask, fee rounded up (HG3 / HG5; the other side's ask is the
//    control bet), (b) leaves a 60-second paper order at the best bid on the gap's side (HMG) and on the other side (HMGx), behind
//    everything already waiting there; an order counts only when real trades would have filled it (rules: scripts/rest_lab.mjs);
//  - after the hour: graded from Kalshi's own result. All bets of one hour count as ONE window (they share one Bitcoin move), also when
//    they sit on different rungs;
//  - verdict: PROVEN only with 150+ different hours on 7+ days, +1c or more after fees, up in both halves of the days, ahead of the other
//    side, t >= 2. A test that passes gets a second record from zero (new bets only) and must pass again to be CONFIRMED.
// No past-data test is possible for the gap (no stored second-by-second OKX-vs-Coinbase history next to Kalshi's hourly book), so the live
// record is the only test. Used by server/run.mjs (1 s loop); state published to data/lead_hour.json on the 'live' branch for the app.
import { askFromBook, grade, addWindow, verdict, judge, MINWIN, MINDAYS, newFollow, followStart, followAdd, followVerdict, STAKE } from './lead_lab.mjs';
import { bidFromBook, applyTrade, gradeFill, newRow, makerFee, LIVE } from './rest_lab.mjs';
const API = 'https://api.elections.kalshi.com/trade-api/v2', SERIES = 'KXBTCD';
const r4 = v => +(+v).toFixed(4);
async function gj(u, ms = 4000) { try { const r = await fetch(u, { signal: AbortSignal.timeout(ms) }); if (!r.ok) return null; return await r.json(); } catch (e) { return null; } }

// The frozen tests. Changing a number here = a new id (old records stay under the old id).
export const HSIG = [{ id: 'HG3', TH: 3 }, { id: 'HG5', TH: 5 }];
export const HSTREAMS = [{ id: 'HMG', label: 'Order at the bid, with the leader gap', pair: 'HMGx' }, { id: 'HMGx', label: 'Order at the bid, against the leader gap', pair: 'HMG' }];
export const MINLEFT = 120, MAXLEFT = 3480, RUNG = 100, HTESTS = HSIG.length * 2 + HSTREAMS.length;
const labelOf = (s, px) => `Leader $${Math.round(s.TH * (px || 48000) / 1e4)}+ ahead of Coinbase (pay the ask)`;

// Pure helpers (also used by the self-test).
export const hourClose = now => Math.floor(now / 3600) * 3600 + 3600;
const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
// Kalshi names the hour by its CLOSING time in New York: the hour that ends 6 PM on Dec 22 is KXBTCD-26DEC2218.
export function evTicker(closeSec) { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: '2-digit', month: 'numeric', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(closeSec * 1000)).map(x => [x.type, x.value]));
  return `${SERIES}-${p.year}${MON[+p.month - 1]}${p.day}${p.hour}`; }
// Rungs sit on ...99.99 every $100: the one nearest the price is the one closest to 50c.
export const rungStrike = px => r4(Math.round((px + 0.01) / RUNG) * RUNG - 0.01);
export const rungTicker = (closeSec, px) => `${evTicker(closeSec)}-T${rungStrike(px).toFixed(2)}`;
// One settled hour of one resting stream: every order graded with the result of ITS OWN rung, the hour counted as one window.
export function addHourOrders(r, orders, resOf, mfee) { r.o += orders.length; for (const o of orders) r.qs = r4(r.qs + (o.q0 || 0));
  addWindow(r, orders.filter(o => o.s).map(o => gradeFill(o, resOf[o.tk], mfee)));
  for (const o of orders) if (o.e) { const g = gradeFill(o, resOf[o.tk], mfee); r.ln++; r.lw += g.win; r.lp = r4(r.lp + o.p); r.lpnl = r4(r.lpnl + g.pnl); }
  return r; }
export function hourRestVerdict(stats) { const base = {}; for (const s of HSTREAMS) base[s.id] = verdict((stats || {})[s.id]);
  return HSTREAMS.map(s => { const v = base[s.id], days = (stats || {})[s.id] || {}, T = Object.values(days).reduce((a, r) => (a.o += r.o || 0, a.qs += r.qs || 0, a.ln += r.ln || 0, a.lw += r.lw || 0, a.lpnl += r.lpnl || 0, a), { o: 0, qs: 0, ln: 0, lw: 0, lpnl: 0 });
    const ctl = base[s.pair].ev, enough = v.wnd >= MINWIN && v.days >= MINDAYS;
    return { id: s.id, label: s.label, posted: T.o, n: v.n, fill: T.o ? r4(v.n / T.o) : null, wnd: v.wnd, days: v.days, won: v.won, price: v.price, ev: v.ev, half: v.half, ctl: r4(ctl), t: v.t,
      status: judge(enough, v.ev, v.half, ctl, v.t), queue: T.o ? Math.round(T.qs / T.o) : null, easy: { n: T.ln, fill: T.o ? r4(T.ln / T.o) : null, won: T.ln ? r4(T.lw / T.ln) : null, ev: T.ln ? r4(T.lpnl / T.ln) : 0 } }; }); }
// Settle one hour. bets / orders = everything of that hour; resOf = { ticker: 'yes' | 'no' } for every rung used. Returns nothing; fills S.
export function settleHour(S, d, bets, orders, resOf, mfee) {
  for (const v of [...new Set(bets.map(b => b.v))]) { const mine = bets.filter(b => b.v === v).sort((x, y) => x.t - y.t), st = S.stats[v] || (S.stats[v] = {}), r = st[d] || (st[d] = { n: 0, w: 0, p: 0, pnl: 0, q: 0, c: 0, cn: 0, wn: 0, gs2: 0, gsn: 0, gn2: 0 });
    const G = mine.map(b => ({ ...grade(b, resOf[b.tk]), p: b.p, t: b.t })), F = S.follow[v];
    if (F && F.kind !== 'rest') followAdd(F, d, (F.kind === 'first' ? G.slice(0, 1) : G).filter(g => g.t >= F.t0));
    addWindow(r, G); }
  for (const v of [...new Set(orders.map(o => o.v))]) { const mine = orders.filter(o => o.v === v && o.done).sort((x, y) => x.t - y.t), st = S.mstats[v] || (S.mstats[v] = {}), F = S.follow[v];
    if (F && F.kind === 'rest') followAdd(F, d, mine.filter(o => o.s && o.t >= F.t0).map(o => gradeFill(o, resOf[o.tk], mfee)));
    addHourOrders(st[d] || (st[d] = newRow()), mine, resOf, mfee); } }

// feed() -> { t, gap, px, src }: the lead lab's newest leader-vs-Coinbase gap (1/10000s, null when a price is stale) and the Coinbase price.
export function createHour({ prev, feed } = {}) {
  const S = Object.assign({ started: new Date().toISOString(), stats: {}, mstats: {}, pending: [], mpend: [], recent: [], follow: {} }, prev && prev.stats ? { started: prev.started || new Date().toISOString(), stats: prev.stats, mstats: prev.mstats || {}, pending: prev.pending || [], mpend: prev.mpend || [], recent: prev.recent || [], follow: prev.fstate || {} } : {});
  // Resting orders left over from before a restart could not be watched while the server was down: they are dropped, never graded.
  S.mpend = S.mpend.filter(o => o.done);
  let cool = {}, mcool = 0, curClose = 0, lastGrade = 0, lastTr = 0, feeType = null, feeAt = 0, feeTry = 0, dirty = true, mvoid = 0, src = null, px = 0, last = null;
  const health = { fires: 0, noBook: 0, kalshi: 0 };
  const day = t => new Date(t * 1000).toISOString().slice(0, 10);

  async function watchTrades(now) { lastTr = now; const live = S.mpend.filter(o => !o.done); if (!live.length) return;
    for (const tk of [...new Set(live.map(o => o.tk))].slice(0, 3)) { const mine = live.filter(o => o.tk === tk), from = Math.min(...mine.map(o => o.seen || o.t)), rows = []; let c = '', ok = true;
      for (let p = 0; p < 4; p++) { const j = await gj(`${API}/markets/trades?ticker=${tk}&min_ts=${Math.floor(from)}&limit=1000${c ? '&cursor=' + c : ''}`, 5000); if (!j) { ok = false; break; }
        for (const x of j.trades || []) rows.push({ t: Date.parse(x.created_time) / 1000, taker: x.taker_side, yp: +x.yes_price_dollars, n: +x.count_fp }); c = j.cursor; if (!c || !(j.trades || []).length) break; if (p === 3) ok = false; }
      if (!ok) { // the trade list could not be read in full: an order unwatched for too long is dropped, never guessed
        for (const o of mine) if (now - (o.seen || o.t) > 30) { o.bad = 1; mvoid++; dirty = true; } continue; }
      rows.sort((a, b) => a.t - b.t); health.kalshi = now;
      for (const o of mine) { const since = o.seen || o.t; for (const tr of rows) if (tr.t > since) applyTrade(o, tr);
        o.seen = rows.length ? Math.max(since, rows[rows.length - 1].t) : since; if (now > o.until + 4) { o.done = 1; dirty = true; } } }
    S.mpend = S.mpend.filter(o => !o.bad); }

  async function gradeAll(now) { lastGrade = now; const closes = [...new Set([...S.pending, ...S.mpend].filter(x => x.close + 30 < now).map(x => x.close))].sort().slice(0, 2);
    for (const close of closes) { const bets = S.pending.filter(b => b.close === close), orders = S.mpend.filter(o => o.close === close), resOf = {}; let all = true;
      for (const tk of [...new Set([...bets, ...orders].map(x => x.tk))]) { const j = await gj(`${API}/markets/${tk}`, 8000), res = j && j.market && j.market.result; if (res === 'yes' || res === 'no') resOf[tk] = res; else all = false; }
      const drop = () => { S.pending = S.pending.filter(b => b.close !== close); S.mpend = S.mpend.filter(o => o.close !== close); dirty = true; };
      if (!all) { if (close + 3600 < now) drop(); continue; } // no result an hour later: the whole hour is dropped, not graded
      settleHour(S, day(close), bets, orders, resOf, makerFee(feeType));
      for (const b of bets) { const g = grade(b, resOf[b.tk]); S.recent.unshift({ v: b.v, t: Math.round(b.t), left: b.left, d: b.d, p: b.p, k: b.k, win: g.win, pnl: g.pnl }); } S.recent = S.recent.slice(0, 20);
      drop(); health.kalshi = now; }
    for (const st of [S.stats, S.mstats]) for (const v in st) { const ds = Object.keys(st[v]).sort(); while (ds.length > 90) delete st[v][ds.shift()]; }
    if (closes.length && followStart(S.follow, HSIG.map(s => ({ id: s.id, ...verdict(S.stats[s.id]) })), hourRestVerdict(S.mstats), now).length) dirty = true; }

  async function tick() { const now = Date.now() / 1000, f = feed ? feed() : null;
    if ((S.pending.length || S.mpend.length) && now - lastGrade > 30) await gradeAll(now);
    if (S.mpend.some(o => !o.done) && now - lastTr > 5) await watchTrades(now);
    if ((feeType == null || now - feeAt > 6 * 3600) && now - feeTry > 300) { feeTry = now; const sj = await gj(`${API}/series/${SERIES}`, 8000); if (sj && sj.series && sj.series.fee_type) { feeType = sj.series.fee_type; feeAt = now; } }
    if (!f) return; if (f.src) src = f.src; if (f.px > 0) px = f.px;
    if (f.gap == null || !(f.px > 0) || now - f.t > 2.5 || feeType == null) return; // the fee type must be known before a resting order is counted as free
    const close = hourClose(now), left = close - now; if (left < MINLEFT || left > MAXLEFT) return;
    if (close !== curClose) { curClose = close; cool = {}; mcool = 0; }
    const fired = HSIG.filter(s => Math.abs(f.gap) >= s.TH && !(cool[s.id] && now - cool[s.id] < 60)), rest = fired.length && now - mcool >= 60; if (!fired.length) return;
    for (const s of fired) cool[s.id] = now; if (rest) mcool = now; health.fires++;
    const d = f.gap > 0 ? 1 : -1, tk = rungTicker(close, f.px), k = rungStrike(f.px), book = await gj(`${API}/markets/${tk}/orderbook?depth=10`, 4000);
    if (!book) { health.noBook++; return; } // no such rung this hour (the 5 PM ladder is wider) or Kalshi did not answer: no bet
    const ask = askFromBook(book), bid = bidFromBook(book), t2 = Date.now() / 1000; if (close - t2 < MINLEFT) return; health.kalshi = t2;
    const p = d > 0 ? ask.yes : ask.no, po = d > 0 ? ask.no : ask.yes;
    if (p != null && p >= 0.1 && p <= 0.9) for (const s of fired) { S.pending.push({ v: s.id, tk, k, close, t: +t2.toFixed(1), left: Math.round(close - t2), d, p, po }); last = { v: s.id, d, p, k, t: Math.round(t2) }; dirty = true; }
    if (rest) for (const [v, side] of [['HMG', d > 0 ? 'yes' : 'no'], ['HMGx', d > 0 ? 'no' : 'yes']]) { const b = bid[side]; if (!b || b.p < 0.1 || b.p > 0.9) continue;
      S.mpend.push({ v, tk, close, t: +t2.toFixed(2), until: +(t2 + LIVE).toFixed(2), side, p: b.p, q0: Math.round(b.q), cum: 0, s: 0, e: 0 }); dirty = true; }
    if (S.pending.length > 3000) S.pending = S.pending.slice(-3000); if (S.mpend.length > 1500) S.mpend = S.mpend.slice(-1500); }

  function state() { const now = Date.now() / 1000, c = v => (v >= 0 ? '+' : '') + (v * 100).toFixed(1) + '¢';
    const rows = HSIG.map(s => ({ id: s.id, label: labelOf(s, px), ...verdict(S.stats[s.id]) })), rrows = hourRestVerdict(S.mstats);
    const labels = Object.fromEntries([...rows, ...rrows].map(r => [r.id, r.label]));
    const frows = Object.entries(S.follow).map(([id, F]) => ({ id, label: (labels[id] || id) + (F.kind === 'first' ? ' (first bet of the hour)' : ''), kind: F.kind, since: F.since, at: F.at, ...followVerdict(F), usd: F.usd, dd: F.dd, bets: F.bets })).sort((x, y) => x.since < y.since ? -1 : 1);
    const conf = frows.filter(f => f.status === 'confirmed'), once = [...rows, ...rrows].filter(r => r.status === 'proven' || (r.first && r.first.status === 'proven')), T = rows.reduce((a, r) => (a.n += r.n, a.pnl += r.ev * r.n, a), { n: 0, pnl: 0 }), wnd = Math.max(0, ...rows.map(r => r.wnd), ...rrows.map(r => r.wnd)), mg = rrows[0];
    const text = conf.length ? `${conf.length} test${conf.length > 1 ? 's' : ''} passed twice on the 1-hour market (best ${conf.sort((x, y) => y.ev - x.ev)[0].label}: ${c(conf[0].ev)} each on new bets). Still paper.`
      : once.length ? `${once.map(r => r.label).join('; ')} passed the first check on the 1-hour market. Not proven: a second record from zero has started.`
      : T.n || mg.n ? `No proven edge on the 1-hour market yet: paying the ask ${T.n ? c(T.pnl / T.n) + ` a bet (${T.n} bets)` : 'has no graded bets'}, order at the bid ${mg.n ? c(mg.ev) + ` a fill (${mg.n} fills)` : 'has no fills yet'}, ${wnd} of ${MINWIN} hours.` : 'No graded paper bets yet. The first hour is graded a few minutes after it ends.';
    return { updated: new Date().toISOString(), mode: 'shadow', market: SERIES, started: S.started, leader: src, signals: rows, rest: { rows: rrows, feeType, makerFee: /maker/i.test(feeType || '') ? 'yes' : 'none', live: LIVE, dropped: mvoid },
      follow: { rows: frows, stake: STAKE, tests: HTESTS }, fstate: S.follow, need: { wnd: MINWIN, days: MINDAYS }, hours: wnd, verdict: text, last, waiting: S.pending.length + S.mpend.length,
      health: { fires: health.fires, noBook: health.noBook, kalshiAgo: health.kalshi ? Math.round(now - health.kalshi) : null }, stats: S.stats, mstats: S.mstats, pending: S.pending, mpend: S.mpend, recent: S.recent }; }
  return { tick, state, get dirty() { return dirty; }, clean() { dirty = false; } };
}

// Run by hand: node scripts/lead_hour.mjs [seconds] [out.json]  (runs the lead lab's price feed + this lab for that long; saves nothing unless a file is named)
if (process.argv[1] && process.argv[1].endsWith('lead_hour.mjs')) { const secs = +(process.argv[2] || 120), L = (await import('./lead_lab.mjs')).createLead(null), H = createHour({ feed: () => L.feed() }), end = Date.now() + secs * 1000;
  while (Date.now() < end) { const t0 = Date.now(); await L.tick(); await H.tick(); await new Promise(r => setTimeout(r, Math.max(100, 1000 - (Date.now() - t0)))); }
  const st = H.state(); console.log(JSON.stringify({ leader: st.leader, verdict: st.verdict, last: st.last, health: st.health, fee: st.rest.feeType, pending: st.pending.slice(-6), resting: st.mpend.slice(-6), feed: L.feed() }, null, 1));
  if (process.argv[3]) (await import('node:fs')).writeFileSync(process.argv[3], JSON.stringify(st)); }
