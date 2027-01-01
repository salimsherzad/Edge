// DOES KALSHI'S PRICE ALREADY KNOW "HIS SHOTS FELL MORE THAN USUAL"? (v13.76, Jan 1, Fable builder; target T2: real value vs the price.)
// The head-to-head test (research/nba_h2h/shot_note_test.mjs) found it REAL: after a run where a player's shots fell 15%+ more than his
// usual he scores under his last-10 average, after a cold run above it. That is only about his OWN average. Money needs one more thing:
// the price must not know it yet. This is the paper test of that, at Kalshi's real prices with its fee. Pure functions (selftest replays them).
//
// RULE SP1 (written Jan 1 BEFORE the first run on any price; a new number = a new id, never tune after seeing results):
//   - a DAY = one graded file data/sports/prob_prices/DATE.json.gz: rows [player, stat, line ("line or more"), model, YES ask, YES bid, got].
//   - only POINTS lines with a real buy and sell price at most 10 cents apart; a player who did not play is void (Kalshi refunds).
//   - ONE bet per player per day: his points line whose middle price is closest to 50 cents (between 25 and 75; a tie = the lower line).
//   - his shot read = the head-to-head card's own (h2h_shot_lib shotGap, games BEFORE that day only; 5+ games in his last 10 within
//     60 days and 12+ minutes over his last 5, as on the card).
//   - HN: shots fell MORE than usual (hot)  -> buy NO  at (1 - bid) + fee.
//     CY: shots fell LESS than usual (cold) -> buy YES at ask + fee.
//     The control of each = the very same bet on every player with NO clear shot gap that day (is it the note, or just that side?).
//   - Days before FRESH_FROM are a GUIDE only (the note itself was found on games up to Dec 31). PROVEN needs 150+ bets on 10+ NEW days,
//     money made overall and in both halves, more than the control, luck check t 2+. DROPPED = the bar is full and it loses (t -2 or
//     lower), or 3x the bar (450 bets) without proof. Until then: in test, paper only, nothing in the app uses it.
import { shotGap } from './h2h_shot_lib.mjs';
import { fee } from './price_study_lib.mjs';
export const ID = 'SP1', FRESH_FROM = '2027-01-01', NEED = { bets: 150, days: 10, t: 2 }, MAXSPREAD = 0.10, LO = 0.25, HI = 0.75, GAPD = 60, SUBJMIN = 12, STOPX = 3;
export const TESTS = [
  { id: 'HN', side: 'no', want: 1, label: 'Buy NO on his points when his shots fell more than usual lately' },
  { id: 'CY', side: 'yes', want: -1, label: 'Buy YES on his points when his shots fell less than usual lately' }];
const r3 = x => +x.toFixed(3), r4 = x => +x.toFixed(4), sum = a => a.reduce((s, v) => s + v, 0);
const day = d => Math.round(Date.parse(d + 'T00:00:00Z') / 864e5), mean = (a, k) => sum(a.map(x => x[k] || 0)) / a.length;
export const nk = s => String(s).normalize('NFD').replace(/[^a-zA-Z]/g, '').toLowerCase();
// his read before a game on date d, from his played games before it (oldest first). null = the card would not say anything either way.
export function readOf(prev, d) { if (!prev || prev.length < 10) return null; const r10 = prev.slice(-10).filter(x => day(d) - day(x.d) <= GAPD);
  if (r10.length < 5 || mean(r10.slice(-5), 'min') < SUBJMIN) return null; return shotGap(prev, d); }
// played games per player (key = nk(name)), oldest first. rows = tracker rows { p, d, g, min, pts, fga, fta, dnp }.
export function gamesBy(rows) { const M = new Map(); for (const r of (rows || []).filter(r => r && r.g && r.d && r.p && !r.dnp && r.min > 0).sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0)) { const k = nk(r.p); if (!M.has(k)) M.set(k, []); M.get(k).push(r); } return M; }
const okPx = (ask, bid) => ask > 0 && ask < 1 && bid > 0 && bid < 1 && bid <= ask + 1e-9 && ask - bid <= MAXSPREAD + 1e-9;
// his one line of the day: [line, ask, bid] closest to 50 cents, or null. lines = [[line, ask, bid], ...]
export function mainLine(lines) { let best = null; for (const l of lines || []) { if (!okPx(l[1], l[2])) continue; const m = (l[1] + l[2]) / 2; if (m < LO - 1e-9 || m > HI + 1e-9) continue; const dist = Math.abs(m - 0.5);
    if (!best || dist < best.dist - 1e-9 || (Math.abs(dist - best.dist) <= 1e-9 && l[0] < best.l[0])) best = { l, dist }; } return best ? best.l : null; }
// one paper bet of $1: side 'yes' / 'no' on [line, ask, bid] with what he got
export function betOf(side, l, got) { const hit = got >= l[0], p = side === 'yes' ? l[1] : 1 - l[2], c = p + fee(p), win = side === 'yes' ? hit : !hit; return { cost: r4(c), win: win ? 1 : 0, pnl: win ? 1 / c - 1 : -1 }; }
// every player of one graded day with a main line and a read: [{ p, side (1 hot / 0 same / -1 cold), l, got }]
export function dayCases(date, legs, G) { const by = new Map(); for (const r of legs || []) { if (r[1] !== 'pts' || r[6] == null) continue; if (!by.has(r[0])) by.set(r[0], { got: r[6], lines: [] }); by.get(r[0]).lines.push([r[2], r[4], r[5]]); }
  const out = []; for (const [p, v] of by) { const l = mainLine(v.lines); if (!l) continue; const prev = (G.get(nk(p)) || []).filter(x => x.d < date), sp = readOf(prev, date); if (!sp) continue; out.push({ p, side: sp.side, gap: sp.gap, l, got: v.got }); }
  return out; }
