// DEMO ACCOUNT AUDIT - runner (v13.16, Dec 24). The rules and the reason: scripts/demo_audit_lib.mjs.
// The always-on server runs this every loop (server/run.mjs); it works once per 15-minute window, in the quiet minutes 8-14 (BRK bets early in
// the window, the combos at minutes 4-7, the window before is paid out), so every number is read at one calm moment.
// It only READS the Kalshi DEMO account (3 kinds of GET: fills, settlements, balance): no order, no change. DEMO host only (combo15_demo.mjs).
// Output: data/demo_audit.json (app: Trade tab > BRK demo > "Where the demo money is"). Without the demo keys it does nothing.
// Run by hand: FORCE=1 node scripts/demo_audit.mjs
import { readJSON, writeJSON } from './lib.mjs';
import { demoGet, haveKeys } from './combo15_demo.mjs';
import { audit, booksAdopt, booksBrk, booksCombo, remember } from './demo_audit_lib.mjs';
setTimeout(() => { console.log('demo audit: stopped after 60 s (slow answers); next loop continues'); process.exit(0); }, 60e3).unref();
const FILE = process.env.DEMO_AUDIT_FILE || 'data/demo_audit.json', now = Date.now(), mm = (now % 900e3) / 60e3;
const old = readJSON(FILE, null) || {}, age = old.updated ? now - Date.parse(old.updated) : Infinity;
if (!haveKeys()) process.exit(0);
if (!process.env.FORCE && !(mm >= 8 && mm < 14 && age > 10 * 60e3) && !(age > 40 * 60e3)) process.exit(0);
const R = readJSON('data/robot.json', null) || {}, D = R.brkDemo;
if (!D || D.start == null || !D.since) process.exit(0); // no demo test running
// every page of one of Kalshi's lists (at most 8 pages of 500); null = could not read
async function list(path, key) { const out = []; let cursor = '';
  for (let p = 0; p < 8; p++) { const x = await demoGet(`${path}?limit=500&min_ts=${Math.floor(D.since / 1000) - 60}${cursor ? '&cursor=' + encodeURIComponent(cursor) : ''}`);
    if (!x.ok) return { err: x.status + ' ' + JSON.stringify(x.j && (x.j.error || x.j)).slice(0, 120) };
    const a = x.j[key] || []; out.push(...a); cursor = x.j.cursor || ''; if (!cursor || !a.length) break; }
  return { rows: out }; }
const save = o => { writeJSON(FILE, o); };
try {
  const f = await list('/portfolio/fills', 'fills'), s = f.err ? null : await list('/portfolio/settlements', 'settlements'), b = f.err || s.err ? null : await demoGet('/portfolio/balance');
  const err = f.err ? 'fills not read: ' + f.err : s.err ? 'settlements not read: ' + s.err : !b.ok ? 'balance not read: ' + b.status : null;
  if (err) { save({ ...old, err, errAt: new Date(now).toISOString() }); console.log('demo audit:', err); process.exit(0); }
  const lab = (R.kalshi && R.kalshi.lab) || {}, bets = (lab.open || []).concat(lab.closed || []);
  const mem = remember(old.mem, booksBrk(bets, D.since), booksCombo((readJSON('data/combo15.json', null) || {}).windows), D.since);
  mem.brk = booksAdopt(mem.brk, D.adopt); // v13.20: markets the robot took into its books from this audit's own list (robot.json brkDemo.adopt)
  const A = audit({ fills: f.rows, settlements: s.rows, balance: (+b.j.balance || 0) / 100, start: D.start, since: D.since, brk: mem.brk, combo: mem.combo, now });
  save({ ...A, note: 'Kalshi demo account, read only. kalshi = money by Kalshi\'s own fill + settlement records; books = what the robot wrote; diff = kalshi - books; ownGap = balance - (start + everything Kalshi lists): not 0 means money moved that is no bet (a top-up, a transfer).', mem });
  console.log(`demo audit: ${A.fills} fills, ${A.settled} markets settled, set to Kalshi's numbers ${A.fixed.n} ($${A.fixed.usd}), price / fee only ${A.counts.price}, differ ${A.counts.differ} + not in books ${A.counts.unknown} + not on Kalshi ${A.counts.missing} = $${A.diff.total}, own gap $${A.ownGap}`);
} catch (e) { save({ ...old, err: 'error: ' + String(e && e.message || e).slice(0, 140), errAt: new Date(now).toISOString() }); console.log('demo audit error', String(e && e.message || e).slice(0, 140)); }
