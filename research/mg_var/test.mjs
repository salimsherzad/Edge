// Leader-gap order test: three ways to run the lead lab's one live lead (MG), on real past trades. Rules, rows and the bar:
// scripts/mg_var_lib.mjs (all fixed Dec 31 2026 before the first result). PAPER only, read only.
//  PAST=1 node research/mg_var/fetch.mjs; PAST=1 node research/mg_var/test.mjs  -> the past test (Dec 19-30, every window); written ONCE:
//        the past block is frozen (a second PAST=1 run refuses to rewrite it without FORCE=1).
//  node research/mg_var/fetch.mjs; node research/mg_var/test.mjs                -> by hand: adds every complete new day (from FRESH_FROM) to the ledger (not in the nightly job).
// Out: data/mg_var.json (app: Strategy lab box) + data/mg_var_ledger.json (one record per new day, written once, never rewritten).
import fs from 'node:fs';
import { VARS, PAIRED, PAST_DAYS, FRESH_FROM, BAR, QUEUE, fires, dayRecord, rowOf, diffOf, passPast, freshOk, status } from '../../scripts/mg_var_lib.mjs';
import { DIR, prices, secOfDay } from './load.mjs';
const PAST = process.env.PAST === '1', OUT = new URL('../../data/mg_var.json', import.meta.url), LED = new URL('../../data/mg_var_ledger.json', import.meta.url);
// One day's windows -> record, or null when a file is missing.
function day(d) { const mf = `${DIR}/ticks/markets_${d}.json`, P = prices(d); if (!P || !fs.existsSync(mf)) return null; const wins = [];
  for (const m of JSON.parse(fs.readFileSync(mf, 'utf8'))) { const f = `${DIR}/ticks/tr/${m.t}.json`; if (!fs.existsSync(f)) return null; const o = secOfDay(m.o, d); wins.push({ rows: JSON.parse(fs.readFileSync(f, 'utf8')), f: fires(P.lead, P.cb, o), res: m.res, o }); }
  if (wins.length < 80) return null; const r = dayRecord(wins, P.lead); r.moments = wins.reduce((s, w) => s + (w.f[3] || []).length, 0); return r; }
const old = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : null, led = fs.existsSync(LED) ? JSON.parse(fs.readFileSync(LED, 'utf8')) : { days: {} };
let past = old && old.past, pastRun = old && old.pastRun;
const table = (list, parts) => VARS.map(v => { const r = rowOf(list, v.id, 'M', parts); return { id: v.id, ...r, vsMG: PAIRED.includes(v.id) ? diffOf(list, v.id) : null }; });
if (PAST) { if (past && process.env.FORCE !== '1') { console.error('the past block is frozen (written ' + pastRun + '); FORCE=1 to rewrite'); process.exit(1); }
  const list = []; for (const d of PAST_DAYS) { const r = day(d); if (!r) { console.error('past day not complete:', d); process.exit(1); } list.push([d, r]); }
  past = { days: PAST_DAYS, windows: list.reduce((s, [, r]) => s + r.wnd, 0), moments: list.reduce((s, [, r]) => s + r.moments, 0), rows: table(list, 3).map(r => ({ ...r, pass: passPast(r) })),
    byDay: list.map(([d, r]) => { const x = rowOf([[d, r]], 'MG', 'M', 1); return { d, n: x.n, ev: x.ev, opp: x.opp }; }) };
  // The live lab's own record on the same days (LIVE=<a copy of data/lead_lab.json from the 'live' branch>): real order book, real queue. Shown next to the replay as the honesty check of this method.
  if (process.env.LIVE && fs.existsSync(process.env.LIVE)) { const ms = JSON.parse(fs.readFileSync(process.env.LIVE, 'utf8')).mstats || {}, sum = id => { const T = { o: 0, n: 0, pnl: 0, wn: 0, days: 0 }; for (const d of PAST_DAYS) { const r = (ms[id] || {})[d]; if (!r) continue; T.o += r.o || 0; T.n += r.n || 0; T.pnl += r.pnl || 0; T.wn += r.wn || 0; T.days++; } return { orders: T.o, fills: T.n, wnd: T.wn, days: T.days, ev: T.n ? +(T.pnl / T.n).toFixed(4) : 0 }; };
    past.live = { MG: sum('MG'), MGx: sum('MGx') }; }
  pastRun = new Date().toISOString().slice(0, 10); }
