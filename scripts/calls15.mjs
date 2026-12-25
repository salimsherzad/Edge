// OUR CALL FOR EVERY 15-MINUTE MARKET (v13.28, Dec 25, Salim: "the same way we do Bitcoin: our own reading that predicts the next round
// for the other coins AND for commodities, FX and Treasuries; when a coin has a real reason to close the other way than Bitcoin, say so;
// when it has none, it goes with Bitcoin, don't mix them for nothing").
// For each market the robot's next-round rule (engine.js nextCall: size of this round's move, RSI, buyers' / sellers' zones, with the
// 15-minute and 1-hour trend, structure and volume as confluences) is worked out on that market's OWN live candles:
//   coins: Coinbase 1-minute candles; commodities, currencies, the 10-year rate: Yahoo's free 1-minute feed (can be minutes late).
// Then the FOLLOW RULE (fixed Dec 25, Salim's words): a market that usually closes with its main market (Bitcoin, gold, euro, 10-year rate)
// takes the main market's side unless its own read has a real reason (grade A or B) for the other side: then it is marked SPLIT.
// A market that usually closes opposite its main takes the opposite side unless its own read has a real reason. Markets on their own
// (oil, natural gas, yen ...) always use their own read. No fresh price = NO CALL (never a guess).
// An early look every minute, FROZEN at 1:15 left; only the frozen call is graded (the market's own candle: close vs open of the round).
// Read-only: public prices in, calls out. Nothing here bets, and no bet / size / signal rule of the robot reads this.
export const SRC = { BTC: ['cb', 'BTC'], ETH: ['cb', 'ETH'], SOL: ['cb', 'SOL'], XRP: ['cb', 'XRP'], DOGE: ['cb', 'DOGE'], BNB: ['cb', 'BNB'], HYPE: ['cb', 'HYPE'], ZEC: ['cb', 'ZEC'], NEAR: ['cb', 'NEAR'],
  GOLD: ['yh', 'GC=F'], SILVER: ['yh', 'SI=F'], WTI: ['yh', 'CL=F'], BRENT: ['yh', 'BZ=F'], COPPER: ['yh', 'HG=F'], NATGAS: ['yh', 'NG=F'], PLATINUM: ['yh', 'PL=F'], PALLADIUM: ['yh', 'PA=F'],
  EURUSD: ['yh', 'EURUSD=X'], GBPUSD: ['yh', 'GBPUSD=X'], USDJPY: ['yh', 'JPY=X'], AUDUSD: ['yh', 'AUDUSD=X'], USDCAD: ['yh', 'CAD=X'], USDMXN: ['yh', 'MXN=X'], US10Y: ['yh', '^TNX'] };
export const FREEZE = 75, FRESH = { cb: 420, yh: 20 * 60 }; // seconds left when the call is frozen; how old the last price may be
export const agg = (m1, g) => { const o = new Map(); for (const b of m1) { const t = Math.floor(b.t / g) * g, x = o.get(t); if (!x) o.set(t, { t, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v || 0 }); else { x.h = Math.max(x.h, b.h); x.l = Math.min(x.l, b.l); x.c = b.c; x.v += b.v || 0; } } return [...o.values()].sort((a, b) => a.t - b.t); };
// One market's own read. c1 = 1-minute candles (oldest first), c15 / c60 optional (built from c1 when missing). Returns { s, g, why, late } or { x: reason }.
export function ownRead(E, kind, c1, c15, c60, nowS) { if (!c1 || c1.length < 60) return { x: 'no live price' };
  const last = c1[c1.length - 1], age = nowS - (last.t + 60); if (age > FRESH[kind]) return { x: age > 6 * 3600 ? 'market shut' : 'no fresh price' };
  if (c1.filter(b => b.t >= last.t - 1800).length < (kind === 'cb' ? 20 : 10)) return { x: 'too few trades right now' }; // a thin holiday feed gives junk readings
  const w0 = Math.floor(nowS / 900) * 900; let Tn = nowS, open;
  if (kind === 'cb') { const ob = c1.find(b => b.t >= w0); if (!ob) return { x: 'no price this round yet' }; open = ob.o; }
  else { Tn = last.t + 60; const back = Math.min(900, Math.max(60, nowS - w0)), ob = c1.find(b => b.t >= Tn - back); if (!ob) return { x: 'no fresh price' }; open = ob.o; } // a late feed: the latest stretch of the same length
  let R = null; try { R = E.nextCall(c15 || agg(c1, 900), c60 || agg(c1, 3600), c1.filter(b => b.t + 60 <= Tn), last.c, open, Tn); } catch (e) { R = null; }
  if (!R) return { x: 'not enough candles' };
  return { s: R.d > 0 ? 'u' : 'd', g: R.gr, why: String(R.why || '').slice(0, 110), late: kind === 'yh' && age >= 180 ? Math.round(age / 60) : 0 }; }
