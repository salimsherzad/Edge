// REST LAB (v12.26, Dec 13, Fable builder, target T3): the "wait at the bid instead of paying the ask" paper test.
// Why: every Kalshi 15-min idea so far lost by about the cost of getting in: the 1c gap between bid and ask plus Kalshi's taker fee
// (about 2c near 50c). An order that RESTS at the bid pays neither on this market (the series fee type is checked live; a maker fee is
// charged here if Kalshi ever lists one). The catch: a resting order is filled only when somebody sells into it, and that is more often
// right before the price drops ("only the losers fill"). This file measures exactly that, honestly.
// Fill rules (same code for the live lab and for the past-data test research/kalshi_lead/maker_test.mjs):
//  - an order rests at the best bid for LIVE seconds, behind everything that was already waiting at that price (q0 contracts);
//  - STRICT fill (the record): a real trade went THROUGH our price (a seller accepted less), or sellers sold more at our price than was
//    waiting ahead of us. Orders ahead that were cancelled are not credited, so real fills are somewhat more frequent than this;
//  - EASY fill (shown next to it): any real trade at our price. Real life sits between the two.
//  - filled = bought at our price, held to the close, graded with Kalshi's own result. Not filled = no bet, nothing won or lost.
// Read-only, PAPER only, SHADOW mode: nothing here places or changes an order.
import { addWindow, verdict, judge, MINWIN, MINDAYS } from './lead_lab.mjs';
const r4 = v => +(+v).toFixed(4), EPS = 1e-6;
export const LIVE = 60, LAT = 0.3; // seconds an order rests; seconds before our order could be in the queue
export const makerFee = feeType => /maker/i.test(feeType || '') ? (p => Math.ceil(0.0175 * p * (1 - p) * 100) / 100) : (() => 0);
// Best bid + contracts waiting there, per side (Kalshi's book lists bids only).
export function bidFromBook(ob) { const o = ob && (ob.orderbook_fp || ob.orderbook) || {}; const best = L => { let m = null; for (const x of L || []) { const p = +x[0], q = +x[1]; if (q > 0 && (m == null || p > m.p)) m = { p: r4(p), q }; } return m; };
  return { yes: best(o.yes_dollars), no: best(o.no_dollars) }; }
// order = { side: 'yes'|'no', p, q0, t, until, cum, s (strict fill 0/1), e (easy fill 0/1) }; trade = { t, taker: 'yes'|'no', yp (YES price), n }
// A taker who buys NO sells into the resting YES bids at that YES price; a taker who buys YES sells into the NO bids at 1 - YES price.
export function applyTrade(o, tr) { if (tr.t <= o.t + LAT || tr.t > o.until) return o; if (tr.taker === o.side) return o;
  const px = o.side === 'yes' ? tr.yp : 1 - tr.yp; // the price the resting bid on our side got
  if (px < o.p - EPS) { o.s = 1; o.e = 1; } else if (Math.abs(px - o.p) <= EPS) { o.e = 1; o.cum = (o.cum || 0) + tr.n; if (o.cum > (o.q0 || 0)) o.s = 1; }
  return o; }
export const gradeFill = (o, res, mfee) => { const win = (o.side === res) ? 1 : 0; return { win, p: o.p, pnl: r4(win - o.p - mfee(o.p)), ctl: null }; };
// Day row per stream: the lead-lab row (strict fills) + o = orders posted, qs = contracts ahead (sum), easy fills {ln, lw, lp, lpnl}.
export const newRow = () => ({ n: 0, w: 0, p: 0, pnl: 0, q: 0, c: 0, cn: 0, wn: 0, gs2: 0, gsn: 0, gn2: 0, o: 0, qs: 0, ln: 0, lw: 0, lp: 0, lpnl: 0 });
export function addOrders(r, orders, res, mfee) { // all of one stream's orders in one settled window
  r.o += orders.length; for (const o of orders) r.qs = r4(r.qs + (o.q0 || 0));
  addWindow(r, orders.filter(o => o.s).map(o => gradeFill(o, res, mfee)));
  for (const o of orders) if (o.e) { const g = gradeFill(o, res, mfee); r.ln++; r.lw += g.win; r.lp = r4(r.lp + o.p); r.lpnl = r4(r.lpnl + g.pnl); }
  return r; }
