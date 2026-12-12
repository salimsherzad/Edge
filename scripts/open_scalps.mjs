// SESSION-OPEN SCALPS: the live practice stream (Dec 12, Salim: "trade the Asia, London and New York opens, weekdays").
// Its OWN fake $500 (data/open_scalps.json), separate from the robot and the lab, so the robot's go-live record stays clean.
//  - FAKE MONEY ONLY. Nothing here places an order anywhere. It never touches data/robot.json.
//  - Rules: scripts/open_scalps_lib.mjs, the exact code the 6-month test runs (research/sessions/open_scalps_test.mjs).
//  - Which rule each open trades comes from data/open_scalps_test.json ("live" pick). The nightly Learning robot re-runs the
//    test with the newest days and re-picks every 30 days from PAST trades only, so the stream improves by itself.
//  - Every trade is decided from closed Coinbase 5-minute candles ($30 per BTC cost, same-candle stop+target = stop), so
//    replaying the same candles gives the same record. Size: a stop-out loses 2% of the balance including costs, max 1 BTC.
//  - The rules of an open are frozen when the stream first sees that open; a re-pick only changes later opens.
// The always-on server runs this every loop; it does real work at most every 5 minutes. Run by hand: FORCE=1 node scripts/open_scalps.mjs
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { readJSON, writeJSON, candles, getJSON } from './lib.mjs';
import { opensFor, tradeAt, parseKey, cfgText, COST, BAR, SESSION_NAME } from './open_scalps_lib.mjs';
const FILE = process.env.OPEN_FILE || 'data/open_scalps.json', START = 500, RISK = 0.02, KEEP = 150;
const r2 = x => Math.round(x * 100) / 100;

// One pass over the candles. Pure: (state, closed 5-min candles, now in seconds, live pick) -> true when something changed.
export function step(S, c5, now, rules) { let changed = false; const ix = new Map(c5.map((b, i) => [b.t, i])), last = c5.at(-1);
  S.opens = S.opens || {}; S.trades = S.trades || []; S.tot = S.tot || { n: 0, w: 0, usd: 0, R: 0, by: {} }; S.balance = S.balance == null ? START : S.balance;
  // 1. new opens (never older than the stream's start, and only ones the candles fully cover): freeze today's rules for them
  for (let day = Math.floor((now - 2 * 86400) / 86400) * 86400; day <= now; day += 86400) for (const { s, T } of opensFor(day)) {
    if (T > now || T < S.startedT || S.opens[T] || T <= (S.doneT || 0)) continue; if (ix.get(T) == null) continue;
    S.opens[T] = { s, T, rules: (rules || []).filter(r => r.s === s).map(r => ({ key: r.key, qualified: !!r.qualified, state: 'watching' })) }; changed = true; }
  // 2. every rule of every open that is not finished yet
  const open = [];
  for (const o of Object.values(S.opens).sort((a, b) => a.T - b.T)) { for (const r of o.rules) { if (r.state === 'done') continue; const c = parseKey(r.key), tr = tradeAt(c5, ix, o.T, c);
      if (tr && tr.wait) { if (now > o.T + 8 * 3600) { r.state = 'done'; r.note = 'no candles'; changed = true; } continue; } // still waiting for candles to close
      if (!tr) { r.state = 'done'; r.note = 'no trade'; changed = true; continue; }
      const risk = Math.abs(tr.e - tr.stop), base = r.bal == null ? (r.bal = S.balance) : r.bal, qty = Math.min(1, RISK * base / (risk + COST)); // size fixed at entry
      if (tr.x == null) { if (r.state !== 'open') { r.state = 'open'; changed = true; } open.push({ T: o.T, s: o.s, open: SESSION_NAME[o.s], key: r.key, d: tr.d, t: tr.t, e: r2(tr.e), stop: r2(tr.stop), tp: r2(tr.tp), qty: +qty.toFixed(5), now: r2(qty * ((last.c - tr.e) * tr.d - COST)), endT: o.T + c.hold * 3600 }); continue; }
      const usd = r2(qty * tr.pnl); S.balance = r2(S.balance + usd); r.state = 'done'; r.note = tr.why; changed = true;
      { const add = a => { a.n++; a.w += usd > 0 ? 1 : 0; a.usd = r2(a.usd + usd); a.R = +(a.R + tr.R).toFixed(3); }; add(S.tot); add(S.tot.by[o.s] = S.tot.by[o.s] || { n: 0, w: 0, usd: 0, R: 0 }); }
      S.trades.push({ T: o.T, s: o.s, key: r.key, qualified: r.qualified, d: tr.d, t: tr.t, exitT: tr.exitT, e: r2(tr.e), x: r2(tr.x), stop: r2(tr.stop), tp: r2(tr.tp), why: tr.why, perBtc: r2(tr.pnl), R: +tr.R.toFixed(3), qty: +qty.toFixed(5), usd, bal: S.balance }); }
    if (o.rules.every(r => r.state === 'done') && now > o.T + 3600) { S.doneT = Math.max(S.doneT || 0, o.T); delete S.opens[o.T]; changed = true; } }
  S.open = open;
  if (S.trades.length > KEEP) S.trades = S.trades.slice(-KEEP); // the all-time totals (S.tot) are counted when a trade closes, so trimming loses nothing
  const days = new Set(S.trades.map(x => new Date(x.T * 1000).toISOString().slice(0, 10)));
  S.summary = { n: S.tot.n, won: S.tot.w, winRate: S.tot.n ? +(S.tot.w / S.tot.n).toFixed(3) : null, usd: r2(S.balance - START), avgR: S.tot.n ? +(S.tot.R / S.tot.n).toFixed(3) : null, byOpen: S.tot.by, daysShown: days.size };
  return changed; }

