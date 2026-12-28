// Rules for the SPORTSBOOK-COUNTED PICKS test (scripts/book_pick.mjs, v13.49, Dec 28; target T2). Pure functions, also used by the self-test.
// Question: the sportsbook anchor (book_anchor) shows that our model, slid to agree with the sportsbook's line, forecasts ALL lines better
// than the model alone. Tickets are not built from all lines, only from the few legs with the HIGHEST chance. So the question that
// matters for tickets is: if the safest legs of the night are PICKED with the sportsbook counted in, do they hit more often than the
// legs the model picks alone? Same players, same lines, same moment (book_anchor's paired rows, saved before each game's tip).
//
// EVERYTHING BELOW WAS FIXED ON DEC 28 BEFORE THE FIRST RESULT WAS LOOKED AT. A new number = a new id and a record from zero.
//   - Row (from data/sports/book_anchor/DATE.json.gz): [game, player, stat, Kalshi line, model chance, ask, bid, book line,
//     book's chance of the over, model's chance of the over at the book line, got (null = did not play)].
//   - Two ways to rate the same row: 'm' = the model's chance, 'b' = the model slid to the sportsbook's line (book_anchor_lib.slid).
//   - A LEG, per way: for one player and one stat, the HIGHEST Kalshi line whose chance sits in the band (same bands as the model
//     tickets: 90%+ / 80-90% / 70-80%).
//   - PICKS, per way and band and day: the TOP legs with the highest chance, one leg per player (ties: name order). A pick whose
//     player did not play is no bet (Kalshi settles those at a fair price).
//   - NEW DAYS start Dec 28 (FRESH_FROM). Dec 21-27 existed already when this was written: shown as a guide, they never count.
//   - Verdict only at 10 / 20 / 30 new game days: ON when the sportsbook-counted picks have 300+ graded picks, hit more often
//     overall AND in both halves, are ahead on 60%+ of the days the two differ, and the daily gap is 2+ luck units (t by day);
//     also the anchor's own test (book_anchor.json slide) must be PROVEN. Not ON by day 30 = DROPPED for good.
//   - It measures HIT RATE. The paper money at Kalshi's real ask (fee included) is shown next to it and is not part of the verdict.
import { slid, nk } from './book_anchor_lib.mjs';
import { fee } from './price_study_lib.mjs';
export const ID = 'BP1', FRESH_FROM = '2026-12-28', TOP = 10;
export const BANDS = { safest: [0.9, 1.01], safe: [0.8, 0.9], strong: [0.7, 0.8] };
export const BAND_NAMES = { safest: 'Safest (90%+)', safe: 'Safe (80-90%)', strong: 'Strong (70-80%)' };
export const RULE = { checkAt: [10, 20, 30], minPicks: 300, dayShare: 0.6, t: 2 };
export const WAYS = ['m', 'b'];
const r3 = x => +x.toFixed(3);
// chance of a row by one way; null when the row cannot be rated both ways (then neither way may use it)
export function rate(r, way) { const s = slid(r[4], r[8], r[9]); if (s == null || !(r[4] >= 0 && r[4] <= 1)) return null; return way === 'b' ? s : r[4]; }
// the picks of one day for one way: { band: [{ g, p, k, line, c, ask, got }] }
export function picks(rows, way, top = TOP) { const by = new Map();
  for (const r of rows || []) { const c = rate(r, way); if (c == null) continue; const key = nk(r[1]) + '|' + r[2]; if (!by.has(key)) by.set(key, []); by.get(key).push({ g: r[0], p: r[1], k: r[2], line: r[3], c, ask: r[5], got: r.length > 10 ? r[10] : undefined }); }
  const out = {};
  for (const band of Object.keys(BANDS)) { const [lo, hi] = BANDS[band], legs = [];
    for (const ls of by.values()) { const l = ls.filter(x => x.c >= lo && x.c < hi).sort((a, b) => a.line - b.line).pop(); if (l) legs.push(l); }
    legs.sort((a, b) => b.c - a.c || (a.p + a.k < b.p + b.k ? -1 : a.p + a.k > b.p + b.k ? 1 : 0));
    const seen = new Set(), take = []; for (const l of legs) { if (take.length >= top) break; if (seen.has(nk(l.p))) continue; seen.add(nk(l.p)); take.push({ ...l, c: r3(l.c) }); }
    out[band] = take; }
  return out; }
const keyOf = l => nk(l.p) + '|' + l.k + '|' + l.line;
const zero = () => ({ n: 0, hit: 0, said: 0, back: 0, priced: 0 });
const add = (a, l) => { if (l.got == null) return; const h = l.got >= l.line ? 1 : 0; a.n++; a.hit += h; a.said += l.c; if (l.ask > 0 && l.ask < 1) { a.priced++; a.back += h / (l.ask + fee(l.ask)); } };
// one graded day -> tallies per way and band, plus the picks only one way made
export function gradeDay(rows) { const P = { m: picks(rows, 'm'), b: picks(rows, 'b') }, out = { m: {}, b: {}, only: { m: zero(), b: zero() }, same: 0 };
  for (const band of Object.keys(BANDS)) { const km = new Set(P.m[band].map(keyOf)), kb = new Set(P.b[band].map(keyOf));
    for (const w of WAYS) { const a = out[w][band] = zero(); for (const l of P[w][band]) { add(a, l); if (!(w === 'm' ? kb : km).has(keyOf(l))) add(out.only[w], l); else if (w === 'm' && l.got != null) out.same++; } } }
  for (const w of WAYS) out[w].all = Object.keys(BANDS).reduce((s, b) => { for (const k in s) s[k] += out[w][b][k]; return s; }, zero());
  return out; }