// The streams. "x" = the opposite side at the same moment (the control of its partner).
export const STREAMS = [
  { id: 'MC', label: 'Every minute, both sides', pair: null },
  { id: 'MJ', label: 'With the jump', pair: 'MJx' }, { id: 'MJx', label: 'Against the jump', pair: 'MJ' },
  { id: 'MG', label: 'With the leader gap', pair: 'MGx' }, { id: 'MGx', label: 'Against the leader gap', pair: 'MG' },
  { id: 'MB', label: 'Side with more buyers waiting (top 3 prices)', pair: 'MBx' }, { id: 'MBx', label: 'Side with fewer buyers waiting (top 3 prices)', pair: 'MB' }];
export function restVerdict(stats) { const base = {}; for (const s of STREAMS) base[s.id] = verdict((stats || {})[s.id]);
  return STREAMS.map(s => { const v = base[s.id], days = (stats || {})[s.id] || {}, T = Object.values(days).reduce((a, r) => (a.o += r.o || 0, a.qs += r.qs || 0, a.ln += r.ln || 0, a.lw += r.lw || 0, a.lpnl += r.lpnl || 0, a), { o: 0, qs: 0, ln: 0, lw: 0, lpnl: 0 });
    const ctl = s.pair ? base[s.pair].ev : 0, enough = v.wnd >= MINWIN && v.days >= MINDAYS;
    return { id: s.id, label: s.label, posted: T.o, n: v.n, fill: T.o ? r4(v.n / T.o) : null, wnd: v.wnd, days: v.days, won: v.won, price: v.price, ev: v.ev, per: T.o ? r4(v.ev * v.n / T.o) : 0, half: v.half, ctl: r4(ctl), t: v.t,
      status: judge(enough, v.ev, v.half, ctl, v.t), queue: T.o ? Math.round(T.qs / T.o) : null, easy: { n: T.ln, fill: T.o ? r4(T.ln / T.o) : null, won: T.ln ? r4(T.lw / T.ln) : null, ev: T.ln ? r4(T.lpnl / T.ln) : 0 } }; }); }

// SPEED CHECK (v12.71, Dec 18, Fable builder, T3): what the paper record above cannot know - how much of a resting stream's result is left
// when our order arrives LATE. The paper order joins the queue 0.3 s after the signal; a real one needs a round trip to Kalshi, and other
// robots see the same gap. So for every "leader gap" moment (MG / MGx) the lab also keeps three more paper orders on the same side:
// '+0' = a copy of the on-time order (so all three cover the same moments), '+1' and '+3' = a NEW order left about 1 and 3 seconds later
// at the best bid of THAT moment, behind the queue of THAT moment (the book is read again). Same fill rules, same grading.
// Measurement only: these ids are not in STREAMS, so they can never be PROVEN, followed or called, and MG's own record is not touched.
export const RACE = [0, 1, 3], RACEOF = ['MG', 'MGx'], RACEMIN = 100, raceId = (v, late) => `${v}+${late}`;
// Extra columns on a race day row: lt = seconds after the on-time order (sum), mv = how far the best bid had moved by then (sum, dollars),
// up / dn = orders where the bid was already higher / lower.
export function addRace(r, orders) { for (const o of orders) { r.lt = r4((r.lt || 0) + (o.lt || 0)); r.mv = r4((r.mv || 0) + (o.mv || 0)); if (o.mv > EPS) r.up = (r.up || 0) + 1; else if (o.mv < -EPS) r.dn = (r.dn || 0) + 1; } return r; }
export function raceVerdict(stats, started) { const c = v => (v >= 0 ? '+' : '') + (v * 100).toFixed(1) + '¢';
  const rows = []; for (const base of RACEOF) for (const late of RACE) { const days = (stats || {})[raceId(base, late)] || {}, v = verdict(days), T = Object.values(days).reduce((a, r) => (a.o += r.o || 0, a.lt += r.lt || 0, a.mv += r.mv || 0, a.up += r.up || 0, a.dn += r.dn || 0, a), { o: 0, lt: 0, mv: 0, up: 0, dn: 0 });
    rows.push({ id: raceId(base, late), base, late, posted: T.o, n: v.n, fill: T.o ? r4(v.n / T.o) : null, wnd: v.wnd, days: v.days, won: v.won, price: v.price, ev: v.ev, t: v.t, lateS: T.o ? +(T.lt / T.o).toFixed(2) : null, move: T.o ? r4(T.mv / T.o) : null, up: T.o ? r4(T.up / T.o) : null, dn: T.o ? r4(T.dn / T.o) : null }); }
  const [a, b, d] = RACE.map(l => rows.find(r => r.base === RACEOF[0] && r.late === l)), ready = [a, b, d].every(r => r.n >= RACEMIN);
  // v12.80: the words use the delay really measured (the "1 s" copy lands about 2 s late, the "3 s" copy about 4 s late), never the planned one.
  const sec = r => Math.max(1, Math.round(r.lateS || r.late)), s1 = sec(b), s3 = sec(d), pl = n => `${n} second${n > 1 ? 's' : ''}`;
  const text = !a.posted ? 'No orders yet. The first ones come with the next leader gap.'
    : !ready ? `Still collecting: ${a.n} / ${b.n} / ${d.n} filled orders (on time / 1 s / 3 s late). ${RACEMIN} of each are needed before this says anything.`
    : a.ev <= 0 ? `Since this check began the on-time order itself made ${c(a.ev)} a fill (${a.n} fills), so there is nothing to keep yet; about ${pl(s1)} late ${c(b.ev)}, about ${pl(s3)} late ${c(d.ev)}.`
    : `On time ${c(a.ev)} a fill; about ${pl(s1)} late ${c(b.ev)}; about ${pl(s3)} late ${c(d.ev)} (same moments, ${a.n} / ${b.n} / ${d.n} fills). ${b.ev >= 0.01 ? (d.ev >= 0.01 ? `The result does not depend on being first: it holds even ${pl(s3)} late.` : `It holds when ${pl(s1)} late, not when ${pl(s3)} late.`) : `A ${s1}-second delay takes it away: this would need a very fast connection to be real.`}`;
  return { started: started || null, need: RACEMIN, rows, ready, verdict: text }; }

