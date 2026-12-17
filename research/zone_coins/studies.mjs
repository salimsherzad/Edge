// ZONE STUDIES, COUNTED HONESTLY (Dec 17). The Dec 16 test (test.mjs) showed the old Zone tests counted a target touched in the fill
// candle BEFORE the order filled. Every earlier Zone study used that count, and some of them changed the robot. This re-runs them with
// the honest count ('m1': the fill candle replayed on its 1-minute candles), Bitcoin, one year, 6 two-month periods, $30 per coin cost:
//   expiry : Zone fills Fri 08-16 UTC get 1.5x size in the robot (v12.24, research/zone_expiry.mjs said 88% / 82% won, +$144 / +$113)
//   gate   : one Zone trade at a time (v11.03, zone_one_open.mjs) vs only "1 per direction per 4 h" vs no gate
//   session: fills by time of day (Dec 15 market watch: "wins in New York hours")
//   volume : heavy approach volume (3 closed candles before the touch vs the 20 before; the robot logs it as vr)
//   grade  : with the 1-hour trend (A) vs against it (B)
// RULES FIXED BEFORE THE FIRST RUN:
//   keep the 1.5x Friday size only if those trades (a) make money after cost overall, (b) make money in 4+ of 6 periods and
//   (c) do better than 90% of random picks of the same number of Zone trades. Otherwise the size goes back to 1x.
//   any other group is a LEAD only if it has 25+ trades and a profit after cost in EVERY period (nothing is switched on from here).
// Run: node research/zone_coins/fetch.mjs 370 && node research/zone_coins/fetch_m1.mjs && node research/zone_coins/studies.mjs -> data/zone_studies.json
import fs from 'fs'; import zlib from 'zlib';
import { zoneTrades, SPACE, E } from '../../scripts/zone_coins_lib.mjs';
const P = 6, COST = 30, r0 = x => Math.round(x), r2 = x => Math.round(x * 100) / 100;
const D = JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL('data/BTC.json.gz', import.meta.url)))), c15 = D.c15, c60 = D.c60;
const m1 = new Map(); for (const [t, a] of Object.entries(JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL('data/BTC_m1.json.gz', import.meta.url)))))) m1.set(+t, a.map(([tt, o, h, l, c]) => ({ t: tt, o, h, l, c })));
const t0 = c15[0].t, t1 = c15.at(-1).t + 900, per = t => Math.min(P - 1, Math.floor((t - t0) / (t1 - t0) * P));
const usd = x => (x.exitPx - x.e) * x.d - COST;
const stat = T => { const n = T.length; if (!n) return { n: 0, win: null, usd: null }; const u = T.map(usd); return { n, win: r0(u.filter(v => v > 0).length / n * 100), usd: r0(u.reduce((a, b) => a + b, 0) / n) }; };
const byP = T => Array.from({ length: P }, (_, p) => stat(T.filter(x => per(x.t) === p)));
const group = T => ({ ...stat(T), periods: byP(T), periodsUp: byP(T).filter(s => s.n && s.usd > 0).length, lead: byP(T).every(s => s.n >= 25 && s.usd > 0) });
const run = same => { const raw = zoneTrades(c15, c60, { same, m1, gates: false }).filter(x => x.how);
  const last = { 1: -Infinity, '-1': -Infinity }, spaced = raw.filter(x => { if (x.t < last[x.d] + SPACE) return false; last[x.d] = x.t; return true; });
  let busy = 0; const live = spaced.filter(x => { if (x.t < busy) return false; busy = Math.max(busy, x.exitT || Infinity); return true; });
  return { raw, spaced, live }; };
const H = run('m1'), O = run('robot'), T = H.live;
const out = { updated: new Date().toISOString(), coin: 'BTC', from: new Date(t0 * 1000).toISOString().slice(0, 10), to: new Date(t1 * 1000).toISOString().slice(0, 10), costUsd: COST, periods: P, count: 'honest (1-minute replay of the fill candle)', all: group(T) };

