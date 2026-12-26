// BRK CALLS BY KIND, the math (pure functions; used by brk_kinds.mjs and scripts/selftest.mjs). Fable, Dec 26, v13.30.
// Salim (Dec 25): "predict the round". The board's OUR CALL box showed one record for all calls. This grades the call AS A CALL, kind by
// kind: when the robot makes exactly this kind of call (its grade, and what Kalshi charged for our side), how often was it right, how often
// did it HAVE to be right at that price, and what did the same kind do in the past replay on Kalshi's stored prices.
// Counted like brk_live_check / brk_replay so the numbers compare: $10 a bet, fee rounded up on the order, cents per contract after the fee.
// THE KINDS AND THE BAR WERE FIXED BEFORE ANY KIND'S RESULT WAS LOOKED AT (same cuts as the replay has had since Dec 16). Do not change
// them after seeing results: 25 kinds are looked at, so one or two will look good by luck alone. That is why PAYS also needs the past replay.
import { cents } from './brk_live_lib.mjs';
export const BANDS = ['under 40c', '40-59c', '60-74c', '75c+'], GRADES = ['A', 'B', 'C'], MINS = ['minute 2-3', 'minute 4-5', 'minute 6-7', 'minute 8-10'];
export const band = p => p < 0.4 ? BANDS[0] : p < 0.6 ? BANDS[1] : p < 0.75 ? BANDS[2] : BANDS[3];
export const minBand = m => m == null ? null : m <= 3 ? MINS[0] : m <= 5 ? MINS[1] : m <= 7 ? MINS[2] : MINS[3];
export const kindId = (grade, price) => grade + '|' + band(price);
export const RULE = { few: 100, n: 300, days: 10, cents: 1, t: 2 };
const r1 = x => x == null || !isFinite(x) ? null : Math.round(x * 10) / 10, r2 = x => x == null || !isFinite(x) ? null : Math.round(x * 100) / 100;
const mean = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : null;
// one group of settled calls -> its numbers. rows: [{ p, win, t (ms) }] in any order
export function stat(rows) { const a = [...rows].sort((x, y) => x.t - y.t), n = a.length; if (!n) return { n: 0 };
  const c = a.map(r => cents(r.p, r.win).c), m = mean(c), sd = n > 1 ? Math.sqrt(c.reduce((s, v) => s + (v - m) ** 2, 0) / (n - 1)) : 0, h = Math.floor(n / 2), won = a.filter(r => r.win).length;
  return { n, won, win: r1(100 * won / n), price: r1(100 * mean(a.map(r => r.p))), need: r1(100 * won / n - m), cents: r2(m), half: n >= 2 ? [r2(mean(c.slice(0, h))), r2(mean(c.slice(h)))] : null,
    t: sd > 0 ? r2(m / (sd / Math.sqrt(n))) : 0, days: new Set(a.map(r => new Date(r.t).toISOString().slice(0, 10))).size }; }
// the verdict for one kind. past = the same kind in the past replay ({ n, cents } or null)
export function status(s, past) { if (!s || !s.n || s.n < RULE.few) return 'few';
  const good = s.cents >= RULE.cents && s.half && s.half[0] > 0 && s.half[1] > 0 && s.t >= RULE.t;
  if (good && s.n >= RULE.n && s.days >= RULE.days && past && past.n >= RULE.n && past.cents > 0) return 'pays';
  if (good) return 'lead'; if (s.cents < 0 && s.t <= -RULE.t) return 'loses'; return 'open'; }
// ledger: [[ticker, side, price, time ms, grade, zone break 0/1, minute, result]]   replay: [[ticker, side, minute, grade, break, ask, won]] or null
// keepPast: the 'past' part of the last output, used when the replay's bets are not on this machine (only the nightly run has them)
export function kinds(ledger, replay, keepPast) {
  const live = (ledger || []).filter(x => x && x[7] && x[2] > 0 && x[3]).map(x => ({ p: x[2], t: x[3], g: x[4] || '', brk: x[5] ? 1 : 0, min: x[6], win: x[7] === x[1] }));
  const cuts = [['grade', GRADES, r => r.g], ['price', BANDS, r => band(r.p)], ['minute', MINS, r => minBand(r.min)], ['break', ['zone break', 'no zone break'], r => r.brk ? 'zone break' : 'no zone break'],
    ['kind', GRADES.flatMap(g => BANDS.map(b => g + '|' + b)), r => r.g + '|' + band(r.p)]];
  let past = keepPast || null;
  if (replay && replay.length) { const rp = replay.map(x => ({ p: x[5], t: 0, g: x[3], brk: x[4] ? 1 : 0, min: x[2], win: !!x[6] })), ps = a => { if (!a.length) return { n: 0 }; const c = a.map(r => cents(r.p, r.win).c); return { n: a.length, win: r1(100 * a.filter(r => r.win).length / a.length), cents: r2(mean(c)) }; };
    past = { n: rp.length, all: ps(rp) }; for (const [name, keys, f] of cuts) { past[name] = {}; for (const k of keys) past[name][k] = ps(rp.filter(r => f(r) === k)); } }
  const out = { calls: live.length, waiting: (ledger || []).length - live.length, from: live.length ? new Date(Math.min(...live.map(r => r.t))).toISOString().slice(0, 10) : null, to: live.length ? new Date(Math.max(...live.map(r => r.t))).toISOString().slice(0, 10) : null,
    all: stat(live), rule: RULE, looked: 0, pays: [], leads: [], loses: [] };
  out.all.past = past && past.all ? past.all : null; out.all.status = status(out.all, out.all.past);
  for (const [name, keys, f] of cuts) { out[name] = keys.map(k => { const s = stat(live.filter(r => f(r) === k)), p = past && past[name] && past[name][k] && past[name][k].n ? past[name][k] : null, st = status(s, p);
      out.looked++; const lab = (name === 'kind' ? 'grade ' + k.replace('|', ' at ') : name === 'grade' ? 'grade ' + k : k); if (st === 'pays') out.pays.push(lab); else if (st === 'lead') out.leads.push(lab); else if (st === 'loses') out.loses.push(lab);
      return { k, ...s, past: p, status: st }; }); }
  out.past = past;
  const A = out.all, sg = v => (v >= 0 ? '+' : '') + v.toFixed(1);
  out.plain = !A.n ? 'No settled calls yet.' : `${A.n} settled calls, ${out.from} to ${out.to}: right ${Math.round(A.win)} of 100; at Kalshi's prices they had to be right ${Math.round(A.need)} of 100, so ${sg(A.cents)}c per $1 contract on paper` +
    (A.past ? ` (past replay on Kalshi's stored prices: ${sg(A.past.cents)}c on ${A.past.n} calls)` : '') + '. ' +
    (out.pays.length ? 'Kinds that pass the full bar (live AND past replay): ' + out.pays.join(', ') + '.' : 'No kind of call passes the full bar (300+ calls on 10+ days, +1c, both halves up, clear of luck, AND up in the past replay).') +
    (out.leads.length ? ' Ahead live but not proven: ' + out.leads.join(', ') + '.' : '') + (out.loses.length ? ' Losing: ' + out.loses.join(', ') + '.' : '');
  return out; }
