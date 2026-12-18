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
  const text = !a.posted ? 'No orders yet. The first ones come with the next leader gap.'
    : !ready ? `Still collecting: ${a.n} / ${b.n} / ${d.n} filled orders (on time / 1 s / 3 s late). ${RACEMIN} of each are needed before this says anything.`
    : a.ev <= 0 ? `Since this check began the on-time order itself made ${c(a.ev)} a fill (${a.n} fills), so there is nothing to keep yet; 1 s late ${c(b.ev)}, 3 s late ${c(d.ev)}.`
    : `On time ${c(a.ev)} a fill; about 1 second late ${c(b.ev)}; about 3 seconds late ${c(d.ev)} (same moments, ${a.n} / ${b.n} / ${d.n} fills). ${b.ev >= 0.01 ? (d.ev >= 0.01 ? 'The result does not depend on being first: it holds even 3 seconds late.' : 'It holds when 1 second late, not when 3 seconds late.') : 'A 1-second delay takes it away: this would need a very fast connection to be real.'}`;
  return { started: started || null, need: RACEMIN, rows, ready, verdict: text }; }
