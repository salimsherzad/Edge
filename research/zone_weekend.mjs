// ZONE on weekends vs weekdays (Dec 6 idea from outside research: crypto order books are thinner on weekends, so zones may hold less).
// Uses the same trades as zone_one_open.mjs (current rule + one Zone trade at a time). Weekend = Sat/Sun UTC.
// Run: node research/zone_weekend.mjs
import { execFileSync } from 'child_process';
const out = execFileSync('node', [new URL('zone_one_open.mjs', import.meta.url).pathname], { env: { ...process.env, DUMP: '1' } }).toString();
const T = JSON.parse(out.split('\nDUMP ')[1]);
const thirds = JSON.parse(out.split('\nTHIRDS ')[1].split('\n')[0]).map(x => x ?? Infinity);
const s = xs => xs.length ? `${String(xs.length).padStart(3)}tr ${String(Math.round(xs.filter(x => x.pnl > 0).length / xs.length * 100)).padStart(3)}% avg $${String(Math.round(xs.reduce((a, x) => a + x.pnl, 0) / xs.length)).padStart(4)} total $${String(Math.round(xs.reduce((a, x) => a + x.pnl, 0))).padStart(6)}` : '  0';
const rep = (nm, xs) => console.log(nm.padEnd(22), '|', [0, 1, 2].map(k => s(xs.filter(x => x.t >= thirds[k] && x.t < thirds[k + 1]))).join(' || '), '|| ALL', s(xs));
const wk = x => [0, 6].includes(new Date(x.t * 1000).getUTCDay());
rep('all (ONE-ANY)', T); rep('weekday only', T.filter(x => !wk(x))); rep('weekend only', T.filter(wk));