function tally(C, T) { const bets = C.filter(c => c.side === T.want).map(c => ({ ...betOf(T.side, c.l, c.got), d: c.d })), ctl = C.filter(c => c.side === 0).map(c => betOf(T.side, c.l, c.got));
  const n = bets.length, dl = [...new Set(bets.map(b => b.d))].sort(), roi = n ? sum(bets.map(b => b.pnl)) / n : null, hd = dl[Math.floor(dl.length / 2)], hr = h => h.length ? r4(sum(h.map(b => b.pnl)) / h.length) : null;
  // luck check: one bet per player per day already, so the unit is the bet
  const sd = n > 1 ? Math.sqrt(sum(bets.map(b => (b.pnl - roi) ** 2)) / (n - 1)) : 0, t = sd > 1e-9 ? roi / (sd / Math.sqrt(n)) : 0;
  return { n, days: dl.length, won: n ? r3(sum(bets.map(b => b.win)) / n) : null, paid: n ? r3(sum(bets.map(b => b.cost)) / n) : null, roi: roi == null ? null : r4(roi), half: dl.length > 1 ? [hr(bets.filter(b => b.d < hd)), hr(bets.filter(b => b.d >= hd))] : [null, hr(bets)],
    ctl: ctl.length ? r4(sum(ctl.map(b => b.pnl)) / ctl.length) : null, ctlN: ctl.length, t: +t.toFixed(2) }; }
export const statusOf = f => { const enough = f.n >= NEED.bets && f.days >= NEED.days; return enough && f.roi > 0 && f.half[0] > 0 && f.half[1] > 0 && (f.ctl == null || f.roi > f.ctl) && f.t >= NEED.t ? 'proven' : (enough && f.roi < 0 && f.t <= -NEED.t) || f.n >= STOPX * NEED.bets ? 'dropped' : 'testing'; };
// The whole study. days = [{ date, legs }] graded price days, G = gamesBy(tracker rows).
export function buildStudy(days, G) { days = [...days].sort((a, b) => a.date < b.date ? -1 : 1); const C = []; for (const d of days) for (const c of dayCases(d.date, d.legs, G)) C.push({ ...c, d: d.date });
  const fresh = C.filter(c => c.d >= FRESH_FROM), guide = C.filter(c => c.d < FRESH_FROM), back = x => '$' + (1 + x).toFixed(2);
  const tests = TESTS.map(T => { const f = tally(fresh, T), g = tally(guide, T); return { id: T.id, side: T.side, label: T.label, fresh: f, guide: g, status: statusOf(f) }; });
  const pv = tests.filter(t => t.status === 'proven'), allDrop = tests.every(t => t.status === 'dropped'), gn = sum(tests.map(t => t.guide.n)), fd = new Set(fresh.map(c => c.d)).size, gd = new Set(guide.map(c => c.d)).size;
  const gtxt = gn ? ` On the ${gd} earlier days (a guide only) ` + tests.map(t => t.guide.n ? `${t.side === 'no' ? 'NO after a hot run' : 'YES after a cold run'} brought back ${back(t.guide.roi)} per $1 on ${t.guide.n} bets` + (t.guide.ctl != null ? ` (the same bet on players with no shot gap: ${back(t.guide.ctl)})` : '') : '').filter(Boolean).join('; ') + '.' : '';
  const verdict = pv.length ? `PROVEN on ${pv[0].fresh.days} new days: ${pv.map(t => `${t.label.toLowerCase()} brought back ${back(t.fresh.roi)} per $1 (${t.fresh.n} paper bets)`).join('; ')}.`
    : allDrop ? `Dropped: Kalshi's price already knows it. After ${fd} new days the bets ${tests.map(t => `${t.side.toUpperCase()} ${back(t.fresh.roi == null ? 0 : t.fresh.roi)}`).join(', ')} back per $1. The note still explains the card; it is no bet.`
    : `In test: ${tests.map(t => `${t.side.toUpperCase()} ${t.fresh.n} of ${NEED.bets} paper bets`).join(', ')} on ${fd} of ${NEED.days} new days.` + gtxt;
  return { id: ID, days: days.length, from: days.length ? days[0].date : null, to: days.length ? days[days.length - 1].date : null, freshFrom: FRESH_FROM, freshDays: fd, guideDays: gd, need: NEED,
    players: { hot: C.filter(c => c.side > 0).length, same: C.filter(c => !c.side).length, cold: C.filter(c => c.side < 0).length }, tests, status: pv.length ? 'proven' : allDrop ? 'dropped' : 'testing', verdict }; }
// Tonight (not graded): who the rule would bet on. props = kalshi_props.json props { name: { pts: [[line, ask, bid], ...] } }
export function tonight(date, props, G) { const out = []; for (const [p, st] of Object.entries(props || {})) { const l = mainLine(st && st.pts); if (!l) continue; const sp = readOf((G.get(nk(p)) || []).filter(x => x.d < date), date); if (!sp || !sp.side) continue;
    const T = TESTS.find(t => t.want === sp.side), px = T.side === 'yes' ? l[1] : 1 - l[2]; out.push({ test: T.id, player: p, side: T.side, line: l[0], price: r3(px + fee(px)), p5: sp.p5, fair: sp.fair }); } return out; }
