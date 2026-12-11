// LEAD LAB (v12.04, Dec 11, Fable builder, target T3): a self-grading FORWARD TEST of one question:
//   "When Bitcoin jumps on a big exchange in a few seconds, is Kalshi's 15-min price still stale enough to buy?"
// Why this one: every Kalshi idea tested so far lost because Kalshi's price already knew it (data/team.md, Dec 9 playbook).
// A jump that happened seconds ago is the one thing the price might not know yet.
// How it works (read-only, no keys, no orders, PAPER only, SHADOW mode: it never tells the robot to bet):
//  - every second: read the leader price (OKX BTC-USDT; Kraken if OKX is unreachable) and Coinbase BTC-USD.
//  - frozen signals: J<W>-<TH> = the leader moved TH/10000 or more in W seconds; G<TH> = the leader is TH/10000 ahead of Coinbase
//    compared with their usual gap over the last minute (Coinbase has not followed yet).
//  - when one fires (1:00 to 13:00 left, once a minute per signal per window): read Kalshi's real order book that moment and
//    paper-buy the jump's side at the real ask (only 10-90c). The other side's ask is stored too = the control bet.
//  - after the close: grade from Kalshi's own result, fee rounded up per contract. Record per signal per day.
//  - verdict per signal: PROVEN only with 150+ bets on 7+ days, +1c or more a bet after fees, up in both halves of the days,
//    ahead of the control and clearly more than luck (t >= 2). Losing signals are marked DROPPED. Nothing proven = NO BET.
// Used by server/run.mjs (1 s loop); state published to data/lead_lab.json on the 'live' branch for the app.
// Past-data test: research/kalshi_lead (numbers copied into TEST below).
const API = 'https://api.elections.kalshi.com/trade-api/v2';
export const fee = p => Math.ceil(0.07 * p * (1 - p) * 100) / 100;
const r4 = v => +(+v).toFixed(4);
async function gj(u, ms = 2500) { try { const r = await fetch(u, { signal: AbortSignal.timeout(ms) }); if (!r.ok) return null; return await r.json(); } catch (e) { return null; } }

// The frozen signals. Changing a number here = a new signal with a new id (old records stay under the old id).
export const SIGNALS = [];
// The past-data test found no jump signal with an edge (all 12 between -0.0c and -2.5c a bet), so only the 4 least bad jumps stay on the
// live test (their real-ask record is the proof either way) next to the 2 gap signals, which past data could not test.
for (const [W, TH] of [[3, 8], [5, 8], [10, 5], [20, 5]]) SIGNALS.push({ id: `J${W}-${TH}`, kind: 'jump', W, TH });
for (const TH of [3, 5]) SIGNALS.push({ id: `G${TH}`, kind: 'gap', TH });
// Plain labels in dollars (1/10000 of ~$46,500 is about $4.65); state() refreshes them with the live price.
const labelOf = (s, px) => { const usd = Math.round(s.TH * (px || 46500) / 1e4); return s.kind === 'jump' ? `Jump of $${usd}+ in ${s.W} seconds` : `Leader $${usd}+ ahead of Coinbase`; };
// Result of the past-data test (research/kalshi_lead/test.mjs). Filled in by the builder, shown in the app next to the live record.
export const TEST = { markets: 593, days: 12, from: '2026-11-13', to: '2026-12-10', signals: 12, above0: 0, best: -0.0, worst: -2.5, moved: [6, 12],
  note: '593 windows on 12 days (Nov 13 - Dec 10): 0 of 12 jump signals made money after fees (0.0¢ to -2.5¢ a bet). One second after a jump, Kalshi\'s price had already moved 6-12¢. The signal that looked best on the early days lost 2.3¢ a bet on the later days.' };

// Pure helpers (also used by the self-test).
export function retBps(buf, now, W) { // buf = [[t, px], ...] oldest first; move over the last W seconds in 1/10000s
  if (!buf.length) return null; const last = buf[buf.length - 1]; if (now - last[0] > 2.5) return null;
  let ref = null; for (let i = buf.length - 1; i >= 0; i--) { if (buf[i][0] <= last[0] - W) { ref = buf[i]; break; } }
  if (!ref || last[0] - ref[0] > W + 2.5) return null; return Math.log(last[1] / ref[1]) * 1e4; }
