(function (root) {
const E = (() => {
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  // ---- learning hooks (filled from data/learning.json) ----
  let LW = { readW: {}, compW: {}, blocks: [] };
  function setLearn(L) { LW = Object.assign({ readW: {}, compW: {}, blocks: [] }, L || {}); }
  function blockFor(q) { return (LW.blocks || []).find(b => (!b.until || b.until > (q.now || Date.now())) && b.kind === q.kind && (b.dir == null || b.dir === q.dir) && (b.hour == null || b.hour === q.hour) && (b.grade == null || b.grade === q.grade) && (b.H == null || b.H === q.H) && (b.src == null || b.src === q.src)) || null; }
  const last = (a, k = 1) => a[a.length - k];
  const ema = (a, n) => { const k = 2 / (n + 1); const o = []; let p; for (let i = 0; i < a.length; i++) { p = i ? a[i] * k + p * (1 - k) : a[i]; o.push(p); } return o; };
  const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
  const closes = c => c.map(b => b.c);
  function atr(c, n = 14) { if (c.length < 2) return 0; const tr = []; for (let i = Math.max(1, c.length - n); i < c.length; i++) { const b = c[i], p = c[i - 1].c; tr.push(Math.max(b.h - b.l, Math.abs(b.h - p), Math.abs(b.l - p))); } return avg(tr); }
  function rsi(c, n = 14) { const x = closes(c); if (x.length <= n) return 50; let g = 0, l = 0; for (let i = x.length - n; i < x.length; i++) { const d = x[i] - x[i - 1]; if (d > 0) g += d; else l -= d; } if (l === 0) return 100; return 100 - 100 / (1 + g / l); }
  function sigma1(c, n = 120) { const x = closes(c).slice(-n - 1); if (x.length < 5) return 1; const d = []; for (let i = 1; i < x.length; i++) d.push(x[i] - x[i - 1]); const m = avg(d); return Math.sqrt(avg(d.map(v => (v - m) ** 2))) || 1; }
  function cdf(x) { const t = 1 / (1 + 0.2316419 * Math.abs(x)); const d = 0.3989423 * Math.exp(-x * x / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; }
  function pivots(c, len = 3) { const hi = [], lo = []; for (let i = len; i < c.length - len; i++) { let isH = true, isL = true; for (let j = i - len; j <= i + len; j++) { if (j === i) continue; if (c[j].h >= c[i].h) isH = false; if (c[j].l <= c[i].l) isL = false; } if (isH) hi.push({ i, p: c[i].h, t: c[i].t }); if (isL) lo.push({ i, p: c[i].l, t: c[i].t }); } return { hi, lo }; }
  function structure(c, len = 3) { const { hi, lo } = pivots(c, len); if (hi.length < 2 || lo.length < 2) return 0; const h0 = last(hi).p, h1 = last(hi, 2).p, l0 = last(lo).p, l1 = last(lo, 2).p; if (h0 > h1 && l0 > l1) return 1; if (h0 < h1 && l0 < l1) return -1; return 0; }
  function trend(c, f = 20, s = 50) { if (c.length < s) return 0; const x = closes(c); const a = last(ema(x, f)), b = last(ema(x, s)), p = last(x); if (p > a && a > b) return 1; if (p < a && a < b) return -1; return a > b ? 0.35 : -0.35; }
  function zones(c, a, len = 3) {
    const { hi, lo } = pivots(c, len); const sup = [], dem = [];
    for (const h of hi) { const b = c[h.i]; const top = h.p, bot = Math.min(Math.max(b.o, b.c), top - 0.15 * a); let broken = false; for (let k = h.i + len + 1; k < c.length; k++) if (c[k].c > top) { broken = true; break; } if (!broken) sup.push({ top, bot, t: h.t, i: h.i }); }
    for (const l of lo) { const b = c[l.i]; const bot = l.p, top = Math.max(Math.min(b.o, b.c), bot + 0.15 * a); let broken = false; for (let k = l.i + len + 1; k < c.length; k++) if (c[k].c < bot) { broken = true; break; } if (!broken) dem.push({ top, bot, t: l.t, i: l.i }); }
    return { sup: sup.slice(-4), dem: dem.slice(-4) };
  }
  function rejects(c, z, look = 8) {
    let rs = 99, rd = 99;
    for (let k = Math.max(0, c.length - look); k < c.length; k++) {
      const b = c[k], ago = c.length - 1 - k;
      for (const s of z.sup) if (k > s.i && b.h >= s.bot && b.c < s.bot && b.c < b.o) rs = Math.min(rs, ago);
      for (const d of z.dem) if (k > d.i && b.l <= d.top && b.c > d.top && b.c > b.o) rd = Math.min(rd, ago);
    }
    return { rs, rd };
  }
  function sweep(c, look = 3, range = 20) {
    let bull = false, bear = false;
    for (let k = c.length - look; k < c.length; k++) { if (k - range < 0) continue; const seg = c.slice(k - range, k); const lo = Math.min(...seg.map(b => b.l)), hi = Math.max(...seg.map(b => b.h)); if (c[k].l < lo && c[k].c > lo) bull = true; if (c[k].h > hi && c[k].c < hi) bear = true; }
    return bull && !bear ? 1 : bear && !bull ? -1 : 0;
  }
  function vwap(c, n) { const s = c.slice(-n); let pv = 0, v = 0; for (const b of s) { pv += (b.h + b.l + b.c) / 3 * b.v; v += b.v; } return v ? pv / v : last(c).c; }
  function shapeFlow(c, n) { let buy = 0, sell = 0; for (const b of c.slice(-n)) { const r = b.h > b.l ? (b.c - b.l) / (b.h - b.l) : 0.5; buy += b.v * r; sell += b.v * (1 - r); } return { buy, sell }; }
  function nearest(levels, price, dir, minGap) { let best = null; for (const L of levels) { if (!isFinite(L)) continue; const d = (L - price) * dir; if (d >= minGap && (best === null || d < best)) best = d; } return best; }

  function reads(ctx) {
    const { c1, c5, c15, c60, eth5, flow, ai, now } = ctx;
    const price = last(c1).c, a1 = atr(c1), a5 = atr(c5) || a1 * 2.2;
    const out = [];
    const add = (key, name, vote, w, why, fast = false) => out.push({ key, name, vote: clamp(vote, -1, 1), w: +(w * (LW.readW[key] ?? 1)).toFixed(2), why, fast });
    { const x = closes(c1); const e9 = last(ema(x, 9)), e21 = last(ema(x, 21)); const v = e9 > e21 && price > e9 ? 1 : e9 < e21 && price < e9 ? -1 : e9 > e21 ? 0.4 : -0.4; add('t1', '1-min trend', v, 1, v > 0 ? 'Fast average above slow, price riding it' : 'Fast average below slow, price under it', true); }
    { const v = trend(c5); add('t5', '5-min trend', v, 1.5, v >= 1 ? 'Price above both averages, rising' : v <= -1 ? 'Price below both averages, falling' : 'Mixed, averages crossing', true); }
    { const v = trend(c15); add('t15', '15-min trend', v, 1.5, v >= 1 ? 'Up trend' : v <= -1 ? 'Down trend' : 'Mixed'); }
    { const v = trend(c60); add('t60', '1-hour trend', v, 1.5, v >= 1 ? 'Up trend' : v <= -1 ? 'Down trend' : 'Mixed'); }
    { const v = structure(c5, 3); add('st', 'Structure (5-min)', v, 1.5, v > 0 ? 'Higher highs and higher lows' : v < 0 ? 'Lower highs and lower lows' : 'No clean structure', true); }
    if (flow && flow.live) {
      const tot = flow.buy3 + flow.sell3; const r = tot ? (flow.buy3 - flow.sell3) / tot : 0;
      add('of', 'Real buy vs sell (3 min)', Math.abs(r) < 0.05 ? 0 : r * 4, 2, `Buyers ${Math.round(50 + r * 50)}% of traded volume`, true);
      const pc = flow.pChg10, cc = flow.cvdChg10;
      const div = pc > 0.3 * a1 && cc < 0 ? -1 : pc < -0.3 * a1 && cc > 0 ? 1 : 0;
      add('dv', 'Hidden divergence', div, 1.5, div < 0 ? 'Price rising but sellers winning the trades: weak move' : div > 0 ? 'Price falling but buyers winning the trades: weak drop' : 'Price and real trades agree', true);
      const ab = r > 0.25 && flow.pChg3 <= 0.1 * a1 ? -1 : r < -0.25 && flow.pChg3 >= -0.1 * a1 ? 1 : 0;
      add('ab', 'Absorption', ab, 1.5, ab < 0 ? 'Heavy buying but price not moving: sellers absorbing' : ab > 0 ? 'Heavy selling but price holding: buyers absorbing' : 'No absorption', true);
    } else {
      const f = shapeFlow(c1, 5); const r = (f.buy - f.sell) / ((f.buy + f.sell) || 1);
      add('of', 'Buy vs sell (estimate)', r * 4, 0.75, 'No live trades yet, estimated from candles', true);
    }
    { const vw = vwap(c1, 600); const v = price > vw + 0.2 * a5 ? 1 : price < vw - 0.2 * a5 ? -1 : 0; add('vw', 'VWAP', v, 1, v > 0 ? 'Above the average traded price' : v < 0 ? 'Below the average traded price' : 'Sitting on VWAP', true); }
    const z1 = zones(c1, a1, 3), z5 = zones(c5, a5, 3); const zAll = { sup: [...z1.sup, ...z5.sup], dem: [...z1.dem, ...z5.dem] };
    const rj = rejects(c1, zAll, 8);
    {
      let v = 0, why = 'No zone pressure nearby';
      const up = nearest(zAll.sup.map(s => s.bot), price, 1, 0), dn = nearest(zAll.dem.map(d => d.top), price, -1, 0);
      if (rj.rs <= 8 && rj.rs <= rj.rd) { v = -1; why = `Rejected at supply ${rj.rs} min ago: likely to drift down toward demand`; }
      else if (rj.rd <= 8) { v = 1; why = `Rejected at demand ${rj.rd} min ago: likely to bounce toward supply`; }
      else if (up !== null && up < 0.8 * a5 && (dn === null || dn > 1.6 * a5)) { v = -0.6; why = 'Supply ceiling close above, room below'; }
      else if (dn !== null && dn < 0.8 * a5 && (up === null || up > 1.6 * a5)) { v = 0.6; why = 'Demand floor close below, room above'; }
      add('zn', 'Zones and rejects', v, 2.5, why, true);
    }
    { const v = sweep(c1); add('sw', 'Liquidity sweep', v, 1.5, v > 0 ? 'Swept the lows and snapped back up' : v < 0 ? 'Swept the highs and snapped back down' : 'No sweep', true); }
    { const r = rsi(c1, 7); const v = r < 22 ? 0.7 : r > 78 ? -0.7 : 0; add('rs', 'Overstretched', v, 0.75, v > 0 ? 'Sold too hard, snap-back likely' : v < 0 ? 'Bought too hard, pullback likely' : 'Not stretched', true); }
    if (eth5 && eth5.length > 20) { const ea = atr(eth5); const ch = last(eth5).c - eth5[eth5.length - 4].c; const v = ea ? clamp(ch / ea, -1, 1) : 0; add('eth', 'Ethereum confirms', Math.abs(v) < 0.3 ? 0 : v, 1, v > 0.3 ? 'ETH pushing up too' : v < -0.3 ? 'ETH pushing down too' : 'ETH flat'); }
    { const ch = price - c5[Math.max(0, c5.length - 4)].c; const v = a5 ? clamp(ch / (1.5 * a5), -1, 1) : 0; add('mo', 'Momentum (15 min)', Math.abs(v) < 0.2 ? 0 : v, 1, v > 0.2 ? 'Strong push up' : v < -0.2 ? 'Strong push down' : 'No real push', true); }
    { const s = c60.slice(-24); const hi = Math.max(...s.map(b => b.h)), lo = Math.min(...s.map(b => b.l)); const pos = hi > lo ? (price - lo) / (hi - lo) : 0.5; const v = pos > 0.9 ? -0.5 : pos < 0.1 ? 0.5 : 0; add('rg', 'Range position (24h)', v, 0.5, `${Math.round(pos * 100)}% of the day range${v ? (v < 0 ? ', near the top' : ', near the bottom') : ''}`); }
    { const b = c1[c1.length - 2] || last(c1); const av = avg(c1.slice(-22, -2).map(x => x.v)); const v = av && b.v > 2.5 * av ? Math.sign(b.c - b.o) : 0; add('vs', 'Volume spike', v, 1, v > 0 ? 'Big buying volume candle' : v < 0 ? 'Big selling volume candle' : 'Normal volume', true); }
    if (ai && ai.t && now - ai.t < 10 * 60000 && ai.dir) add('ai', 'AI read', ai.dir * ai.conf, 2.5, ai.short || 'AI call');
    return { list: out, zones: zAll, z1, z5, rj, a1, a5, price };
  }
  function score(list, fastOnly = false) { let s = 0, w = 0; for (const r of list) { if (fastOnly && !r.fast) continue; s += r.vote * r.w; w += r.w; } return w ? s / w : 0; }

  function windowFc(H, nowMs, c1, s, cal, strikeOverride) {
    const nowMin = nowMs / 60000; const ws = Math.floor(nowMin / H) * H; const we = ws + H;
    let line = null; const prev = c1.find(b => b.t / 60 === ws - 1); const first = c1.find(b => b.t / 60 === ws);
    if (prev) line = (prev.o + prev.h + prev.l + prev.c) / 4; else if (first) line = first.o;
    if (strikeOverride) line = strikeOverride;
    const price = last(c1).c; const left = Math.max(we - nowMin, 0.3); const sg = sigma1(c1);
    const drift = s * cal * sg * Math.sqrt(left); const sd = sg * Math.sqrt(left);
    const pUp = line === null ? 0.5 : cdf((price - line + drift) / sd);
    return { H, ws, we, line, left, pUp, side: pUp >= 0.5 ? 'UP' : 'DOWN', p: Math.max(pUp, 1 - pUp), proj: price + drift, sd, elapsed: (nowMin - ws) / H };
  }
  function betRule(f, s, rj, pMin, pMax) {
    const minE = f.H === 5 ? 0.2 : 0.12, maxE = f.H === 5 ? 0.6 : 0.67;
    const agree = (f.side === 'UP' && s >= 0.25) || (f.side === 'DOWN' && s <= -0.25);
    const blocked = (f.side === 'UP' && rj.rs <= 5) || (f.side === 'DOWN' && rj.rd <= 5);
    return !!f.line && f.elapsed >= minE && f.elapsed <= maxE && f.p >= pMin && f.p <= pMax && agree && !blocked;
  }

  // Which Kalshi bets are worth taking (7-day replay, Dec 2): Classic lost money in every window (-7 to -12c a bet);
  // A+ setups lost (~33% wins); A setups priced 45-65c made money (+6c a bet, ~13 a day).
  // Honest odds: the learning robot checks every morning how often each window's forecast came true at each % (a reliability check,
  // as weather forecasters do). If the app has been overconfident (slope k under 1), shrink the price toward 50/50; never stretch it.
  function calP(H, p) { const c = LW.calib && LW.calib[H]; if (!c || !(c.n >= 300) || !(c.k < 0.97)) return p; const k = clamp(c.k, 0.5, 1); return 0.5 + k * (p - 0.5); }
  function betOK(src, grade, p) {
    if (src !== 'setup') return { ok: false, why: 'Classic signals lost money in every window, so they are switched off' };
    if (grade !== 'A') return { ok: false, why: grade === 'A+' ? 'A+ setups have been losing on Kalshi bets' : 'Only A setups are bet' };
    if (p < 0.45) return { ok: false, why: 'Too much of a long shot (under 45%)' };
    if (p > 0.65) return { ok: false, why: 'Too expensive (over 65¢): the payout is too small' };
    return { ok: true, why: '' };
  }
  function scalp(R, c1, prevWin) {
    const sf = score(R.list, true); const price = R.price, a1 = R.a1, a5 = R.a5;
    const dir = sf >= 0.42 ? 1 : sf <= -0.42 ? -1 : 0; if (!dir) return { dir: 0, sf };
    if (dir === 1 && (R.rj.rs <= 5)) return { dir: 0, sf, blocked: 'Fresh supply reject blocks LONG' };
    if (dir === -1 && (R.rj.rd <= 5)) return { dir: 0, sf, blocked: 'Fresh demand reject blocks SHORT' };
    const ceil = nearest(R.zones.sup.map(z => z.bot), price, 1, 0), floor = nearest(R.zones.dem.map(z => z.top), price, -1, 0);
    if (dir === 1 && ceil !== null && ceil < 0.35 * a5) return { dir: 0, sf, blocked: 'Supply right overhead' };
    if (dir === -1 && floor !== null && floor < 0.35 * a5) return { dir: 0, sf, blocked: 'Demand right underneath' };
    const pv = pivots(c1.slice(-120), 3);
    const lv = dir === 1 ? [...R.zones.sup.map(z => z.bot), ...pv.hi.map(p => p.p), prevWin && prevWin.h] : [...R.zones.dem.map(z => z.top), ...pv.lo.map(p => p.p), prevWin && prevWin.l];
    let dist = nearest(lv.filter(Boolean), price, dir, 0.3 * a5); if (dist === null) dist = 1.5 * a5; dist = Math.min(dist, 4 * a5);
    const mv = avg(c1.slice(-6).map((b, i, a) => i ? Math.abs(b.c - a[i - 1].c) : 0).slice(1));
    const pace = Math.max(mv, 0.35 * a1, 1);
    const minutes = clamp(Math.round(dist / pace), 2, 60);
    const tDist = Math.max(dist - Math.max(0.15 * a1, 0.03 * dist), 0.5 * dist); // exit a little before the level
    return { dir, sf, minutes, target: price + dir * tDist, entry: price };
  }

  function tradeChecks(ctx) {
    const { c15, c60, c6h, eth60, ai, now, price } = ctx; const out = [];
    const add = (name, v, why) => out.push({ name, vote: v, why });
    const a60 = atr(c60);
    const t6 = trend(c6h, 20, 50); add('6-hour trend', t6 >= 1 ? 1 : t6 <= -1 ? -1 : 0, 'Big picture');
    const t1 = trend(c60); add('1-hour trend', t1 >= 1 ? 1 : t1 <= -1 ? -1 : 0, 'Main trend');
    add('1-hour structure', structure(c60, 3), 'Highs and lows');
    const tq = trend(c15); add('15-min trend', tq >= 1 ? 1 : tq <= -1 ? -1 : 0, 'Entry timing');
    { const r = rsi(c60); add('1-hour momentum', r > 55 && r < 72 ? 1 : r < 45 && r > 28 ? -1 : 0, `RSI ${Math.round(r)}`); }
    { const vw = vwap(c60, 24); add('24h VWAP', price > vw ? 1 : -1, price > vw ? 'Above' : 'Below'); }
    { const f = shapeFlow(c60, 12); const r = (f.buy - f.sell) / ((f.buy + f.sell) || 1); add('12h buy vs sell', r > 0.04 ? 1 : r < -0.04 ? -1 : 0, `${Math.round(50 + r * 50)}% buyers (est.)`); }
    { const s = c60.slice(-48); const hi = Math.max(...s.map(b => b.h)), lo = Math.min(...s.map(b => b.l)); const pos = (price - lo) / ((hi - lo) || 1); add('2-day range spot', pos < 0.45 ? 1 : pos > 0.55 ? -1 : 0, pos < 0.45 ? 'Discount (cheap side)' : pos > 0.55 ? 'Premium (expensive side)' : 'Middle'); }
    add('Ethereum 1-hour', eth60 && eth60.length > 50 ? (trend(eth60) >= 1 ? 1 : trend(eth60) <= -1 ? -1 : 0) : 0, 'Confirmation');
    { const su = ctx.c15 && ctx.c15.length > 60 ? setup({ c1: c15, c5: c60, c60, c6h, eth1: null, btc15: c15, eth15: ctx.eth15, sol15: ctx.sol15, flowDir: 0, nowMs: now }) : null; const a15 = atr(c15); const z = zones(c15, a15, 3); const rj = rejects(c15, z, 3); const v = su && su.grade !== 'B' ? su.dir : rj.rd <= 3 ? 1 : rj.rs <= 3 ? -1 : 0; add('15-min setup', v, su && su.grade !== 'B' ? `${su.grade} ${su.dir > 0 ? 'long' : 'short'}: ${su.reasons[0]}` : v ? 'Zone reject' : 'No setup yet'); }
    { const ch = price - c60[Math.max(0, c60.length - 4)].c; add('3-hour push', ch > 0.5 * a60 ? 1 : ch < -0.5 * a60 ? -1 : 0, `$${Math.round(ch)}`); }
    add('AI trade view', ai && ai.t && now - ai.t < 30 * 60000 && ai.tradeDir ? ai.tradeDir : 0, ai && ai.tradeDir ? 'From the last AI read' : 'No fresh AI read');
    return { list: out, a60 };
  }
  // KEY ZONES for day trades: on each side one NEAR zone (closest to price) and one STRONG zone
  // (biggest score: 1-hour beats 15-min, sharp move away, rejections, still unbroken). Built from 15m + 1h candles.
  function keyZones(c15, c60, price, c6h, c1d, opt = {}) {
    const a15 = atr(c15), a60 = atr(c60), a6 = c6h && c6h.length > 20 ? atr(c6h) : 0, aD = c1d && c1d.length > 20 ? atr(c1d) : 0; const all = [];
    // FLIPPED ZONES (opt.flip, chart only, v8.6): a supply zone that price closes above turns into demand (and broken demand into
    // supply), until price closes back through its far side. Not used by the trade logic.
    const flipZ = (c, a, tf, side, top, bot, bk) => { let touch = 0;
      for (let j = bk + 1; j < c.length; j++) { if (side === 'dem' ? c[j].c < bot : c[j].c > top) return; if (side === 'dem' ? c[j].l <= top && c[j].c > top : c[j].h >= bot && c[j].c < bot) touch++; }
      all.push({ side, top, bot, tf, touch, dep: 0, flip: 1, score: (tf >= 360 ? 2.2 : tf === 60 ? 1.6 : 1) * 1.5 + 0.5 * Math.min(touch, 4), t: c[bk].t }); };
    const build = (c, a, tf) => {
      if (!c || c.length < 20 || !a) return; const { hi, lo } = pivots(c, tf <= 5 ? 2 : 3); // 5-min zones confirm after 10 min (v9.1), 1-min after 2 min
      for (const h of hi) { const b = c[h.i]; const top = h.p, bot = Math.max(Math.min(Math.max(b.o, b.c), top - 0.15 * a), top - 0.6 * a); let broken = false, touch = 0;
        let bk = -1; for (let k = h.i + 4; k < c.length; k++) { if (c[k].c > top) { broken = true; bk = k; break; } if (c[k].h >= bot && c[k].c < bot) touch++; }
        if (broken) { if (opt.flip) flipZ(c, a, tf, 'dem', top, bot, bk); continue; } const af = c.slice(h.i + 1, h.i + 7); const dep = af.length ? (top - Math.min(...af.map(x => x.l))) / a : 0;
        all.push({ side: 'sup', top, bot, tf, touch, dep: +dep.toFixed(1), score: (tf >= 360 ? 2.2 : tf === 60 ? 1.6 : 1) * (1 + Math.min(dep, 4)) + 0.5 * Math.min(touch, 4), t: h.t }); }
      for (const l of lo) { const b = c[l.i]; const bot = l.p, top = Math.min(Math.max(Math.min(b.o, b.c), bot + 0.15 * a), bot + 0.6 * a); let broken = false, touch = 0;
        let bk = -1; for (let k = l.i + 4; k < c.length; k++) { if (c[k].c < bot) { broken = true; bk = k; break; } if (c[k].l <= top && c[k].c > top) touch++; }
        if (broken) { if (opt.flip) flipZ(c, a, tf, 'sup', top, bot, bk); continue; } const af = c.slice(l.i + 1, l.i + 7); const dep = af.length ? (Math.max(...af.map(x => x.h)) - bot) / a : 0;
        all.push({ side: 'dem', top, bot, tf, touch, dep: +dep.toFixed(1), score: (tf >= 360 ? 2.2 : tf === 60 ? 1.6 : 1) * (1 + Math.min(dep, 4)) + 0.5 * Math.min(touch, 4), t: l.t }); }
    };
    // BASE zones (rally-base-drop / drop-base-rally): the small candle(s) right before a strong move away.
    // Catches the lower highs / higher lows that swing pivots miss in a fast trend.
    const bases = (c, a, tf) => {
      if (!c || c.length < 20 || !a) return;
      for (let i = 2; i < c.length - 2; i++) { const b = c[i]; const body = Math.abs(b.c - b.o); if (body > 0.8 * a) continue; // base = small candle
        const nx = c.slice(i + 1, i + 4); const lowN = Math.min(...nx.map(x => x.l)), highN = Math.max(...nx.map(x => x.h));
        if (b.l - lowN >= 1.2 * a && nx[0].c < b.l + 0.3 * a) { // strong drop after it -> SUPPLY
          const top = b.h, bot = Math.max(Math.min(b.o, b.c), top - 0.6 * a); let broken = false, touch = 0;
          for (let k = i + 2; k < c.length; k++) { if (c[k].c > top) { broken = true; break; } if (c[k].h >= bot && c[k].c < bot) touch++; }
          if (!broken) { const dep = (b.l - lowN) / a; all.push({ side: 'sup', top, bot, tf, touch, dep: +dep.toFixed(1), base: 1, score: (tf >= 360 ? 2.2 : tf === 60 ? 1.6 : 1) * (1 + Math.min(dep, 4)) + 0.5 * Math.min(touch, 4), t: b.t }); } }
        if (highN - b.h >= 1.2 * a && nx[0].c > b.h - 0.3 * a) { // strong rally after it -> DEMAND
          const bot = b.l, top = Math.min(Math.max(b.o, b.c), bot + 0.6 * a); let broken = false, touch = 0;
          for (let k = i + 2; k < c.length; k++) { if (c[k].c < bot) { broken = true; break; } if (c[k].l <= top && c[k].c > top) touch++; }
          if (!broken) { const dep = (highN - b.h) / a; all.push({ side: 'dem', top, bot, tf, touch, dep: +dep.toFixed(1), base: 1, score: (tf >= 360 ? 2.2 : tf === 60 ? 1.6 : 1) * (1 + Math.min(dep, 4)) + 0.5 * Math.min(touch, 4), t: b.t }); } }
      }
    };
    if (opt.c5 && opt.c5.length > 40) build(opt.c5, atr(opt.c5), 5); // chart only (v8.7): small zones close to price
    if (opt.c1 && opt.c1.length > 60) build(opt.c1, atr(opt.c1), 1); // chart only (Dec 7, Salim): 1-min zones right next to the price for 15-min trades
    build(c15, a15, 15); build(c60, a60, 60); if (a6) build(c6h, a6, 360); if (aD) build(c1d, aD, 1440); // 6h ~30 days, daily ~10 months
    if (!keyZones.noBase) { bases(c15, a15, 15); bases(c60, a60, 60); }
    // FRESH ZONES (v11.59, chart only via opt.chart, Salim Dec 9: "Bucko has a supply zone right at the new high, we don't"): the newest
    // high/low of the last ~30 small candles becomes a zone as soon as ONE candle has closed after it and price has pulled back from it
    // (swing pivots need 2 candles on each side, so a fresh spike top or V-bottom showed nothing for a while).
    if (opt.chart && opt.c1 && opt.c1.length > 20) { const c = opt.c1, a = atr(c) || 1, n = c.length, W = Math.min(30, n - 1), lastC = c[n - 1].c;
      let ih = n - W, il = n - W; for (let k = n - W; k < n; k++) { if (c[k].h >= c[ih].h) ih = k; if (c[k].l <= c[il].l) il = k; }
      if (ih <= n - 2 && lastC < c[ih].h - 0.25 * a) { const b = c[ih], top = b.h; all.push({ side: 'sup', top, bot: Math.max(Math.min(Math.max(b.o, b.c), top - 0.15 * a), top - 0.6 * a), tf: 1, touch: 0, dep: 0, fresh: 1, score: 1, t: b.t }); }
      if (il <= n - 2 && lastC > c[il].l + 0.25 * a) { const b = c[il], bot = b.l; all.push({ side: 'dem', top: Math.min(Math.max(Math.min(b.o, b.c), bot + 0.15 * a), bot + 0.6 * a), bot, tf: 1, touch: 0, dep: 0, fresh: 1, score: 1, t: b.t }); } }
    // chart: small zones get a visible minimum height (a few dollars), measured from the extreme (top of supply, bottom of demand)
    if (opt.chart) { const minH = Math.max(price * 0.0001, opt.c1 && opt.c1.length > 20 ? 0.8 * atr(opt.c1) : 0);
      for (const z of all) if (z.tf <= 5 && z.top - z.bot < minH) { if (z.side === 'sup') z.bot = z.top - minH; else z.top = z.bot + minH; } }
    // overlapping zones: keep the stronger one. Chart (v11.59): a small 10s/1m/5m zone is no longer swallowed by an overlapping
    // 15m/1h zone (that bigger zone often has price inside it and is then dropped, so the fresh zone vanished with it).
    const merged = [], cls = z => opt.chart ? (z.tf <= 5 ? 0 : 1) : 0;
    for (const z of all.sort((x, y) => y.score - x.score)) { const o = merged.find(m => m.side === z.side && cls(m) === cls(z) && z.bot <= m.top && z.top >= m.bot); if (o) { o.touch = Math.max(o.touch, z.touch); } else merged.push({ ...z }); }
    const range = 6 * a60, far = 16 * a60; // nearest within ~6 hourly moves; strong can be further (older 6-hour zones)
    const pick = (all2, dist) => { const list = all2.filter(z => dist(z) > 0 && dist(z) <= far).sort((x, y) => dist(x) - dist(y)); if (!list.length) return { near: null, strong: null, list: [] };
      const near = list[0]; const STRONG = 6; // strong = closest zone past the nearest one that scores high (1h/6h, sharp move, held)
      let strong = list.slice(1).find(z => z.score >= Math.max(STRONG, near.score)) || null; if (!strong && near.score >= STRONG) strong = near; return { near, strong, list: list.slice(0, 4) }; }; // list: nearest few (chart only, Dec 7)
    const sup = pick(merged.filter(z => z.side === 'sup'), z => z.bot - price), dem = pick(merged.filter(z => z.side === 'dem'), z => price - z.top);
    for (const z of [sup.near, sup.strong, dem.near, dem.strong]) if (z) z.label = (z.flip ? 'flipped (broken ' + (z.side === 'dem' ? 'supply' : 'demand') + ') ' : '') + (z.tf === 1440 ? 'daily' : z.tf === 360 ? '6-hour' : z.tf === 60 ? '1-hour' : z.tf === 5 ? '5-min' : z.tf === 1 ? '1-min' : '15-min') + (z.base ? ' base before a strong move' : '') + (z.touch ? `, held ${z.touch}x` : '') + (z.dep >= 2 ? ', sharp move away' : '');
    return { sup, dem, a60 };
  }
  // TREND FLIP (Supertrend 10 x 3 ATR on closed 15-min candles): always LONG or SHORT, flips when price closes through the line.
  // 30-day test Dec 3 (after $30 spread a flip): 15m +$16k BTC move, positive in both halves (~2 flips a day), but the profit came
  // from shorts in a falling month. 1-min / 5-min flips lost money after the spread, so they are not used.
  function supertrend(c, n = 10, m = 3) {
    const dir = [], line = []; let a = 0, up = 0, dn = 0, d = 1;
    for (let i = 0; i < c.length; i++) { const b = c[i], p = i ? c[i - 1] : null; const tr = p ? Math.max(b.h - b.l, Math.abs(b.h - p.c), Math.abs(b.l - p.c)) : b.h - b.l; a = i ? (a * (n - 1) + tr) / n : tr;
      const mid = (b.h + b.l) / 2, bu = mid + m * a, bl = mid - m * a; up = p && p.c <= up ? Math.min(bu, up) : bu; dn = p && p.c >= dn ? Math.max(bl, dn) : bl;
      if (d === 1 && b.c < dn) d = -1; else if (d === -1 && b.c > up) d = 1; dir.push(d); line.push(d === 1 ? dn : up); }
    return { dir, line };
  }
  // LIVE SCALP SIGNALS: 5-min breakout (close above the last 20 five-min highs = LONG, below the lows = SHORT),
  // only taken in the direction of the 15-min trend flip; otherwise FLAT (out). Uses closed candles only.
  // 30-day test Dec 3 after $30 spread: +$3,953 and +$4,574 (BTC move) in the two halves, ~4 signals a day, 30-40% wins
  // with bigger wins than losses. Without the 15m trend filter it was weaker; 1-min versions lost.
  function scalpSignals(c5, c15, n = 20) {
    if (!c5 || !c15 || c5.length < n + 5 || c15.length < 30) return null;
    const st = supertrend(c15).dir; const tr = new Map(c15.map((b, i) => [b.t, st[i]]));
    const trendAt = t => { let k = Math.floor((t + 300) / 900) * 900 - 900; for (let j = 0; j < 4; j++, k -= 900) if (tr.has(k)) return tr.get(k); return 0; };
    let d = 0, pos = 0; const ev = [];
    for (let i = n; i < c5.length; i++) { let hh = -Infinity, ll = Infinity; for (let j = i - n; j < i; j++) { if (c5[j].h > hh) hh = c5[j].h; if (c5[j].l < ll) ll = c5[j].l; }
      if (c5[i].c > hh) d = 1; else if (c5[i].c < ll) d = -1; const t = trendAt(c5[i].t); const np = d && d === t ? d : 0;
      if (np !== pos) { ev.push({ t: c5[i].t + 300, pos: np, prev: pos, price: c5[i].c }); pos = np; } }
    const L = c5.slice(-n); return { pos, ev, hi: Math.max(...L.map(b => b.h)), lo: Math.min(...L.map(b => b.l)), trend: trendAt(c5.at(-1).t) };
  }
  // SIGNAL TRADES: one per big LONG/SHORT (15-min trend flip). Entry = close of the flip candle.
  // TIGHT STOP, fixed at entry: past the low (LONG) / high (SHORT) of the last 3 five-min candles + 0.1 hourly move,
  // kept between 0.3 and 0.8 hourly moves from entry. Exit = stop hit or the opposite LONG/SHORT.
  // 60-day test Dec 3 (BTC, $30 spread): +$141 a trade, positive in both halves, avg risk ~$260 (no stop: +$182 but
  // ~$1,000+ open risk and a losing first half). Tighter stops (0.25-0.6) and fixed targets tested worse.
  function signalTrades(c15, c5, c60, o = {}) {
    if (!c15 || c15.length < 32) return [];
    const mn = o.min ?? 0.3, mx = o.max ?? 0.8, cu = o.cush ?? 0.1;
    const at = []; let v = 0; (c60 || []).forEach((b, i, a) => { const p = a[i - 1]; const tr = p ? Math.max(b.h - b.l, Math.abs(b.h - p.c), Math.abs(b.l - p.c)) : b.h - b.l; v = i ? (v * 13 + tr) / 14 : tr; at.push([b.t + 3600, v]); });
    const atrAt = t => { let r = at.length ? at[0][1] : 0; for (const [tt, x] of at) { if (tt <= t) r = x; else break; } return r; };
    const S15 = supertrend(c15), st = S15.dir; const fl = [];
    for (let k = 31; k < c15.length; k++) if (st[k] !== st[k - 1]) fl.push({ t: c15[k].t + 900, dir: st[k], entry: c15[k].c, k, lvl: S15.line[k - 1] });
    const out = [];
    fl.forEach((f, n) => { const a = atrAt(f.t) || Math.abs(c15[f.k].h - c15[f.k].l); const nx = fl[n + 1];
      const pre = (c5 || []).filter(b => b.t + 300 <= f.t && b.t >= f.t - 900); const L = pre.length >= 2 ? pre : [c15[f.k]];
      const ext = f.dir > 0 ? Math.min(...L.map(b => b.l)) : Math.max(...L.map(b => b.h));
      const r = Math.max(mn * a, Math.min(mx * a, Math.abs(f.entry - ext) + cu * a)); const stop = f.entry - f.dir * r;
      const T = { t: f.t, dir: f.dir, entry: f.entry, stop, risk: r, exitT: null, exitPx: null, how: null, lvl: f.lvl };
      const end = nx ? nx.t : Infinity; const c5s = (c5 || []).filter(b => b.t >= f.t && b.t < end); const first5 = c5s.length ? c5s[0].t : Infinity;
      const bars = [...c15.filter(b => b.t >= f.t && b.t + 900 <= Math.min(first5, end)), ...c5s];
      for (const b of bars) if (f.dir > 0 ? b.l <= stop : b.h >= stop) { T.exitT = b.t; T.exitPx = stop; T.how = 'stop'; break; }
      if (!T.how && nx) { T.exitT = nx.t; T.exitPx = nx.entry; T.how = 'flip'; }
      T.src = 'big'; out.push(T); });
    // QUICK SCALPS (o.pull): a 5-min supertrend(7,2) turn back in the 15-min trend's direction (a pullback ending), only when
    // the 1-hour AND 6-hour trends agree and the market isn't wild (hourly move > 1.5x normal). Same tight stop; exit at the stop
    // or the 15-min flip. 63-day test Dec 3 ($30 spread): big + quick together ~4.6 signals a day, +$234 a trade, profit in both
    // months (+$7,096 / +$60,828). Quick scalps alone: about breakeven in the choppy month (-$7), +$517 in the trending one.
    // Faster versions (exit on the 5-min flip, 6-bar breakouts, EMA crosses) lost money after the spread.
    if (o.pull && c5 && c5.length > 30) {
      const tAt = (c, g) => { const s = supertrend(c).dir; const m = new Map(c.map((b, i) => [b.t + g, s[i]])); return t => m.get(Math.floor(t / g) * g) || 0; };
      const t15 = tAt(c15, 900), t60 = c60 && c60.length > 30 ? tAt(c60, 3600) : () => 0, t6 = o.c6h && o.c6h.length > 30 ? tAt(o.c6h, 21600) : () => 0;
      const nrm = t => { const x = (c60 || []).filter(b => b.t + 3600 <= t).slice(-120); return x.length ? x.reduce((q, b) => q + b.h - b.l, 0) / x.length : 0; };
      const s5 = supertrend(c5, 7, 2).dir;
      for (let i = 3; i < c5.length; i++) { if (s5[i] === s5[i - 1]) continue; const d = s5[i], t = c5[i].t + 300;
        if (t15(t) !== d || t60(t) !== d || t6(t) !== d) continue; const a = atrAt(t); if (!a) continue; const nn = nrm(t); if (nn && a > 1.5 * nn) continue;
        const L = c5.slice(i - 2, i + 1); const ext = d > 0 ? Math.min(...L.map(b => b.l)) : Math.max(...L.map(b => b.h)); const e = c5[i].c;
        const r = Math.max(mn * a, Math.min(mx * a, Math.abs(e - ext) + cu * a)); const stop = e - d * r;
        const T = { t, dir: d, entry: e, stop, risk: r, exitT: null, exitPx: null, how: null, src: 'quick' };
        for (let j = i + 1; j < c5.length; j++) { const b = c5[j]; if (d > 0 ? b.l <= stop : b.h >= stop) { T.exitT = b.t; T.exitPx = stop; T.how = 'stop'; break; } if (t15(b.t + 300) === -d) { T.exitT = b.t + 300; T.exitPx = b.c; T.how = 'flip'; break; } }
        out.push(T); }
      out.sort((x, y) => x.t - y.t); }
    return out;
  }
  function trendAt(c, g) { const s = supertrend(c).dir; const m = new Map(c.map((b, i) => [b.t + g, s[i]])); return t => { let k = Math.floor(t / g) * g; for (let j = 0; j < 3; j++, k -= g) if (m.has(k)) return m.get(k); return 0; }; }
  // Zone rejection odds (30-day test Dec 3, first touch -> moved 1 hourly ATR back before closing 0.25 ATR through):
  const ZONE_ODDS = { strong: 71, normal: 54 };
  function tradePlan(ctx, chk, minMove, holdH) {
    const { c60, price } = ctx; const a = chk.a60;
    const L = chk.list.filter(x => x.vote > 0).length, S = chk.list.filter(x => x.vote < 0).length;
    const dir = L >= 7 && S <= 2 ? 1 : S >= 7 && L <= 2 ? -1 : 0;
    const expMove = a * Math.sqrt(holdH);
    if (!dir) { const ld = L >= S ? 1 : -1; if (Math.max(L, S) >= 6 && ctx.trend && ld !== ctx.trend) return { dir: 0, L, S, expMove, against: true, why: `Checks lean ${ld > 0 ? 'BUY' : 'SELL'} (${Math.max(L, S)}/12) but the 15-min trend is ${ctx.trend > 0 ? 'UP' : 'DOWN'}: PASS` }; return { dir: 0, L, S, expMove, why: Math.max(L, S) >= 6 ? `Confirming ${L >= S ? 'BUY' : 'SELL'} (${Math.max(L, S)}/12)` : 'Not enough checks agree' }; }
    // TREND RULE: only trade with the confirmed 15-min trend (60-day test Dec 3 after $30 spread: +$102 vs +$68 a trade,
    // better in both halves). An open trade is closed when the 15-min trend flips against it (index.html manageTrade; 60-day replay: +$89 vs +$81 a trade).
    if (ctx.trend && dir !== ctx.trend) return { dir: 0, L, S, expMove, against: true, why: `Checks say ${dir > 0 ? 'BUY' : 'SELL'} but the 15-min trend is ${ctx.trend > 0 ? 'UP' : 'DOWN'}: PASS until they agree` };
    // NO-CHASE + WILD FILTERS (63-day replay Dec 3, 15-min steps, $30 spread): skip when the hourly move is over 1.5x normal,
    // and skip a SELL within 0.5 hourly moves of this trend leg's low (BUY: of its high) — that's where normal bounces stop us out.
    // Result: +$154 a trade vs +$74, better in both halves (+$3,918 / +$15,923 vs +$1,031 / +$10,953), 44 stops vs 58,
    // worst losing streak 10 vs 16. Nearby settings (wild 1.3-2x, leg 0.4-0.6) all beat no filter.
    if (ctx.norm && a > 1.5 * ctx.norm) return { dir: 0, L, S, expMove, skip: 'wild market', why: `Wild market: Bitcoin is moving ${Math.round(a)} an hour, ${(a / ctx.norm).toFixed(1)}x normal. Stops get hit by noise: PASS until it calms down` };
    if (ctx.legExt != null && Math.abs(price - ctx.legExt) < 0.5 * a) return { dir: 0, L, S, expMove, skip: 'at the ' + (dir < 0 ? 'low' : 'high'), why: `Checks say ${dir > 0 ? 'BUY' : 'SELL'}, but price is at the ${dir < 0 ? 'low' : 'high'} of this move (${Math.round(ctx.legExt)}). ${dir < 0 ? 'Selling the bottom' : 'Buying the top'} usually gets stopped by the bounce: PASS until price moves away from it` };
    const entry = price - dir * 0.25 * a;
    const sw = c60.slice(-10); const swing = dir === 1 ? Math.min(...sw.map(b => b.l)) - 0.1 * a : Math.max(...sw.map(b => b.h)) + 0.1 * a;
    // Stop = 1 hourly ATR (about half the old 1.5-2 ATR). 45-day test, Dec 3: avg stop $506 vs $924,
    // and more profit per $ risked (+$80 per trade on $506 risk vs +$92 on $924). If a swing level sits just
    // past that (within 0.3 ATR), the stop goes beyond the swing so a quick test of it doesn't stop us out.
    let sl = entry - dir * a; const dSw = Math.abs(entry - swing);
    if ((swing - entry) * dir < 0 && dSw > a && dSw <= 1.3 * a) sl = swing;
    let stopBy = 'normal 1-hour move', tpBy = '2x the stop';
    // TECHNICAL STOP: just past the nearest 15-min swing high (short) / swing low (long) behind the entry + a 0.3 hourly-move cushion
    // (45-day test Dec 3, after $30 spread: +$30 a trade vs +$28 for the plain 1-hour stop; a tight 0.15 cushion got hunted: +$11).
    // if it sits 0.6-1.3 hourly moves away; otherwise keep the 1-hour-move stop.
    if (ctx.c15 && ctx.swingStop !== false) { const { hi, lo } = pivots(ctx.c15.slice(-96), 2); const pts = (dir === 1 ? lo : hi).map(p => p.p).filter(p => (p - entry) * dir < 0)
        .map(p => ({ p, d: Math.abs(entry - p) })).filter(x => x.d >= (ctx.swMin ?? 0.6) * a && x.d <= (ctx.swMax ?? 1.3) * a).sort((x, y) => x.d - y.d);
      if (pts.length) { sl = pts[0].p - dir * (ctx.swBuf ?? 0.3) * a; stopBy = `just past the 15-min swing ${dir === 1 ? 'low' : 'high'} at ${Math.round(pts[0].p).toLocaleString('en-US')}`; } }
    // ZONE STOP (optional): just past the demand (long) / supply (short) zone behind the entry
    const KZ = ctx.c15 ? keyZones(ctx.c15, c60, entry, ctx.c6h, ctx.c1d) : null; const buf = (ctx.zbuf ?? 0.12) * a;
    if (KZ && ctx.zstop === true) { // tested Dec 3: stops just past a zone got hunted more (+$69 vs +$101 a trade), so off by default
      const back = dir === 1 ? KZ.dem : KZ.sup;
      for (const z of [back.near, back.strong]) { if (!z) continue; const st = dir === 1 ? z.bot - buf : z.top + buf; const d = Math.abs(entry - st);
        if (d >= 0.4 * a && d <= 1.6 * a) { sl = st; stopBy = 'past the ' + (z === back.strong ? 'strong ' : '') + (dir === 1 ? 'demand' : 'supply') + ' zone'; break; } }
    }
    const risk = Math.abs(entry - sl); let tpD = Math.max(minMove, 2 * risk);
    // ZONE TARGET: a little before the next supply (long) / demand (short) zone, if it still pays enough.
    // 45-day test Dec 3: 1-hour-move stop + zone target = +$101 a trade ($0.20 per $1 risked) vs +$80 without.
    if (KZ && ctx.ztp !== false) { const fwd = dir === 1 ? KZ.sup : KZ.dem;
      for (const z of [fwd.near, fwd.strong]) { if (!z) continue; const t = dir === 1 ? z.bot - buf : z.top + buf; const d = (t - entry) * dir;
        if (d >= Math.max(minMove, 1.5 * risk)) { tpD = d; tpBy = 'just before the ' + (z === fwd.strong ? 'strong ' : '') + (dir === 1 ? 'supply' : 'demand') + ' zone'; break; } } }
    return { dir, L, S, expMove, entry, sl, tp: entry + dir * tpD, risk, rr: tpD / risk, stopBy, tpBy, zones: KZ };
  }
  // ---------- SETUP ENGINE (ICT / smart-money sequence) ----------
  const nyHF = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hour12: false });
  const nyDF = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
  const nyH = ms => +nyHF.format(new Date(ms)) % 24;
  const nyD = ms => nyDF.format(new Date(ms));
  function killzone(ms) { const h = nyH(ms); return h >= 2 && h < 5 ? 'London' : h >= 7 && h < 11 ? 'New York AM' : h >= 13 && h < 16 ? 'New York PM' : null; }
  function htfBias(c60, c6h) {
    if (!c60 || c60.length < 120) return 0;
    const x = closes(c60); const e50 = last(ema(x, 50)), e200 = last(ema(x, Math.min(200, x.length - 1))), p = last(x);
    const a = p > e50 && e50 > e200 ? 1 : p < e50 && e50 < e200 ? -1 : 0;
    const b = c6h && c6h.length > 60 ? trend(c6h, 20, 50) : 0;
    if (a && Math.sign(b) !== -a) return a;
    return b >= 1 ? 1 : b <= -1 ? -1 : 0;
  }
  function pools(c1, c60, a5, nowMs) {
    const out = []; const seg = c1.slice(-240);
    const pv = pivots(seg, 3);
    for (const h of pv.hi) out.push({ p: h.p, side: 'BSL', kind: 'swing high', t: h.t });
    for (const l of pv.lo) out.push({ p: l.p, side: 'SSL', kind: 'swing low', t: l.t });
    for (let i = 0; i < pv.hi.length; i++) for (let j = i + 1; j < pv.hi.length; j++) if (Math.abs(pv.hi[i].p - pv.hi[j].p) < 0.12 * a5) out.push({ p: Math.max(pv.hi[i].p, pv.hi[j].p), side: 'BSL', kind: 'equal highs', t: pv.hi[j].t, strong: 1 });
    for (let i = 0; i < pv.lo.length; i++) for (let j = i + 1; j < pv.lo.length; j++) if (Math.abs(pv.lo[i].p - pv.lo[j].p) < 0.12 * a5) out.push({ p: Math.min(pv.lo[i].p, pv.lo[j].p), side: 'SSL', kind: 'equal lows', t: pv.lo[j].t, strong: 1 });
    if (c60 && c60.length > 30) {
      const today = nyD(nowMs); const prev = c60.filter(b => nyD(b.t * 1000) < today); const pday = prev.length ? nyD(prev[prev.length - 1].t * 1000) : null;
      const pd = prev.filter(b => nyD(b.t * 1000) === pday);
      if (pd.length) { out.push({ p: Math.max(...pd.map(b => b.h)), side: 'BSL', kind: 'yesterday high', t: pd[0].t, strong: 1 }); out.push({ p: Math.min(...pd.map(b => b.l)), side: 'SSL', kind: 'yesterday low', t: pd[0].t, strong: 1 }); }
      const asia = c60.slice(-30).filter(b => { const h = nyH(b.t * 1000); return h >= 20 || h < 1; }).slice(-5);
      if (asia.length >= 3 && nyH(nowMs) >= 1 && nyH(nowMs) < 17) { out.push({ p: Math.max(...asia.map(b => b.h)), side: 'BSL', kind: 'Asia high', t: asia[0].t, strong: 1 }); out.push({ p: Math.min(...asia.map(b => b.l)), side: 'SSL', kind: 'Asia low', t: asia[0].t, strong: 1 }); }
      const ph = c60[c60.length - 1]; out.push({ p: ph.h, side: 'BSL', kind: 'last hour high', t: ph.t }); out.push({ p: ph.l, side: 'SSL', kind: 'last hour low', t: ph.t });
    }
    return out;
  }
  function trendSign(c) { if (!c || c.length < 50) return 0; const v = trend(c); return v > 0 ? 1 : v < 0 ? -1 : 0; }
  function setup(ctx) {
    const { c1, c5, c60, c6h, eth1, btc15, eth15, sol15, flowDir, nowMs } = ctx;
    if (!c1 || c1.length < 60) return null;
    const c = c1.slice(-120), n = c.length, a1 = atr(c), a5 = atr(c5) || a1 * 2.2, price = c[n - 1].c;
    const P = pools(c1, c60, a5, nowMs); const bA = avg(c.slice(-30).map(b => Math.abs(b.c - b.o))) || 1;
    let best = null;
    for (let k = n - 2; k >= n - 15 && k >= 10; k--) {
      const b = c[k];
      for (const L of P) {
        if (L.t >= b.t) continue;
        let dir = 0;
        if (L.side === 'SSL' && b.l < L.p && b.c > L.p && b.l > L.p - 1.5 * a5) dir = 1;
        if (L.side === 'BSL' && b.h > L.p && b.c < L.p && b.h < L.p + 1.5 * a5) dir = -1;
        if (!dir) continue;
        // displacement + change of character
        const ref = dir > 0 ? Math.max(...c.slice(Math.max(0, k - 8), k).map(x => x.h)) : Math.min(...c.slice(Math.max(0, k - 8), k).map(x => x.l));
        let disp = -1;
        for (let j = k; j < n; j++) { const body = (c[j].c - c[j].o) * dir; if (body > 1.4 * bA && (dir > 0 ? c[j].c > ref : c[j].c < ref)) { disp = j; break; } }
        if (disp < 0) continue;
        const ext = dir > 0 ? Math.min(...c.slice(k, n).map(x => x.l)) : Math.max(...c.slice(k, n).map(x => x.h));
        if (dir > 0 ? ext < b.l - 0.05 * a1 : ext > b.h + 0.05 * a1) continue; // sweep low broken again: invalid
        // fair value gap created by the move
        let fvg = null;
        for (let i = Math.max(k + 2, 2); i < n; i++) { if (dir > 0 && c[i].l > c[i - 2].h) fvg = { lo: c[i - 2].h, hi: c[i].l }; if (dir < 0 && c[i].h < c[i - 2].l) fvg = { lo: c[i].h, hi: c[i - 2].l }; }
        const stop = dir > 0 ? b.l - 0.15 * a1 : b.h + 0.15 * a1;
        const risk = Math.abs(price - stop); if (risk <= 0) continue;
        const opp = P.filter(x => (dir > 0 ? x.side === 'BSL' && x.p > price + 1.2 * risk : x.side === 'SSL' && x.p < price - 1.2 * risk)).sort((x, y) => Math.abs(x.p - price) - Math.abs(y.p - price));
        // take profit a little BEFORE the level: price often turns just short of it
        const target = opp.length ? opp[0].p - dir * Math.max(0.15 * a1, 0.03 * Math.abs(opp[0].p - price)) : price + dir * 2 * risk;
        if ((target - price) * dir <= 0) continue;
        const legHi = Math.max(...c.slice(k, n).map(x => x.h)), legLo = Math.min(...c.slice(k, n).map(x => x.l));
        const mid = (legHi + legLo) / 2; const inPD = dir > 0 ? price <= mid + 0.25 * (legHi - legLo) : price >= mid - 0.25 * (legHi - legLo);
        const bias = htfBias(c60, c6h); const kz = killzone(nowMs);
        let smt = false;
        if (eth1 && eth1.length > 60) {
          const at = t => eth1.find(e => e.t === t);
          const eP = at(L.t); const near = eth1.filter(e => Math.abs(e.t - b.t) <= 120);
          if (eP && near.length) smt = dir > 0 ? Math.min(...near.map(e => e.l)) > eP.l : Math.max(...near.map(e => e.h)) < eP.h;
        }
        const tri = [trendSign(btc15), trendSign(eth15), trendSign(sol15)]; const triad = tri.every(x => x === dir);
        const reasons = [`Swept ${L.kind} at $${Math.round(L.p).toLocaleString('en-US')}`, `Strong ${dir > 0 ? 'up' : 'down'} candle broke structure`];
        let pts = 0; const cw = k2 => LW.compW[k2] ?? 1;
        const comp = { fvg: !!fvg, strong: !!L.strong, bias: bias === dir ? 1 : bias === -dir ? -1 : 0, kz: !!kz, smt: !!smt, triad: !!triad, pd: !!inPD, flow: flowDir === dir };
        if (fvg) { pts += cw('fvg') - 1; pts++; reasons.push(`Left a fair value gap $${Math.round(fvg.lo).toLocaleString('en-US')}–$${Math.round(fvg.hi).toLocaleString('en-US')}`); }
        if (L.strong) { pts += cw('strong'); reasons.push('Major liquidity level (' + L.kind + ')'); }
        if (bias === dir) { pts += cw('bias'); reasons.push('With the daily bias'); } else if (bias === -dir) { pts -= 2; reasons.push('Against the daily bias'); }
        if (kz) { pts += cw('kz'); reasons.push(kz + ' killzone'); }
        if (smt) { pts += cw('smt'); reasons.push('SMT: ETH did not confirm the sweep'); }
        if (triad) { pts += cw('triad'); reasons.push('BTC, ETH and SOL all agree'); }
        // Premium/discount gives NO points (7-day replay, Dec 4: A/A+ setups with it won 41% and +0.14R, without it 49% and +0.59R,
        // worse in every third of the week; with no pd points A+ won 42% (+0.63R) instead of 38% (+0.30R)). Kept as info only.
        if (inPD) reasons.push(dir > 0 ? 'Still in the cheap half (discount, info only)' : 'Still in the expensive half (premium, info only)');
        if (flowDir === dir) { pts += cw('flow'); reasons.push('Live buyers/sellers agree'); }
        let grade = pts >= 5 ? 'A+' : pts >= 3 ? 'A' : 'B';
        const blk = grade !== 'B' ? blockFor({ kind: 'setup', dir, grade, hour: nyH(nowMs), now: nowMs }) : null;
        if (blk) { reasons.push('Auto-blocked by learning: ' + (blk.why || 'this kind keeps losing')); grade = 'B'; }
        const mv = avg(c.slice(-6).map((x, i, a) => i ? Math.abs(x.c - a[i - 1].c) : 0).slice(1)); const pace = Math.max(mv, 0.35 * a1, 1);
        const minutes = clamp(Math.round(Math.abs(target - price) / pace), 2, 60);
        const cand = { dir, grade, pts: +pts.toFixed(2), comp, blocked: !!blk, reasons, price, stop, target, fvg, entry: fvg ? (fvg.lo + fvg.hi) / 2 : price, minutes, sweepT: b.t, level: L, rr: Math.abs(target - price) / risk };
        if (!best || pts > best.pts || (pts === best.pts && b.t > best.sweepT)) best = cand;
      }
      if (best) break;
    }
    return best;
  }
  // ZONE BET CALL (Dec 7, Salim: "on the 10s chart, as soon as price properly rejects or crosses a supply/demand zone, with buying/selling
  // pressure and order flow agreeing, say BET UP / BET DOWN"). Shared by the app (10s chart) and the robot (Kalshi paper stream ZB).
  // c10 = CLOSED 10-second candles (oldest first), sup/dem = nearest supply above / demand below, press = buy-sell pressure (-1..1),
  // flow = taker buy/sell dollar ratio over the last 60 s (0 = unknown). Returns { d, kind, why } or null.
  //  - REJECT: a 10-s candle in the last minute pokes into the zone (high >= supply bottom / low <= demand top) without closing through
  //    its far side, then the last 2 closed 10-s candles close back outside, the last one further away = confirmed rejection, bet the other way.
  //  - BREAK: the last 2 closed 10-s candles close beyond the zone's far side and the candle 3 back was not beyond it = fresh, held break, bet that way.
  //  - CONFIRM: pressure agrees, and order flow agrees (1.2x buy/sell) or, without order flow, pressure is strong (> 0.2).
  function zoneBet(c10, sup, dem, press, flow) {
    if (!c10 || c10.length < 8) return null; const n = c10.length, a = c10[n - 1], b = c10[n - 2], p3 = c10[n - 3], win = c10.slice(-7, -2);
    const ok = d => d * press > 0 && (flow > 0 ? (d > 0 ? flow >= 1.2 : flow <= 1 / 1.2) : Math.abs(press) > 0.2);
    const out = []; const fx = v => Math.round(v);
    if (sup) {
      if (win.some(x => x.h >= sup.bot && x.c <= sup.top) && a.c < sup.bot && b.c < sup.bot && a.c < b.c && ok(-1)) out.push({ d: -1, kind: 'reject supply', why: `rejected supply ${fx(sup.bot)}-${fx(sup.top)}` });
      if (a.c > sup.top && b.c > sup.top && p3.c <= sup.top && ok(1)) out.push({ d: 1, kind: 'break supply', why: `broke and held above supply ${fx(sup.bot)}-${fx(sup.top)}` }); }
    if (dem) {
      if (win.some(x => x.l <= dem.top && x.c >= dem.bot) && a.c > dem.top && b.c > dem.top && a.c > b.c && ok(1)) out.push({ d: 1, kind: 'reject demand', why: `rejected demand ${fx(dem.bot)}-${fx(dem.top)}` });
      if (a.c < dem.bot && b.c < dem.bot && p3.c >= dem.bot && ok(-1)) out.push({ d: -1, kind: 'break demand', why: `broke and held below demand ${fx(dem.bot)}-${fx(dem.top)}` }); }
    if (!out.length || out.some(x => x.d !== out[0].d)) return null; // conflicting = no call
    const x = out[0]; x.why += ` + pressure ${press > 0 ? 'buying' : 'selling'}` + (flow > 0 ? ` + order flow ${flow.toFixed(1)}x` : ' (no order flow feed)'); return x; }
  // TIME + DISTANCE CHECK (v11.30, Salim Dec 8: "you say BET UP but don't consider the time and the distance to the target. If the time
  // can't make it, bet DOWN instead"). For a Kalshi 15-min call, a zone reject/break only tilts the odds; what decides UP/DOWN is whether
  // the price can be on that side of the strike at the close. o = { price, strike, secs (left), sig10 (normal 10-s move), mom (avg 10-s
  // change over the last 3 min) }. Model: price at close = now + tilt + drift +/- normal move * sqrt(10-s steps left).
  //  - tilt: the zone call (pressure + order flow agreed) is worth about one normal 2-min move its way, at most half the move left.
  //  - drift: half of the last 3 minutes' pace carried to the close, at most one normal move left.
  // Returns { d, p (our chance), why, kind, flipped } or null when it's a coin flip (under 58%). No Kalshi window = the zone call as is.
  function betReach(z, o) {
    if (!z) return null; if (!o || !(o.strike > 0) || !(o.secs > 5) || !(o.price > 0)) return { ...z, p: null, flipped: false };
    if (o.secs < 300 || o.secs > 720) return null; // v11.33 (Salim Dec 8): BET UP/DOWN from 12:00 left down to 5:00 left at the latest ("12 to 8 is the good range, 4-5 min minimum")
    const n = Math.max(1, o.secs / 10), s10 = Math.max(o.sig10 || 0, 0.5), sd = s10 * Math.sqrt(n) * (o.volx || 1); // volx: session change before the close (v11.35)
    const tilt = z.d * Math.min(s10 * Math.sqrt(12), 0.5 * sd), drift = clamp(0.5 * (o.mom || 0) * n, -sd, sd);
    const pUp = cdf((o.price + tilt + drift - o.strike) / sd), d = pUp >= 0.5 ? 1 : -1, p = d > 0 ? pUp : 1 - pUp;
    if (p < 0.58) return null;
    const gap = Math.round(o.strike - o.price), left = `${Math.floor(o.secs / 60)}:${String(Math.round(o.secs % 60)).padStart(2, '0')} left`;
    const side = gap > 0 ? `$${gap} below the line` : gap < 0 ? `$${-gap} above the line` : 'on the line';
    const mustCross = d > 0 ? o.price < o.strike : o.price >= o.strike, need = Math.round(Math.abs(gap) / Math.max(o.secs / 60, 0.25));
    const how = mustCross ? `needs ~$${need}/min to cross, normal move by close ±$${Math.round(sd)}` : `normal move by close ±$${Math.round(sd)}`;
    const flipped = d !== z.d;
    const why = flipped ? `${z.why}, BUT price is ${side} with ${left} (${how}): can't make it in time, so bet ${d > 0 ? 'UP' : 'DOWN'} · our chance ${Math.round(p * 100)}%`
      : `${z.why} · ${side}, ${left} (${how}) · our chance ${Math.round(p * 100)}%`;
    return { d, p: +p.toFixed(3), kind: (flipped ? 'time-flip ' : '') + z.kind, why: why + (o.secs < 480 ? ' · late call (under 8 min, best is 12-8)' : ''), flipped, late: o.secs < 480 }; }
  // TRADING SESSIONS (v11.35, Salim Dec 8: "Bucko keeps in mind London open/closed and what impact it has"). sessTags(sec) = the
  // sessions a 15-min window starting at sec falls in (same rules as research/sessions/fetch_and_stats.mjs, which measured them on
  // 120 days of BTC: data/sessions.json). sessionInfo(sec, SJ) = { tags, moveX (biggest), lean (+1/-1 only where the data showed a
  // clear, steady direction), next: the next session event within 3 hours }.
  const _hm = (ms, tz) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: 'numeric', weekday: 'short', hour12: false }).formatToParts(new Date(ms)).map(x => [x.type, x.value])); return { m: (+p.hour % 24) * 60 + +p.minute, wd: p.weekday }; };
  function sessTags(sec) {
    const ms = sec * 1000, ny = _hm(ms, 'America/New_York'), ln = _hm(ms, 'Europe/London'), tk = _hm(ms, 'Asia/Tokyo'), T = [], inR = (x, a, b) => x >= a && x < b;
    if (ny.wd === 'Sat' || ny.wd === 'Sun' || (ny.wd === 'Fri' && ny.m >= 17 * 60)) return ['Weekend'];
    const tok = tk.wd !== 'Sat' && tk.wd !== 'Sun' && inR(tk.m, 540, 900), lon = ln.wd !== 'Sat' && ln.wd !== 'Sun' && inR(ln.m, 480, 990), nyc = inR(ny.m, 570, 960);
    if (tok) T.push('Asia (Tokyo)'); if (lon) T.push('London'); if (nyc) T.push('New York'); if (lon && nyc) T.push('London + New York overlap');
    if (!tok && !lon && !nyc) T.push('Between sessions');
    if (tok && inR(tk.m, 540, 600)) T.push('Tokyo open (first hour)'); if (lon && inR(ln.m, 480, 540)) T.push('London open (first hour)');
    if (lon && inR(ln.m, 960, 990)) T.push('London close (last 30 min)'); if (inR(ny.m, 510, 570)) T.push('US data hour (8:30-9:30 ET)');
    if (inR(ny.m, 570, 630)) T.push('New York open (first hour)'); if (inR(ny.m, 900, 960)) T.push('New York close (last hour)');
    return T; }
  function sessionInfo(sec, SJ) {
    const S0 = (SJ && SJ.sessions) || {}, st = t => S0[t] || { moveX: 1, lean: 0, upRate: 0.5 }, T = sessTags(sec);
    const main = T.slice().sort((a, b) => st(b).moveX - st(a).moveX)[0], lean = T.map(t => st(t).lean).find(v => v) || 0, lt = T.find(t => st(t).lean);
    let next = null; const w0 = Math.floor(sec / 900) * 900, key = T.join('|');
    for (let k = 1; k <= 12; k++) { const T2 = sessTags(w0 + k * 900), nw = T2.filter(t => !T.includes(t)); if (T2.join('|') !== key && nw.length) { const nm = nw.sort((a, b) => st(b).moveX - st(a).moveX)[0]; next = { name: nm, inMin: Math.round((w0 + k * 900 - sec) / 60), moveX: st(nm).moveX, lean: st(nm).lean, upRate: st(nm).upRate }; break; } }
    return { tags: T, main, moveX: st(main).moveX, lean, leanTag: lt || null, upRate: lt ? st(lt).upRate : null, next }; }
  // MULTIPLIER MARKETS (v11.47, Salim Dec 8: "do the same as Bitcoin for the 30-45x multiplier markets: supply/demand zones, calls,
  // confluences, a 5-minute robot"). One read per market from 1-min / 15-min / 1-hour candles (Kraken; any price scale, zones use ATR):
  //  zones (keyZones with 1-min zones), the BET UP/DOWN zone call on 1-min candles (reject/break + buy/sell pressure; no order-flow feed,
  //  so pressure must be strong), confluences (15-min trend, 1-hour trend, 5-min momentum) and a next-5-minute lean (-1..1).
  //  A call is TRADEABLE only when at least one confluence agrees and none is against it.
  function multiRead(c1, c15, c60, px) {
    if (!c1 || c1.length < 60 || !c15 || c15.length < 40 || !c60 || c60.length < 40) return null;
    const Z = keyZones(c15.slice(-120), c60.slice(-120), px, null, null, { c1: c1.slice(-240) }), last = c1.slice(-20);
    let pv = 0, vv = 0; for (const b of last.slice(-6)) { pv += (b.v || 0) * Math.sign(b.c - b.o); vv += b.v || 0; } const press = vv ? pv / vv : 0;
    const tr15 = supertrend(c15).dir.at(-1) || 0, tr60 = supertrend(c60).dir.at(-1) || 0, s1 = Math.max(sigma1(c1, 60), 1e-9), a1 = atr(c1.slice(-30)) || s1;
    const m5 = (px - c1.at(-6).c) / (s1 * Math.sqrt(5)), m15 = (px - c1.at(-16).c) / (s1 * Math.sqrt(15)), md = Math.abs(m5) < 0.5 ? 0 : Math.sign(m5);
    const lean = clamp(0.35 * clamp(m5 / 2, -1, 1) + 0.25 * clamp(m15 / 2, -1, 1) + 0.25 * tr15 + 0.15 * clamp(press * 2, -1, 1), -1, 1);
    let call = null; const z = zoneBet(last, Z.sup.near, Z.dem.near, press, 0);
    if (z) { const cf = { '15-min trend': tr15, '1-hour trend': tr60, '5-min momentum': md }, agree = Object.keys(cf).filter(k => cf[k] === z.d), against = Object.keys(cf).filter(k => cf[k] === -z.d);
      call = { ...z, agree, against, ok: agree.length >= 1 && !against.length }; }
    return { Z, call, tr15, tr60, press: +press.toFixed(2), mom: md, lean: +lean.toFixed(2), s1, a1 }; }
  function lastIdx(arr, tMax) { let lo = 0, hi = arr.length - 1, ans = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m].t <= tMax) { ans = m; lo = m + 1; } else hi = m - 1; } return ans; }
  function closedSlice(arr, T, g, n) { const k = lastIdx(arr, T - g); return k < 0 ? [] : arr.slice(Math.max(0, k - n + 1), k + 1); }
  const bucket = m => m <= 4 ? 0 : m <= 8 ? 1 : m <= 15 ? 2 : 3;
  const BUCKETS = ['2–4 min', '5–8 min', '9–15 min', '16+ min'];
  // ===== KALSHI FAVORS, GRADED (v11.68, Salim Dec 9) =====
  // Segments (v11.68) 13-12, 10-9 and 8-7 minutes left (v11.72: now 11-9, 9-7, 8-6, see KT_SEGS); each says ABOVE or BELOW the line (more time on that side; a tie goes to the average distance,
  // then the last price) with a grade from its share of time: A >= 80%, B 65-79%, C 50-64%. Overall call (tested on 11,519 BTC windows,
  // Aug 11-Dec 9, research/kalshi_timing/time_rule_grades.mjs, both halves within 2 pts): 3/3 agree + all three A + price on that side at
  // 6:00 left = A (86%); 3/3 + same side at 6:00, not all A = B (76%); 3/3 but price on the OTHER side at 6:00 = C (36%: a warning);
  // only 2/3 agree = a lean, no confirmed bet (74% with price on that side at 6:00, 32% without).
  // v11.72 (Salim Dec 9: "use the minutes with the better win rate, ~75%"): 2-minute segments 11-9, 9-7 and 8-6 minutes left (minutes 4-5, 6-7,
  // 7-8 of the window), still decided at 6:00 left. 120-day test (11,518 windows, Aug 11-Dec 9): majority right 75.8% (was 73.2%), 3/3 agree
  // 79.7% on 80% of windows (was 79.9% on 67%); A 85.0%, B 71.1%, C 37.8%, lean 72.1%, lean other side 36.2% (halves within ~3 pts).
  // At real Kalshi prices (6,421 markets Sep 27-Dec 4) both versions lose about 2.7c a bet: Kalshi already prices the favorite at ~74c.
  // v11.84 (Salim Dec 9: "change the time to 11-13, 8-10 and 6-8"): segments 13-11, 10-8 and 8-6 minutes left (minutes 2-3, 5-6, 7-8),
  // still decided at 6:00 left. 120-day test (11,710 windows, Aug 9-Dec 9, research/kalshi_timing/seg_switch_check.cjs, halves within ~1.5 pts):
  // 3/3 agree 81.0% on 69% of windows (11-9/9-7/8-6 was 79.7% on 80%); A 85.9%, B 76.7%, C 36.8%, lean 72.3%, lean other side 33.7%; A+B 83.8%
  // (was 82.6%). Fewer bets, each right more often. Real Kalshi asks (6,456 markets Oct 2-Dec 9, A+B, fee): 2,686 bets won 75.6% at 77c,
  // -3.1c a bet (thirds -1.8/-4.3/-3.2) vs -3.0c for 11-9/9-7/8-6: the same money, both still lose to Kalshi's price.
  const KT_SEGS = [[2, 3], [5, 6], [7, 8]];
  const KT_RATES = { A: 86, B: 77, C: 37, lean: 72, leanOther: 34 };
  function ktSeg(u, dn, dist, last, k) { const d = u > dn ? 1 : dn > u ? -1 : dist > 0 ? 1 : dist < 0 ? -1 : last >= k ? 1 : -1, n = u + dn, share = n ? (d > 0 ? u : dn) / n : 0.5; return { d, share, g: share >= 0.8 ? 'A' : share >= 0.65 ? 'B' : 'C' }; }
  // 1-HOUR version (v11.69): segments 40-35 / 30-25 / 20-15 minutes left, decided at 15:00 left (research/kalshi_timing/hour_rule_grades.mjs,
  // 2,879 hours Aug 11-Dec 9): 3/3 agree 87% of 72% of hours; A 90% (60% of hours), B 80%, C 38%; 2/3 lean 76% (other side 30%).
  const KTH_RATES = { A: 90, B: 80, C: 38, lean: 76, leanOther: 30 };
  function ktCall(segs, same6, R = KT_RATES) { const sum = segs.reduce((s, x) => s + x.d, 0), d = Math.sign(sum), agree = Math.abs(sum) === 3 ? 3 : 2, nA = segs.filter(x => x.d === d && x.g === 'A').length;
    const grade = agree === 3 ? (same6 ? (nA === 3 ? 'A' : 'B') : 'C') : null, rate = grade ? R[grade] : same6 ? R.lean : R.leanOther; return { d, agree, nA, grade, rate }; }
  // time share above line k inside one 1-min candle (path open -> nearer extreme -> other extreme -> close, equal time per leg): the robot's and the test's estimate
  function minuteShare(o, h, l, c, k) { const leg = (a, b) => { if (a === b) return { up: a >= k ? 1 : 0, dist: a - k }; const f = (k - a) / (b - a); return { up: f <= 0 || f >= 1 ? ((a + b) / 2 >= k ? 1 : 0) : b > a ? 1 - f : f, dist: (a + b) / 2 - k }; };
    const x1 = Math.abs(o - l) < Math.abs(o - h) ? l : h, x2 = x1 === l ? h : l, L = [leg(o, x1), leg(x1, x2), leg(x2, c)]; return { up: (L[0].up + L[1].up + L[2].up) / 3, dist: (L[0].dist + L[1].dist + L[2].dist) / 3, last: c }; }
  // ===== CHART CALLS (v11.67, Salim Dec 9: the server scalper must make exactly the app's 10s-chart calls) =====
  // ONE copy, used by the app (index.html: turnCalls, zoneCalls, confluence) and the server (scripts/scalper.mjs), so they can't drift.
  // turnAt(s, i, Q): turn calls on closed 10-s candle i (s = gap-filled 10-s candles, Q = earlier turn calls) -> new calls [].
  // trackZones / zoneEvents: zone reject / break calls on the zones the charts show. checks11: the 11 checks on 1-min candle j.
  function turnAt(s, i, Q) {
  const found = [], t = s[i].t + 10, b = s[i], rl = Math.min(...s.slice(i - 6, i + 1).map(x => x.l)), rh = Math.max(...s.slice(i - 6, i + 1).map(x => x.h));
  const ext = (from, to) => { let lo = 1e9, hi = -1e9; for (let q = Math.max(0, from); q < to; q++) { lo = Math.min(lo, s[q].l); hi = Math.max(hi, s[q].h); } return { lo, hi }; }, w15 = ext(i - 90, i - 6);
  // V-TURN (same version): a deep drop (spike) that makes a new 15-min low (high) in the last 3 minutes and then bounces 3x the
  // normal 10-s range off it with 2 closes = a call too (catches V-bottoms that never get back to the old low within a minute).
  let a10 = 0, na = 0; for (let q = Math.max(0, i - 60); q < i; q++) { a10 += s[q].h - s[q].l; na++; } a10 = Math.max(a10 / Math.max(1, na), 1); const pv = ext(i - 90, i - 18), rv = ext(i - 18, i + 1);
  // 2 closes back across the level, fresh (one of the 2 closes before them was still on the other side), moving the call's way over 20 s.
  // Same side again within 5 min only when the last call failed (price made a new low/high past its level).
  const cross = (lvl, d) => d * (b.c - lvl) > 0 && d * (s[i - 1].c - lvl) > 0 && (d * (s[i - 2].c - lvl) <= 0 || d * (s[i - 3].c - lvl) <= 0);
  for (const d of [1, -1]) { if (d * (b.c - s[i - 2].c) <= 0) continue; const lvl = d > 0 ? w15.lo : w15.hi, ex = d > 0 ? rv.lo : rv.hi, far = d > 0 ? Math.min(rl, rv.lo) : Math.max(rh, rv.hi);
    const sweep = (d > 0 ? rl < lvl : rh > lvl) && cross(lvl, d), vturn = (d > 0 ? rv.lo < pv.lo : rv.hi > pv.hi) && cross(ex + d * 3 * a10, d); if (!sweep && !vturn) continue;
    if (Q.some(x => x.d === d && ((x.t > t && x.t - t < 300) || Math.abs(x.t - t) < 60))) continue; // already called (e.g. checked again after a reload)
    const lastD = Q.filter(x => x.d === d && x.t <= t).at(-1); if (lastD && t - lastD.t < 300 && !(lastD.ext != null && d * (far - lastD.ext) < 0)) continue;
    found.push({ t, d, price: Math.round(b.c), lvl: Math.round(sweep ? lvl : ex), ext: far, src: '10s' }); }
  return found; }
  function zoneEvents(ZT, s, i, Q) { const b = s[i], p1 = s[i - 1], p2 = s[i - 2], t = b.t + 10, out = [];
  let a10 = 0, na = 0; for (let q = Math.max(0, i - 30); q < i; q++) { a10 += s[q].h - s[q].l; na++; } const m = Math.max(2, 0.15 * a10 / Math.max(1, na));
  for (const z of ZT.values()) { if (z.dead) continue; const ev = [], fresh = t - z.seen <= 600, shown = z.on || t - z.seen <= 180;
    if (z.in && t - z.in.t > 180) z.in = null; // in the box too long: no reject from this visit
    if (z.side === 'dem') {
      if (shown && !z.in && b.l <= z.top && p1.c > z.top && b.c <= z.top) z.in = { t }; // came down into demand, closed inside
      if (shown && b.l <= z.top && b.c > z.top && b.c > b.o && p1.c > z.top) ev.push({ d: 1, kind: 'demand reject' }); // one-candle wick reject
      else if (z.in && b.c > z.top + m) { ev.push({ d: 1, kind: 'demand reject' }); z.in = null; } // sat in it, then closed back above
      if (fresh && b.c < z.bot && p1.c < z.bot && p2.c >= z.bot) { ev.push({ d: -1, kind: 'demand break', brk: 1 }); z.in = null; }
    } else {
      if (shown && !z.in && b.h >= z.bot && p1.c < z.bot && b.c >= z.bot) z.in = { t };
      if (shown && b.h >= z.bot && b.c < z.bot && b.c < b.o && p1.c < z.bot) ev.push({ d: -1, kind: 'supply reject' });
      else if (z.in && b.c < z.bot - m) { ev.push({ d: -1, kind: 'supply reject' }); z.in = null; }
      if (fresh && b.c > z.top && p1.c > z.top && p2.c <= z.top) { ev.push({ d: 1, kind: 'supply break', brk: 1 }); z.in = null; }
    }
    for (const e of ev) { const lt = z.last[e.kind]; if (lt && t - lt < (e.brk ? 600 : 180)) continue;
      if (Q.some(x => x.d === e.d && t - x.t < 60) || out.some(x => x.d === e.d)) continue;
      z.last[e.kind] = t; if (e.brk) for (const y of ZT.values()) if (y.side === z.side && y.bot <= z.top + 1 && y.top >= z.bot - 1) y.dead = 1; // broken: done (with its overlapping copies)
      out.push({ t, d: e.d, kind: e.kind, price: Math.round(b.c), top: Math.round(z.top), bot: Math.round(z.bot), tf: z.tf }); } }
  if (out.some(x => x.d > 0) && out.some(x => x.d < 0)) return []; // v11.62: one candle rejecting one zone and breaking another = mixed signal, no call
  return out; }
  function trackZones(ZT, lists, t) { for (const z of ZT.values()) z.on = 0;
  for (const z of lists) { if (!z) continue; const k = z.side + ':' + Math.round(z.top) + ':' + Math.round(z.bot);
    // the same zone redrawn a few dollars off (zones are recomputed often) = the same tracked zone, not a new one
    const o = ZT.get(k) || [...ZT.values()].find(x => x.side === z.side && !x.dead && z.bot <= x.top && z.top >= x.bot);
    if (o) { o.seen = t; o.on = 1; o.top = z.top; o.bot = z.bot; } else ZT.set(k, { side: z.side, top: z.top, bot: z.bot, tf: z.tf, seen: t, on: 1, last: {} }); }
  for (const [k, z] of ZT) if (t - z.seen > (z.dead ? 900 : 1800)) ZT.delete(k); }
  function checks11(m1, j, c15, c60, live, ratio) {
  const h15 = c60.slice(-15), a15 = h15.reduce((s, b) => s + b.h - b.l, 0) / h15.length, stc = supertrend(c15).dir.at(-1), st6 = supertrend(c60).dir.at(-1);
  let hi = -1e9, lo = 1e9; for (let q = j - 10; q < j; q++) { hi = Math.max(hi, m1[q].h); lo = Math.min(lo, m1[q].l); } let ar = 0, va = 0; for (let q = j - 14; q < j; q++) { ar += (m1[q].h - m1[q].l) / 14; va += (m1[q].v || 0) / 14; }
  let pv = 0, vv = 0; for (const b of m1.slice(j - 4, j + 1)) { pv += (b.v || 0) * Math.sign(b.c - b.o); vv += b.v || 0; } const press = vv ? pv / vv : 0;
  const mvs = c15.slice(-680).map(b => Math.abs(b.c - b.o)), med = [...mvs].sort((x, y) => x - y)[Math.floor(mvs.length / 2)], wild = mvs.slice(-8).reduce((x, y) => x + y, 0) / 8 > 1.5 * med;
  let ZK = null; try { ZK = keyZones(c15.slice(-120), c60.slice(-120), c60.at(-1).c, null, null); } catch (e) { }
  const c = m1[j].c, o1 = m1[j].o, ev = {};
  for (const d of [1, -1]) { const zOpp = ZK && (d > 0 ? ZK.sup : ZK.dem), zz = zOpp && (zOpp.strong || zOpp.near), into = zz && live >= zz.bot - 0.25 * a15 && live <= zz.top + 0.25 * a15;
    const ck = { 'Range break (10 min)': d > 0 ? c > hi + 0.3 * ar : c < lo - 0.3 * ar, 'Momentum (3 min)': d * (c - m1[j - 3].c) > 0, 'Continuation (2 candles)': d * (c - m1[j - 1].c) > 0 && d * (m1[j - 1].c - m1[j - 2].c) > 0,
      'Buy/sell pressure agrees': d * press > 0, 'Real order flow 1.5x': d > 0 ? ratio >= 1.5 : ratio > 0 && ratio <= 1 / 1.5, 'Strong candle': Math.abs(c - o1) >= 0.6 * ar, 'Volume above average': (m1[j].v || 0) > va,
      '15m trend agrees': d * stc > 0, '1h trend agrees': d * st6 > 0, 'Calm market': !wild, 'Not into a zone': !into };
    const n = Object.values(ck).filter(Boolean).length, core = ck['Range break (10 min)'] && ck['Momentum (3 min)'] && ck['Continuation (2 candles)']; ev[d] = { d, n, ck, grade: core && n >= 9 ? 'A' : core && n >= 7 ? 'B' : null }; }
  return ev; }
  // NEXT 15-MIN WINDOW CALL (v12.23, moved here from the app so the app AND the server use the exact same rule; Salim Dec 13: "keep
  // improving the next-window call; find every mistake and avoid it"). Reads the market at nowS (normally 1:00 left) for the window
  // starting at w0 + 900: this window's move vs its normal size, RSI, near a zone, 15m/1h trend, structure, 15-min volume pressure.
  // Grades from research/next_window (14,097 windows): A = moved > 1x normal, call the reverse (52-54%); B = 0.5-1x reverse, RSI stretch
  // or zone (~51%); C = the rest (47-51%). Z = keyZones result (optional; computed here if missing). Returns null when data is short.
  function nextCall(c15all, c60all, c1, px, open, nowS, Z) {
    const w0 = Math.floor(nowS / 900) * 900, c15 = c15all.filter(b => b.t + 900 <= w0), c60 = c60all.filter(b => b.t + 3600 <= nowS);
    if (!px || !open || c15.length < 40 || c60.length < 30) return null;
    const tr = c15.slice(-15), a15 = tr.slice(1).reduce((s2, b, i) => s2 + Math.max(b.h - b.l, Math.abs(b.h - tr[i].c), Math.abs(b.l - tr[i].c)), 0) / 14 || 1;
    const mv = (px - open) / a15, st15 = supertrend(c15).dir.at(-1), st60 = supertrend(c60).dir.at(-1), cl = c15.map(b => b.c); let g = 0, l = 0;
    for (let i = cl.length - 14; i < cl.length; i++) { const d = cl[i] - cl[i - 1]; if (d > 0) g += d; else l -= d; }
    const rsi = l === 0 ? 100 : 100 - 100 / (1 + g / l), P = c15.slice(-60), H = [], Lo = [];
    for (let i = 3; i < P.length - 3; i++) { const b = P[i]; if ([1, 2, 3].every(k => b.h >= P[i - k].h && b.h >= P[i + k].h)) H.push(b.h); if ([1, 2, 3].every(k => b.l <= P[i - k].l && b.l <= P[i + k].l)) Lo.push(b.l); }
    const str = H.length >= 2 && Lo.length >= 2 ? (H.at(-1) > H.at(-2) && Lo.at(-1) > Lo.at(-2) ? 1 : H.at(-1) < H.at(-2) && Lo.at(-1) < Lo.at(-2) ? -1 : 0) : 0;
    let vu = 0, vd = 0; for (const b of c1) { if (b.t < nowS - 900 || b.t >= nowS) continue; if (b.c > b.o) vu += b.v || 0; else if (b.c < b.o) vd += b.v || 0; } const vp = vu + vd ? (vu - vd) / (vu + vd) : 0;
    if (Z === undefined) { try { Z = keyZones(c15.slice(-120), c60.slice(-120), px, null, null); } catch (e) { Z = null; } }
    const dm = Z && Z.dem && Z.dem.near, sp = Z && Z.sup && Z.sup.near, nearD = dm && (px - dm.top) / a15 < 0.5, nearS = sp && (sp.bot - px) / a15 < 0.5, zone = nearD && !nearS ? 1 : nearS && !nearD ? -1 : 0;
    const $ = v => '$' + Math.round(v).toLocaleString();
    let gr, d, why; if (Math.abs(mv) > 1) { gr = 'A'; d = -Math.sign(mv); why = `this window moved ${Math.abs(mv).toFixed(1)}x its normal size ${mv > 0 ? 'up' : 'down'}: after moves this big the next one went the other way 52-54%`; }
    else if (Math.abs(mv) > 0.5) { gr = 'B'; d = -Math.sign(mv); why = `medium move (${Math.abs(mv).toFixed(1)}x) ${mv > 0 ? 'up' : 'down'}, small pull back expected`; }
    else if (Math.abs(rsi - 50) > 20) { gr = 'B'; d = rsi > 50 ? -1 : 1; why = `RSI ${Math.round(rsi)} (${rsi > 50 ? 'stretched up' : 'stretched down'}), small pull back expected`; }
    else if (zone) { gr = 'B'; d = zone; why = zone > 0 ? `sitting on demand ${$(dm.bot)}-${$(dm.top)} (bounce)` : `sitting under supply ${$(sp.bot)}-${$(sp.top)} (rejection)`; }
    else { gr = 'C'; d = -Math.sign(mv) || st15 || 1; why = 'nothing strong: the small move this window reverses'; }
    // Tested and REJECTED (v12.23, research/next_window/mistake_check.mjs, 14,196 windows): turning grade A calls made in London hours or going
    // the same way as the 15m trend / structure into no-bet B. Those spots miss more for B and C calls, but for A it cut A from 53.3% right
    // (52.2 / 53.4 / 54.2 by thirds) to 51.7% (50.0 / 55.0 / 49.7). A stays as it is.
    return { w0, px, open, a15, mv, st15, st60, str, vp, rsi, dm, sp, zone, gr, d, why }; }
  // ZONE AFTER FRIDAY OPTIONS EXPIRY (v12.24, Dec 13; research/zone_expiry.mjs): Deribit BTC options expire Fridays 08:00 UTC.
  // Zone fills Fri 08:00-16:00 UTC won 88% (+$144/BTC, 26 trades, Jun-Dec 2026) and 82% (+$113, 28 trades, Dec 2025-Jun 2026), best of
  // all times in all 6 periods. App and robot size these Zone trades 1.5x (practice). Shared here so both use the same window.
  const expiryWin = tSec => { const d = new Date(tSec * 1000); return d.getUTCDay() === 5 && d.getUTCHours() >= 8 && d.getUTCHours() < 16; };
  // v12.62 (Dec 17, research/zone_coins/oos_prev_year.mjs): on the year BEFORE (Dec 2024 - Dec 2025, never used to pick the window),
  // honest count: 50 Friday-window trades, 54% won, -$46 a trade after cost, behind 56% of random picks. Fails the rule fixed before the
  // run, so the size is back to 1x in app and robot. The window and the xp tag stay so the live record keeps counting.
  const EXPIRY_SIZE = 1;
  return { expiryWin, EXPIRY_SIZE, nextCall, KT_SEGS, KT_RATES, KTH_RATES, ktSeg, ktCall, minuteShare, turnAt, zoneEvents, trackZones, checks11, multiRead, zoneBet, betReach, sessTags, sessionInfo, setLearn, blockFor, betOK, calP, keyZones, trend, trendSign, supertrend, scalpSignals, signalTrades, trendAt, ZONE_ODDS, getLearn: () => LW, setup, killzone, htfBias, pools, nyH, reads, score, windowFc, betRule, scalp, tradeChecks, tradePlan, atr, sigma1, cdf, clamp, last, zones, vwap, lastIdx, closedSlice, bucket, BUCKETS };
})();
root.E = E;
if (typeof module !== 'undefined' && module.exports) module.exports = E;
})(typeof window !== 'undefined' ? window : globalThis);
