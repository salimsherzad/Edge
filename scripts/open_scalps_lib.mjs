// SESSION-OPEN SCALPS: shared rules (Dec 12, Salim: "trade the Asia, London and New York opens, at least 4 trades a day, weekdays").
// One file so the 6-month test (research/sessions/open_scalps_test.mjs) and the live practice stream (scripts/open_scalps.mjs)
// run the EXACT same rules. Everything is decided from CLOSED Coinbase BTC-USD 5-minute candles, so a replay of the same candles
// always gives the same trades (the live record can be re-checked by anyone).
//  - Opens (weekdays): Asia = Tokyo 9:00 AM (00:00 UTC), London = 8:00 AM London time, New York = 9:30 AM New York time.
//  - Cost: $30 per BTC per round trip (same as the robot and the lab). If one candle touches stop and target, the STOP counts.
//  - A stop-order entry that also touches its stop inside the entry candle counts as a loss (worst case).
//  - Trades whose stop is closer than $60 are skipped (cost would be more than half the risk).
// Practice money only. Nothing here places an order anywhere.
import { et } from './strategy_lib.mjs';
export const COST = 30, MIN_RISK = 60, BAR = 300;

const lastSun = (y, m) => { const d = new Date(Date.UTC(y, m + 1, 0)); return Date.UTC(y, m + 1, 0 - d.getUTCDay()) / 1000; };
const ukOff = t => { const y = new Date(t * 1000).getUTCFullYear(); return t >= lastSun(y, 2) + 3600 && t < lastSun(y, 9) + 3600 ? 1 : 0; };
// The three opens of one UTC calendar day (weekdays only). day = UTC midnight in seconds.
export function opensFor(day) { const dow = new Date(day * 1000).getUTCDay(); if (dow === 0 || dow === 6) return [];
  const out = [{ s: 'asia', T: day }, { s: 'london', T: day + (8 - ukOff(day + 8 * 3600)) * 3600 }];
  for (const off of [4, 5]) { const T = day + (9.5 + off) * 3600; if (et(T).min === 570) { out.push({ s: 'ny', T }); break; } }
  return out; }
export const SESSION_NAME = { asia: 'Asia open', london: 'London open', ny: 'New York open' };

// ---- the candidate rules (every version the test tries) ----
export function grid() { const G = [];
  for (const n of [3, 6]) for (const stop of ['far', 'mid']) for (const tp of [1, 1.5, 2.5]) for (const hold of [3, 6]) for (const trend of [0, 1, -1]) G.push({ fam: 'orb', n, stop, tp, hold, trend });
  for (const [ref, n] of [['orb', 3], ['orb', 6], ['pre', 3], ['pre', 6]]) for (const tgt of ['mid', 'far']) for (const hold of [3, 6]) G.push({ fam: 'sweep', ref, n, tgt, hold });
  for (const n of [3, 6]) for (const k of [0.5, 1.5]) for (const dir of [1, -1]) for (const tp of [1, 2]) for (const hold of [3, 6]) G.push({ fam: 'drive', n, k, dir, tp, hold });
  for (const pre of [3, 6]) for (const sl of [0.5, 1]) for (const tp of [1, 2]) for (const hold of [3, 6]) G.push({ fam: 'prebrk', pre, sl, tp, hold });
  return G; }
export const cfgKey = c => Object.entries(c).map(([k, v]) => k + '=' + v).join(',');
// Plain words for the app.
export function cfgText(c) { const m = c.n * 5, h = `out by ${c.hold} hours after the open`;
  if (c.fam === 'orb') return `Opening range break: mark the high and low of the first ${m} minutes; trade the first break${c.trend === 1 ? ' only with the last 4 hours\' direction' : c.trend === -1 ? ' only against the last 4 hours\' direction' : ''}. Stop at the ${c.stop === 'far' ? 'other side' : 'middle'} of the range, target ${c.tp}x the risk, ${h}.`;
  if (c.fam === 'sweep') return `False break: price pokes ${c.ref === 'orb' ? `outside the first ${m} minutes' range` : `outside the range of the ${c.n} hours before the open`} and closes back inside; trade back into the range. Stop past the poke, target the ${c.tgt === 'mid' ? 'middle' : 'other side'} of the range, ${h}.`;
  if (c.fam === 'drive') return `Opening push: if the first ${m} minutes move ${c.k >= 1 ? 'hard' : 'clearly'} one way, ${c.dir > 0 ? 'follow it' : 'trade against it'}. Stop one push away, target ${c.tp}x the risk, ${h}.`;
  return `Breakout of the ${c.pre} hours before the open: a 5-minute close outside that range, follow it. Stop ${c.sl}x the range away, target ${c.tp}x the risk, ${h}.`; }