export function gapBps(lead, cb, now) { // leader vs Coinbase now, minus their median gap over the last 60 s
  if (lead.length < 20 || cb.length < 20) return null; const a = lead[lead.length - 1], b = cb[cb.length - 1]; if (now - a[0] > 2.5 || now - b[0] > 2.5) return null;
  const g = []; let j = 0; for (const [t, p] of lead) { if (t < now - 60 || t > now - 3) continue; while (j + 1 < cb.length && cb[j + 1][0] <= t) j++; if (Math.abs(cb[j][0] - t) <= 2.5) g.push(Math.log(p / cb[j][1]) * 1e4); }
  if (g.length < 15) return null; g.sort((x, y) => x - y); return Math.log(a[1] / b[1]) * 1e4 - g[g.length >> 1]; }
export function askFromBook(ob) { // Kalshi book holds bids only: the YES ask is 1 - best NO bid, the NO ask is 1 - best YES bid
  const o = ob && (ob.orderbook_fp || ob.orderbook) || {}; const best = L => { let m = null; for (const x of L || []) { const p = +x[0], q = +x[1]; if (q > 0 && (m == null || p > m)) m = p; } return m; };
  const yb = best(o.yes_dollars), nb = best(o.no_dollars); return { yes: nb == null ? null : r4(1 - nb), no: yb == null ? null : r4(1 - yb) }; }
export function grade(bet, res) { const win = (bet.d > 0) === (res === 'yes') ? 1 : 0; return { win, pnl: r4(win - bet.p - fee(bet.p)), ctl: bet.po == null ? null : r4((1 - win) - bet.po - fee(bet.po)) }; }
// Record per signal from its day rows {n,w,p,pnl,q (sum of pnl squared),c (control pnl),cn}.
export function verdict(days) { const ds = Object.keys(days || {}).sort(); const T = { n: 0, w: 0, p: 0, pnl: 0, q: 0, c: 0, cn: 0 }; for (const d of ds) for (const k in T) T[k] += days[d][k] || 0;
  const half = ds.length >> 1, H = [[0, 0], [0, 0]]; ds.forEach((d, i) => { const h = i < half ? 0 : 1; H[h][0] += days[d].n; H[h][1] += days[d].pnl; });
  const ev = T.n ? T.pnl / T.n : 0, sd = T.n > 1 ? Math.sqrt(Math.max(0, T.q / T.n - ev * ev)) : 0, t = sd > 0 ? ev / (sd / Math.sqrt(T.n)) : 0, ctl = T.cn ? T.c / T.cn : 0;
  const h = H.map(x => x[0] ? x[1] / x[0] : null), enough = T.n >= 150 && ds.length >= 7;
  const proven = enough && ev >= 0.01 && h[0] > 0 && h[1] > 0 && ev > ctl && t >= 2;
  const status = proven ? 'proven' : enough && (ev <= 0 || ev <= ctl) ? 'dropped' : 'testing';
  return { n: T.n, days: ds.length, won: T.n ? r4(T.w / T.n) : null, price: T.n ? r4(T.p / T.n) : null, ev: r4(ev), half: h.map(x => x == null ? null : r4(x)), ctl: r4(ctl), t: +t.toFixed(2), status }; }

