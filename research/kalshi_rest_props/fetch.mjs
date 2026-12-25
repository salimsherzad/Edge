// REST ON PLAYER LINES, data fetch (Dec 25, Fable builder, T2 / T7 "the only way these legs earn is CHEAPER legs").
// Reads Kalshi's PUBLIC data only (no key, nothing sent): every settled NBA player-line market Kalshi still lists with its events
// (points, rebounds, assists, threes, PRA) and its hourly bid / ask / trade candles for the last hours before tip-off.
// Output: data/sports/rest_props_days/DATE.json.gz, one small file per game day, written once (a day already on file is never asked
// again; a day whose games may still be running is left for the next night). Kalshi lists its events newest first, so a nightly run
// stops reading the list once it is 2 pages deep into days that are already on file ('all' as an argument reads the whole list).
// Run: node research/kalshi_rest_props/fetch.mjs     (in the Claude sandbox: NODE_USE_ENV_PROXY=1 node ...)
import fs from 'fs'; import zlib from 'zlib'; import { fileURLToPath } from 'url'; import path from 'path';
const DIR = path.dirname(fileURLToPath(import.meta.url)), DAYS = path.join(DIR, '..', '..', 'data', 'sports', 'rest_props_days');
const API = 'https://api.elections.kalshi.com/trade-api/v2', sl = ms => new Promise(r => setTimeout(r, ms));
export const SERIES = ['KXNBAPTS', 'KXNBAREB', 'KXNBAAST', 'KXNBA3PT', 'KXNBAPRA'];
export const LEAD_H = 6;            // the order moment: the full hour at or before (tip-off - 6 hours)
export const TIP_FROM_EXP_H = 3;    // Kalshi's expected_expiration_time = tip-off + 3 h (checked on 4,829 lines with ESPN tip times: all 3.0)
async function get(p, tries = 15) { for (let i = 0; i < tries; i++) { try { const r = await fetch(API + p); if (r.status === 200) return await r.json(); if (r.status !== 429 && r.status < 500) return { err: r.status }; } catch (e) { } await sl(300 + 250 * i); } return { err: 'gave up' }; }
const num = v => v == null || v === '' ? null : +v, H = 3600;
const MON = { JAN: '01', FEB: '02', MAR: '03', APR: '04', MAY: '05', JUN: '06', JUL: '07', AUG: '08', SEP: '09', OCT: '10', NOV: '11', DEC: '12' };
export const dateOf = ev => { const m = ev.match(/-(\d\d)([A-Z]{3})(\d\d)/); return m ? `20${m[1]}-${MON[m[2]]}-${m[3]}` : null; };
export const COLS = ['series', 'date', 'tip (unix s)', 'yes ask at order', 'yes bid at order', 'highest trade after', 'highest yes bid after', 'lowest trade after', 'lowest yes ask after', 'contracts traded after', 'yes ask at last pre-game hour', 'yes bid at last pre-game hour', 'settled value of YES (0..1)', 'player-line'];
// A game day counts as finished 12 hours after the END of its US date (UTC): before that some of its lines are still open, and the ones
// already settled are mostly early YES results, which would bias the day.
export const doneBefore = now => new Date(now - 36 * 3600e3).toISOString().slice(0, 10); // game dates <= this are finished
export function loadDays() { const rows = []; if (!fs.existsSync(DAYS)) return rows; for (const f of fs.readdirSync(DAYS).filter(f => /^\d{4}-\d\d-\d\d\.json\.gz$/.test(f)).sort()) { const d = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(DAYS, f)))); for (const r of Object.values(d.rows)) if (r) rows.push(r); } return rows; }
async function main() {
  fs.mkdirSync(DAYS, { recursive: true }); const have = new Set(fs.readdirSync(DAYS).map(f => f.slice(0, 10))), last = doneBefore(Date.now()), cache = { rows: {} };
  const ALL = process.argv.includes('all') || !have.size, newest = [...have].sort().pop() || '', oldLine = newest ? new Date(Date.parse(newest) - 3 * 86400e3).toISOString().slice(0, 10) : '';
  const todo = []; let seen = 0, live = 0, late = 0, noRes = 0;
  for (const s of SERIES) { let cur = '', pages = 0, oldPages = 0;
    do { const j = await get(`/events?series_ticker=${s}&status=settled&limit=100&with_nested_markets=true${cur ? '&cursor=' + cur : ''}`); if (j.err) { console.log(s, 'events error', j.err); break; }
      const ds = (j.events || []).map(e => dateOf(e.event_ticker)).filter(Boolean); if (ds.length && ds.every(d => d < oldLine)) oldPages++; else oldPages = 0;
      for (const e of j.events || []) { const d = dateOf(e.event_ticker); if (!d || have.has(d) || d > last) continue; for (const m of e.markets || []) { seen++;
        const exp = Date.parse(m.expected_expiration_time) / 1000, val = num(m.settlement_value_dollars); if (!exp || val == null) { noRes++; continue; }
        const tip = exp - TIP_FROM_EXP_H * H, t0 = Math.floor((tip - LEAD_H * H) / H) * H, open = Date.parse(m.open_time) / 1000;
        if (open > tip) { live++; continue; } if (open > t0 - H) { late++; continue; } // listed during the game / too late for a quote at the order moment
        todo.push({ t: m.ticker, s: SERIES.indexOf(s), d, tip, t0, val, name: m.yes_sub_title }); } }
      cur = j.cursor; pages++; await sl(120); } while (cur && pages < 400 && (ALL || oldPages < 2)); }
  console.log(`markets seen ${seen}, new to fetch ${todo.length} (listed during the game ${live}, listed too late ${late}, no result ${noRes})`);
  const groups = {}; for (const m of todo) (groups[m.t0 + '|' + m.tip] ||= []).push(m);
  let done = 0, bad = 0, t00 = Date.now();
  for (const g of Object.values(groups)) for (let i = 0; i < g.length; i += 100) { const part = g.slice(i, i + 100), { t0, tip } = part[0];
    const j = await get(`/markets/candlesticks?market_tickers=${part.map(m => m.t).join(',')}&start_ts=${t0 - H}&end_ts=${Math.floor(tip / H) * H}&period_interval=60`);
    if (j.err) { bad += part.length; console.log('candles error', j.err, part[0].t); continue; }
    const by = {}; for (const x of j.markets || []) by[x.market_ticker] = x.candlesticks || [];
    for (const m of part) { const cs = by[m.t] || [], q = cs.find(c => c.end_period_ts === m.t0), after = cs.filter(c => c.end_period_ts > m.t0 && c.end_period_ts <= m.tip);
      if (!q || !after.length) { cache.rows[m.t] = 0; continue; } // no quote at the order moment: remembered so it is not asked again
      let hiP = null, hiB = null, loP = null, loA = null, vol = 0;
      for (const c of after) { const ph = num(c.price && c.price.high_dollars), pl = num(c.price && c.price.low_dollars), bh = num(c.yes_bid && c.yes_bid.high_dollars), al = num(c.yes_ask && c.yes_ask.low_dollars);
        if (ph != null) hiP = hiP == null ? ph : Math.max(hiP, ph); if (pl != null) loP = loP == null ? pl : Math.min(loP, pl);
        if (bh != null) hiB = hiB == null ? bh : Math.max(hiB, bh); if (al != null) loA = loA == null ? al : Math.min(loA, al); vol += num(c.volume_fp) || 0; }
      const last = after[after.length - 1];
      cache.rows[m.t] = [m.s, m.d, m.tip, num(q.yes_ask.close_dollars), num(q.yes_bid.close_dollars), hiP, hiB, loP, loA, Math.round(vol), num(last.yes_ask.close_dollars), num(last.yes_bid.close_dollars), m.val, m.name]; }
    done += part.length; if (done % 5000 < 100) console.log(done, 'of', todo.length, Math.round((Date.now() - t00) / 1000) + ' s'); await sl(60); }
  if (bad) { console.log(`${bad} markets failed: nothing saved for their days, they are asked again next run`); }
  const failedDays = new Set(); // a day is written only when every one of its markets was answered
  for (const m of todo) if (!(m.t in cache.rows)) failedDays.add(m.d);
  const byDay = {}; for (const m of todo) if (!failedDays.has(m.d)) (byDay[m.d] ||= {})[m.t] = cache.rows[m.t];
  let n = 0; for (const [d, rows] of Object.entries(byDay)) { fs.writeFileSync(path.join(DAYS, d + '.json.gz'), zlib.gzipSync(JSON.stringify({ date: d, leadHours: LEAD_H, cols: COLS, rows }), { level: 9 })); n += Object.values(rows).filter(Boolean).length; }
  console.log(`saved ${Object.keys(byDay).length} new game days, ${n} markets with a quote; ${fs.readdirSync(DAYS).length} days on file`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