// CANCEL CHECK (v13.64, Dec 31, Fable builder, T3): does the leader-gap order do better when it is CANCELLED once the leader turns against it?
// A waiting order is filled most easily right before the price drops. A replay on past trades (research/mg_var, Dec 19-30) could not rebuild
// the live gap moments well enough to settle it (323 orders where the live lab left 1,242), but cancelling was the one version ahead of the
// plain order there (+1.2c per order, not more than luck). So it is measured here, where the order book and the queue are real: at every
// leader-gap moment the lab keeps one more paper copy of the MG / MGx order ('MG~C' / 'MGx~C'). The copy is cancelled when the leader's
// price has moved CXL/10000 or more against its side since it was left; the cancel needs CXLLAT seconds to land (fills until then count).
// Compared with the on-time copy 'MG+0' of the speed check on the same days (the day the check started is left out: it is not a whole day).
// Rule fixed before the first order: HELPS = 7+ whole days and CXLMIN+ fills each, more per order left than the plain order overall AND on
// at least 70% of the days; NO HELP = the same amount of data without that. Measurement only: these ids are not in STREAMS, so they can
// never be PROVEN, followed or called. If it HELPS, the next step is a new frozen stream of its own (never a change to MG's record).
export const CXL = 3, CXLLAT = 1, CXLOF = ['MG', 'MGx'], CXLMIN = 300, CXLDAYS = 7, CXLSHARE = 0.7, cxlId = v => v + '~C';
export const cancelDue = (o, leadNow) => o.ref > 0 && leadNow > 0 && (o.side === 'yes' ? 1 : -1) * Math.log(leadNow / o.ref) * 1e4 <= -CXL;
export function cancelVerdict(stats, started) { const c = v => (v >= 0 ? '+' : '') + (v * 100).toFixed(1) + '¢', d0 = started ? String(started).slice(0, 10) : null;
  const rows = []; for (const base of CXLOF) { const C = (stats || {})[cxlId(base)] || {}, P = (stats || {})[raceId(base, 0)] || {}, ds = Object.keys(C).filter(d => d0 && d > d0 && P[d]).sort(), T = [{ o: 0, n: 0, pnl: 0 }, { o: 0, n: 0, pnl: 0 }]; let better = 0, cut = 0;
    for (const d of ds) { [C[d], P[d]].forEach((r, i) => { T[i].o += r.o || 0; T[i].n += r.n || 0; T[i].pnl += r.pnl || 0; }); cut += C[d].cx || 0; if ((C[d].o ? C[d].pnl / C[d].o : 0) > (P[d].o ? P[d].pnl / P[d].o : 0)) better++; }
    const f = x => ({ posted: x.o, n: x.n, fill: x.o ? r4(x.n / x.o) : null, ev: x.n ? r4(x.pnl / x.n) : 0, per: x.o ? r4(x.pnl / x.o) : 0 });
    rows.push({ base, days: ds.length, better, cancelled: T[0].o ? r4(cut / T[0].o) : null, cancel: f(T[0]), plain: f(T[1]) }); }
  const a = rows[0], ready = a.days >= CXLDAYS && a.cancel.n >= CXLMIN && a.plain.n >= CXLMIN, helps = ready && a.cancel.per > a.plain.per && a.better >= CXLSHARE * a.days;
  const text = !a.cancel.posted ? 'No whole day counted yet. The first one is the day after this check started.'
    : !ready ? `Still collecting: ${a.days} of ${CXLDAYS} whole days, ${a.cancel.n} / ${a.plain.n} filled orders (with cancel / without; ${CXLMIN} of each needed). So far ${c(a.cancel.per)} per order left with the cancel, ${c(a.plain.per)} without.`
    : `${helps ? 'Cancelling HELPS' : 'Cancelling does NOT help'}: ${c(a.cancel.per)} per order left with the cancel, ${c(a.plain.per)} without (same moments, ${a.days} days; better on ${a.better} of them). ${Math.round((a.cancelled || 0) * 100)}% of the orders were cancelled.`;
  return { started: started || null, need: { fills: CXLMIN, days: CXLDAYS, share: CXLSHARE }, rows, ready, helps, verdict: text }; }