const sum = (xs, f) => xs.reduce((s, x) => { const v = f(x); for (const k in s) s[k] += v[k]; return s; }, zero());
const show = a => ({ n: a.n, hit: a.n ? r3(a.hit / a.n) : null, said: a.n ? r3(a.said / a.n) : null, priced: a.priced, back: a.priced ? r3(a.back / a.priced) : null });
// the record over a list of graded days [{ date, g: gradeDay(...) }]
export function tally(days) { const o = { days: days.length, m: {}, b: {} };
  for (const w of WAYS) for (const band of [...Object.keys(BANDS), 'all']) o[w][band] = show(sum(days, d => d.g[w][band]));
  o.only = { m: show(sum(days, d => d.g.only.m)), b: show(sum(days, d => d.g.only.b)) }; o.same = days.reduce((s, d) => s + d.g.same, 0);
  // by day: hit-rate gap (sportsbook-counted minus model alone), all bands together
  const gaps = days.filter(d => d.g.m.all.n && d.g.b.all.n).map(d => d.g.b.all.hit / d.g.b.all.n - d.g.m.all.hit / d.g.m.all.n), diff = gaps.filter(x => Math.abs(x) > 1e-9);
  o.better = diff.filter(x => x > 0).length; o.worse = diff.filter(x => x < 0).length; o.level = gaps.length - diff.length;
  if (gaps.length >= 2) { const mu = gaps.reduce((a, x) => a + x, 0) / gaps.length, sd = Math.sqrt(gaps.reduce((a, x) => a + (x - mu) ** 2, 0) / (gaps.length - 1)); o.t = sd > 0 ? +(mu / (sd / Math.sqrt(gaps.length))).toFixed(2) : 0; } else o.t = null;
  return o; }
// the verdict on the NEW days (in date order). prev = the status already reached ('on' / 'dropped' are kept for good).
export function verdict(fresh, slideStatus, prev) { if (prev && (prev.status === 'on' || prev.status === 'dropped')) return { status: prev.status, at: prev.at, since: prev.since, why: prev.why };
  const n = fresh.length, at = RULE.checkAt.filter(c => c <= n).pop(), last = RULE.checkAt[RULE.checkAt.length - 1];
  if (!at) return { status: 'testing', at: null, why: `${n} of ${RULE.checkAt[0]} new game days` };
  const ds = fresh.slice(0, at), T = tally(ds), hm = at >> 1, h1 = tally(ds.slice(0, hm)), h2 = tally(ds.slice(hm)), rateOf = x => x.n ? x.hit : -1, dif = T.better + T.worse;
  const checks = { picks: T.b.all.n >= RULE.minPicks && T.m.all.n >= RULE.minPicks, overall: rateOf(T.b.all) > rateOf(T.m.all), halves: rateOf(h1.b.all) > rateOf(h1.m.all) && rateOf(h2.b.all) > rateOf(h2.m.all),
    days: dif > 0 && T.better >= RULE.dayShare * dif, luck: T.t != null && T.t >= RULE.t, anchor: slideStatus === 'proven' };
  const pass = Object.values(checks).every(Boolean);
  if (pass) return { status: 'on', at, since: ds[at - 1].date, checks, why: `passed every check at ${at} new game days` };
  if (at >= last) return { status: 'dropped', at, since: ds[at - 1].date, checks, why: `not ahead after ${last} new game days` };
  return { status: 'testing', at, checks, why: `checked at ${at} new game days: not passed yet (next check at ${RULE.checkAt.find(c => c > at)})` }; }
// The whole study. days = [{ date, rows }] graded. prev = last output (keeps a final verdict).
export function buildPick(days, slideStatus, prev) { days = [...days].sort((a, b) => a.date < b.date ? -1 : 1).map(d => ({ date: d.date, g: gradeDay(d.rows) })).filter(d => d.g.m.all.n + d.g.b.all.n > 0);
  const fresh = days.filter(d => d.date >= FRESH_FROM), guide = days.filter(d => d.date < FRESH_FROM), V = verdict(fresh, slideStatus, prev && prev.verdict);
  const byDay = days.map(d => ({ date: d.date, fresh: d.date >= FRESH_FROM, m: [d.g.m.all.hit, d.g.m.all.n], b: [d.g.b.all.hit, d.g.b.all.n], same: d.g.same }));
  const words = V.status === 'on' ? `SWITCHED ON after ${V.at} new game days: the legs picked with the sportsbook counted in hit more often than the model's own picks in every check.`
    : V.status === 'dropped' ? `DROPPED after ${V.at} new game days: counting the sportsbook did not pick better legs than the model alone.`
    : `In test: ${fresh.length} of ${RULE.checkAt[0]} new game days. Nothing uses it yet.`;
  return { id: ID, freshFrom: FRESH_FROM, top: TOP, rule: RULE, status: V.status, verdict: V, words, fresh: tally(fresh), guide: tally(guide), byDay: byDay.slice(-40) }; }
// Tonight (display only): the picks each way from today's paired rows, and whether each pick is in both lists.
export function tonightPicks(rows) { const P = { m: picks(rows, 'm'), b: picks(rows, 'b') }, out = {};
  for (const band of Object.keys(BANDS)) { const km = new Map(P.m[band].map(l => [keyOf(l), l])), mAll = new Map();
    for (const r of rows || []) mAll.set(nk(r[1]) + '|' + r[2] + '|' + r[3], r[4]);
    out[band] = P.b[band].map(l => ({ p: l.p, k: l.k, line: l.line, c: l.c, m: mAll.get(keyOf(l)) ?? null, ask: l.ask, both: km.has(keyOf(l)) ? 1 : 0 })); }
  return out; }

