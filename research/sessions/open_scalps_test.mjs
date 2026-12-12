// SESSION-OPEN SCALPS: the honest test (Dec 12, Salim's request via the team board).
// Data: Coinbase BTC-USD 5-minute candles (free, no key). Rules: scripts/open_scalps_lib.mjs (the same file the live stream runs).
// Cost $30 per BTC per round trip; same-candle stop and target = STOP.
//
// What it does:
//  1. Runs every rule version (408 = 136 rules x 3 opens) on every weekday open in the data.
//  2. WALK-FORWARD: every 30 days it picks, per open, the best rule using ONLY trades that finished before that day
//     (25+ trades, profit after costs in both halves of the past), then trades the pick for the next 30 days.
//     Only those "next 30 days" trades are counted. Nothing is ever judged on the data it was picked on.
//  3. Control: the same trades (same side, stop, target, time limit) started at random weekday times.
//  4. Writes data/open_scalps_test.json: the result plus the pick the live practice stream uses (re-picked every 30 days).
// Run: DAYS=200 node research/fetch_data5.mjs && node research/sessions/open_scalps_test.mjs
//      (FETCH=1 fetches the candles itself, used by the nightly workflow)
import fs from 'fs';
import { allTrades, pick, stat, sim, grid, cfgKey, parseKey, cfgText, BAR, SESSION_NAME } from '../../scripts/open_scalps_lib.mjs';
const ROOT = new URL('../../', import.meta.url), OUT = new URL('data/open_scalps_test.json', ROOT);
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function fetch5(days) { const end = Math.floor(Date.now() / 1000 / BAR) * BAR, start = end - days * 86400, out = new Map();
  for (let s = start; s < end; s += 300 * BAR) { const e = Math.min(end, s + 300 * BAR); let ok = false;
    for (let k = 0; k < 5 && !ok; k++) { try { const r = await fetch(`https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=${BAR}&start=${new Date(s * 1000).toISOString()}&end=${new Date(e * 1000).toISOString()}`, { headers: { 'user-agent': 'edge-open-scalps' } }); const j = await r.json(); if (!Array.isArray(j)) throw new Error('bad reply'); for (const [t, l, h, o, c] of j) out.set(t, { t, o, h, l, c }); ok = true; } catch (x) { await sleep(1500 * (k + 1)); } }
    if (!ok) throw new Error('Coinbase candles failed at ' + new Date(s * 1000).toISOString()); await sleep(130); }
  return [...out.values()].sort((a, b) => a.t - b.t).filter(b => b.t + BAR <= Date.now() / 1000); }
const c5 = process.env.FETCH === '1' ? await fetch5(+(process.env.DAYS || 200)) : JSON.parse(fs.readFileSync(new URL('../data5.json', import.meta.url))).c5;
const T0 = c5[0].t, T1 = c5.at(-1).t + BAR, days = (T1 - T0) / 86400, r2 = x => Math.round(x * 100) / 100, r3 = x => Math.round(x * 1000) / 1000;
if (days < 150) throw new Error('need 150+ days of candles, have ' + Math.round(days));
const A = allTrades(c5, T0, T1), SESS = ['asia', 'london', 'ny'];
const iso = t => new Date(t * 1000).toISOString().slice(0, 10);
console.log(`candles ${c5.length}, ${iso(T0)} to ${iso(T1)} (${Math.round(days)} days), rules ${grid().length} x 3 opens`);

