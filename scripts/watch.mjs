// Stock + coin watch (Salim, Dec 14: "things I could buy and hold, shown every day as news").
// Runs by itself inside the News robot (every 30 min, but does its work only when its last report is 5+ hours old; --force skips that).
// Writes data/watch.json (the app's "Worth a look · buy and hold" card), data/watch_ledger.json (every idea ever shown + its price since,
// self-graded against a plain yardstick) and data/watch_state.json (yesterday's Coinbase coin list). All sources are free and public:
//   new stocks: api.nasdaq.com/api/ipo/calendar · prices + profit: Yahoo Finance chart / fundamentals · coins: Coinbase Exchange public API
//   tokenized-share news: crypto RSS feeds + Google News RSS.
// Facts and the risk only. It never says "buy". "Nothing good today" is a normal report. A section that cannot be fetched keeps its last
// good rows and shows their age; nothing is ever made up.
import { readJSON, writeJSON, sleep } from './lib.mjs';
import { UNIVERSE, BIG_COINS, RULE, priceFacts, pickStocks, ipoRows, diffCoins, tokenNews, gradeLedger, addIdea, pct, isShell, scoopRows, saRows, IPO_SOURCES } from './watch_lib.mjs';

const FORCE = process.argv.includes('--force'), now = Date.now();
const prev = readJSON('data/watch.json', null);
const FRESH = !FORCE && prev && prev.updated && now - Date.parse(prev.updated) < 5 * 3600e3;
// v13.45: a fresh report with a stuck new-stocks list retries ONLY that list (a few seconds), so it heals on the next run, not hours later.
const IPO_ONLY = FRESH && !!(prev.ipos && prev.ipos.stale) || process.argv.includes('--ipo-only');
if (FRESH && !IPO_ONLY) { console.log('watch: fresh, nothing to do'); process.exit(0); }
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';
const get = async (url, as = 'json', tries = 2, ms = 15000) => { let last; for (let i = 0; i < tries; i++) { try { const r = await fetch(url, { headers: { 'user-agent': UA, accept: as === 'json' ? 'application/json, text/plain, */*' : '*/*', 'accept-language': 'en-US,en;q=0.9' }, signal: AbortSignal.timeout(ms) }); if (!r.ok) throw new Error('HTTP ' + r.status); return as === 'json' ? await r.json() : await r.text(); } catch (e) { last = e; await sleep(700 * (i + 1)); } } throw last; };
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(now));
const keep = k => (prev && prev[k]) ? { ...prev[k], stale: true } : { at: null, rows: [], stale: true };
const dec = s => String(s || '').replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#8217;|&#8216;|&#039;|&#39;|&apos;/g, "'").replace(/&#8220;|&#8221;|&quot;/g, '"').replace(/&lt;[\s\S]*?&gt;/g, '').replace(/&#\d+;|&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const tag = (x, t) => { const m = x.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`, 'i')); return m ? dec(m[1]) : ''; };
const rss = async (src, url, max = 40) => { const xml = await get(url, 'text'); return xml.split(/<item[\s>]/i).slice(1, max + 1).map(it => ({ t: Date.parse(tag(it, 'pubDate') || tag(it, 'dc:date')) || now, src, title: tag(it, 'title'), link: tag(it, 'link') })).filter(x => x.title); };
const out = { updated: new Date(now).toISOString(), date: today, rule: RULE };
const pxNow = {}; // id -> latest price, for the ledger