// TIME TO KALSHI (v12.80, Dec 20, Fable builder, T3): the speed check above says how much of the result is left when an order is LATE.
// This says how late ours would really be: every order-book read the lab already makes is timed (request sent -> answer back, from the
// server that would send the order). A real order needs about one such trip more than the paper order (which is placed right after its
// own book read). Kept as counts per day in fixed time bands, so the file stays small; a read that fails or takes over 4 s counts as failed.
// It times a public READ; no order is ever sent, and a real order may take somewhat longer. Measurement only: no call, no stream changes.
export const LINKB = [100, 200, 300, 500, 750, 1000, 1500, 2000, 3000, 4000], LINKMIN = 500, LINKDAYS = 30; // band upper edges, ms
export function addLink(days, d, ms) { const r = days[d] || (days[d] = { n: 0, f: 0, s: 0, b: LINKB.map(() => 0) });
  if (ms == null || !(ms >= 0) || ms > LINKB[LINKB.length - 1]) r.f++; else { r.n++; r.s += Math.round(ms); r.b[LINKB.findIndex(e => ms <= e)]++; }
  const ds = Object.keys(days).sort(); while (ds.length > LINKDAYS) delete days[ds.shift()]; return days; }
// race = raceVerdict(...) (optional). Times are the UPPER edge of the band a read fell in, so they are never understated.
export function linkVerdict(days, race) { const T = { n: 0, f: 0, s: 0, b: LINKB.map(() => 0) }, ds = Object.keys(days || {}).sort();
  for (const d of ds) { const r = days[d]; T.n += r.n || 0; T.f += r.f || 0; T.s += r.s || 0; (r.b || []).forEach((v, i) => T.b[i] += v || 0); }
  const q = p => { if (!T.n) return null; let c = 0; for (let i = 0; i < LINKB.length; i++) { c += T.b[i]; if (c >= p * T.n) return LINKB[i] / 1000; } return LINKB[LINKB.length - 1] / 1000; };
  const all = T.n + T.f, over = ms => T.n ? r4(T.b.reduce((a, v, i) => a + (LINKB[i] > ms ? v : 0), 0) / T.n) : null, ready = T.n >= LINKMIN;
  const out = { days: ds.length, from: ds[0] || null, n: T.n, failed: T.f, failShare: all ? r4(T.f / all) : null, avg: T.n ? +(T.s / T.n / 1000).toFixed(2) : null, med: q(0.5), p90: q(0.9), p99: q(0.99), over1: over(1000), over2: over(2000), need: LINKMIN, ready,
    bands: LINKB.map((e, i) => ({ to: e / 1000, share: T.n ? r4(T.b[i] / T.n) : 0 })) };
  const s = v => (v < 1 ? v.toFixed(1) : String(+v.toFixed(1))) + ' s', c = v => (v >= 0 ? '+' : '') + (v * 100).toFixed(1) + '¢';
  let text, fits = null;
  if (!T.n && !T.f) text = 'No reads timed yet.';
  else if (!ready) text = `Still timing: ${T.n} of ${LINKMIN} reads of Kalshi so far.`;
  else { text = `Our server gets an answer from Kalshi in under ${s(out.med)} half of the time and under ${s(out.p90)} 9 times out of 10 (${T.n} reads on ${ds.length} day${ds.length > 1 ? 's' : ''}; ${(out.failShare * 100).toFixed(1)}% failed).`;
    const rows = race && race.ready ? (race.rows || []).filter(r => r.base === RACEOF[0]) : [], on = rows.find(r => !r.late), late = rows.filter(r => r.late && r.lateS > 0).sort((x, y) => x.lateS - y.lateS);
    if (on && on.ev > 0 && late.length) { const cover = late.find(r => r.lateS >= out.p90); // the first tested delay that is at least as long as our slow case
      if (!cover) { fits = false; text += ` That is slower than the longest delay the speed check covers (${s(late[late.length - 1].lateS)}), so it cannot say if a real order would keep the result.`; }
      else if (late.filter(r => r.lateS <= cover.lateS).every(r => r.ev >= 0.01)) { fits = true; text += ` A real order would be about that much later than the paper one. The speed check kept the result at ${s(cover.lateS)} late (${c(cover.ev)} a fill), so speed is not what stands between this paper result and a real one.`; }
      else { fits = false; text += ` At a delay like that the speed check did not keep the result (${c(cover.ev)} a fill at ${s(cover.lateS)} late): paper only, it would need a faster connection than ours.`; } }
    text += ' This times a read; no order is ever sent, and a real order can take a little longer.'; }
  return { ...out, fits, verdict: text }; }