// ---- one trade from entry to exit ----
// i = entry candle index; intrabar = entered by a stop order inside candle i (else at its close).
export function sim(c5, i, d, e, stop, tp, tEnd, intrabar) { const risk = Math.abs(e - stop);
  const done = (x, why, j) => ({ d, e, stop, tp, t: c5[i].t + (intrabar ? 0 : BAR), exitT: j == null ? null : c5[j].t + (why === 'time' ? 0 : BAR), x, why, pnl: x == null ? null : (x - e) * d - COST, R: x == null ? null : ((x - e) * d - COST) / (risk + COST) });
  if (intrabar) { const b = c5[i]; if (d > 0 ? b.l <= stop : b.h >= stop) return done(stop, 'stop', i); }
  for (let j = i + 1; j < c5.length; j++) { const b = c5[j]; if (b.t - c5[j - 1].t > 4 * BAR) return done(c5[j - 1].c, 'time', j - 1); // data gap: close at the last price seen
    if (b.t >= tEnd) return done(b.o, 'time', j);
    if (d > 0 ? b.l <= stop : b.h >= stop) return done(d > 0 ? Math.min(stop, b.o) : Math.max(stop, b.o), 'stop', j);
    if (d > 0 ? b.h >= tp : b.l <= tp) return done(tp, 'target', j); }
  return done(null, 'open', null); } // still open (live)

// ---- the signal of one rule at one open. Returns a finished/open trade, or null (no trade at this open). ----
// ix = Map(candle start time -> index). Only candles that exist in c5 are read; a rule waits for candles that have not closed yet
// by returning { wait: true }.
export function tradeAt(c5, ix, T, c) { const i0 = ix.get(T); if (i0 == null || i0 < 80) return null; const tEnd = T + c.hold * 3600, scanEnd = T + 2 * 3600;
  for (let k = i0 - 72; k < i0; k++) if (c5[k + 1].t - c5[k].t !== BAR) return null; // need a clean 6 hours before the open
  const have = j => j < c5.length, WAIT = { wait: true };
  const range = (a, b) => { let hi = -Infinity, lo = Infinity; for (let k = a; k <= b; k++) { if (c5[k].h > hi) hi = c5[k].h; if (c5[k].l < lo) lo = c5[k].l; } return { hi, lo, rng: hi - lo, mid: (hi + lo) / 2 }; };
  const ok = (e, stop) => Math.abs(e - stop) >= MIN_RISK;
  if (c.fam === 'orb') { if (!have(i0 + c.n - 1)) return WAIT; const r = range(i0, i0 + c.n - 1), tr = Math.sign(c5[i0 - 1].c - c5[i0 - 49].c);
    for (let j = i0 + c.n; ; j++) { if (!have(j)) return WAIT; const b = c5[j]; if (b.t >= scanEnd + c.n * BAR) return null; const up = b.h > r.hi, dn = b.l < r.lo; if (!up && !dn) continue; if (up && dn) return null;
      const d = up ? 1 : -1; if (c.trend && d !== c.trend * tr) return null; const e = d > 0 ? Math.max(r.hi, b.o) : Math.min(r.lo, b.o), stop = c.stop === 'far' ? (d > 0 ? r.lo : r.hi) : r.mid;
      if (!ok(e, stop)) return null; return sim(c5, j, d, e, stop, e + d * c.tp * Math.abs(e - stop), tEnd, true); } }
  if (c.fam === 'sweep') { let r, j0; if (c.ref === 'orb') { if (!have(i0 + c.n - 1)) return WAIT; r = range(i0, i0 + c.n - 1); j0 = i0 + c.n; } else { r = range(i0 - c.n * 12, i0 - 1); j0 = i0; }
    const st = { 1: null, '-1': null }; // per side: { first: index of the first poke, ext: furthest price } or 'dead'
    for (let j = j0; ; j++) { if (!have(j)) return WAIT; const b = c5[j]; if (b.t >= scanEnd + (c.ref === 'orb' ? c.n * BAR : 0)) return null;
      for (const side of [1, -1]) { let s = st[side]; if (s === 'dead') continue; const out = side > 0 ? b.h > r.hi : b.l < r.lo;
        if (!s && !out) continue; if (!s) s = st[side] = { first: j, ext: side > 0 ? b.h : b.l }; else s.ext = side > 0 ? Math.max(s.ext, b.h) : Math.min(s.ext, b.l);
        const back = side > 0 ? b.c < r.hi : b.c > r.lo;
        if (back) { const d = -side, e = b.c, stop = s.ext + side * 0.1 * r.rng, tp = c.tgt === 'mid' ? r.mid : (side > 0 ? r.lo : r.hi); st[side] = 'dead';
          if (!ok(e, stop) || (tp - e) * d < 0.5 * Math.abs(e - stop)) continue; return sim(c5, j, d, e, stop, tp, tEnd, false); }
        if (j - s.first >= 3) st[side] = 'dead'; } } }
  if (c.fam === 'drive') { const j = i0 + c.n - 1; if (!have(j)) return WAIT; const move = c5[j].c - c5[i0].o; let a = 0; for (let k = i0 - 48; k < i0; k++) a += c5[k].h - c5[k].l; a /= 48;
    if (Math.abs(move) < c.k * a * Math.sqrt(c.n) || Math.abs(move) < MIN_RISK) return null; const d = Math.sign(move) * c.dir, e = c5[j].c;
    return sim(c5, j, d, e, e - d * Math.abs(move), e + d * c.tp * Math.abs(move), tEnd, false); }
  if (c.fam === 'prebrk') { const r = range(i0 - c.pre * 12, i0 - 1);
    for (let j = i0; ; j++) { if (!have(j)) return WAIT; const b = c5[j]; if (b.t >= scanEnd) return null; const d = b.c > r.hi ? 1 : b.c < r.lo ? -1 : 0; if (!d) continue;
      const e = b.c, risk = c.sl * r.rng; if (risk < MIN_RISK) return null; return sim(c5, j, d, e, e - d * risk, e + d * c.tp * risk, tEnd, false); } }
  return null; }

