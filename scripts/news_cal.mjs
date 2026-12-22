// NEWS CALENDAR (Fable builder, Dec 22, T3 NEXT 2): the exact minute of every big scheduled US report, built by itself from two free
// public sources and kept as a growing history -> data/news_cal.json.
//  1. Kalshi's own economic markets (CPI, jobs, Fed decision, PCE, jobless claims, retail sales): trading in them closes 1-5 minutes
//     before the number comes out, so "close time rounded up to the next quarter hour" IS the release minute. Older markets come from
//     Kalshi's /historical/markets list, newer and coming ones from /markets.
//  2. The Bureau of Economic Analysis release file (GDP, Personal Income and Outlays = PCE): exact release times, no key.
// A time is kept only when it lands on a normal US release slot (8:30 AM, 10:00 AM or 2:00 PM New York time); anything else is left out
// and counted under 'odd' (never guessed). Past events are never dropped: each run merges into the file it finds.
// Used by research/kalshi_lead/news_test.mjs (the news-minute test, every night in learn.yml).
// Run: node scripts/news_cal.mjs
import fs from 'node:fs';
const ROOT = new URL('../', import.meta.url).pathname, OUT = ROOT + 'data/news_cal.json', API = 'https://api.elections.kalshi.com/trade-api/v2';
// The list is fixed (Dec 22) BEFORE any result was looked at. 'big' = the reports the robot already pauses for (CPI, jobs, Fed) plus the
// two other first-rank ones (PCE, GDP); 'small' = regular second-rank reports at the same clock time.
export const SOURCES = [
  { key: 'CPI', label: 'Inflation report (CPI)', tier: 'big', kalshi: ['KXCPI'] },
  { key: 'JOBS', label: 'Jobs report', tier: 'big', kalshi: ['KXPAYROLLS', 'KXU3'] },
  { key: 'FED', label: 'Fed rate decision', tier: 'big', kalshi: ['KXFEDDECISION'] },
  { key: 'PCE', label: 'Spending and inflation (PCE)', tier: 'big', kalshi: ['KXPCECORE'], bea: 'Personal Income and Outlays' },
  { key: 'GDP', label: 'Economy growth (GDP)', tier: 'big', bea: 'Gross Domestic Product' },
  { key: 'CLAIMS', label: 'Weekly jobless claims', tier: 'small', kalshi: ['KXJOBLESSCLAIMS'] },
  { key: 'RETAIL', label: 'Retail sales', tier: 'small', kalshi: ['KXUSRETAIL'] },
];
export const SLOTS = ['08:30', '10:00', '14:00'];
const ETF = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour12: false, hour: '2-digit', minute: '2-digit' });
export const etHM = ms => { const p = ETF.formatToParts(new Date(ms)), g = k => p.find(x => x.type === k).value; return `${g('hour') === '24' ? '00' : g('hour')}:${g('minute')}`; };
// Kalshi close time -> release minute: the next quarter hour, when it is at most 6 minutes away. Otherwise null (market closed early / odd).
export function releaseOf(closeIso) { const ms = Date.parse(closeIso); if (!Number.isFinite(ms)) return null; const q = 900e3, up = Math.ceil((ms + 1) / q) * q; return up - ms <= 360e3 ? up : null; }
export const slotOk = ms => SLOTS.includes(etHM(ms));
// One release time per Kalshi event = the close time most of its markets share (single markets can close early once decided).
export function eventTimes(markets) { const by = {}; for (const m of markets || []) { if (!m.event_ticker || !m.close_time) continue; const e = by[m.event_ticker] || (by[m.event_ticker] = {}); e[m.close_time] = (e[m.close_time] || 0) + 1; }
  return Object.entries(by).map(([ev, c]) => ({ ev, close: Object.entries(c).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? 1 : -1))[0][0] })); }
