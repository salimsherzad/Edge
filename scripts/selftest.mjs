// Self-test run before every push (by the daily upgrade job and by hand): node scripts/selftest.mjs
// Checks: engine loads and runs on synthetic markets, the app's script parses, robots parse, JSON data files parse.
import fs from 'node:fs'; import vm from 'node:vm'; import { createRequire } from 'node:module'; import { execFileSync } from 'node:child_process';
const require = createRequire(import.meta.url); const ok = []; const fail = [];
const t = (name, fn) => { try { fn(); ok.push(name); } catch (e) { fail.push(name + ': ' + e.message); } };
const E = require('../engine.js');
const gen = (n, step, start, vol, t0) => { let p = start; const o = []; for (let i = 0; i < n; i++) { const op = p; let h = op, l = op; for (let k = 0; k < 6; k++) { p += (Math.random() - 0.5) * vol; h = Math.max(h, p); l = Math.min(l, p); } o.push({ t: t0 + i * step, o: op, h, l, c: p, v: Math.random() * 20 + 1 }); } return o; };
const nowS = Math.floor(Date.now() / 60000) * 60;
t('engine runs on 200 random markets', () => { for (let r = 0; r < 200; r++) {
  const c1 = gen(400, 60, 60000, 25, nowS - 399 * 60), c5 = gen(150, 300, 60000, 60, nowS - 150 * 300), c15 = gen(120, 900, 60000, 110, nowS - 120 * 900), c60 = gen(250, 3600, 60000, 300, nowS - 250 * 3600), c6h = gen(120, 21600, 60000, 800, nowS - 120 * 21600);
  const R = E.reads({ c1, c5, c15, c60, eth5: c5, flow: null, ai: null, now: Date.now() }); const s = E.score(R.list); if (!isFinite(s)) throw new Error('score NaN');
  for (const H of [5, 15, 60]) { const f = E.windowFc(H, Date.now(), c1, s, 0.6, null); if (!isFinite(f.pUp)) throw new Error('pUp NaN'); }
  const su = E.setup({ c1, c5, c60, c6h, eth1: c1, btc15: c15, eth15: c15, sol15: c15, flowDir: 0, nowMs: Date.now() }); if (su && !['A+', 'A', 'B'].includes(su.grade)) throw new Error('bad grade');
  const chk = E.tradeChecks({ c15, c60, c6h, eth60: c60, eth15: c15, sol15: c15, ai: null, now: Date.now(), price: c1[c1.length - 1].c }); E.tradePlan({ c60, price: c1[c1.length - 1].c }, chk, 500, 8);
} });
t('learning file loads into engine', () => { E.setLearn(JSON.parse(fs.readFileSync('data/learning.json', 'utf8'))); E.setLearn({}); });
t('app script parses', () => { const h = fs.readFileSync('index.html', 'utf8'); const i = h.lastIndexOf('<script>'), j = h.lastIndexOf('</script>'); new vm.Script(h.slice(i + 8, j)); });
for (const f of ['engine.js', ...fs.readdirSync('scripts').filter(x => x.endsWith('.mjs')).map(x => 'scripts/' + x)]) t(f + ' parses', () => { execFileSync(process.execPath, ['--check', f]); });
for (const f of fs.readdirSync('data').filter(x => x.endsWith('.json'))) t('data/' + f + ' is valid JSON', () => JSON.parse(fs.readFileSync('data/' + f, 'utf8')));
for (const f of fs.readdirSync('data/sports').filter(x => x.endsWith('.json'))) t('data/sports/' + f + ' is valid JSON', () => JSON.parse(fs.readFileSync('data/sports/' + f, 'utf8')));
t('calibration shrinks only when too sure', () => { E.setLearn({ calib: { 15: { n: 500, k: 0.8 }, 5: { n: 500, k: 1.1 } } }); if (Math.abs(E.calP(15, 0.7) - 0.66) > 1e-9) throw new Error('no shrink'); if (E.calP(5, 0.7) !== 0.7) throw new Error('stretched'); if (E.calP(60, 0.7) !== 0.7) throw new Error('missing calib changed p'); E.setLearn({}); });
console.log('PASS', ok.length, ok.join(' | ')); if (fail.length) { console.log('FAIL', fail.join(' | ')); process.exit(1); }
