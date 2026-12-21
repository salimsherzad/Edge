// ZONE WITH MAKER ORDERS: DOES A CHEAPER WAY IN AND OUT LEAVE AN EDGE? (Dec 21; open item (2) of the Dec 16 Zone work.)
// The honest count (test.mjs, variants.mjs) says the Zone trade earns a little BEFORE cost (zl15b about +$26 a coin) and loses after the
// flat $30 a coin every test here charges. A Zone trade is made of resting orders: the entry waits at the zone edge and the target waits
// at its price, so both could be "maker" fills; only the stop (and the 24-hour exit) must hit the market. This asks what is left when
// the costs are modelled the way the orders really work, with fills counted the strict way a resting order needs:
//   entry  : resting order at the zone edge, filled only when price trades 0.05 hourly moves THROUGH it (as in every Zone test)
//   target : resting order, filled only when price trades at least $5 THROUGH it (a touch does not fill a resting order for sure)
//   stop / 24-hour exit : market order, $10 a coin worse than the stop price / the candle close (slippage)
//   fees   : a share of the price on each side (maker rate on resting fills, taker rate on market exits)
// Fee cases (fixed before the first run; Coinbase publishes no per-account maker rate for US futures, so several are shown):
//   flat30 : the old way, for reference ($30 a coin, target on a touch, no slippage) = the numbers in data/zone_variants.json
//   pub    : 0.02% a side, resting or not (the rate reported for Coinbase's US perpetual-style futures)   <- THE VERDICT USES THIS ONE
//   half   : 0.01% resting / 0.02% market (if resting orders cost half; not a published rate)
//   free   : 0% resting / 0.03% market (what Coinbase advertises outside the US; best case, not a US rate)
//   + break-even: what a round trip may cost at most (profit a trade with strict fills and slippage, before any fee)
// Versions: ONLY the four the app shows (the robot's Zone rule and the lab streams zl15a / zl15b / zl15c). Nothing is searched or tuned.
// RULE FIXED BEFORE THE FIRST RUN: a version is a LEAD only when, at the 'pub' cost, it has 15+ trades and a profit in EVERY one of
// the 6 two-month periods of this year, is ahead of the same trades at random times in every period (both before fees), AND made a
// profit at the 'pub' cost on the YEAR BEFORE as well (Dec 2024 - Dec 2025, which no Zone number was fitted on). A lead still needs a
// live practice record; nothing is switched on from here.
// Context only (not a verdict, many versions = luck): how many of the 720 minute-by-minute versions of the Dec 4 search are up in all
// 6 periods under each fee case.
// Run: node research/zone_coins/fetch.mjs 370 && node research/zone_coins/fetch_m1.mjs && node research/zone_coins/maker.mjs
//      node research/zone_coins/maker.mjs prev   (once: the year before; needs data/BTC_prev.json.gz from oos_prev_year.mjs fetch
//                                                 -> research/zone_coins/maker_prev_year.json, committed, read by the nightly run)
// Output: data/zone_maker.json (app: Trade tab > Strategy lab box)
import fs from 'fs'; import zlib from 'zlib';
import { exitOf, lb, atrAt, E } from '../../scripts/zone_coins_lib.mjs';
export const THROUGH = 5, SLIP = 10, P = 6, MIN = 15;
export const FEES = [
  { key: 'pub', name: '0.02% a side (reported US rate)', maker: 0.0002, taker: 0.0002, verdict: true },
  { key: 'half', name: '0.01% resting, 0.02% market (not a published rate)', maker: 0.0001, taker: 0.0002 },
  { key: 'free', name: '0% resting, 0.03% market (advertised outside the US)', maker: 0, taker: 0.0003 } ];