// ---- 1. every version on all the data (in-sample; this table is NOT the result, it only shows how much luck to expect) ----
const third = t => Math.min(2, Math.floor((t - T0) / ((T1 - T0) / 3)));
let nV = 0, pos = 0, all3 = 0; const best = [];
for (const s of SESS) for (const [k, xs] of A[s]) { if (xs.length < 40) continue; nV++; const st = stat(xs), th = [0, 1, 2].map(i => stat(xs.filter(x => third(x.T) === i)).usd); if (st.usd > 0) pos++; if (th.every(v => v > 0)) { all3++; best.push({ s, k, st, th }); } }
best.sort((a, b) => b.st.t - a.st.t);
console.log(`\nIN-SAMPLE (all data, for scale only): ${nV} versions with 40+ trades; ${pos} above zero after costs; ${all3} above zero in all three thirds (pure luck would give about ${Math.round(nV / 8)}).`);
for (const b of best.slice(0, 8)) console.log(`  ${b.s.padEnd(6)} n ${String(b.st.n).padStart(3)} won ${Math.round(b.st.win * 100)}% ${b.st.usd >= 0 ? '+' : ''}$${Math.round(b.st.usd)}/BTC a trade (${r2(b.st.R)}R, t ${r2(b.st.t)}) thirds ${b.th.map(v => Math.round(v)).join(' / ')}  ${b.k}`);

// ---- 2. walk-forward ----
const TRAIN = 90 * 86400, BLOCK = 30 * 86400; const blocks = []; for (let a = T0 + TRAIN; a < T1; a += BLOCK) blocks.push([a, Math.min(T1, a + BLOCK)]);
function walk(fallback, second) { const tr = [], picks = [];
  for (const [a, b] of blocks) for (const s of SESS) { let p = pick(A[s], a, fallback); if (!second) p = p.slice(0, 1); picks.push({ from: iso(a), s, p });
    for (const q of p) for (const x of A[s].get(q.key)) if (x.T >= a && x.T < b) tr.push({ ...x, key: q.key, qualified: q.qualified }); }
  return { tr: tr.sort((x, y) => x.t - y.t), picks }; }
const money = xs => { let bal = 500, peak = 500, dd = 0; for (const x of xs) { bal *= 1 + 0.02 * x.R; peak = Math.max(peak, bal); dd = Math.max(dd, 1 - bal / peak); } return { end: r2(bal), drop: r3(dd) }; };
const wdays = (a, b) => { let n = 0; for (let d = Math.floor(a / 86400) * 86400; d < b; d += 86400) { const w = new Date(d * 1000).getUTCDay(); if (w && w < 6) n++; } return n; };
const oosDays = wdays(blocks[0][0], T1);
// control: same side / stop / target / time limit at random weekday times inside the judged period
let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const iA = c5.findIndex(b => b.t >= blocks[0][0]);
function control(xs, reps = 20) { const out = []; for (const x of xs) for (let r = 0; r < reps; r++) { let j, w; do { j = iA + Math.floor(rnd() * (c5.length - iA - 80)); w = new Date(c5[j].t * 1000).getUTCDay(); } while (!w || w === 6);
    const e = c5[j].c, risk = Math.abs(x.e - x.stop), tpd = Math.abs(x.tp - x.e), y = sim(c5, j, x.d, e, e - x.d * risk, e + x.d * tpd, c5[j].t + BAR + Math.max(BAR, x.T + parseKey(x.key).hold * 3600 - x.t), false); if (y.x != null) out.push(y); } return stat(out); }
