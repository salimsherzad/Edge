// Spot-flow test: does Kalshi's 15-minute Bitcoin price already know which side is buying harder on the big exchange?
// Rules, signals and the bar: scripts/spot_flow_lib.mjs (all fixed Dec 30 2026 before the first result). PAPER only, read only.
//  PAST=1 DIR=research/kalshi_lead/data node research/spot_flow/test.mjs   -> the past test (12 days, 288 windows); written ONCE:
//        the past block is frozen (a second PAST=1 run refuses to rewrite it without FORCE=1).
//  node research/spot_flow/fetch.mjs; node research/spot_flow/test.mjs      -> nightly: adds every complete new day (from FRESH_FROM) to the ledger.
// Out: data/spot_flow.json (app: Strategy lab box) + data/spot_flow_ledger.json (one record per new day, written once, never rewritten).
import fs from 'node:fs';
import { SIGS, MODES, PAST_DAYS, FRESH_FROM, BAR, STRIDE, QUEUE, parseBinance, fires, dayRecord, rowOf, passPast, freshOk, status, label, fin, merge, acc, keyOf } from '../../scripts/spot_flow_lib.mjs';
const PAST = process.env.PAST === '1', DIR = process.env.DIR || new URL('./data', import.meta.url).pathname, OUT = new URL('../../data/spot_flow.json', import.meta.url), LED = new URL('../../data/spot_flow_ledger.json', import.meta.url);
const dayAdd = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10), BN = {};
const bn = d => { if (BN[d] !== undefined) return BN[d]; const f = `${DIR}/bn/BTCUSDT-1s-${d}.csv`; return BN[d] = fs.existsSync(f) ? parseBinance(fs.readFileSync(f, 'utf8'), d) : null; };
// One day's windows (every 4th of the day, fixed by position) -> record, or null when a file is missing.
function day(d, mk) { const A = bn(dayAdd(d, -1)), B = bn(d); if (!A || !B || A.n < 80000 || B.n < 80000) return null; const days = { [A.day]: A, [B.day]: B }, wins = [];
  for (const m of mk) { const f = `${DIR}/ticks/tr/${m.t}.json`; if (!fs.existsSync(f)) return null; wins.push({ rows: JSON.parse(fs.readFileSync(f, 'utf8')), fires: fires(days, m.o), res: m.res }); }
  delete BN[dayAdd(d, -2)]; return dayRecord(wins); }
const old = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : null, led = fs.existsSync(LED) ? JSON.parse(fs.readFileSync(LED, 'utf8')) : { days: {} };
let past = old && old.past, pastRun = old && old.pastRun;
if (PAST) { if (past && process.env.FORCE !== '1') { console.error('the past block is frozen (written ' + pastRun + '); FORCE=1 to rewrite'); process.exit(1); }
  const all = JSON.parse(fs.readFileSync(`${DIR}/ticks/markets.json`, 'utf8')), list = [];
  for (const d of PAST_DAYS) { const mk = all.filter(m => new Date(m.o * 1000).toISOString().slice(0, 10) === d); const r = day(d, mk); if (!r || mk.length < 20) { console.error('past day not complete:', d, mk.length); process.exit(1); } list.push([d, r]); }
  const rows = []; for (const g of SIGS) for (const mode of MODES) { const r = rowOf(list, g.id, mode, 3); rows.push({ id: g.id, mode, ...r, pass: passPast(r) }); }
  const detail = []; for (const g of SIGS) for (const px of ['quiet', 'with', 'against']) { const a = acc(); for (const [, r] of list) merge(a, r.rows[keyOf(g.id, 'T', px)]); detail.push({ id: g.id, px, ...fin(a) }); }
  past = { days: PAST_DAYS, windows: list.reduce((s, [, r]) => s + r.wnd, 0), rows, detail }; pastRun = new Date().toISOString().slice(0, 10); }