// one finished trade -> dollars a coin. o = exitOf result (target level passed THROUGH dollars further), tp = the real target price
export function strictPx(o, d, tp) { return o.how === 'target' ? tp : o.exitPx - d * SLIP; }
export function feeUsd(fee, entry, exitPx, how) { return fee.maker * entry + (how === 'target' ? fee.maker : fee.taker) * exitPx; }
const r0 = x => Math.round(x), r1 = x => Math.round(x * 10) / 10, r2 = x => Math.round(x * 100) / 100;
const SHOWN = [
  { key: 'robot', name: 'The robot\'s Zone rule', V: { tpm: 0.5, sb: 0.25, filter: 'none', side: 0, hold: 24, space: 4 } },
  { key: 'zl15a', name: '15-min zone scalp, more trades', V: { tpm: 0.5, sb: 0.25, filter: 'none', side: 0, hold: 24, space: 1 } },
  { key: 'zl15b', name: '15-min zone scalp with trend', V: { tpm: 0.5, sb: 0.5, filter: 'trend15', side: 0, hold: 24, space: 4 } },
  { key: 'zl15c', name: '15-min dip buy at demand', V: { tpm: 0.75, sb: 0.25, filter: 'against60', side: 1, hold: 24, space: 4 } } ];
const G = { tpm: [0.3, 0.5, 0.75, 1, 1.5], sb: [0.1, 0.25, 0.5], filter: ['none', 'trend60', 'against60', 'trend15'], side: [0, 1, -1], hold: [8, 24], space: [1, 4] };
const PEN = 0.05;

