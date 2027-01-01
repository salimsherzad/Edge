// EVERY TEST IN ONE PLACE, the robot step (v13.74, Jan 1, Fable builder). Runs by itself at the end of the Sports robot and the News robot
// (about every hour), right before the robot check. It reads the verdict every paper test already wrote into its own file and writes:
//   data/tests.json      one list for the app: how many money tests are proven / running / failed, which are closest to a verdict
//   data/tests_log.json  every change of state (testing -> proven / failed) with its day, kept by the robot
// It judges nothing itself and changes no test, pick or bet. The server's live lab file is read fresh from GitHub (read only, no key);
// if that read fails the family is listed as "not read" instead of guessed.
import fs from 'node:fs';
import { FILES, build, logUpdate, recent } from './tests_board_lib.mjs';
const now = Date.now(), RAW = 'https://raw.githubusercontent.com/salimsherzad/edge/';
const readJSON = (p, d) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return d; } };
async function remote(branch, path) { for (let i = 0; i < 2; i++) { try { const r = await fetch(RAW + branch + '/' + path + '?t=' + now + i, { signal: AbortSignal.timeout(20000), headers: { 'cache-control': 'no-cache' } }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } catch (e) { if (i) { console.log('tests board:', path, 'on', branch, 'not readable:', e.message); return null; } } } }

const J = {};
for (const f of FILES) J[f] = f.startsWith('live:') ? await remote('live', 'data/' + f.slice(5)) : readJSON('data/' + f, null);
const out = build(J, now, readJSON('data/tests.json', null)), old = readJSON('data/tests_log.json', null), log = logUpdate(old, out, now);
out.changes = recent(log, now, 7).slice(0, 12);
out.note = 'Made by scripts/tests_board.mjs at the end of the Sports and News robots. It only repeats the verdict each test wrote itself. Money test = a paper bet at a real price after fees. Forecast test = is a chance more exact, no price involved. Paper only.';
fs.writeFileSync('data/tests.json', JSON.stringify(out, null, 1));
fs.writeFileSync('data/tests_log.json', JSON.stringify({ updated: out.updated, started: (old && old.started) || out.updated, ...log }, null, 1));
console.log('tests board:', out.words); if (out.unread.length) console.log('  not read:', out.unread.join(' | ')); for (const c of out.changes) console.log('  CHANGE', c.at.slice(0, 10), c.label, c.from, '->', c.to);
