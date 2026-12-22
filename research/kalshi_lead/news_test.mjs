// NEWS-MINUTE TEST (Fable builder, Dec 22, T3 NEXT 2): big US reports (CPI, jobs, Fed, PCE, GDP; smaller: jobless claims, retail sales)
// come out exactly when a Kalshi 15-minute Bitcoin window opens (8:30 AM / 2:00 PM New York). Does Kalshi's price in that window, or in
// the window right after, leave something on the table? Release minutes: data/news_cal.json (scripts/news_cal.mjs, Kalshi's own economic
// markets + the BEA release file). Prices: every settled KXBTC15M window with Kalshi's real 1-minute ask / bid (research/kalshi_lab/fetch.mjs).
//
// THE RULES WERE WRITTEN DOWN BEFORE THE FIRST RUN (three ideas, each with its opposite side as the control = 6 rows, nothing tuned):
//  N1 / N1x  one minute after the report: buy the side Kalshi has in front (N1) or the side behind (N1x), at the real ask, hold.
//  N3 / N3x  the same three minutes after the report.
//  ND / NDx  the NEXT window (opens 15 minutes after the report), one minute in: buy the side the report window ended on (ND, "the move
//            carries on") or the other side (NDx, "it comes back").
// Only asks 10-90c, fee rounded up per contract, graded with Kalshi's own result. One report = one bet = one unit for the luck check.
// Next to every row: the same rule on ordinary windows (no report within the hour before) and on the same clock time on days with no report.
// BAR, fixed before the run: 40+ reports with a bet, of which 15+ NEW ones (after FRESH_FROM), +1c or more a bet, both halves above zero,
// the new reports alone above zero, ahead of its opposite side AND of the same rule on ordinary windows, t >= 2. Fewer reports = "too few".
// There are only about 8 such reports a month, so this takes months: the nightly run adds each new report by itself and grades it.
// Run: node scripts/news_cal.mjs && node research/kalshi_lab/fetch.mjs && node research/kalshi_lead/news_test.mjs
import fs from 'node:fs'; import zlib from 'node:zlib';
import { fee } from '../../scripts/lead_lab.mjs';
import { etHM, SLOTS } from '../../scripts/news_cal.mjs';
const KD = new URL('../kalshi_lab/data/', import.meta.url).pathname, ROOT = new URL('../../', import.meta.url).pathname;
const loadK = n => fs.existsSync(KD + n) ? JSON.parse(fs.readFileSync(KD + n)) : JSON.parse(zlib.gunzipSync(fs.readFileSync(KD + n + '.gz')));
export const FRESH_FROM = '2026-12-22', NEED = { events: 40, fresh: 15 };
export const RULES = [
  { id: 'N1', pair: 'N1x', label: '1 minute after the report: buy the side in front' }, { id: 'N1x', pair: 'N1', label: '1 minute after the report: buy the side behind' },
  { id: 'N3', pair: 'N3x', label: '3 minutes after the report: buy the side in front' }, { id: 'N3x', pair: 'N3', label: '3 minutes after the report: buy the side behind' },
  { id: 'ND', pair: 'NDx', label: 'Next 15 minutes: bet the move carries on' }, { id: 'NDx', pair: 'ND', label: 'Next 15 minutes: bet it comes back' }];
// One paper bet: market m = { o, c (seconds), res, cm: Map(end second -> [end, yes ask, yes bid, ...]) }. dir +1 = UP (YES), -1 = DOWN (NO).
export function betAt(m, at, dir) { const c = m && m.cm.get(at); if (!c || !(c[1] > 0) || !(c[2] > 0) || !dir) return null; const p = dir > 0 ? c[1] : +(1 - c[2]).toFixed(4); if (!(p >= 0.1 && p <= 0.9)) return null;
  const win = (dir > 0) === (m.res === 'yes') ? 1 : 0; return { p, win, pnl: +(win - p - fee(p)).toFixed(4) }; }
export function leaderAt(m, at) { const c = m && m.cm.get(at); if (!c || !(c[1] > 0) || !(c[2] > 0)) return 0; const mid = (c[1] + c[2]) / 2; return mid > 0.5 ? 1 : mid < 0.5 ? -1 : 0; }
// All six bets for one report window m0 and the window after it m1 (either can be missing).
export function betsFor(m0, m1) { const out = {}; if (m0) for (const [id, s] of [['N1', 60], ['N3', 180]]) { const d = leaderAt(m0, m0.o + s); out[id] = betAt(m0, m0.o + s, d); out[id + 'x'] = betAt(m0, m0.o + s, -d); }
  if (m0 && m1 && (m0.res === 'yes' || m0.res === 'no')) { const d = m0.res === 'yes' ? 1 : -1; out.ND = betAt(m1, m1.o + 60, d); out.NDx = betAt(m1, m1.o + 60, -d); } return out; }
