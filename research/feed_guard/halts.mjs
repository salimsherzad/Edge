// How often does Coinbase stop trading Bitcoin, and what does the price do when it comes back? (Dec 19, Fable builder T4)
// node research/feed_guard/halts.mjs  -> research/feed_guard/halts.json   (free public candles, no keys, ~1 minute)
// A year of BTC-USD 15-min candles. A "stop" = a run of candles with zero volume, or candles missing altogether (30+ minutes).
// For each stop: how long, the price before, the first traded price after, and the range of the first 45 minutes after.
// Then the guard (scripts/feed_guard.mjs) is replayed on every 15-min step of the year: how many steps it blocks.
import fs from 'node:fs'; import { feedState, FG } from '../../scripts/feed_guard.mjs';
const G = 900, DAYS = +(process.env.DAYS || 365), now = Math.floor(Date.now() / 1000 / G) * G, sleep = ms => new Promise(r => setTimeout(r, ms));
const m = new Map(); let end = now;
for (let p = 0; p < Math.ceil(DAYS * 96 / 300); p++) { const start = end - G * 300; let j = null;
  for (let k = 0; k < 4 && !j; k++) { try { const r = await fetch(`https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=${G}&start=${new Date(start * 1000).toISOString()}&end=${new Date(end * 1000).toISOString()}`, { headers: { 'user-agent': 'edge-research' } }); if (r.ok) j = await r.json(); else await sleep(1500); } catch (e) { await sleep(1500); } }
  if (!j) throw new Error('Coinbase did not answer for page ' + p);
  for (const r of j) m.set(r[0], { t: r[0], l: +r[1], h: +r[2], o: +r[3], c: +r[4], v: +r[5] }); end = start; await sleep(130); }
const c = [...m.values()].sort((a, b) => a.t - b.t).filter(b => b.t + G <= now);
const iso = t => new Date(t * 1000).toISOString().slice(0, 16) + 'Z';
// stops: zero-volume runs and missing-candle gaps
const stops = []; let zero = 0, missing = 0;
for (let i = 1; i < c.length; i++) {
  const gap = (c[i].t - c[i - 1].t) / G - 1; if (gap >= 2) { missing += gap; stops.push({ kind: 'missing candles', from: c[i - 1].t + G, to: c[i].t, before: c[i - 1].c, after: c[i].o, i }); }
  if (!(c[i].v > 0)) { zero++; let j = i; while (j + 1 < c.length && !(c[j + 1].v > 0)) { zero++; j++; } if (j - i + 1 >= 2 && j + 1 < c.length) stops.push({ kind: 'zero volume', from: c[i].t, to: c[j + 1].t, before: c[i - 1].c, after: c[j + 1].o, i: j + 1 }); i = j; } }
for (const s of stops) { const w = c.slice(s.i, s.i + 3); s.minutes = (s.to - s.from) / 60; s.jumpPct = +((s.after / s.before - 1) * 100).toFixed(2); s.range45Pct = +((Math.max(...w.map(b => b.h)) - Math.min(...w.map(b => b.l))) / s.before * 100).toFixed(2); s.from = iso(s.from); s.to = iso(s.to); delete s.i; }
// usual 45-minute range, for comparison
const r45 = []; for (let i = 3; i < c.length; i += 3) { const w = c.slice(i - 3, i); r45.push((Math.max(...w.map(b => b.h)) - Math.min(...w.map(b => b.l))) / w[0].o * 100); } r45.sort((a, b) => a - b);
// guard replay: at the close of every candle (ticker time is not in history, so only the candle rules 'gap' and 'reopen' are replayed)
let blocked = 0, steps = 0; const why = {};
for (let i = 50; i < c.length; i++) { const t = c[i].t + G; steps++; const st = feedState({ now: t * 1000 + 30e3, tickerTime: null, c15: c.slice(i - 5, i + 1) }); if (!st.ok) { blocked++; why[st.why] = (why[st.why] || 0) + 1; } }
const out = { updated: new Date().toISOString(), from: iso(c[0].t), to: iso(c.at(-1).t + G), candles: c.length, zeroVolumeCandles: zero, missingCandles: missing, stops,
  usual45minRangePct: { median: +r45[Math.floor(r45.length / 2)].toFixed(2), p95: +r45[Math.floor(r45.length * 0.95)].toFixed(2) },
  guard: { settings: FG, steps, blocked, blockedPct: +(blocked / steps * 100).toFixed(3), why },
  note: 'Count only. The guard is a safety stop (open nothing on a price that is not trading), not a signal: it claims no profit.' };
fs.writeFileSync(new URL('./halts.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
console.log(JSON.stringify(out, null, 1));