if (!past) { console.error('no past block yet: run PAST=1 first'); process.exit(1); }
// New days: every complete fetched day from FRESH_FROM that is not in the ledger yet is added once.
if (!PAST) for (const f of fs.existsSync(`${DIR}/ticks`) ? fs.readdirSync(`${DIR}/ticks`).filter(x => /^markets_\d{4}-\d\d-\d\d\.json$/.test(x)).sort() : []) { const d = f.slice(8, 18); if (d < FRESH_FROM || led.days[d] || PAST_DAYS.includes(d)) continue;
  const r = day(d, JSON.parse(fs.readFileSync(`${DIR}/ticks/${f}`, 'utf8'))); if (r && r.wnd >= 15) { led.days[d] = r; console.log('added', d, r.wnd, 'windows'); } else console.error('day not complete, left for the next run:', d); }
const fl = Object.keys(led.days).sort().map(d => [d, led.days[d]]), c1 = v => (v >= 0 ? '+' : '') + (v * 100).toFixed(1) + 'c';
const rows = past.rows.map(p => { const fresh = rowOf(fl, p.id, p.mode, 2); return { id: p.id, mode: p.mode, label: label(p.id, p.mode), past: p, fresh, freshOk: freshOk(fresh), status: status(p, fresh) }; });
const passedPast = rows.filter(r => r.past.pass).map(r => r.id + '|' + r.mode), confirmed = rows.filter(r => r.status === 'confirmed').map(r => r.id + '|' + r.mode);
const bestT = rows.filter(r => r.mode === 'T').sort((a, b) => b.past.ev - a.past.ev), bestM = rows.filter(r => r.mode === 'M').sort((a, b) => b.past.ev - a.past.ev);
const rng = a => `${c1(a.at(-1).past.ev)} to ${c1(a[0].past.ev)}`;
const verdict = confirmed.length ? `CONFIRMED on new days: ${confirmed.join(', ')} (still paper; a team test comes before any robot change).`
  : passedPast.length ? `${passedPast.length} of ${rows.length} passed the past test (${passedPast.join(', ')}); now counted on new days only. Nothing is proven yet.`
    : `NO EDGE: 0 of ${rows.length} passed the past test. Paying the ask on the heavier side made ${rng(bestT)} a bet after the fee; an order waiting at the bid made ${rng(bestM)} a fill. Kalshi's price already knows the buying and selling pressure.`;
const out = { updated: new Date().toISOString(), mode: 'paper', pastRun, freshFrom: FRESH_FROM, stride: STRIDE, queue: QUEUE, bar: BAR, sigs: SIGS, verdict, passedPast, confirmed,
  past: { days: past.days, windows: past.windows, rows: past.rows, detail: past.detail },
  fresh: { days: fl.map(([d]) => d), windows: fl.reduce((s, [, r]) => s + r.wnd, 0) }, rows,
  source: 'Binance BTCUSDT 1-second candles (buyers who paid the ask vs sellers who hit the bid) + every public Kalshi trade of every 4th 15-minute Bitcoin window.',
  limits: 'Paper only. The flow is read on Binance (the live lab reads OKX; Binance is closed to US servers). Prices are what real takers paid, not our own fills; a waiting order is counted behind 7,000 contracts. About 24 windows a day.' };
fs.writeFileSync(OUT, JSON.stringify(out)); if (!PAST) fs.writeFileSync(LED, JSON.stringify(led));
console.log(verdict); for (const r of rows) console.log(r.label.padEnd(64), r.id.padEnd(7), r.mode, 'past n', String(r.past.n).padStart(5), 'wnd', r.past.wnd, 'won', r.past.won, 'at', r.past.price, c1(r.past.ev), 'ctl', c1(r.past.opp), 'blocks', r.past.parts.map(v => v == null ? '-' : c1(v)).join(' / '), 't', r.past.t, r.past.fill != null ? 'fill ' + r.past.fill : '', r.past.pass ? 'PASS' : 'fail', '| new', r.fresh.n, c1(r.fresh.ev), r.status);
if (PAST) for (const d of past.detail) console.log('  detail', d.id, d.px.padEnd(7), 'n', d.n, c1(d.ev), 't', d.t);