// everything for one year of candles: fills of strong zones (the robot's own fills), then each version under each cost case
export function study(c15, c60, m1) {
  const t0 = c15[0].t, t1 = c15.at(-1).t + 900, per = t => Math.min(P - 1, Math.floor((t - t0) / (t1 - t0) * P));
  const st15 = E.supertrend(c15).dir, st60 = E.supertrend(c60).dir, zones = new Map();
  for (let i = 140; i < c60.length; i++) { const t = c60[i].t + 3600, i15 = lb(c15, t, 900); if (i15 < 119) continue;
    const K = E.keyZones(c15.slice(i15 - 119, i15 + 1), c60.slice(i - 119, i + 1), c60[i].c, null, null);
    for (const s of ['sup', 'dem']) for (const k of ['near', 'strong']) { const z = K[s][k]; if (!z) continue; const key = s + Math.round(z.top) + '|' + Math.round(z.bot); if (!zones.has(key)) zones.set(key, { top: z.top, bot: z.bot, side: s, seen: t, strong: k === 'strong' || z.score >= 6 }); } }
  const F = [];
  for (const z of zones.values()) { if (!z.strong) continue; const d = z.side === 'dem' ? 1 : -1, edge = d > 0 ? z.top : z.bot, far = d > 0 ? z.bot : z.top, j0 = lb(c15, z.seen, 900) + 1;
    for (let j = j0; j < c15.length && j <= j0 + 384; j++) { const b = c15[j]; if (d > 0 ? b.c < far : b.c > far) break; const a = atrAt(c60, b.t); if (!a) continue;
      if (d > 0 ? b.l <= edge - PEN * a : b.h >= edge + PEN * a) { F.push({ j, t: b.t, d, edge, far, a, fillPx: edge - d * PEN * a, p: per(b.t), tr60: st60[lb(c60, b.t, 3600)], tr15: st15[lb(c15, b.t, 900)], res: new Map() }); break; } } }
  F.sort((x, y) => x.t - y.t);
  // result of one fill: old = touch target, no slippage (the zone_variants 'exact' count); strict = through-fill target + slippage
  function result(f, tpm, sb, hold) { const k = tpm + '|' + sb + '|' + hold; if (f.res.has(k)) return f.res.get(k);
    const stop = f.far - f.d * sb * f.a, tp = f.edge + f.d * tpm * f.a;
    const o = exitOf(c15, f.j, f.d, f.edge, stop, tp, f.t, 'm1', m1, f.fillPx, hold * 3600), s = exitOf(c15, f.j, f.d, f.edge, stop, tp + f.d * THROUGH, f.t, 'm1', m1, f.fillPx, hold * 3600);
    const r = o.how && s.how ? { old: (o.exitPx - f.edge) * f.d, oldHow: o.how, how: s.how, px: strictPx(s, f.d, tp), gross: (strictPx(s, f.d, tp) - f.edge) * f.d } : null; f.res.set(k, r); return r; }
  function trades(V) { const last = { 1: -Infinity, '-1': -Infinity }, out = [];
    for (const f of F) { if (V.side && V.side !== f.d) continue;
      if (V.filter === 'trend60' && f.tr60 !== f.d) continue; if (V.filter === 'against60' && f.tr60 === f.d) continue; if (V.filter === 'trend15' && f.tr15 !== f.d) continue;
      if (f.t < last[f.d] + V.space * 3600) continue; last[f.d] = f.t; const r = result(f, V.tpm, V.sb, V.hold); if (r) out.push({ f, r }); }
    return out; }
  const stat = (T, usd) => { const n = T.length; if (!n) return { n: 0, win: null, usd: null, t: null }; const xs = T.map(usd), m = xs.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, n - 1));
    return { n, win: r0(xs.filter(x => x > 0).length / n * 100), usd: r0(m), t: sd ? r1(m / (sd / Math.sqrt(n))) : 0 }; };
  const judge = (T, usd) => { const ps = Array.from({ length: P }, (_, p) => stat(T.filter(x => x.f.p === p), usd)); return { ...stat(T, usd), periods: ps.map(s => s.usd), periodsUp: ps.filter(s => s.n && s.usd > 0).length, allUp: ps.every(s => s.n >= MIN && s.usd > 0) }; };
  const usdOf = { flat30: x => x.r.old - 30, gross: x => x.r.gross }; for (const fee of FEES) usdOf[fee.key] = x => x.r.gross - feeUsd(fee, x.f.edge, x.r.px, x.r.how);
  // the same trades at random times in the same period, same side / distances / longest hold, strict exits, before fees
  function randomByP(V, T) { let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, R = Array.from({ length: P }, () => []);
    for (const x of T) for (let r = 0; r < 5; r++) { const p = x.f.p, lo = Math.floor(p * c15.length / P), hi = Math.floor((p + 1) * c15.length / P) - 100, j = Math.max(200, lo + Math.floor(rnd() * Math.max(1, hi - lo))), e = c15[j].c, f = x.f, d = f.d, tp = e + d * V.tpm * f.a;
      const o = exitOf(c15, j + 1, d, e, e - d * Math.abs(f.edge - (f.far - d * V.sb * f.a)), tp + d * THROUGH, c15[j].t + 900, 'robot', null, null, V.hold * 3600); if (o.how) R[p].push((strictPx(o, d, tp) - e) * d); }
    return R.map(a => a.length ? r0(a.reduce((s, v) => s + v, 0) / a.length) : null); }
  const shown = SHOWN.map(s => { const T = trades(s.V), g = judge(T, usdOf.gross), rnd = randomByP(s.V, T), price = T.length ? T.reduce((a, x) => a + x.f.edge, 0) / T.length : 0;
    const row = { key: s.key, name: s.name, n: T.length, flat30: judge(T, usdOf.flat30), gross: g, random: rnd, aheadOfRandom: g.periods.every((v, p) => rnd[p] == null || (v != null && v > rnd[p])),
      breakEvenUsd: g.usd, breakEvenPctSide: price ? Math.round(g.usd / price / 2 * 100 * 1e4) / 1e4 : null, avgPrice: r0(price),
      touchOnly: T.filter(x => x.r.oldHow === 'target' && x.r.how !== 'target').length, targets: T.filter(x => x.r.how === 'target').length, stops: T.filter(x => x.r.how === 'stop').length, timed: T.filter(x => x.r.how === '24 hours').length, fees: {} };
    for (const fee of FEES) { row.fees[fee.key] = judge(T, usdOf[fee.key]); row.fees[fee.key].avgFee = T.length ? r1(T.reduce((a, x) => a + feeUsd(fee, x.f.edge, x.r.px, x.r.how), 0) / T.length) : null; }
    return row; });
  // context: the 720 minute-by-minute versions of the Dec 4 search under each cost case
  const versions = []; (function g(i, cur) { const ks = Object.keys(G); if (i === ks.length) { versions.push({ ...cur }); return; } for (const v of G[ks[i]]) g(i + 1, { ...cur, [ks[i]]: v }); })(0, {});
  const search = { tried: versions.length, allUp: {}, profit: {} }; for (const k of Object.keys(usdOf)) { search.allUp[k] = 0; search.profit[k] = 0; }
  for (const V of versions) { const T = trades(V); for (const k of Object.keys(usdOf)) { const j = judge(T, usdOf[k]); if (j.allUp) search.allUp[k]++; if (j.n >= P * MIN && j.usd > 0) search.profit[k]++; } }
  return { from: new Date(t0 * 1000).toISOString().slice(0, 10), to: new Date(t1 * 1000).toISOString().slice(0, 10), fills: F.length, shown, search }; }

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop());
if (isMain) {
  const load = (f, fm) => { const D = JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL(f, import.meta.url)))), m1 = new Map(); for (const [t, a] of Object.entries(JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL(fm, import.meta.url)))))) m1.set(+t, a.map(([tt, o, h, l, c]) => ({ t: tt, o, h, l, c }))); return [D.c15, D.c60, m1]; };
  const PREV = new URL('maker_prev_year.json', import.meta.url);
  const say = S => { for (const s of S.shown) { console.log(s.key.padEnd(6), `${s.n} tr | flat30 ${s.flat30.win}% $${s.flat30.usd} | strict before fees $${s.gross.usd} [${s.gross.periods}] random [${s.random}] | touch-only targets ${s.touchOnly}`); for (const f of FEES) { const j = s.fees[f.key]; console.log('       ', f.key.padEnd(5), `fee $${j.avgFee} -> ${j.win}% $${j.usd} t ${j.t} [${j.periods}] up ${j.periodsUp}/${P}`); } } console.log('search (720 versions) up in all periods:', JSON.stringify(S.search.allUp), 'profit overall:', JSON.stringify(S.search.profit)); };
  if (process.argv[2] === 'prev') { const S = study(...load('data/BTC_prev.json.gz', 'data/BTC_prev_m1.json.gz')); say(S); fs.writeFileSync(PREV, JSON.stringify({ updated: new Date().toISOString(), ...S }, null, 1)); }
  else { const S = study(...load('data/BTC.json.gz', 'data/BTC_m1.json.gz')); say(S); let prev = null; try { prev = JSON.parse(fs.readFileSync(PREV, 'utf8')); } catch {}
    const vk = FEES.find(f => f.verdict).key, rows = S.shown.map(s => { const pv = prev && prev.shown.find(x => x.key === s.key), j = s.fees[vk];
      const pass = j.allUp && s.aheadOfRandom && !!pv && pv.fees[vk].usd > 0;
      return { ...s, prev: pv ? { n: pv.n, gross: { usd: pv.gross.usd, periodsUp: pv.gross.periodsUp }, flat30: { usd: pv.flat30.usd, win: pv.flat30.win }, fees: Object.fromEntries(FEES.map(f => [f.key, { usd: pv.fees[f.key].usd, win: pv.fees[f.key].win, periodsUp: pv.fees[f.key].periodsUp }])) } : null, lead: pass }; });
    const leads = rows.filter(r => r.lead).map(r => r.key);
    const out = { updated: new Date().toISOString(), coin: 'BTC', from: S.from, to: S.to, prevFrom: prev ? prev.from : null, prevTo: prev ? prev.to : null, periods: P, minPerPeriod: MIN, throughUsd: THROUGH, slipUsd: SLIP,
      feeCases: FEES.map(f => ({ key: f.key, name: f.name, makerPct: f.maker * 100, takerPct: f.taker * 100, verdict: !!f.verdict })), verdictCase: vk, rows, search: S.search, prevSearch: prev ? prev.search : null, leads,
      verdict: leads.length ? `LEAD: ${leads.join(', ')} still earn${leads.length > 1 ? '' : 's'} with resting-order costs in both years: a lead to watch on practice money, not a proven edge` : 'NO VERSION PASSES with resting-order costs',
      note: 'Resting orders are cheaper but fill less surely: a target counts only when price trades $' + THROUGH + ' through it, stops pay $' + SLIP + ' a coin slippage. The fee cases are examples, not the account\'s own fee schedule (Coinbase does not publish one figure for US futures): read the break-even column as "a round trip may cost at most this much".' };
    console.log(out.verdict); if (!process.env.NOWRITE) fs.writeFileSync(new URL('../../data/zone_maker.json', import.meta.url), JSON.stringify(out, null, 1)); }
}
