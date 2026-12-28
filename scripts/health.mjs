// ROBOT CHECK (target T4, Dec 27): is every robot still doing its job? Runs by itself at the end of the News robot (about every hour) and
// the Sports robot. Reads only 'updated' times and a few status words; changes nothing but its own two files:
//   data/health.json      what the app shows ("All 7 robots are running" / what is late, in plain words)
//   data/health_log.json  every problem with its start and end (kept by the robot, never rewritten)
// Server files are read fresh from GitHub (the checkout can be 30 minutes old at the end of a long run). No key, no account, read only.
import fs from 'node:fs';
import { PARTS, judge, headline, logUpdate, weekCount, stamp, CHECK_OLD_MIN } from './health_lib.mjs';
const now = Date.now(), RAW = 'https://raw.githubusercontent.com/salimsherzad/edge/';
const readJSON = (p, d) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return d; } };
const timeOf = j => j ? stamp(j.updated) : null;
async function remote(branch, path) { for (let i = 0; i < 2; i++) { try { const r = await fetch(RAW + branch + '/' + path + '?t=' + now + i, { signal: AbortSignal.timeout(20000), headers: { 'cache-control': 'no-cache' } }); if (r.status === 404) return { missing: true }; if (!r.ok) throw new Error('HTTP ' + r.status); return { j: await r.json() }; } catch (e) { if (i) return { err: e.message }; } } }

const f = { now, t: {}, miss: {} }, J = {};
for (const p of PARTS) {
  if (p.src === 'disk') { J[p.id] = readJSON(p.path, null); f.t[p.id] = timeOf(J[p.id]); continue; }
  const r = await remote(p.src, p.path);
  if (r.err) { // could not reach GitHub: for a main-branch file fall back to the checkout, else say "could not read" (never a guess)
    const d = p.src === 'main' ? readJSON(p.path, null) : null, t = timeOf(d); if (t != null && (now - t) / 60000 <= p.limit(now)) f.t[p.id] = t; else f.miss[p.id] = 'could not read'; console.log('health:', p.path, 'on', p.src, 'not readable:', r.err); continue; }
  f.t[p.id] = r.missing ? null : timeOf(r.j);
}
const led = readJSON('data/sports/prob_ledger.json', {});
f.sports = { h2hDate: (J['data/sports/h2h.json'] || {}).date || null, probDate: (J['data/sports/prob.json'] || {}).date || null, openDays: Object.keys(led.days || {}).filter(d => /^\d{4}-\d\d-\d\d$/.test(d)).sort() };
const W = J.watch || {}; f.watch = {}; for (const k of ['stocks', 'ipos', 'coins', 'tokens']) if (W[k]) f.watch[k] = { stale: !!W[k].stale, at: W[k].at || null };
const C = J.connect; f.connect = C ? Object.fromEntries(['kalshi', 'kalshiDemo', 'coinbase'].map(k => [k, C[k] && typeof C[k].status === 'string' ? C[k].status : null])) : null; // status words only, never a balance or a key
try { const m = fs.readFileSync('data/team.md', 'utf8').match(/^### (\d{4}-\d\d-\d\d) · Vision ·/m); f.visionLast = m ? m[1] : null; } catch (e) { }

const rows = judge(f), head = headline(rows), log = logUpdate(readJSON('data/health_log.json', null), rows, now);
const out = { updated: new Date(now).toISOString(), ok: head.ok, words: head.words, oldAfterMin: CHECK_OLD_MIN,
  note: 'Made by scripts/health.mjs at the end of the News robot and the Sports robot. Late = a file older than its limit (limits from the real run history, research/health/README.md).',
  rows: rows.map(r => ({ id: r.id, name: r.name, what: r.what, state: r.state, ageMin: r.ageMin, late: r.late.map(p => p.words), fix: r.state === 'late' ? r.fix : undefined, unknown: r.unknown.length ? r.unknown : undefined })),
  open: Object.values(log.open).map(o => ({ name: o.name, words: o.words, from: o.from })).sort((a, b) => a.from < b.from ? 1 : -1),
  last: log.closed.slice(0, 8).map(c => ({ name: c.name, words: c.words, from: c.from, to: c.to, min: c.min })), week: weekCount(log, now) };
fs.writeFileSync('data/health.json', JSON.stringify(out, null, 1));
fs.writeFileSync('data/health_log.json', JSON.stringify({ updated: out.updated, started: (readJSON('data/health_log.json', {}) || {}).started || out.updated, ...log }, null, 1));
console.log('health:', head.words); for (const r of rows) for (const p of r.late) console.log('  LATE', r.name, '-', p.words);