const report = (name, xs) => { const st = stat(xs), bl = blocks.map(([a, b]) => stat(xs.filter(x => x.T >= a && x.T < b))), m = money(xs), c = control(xs);
  const by = Object.fromEntries(SESS.map(s => { const z = stat(xs.filter(x => x.s === s)); return [s, { n: z.n, win: r3(z.win), usd: Math.round(z.usd), R: r3(z.R) }]; }));
  console.log(`\n${name}: ${st.n} trades in ${oosDays} weekdays (${r2(st.n / oosDays)} a day), won ${Math.round(st.win * 100)}%, ${st.usd >= 0 ? '+' : ''}$${Math.round(st.usd)}/BTC a trade after costs (${r3(st.R)}R, t ${r2(st.t)})`);
  console.log(`  by 30-day block: ${bl.map(z => `${z.n} tr ${z.usd >= 0 ? '+' : ''}$${Math.round(z.usd)}`).join(' | ')}`);
  console.log(`  by open: ${SESS.map(s => `${s} ${by[s].n} tr ${by[s].usd >= 0 ? '+' : ''}$${by[s].usd}`).join(' | ')}`);
  console.log(`  $500 at 2% risk -> $${m.end} (worst drop ${Math.round(m.drop * 100)}%) | same trades at random times: $${Math.round(c.usd)}/BTC (${r3(c.R)}R)`);
  return { trades: st.n, perDay: r2(st.n / oosDays), win: r3(st.win), usd: Math.round(st.usd), R: r3(st.R), t: r2(st.t), blocks: bl.map(z => ({ n: z.n, usd: Math.round(z.usd), R: r3(z.R) })), byOpen: by, end500: m.end, drop: m.drop, randomUsd: Math.round(c.usd), randomR: r3(c.R) }; };
console.log(`\nWALK-FORWARD: first pick after ${TRAIN / 86400} days, re-picked every 30 days; judged ${iso(blocks[0][0])} to ${iso(T1)}`);
const strict = walk(false, true), stream = walk(true, true), one = walk(true, false);
const R = { strict: report('STRICT (trade only rules that qualified on the past)', strict.tr), stream: report('STREAM (same, but an open with no qualifying rule trades its least-bad rule)', stream.tr), one: report('ONE RULE PER OPEN (best rule only, least-bad if none qualifies)', one.tr) };
const qRate = stream.picks.filter(p => p.p[0] && p.p[0].qualified).length + ' of ' + stream.picks.length;
console.log(`\nopen-months where a rule qualified: ${qRate}`);
const posBlocks = z => z.blocks.filter(b => b.usd > 0).length;
const passed = R.stream.usd > 0 && posBlocks(R.stream) === R.stream.blocks.length && R.stream.usd > R.stream.randomUsd && R.stream.t >= 2;
const verdict = passed ? 'PASSED on unseen days' : R.stream.usd > 0 ? 'Slightly ahead on unseen days, NOT proven' : 'NO EDGE on unseen days (loses after costs)';
console.log('\nVERDICT:', verdict);

// ---- 3. the pick for the live practice stream (kept for 30 days, then re-picked, exactly like the walk-forward) ----
let prev = null; try { prev = JSON.parse(fs.readFileSync(OUT)); } catch (e) { }
const now = Math.floor(Date.now() / 1000); let live = prev && prev.live && now - prev.live.pickedAt < BLOCK ? prev.live : null;
if (!live) { live = { pickedAt: now, pickedDate: iso(now), rules: [] }; for (const s of SESS) for (const q of pick(A[s], T1, true)) live.rules.push({ s, open: SESSION_NAME[s], key: q.key, text: cfgText(parseKey(q.key)), qualified: q.qualified, past: q.past }); }
console.log('\nLIVE PICK (' + live.pickedDate + '):'); for (const r of live.rules) console.log(`  ${r.open}: ${r.qualified ? 'qualified' : 'least-bad'} | past ${r.past.n} tr, won ${Math.round(r.past.win * 100)}%, $${r.past.usd}/BTC | ${r.text}`);
const out = { updated: new Date().toISOString(), data: { from: iso(T0), to: iso(T1), days: Math.round(days), candles: c5.length }, versions: grid().length * 3,
  inSample: { with40: nV, aboveZero: pos, allThirds: all3, luckExpect: Math.round(nV / 8) }, judged: { from: iso(blocks[0][0]), to: iso(T1), weekdays: oosDays, blocks: blocks.length }, walk: R, qualifiedOpenMonths: qRate, passed, verdict,
  note: 'Walk-forward: every 30 days each open picks its rule from PAST trades only, then trades it for the next 30 days; only those next-30-day trades are counted. $30 per BTC cost included. Practice money only.', live };
if (process.env.NO_SAVE !== '1') fs.writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n');