export function stat(xs) { const n = xs.length; if (!n) return { n: 0, won: null, price: null, ev_c: null, t: 0 }; const mu = xs.reduce((a, x) => a + x.pnl, 0) / n, sd = n > 1 ? Math.sqrt(xs.reduce((a, x) => a + (x.pnl - mu) ** 2, 0) / (n - 1)) : 0;
  return { n, won: +(xs.reduce((a, x) => a + x.win, 0) / n).toFixed(3), price: +(xs.reduce((a, x) => a + x.p, 0) / n).toFixed(3), ev_c: +(mu * 100).toFixed(2), t: sd ? +(mu / (sd / Math.sqrt(n))).toFixed(2) : 0 }; }
// Verdict for one row. s = all reports, half = [first half, second half] cents, fresh = new reports only, opp = the opposite side, normal = ordinary windows.
export function judge(s, half, fresh, opp, normal) { const enough = s.n >= NEED.events && fresh.n >= NEED.fresh;
  if (!enough) return 'too few'; return s.ev_c >= 1 && half[0] > 0 && half[1] > 0 && fresh.ev_c > 0 && s.ev_c > (opp.ev_c ?? -99) && s.ev_c > (normal.ev_c ?? -99) && s.t >= 2 ? 'proven' : 'no edge'; }

