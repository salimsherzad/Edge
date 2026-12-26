// COIN STRENGTH test: hold last weeks' strongest large coins, short the weakest, one week at a time (rules + source: scripts/xs_mom_lib.mjs).
// Run: PAIRS=BTC-USD,ETH-USD,SOL-USD,LTC-USD,BCH-USD,LINK-USD,XRP-USD,DOGE-USD,ADA-USD,AVAX-USD node research/fetch_daily.mjs && node research/xs_momentum/test.mjs
// -> data/xs_mom.json (nightly in learn.yml; app: Trade tab > Strategy lab box "Strong coins vs weak coins"). Paper only.
import fs from 'fs'; import * as X from '../../scripts/xs_mom_lib.mjs';
const D = JSON.parse(fs.readFileSync(new URL('../daily_crypto.json', import.meta.url)));
const missing = X.COINS.filter(c => !(D[c] || []).length); if (missing.length) { console.error('no candles for', missing.join(', ')); process.exit(1); }
const P = X.mondays(D), W = X.weeksOf(P), yr = t => X.day(t).slice(0, 4), r1 = v => Math.round(v * 1000) / 10;
if (W.length < 200) { console.error('too few weeks', W.length); process.exit(1); }
const versions = X.LOOKS.map(k => { const rows = X.run(W, k), gross = rows.reduce((a, r) => a + r.gross, 0), j = X.judge(rows, X.luck(W, gross));
  const years = {}; for (const r of rows) (years[yr(r.t)] ||= []).push(r.net);
  return { k, verdict: k === X.VERDICT_K, ...j, beforeCost: r1(gross), costPaid: r1(rows.reduce((a, r) => a + r.cost, 0)),
    longVsAll: r1(rows.reduce((a, r) => a + r.longR - r.basket, 0) / rows.length), shortVsAll: r1(rows.reduce((a, r) => a + r.shortR - r.basket, 0) / rows.length),
    years: Object.entries(years).map(([y, a]) => ({ y, total: X.stats(a).total, n: a.length })), forward: X.forward(rows), rows }; });
const V = versions.find(v => v.verdict), Wopen = X.weeksOf(P, true), now = Wopen.at(-1), sel = now ? X.pick(now, X.VERDICT_K) : null;
const basket = X.stats(W.map(w => w.coins.reduce((a, x) => a + x.next, 0) / w.coins.length));
const out = { updated: new Date().toISOString(), mode: 'paper', source: 'Liu, Tsyvinski & Wu, "Common Risk Factors in Cryptocurrency" (NBER w25882): strongest fifth minus weakest fifth by the last 1-4 weeks, weekly',
  rule: `Every Monday 00:00 UTC: of ${X.COINS.length} large Coinbase coins, hold the fifth that rose most in the last ${X.VERDICT_K} weeks, short the fifth that rose least, equal money, one week. Cost ${X.COST * 100}% of everything traded.`,
  bar: `Fixed before the first run: profit in all 3 thirds, profit in the last ${X.BAR.lastWeeks} weeks, t >= ${X.BAR.t}, ahead of ${X.BAR.random}% of random picks.`,
  coins: X.COINS.map(c => c.replace('-USD', '')), from: X.day(W[0].t), to: X.day(W.at(-1).t + 7 * 86400), weeks: W.length, coinsFirst: W[0].coins.length, coinsLast: W.at(-1).coins.length,
  basket: { total: basket.total, mean: basket.mean, drop: basket.drop },
  pass: V.pass, verdict: V.pass ? `PASSED on past weeks: ${V.all.total > 0 ? '+' : ''}${V.all.total}% in ${V.all.n} weeks after cost. Paper record on new weeks decides.` : `NO EDGE: the ${X.VERDICT_K}-week rule is ${V.all.total > 0 ? '+' : ''}${V.all.total}% over ${V.all.n} weeks after cost${V.all.total > 0 ? ', but' : ' and'} fails its bar (${Object.entries(V.checks).filter(([, ok]) => !ok).map(([k]) => ({ thirds: 'not up in every third', last: 'down in the last 2 years', t: 'too close to luck', random: 'not ahead of random picks' })[k]).join(', ')}).`,
  versions: versions.map(({ rows, ...v }) => v), forward: V.forward,
  thisWeek: sel && now.open ? { week: X.day(now.t), long: sel.long.map(c => c.replace('-USD', '')), short: sel.short.map(c => c.replace('-USD', '')), n: now.coins.length } : null,
  limits: 'The 10 coins are today\'s large ones (coins that died are missing: this flatters the past). Equal money per coin, not by size as in the paper. Shorting needs a futures contract for each coin. Weekly prices only; funding payments not counted.' };
fs.writeFileSync(new URL('../../data/xs_mom.json', import.meta.url), JSON.stringify(out));
console.log(out.verdict); for (const v of out.versions) console.log(`${v.k}w: net ${v.all.total}% (before cost ${v.beforeCost}%), t ${v.all.t}, thirds ${v.thirds.map(t => t.total).join(' / ')}, last104 ${v.last.total}%, random ${v.beatsRandom}%, long-vs-all ${v.longVsAll}%/wk, short-vs-all ${v.shortVsAll}%/wk, years ${v.years.map(y => y.y.slice(2) + ':' + y.total).join(' ')}`);
console.log('weeks', out.weeks, out.from, '->', out.to, 'coins', out.coinsFirst, '->', out.coinsLast, 'basket', JSON.stringify(out.basket), 'this week', JSON.stringify(out.thisWeek), 'forward', JSON.stringify(out.forward));
