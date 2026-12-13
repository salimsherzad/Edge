// NEXT-WINDOW CALL: MISTAKE CHECK (v12.23, Salim Dec 13: "whenever the next-window call is wrong, find out why and avoid it next time").
// Replays the LIVE rule (engine.js E.nextCall, the same function the app and the server use) on every 15-min window of the 1-min history,
// reading 1 minute before the window opens, exactly like the server. Then, for every condition the server's mistake table uses (grade,
// session, 1h / 15m trend, structure, pressure, RSI, move size, zone vs the call), it tests two fixes:
//   FLIP = call the other side when that condition is true;  SKIP = no call (no bet) when that condition is true.
// A fix PASSES only if it helps in all 3 thirds of the history: FLIP must make that condition's calls right > 52% in every third (Kalshi
// breakeven at ~50c), SKIP must raise the overall hit rate of the calls that remain in every third. Passing fixes are candidates to ship
// (app + server together); failing ones are listed so the same "mistake" is not chased twice.
// Run from repo root: node research/fetch_1m.mjs 150 /tmp/btc1m.json.gz; node research/next_window/mistake_check.mjs /tmp/btc1m.json.gz
// Output: data/next_call_check.json (nightly in learn.yml; the app's next-window card reads it)
import fs from 'fs'; import zlib from 'zlib'; import { createRequire } from 'module';
const E = createRequire(import.meta.url)('../../engine.js');
const raw = JSON.parse(zlib.gunzipSync(fs.readFileSync(process.argv[2])));
const m1 = raw.map(r => ({ t: r[0], o: r[1], h: r[2], l: r[3], c: r[4], v: r[5] })).sort((a, b) => a.t - b.t); const at = new Map(m1.map((b, i) => [b.t, i]));
const agg = g => { const out = []; let cur = null; for (const b of m1) { const k = Math.floor(b.t / g) * g; if (!cur || cur.t !== k) { if (cur) out.push(cur); cur = { t: k, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v }; } else { cur.h = Math.max(cur.h, b.h); cur.l = Math.min(cur.l, b.l); cur.c = b.c; cur.v += b.v; } } if (cur) out.push(cur); return out; };
const c15 = agg(900), c60 = agg(3600); const lb = (arr, t) => { let lo = 0, hi = arr.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m].t <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
const nyH = t => +new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }).format(new Date(t * 1000));
const rows = [];
for (let k = 200; k < c15.length - 1; k++) { const W = c15[k + 1], w0 = c15[k].t, nowS = W.t - 60; const iA = at.get(w0), iB = at.get(nowS - 60), iC = at.get(W.t), iD = at.get(W.t + 840);
  if (iA == null || iB == null || iC == null || iD == null) continue;
  const i15 = lb(c15, nowS), i60 = lb(c60, nowS); const R = E.nextCall(c15.slice(Math.max(0, i15 - 150), i15 + 1), c60.slice(Math.max(0, i60 - 150), i60 + 1), m1.slice(Math.max(0, iB - 20), iB + 1), m1[iB].c, m1[iA].o, nowS);
  if (!R) continue; const res = m1[iD].c > m1[iC].o ? 1 : m1[iD].c < m1[iC].o ? -1 : 0; if (!res) continue; const h = nyH(nowS);
  rows.push({ t: W.t, d: R.d, g: R.gr, mv: R.mv, rsi: R.rsi, st15: R.st15, st60: R.st60, str: R.str, vp: R.vp, zone: R.zone, sess: h < 3 || h >= 20 ? 'Asia' : h < 8 ? 'London' : h < 16 ? 'NY' : 'Evening', r: res }); }
// same conditions as scripts/robot.mjs (summary.nextCall table)
const conds = { grade: x => x.g, session: x => x.sess, '1h trend': x => x.st60 === x.d ? 'with call' : 'against call', '15m trend': x => x.st15 === x.d ? 'with call' : 'against call',
  structure: x => !x.str ? 'mixed' : x.str === x.d ? 'with call' : 'against call', pressure: x => Math.abs(x.vp) < 0.1 ? 'even' : Math.sign(x.vp) === x.d ? 'with call' : 'against call',
  RSI: x => x.rsi > 70 ? 'over 70' : x.rsi < 30 ? 'under 30' : '30-70', move: x => Math.abs(x.mv) > 1 ? 'big' : Math.abs(x.mv) > 0.5 ? 'medium' : 'small', zone: x => x.zone ? (x.zone === x.d ? 'with call' : 'against call') : 'none' };
const T0 = rows[0].t, T1 = rows.at(-1).t, third = x => Math.min(2, Math.floor((x.t - T0) / ((T1 - T0 + 1) / 3)));
const rate = xs => xs.length ? xs.filter(x => x.r === x.d).length / xs.length : null, by3 = xs => [0, 1, 2].map(k => xs.filter(x => third(x) === k));
const base3 = by3(rows).map(rate), out = { from: new Date(T0 * 1000).toISOString().slice(0, 10), to: new Date(T1 * 1000).toISOString().slice(0, 10), windows: rows.length, base: +rate(rows).toFixed(4), baseThirds: base3.map(v => +v.toFixed(4)), conditions: [] };
console.log(`windows ${rows.length} ${out.from} -> ${out.to}; live rule right ${(rate(rows) * 100).toFixed(1)}% (thirds ${base3.map(v => (v * 100).toFixed(1)).join(' / ')})`);
for (const [nm, f] of Object.entries(conds)) { const vals = [...new Set(rows.map(f))];
  for (const v of vals) { const sel = rows.filter(x => f(x) === v); if (sel.length < 150) continue; const r3 = by3(sel).map(rate);
    const flip3 = r3.map(v2 => v2 == null ? null : 1 - v2), flipPass = flip3.every(v2 => v2 != null && v2 > 0.52);
    const keep3 = by3(rows.filter(x => f(x) !== v)).map(rate), skipPass = keep3.every((v2, k) => v2 != null && v2 > base3[k]) && keep3.some((v2, k) => v2 - base3[k] > 0.003);
    const c = { cond: `${nm}: ${v}`, n: sel.length, right: +rate(sel).toFixed(4), thirds: r3.map(v2 => +v2.toFixed(4)), flipPass, skipPass, keepThirds: keep3.map(v2 => +v2.toFixed(4)) };
    out.conditions.push(c); console.log(`${c.cond.padEnd(28)} n ${String(c.n).padStart(5)} right ${(c.right * 100).toFixed(1)}% thirds ${r3.map(v2 => (v2 * 100).toFixed(1)).join('/')}  FLIP ${flipPass ? 'PASS' : 'no'}  SKIP ${skipPass ? 'PASS (rest ' + keep3.map(v2 => (v2 * 100).toFixed(1)).join('/') + ')' : 'no'}`); } }
out.passing = out.conditions.filter(c => c.flipPass || c.skipPass).map(c => c.cond + (c.flipPass ? ' -> FLIP' : '') + (c.skipPass ? ' -> SKIP' : ''));
out.updated = new Date().toISOString(); fs.writeFileSync(new URL('../../data/next_call_check.json', import.meta.url), JSON.stringify(out, null, 1)); console.log('passing fixes:', out.passing.length ? out.passing.join('; ') : 'none');
