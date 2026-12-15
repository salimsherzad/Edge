// PERP SIGNALS on past data (Fable builder, Dec 14, T3 NEXT 2): does the Bitcoin perpetual future (OKX BTC-USDT-SWAP) tell us something
// Kalshi's 15-min price has not priced yet? Rules = scripts/perp_lab.mjs (the same code the live lab runs).
// v12.38 also: OPEN INTEREST and takers' buy/sell ratio every 5 minutes (Binance BTCUSDT perp public files, fetch_oi.mjs; the live lab
// would read OKX): OU = new positions opened, OD = positions closed (side = the future's 5-minute move), TK = takers heavy on one side.
// These can only fire at 10:00 and 5:00 left (one read every 5 minutes).
// TIMING (checked Dec 14, important): Binance stamps each 5-minute row with the START of its 5 minutes (the row's open-interest change
// lines up best with the volume AFTER its stamp, 0.53 vs 0.48, and its taker ratio with the move AFTER it). Read at its own stamp it shows
// a fake +21c a bet (it already contains the next 5 minutes). So at time T the test only uses the row stamped T - 5 minutes.
// Data: every settled KXBTC15M window with Kalshi's real 1-minute ask/bid (research/kalshi_lab/fetch.mjs) + OKX perp and spot-index
// 1-minute bars (fetch_perp.mjs). Every minute with 2:00 to 13:00 left: read the perp; when a signal fires, paper-buy its side.
//  NOW   = at Kalshi's ask at that same minute's close (a perfect, zero-delay reaction: the kindest fair reading).
//  LATER = at Kalshi's ask one minute later (a slow reaction).
// Fee rounded up per contract, only asks 10-90c, held to the close, graded with Kalshi's own result.
// Checks: the OPPOSITE side at the same moment (the control), three date thirds, a luck check that counts each window once (t >= 2 = more
// than luck), the first bet of each window alone, and a walk-forward (best signal + side on the first two thirds, scored on the last).
// Pass = +1c or more a bet after fees, above zero in all three thirds, ahead of the opposite side, t >= 2. The live lab is the final judge.
// Run: node research/kalshi_lab/fetch.mjs && node research/kalshi_lead/fetch_perp.mjs && node research/kalshi_lead/fetch_oi.mjs && node research/kalshi_lead/perp_test.mjs [--freq]
import fs from 'node:fs'; import zlib from 'node:zlib';
import { perpRead, PERPSIG, oiRead, OISIG } from '../../scripts/perp_lab.mjs';
import { fee } from '../../scripts/lead_lab.mjs';
const H = new URL('./', import.meta.url).pathname, KD = new URL('../kalshi_lab/data/', import.meta.url).pathname, ROOT = new URL('../../', import.meta.url).pathname;
const loadK = n => fs.existsSync(KD + n) ? JSON.parse(fs.readFileSync(KD + n)) : JSON.parse(zlib.gunzipSync(fs.readFileSync(KD + n + '.gz')));
const P = fs.existsSync(H + 'data/perp1m.json') ? JSON.parse(fs.readFileSync(H + 'data/perp1m.json')) : JSON.parse(zlib.gunzipSync(fs.readFileSync(H + 'perp1m.json.gz')));
const O = fs.existsSync(H + 'data/oi5m.json') ? JSON.parse(fs.readFileSync(H + 'data/oi5m.json')) : fs.existsSync(H + 'oi5m.json.gz') ? JSON.parse(zlib.gunzipSync(fs.readFileSync(H + 'oi5m.json.gz'))) : [], oi = new Map(O.map((r, j) => [r[0], j]));
const ALL = [...PERPSIG, ...OISIG];
const M = loadK('markets.json'), C = loadK('candles.json'), pi = new Map(P.map((r, i) => [r[0], i]));
if (process.argv.includes('--freq')) { // how often each read is large (used once to set the thresholds; no results involved)
  const X = { pz: [], dp5: [], v1: [], v5: [] }; for (let i = 60; i < P.length; i++) { const x = perpRead(P, i); if (x) { X.pz.push(Math.abs(x.pz)); X.dp5.push(Math.abs(x.dp5)); X.v1.push(x.v1); X.v5.push(x.v5); } }
  for (const k in X) { X[k].sort((a, b) => a - b); console.log(k, 'minutes', X[k].length, 'q50', X[k][X[k].length >> 1].toFixed(2), 'q90', X[k][Math.floor(X[k].length * 0.9)].toFixed(2), 'q97', X[k][Math.floor(X[k].length * 0.97)].toFixed(2)); } process.exit(0); }