// 1. Friday after-expiry window
{ const inW = T.filter(x => E.expiryWin(x.t)), rest = T.filter(x => !E.expiryWin(x.t)), g = group(inW), mean = stat(inW).usd;
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; let below = 0; const N = 2000, all = T.map(usd);
  for (let i = 0; i < N; i++) { let s = 0; for (let k = 0; k < inW.length; k++) s += all[Math.floor(rnd() * all.length)]; if (s / Math.max(1, inW.length) < mean) below++; }
  const sum = A => A.reduce((a, x) => a + usd(x), 0), flat = byP(T).map((_, p) => r0(sum(T.filter(x => per(x.t) === p)))), boosted = flat.map((v, p) => r0(v + (E.EXPIRY_SIZE - 1) * sum(inW.filter(x => per(x.t) === p))));
  const old = stat(O.live.filter(x => E.expiryWin(x.t)));
  // the robot's own practice record of the trades it tagged xp:1 (read only; grows by itself, about one trade a week)
  let live = { n: 0, won: 0, pnl: 0 }; try { const R = JSON.parse(fs.readFileSync(new URL('../../data/robot.json', import.meta.url))), c = (R.closed || []).filter(x => x.sig === 'zone' && x.xp && typeof x.pnl === 'number'); live = { n: c.length, won: c.filter(x => x.pnl > 0).length, pnl: r2(c.reduce((a, x) => a + x.pnl, 0)) }; } catch {}
  const keep = g.n > 0 && g.usd > 0 && g.periodsUp >= 4 && below / N >= 0.9;
  out.expiry = { window: 'Friday 08:00-16:00 UTC', size: E.EXPIRY_SIZE, ...g, rest: stat(rest), oldCount: old, aheadOfRandom: r2(below / N), flatUsdByPeriod: flat, boostedUsdByPeriod: boosted, boostHelps: boosted.filter((v, p) => v > flat[p]).length, live, keep,
    verdict: keep ? 'KEEP 1.5x' : 'BACK TO 1x: the Friday window does not pass with honest counting' }; }
// 2. one at a time
out.gate = { live: { name: '1 per direction per 4 h + one Zone trade at a time (the robot)', ...group(H.live), total: r0(H.live.reduce((a, x) => a + usd(x), 0)) },
  spaced: { name: '1 per direction per 4 h only', ...group(H.spaced), total: r0(H.spaced.reduce((a, x) => a + usd(x), 0)) },
  none: { name: 'every fill', ...group(H.raw), total: r0(H.raw.reduce((a, x) => a + usd(x), 0)) } };
// 3. time of day (UTC hour of the fill)
{ const S = [['Asia (00-08 UTC)', 0, 8], ['London (08-13 UTC)', 8, 13], ['New York (13-21 UTC)', 13, 21], ['Late (21-24 UTC)', 21, 24]];
  out.session = S.map(([name, a, b]) => ({ name, ...group(T.filter(x => { const h = new Date(x.t * 1000).getUTCHours(); return h >= a && h < b; })) }));
  out.weekend = { name: 'Saturday / Sunday', ...group(T.filter(x => [0, 6].includes(new Date(x.t * 1000).getUTCDay()))) }; }
// 4. approach volume
{ const idx = new Map(c15.map((b, i) => [b.t, i])), vr = x => { const i = idx.get(x.t); if (i == null || i < 23) return null; const a = c15.slice(i - 3, i).reduce((s, b) => s + b.v, 0) / 3, b = c15.slice(i - 23, i - 3).reduce((s, b) => s + b.v, 0) / 20; return b ? a / b : null; };
  out.volume = [{ name: 'Heavy approach volume (2x+)', ...group(T.filter(x => vr(x) >= 2)) }, { name: 'Normal (0.75-2x)', ...group(T.filter(x => { const v = vr(x); return v != null && v >= 0.75 && v < 2; })) }, { name: 'Light (under 0.75x)', ...group(T.filter(x => { const v = vr(x); return v != null && v < 0.75; })) }]; }
// 5. grade and side
out.grade = [{ name: 'With the 1-hour trend (A)', ...group(T.filter(x => x.grade === 'A')) }, { name: 'Against it (B)', ...group(T.filter(x => x.grade === 'B')) }];
out.side = [{ name: 'Buys at demand', ...group(T.filter(x => x.d > 0)) }, { name: 'Sells at supply', ...group(T.filter(x => x.d < 0)) }];
const groups = [...out.session, out.weekend, ...out.volume, ...out.grade, ...out.side];
out.leads = groups.filter(g => g.lead).map(g => g.name);
out.verdict = `${out.expiry.verdict}. ${out.leads.length ? 'Leads to test on fresh data: ' + out.leads.join(', ') : 'No group makes money after cost in every period'}.`;
const line = g => `${(g.name || '').padEnd(34)} ${String(g.n).padStart(4)} tr  won ${g.win}%  $${g.usd}  up ${g.periodsUp}/6  [${g.periods.map(s => s.n + ':' + s.usd).join(' ')}]${g.lead ? '  LEAD' : ''}`;
console.log('ALL (robot gate)'.padEnd(34), line({ ...out.all, name: '' }).trim());
console.log('EXPIRY window', line({ ...out.expiry, name: '' }).trim(), '| rest $' + out.expiry.rest.usd, '| old count', JSON.stringify(out.expiry.oldCount), '| ahead of random', out.expiry.aheadOfRandom, '| flat', out.expiry.flatUsdByPeriod.join(','), '| 1.5x', out.expiry.boostedUsdByPeriod.join(','));
for (const k of ['live', 'spaced', 'none']) console.log(line(out.gate[k]), 'total $' + out.gate[k].total);
for (const g of groups) console.log(line(g));
console.log(out.verdict);
if (!process.env.NOWRITE) fs.writeFileSync(new URL('../../data/zone_studies.json', import.meta.url), JSON.stringify(out, null, 1));