// Every trade of every rule at every open between two times. Returns Map(session -> Map(cfgKey -> trades[])).
export function allTrades(c5, from, to) { const ix = new Map(c5.map((b, i) => [b.t, i])), G = grid(), out = { asia: new Map(), london: new Map(), ny: new Map() };
  for (let day = Math.floor(from / 86400) * 86400; day < to; day += 86400) for (const { s, T } of opensFor(day)) { if (T < from || T >= to) continue;
    for (const c of G) { const tr = tradeAt(c5, ix, T, c); if (!tr || tr.wait || tr.x == null) continue; const k = cfgKey(c); if (!out[s].has(k)) out[s].set(k, []); out[s].get(k).push({ ...tr, T, s }); } }
  return out; }

// ---- scoring and the pick ----
export const stat = xs => { const n = xs.length; if (!n) return { n: 0, win: 0, R: 0, usd: 0, t: 0 }; const m = xs.reduce((a, x) => a + x.R, 0) / n, sd = Math.sqrt(xs.reduce((a, x) => a + (x.R - m) ** 2, 0) / Math.max(1, n - 1));
  return { n, win: xs.filter(x => x.pnl > 0).length / n, R: m, usd: xs.reduce((a, x) => a + x.pnl, 0) / n, t: sd ? m / (sd / Math.sqrt(n)) : 0 }; };
// A rule QUALIFIES on past trades when it has 25+ trades, made money after costs, and did so in both halves of that past.
export function qualifies(xs) { if (xs.length < 25) return false; const h = xs.length >> 1; return stat(xs).R > 0 && stat(xs.slice(0, h)).R > 0 && stat(xs.slice(h)).R > 0; }
// The pick for one session from trades that ended before `asOf`: the best qualifying rule (by t-score), plus the best qualifying rule
// of a DIFFERENT family (so a session can give two trades). `fallback` = if nothing qualifies, still take the single least-bad rule
// (Salim wants the stream trading; the app says clearly when a pick did not qualify).
export function pick(sessMap, asOf, fallback) { const rows = [];
  for (const [k, xs] of sessMap) { const past = xs.filter(x => x.exitT <= asOf); if (past.length < 25) continue; rows.push({ k, fam: k.split(',')[0], st: stat(past), q: qualifies(past) }); }
  rows.sort((a, b) => b.st.t - a.st.t); const q = rows.filter(r => r.q), out = [];
  if (q[0]) { out.push(q[0]); const second = q.find(r => r.fam !== q[0].fam); if (second) out.push(second); }
  else if (fallback && rows[0]) out.push(rows[0]);
  return out.map(r => ({ key: r.k, qualified: r.q, past: { n: r.st.n, win: +r.st.win.toFixed(3), R: +r.st.R.toFixed(3), usd: Math.round(r.st.usd), t: +r.st.t.toFixed(2) } })); }
export const parseKey = k => Object.fromEntries(k.split(',').map(p => { const [a, b] = p.split('='); return [a, isNaN(+b) ? b : +b]; }));