// ---------- 1. Big profitable companies far below their high ----------
const yChart = async sym => { const j = await get(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=2y&interval=1d`); const r = j.chart.result[0], q = r.indicators.quote[0]; return { meta: r.meta, closes: q.close, highs: q.high }; };
const yProfit = async sym => { const j = await get(`https://query1.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/${encodeURIComponent(sym)}?type=trailingNetIncome&period1=${Math.floor(now / 1000) - 800 * 86400}&period2=${Math.floor(now / 1000)}`); const a = ((j.timeseries.result || [])[0] || {}).trailingNetIncome || []; const x = a.filter(Boolean).at(-1); return x ? { profit: x.reportedValue.raw, at: x.asOfDate } : null; };
// ---------- New stocks coming to the market (IPO calendar): defined here so the list-only retry can run before the slow parts ----------
// v13.45: three free sources, tried in order; the first that answers is used and named on the card. Nasdaq has not answered GitHub's servers
// since Dec 17, so IPOScoop and StockAnalysis (public pages) stand in. If none answers the last good list stays, marked with its age.
const ipoSource = {
  nasdaq: async () => {
    const ym = d => d.toISOString().slice(0, 7), d0 = new Date(today + 'T12:00:00Z'), months = [...new Set([ym(new Date(d0 - RULE.ipoBack * 86400e3)), ym(d0), ym(new Date(+d0 + RULE.ipoAhead * 86400e3))])];
    let up = [], pr = [], okm = 0;
    for (const m of months) { try { const j = await get('https://api.nasdaq.com/api/ipo/calendar?date=' + m, 'json', 1, 8000); const d = j.data || {}; up = up.concat(((d.upcoming || {}).upcomingTable || {}).rows || (d.upcoming || {}).rows || []); pr = pr.concat((d.priced || {}).rows || []); okm++; } catch (e) { console.log('ipo nasdaq', m, 'failed', e.message); if (!okm) break; } }
    if (!okm) throw new Error('calendar unreachable');
    return { up, pr };
  },
  iposcoop: async () => scoopRows(await get('https://www.iposcoop.com/ipo-calendar/', 'text'), await get('https://www.iposcoop.com/last-100-ipos/', 'text')),
  stockanalysis: async () => saRows(await get('https://stockanalysis.com/ipos/calendar/', 'text'), await get('https://stockanalysis.com/ipos/', 'text')),
};
const loadIpos = async () => {
  const tried = [];
  for (const s of IPO_SOURCES) {
    try {
      const { up, pr } = await ipoSource[s.id](), rows = ipoRows(up, pr, today);
      for (const r of rows.filter(r => r.kind === 'listed' && r.sym)) { try { const c = await yChart(r.sym), cl = c.closes.filter(x => x > 0); if (cl.length) { r.px = cl.at(-1); r.chg = pct(r.px, +r.price); pxNow['ipo:' + r.sym] = r.px; } } catch (e) { } await sleep(150); }
      tried.push(s.id + ' ok');
      console.log(`ipos: ${rows.length} rows (${rows.filter(r => !r.shell).length} real companies) from ${s.id} [${tried.join(', ')}]`);
      return { at: new Date(now).toISOString(), rows, real: rows.filter(r => !r.shell).length, src: s.name, via: s.id, tried };
    } catch (e) { tried.push(s.id + ' failed: ' + String(e.message).slice(0, 80)); console.log('ipo source', s.id, 'failed:', e.message); }
  }
  console.log('ipos failed: no source answered');
  return { ...keep('ipos'), tried };
};
if (IPO_ONLY) { // the rest of the report is fresh: swap in the new list only, leave the report's own time and the ideas record alone
  const ip = await loadIpos();
  if (ip.stale) { console.log('watch: new-stocks list still stuck, report kept'); process.exit(0); }
  const w = { ...prev, ipos: ip }; w.quiet = !(w.stocks && w.stocks.rows.length) && !ip.rows.filter(r => !r.shell).length && !(w.coins && w.coins.rows.length) && !(w.tokens && w.tokens.rows.length);
  writeJSON('data/watch.json', w); console.log(`watch: new-stocks list back (${ip.rows.length} rows, ${ip.via}); the rest of the report was fresh`); process.exit(0);
}
let spy = null;
try {
  const rows = []; let failed = 0;
  try { const s = await yChart('SPY'); spy = priceFacts(s.closes, s.highs).px; } catch (e) { console.log('SPY failed', e.message); }
  for (const sym of UNIVERSE) {
    try { const c = await yChart(sym), f = priceFacts(c.closes, c.highs); if (!f) throw new Error('short history'); pxNow['stock:' + sym] = f.px; rows.push({ sym, name: (c.meta.longName || c.meta.shortName || sym).replace(/,? (Inc\.?|Corporation|Corp\.?|Incorporated|plc|N\.V\.|Company|Co\.|Holdings?|Limited|Ltd\.?)(?=$|,| \()/gi, '').trim(), f }); }
    catch (e) { failed++; }
    await sleep(120);
  }
  if (rows.length < UNIVERSE.length / 2) throw new Error(`only ${rows.length} of ${UNIVERSE.length} prices`);
  const cand = rows.filter(r => r.f.drop >= RULE.drop && r.f.days >= 200);
  for (const r of cand) { try { const p = await yProfit(r.sym); if (p) { r.profit = p.profit; r.profitAt = p.at; } } catch (e) { } await sleep(150); }
  const picks = pickStocks(cand);
  for (const p of picks) { try { const n = (await rss('Yahoo Finance', `https://feeds.finance.yahoo.com/rss/2.0/headline?s=${encodeURIComponent(p.sym)}&region=US&lang=en-US`, 8)).filter(x => now - x.t < 10 * 86400e3)[0]; if (n) p.news = { t: n.t, title: n.title.slice(0, 160), link: n.link }; } catch (e) { } }
  out.stocks = { at: out.updated, rows: picks, checked: rows.length, down: cand.length, lostMoney: cand.filter(r => r.profit != null && r.profit <= 0).map(r => r.sym), noProfitData: cand.filter(r => r.profit == null).map(r => r.sym), src: 'Yahoo Finance prices and company reports' };
  console.log(`stocks: ${rows.length} checked (${failed} failed), ${cand.length} down ${RULE.drop}%+, ${picks.length} shown`);
} catch (e) { console.log('stocks failed:', e.message); out.stocks = keep('stocks'); }

// ---------- 2. New stocks coming to the market: loadIpos() above (three sources) ----------
out.ipos = await loadIpos();

// ---------- 3. Coins: new on Coinbase + the big ones vs their high ----------
const state = readJSON('data/watch_state.json', { coins: [] });
const cbPx = async id => { const j = await get(`https://api.exchange.coinbase.com/products/${id}-USD/ticker`); return +j.price || null; };
let btc = null;
try {
  const d = diffCoins(await get('https://api.exchange.coinbase.com/products'), state.coins);
  if (d.bad) throw new Error('short product list');
  const old = ((prev && prev.coins && prev.coins.rows) || []).filter(r => (now - Date.parse(r.seen + 'T12:00:00Z')) < RULE.coinKeep * 86400e3 && !d.fresh.includes(r.id));
  const rows = [];
  for (const id of d.fresh) { let name = id; try { name = (await get('https://api.exchange.coinbase.com/currencies/' + id)).name || id; } catch (e) { } rows.push({ id, name, seen: today, px0: null }); }
  for (const r of [...rows, ...old]) { try { r.px = await cbPx(r.id); if (r.px0 == null) r.px0 = r.px; r.chg = pct(r.px, r.px0); pxNow['coin:' + r.id] = r.px; } catch (e) { } await sleep(120);
    r.fact = `${r.name} (${r.id}) started trading on Coinbase around ${r.seen}${r.px0 ? ' at about $' + (+r.px0).toPrecision(4) : ''}.`;
    r.risk = 'Risk: a listing is not a sign of quality. New coins often jump on day one and then lose most of it; many go to near zero.'; }
  try { btc = await cbPx('BTC'); } catch (e) { }
  const big = [];
  for (const id of BIG_COINS) { try { const c = (await get(`https://api.exchange.coinbase.com/products/${id}-USD/candles?granularity=86400`)).reverse(), f = priceFacts(c.map(x => x[4]), c.map(x => x[2])); if (f) big.push({ id, px: f.px, high: f.high, drop: f.drop, m1: f.m1, days: f.days }); } catch (e) { } await sleep(150); }
  state.coins = d.known; state.since = state.since && !d.reset ? state.since : today; state.checked = out.updated;
  out.coins = { at: out.updated, rows: [...rows, ...old], listed: d.known.length, since: state.since, big: big.sort((a, b) => b.drop - a.drop), src: 'Coinbase public market list' };
  console.log(`coins: ${d.fresh.length} new (${d.reset ? 'list saved fresh' : 'vs saved list'}), ${old.length} recent, ${big.length} big coins`);
} catch (e) { console.log('coins failed:', e.message); out.coins = keep('coins'); }

// ---------- 4. Shares moving onto the blockchain (news) ----------
try {
  const FEEDS = [['Google News', 'https://news.google.com/rss/search?q=tokenized+stocks+when:7d&hl=en-US&gl=US&ceid=US:en'], ['CoinDesk', 'https://www.coindesk.com/arc/outboundfeeds/rss/'], ['Cointelegraph', 'https://cointelegraph.com/rss'], ['Decrypt', 'https://decrypt.co/feed'], ['The Block', 'https://www.theblock.co/rss.xml']];
  let items = [], okf = 0;
  for (const [src, url] of FEEDS) { try { const a = await rss(src, url, 60); items = items.concat(a.map(x => { const m = src === 'Google News' && x.title.match(/^(.*)\s+-\s+([^-]{2,40})$/); return m ? { ...x, title: m[1], src: m[2] } : x; })); okf++; } catch (e) { console.log(src, 'failed', e.message); } }
  if (!okf) throw new Error('no feed reachable');
  out.tokens = { at: out.updated, rows: tokenNews(items, now), src: 'news headlines (Google News, CoinDesk, Cointelegraph, Decrypt, The Block)' };
  console.log(`token news: ${out.tokens.rows.length} headlines from ${okf} feeds`);
} catch (e) { console.log('token news failed:', e.message); out.tokens = keep('tokens'); }

// ---------- 5. The record: every idea shown, and what its price did since ----------
const led = readJSON('data/watch_ledger.json', { ideas: [] });
let added = 0;
if (!out.stocks.stale) for (const p of out.stocks.rows) added += addIdea(led.ideas, { id: 'stock:' + p.sym, kind: 'stock', name: p.name, sym: p.sym, first: today, px0: p.px, bench0: spy, why: `${p.drop}% below its high` });
if (!out.coins.stale) for (const c of out.coins.rows.filter(c => c.seen === today)) added += addIdea(led.ideas, { id: 'coin:' + c.id, kind: 'coin', name: c.name, sym: c.id, first: today, px0: c.px0, bench0: btc, why: 'new on Coinbase' });
if (!out.ipos.stale) for (const r of out.ipos.rows.filter(r => r.kind === 'listed' && r.sym && !r.shell && r.px > 0)) added += addIdea(led.ideas, { id: 'ipo:' + r.sym, kind: 'ipo', name: r.name, sym: r.sym, first: today, px0: r.px, bench0: spy, why: 'new stock, listed ' + r.date });
// prices for older ideas that are no longer on today's lists
for (const x of led.ideas) { if (pxNow[x.id]) continue; try { if (x.kind === 'coin') pxNow[x.id] = await cbPx(x.sym); else { const c = await yChart(x.sym); pxNow[x.id] = c.closes.filter(v => v > 0).at(-1); } } catch (e) { } await sleep(120); }
const g = gradeLedger(led.ideas, x => ({ px: pxNow[x.id], bench: x.kind === 'coin' ? btc : spy }), today);
out.record = g.record; out.ideas = g.ledger.length;
out.shown = g.ledger.slice().sort((a, b) => b.first.localeCompare(a.first)).slice(0, 30).map(x => ({ kind: x.kind, sym: x.sym, name: x.name, first: x.first, px0: x.px0, px: x.px ?? null, chg: x.chg ?? null, benchChg: x.benchChg ?? null }));
out.quiet = !out.stocks.rows.length && !out.ipos.rows.filter(r => !r.shell).length && !out.coins.rows.length && !out.tokens.rows.length;

writeJSON('data/watch_ledger.json', { updated: out.updated, note: 'Every idea the watch card ever showed, with its price the first day (px0) and the latest price (px). bench = S&P 500 fund (SPY) for stocks and new listings, Bitcoin for coins, bought the same day. A record, not advice.', ideas: g.ledger.slice(-400) });
writeJSON('data/watch_state.json', state);
writeJSON('data/watch.json', out);
console.log(`watch saved: ${out.stocks.rows.length} stocks, ${out.ipos.rows.length} new listings, ${out.coins.rows.length} new coins, ${out.tokens.rows.length} headlines, ${added} new ideas on the record (${out.ideas} in all)`);