const mk = M.map(m => ({ ...m, o: Date.parse(m.o) / 1000, c: Date.parse(m.c) / 1000 })).filter(m => C[m.t] && C[m.t].length && pi.has(m.o));
const days = [...new Set(mk.map(m => new Date(m.c * 1000).toISOString().slice(0, 10)))].sort(), third = d => Math.min(2, Math.floor(days.indexOf(d) / Math.ceil(days.length / 3)));
// FRESH = days after the signals were frozen (Dec 14-15 data was on screen when the numbers were set, so fresh starts Dec 16).
// Every nightly run adds the newest day, so this is a forward test that grades itself: PROVEN needs 150+ windows on 7+ fresh days, +1c or
// more a bet (zero-delay) and above zero a minute later, up in both halves of the fresh days, ahead of the opposite side, t >= 2.
const FRESH_FROM = '2026-12-16', MINWIN = 150, MINDAYS = 7;
const A = () => ({ n: 0, w: 0, p: 0, pnl: 0, W: new Map(), D: new Set(), Dm: new Map() });
const add = (a, w, d, win, p) => { a.n++; a.w += win; a.p += p; const x = win - p - fee(p); a.pnl += x; const g = a.W.get(w) || [0, 0]; g[0] += x; g[1]++; a.W.set(w, g); a.D.add(d); const h = a.Dm.get(d) || [0, 0]; h[0] += x; h[1]++; a.Dm.set(d, h); };
const fin = a => { const ev = a.n ? a.pnl / a.n : 0; let res = 0; for (const [s, k] of a.W.values()) res += (s - ev * k) ** 2; const G = a.W.size, se = G > 1 && a.n ? Math.sqrt(G / (G - 1) * res) / a.n : 0;
  return { bets: a.n, windows: G, days: a.D.size, won: a.n ? +(a.w / a.n).toFixed(3) : null, price: a.n ? +(a.p / a.n).toFixed(3) : null, ev_c: +(ev * 100).toFixed(2), t: se ? +(ev / se).toFixed(2) : 0 }; };
const R = {}; const get = k => R[k] || (R[k] = A()); let looks = 0;
for (const m of mk) { const cm = new Map(C[m.t].map(c => [c[0], c])), d = new Date(m.c * 1000).toISOString().slice(0, 10), th = third(d), seen = new Set();
  for (let T = m.o + 120; T <= m.c - 120; T += 60) { const i = pi.get(T - 60); if (i == null) continue; const x = perpRead(P, i); if (!x) continue; looks++;
    const j = oi.get(T - 300), y = j == null ? null : oiRead(O, j, x.ret5);
    for (const s of ALL) { const dir = s.f ? (OISIG.includes(s) ? (y ? s.f(y) : 0) : s.f(x)) : 0; if (!dir) continue;
      for (const [ver, c] of [['now', cm.get(T)], ['later', cm.get(T + 60)]]) { if (!c || !(c[1] > 0) || !(c[2] > 0)) continue;
        const ya = c[1], na = +(1 - c[2]).toFixed(4), p = dir > 0 ? ya : na, po = dir > 0 ? na : ya, win = (dir > 0) === (m.res === 'yes') ? 1 : 0;
        if (p >= 0.1 && p <= 0.9) { add(get(`${s.id}|${ver}|with`), m.t, d, win, p); add(get(`${s.id}|${ver}|with|t${th}`), m.t, d, win, p); if (d >= FRESH_FROM) add(get(`${s.id}|${ver}|with|fresh`), m.t, d, win, p);
          if (ver === 'now' && !seen.has(s.id)) { seen.add(s.id); add(get(`${s.id}|now|first`), m.t, d, win, p); } }
        if (po >= 0.1 && po <= 0.9) { add(get(`${s.id}|${ver}|against`), m.t, d, 1 - win, po); add(get(`${s.id}|${ver}|against|t${th}`), m.t, d, 1 - win, po); if (d >= FRESH_FROM) add(get(`${s.id}|${ver}|against|fresh`), m.t, d, 1 - win, po); } } } } }
const rows = ALL.map(s => { const row = { id: s.id, label: s.label };
  for (const ver of ['now', 'later']) for (const side of ['with', 'against']) { const f = fin(get(`${s.id}|${ver}|${side}`)); f.thirds = [0, 1, 2].map(k => fin(get(`${s.id}|${ver}|${side}|t${k}`)).ev_c); f.pass = f.ev_c >= 1 && f.thirds.every(v => v > 0) && f.t >= 2; row[ver + '_' + side] = f; }
  for (const ver of ['now', 'later']) for (const [a, b] of [['with', 'against'], ['against', 'with']]) if (row[ver + '_' + a].ev_c <= row[ver + '_' + b].ev_c) row[ver + '_' + a].pass = false;
  row.first = fin(get(`${s.id}|now|first`));
  row.fresh = {}; for (const [a, b] of [['with', 'against'], ['against', 'with']]) { const A1 = get(`${s.id}|now|${a}|fresh`), f = fin(A1), o = fin(get(`${s.id}|now|${b}|fresh`)), l = fin(get(`${s.id}|later|${a}|fresh`));
    const ds = [...A1.Dm.keys()].sort(), half = ds.length >> 1, H = [[0, 0], [0, 0]]; ds.forEach((d, i) => { const x = A1.Dm.get(d), h = i < half ? 0 : 1; H[h][0] += x[0]; H[h][1] += x[1]; }); const hv = H.map(x => x[1] ? +(x[0] / x[1] * 100).toFixed(2) : null);
    const enough = f.windows >= MINWIN && f.days >= MINDAYS;
    row.fresh[a] = { bets: f.bets, windows: f.windows, days: f.days, ev_c: f.ev_c, later_c: l.ev_c, opposite_c: o.ev_c, halves: hv, t: f.t, status: enough && f.ev_c >= 1 && l.ev_c > 0 && hv[0] > 0 && hv[1] > 0 && f.ev_c > o.ev_c && f.t >= 2 ? 'proven' : enough && (f.ev_c <= 0 || f.ev_c <= o.ev_c) ? 'dropped' : 'testing' }; }
  return row; });