if (process.argv[1] && process.argv[1].endsWith('news_test.mjs')) {
  const CAL = JSON.parse(fs.readFileSync(ROOT + 'data/news_cal.json', 'utf8')), M = loadK('markets.json'), C = loadK('candles.json'), B = loadK('btc1m.json'), bm = new Map(B.map(b => [b[0], b]));
  const mk = new Map(); for (const m of M) { if (!C[m.t] || !C[m.t].length || (m.res !== 'yes' && m.res !== 'no')) continue; const o = Date.parse(m.o) / 1000; mk.set(o, { t: m.t, o, c: Date.parse(m.c) / 1000, res: m.res, cm: new Map(C[m.t].map(c => [c[0], c])) }); }
  const opens = [...mk.keys()].sort((a, b) => a - b), first = opens[0], last = opens.at(-1), day = s => new Date(s * 1000).toISOString().slice(0, 10);
  const evs = CAL.events.map(e => ({ ...e, s: Date.parse(e.t) / 1000 })).filter(e => e.s >= first && e.s <= last), evSet = new Set(evs.map(e => e.s)), evSorted = evs.map(e => e.s);
  const nearNews = o => evSorted.some(s => o >= s && o < s + 3600); // the report window and the 45 minutes after it are not "ordinary"
  // Bitcoin's move over a window, in 1/100 of a percent (Coinbase 1-minute candles): whole window, and its first minute.
  const move = o => { const a = bm.get(o), z = bm.get(o + 840); return a && z ? Math.abs(z[4] - a[1]) / a[1] * 1e4 : null; }, move1 = o => { const a = bm.get(o); return a ? Math.abs(a[4] - a[1]) / a[1] * 1e4 : null; };
  const med = xs => { const v = xs.filter(x => x != null).sort((a, b) => a - b); return v.length ? +(v[v.length >> 1]).toFixed(1) : null; };
  const G = {}; const push = (k, id, b) => { if (b) ((G[k] || (G[k] = {}))[id] || (G[k][id] = [])).push(b); };
  const list = [];
  for (const e of evs) { const m0 = mk.get(e.s), m1 = mk.get(e.s + 900), bs = betsFor(m0, m1), d = day(e.s); if (!m0) continue;
    for (const r of RULES) { const b = bs[r.id]; if (!b) continue; const x = { ...b, d, s: e.s }; push('all', r.id, x); push(e.tier, r.id, x); if (d > FRESH_FROM) push('fresh', r.id, x); }
    const c1 = m0.cm.get(e.s + 60), ld = leaderAt(m0, e.s + 60);
    list.push({ t: e.t, keys: e.keys, tier: e.tier, move: move(e.s) == null ? null : +move(e.s).toFixed(1), move1: move1(e.s) == null ? null : +move1(e.s).toFixed(1), front: ld > 0 ? 'UP' : ld < 0 ? 'DOWN' : null, frontPrice: c1 && ld ? (ld > 0 ? c1[1] : +(1 - c1[2]).toFixed(2)) : null, res: m0.res === 'yes' ? 'UP' : 'DOWN', next: m1 ? (m1.res === 'yes' ? 'UP' : 'DOWN') : null }); }
  const slotMoves = [], allMoves = [];
  for (const o of opens) { if (nearNews(o)) continue; const bs = betsFor(mk.get(o), mk.get(o + 900)), slot = SLOTS.includes(etHM(o * 1000)) && etHM(o * 1000) !== '10:00'; // reports in the list only ever came at 8:30 and 2:00
    for (const r of RULES) { const b = bs[r.id]; if (!b) continue; push('normal', r.id, b); if (slot) push('slot', r.id, b); }
    allMoves.push(move(o)); if (slot) slotMoves.push(move(o)); }
  const S = (k, id) => stat((G[k] || {})[id] || []);
  const rows = RULES.map(r => { const xs = ((G.all || {})[r.id] || []).sort((a, b) => a.s - b.s), h = xs.length >> 1, hv = [xs.slice(0, h), xs.slice(h)].map(v => stat(v).ev_c), s = stat(xs), fresh = S('fresh', r.id), opp = S('all', r.pair), normal = S('normal', r.id);
    return { id: r.id, label: r.label, ...s, halves: hv, big: S('big', r.id), small: S('small', r.id), fresh, opposite_c: opp.ev_c, normal: { n: normal.n, ev_c: normal.ev_c, t: normal.t }, slot: (({ n, ev_c }) => ({ n, ev_c }))(S('slot', r.id)), status: judge(s, hv, fresh, opp, normal) }; });
  const proven = rows.filter(r => r.status === 'proven'), nBig = list.filter(e => e.tier === 'big').length, best = [...rows].filter(r => r.n).sort((a, b) => b.ev_c - a.ev_c)[0];
  const mv = { news: med(list.map(e => e.move)), big: med(list.filter(e => e.tier === 'big').map(e => e.move)), small: med(list.filter(e => e.tier === 'small').map(e => e.move)), sameTime: med(slotMoves), ordinary: med(allMoves), news1: med(list.map(e => e.move1)), big1: med(list.filter(e => e.tier === 'big').map(e => e.move1)) };
  const frontN = list.filter(e => e.front), frontWon = frontN.filter(e => e.front === e.res).length, contN = list.filter(e => e.next), cont = contN.filter(e => e.next === e.res).length;
  const verdict = proven.length ? 'PROVEN on past + new reports: ' + proven.map(r => r.id).join(', ') + ' (paper only)' : list.length < NEED.events ? `TOO FEW REPORTS TO SAY (${list.length} of ${NEED.events}). So far nothing stands out: NO BET around the news.` : 'NO EDGE around the news';
  const out = { updated: new Date().toISOString(), from: day(first), to: day(last), windows: opens.length, reports: list.length, big: nBig, small: list.length - nBig, freshFrom: FRESH_FROM, freshReports: list.filter(e => e.t.slice(0, 10) > FRESH_FROM).length, need: NEED,
    move: mv, front: { n: frontN.length, won: frontWon, price: frontN.length ? +(frontN.reduce((a, e) => a + e.frontPrice, 0) / frontN.length).toFixed(3) : null }, carriedOn: { n: contN.length, same: cont },
    best: best ? { id: best.id, ev_c: best.ev_c, n: best.n, t: best.t } : null, proven: proven.map(r => r.id), verdict, rows, list: list.slice(-40), calendarUpdated: CAL.updated, coming: CAL.events.filter(e => Date.parse(e.t) > Date.now()).slice(0, 4).map(e => ({ t: e.t, keys: e.keys, tier: e.tier })) };
  fs.writeFileSync(ROOT + 'data/news_test.json', JSON.stringify(out));
  console.log(out.from, '->', out.to, opens.length, 'windows |', list.length, 'reports (' + nBig + ' big) |', verdict);
  console.log('move (1/100 %), median: report windows', mv.news, '| big', mv.big, '| small', mv.small, '| same clock time, no report', mv.sameTime, '| ordinary', mv.ordinary, '| first minute: reports', mv.news1, 'big', mv.big1);
  console.log('side in front after 1 minute won', frontWon, 'of', frontN.length, 'at', out.front.price, '| next window ended the same way', cont, 'of', contN.length);
  for (const r of rows) console.log(r.id.padEnd(4), 'n', String(r.n).padStart(3), 'won', r.won, 'paid', r.price, '| per bet', r.ev_c, 'c t', r.t, 'halves', JSON.stringify(r.halves), '| big', r.big.n, r.big.ev_c, '| small', r.small.n, r.small.ev_c, '| ordinary', r.normal.n, r.normal.ev_c, 't', r.normal.t, '| same time', r.slot.n, r.slot.ev_c, '| new', r.fresh.n, r.fresh.ev_c, '|', r.status);
}
