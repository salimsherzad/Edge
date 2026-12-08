// SESSION STATS (Dec 8, Salim: "Bucko keeps in mind London session open/closed... what impact they have, up or down").
// Pulls 120 days of Coinbase BTC-USD 15-min candles and measures, for every Kalshi-style 15-min window, which trading session it
// falls in (Asia/Tokyo, London, New York, overlaps, opens/closes, weekend): how big the move is vs normal, and how often it closes UP.
// A direction is only called a lean if it is clear (|z| >= 2) AND points the same way in both halves of the sample (older vs newer).
import fs from 'fs';
const DAYS = +process.argv[2] || 120, G = 900, end = Math.floor(Date.now() / 1000 / G) * G, start = end - DAYS * 86400;
const bars = new Map();
for (let t = start; t < end; t += 300 * G) {
  const u = `https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=${G}&start=${new Date(t * 1000).toISOString()}&end=${new Date(Math.min(end, t + 300 * G) * 1000).toISOString()}`;
  for (let k = 0; k < 4; k++) { try { const r = await fetch(u); const j = await r.json(); if (Array.isArray(j)) { for (const [tt, lo, hi, o, c] of j) bars.set(tt, { t: tt, o, c, h: hi, l: lo }); break; } } catch (e) { } await new Promise(r => setTimeout(r, 800)); }
  await new Promise(r => setTimeout(r, 350));
}
const B = [...bars.values()].sort((a, b) => a.t - b.t);
const hm = (ms, tz) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: 'numeric', weekday: 'short', hour12: false }).formatToParts(new Date(ms)).map(x => [x.type, x.value])); return { m: (+p.hour % 24) * 60 + +p.minute, wd: p.weekday }; };
export function tags(sec) { // sessions a window STARTING at sec falls in
  const ms = sec * 1000, ny = hm(ms, 'America/New_York'), ln = hm(ms, 'Europe/London'), tk = hm(ms, 'Asia/Tokyo'), T = [];
  const wkend = ny.wd === 'Sat' || ny.wd === 'Sun' || (ny.wd === 'Fri' && ny.m >= 17 * 60);
  if (wkend) { T.push('Weekend'); return T; }
  const inR = (x, a, b) => x >= a && x < b;
  const tok = tk.wd !== 'Sat' && tk.wd !== 'Sun' && inR(tk.m, 9 * 60, 15 * 60), lon = ln.wd !== 'Sat' && ln.wd !== 'Sun' && inR(ln.m, 8 * 60, 16 * 60 + 30), nyc = inR(ny.m, 9 * 60 + 30, 16 * 60);
  if (tok) T.push('Asia (Tokyo)'); if (lon) T.push('London'); if (nyc) T.push('New York');
  if (lon && nyc) T.push('London + New York overlap');
  if (!tok && !lon && !nyc) T.push('Between sessions');
  if (inR(tk.m, 9 * 60, 10 * 60) && tok) T.push('Tokyo open (first hour)');
  if (inR(ln.m, 8 * 60, 9 * 60) && lon) T.push('London open (first hour)');
  if (inR(ln.m, 16 * 60, 16 * 60 + 30) && lon) T.push('London close (last 30 min)');
  if (inR(ny.m, 8 * 60 + 30, 9 * 60 + 30)) T.push('US data hour (8:30-9:30 ET)');
  if (inR(ny.m, 9 * 60 + 30, 10 * 60 + 30)) T.push('New York open (first hour)');
  if (inR(ny.m, 15 * 60, 16 * 60)) T.push('New York close (last hour)');
  return T;
}
if (process.argv[1] && process.argv[1].endsWith('fetch_and_stats.mjs')) {
  const all = B.map(b => Math.abs(b.c - b.o)), norm = all.reduce((a, b) => a + b, 0) / all.length, half = B[Math.floor(B.length / 2)].t;
  const S = {};
  for (const b of B) for (const k of tags(b.t)) { const s = (S[k] ||= { n: 0, up: 0, abs: 0, n1: 0, up1: 0, n2: 0, up2: 0 }); const up = b.c > b.o ? 1 : 0; s.n++; s.up += up; s.abs += Math.abs(b.c - b.o); if (b.t < half) { s.n1++; s.up1 += up; } else { s.n2++; s.up2 += up; } }
  const out = {};
  for (const [k, s] of Object.entries(S)) { const p = s.up / s.n, z = (p - 0.5) / Math.sqrt(0.25 / s.n), p1 = s.up1 / (s.n1 || 1), p2 = s.up2 / (s.n2 || 1);
    const lean = Math.abs(z) >= 2 && Math.sign(p1 - 0.5) === Math.sign(p - 0.5) && Math.sign(p2 - 0.5) === Math.sign(p - 0.5) ? Math.sign(p - 0.5) : 0;
    out[k] = { windows: s.n, upRate: +p.toFixed(3), z: +z.toFixed(2), upOlder: +p1.toFixed(3), upNewer: +p2.toFixed(3), avgMove: Math.round(s.abs / s.n), moveX: +(s.abs / s.n / norm).toFixed(2), lean }; }
  const res = { updated: new Date().toISOString(), days: DAYS, windows: B.length, normalMove: Math.round(norm), note: 'Coinbase BTC-USD 15-min windows by trading session. moveX = average move vs all windows. lean = +1/-1 only when the up-rate is clearly off 50% (|z|>=2) and points the same way in the older and newer half of the data; otherwise 0 (no direction, only size).', sessions: out };
  fs.writeFileSync('data/sessions.json', JSON.stringify(res, null, 1) + '\n'); console.log(JSON.stringify(res, null, 1));
}
