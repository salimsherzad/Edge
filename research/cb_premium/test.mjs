// COINBASE PREMIUM test: bet with the US buyers for one day when Coinbase's Bitcoin price is unusually far above (UP) or below (DOWN) Binance's
// (rules + source: scripts/cb_premium_lib.mjs). Run: node research/cb_premium/fetch.mjs; node research/cb_premium/test.mjs
// -> data/cb_premium.json (nightly in learn.yml; app: Trade tab > Strategy lab box "US buyers vs the rest of the world"). Paper only.
import fs from 'fs'; import zlib from 'node:zlib'; import * as X from '../../scripts/cb_premium_lib.mjs';
const S = JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL('../../data/cb_premium_cache.json.gz', import.meta.url)))), OUT = new URL('../../data/cb_premium.json', import.meta.url);
if (!(S.cb?.length > 20000)) { console.error('no price history'); process.exit(1); }
const r1 = v => Math.round(v * 1000) / 10, bp = v => Math.round(v * 1e5) / 10, yr = t => X.day(t).slice(0, 4); let li = S.cb.length - 1; while (li > 0 && S.cb[li] == null) li--; const lastT = S.t0 + (li + 1) * X.HOUR;
const versions = X.VERSIONS.map(v => { const { rows, elig } = X.trades(S, v), j = X.judge(rows, X.luck(rows, elig), lastT), side = s => { const a = rows.filter(r => r.side === s), st = X.stats(a.map(r => r.net)); return { n: st.n, total: st.total, won: st.won }; };
  const years = {}; for (const r of rows) (years[yr(r.t)] ||= []).push(r.net); const gross = rows.reduce((a, r) => a + r.gross, 0), cost = rows.reduce((a, r) => a + X.COST_USD / r.entry, 0);
  return { id: v.id, cut: v.cut, holdHours: v.hold / X.HOUR, verdict: !!v.verdict, ...j, moments: elig.length, beforeCost: r1(gross), against: r1(-gross - cost) /* the opposite bets, same cost: seen after the fact, NOT a rule */, long: side(1), short: side(-1),
    years: Object.entries(years).map(([y, a]) => ({ y, n: a.length, total: r1(a.reduce((x, z) => x + z, 0)) })), first: rows.length ? X.day(rows[0].t) : null }; });
const V = versions.find(v => v.verdict); if (V.trades < 300) { console.error('too few trades', V.trades); process.exit(1); }
let prev = null; try { prev = JSON.parse(fs.readFileSync(OUT)).ledger; } catch (e) { }
const ledger = X.ledgerAdd(prev, S), F = X.forward(ledger);
// what the premium looks like right now: the newest 00:00 UTC read of the rule + the newest finished hour. A read, never a tip while the rule has not passed.
const v0 = X.VERSIONS[0], A = X.series(S, v0), tN = Math.max(...A.keys()), rN = X.read(A, tN, v0), pH = X.premAt(S, li), px = S.cb[li];
const now = { day: X.day(tN), avgBp: bp(A.get(tN)), avgUsd: Math.round(A.get(tN) * px), higherDays: rN ? Math.round(rN.hi * 100) : null, lowerDays: rN ? Math.round(rN.lo * 100) : null, side: rN ? rN.side : 0,
  hour: new Date((S.t0 + li * X.HOUR) * 1000).toISOString().slice(0, 16) + 'Z', hourBp: pH == null ? null : bp(pH), hourUsd: pH == null ? null : Math.round(pH * px), price: px };
const hist = [...A.entries()].slice(-60).map(([t, a]) => [X.day(t), bp(a)]);   // last 60 daily reads, in hundredths of a percent, for the small chart
const why = { thirds: 'not up in every third', last: 'down in the last year', t: 'too close to luck', random: 'not ahead of random days' };
const fails = Object.entries(V.checks).filter(([, ok]) => !ok).map(([k]) => why[k]);
const out = { updated: new Date().toISOString(), mode: 'paper', source: 'Idea: the "Coinbase premium" traders follow (US spot buyers vs the rest of the world). Prices: Coinbase Exchange public candles (BTC-USD, USDT-USD) and Binance public spot candles (BTCUSDT), hourly.',
  rule: `Every day 00:00 UTC: the average gap between Coinbase's and Binance's Bitcoin price over the 24 hours before, compared with the 90 days before. Higher than on ${100 - v0.cut * 100}% of them: bet UP for one day (US buyers paying up). Lower than on ${100 - v0.cut * 100}% of them: bet DOWN. Cost $${X.COST_USD} per Bitcoin a trade.`,
  bar: `Fixed before the first run: profit in all 3 thirds, profit in the last ${X.BAR.lastDays} days, t >= ${X.BAR.t} (by day), ahead of ${X.BAR.random}% of random days.`,
  from: V.first, to: X.day(lastT - 1), days: V.all.n, trades: V.trades, pass: V.pass, fails,
  verdict: V.pass ? `PASSED on past days: ${V.all.total > 0 ? '+' : ''}${V.all.total}% over ${V.trades} trades after cost. A past result only: the paper record on new days decides.` : `NO EDGE: following the US buyers is ${V.all.total > 0 ? '+' : ''}${V.all.total}% over ${V.trades} trades after cost (${fails.join(', ')}).`,
  versions, forward: F, ledger, now, hist,
  limits: 'One coin (Bitcoin), one read a day. The gap is tiny (a few dollars on a Bitcoin) and both prices are hourly closes, so a late print on one exchange can look like a gap. USDT is turned into dollars with Coinbase\'s own USDT price. The 4-hour version trades more but pays the cost 6 times as often. Other cuts and the sign-only version are shown for honesty; picking the best of them afterwards would be fitting the past.' };
fs.writeFileSync(OUT, JSON.stringify(out));
console.log(out.verdict); for (const v of out.versions) console.log(`${v.id}: ${v.trades} trades on ${v.all.n} days of ${v.moments} moments, net ${v.all.total}% (before cost ${v.beforeCost}%, against ${v.against}%), per trade ${v.perTrade}%, won ${v.won}%, t ${v.all.t}, thirds ${v.thirds.map(t => t.total).join(' / ')}, last year ${v.last.total}, random ${v.beatsRandom}, UP ${v.long.n}: ${v.long.total} DOWN ${v.short.n}: ${v.short.total} | ${v.years.map(y => y.y + ' ' + y.total).join(' ')} ${v.pass ? 'PASS' : 'fail'}`);
console.log(out.from, '->', out.to, 'forward', JSON.stringify(F), 'now', JSON.stringify(now));