// THE FOLLOW RULE. own = this market's read ({ s, g } or { x }), main = the main market's final call (or null), group = 'main' | 'with' | 'opposite' | 'own'.
export function decide(own, main, group) { const has = own && own.s, m = main && main.s ? main.s : null, flip = s => s === 'u' ? 'd' : 'u', real = has && (own.g === 'A' || own.g === 'B');
  if (group === 'main' || group === 'own' || !group || group === 'unknown') return has ? { s: own.s, g: own.g, why: own.why, late: own.late, wk: own.g === 'C' ? 1 : 0 } : { x: (own && own.x) || 'no live price' };
  const base = m ? (group === 'opposite' ? flip(m) : m) : null; // where the main market puts it
  if (!base) return has ? { s: own.s, g: own.g, why: own.why, late: own.late, wk: own.g === 'C' ? 1 : 0 } : { x: (own && own.x) || 'no live price' };
  if (!has) return { s: base, g: 'F', f: 1, why: (own && own.x ? own.x + ': ' : '') + (group === 'opposite' ? 'usually closes opposite its main market' : 'goes with its main market') };
  if (own.s === base) return { s: base, g: own.g, why: own.why, late: own.late };
  if (real) return { s: own.s, g: own.g, why: own.why, late: own.late, sp: 1 }; // its own real reason against the main market
  return { s: base, g: 'F', f: 1, why: 'nothing strong of its own: ' + (group === 'opposite' ? 'opposite its main market, as usual' : 'goes with its main market') }; }
// groups = data/kalshi15_groups.json rows; reads = { k: ownRead }. Mains first, then everyone else.
export function buildCalls(groups, reads) { const rows = {}, mainOf = {};
  for (const x of groups) if (x.main) { rows[x.k] = decide(reads[x.k], null, 'main'); mainOf[x.cat] = rows[x.k]; }
  for (const x of groups) if (!x.main) rows[x.k] = decide(reads[x.k], mainOf[x.cat], (x.lead && x.lead.group) || 'own');
  return rows; }
export const newRec = () => ({ since: new Date().toISOString().slice(0, 10), k: {}, cat: {}, split: { n: 0, r: 0 }, follow: { n: 0, r: 0 } });
// grade one frozen round: res = { k: +1 | -1 | 0 (flat) | null (no candles) }
export function grade(rec, groups, rows, res) { for (const x of groups) { const c = rows[x.k], r = res[x.k]; if (!c || !c.s || r == null || r === 0) continue; const ok = (c.s === 'u') === (r > 0) ? 1 : 0;
    const a = rec.k[x.k] ||= { n: 0, r: 0 }, b = rec.cat[x.cat] ||= { n: 0, r: 0 }; a.n++; a.r += ok; b.n++; b.r += ok; if (c.sp) { rec.split.n++; rec.split.r += ok; } if (c.f) { rec.follow.n++; rec.follow.r += ok; } } return rec; }