export function createLead(prev) {
  const S = Object.assign({ started: new Date().toISOString(), stats: {}, pending: [], recent: [] }, prev && prev.stats ? { started: prev.started, stats: prev.stats, pending: prev.pending || [], recent: prev.recent || [] } : {});
  const lead = [], cb = [], cool = {}; let lastSrc = 'OKX', M = null, lastMk = 0, lastGrade = 0, dirty = true, src = 'OKX', okxFails = 0, health = { lead: 0, cb: 0, kalshi: 0, err: '' }, lastFire = null;
  const leaderPx = async () => {
    if (okxFails < 30 || Math.random() < 0.02) { const j = await gj('https://www.okx.com/api/v5/market/ticker?instId=BTC-USDT'); const p = j && j.data && j.data[0] && +j.data[0].last; if (p > 0) { okxFails = 0; src = 'OKX'; return p; } okxFails++; if (okxFails < 30) return null; }
    const k = await gj('https://api.kraken.com/0/public/Ticker?pair=XBTUSD'); const p = k && k.result && k.result.XXBTZUSD && +k.result.XXBTZUSD.c[0]; if (p > 0) { src = 'Kraken'; return p; } return null; };
  const cbPx = async () => { const j = await gj('https://api.exchange.coinbase.com/products/BTC-USD/ticker'); const p = j && +j.price; return p > 0 ? p : null; };
  const day = t => new Date(t * 1000).toISOString().slice(0, 10);

  async function market(now) { lastMk = now; const j = await gj(`${API}/markets?series_ticker=KXBTC15M&status=open&limit=5`, 8000); if (!j) return;
    const m = (j.markets || []).filter(x => Date.parse(x.close_time) / 1000 > now).sort((a, b) => Date.parse(a.close_time) - Date.parse(b.close_time))[0]; if (!m) return;
    if (!M || M.ticker !== m.ticker) { M = { ticker: m.ticker, open: Date.parse(m.open_time) / 1000, close: Date.parse(m.close_time) / 1000 }; for (const k in cool) delete cool[k]; } health.kalshi = now; }

  async function gradePending(now) { lastGrade = now; const tks = [...new Set(S.pending.filter(b => b.close + 20 < now).map(b => b.tk))].slice(0, 3);
    for (const tk of tks) { const j = await gj(`${API}/markets/${tk}`, 8000); const res = j && j.market && j.market.result; const old = S.pending.find(b => b.tk === tk).close + 3600 < now;
      if (res !== 'yes' && res !== 'no') { if (old) { S.pending = S.pending.filter(b => b.tk !== tk); dirty = true; } continue; } // no result an hour later: dropped, not graded
      for (const b of S.pending.filter(x => x.tk === tk)) { const g = grade(b, res), d = day(b.t), st = S.stats[b.v] || (S.stats[b.v] = {}), r = st[d] || (st[d] = { n: 0, w: 0, p: 0, pnl: 0, q: 0, c: 0, cn: 0 });
        r.n++; r.w += g.win; r.p = r4(r.p + b.p); r.pnl = r4(r.pnl + g.pnl); r.q = r4(r.q + g.pnl * g.pnl); if (g.ctl != null) { r.c = r4(r.c + g.ctl); r.cn++; }
        S.recent.unshift({ v: b.v, t: Math.round(b.t), left: b.left, d: b.d, p: b.p, win: g.win, pnl: g.pnl }); }
      S.recent = S.recent.slice(0, 30); S.pending = S.pending.filter(b => b.tk !== tk); dirty = true; }
    for (const v in S.stats) { const ds = Object.keys(S.stats[v]).sort(); while (ds.length > 90) delete S.stats[v][ds.shift()]; } }

  async function tick() { const now = Date.now() / 1000;
    const [a, b] = await Promise.all([leaderPx(), cbPx()]); const t = Date.now() / 1000;
    if (a && src !== lastSrc) { lead.length = 0; lastSrc = src; } // a different exchange quotes a slightly different price: never read that step as a jump
    if (a) { lead.push([t, a]); health.lead = t; } if (b) { cb.push([t, b]); health.cb = t; }
    while (lead.length && lead[0][0] < t - 90) lead.shift(); while (cb.length && cb[0][0] < t - 90) cb.shift();
    if (!M || now >= M.close || now - lastMk > 45) await market(now);
    if (S.pending.length && now - lastGrade > 20) await gradePending(now);
    if (!M || !a) return; const left = M.close - t; if (left < 60 || left > 780) return;
    const fired = []; const g = gapBps(lead, cb, t);
    for (const s of SIGNALS) { if (cool[s.id] && t - cool[s.id] < 60) continue; const x = s.kind === 'jump' ? retBps(lead, t, s.W) : g; if (x == null || Math.abs(x) < s.TH) continue; cool[s.id] = t; fired.push({ s, d: x > 0 ? 1 : -1 }); }
    if (!fired.length) return;
    const ask = askFromBook(await gj(`${API}/markets/${M.ticker}/orderbook?depth=1`, 4000)); const t2 = Date.now() / 1000;
    for (const f of fired) { const p = f.d > 0 ? ask.yes : ask.no, po = f.d > 0 ? ask.no : ask.yes; if (p == null || p < 0.1 || p > 0.9) continue;
      S.pending.push({ v: f.s.id, tk: M.ticker, close: M.close, t: +t2.toFixed(1), left: Math.round(M.close - t2), d: f.d, p, po }); lastFire = { v: f.s.id, d: f.d, p, t: t2 }; dirty = true; }
    if (S.pending.length > 3000) S.pending = S.pending.slice(-3000); }

  function state() { const now = Date.now() / 1000; const px = lead.length ? lead[lead.length - 1][1] : 0; const rows = SIGNALS.map(s => ({ id: s.id, label: labelOf(s, px), ...verdict(S.stats[s.id]) })).sort((x, y) => (y.status === 'proven') - (x.status === 'proven') || y.n - x.n);
    const proven = rows.filter(r => r.status === 'proven').sort((x, y) => y.ev - x.ev), all = rows.reduce((a, r) => (a.n += r.n, a.pnl += r.ev * r.n, a.c += r.ctl * r.n, a), { n: 0, pnl: 0, c: 0 });
    const live = proven.length && lastFire && now - lastFire.t < 20 && proven.some(r => r.id === lastFire.v) ? lastFire : null;
    return { updated: new Date().toISOString(), mode: 'shadow', started: S.started, leader: src, signals: rows, all: { n: all.n, ev: all.n ? r4(all.pnl / all.n) : 0, ctl: all.n ? r4(all.c / all.n) : 0 },
      call: live ? { bet: live.d > 0 ? 'UP' : 'DOWN', p: live.p, v: live.v } : { bet: 'NO BET', why: proven.length ? 'No proven signal is firing right now.' : 'No signal has proven an edge yet.' },
      verdict: proven.length ? `${proven.length} signal${proven.length > 1 ? 's' : ''} proven on fresh bets (best ${proven[0].label}: ${(proven[0].ev * 100).toFixed(1)}c a bet on ${proven[0].n}).` : all.n ? `No proven edge yet: ${all.n} paper bets, ${(all.pnl / all.n * 100).toFixed(1)}c a bet after fees.` : 'No graded paper bets yet.',
      window: M ? { ticker: M.ticker, close: M.close } : null, waiting: S.pending.length, test: TEST, health: { leaderAgo: health.lead ? Math.round(now - health.lead) : null, coinbaseAgo: health.cb ? Math.round(now - health.cb) : null },
      stats: S.stats, pending: S.pending, recent: S.recent }; }
  return { tick, state, get dirty() { return dirty; }, clean() { dirty = false; } };
}

// Run by hand: node scripts/lead_lab.mjs [seconds]  (watches for that long, prints what fired; saves nothing)
if (process.argv[1] && process.argv[1].endsWith('lead_lab.mjs')) { const secs = +(process.argv[2] || 60), L = createLead(null), end = Date.now() + secs * 1000;
  while (Date.now() < end) { const t0 = Date.now(); await L.tick(); await new Promise(r => setTimeout(r, Math.max(100, 1000 - (Date.now() - t0)))); }
  const st = L.state(); console.log(JSON.stringify({ leader: st.leader, window: st.window, call: st.call, verdict: st.verdict, waiting: st.waiting, graded: st.signals.filter(r => r.n), recent: st.recent.slice(0, 5), pending: st.pending.slice(-5), health: st.health }, null, 1));
  if (process.argv[3]) (await import('node:fs')).writeFileSync(process.argv[3], JSON.stringify(st)); }
