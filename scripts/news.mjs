// News robot: pulls crypto/market headlines from free RSS feeds (no API key) and saves data/news.json for the app.
import { writeJSON, readJSON } from './lib.mjs';
const FEEDS = [
  ['CoinDesk', 'https://www.coindesk.com/arc/outboundfeeds/rss/'],
  ['Cointelegraph', 'https://cointelegraph.com/rss'],
  ['Decrypt', 'https://decrypt.co/feed'],
  ['The Block', 'https://www.theblock.co/rss.xml'],
  ['Bitcoin Magazine', 'https://bitcoinmagazine.com/.rss/full/'],
  ['CNBC Markets', 'https://www.cnbc.com/id/10000664/device/rss/rss.html']
];
const HOT = /bitcoin|btc|crypto|etf|fed|powell|rate|inflation|cpi|jobs|tariff|sec\b|liquidat|crash|plunge|surge|rally|selloff|sell-off|quantum|hack|exploit|whale|saylor|microstrategy|strategy|blackrock|treasury|regulat/i;
const BIG = /crash|plunge|tumble|sink|slump|surge|soar|jump|rally|liquidat|selloff|sell-off|record|lowest|highest|hack|exploit|ban|approv|reject|fed|rate (hike|cut)|cpi|quantum/i;
const dec = s => String(s || '').replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#8217;|&#039;|&apos;/g, "'").replace(/&#8220;|&#8221;|&quot;/g, '"').replace(/&#\d+;/g, '').replace(/\s+/g, ' ').trim();
const tag = (x, t) => { const m = x.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`, 'i')); return m ? dec(m[1]) : ''; };
const out = [];
for (const [src, url] of FEEDS) {
  try {
    const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (EdgeDesk news robot)' } }); if (!r.ok) throw new Error('HTTP ' + r.status);
    const xml = await r.text();
    for (const it of xml.split(/<item[\s>]/i).slice(1, 40)) {
      const title = tag(it, 'title'), link = tag(it, 'link') || (it.match(/<link[^>]*href="([^"]+)"/i) || [])[1] || '', when = Date.parse(tag(it, 'pubDate') || tag(it, 'dc:date') || tag(it, 'updated'));
      const desc = tag(it, 'description').slice(0, 220);
      if (!title || !HOT.test(title + ' ' + desc)) continue;
      out.push({ t: isFinite(when) ? when : Date.now(), src, title, link, desc, big: BIG.test(title) });
    }
    console.log(src, 'ok');
  } catch (e) { console.log(src, 'failed', e.message); }
}
const seen = new Set(); const items = out.sort((a, b) => b.t - a.t).filter(x => { const k = x.title.toLowerCase().slice(0, 60); if (seen.has(k)) return false; seen.add(k); return true; }).filter(x => Date.now() - x.t < 3 * 864e5).slice(0, 40);
const prev = readJSON('data/news.json', { items: [] });
writeJSON('data/news.json', { updated: new Date().toISOString(), items: items.length ? items : prev.items });
console.log('saved', items.length, 'headlines');

// Crowd data for the app's Crowd signal card (v8.4): OKX long/short account ratio and open interest block browsers (no CORS),
// so the robot saves them every 30 minutes in data/crowd.json. The app fetches funding and liquidations live itself.
try {
  const ok = async u => { const r = await fetch('https://www.okx.com/api/v5/' + u, { headers: { 'user-agent': 'Mozilla/5.0 (EdgeDesk robot)' } }); const j = await r.json(); if (j.code !== '0') throw new Error(j.msg || j.code); return j.data || []; };
  const ls = await ok('rubik/stat/contracts/long-short-account-ratio?ccy=BTC&period=1H');
  const oi = await ok('rubik/stat/contracts/open-interest-history?instId=BTC-USDT-SWAP&period=1H&limit=30');
  writeJSON('data/crowd.json', { updated: new Date().toISOString(), ls: ls.length ? { t: +ls[0][0], now: +ls[0][1], d1: ls[24] ? +ls[24][1] : null } : null, oi: oi.length > 24 ? { t: +oi[0][0], usd: +oi[0][3], chg: +oi[0][3] / +oi[24][3] - 1 } : null });
  console.log('saved crowd data');
} catch (e) { console.log('crowd data failed', e.message); }