// Next opens (for the app: "next: London open 3:00 AM").
export function nextOpens(now) { const out = []; for (let day = Math.floor(now / 86400) * 86400; out.length < 3 && day < now + 5 * 86400; day += 86400) for (const o of opensFor(day)) if (o.T > now && out.length < 3) out.push(o); return out; }

async function main() { const now = Math.floor(Date.now() / 1000); const S = readJSON(FILE, null) || { started: new Date().toISOString(), startedT: now, start: START, balance: START };
  const stamp = path.join(os.tmpdir(), 'edge_open_scalps.stamp'); // server loop is every 30 s; candles close every 5 min, so work at most every 4.5 min
  try { if (process.env.FORCE !== '1' && Date.now() - fs.statSync(stamp).mtimeMs < 4.5 * 60e3) return; } catch (e) { } try { fs.writeFileSync(stamp, ''); } catch (e) { }
  // The pick: newest copy from the repo (the nightly workflow writes it), at most once an hour; else the copy on disk.
  let test = readJSON('data/open_scalps_test.json', null);
  if (!S.pickSeen || Date.now() - S.pickSeen > 3600e3) { try { const j = await getJSON('https://raw.githubusercontent.com/' + (process.env.GITHUB_REPO || 'salimsherzad/edge') + '/main/data/open_scalps_test.json?t=' + now, 1); if (j && j.live && (!test || !test.live || j.live.pickedAt >= test.live.pickedAt)) { test = j; writeJSON('data/open_scalps_test.json', j); } } catch (e) { } S.pickSeen = Date.now(); }
  const live = test && test.live; if (!live || !Array.isArray(live.rules)) { console.log('open scalps: no pick yet (run research/sessions/open_scalps_test.mjs)'); return; }
  const c5 = (await candles('BTC', BAR, 600)).filter(b => b.t + BAR <= now).map(b => ({ t: b.t, o: b.o, h: b.h, l: b.l, c: b.c })); if (c5.length < 200) throw new Error('too few candles');
  const before = S.trades ? S.trades.length : 0, nOpen = (S.open || []).length, changed = step(S, c5, now, live.rules);
  S.price = c5.at(-1).c; S.pick = { date: live.pickedDate, rules: live.rules.map(r => ({ s: r.s, open: r.open, text: r.text || cfgText(parseKey(r.key)), qualified: r.qualified, past: r.past })) };
  S.test = { verdict: test.verdict, passed: !!test.passed, judged: test.judged, stream: test.walk && test.walk.stream, data: test.data, updated: test.updated };
  S.next = nextOpens(now).map(o => ({ s: o.s, open: SESSION_NAME[o.s], T: o.T }));
  S.note = 'Practice money only. Session-open scalps on Bitcoin: its own fake $500, 2% risk a trade, $30 per BTC cost. Rules are re-picked every 30 days from past trades only.';
  // Write on a change, else at most every 15 minutes (the server saves changed files to GitHub; this keeps the repo quiet).
  if (changed || !S.updated || Date.now() - Date.parse(S.updated) > 15 * 60e3 || process.env.FORCE === '1') { S.updated = new Date().toISOString(); writeJSON(FILE, S); }
  if (S.trades.length > before || (S.open || []).length !== nOpen) { const t = S.trades.at(-1); console.log(S.open.length > nOpen ? `open scalps: opened ${S.open.at(-1).d > 0 ? 'LONG' : 'SHORT'} at ${S.open.at(-1).e} (${S.open.at(-1).open})` : `open scalps: closed ${t.d > 0 ? 'LONG' : 'SHORT'} ${t.why} ${t.usd >= 0 ? '+' : ''}$${t.usd}, balance $${S.balance}`); }
}
if (import.meta.url === 'file://' + process.argv[1]) main().catch(e => { console.error('open scalps failed:', e.message); process.exit(1); });