// Walk-forward: choose the best signal + side on the first two thirds (zero-delay version), score that one choice on the last third.
let best = null; for (const s of ALL) for (const side of ['with', 'against']) { const a = get(`${s.id}|now|${side}|t0`), b = get(`${s.id}|now|${side}|t1`), n = a.n + b.n; if (n < 200) continue; const ev = (a.pnl + b.pnl) / n; if (!best || ev > best.ev) best = { id: s.id, side, ev, n }; }
const wf = best ? { pick: best.id, side: best.side, first_two_thirds_c: +(best.ev * 100).toFixed(2), bets: best.n, last_third: fin(get(`${best.id}|now|${best.side}|t2`)) } : null;
const all = rows.flatMap(r => ['now_with', 'now_against', 'later_with', 'later_against'].map(k => ({ id: r.id, k, ...r[k] })));
const passed = all.filter(x => x.pass), nowAll = all.filter(x => x.k.startsWith('now')), bestNow = [...nowAll].sort((a, b) => b.ev_c - a.ev_c)[0], worstNow = [...nowAll].sort((a, b) => a.ev_c - b.ev_c)[0];
const freshDays = days.filter(d => d >= FRESH_FROM).length, proven = rows.flatMap(r => ['with', 'against'].filter(k => r.fresh[k].status === 'proven').map(k => ({ id: r.id, label: r.label, side: k, ev_c: r.fresh[k].ev_c, windows: r.fresh[k].windows })));
const out = { updated: new Date().toISOString(), from: days[0], to: days.at(-1), days: days.length, windows: mk.length, looks, signals: ALL.length, oiDays: [O.length ? new Date(O[0][0] * 1000).toISOString().slice(0, 10) : null, O.length ? new Date(O.at(-1)[0] * 1000).toISOString().slice(0, 10) : null], tried: all.length, passed: passed.map(x => x.id + ' ' + x.k),
  above0: nowAll.filter(x => x.ev_c > 0).length, of: nowAll.length, best: bestNow && { id: bestNow.id, side: bestNow.k.split('_')[1], ev_c: bestNow.ev_c, t: bestNow.t, thirds: bestNow.thirds, bets: bestNow.bets }, worst: worstNow && { id: worstNow.id, side: worstNow.k.split('_')[1], ev_c: worstNow.ev_c },
  walk_forward: wf, fresh: { from: FRESH_FROM, days: freshDays, need: { windows: MINWIN, days: MINDAYS }, proven }, verdict: passed.length ? 'PASSED on past data: ' + passed.map(x => x.id + ' ' + x.k).join(', ') + ' (the live paper record still has to agree)' : 'NO EDGE on past data', rows };
fs.writeFileSync(H + 'perp_result.json', JSON.stringify(out, null, 1));
fs.writeFileSync(ROOT + 'data/perp_test.json', JSON.stringify({ ...out, rows: rows.map(r => ({ id: r.id, label: r.label, now: [r.now_with.ev_c, r.now_against.ev_c], later: [r.later_with.ev_c, r.later_against.ev_c], bets: r.now_with.bets, windows: r.now_with.windows, t: [r.now_with.t, r.now_against.t], thirds: [r.now_with.thirds, r.now_against.thirds], fresh: r.fresh })) }));
console.log(out.from, '->', out.to, out.days, 'days', out.windows, 'windows', looks, 'looks |', out.verdict);
for (const r of rows) console.log(r.id.padEnd(5), 'bets', String(r.now_with.bets).padStart(6), 'wnd', String(r.now_with.windows).padStart(5), '| now with', r.now_with.ev_c, 't', r.now_with.t, JSON.stringify(r.now_with.thirds), '| now against', r.now_against.ev_c, 't', r.now_against.t, JSON.stringify(r.now_against.thirds), '| later with', r.later_with.ev_c, 'against', r.later_against.ev_c, '| first', r.first.ev_c, 't', r.first.t);
console.log('walk-forward', JSON.stringify(wf));