if (!past) { console.error('no past block yet: run PAST=1 first'); process.exit(1); }
// New days: every complete fetched day from FRESH_FROM that is not in the ledger yet is added once.
if (!PAST) for (const f of fs.existsSync(`${DIR}/ticks`) ? fs.readdirSync(`${DIR}/ticks`).filter(x => /^markets_\d{4}-\d\d-\d\d\.json$/.test(x)).sort() : []) { const d = f.slice(8, 18); if (d < FRESH_FROM || led.days[d] || PAST_DAYS.includes(d)) continue;
  const r = day(d); if (r) { led.days[d] = r; console.log('added', d, r.wnd, 'windows'); } else console.error('day not complete, left for the next run:', d); }
const fl = Object.keys(led.days).sort().map(d => [d, led.days[d]]), c1 = v => (v >= 0 ? '+' : '') + (v * 100).toFixed(1) + 'c', ft = table(fl, 2);
const rows = past.rows.map(p => { const v = VARS.find(x => x.id === p.id), fresh = ft.find(x => x.id === p.id); return { id: p.id, label: v.label, past: p, fresh, freshOk: freshOk(fresh), status: status(p, fresh) }; });
const passedPast = rows.filter(r => r.past.pass).map(r => r.id), confirmed = rows.filter(r => r.status === 'confirmed').map(r => r.id), mg = rows.find(r => r.id === 'MG').past;
const others = rows.filter(r => r.id !== 'MG').map(r => `${r.label.toLowerCase()} ${c1(r.past.ev)}`).join(', ');
const verdict = confirmed.length ? `CONFIRMED on new days: ${confirmed.join(', ')} (still paper; a team test comes before any robot change).`
  : passedPast.length ? `${passedPast.length} of ${rows.length} passed the past test (${passedPast.join(', ')}); now counted on new days only. Nothing is proven yet.`
    : `NO EDGE: 0 of ${rows.length} passed the past test. The live rule, replayed on past trades, made ${c1(mg.ev)} a fill on these days (the other side ${c1(mg.opp)}); ${others}. The replay left ${mg.posted} orders where the live test left ${past.live ? past.live.MG.orders : "many more"}, so it does not settle whether the live result is real.`;
const out = { updated: new Date().toISOString(), mode: 'paper', pastRun, freshFrom: FRESH_FROM, queue: QUEUE, bar: BAR, vars: VARS, verdict, passedPast, confirmed, past,
  fresh: { days: fl.map(([d]) => d), windows: fl.reduce((s, [, r]) => s + r.wnd, 0) }, rows,
  source: 'OKX BTC-USDT 1-second prices (the leader, as in the live lab) + the last Coinbase BTC-USD trade of every second + every public Kalshi trade around each gap moment of every 15-minute Bitcoin window.',
  limits: 'Paper only. An order is counted behind 7,000 contracts and only when real trades would have filled it; the bid is read from the last 3 seconds of trades, not from the order book (Kalshi keeps no old books).' };
fs.writeFileSync(OUT, JSON.stringify(out)); if (!PAST) fs.writeFileSync(LED, JSON.stringify(led));
console.log(verdict); for (const r of rows) console.log(r.label.padEnd(52), r.id.padEnd(4), 'past posted', String(r.past.posted).padStart(5), 'fills', String(r.past.n).padStart(5), 'wnd', r.past.wnd, 'won', r.past.won, 'at', r.past.price, c1(r.past.ev), 'ctl', c1(r.past.opp), 'blocks', r.past.parts.map(v => v == null ? '-' : c1(v)).join(' / '), 't', r.past.t, 'fill', r.past.fill, r.past.vsMG ? `vsMG/order ${c1(r.past.vsMG.perOrder)} t ${r.past.vsMG.t}` : '', r.past.pass ? 'PASS' : 'fail', '| new', r.fresh.n, c1(r.fresh.ev), r.status);
if (PAST) console.log(past.byDay.map(x => `${x.d.slice(5)} ${x.n} ${c1(x.ev)}`).join(' | '));
if (PAST && past.live) console.log('live lab, same days: MG', JSON.stringify(past.live.MG), 'MGx', JSON.stringify(past.live.MGx));