// TRUE GAP CHECK (v13.70, Jan 1, Fable builder, T3): is the "leader gap" a real gap, or Coinbase's own move that we saw late?
// The one live lead (MG: an order waiting at the bid when the big exchange is ahead of Coinbase) reads Coinbase from a page that is a
// saved copy, about a second old (measured Dec 31). So the "gap" is a mix of two different things: (T) the big exchange really moved and
// Coinbase had NOT followed yet, and (S) Coinbase HAD already moved and only our copy of its price was old. They mean different things:
// T is a lead that the Kalshi price may not know yet; S is a move every robot with a live feed has already seen.
// So at every leader-gap moment the lab also reads Coinbase's newest trade from its live stream (scripts/cb_ws.mjs) and keeps one more
// paper copy of the MG / MGx order, filed under the part the moment belongs to: 'MG=T' / 'MGx=T' when the gap is still GT/10000 or more
// on the signal's side with the live price, 'MG=S' / 'MGx=S' when it is not. Same moment, same price, same place in line, same fills and
// grading as the MG order itself. No live price at that moment (line down, or heard nothing for GTALIVE seconds) = no copy, never a guess.
// Rule fixed before the first order: whole days only (the start day is left out); a verdict needs GTDAYS+ whole days and GTMIN+ fills in
// EACH part. A part "makes money" = +1c or more a fill after fees AND more than its other side ('x'). Verdict: TRUE GAP (only T makes
// money), SEEN LATE (only S), BOTH, NEITHER. Measurement only: these ids are not in STREAMS, so they can never be PROVEN, followed or
// called, and MG's own record is not touched. If TRUE GAP: the next step is a new frozen stream on the live-price gap, with its own bar.
export const GT = 3, GTALIVE = 3, GTOF = ['MG', 'MGx'], GTPARTS = ['T', 'S'], GTMIN = 150, GTDAYS = 7, gtId = (v, part) => `${v}=${part}`;
// d = side of the signal (+1 leader above Coinbase, -1 below), g = the gap the lab saw (1/10000s, its usual gap already taken off),
// cached = the Coinbase price the lab read from the page, fresh = Coinbase's newest trade from the live stream.
export const gtGap = (g, cached, fresh) => g + Math.log(cached / fresh) * 1e4; // the same gap, measured against the live Coinbase price
export const gtTag = (d, g, cached, fresh) => g == null || !(cached > 0) || !(fresh > 0) || !d ? null : (d > 0 ? 1 : -1) * gtGap(g, cached, fresh) >= GT ? 'T' : 'S';
// Extra columns on a true-gap day row: lg = how far the page was from the live price (sum, 1/10000s), ag = age of Coinbase's newest trade (sum, s).
export function addGt(r, orders) { for (const o of orders) { r.lg = r4((r.lg || 0) + (o.lg || 0)); r.ag = r4((r.ag || 0) + (o.ag || 0)); } return r; }
export function gapVerdict(stats, started, feed) { const c = v => (v >= 0 ? '+' : '') + (v * 100).toFixed(1) + '¢', d0 = started ? String(started).slice(0, 10) : null;
  const whole = id => { const D = (stats || {})[id] || {}, out = {}; for (const d of Object.keys(D)) if (d0 && d > d0) out[d] = D[d]; return out; };
  const one = id => { const D = whole(id), v = verdict(D), T = Object.values(D).reduce((a, r) => (a.o += r.o || 0, a.lg += r.lg || 0, a.ag += r.ag || 0, a), { o: 0, lg: 0, ag: 0 });
    return { posted: T.o, n: v.n, fill: T.o ? r4(v.n / T.o) : null, won: v.won, price: v.price, ev: v.ev, t: v.t, days: Object.keys(D).length, lag: T.o ? +(T.lg / T.o).toFixed(2) : null, age: T.o ? +(T.ag / T.o).toFixed(2) : null }; };
  const rows = GTPARTS.map(part => { const a = one(gtId(GTOF[0], part)), x = one(gtId(GTOF[1], part)); return { part, ...a, other: { posted: x.posted, n: x.n, ev: x.ev }, good: a.ev >= 0.01 && a.ev > x.ev }; });
  const [T, S] = rows, days = new Set(GTPARTS.flatMap(p => Object.keys(whole(gtId(GTOF[0], p))))).size, posted = T.posted + S.posted, share = posted ? r4(T.posted / posted) : null;
  const ready = days >= GTDAYS && T.n >= GTMIN && S.n >= GTMIN, result = !ready ? null : T.good && S.good ? 'both' : T.good ? 'true' : S.good ? 'late' : 'neither';
  const pc = share == null ? null : Math.round(share * 100), mix = pc == null ? '' : `${pc}% of the gap moments were a true gap (Coinbase had not moved yet); in the other ${100 - pc}% Coinbase had already moved and only our copy of its price was old.`;
  const luck = r => r.t >= 2 ? '' : ' (not yet more than luck)';
  const text = feed && feed.ok === false ? 'This server cannot open Coinbase\'s live stream, so nothing is counted here.'
    : !posted ? (started ? 'No whole day counted yet. The first one is the day after this check started.' : 'Not started yet. The first copy comes with the next leader gap while the live Coinbase line is up.')
    : !ready ? `Still collecting: ${days} of ${GTDAYS} whole days, ${T.n} / ${S.n} filled orders (true gap / seen late; ${GTMIN} of each needed). ${mix} So far ${c(T.ev)} a fill on true gaps, ${c(S.ev)} when Coinbase had already moved.`
    : result === 'true' ? `TRUE GAP: the order made ${c(T.ev)} a fill when Coinbase really had not moved yet${luck(T)} and ${c(S.ev)} when it already had. ${mix} The lead is the real gap.`
    : result === 'late' ? `SEEN LATE: the order made ${c(S.ev)} a fill when Coinbase had already moved${luck(S)} and only ${c(T.ev)} on true gaps. ${mix} So what pays is a move every robot with a live feed has seen, not a lead.`
    : result === 'both' ? `BOTH parts made money: ${c(T.ev)} a fill on true gaps${luck(T)}, ${c(S.ev)} when Coinbase had already moved${luck(S)}. ${mix}`
    : `NEITHER part made money: ${c(T.ev)} a fill on true gaps, ${c(S.ev)} when Coinbase had already moved (each must make +1¢ and beat its other side). ${mix}`;
  return { started: started || null, need: { fills: GTMIN, days: GTDAYS }, fixed: { gap: GT, alive: GTALIVE }, rows, days, share, ready, result, feed: feed || null, verdict: text }; }