// Merge found release moments into the kept list. Same minute = one event with several reports. Past events stay for good; coming ones
// are rebuilt every run (dates can still move).
export function mergeCal(prev, found, now) { const m = new Map();
  for (const e of prev || []) if (Date.parse(e.t) <= now) m.set(e.t, { t: e.t, keys: [...e.keys], src: [...(e.src || [])] });
  for (const f of found) { const t = new Date(f.ms).toISOString().replace('.000Z', 'Z'), e = m.get(t) || { t, keys: [], src: [] }; if (!e.keys.includes(f.key)) e.keys.push(f.key); if (!e.src.includes(f.src)) e.src.push(f.src); m.set(t, e); }
  const tierOf = ks => ks.some(k => (SOURCES.find(s => s.key === k) || {}).tier === 'big') ? 'big' : 'small';
  return [...m.values()].map(e => ({ t: e.t, et: etHM(Date.parse(e.t)), keys: e.keys.sort(), tier: tierOf(e.keys), src: e.src.sort() })).sort((a, b) => a.t < b.t ? -1 : 1); }

const sleep = ms => new Promise(z => setTimeout(z, ms));
async function get(url, tries = 8) { for (let a = 0; a < tries; a++) { try { const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (edge-desk research)' }, signal: AbortSignal.timeout(20000) }); if (r.ok) return await r.json(); if (r.status === 404) return null; } catch (e) { } await sleep(1500 * (a + 1)); } return null; }
async function kalshiMarkets(series, sinceS) { const out = []; let ok = false;
  for (const base of [`${API}/historical/markets?series_ticker=${series}&limit=1000`, `${API}/markets?series_ticker=${series}&min_close_ts=${sinceS}&limit=1000`]) { let cursor = '';
    for (let i = 0; i < 6; i++) { const j = await get(base + (cursor ? '&cursor=' + cursor : '')); if (!j || !Array.isArray(j.markets)) break; ok = true; out.push(...j.markets); cursor = j.cursor; if (!cursor || !j.markets.length) break; await sleep(700); }
    await sleep(700); }
  return ok ? out : null; }

if (process.argv[1] && process.argv[1].endsWith('news_cal.mjs')) {
  const now = Date.now(), FROM = Date.parse('2026-09-01T00:00:00Z'), prev = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : null;
  const found = [], failed = [], odd = [];
  for (const s of SOURCES) for (const series of s.kalshi || []) { const ms = await kalshiMarkets(series, Math.floor(FROM / 1000)); if (!ms) { failed.push(series); continue; }
    for (const e of eventTimes(ms)) { const r = releaseOf(e.close); if (r == null || !slotOk(r)) { if (Date.parse(e.close) >= FROM) odd.push({ key: s.key, ev: e.ev, close: e.close }); continue; } if (r >= FROM) found.push({ ms: r, key: s.key, src: 'kalshi' }); } }
  const bea = await get('https://apps.bea.gov/API/signup/release_dates.json', 4);
  if (!bea) failed.push('BEA'); else for (const s of SOURCES) if (s.bea && bea[s.bea] && Array.isArray(bea[s.bea].release_dates)) for (const d of bea[s.bea].release_dates) { const ms = Date.parse(d); if (!(ms >= FROM)) continue; if (!slotOk(ms)) { odd.push({ key: s.key, ev: 'BEA', close: d }); continue; } found.push({ ms, key: s.key, src: 'bea' }); }
  if (!found.length && !(prev && prev.events && prev.events.length)) { console.error('news calendar: no source answered (' + failed.join(', ') + '), nothing written'); process.exit(1); }
  const events = mergeCal(prev && prev.events, found, now), past = events.filter(e => Date.parse(e.t) <= now), next = events.filter(e => Date.parse(e.t) > now && Date.parse(e.t) < now + 45 * 86400e3);
  const out = { updated: new Date(now).toISOString(), from: events.length ? events[0].t.slice(0, 10) : null, sources: SOURCES.map(s => ({ key: s.key, label: s.label, tier: s.tier })), slots: SLOTS,
    counts: { past: past.length, big: past.filter(e => e.tier === 'big').length, small: past.filter(e => e.tier === 'small').length, coming45d: next.length }, failed, odd: odd.slice(-20),
    note: 'Release minutes of scheduled US reports. From Kalshi\'s own economic markets (close time rounded up to the quarter hour) and the BEA release file. Past events are never removed.',
    events: [...past, ...next] };
  fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
  console.log('news calendar:', past.length, 'past release moments (' + out.counts.big + ' big,', out.counts.small + ' small) from', out.from, '|', next.length, 'coming | failed:', failed.join(', ') || 'none', '| odd:', odd.length);
}