// ---- the live part (server): fetches, a look every minute, freeze, grade ----
export function createCalls({ E, groups, prev, fetchJSON, now = () => Date.now(), log = () => { } }) {
  const st = prev && prev.rec ? { w: prev.w || 0, final: prev.final || 0, rows: prev.rows || {}, pre: prev.pre || null, rec: prev.rec, pend: prev.pend || [], t: prev.t || 0 } : { w: 0, final: 0, rows: {}, pre: null, rec: newRec(), pend: [], t: 0 };
  const cache = {}, slow = {}; let n = 0, dirty = false;
  const get = fetchJSON || (async (u, h) => { const c = new AbortController(), t = setTimeout(() => c.abort(), 8000); try { const r = await fetch(u, { headers: h || {}, signal: c.signal }); return r.ok ? await r.json() : null; } catch (e) { return null; } finally { clearTimeout(t); } });
  const cb = async (sym, g) => { const j = await get(`https://api.exchange.coinbase.com/products/${sym}-USD/candles?granularity=${g}`); return Array.isArray(j) ? j.map(([t, l, h, o, c, v]) => ({ t, o, h, l, c, v })).sort((a, b) => a.t - b.t) : null; };
  const yh = async sym => { const j = await get(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?interval=1m&range=5d`, { 'User-Agent': 'Mozilla/5.0' }); const r = j && j.chart && j.chart.result && j.chart.result[0], q = r && r.indicators && r.indicators.quote && r.indicators.quote[0]; if (!q || !r.timestamp) return null;
    const out = []; r.timestamp.forEach((t, i) => { if (q.close[i] != null) out.push({ t: Math.floor(t / 60) * 60, o: q.open[i] ?? q.close[i], h: q.high[i] ?? q.close[i], l: q.low[i] ?? q.close[i], c: q.close[i], v: q.volume[i] || 0 }); }); return out; };
  async function load(k, w0, wantYahoo) { const s = SRC[k]; if (!s) return; try {
      if (s[0] === 'cb') { const m1 = await cb(s[1], 60); if (m1) cache[k] = { ...(cache[k] || {}), c1: m1 }; if (!slow[k] || slow[k].w !== w0) { const a = await cb(s[1], 900), b = await cb(s[1], 3600); if (a && b) slow[k] = { w: w0, c15: a, c60: b }; } }
      else if (wantYahoo) { const m1 = await yh(s[1]); if (m1) cache[k] = { c1: m1 }; } } catch (e) { } }
  async function tick() { const T = Math.floor(now() / 1000), w0 = Math.floor(T / 900) * 900, next = w0 + 900, left = next - T; n++;
    if (st.w !== next) { if (st.w === w0 && Object.keys(st.rows).length) { st.pre = { w: st.w, rows: st.rows }; st.pend.push({ w: st.w, rows: st.rows }); } else if (!st.pre || st.pre.w !== w0) st.pre = null; st.w = next; st.final = 0; st.rows = {}; st.pend = st.pend.filter(p => T < p.w + 3 * 3600).slice(-6); dirty = true; }
    const wantY = n % 3 === 1 || left <= FREEZE + 45, ks = groups.map(x => x.k).filter(k => SRC[k]);
    if (!st.final || st.pend.length) for (let i = 0; i < ks.length; i += 6) await Promise.all(ks.slice(i, i + 6).map(k => load(k, w0, wantY)));
    if (!st.final) { const reads = {}; for (const x of groups) { const s = SRC[x.k], c = cache[x.k]; reads[x.k] = !s ? { x: 'no live price' } : !c || !c.c1 ? { x: 'no live price' } : ownRead(E, s[0], c.c1, s[0] === 'cb' && slow[x.k] ? slow[x.k].c15 : null, s[0] === 'cb' && slow[x.k] ? slow[x.k].c60 : null, T); }
      st.rows = buildCalls(groups, reads); st.t = T; if (left <= FREEZE) st.final = 1; dirty = true; }
    // grade frozen rounds from each market's own candles (coins 90 s after the close; the slower feed a few minutes later)
    for (const p of st.pend.slice()) { if (T < p.w + 900 + 90) continue; const res = {}; let waiting = 0;
      for (const x of groups) { if (!p.rows[x.k] || !p.rows[x.k].s || p.done && p.done[x.k]) continue; const c = cache[x.k] && cache[x.k].c1, o = c && c.find(b => b.t >= p.w && b.t < p.w + 300), e = c && [...c].reverse().find(b => b.t <= p.w + 840 && b.t >= p.w + 540);
        if (o && e && e.t > o.t) { res[x.k] = e.c > o.o ? 1 : e.c < o.o ? -1 : 0; (p.done ||= {})[x.k] = 1; } else if (SRC[x.k] && SRC[x.k][0] === 'yh' && T < p.w + 900 + 1500 && c && c.length && T - c[c.length - 1].t < 3600) waiting++; else (p.done ||= {})[x.k] = 1; }
      if (Object.keys(res).length) { grade(st.rec, groups, p.rows, res); dirty = true; } if (!waiting) st.pend = st.pend.filter(q => q !== p); } }
  return { tick, state: () => ({ w: st.w, final: st.final, t: st.t, rows: st.rows, pre: st.pre, rec: st.rec, pend: st.pend }), get dirty() { return dirty; }, clean() { dirty = false; } };
}
