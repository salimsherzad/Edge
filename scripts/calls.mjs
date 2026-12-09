// CHART CALLS, 1-MINUTE VERSION (v11.65, Salim Dec 9: "trade on the Kalshi demo or paper the same way, following the same confluences").
// Shared by scripts/robot.mjs (CALLS stream) and research/kalshi_lab/calls_test.mjs. Same rules as the app's chart calls (index.html),
// on closed 1-minute candles because the server runs fresh every ~30 s and can't keep 15+ min of 10-second candles:
//  - checks11: the app's 11 checks (liveRules) on 1-min candle j -> { 1: {n}, -1: {n} } (n = how many agree with that side).
//  - turn: the candle took the 15-min low (high) and closed back above (below) it in its own color (app's 1-min turn fallback).
//  - zoneReject: price entered a demand (supply) box in the last 3 candles after closing outside it, and candle j closes back out the
//    side it came from by 0.15x the normal 1-min range ($2 min) while the candle before was not out yet (app v11.64 reject, per minute).
// Zone breaks are NOT used (they tested under 50%).
export function checks11(E, m1, j, c15, c60, live, ratio) {
  const h15 = c60.slice(-15), a15 = h15.reduce((s, b) => s + b.h - b.l, 0) / h15.length, stc = E.supertrend(c15).dir.at(-1), st6 = E.supertrend(c60).dir.at(-1);
  let hi = -1e9, lo = 1e9; for (let q = j - 10; q < j; q++) { hi = Math.max(hi, m1[q].h); lo = Math.min(lo, m1[q].l); } let ar = 0, va = 0; for (let q = j - 14; q < j; q++) { ar += (m1[q].h - m1[q].l) / 14; va += (m1[q].v || 0) / 14; }
  let pv = 0, vv = 0; for (let q = j - 4; q <= j; q++) { pv += (m1[q].v || 0) * Math.sign(m1[q].c - m1[q].o); vv += m1[q].v || 0; } const press = vv ? pv / vv : 0;
  const mvs = c15.slice(-680).map(b => Math.abs(b.c - b.o)), med = [...mvs].sort((x, y) => x - y)[Math.floor(mvs.length / 2)], wild = mvs.slice(-8).reduce((x, y) => x + y, 0) / 8 > 1.5 * med;
  let ZK = null; try { ZK = E.keyZones(c15.slice(-120), c60.slice(-120), c60.at(-1).c, null, null); } catch (e) { }
  const c = m1[j].c, o1 = m1[j].o, ev = {};
  for (const d of [1, -1]) { const zOpp = ZK && (d > 0 ? ZK.sup : ZK.dem), zz = zOpp && (zOpp.strong || zOpp.near), into = zz && live >= zz.bot - 0.25 * a15 && live <= zz.top + 0.25 * a15;
    const ck = [d > 0 ? c > hi + 0.3 * ar : c < lo - 0.3 * ar, d * (c - m1[j - 3].c) > 0, d * (c - m1[j - 1].c) > 0 && d * (m1[j - 1].c - m1[j - 2].c) > 0, d * press > 0,
      d > 0 ? ratio >= 1.5 : ratio > 0 && ratio <= 1 / 1.5, Math.abs(c - o1) >= 0.6 * ar, (m1[j].v || 0) > va, d * stc > 0, d * st6 > 0, !wild, !into];
    ev[d] = { d, n: ck.filter(Boolean).length }; }
  return ev; }
export const gradeOf = n => n >= 7 ? 'A' : n >= 5 ? 'B' : 'C';
export function turn(m1, j) { let l15 = 1e9, h15 = -1e9; for (let q = j - 15; q < j - 1; q++) { l15 = Math.min(l15, m1[q].l); h15 = Math.max(h15, m1[q].h); }
  const b = m1[j]; if (Math.min(m1[j - 1].l, b.l) < l15 && b.c > l15 && b.c > b.o) return { d: 1, kind: 'turn', lvl: l15 };
  if (Math.max(m1[j - 1].h, b.h) > h15 && b.c < h15 && b.c < b.o) return { d: -1, kind: 'turn', lvl: h15 }; return null; }
// zones: [{side:'dem'|'sup', top, bot}] as the 1m chart shows them (computed from candles before the touch)
export function zoneReject(m1, j, zones) { let ar = 0; for (let q = j - 14; q < j; q++) ar += (m1[q].h - m1[q].l) / 14; const m = Math.max(2, 0.15 * ar), b = m1[j], p = m1[j - 1];
  for (const z of zones || []) { if (!z) continue;
    if (z.side === 'dem' && b.c > z.top + m && p.c <= z.top + m) { for (let q = j - 1; q >= j - 3; q--) if (m1[q].l <= z.top && m1[q - 1].c > z.top) return { d: 1, kind: 'demand reject', top: z.top, bot: z.bot }; }
    if (z.side === 'sup' && b.c < z.bot - m && p.c >= z.bot - m) { for (let q = j - 1; q >= j - 3; q--) if (m1[q].h >= z.bot && m1[q - 1].c < z.bot) return { d: -1, kind: 'supply reject', top: z.top, bot: z.bot }; } }
  return null; }
// the zones the 1m chart shows, computed as of candle k (near + next per side from 1-min candles, plus the big near/strong)
export function chartZones(E, m1, k, c5, c15, c60) { const price = m1[k].c, out = [];
  try { const K1 = E.keyZones(c15.slice(-120), c60.slice(-120), price, null, null, { c5: c5.slice(-150), c1: m1.slice(Math.max(0, k - 239), k + 1), chart: true }), KZ = E.keyZones(c15.slice(-120), c60.slice(-120), price, null, null, { c5: c5.slice(-150) });
    for (const side of ['sup', 'dem']) { out.push(K1[side].near, (K1[side].list || []).find(z => z !== K1[side].near && z.tf <= 5), KZ[side].near, KZ[side].strong); } } catch (e) { }
  return out.filter(Boolean); }
