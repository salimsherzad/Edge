// Learning robot: replays the last 48 hours with the same engine the app uses,
// writes down every mistake, re-weights what keeps failing, and once a week asks Claude for a review.
// Output: data/learning.json (loaded by the app), data/review.json
import { createRequire } from 'node:module';
import { readJSON, writeJSON, candles, claude, parseJSON, nyDate } from './lib.mjs';
const require = createRequire(import.meta.url);
const E = require('../engine.js');
E.setLearn({}); // measure raw behaviour, then decide new weights

const cfg = readJSON('data/config.json', {});
const prev = readJSON('data/learning.json', { version: 0, readW: {}, compW: {}, blocks: [], history: [] });
const now = Date.now();
const HOURS = cfg.learn_hours ?? 48;

console.log('loading market data…');
const [c1, eth1, c5, c15, c60, c6h, eth15, sol15, eth5] = [
  await candles('BTC', 60, HOURS * 60 + 400), await candles('ETH', 60, HOURS * 60 + 400), await candles('BTC', 300, HOURS * 12 + 200),
  await candles('BTC', 900, HOURS * 4 + 150), await candles('BTC', 3600, 300), await candles('BTC', 21600, 150),
  await candles('ETH', 900, HOURS * 4 + 150), await candles('SOL', 900, HOURS * 4 + 150), await candles('ETH', 300, HOURS * 12 + 200)
];
console.log('bars', c1.length);
const cs = (arr, T, g, n) => E.closedSlice(arr, T, g, n);
const idxByT = new Map(c1.map((b, k) => [b.t, k]));
const iEnd = c1.length - 2, iStart = Math.max(300, iEnd - HOURS * 60);
const readAcc = {}, setups = [], bets = [], calRaw = {};
const locks = new Set(); let sOpen = null, lastSweep = 0;

for (let i = iStart; i <= iEnd; i++) {
  const T = c1[i].t + 60, ms = T * 1000; const s1 = c1.slice(i - 299, i + 1);
  const x5 = cs(c5, T, 300, 150), x15 = cs(c15, T, 900, 120), x60 = cs(c60, T, 3600, 250);
  if (x5.length < 60 || x15.length < 60 || x60.length < 60) continue;
  const R = E.reads({ c1: s1, c5: x5, c15: x15, c60: x60.slice(-120), eth5: cs(eth5, T, 300, 60), flow: null, ai: null, now: ms }); const s = E.score(R.list);
  // 1) how often each read points the right way over the next 15 minutes
  if (i % 3 === 0 && i + 15 <= iEnd) { const fwd = c1[i + 15].c - c1[i].c; if (fwd) for (const r of R.list) if (Math.abs(r.vote) >= 0.2) { const a = readAcc[r.key] ||= { name: r.name, n: 0, w: 0 }; a.n++; if (Math.sign(r.vote) === Math.sign(fwd)) a.w++; } }
  // 2) setups
  if (sOpen) { const b = c1[i]; const o = sOpen;
    if ((o.dir > 0 && b.l <= o.stop) || (o.dir < 0 && b.h >= o.stop)) o.res = false; else if ((o.dir > 0 && b.h >= o.target) || (o.dir < 0 && b.l <= o.target)) o.res = true; else if (ms >= o.exp) o.res = (b.c - o.entry) * o.dir > 0;
    if (o.res != null) { setups.push(o); sOpen = null; } }
  if (!sOpen) {
    const su = E.setup({ c1: s1, c5: x5, c60: x60, c6h: cs(c6h, T, 21600, 120), eth1: cs(eth1, T, 60, 300), btc15: x15, eth15: cs(eth15, T, 900, 120), sol15: cs(sol15, T, 900, 120), flowDir: 0, nowMs: ms });
    if (su && su.sweepT !== lastSweep) {
      lastSweep = su.sweepT;
      sOpen = { t: ms, dir: su.dir, grade: su.grade, comp: su.comp, reasons: su.reasons.slice(0, 4), entry: su.price, stop: su.stop, target: su.target, exp: ms + su.minutes * 60000, hour: E.nyH(ms), res: null };
      if (su.grade !== 'B') for (const H of [5, 15, 60]) {
        const f = E.windowFc(H, ms, s1, s, 0.6, null); const key = H + ':' + f.ws + ':setup'; const p = su.dir > 0 ? f.pUp : 1 - f.pUp;
        if (!locks.has(key) && f.line && f.elapsed >= 0.05 && f.elapsed <= 0.75 && p >= 0.3 && p <= 0.75) { locks.add(key); const fi = idxByT.get((f.we - 1) * 60); if (fi != null && fi <= iEnd) { const fb = c1[fi]; const v = (fb.o + fb.h + fb.l + fb.c) / 4; bets.push({ t: ms, H, src: 'setup', side: su.dir > 0 ? 'UP' : 'DOWN', p, won: (v >= f.line) === (su.dir > 0), hour: E.nyH(ms), grade: su.grade }); } }
      }
    }
  }
  // 2b) calibration: does the forecast % come true that often? (every 2 min, while bets are still allowed)
  if (i % 2 === 0) for (const H of [5, 15, 60]) { const f = E.windowFc(H, ms, s1, s, 0.6, null); if (!f.line || f.elapsed < 0.1 || f.elapsed > 0.75) continue; const fi = idxByT.get((f.we - 1) * 60); if (fi == null || fi > iEnd) continue; const fb = c1[fi]; const v = (fb.o + fb.h + fb.l + fb.c) / 4; (calRaw[H] ||= []).push([f.p, (v >= f.line) === (f.side === 'UP') ? 1 : 0]); }
  // 3) classic bets
  for (const H of [5, 15, 60]) {
    const f = E.windowFc(H, ms, s1, s, 0.6, null); const key = H + ':' + f.ws + ':classic';
    if (!locks.has(key) && E.betRule(f, s, R.rj, 0.55, 0.75)) { locks.add(key); const fi = idxByT.get((f.we - 1) * 60); if (fi != null && fi <= iEnd) { const fb = c1[fi]; const v = (fb.o + fb.h + fb.l + fb.c) / 4; bets.push({ t: ms, H, src: 'classic', side: f.side, p: f.p, won: (v >= f.line) === (f.side === 'UP'), hour: E.nyH(ms) }); } }
  }
}
console.log('setups', setups.length, 'bets', bets.length);

// ---------- decide new weights ----------
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (old, nw) => +((old ?? 1) * 0.5 + nw * 0.5).toFixed(3);
const changes = [];
const readW = { ...prev.readW };
for (const [k, a] of Object.entries(readAcc)) {
  if (a.n < 40) continue; const acc = a.w / a.n; const nw = smooth(prev.readW[k], clamp(1 + 4 * (acc - 0.5), 0.3, 1.8));
  if (Math.abs(nw - (prev.readW[k] ?? 1)) >= 0.08) changes.push(`${nw > (prev.readW[k] ?? 1) ? 'Trusting' : 'Trusting less'}: ${a.name} (right ${Math.round(acc * 100)}% of ${a.n} times)`);
  readW[k] = nw;
}
const scored = setups.filter(x => x.grade !== 'B' || true);
const wr = l => l.length ? l.filter(x => x.res ?? x.won).length / l.length : 0;
const base = wr(scored); const compW = { ...prev.compW };
const COMP_NAMES = { fvg: 'fair value gap', strong: 'major liquidity level', bias: 'daily bias', kz: 'killzone', smt: 'SMT divergence', triad: 'BTC/ETH/SOL agreement', pd: 'premium/discount', flow: 'live flow' };
for (const c of Object.keys(COMP_NAMES)) {
  const has = scored.filter(x => c === 'bias' ? x.comp && x.comp.bias === 1 : x.comp && x.comp[c]);
  if (has.length < 8) continue; const nw = smooth(prev.compW[c], clamp(1 + 3 * (wr(has) - base), 0, 2));
  if (Math.abs(nw - (prev.compW[c] ?? 1)) >= 0.1) changes.push(`Setup points for ${COMP_NAMES[c]}: ${nw > (prev.compW[c] ?? 1) ? 'up' : 'down'} (won ${Math.round(wr(has) * 100)}% when present)`);
  compW[c] = nw;
}
compW.pd = 0; // premium/discount gives no setup points any more (engine.js, Dec 4 replay): shown as ×0.00
// reliability check per window: slope k of (won - 50%) on (forecast - 50%); 1.00 = honest, under 1 = overconfident
const calib = {};
for (const [H, l] of Object.entries(calRaw)) {
  const num = l.reduce((a, [p, w]) => a + (p - 0.5) * (w - 0.5), 0), den = l.reduce((a, [p]) => a + (p - 0.5) ** 2, 0);
  const bins = [[0.5, 0.6], [0.6, 0.7], [0.7, 0.8], [0.8, 0.9], [0.9, 1.01]].map(([lo, hi]) => { const b = l.filter(([p]) => p >= lo && p < hi); return b.length ? [Math.round(b.reduce((a, x) => a + x[0], 0) / b.length * 100), Math.round(b.reduce((a, x) => a + x[1], 0) / b.length * 100), b.length] : null; }).filter(Boolean);
  calib[H] = { n: l.length, k: den ? +(num / den).toFixed(2) : 1, bins };
  if (calib[H].k < 0.97 && l.length >= 300) changes.push(`${H}-min odds were too confident (slope ${calib[H].k}): fair prices shrunk toward 50¢`);
}
// auto-blocks: keep unexpired ones unless they recovered, add new clear losers
const blocks = (prev.blocks || []).filter(b => b.until > now);
const addBlock = (b, why) => { if (blocks.some(x => JSON.stringify({ ...x, until: 0, why: 0 }) === JSON.stringify({ ...b, until: 0, why: 0 }))) return; blocks.push({ ...b, why, until: now + 7 * 864e5 }); changes.push('New auto-block: ' + why); };
const groups = (list, keyf) => { const m = new Map(); for (const x of list) { const k = keyf(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return m; };
for (const [k, l] of groups(setups.filter(x => x.grade !== 'B'), x => x.dir + '|' + x.hour)) { const [d, h] = k.split('|').map(Number); if (l.length >= 6 && wr(l) <= 0.25) addBlock({ kind: 'setup', dir: d, hour: h }, `${d > 0 ? 'LONG' : 'SHORT'} setups at ${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'} lost ${l.length - Math.round(wr(l) * l.length)} of ${l.length}`); }
for (const [k, l] of groups(setups, x => x.grade + '|' + x.dir)) { const [g, d] = k.split('|'); if (g !== 'B' && l.length >= 10 && wr(l) <= 0.35) addBlock({ kind: 'setup', grade: g, dir: +d }, `${g} ${+d > 0 ? 'LONG' : 'SHORT'} setups won only ${Math.round(wr(l) * 100)}% of ${l.length}`); }
const edge = l => l.length ? (wr(l) - l.reduce((a, x) => a + x.p, 0) / l.length) * 100 : 0;
for (const [k, l] of groups(bets, x => x.H + '|' + x.src)) { const [H, src] = k.split('|'); if (l.length >= 10 && edge(l) <= -8) addBlock({ kind: 'bet', H: +H, src }, `${H}-min ${src} bets lost money (edge ${edge(l).toFixed(1)}¢ over ${l.length})`); }
// lift blocks that recovered
const kept = blocks.filter(b => { if (b.kind !== 'setup' || b.hour == null) return true; const l = setups.filter(x => x.grade !== 'B' && x.dir === b.dir && x.hour === b.hour); if (l.length >= 6 && wr(l) >= 0.5) { changes.push('Lifted block: ' + b.why); return false; } return true; });

// ---------- mistake journal + summary ----------
const fmtT = ms => new Date(ms).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const mistakes = [
  ...setups.filter(x => x.grade !== 'B' && x.res === false).map(x => ({ t: x.t, when: fmtT(x.t), kind: 'setup', what: `${x.grade} ${x.dir > 0 ? 'LONG' : 'SHORT'}`, why: x.reasons })),
  ...bets.filter(x => x.won === false).map(x => ({ t: x.t, when: fmtT(x.t), kind: 'bet', what: `${x.H}-min ${x.src} bet ${x.side} at ${Math.round(x.p * 100)}%` }))
].sort((a, b) => b.t - a.t).slice(0, 40);
const S = l => ({ n: l.length, w: l.filter(x => x.res ?? x.won).length });
const summary = {
  setupsAB: S(setups.filter(x => x.grade !== 'B')), setupsAplus: S(setups.filter(x => x.grade === 'A+')), setupsA: S(setups.filter(x => x.grade === 'A')), setupsB: S(setups.filter(x => x.grade === 'B')),
  bets: Object.fromEntries([...groups(bets, x => x.H + ' ' + x.src)].map(([k, l]) => [k, { ...S(l), edge: +edge(l).toFixed(1) }])),
  reads: Object.fromEntries(Object.entries(readAcc).map(([k, a]) => [k, { name: a.name, n: a.n, acc: +(a.w / a.n).toFixed(3) }]))
};
const history = [...(prev.history || []).filter(h => h.date !== nyDate()), { date: nyDate(), setups: summary.setupsAB, bets: S(bets), betEdge: +edge(bets).toFixed(1) }].slice(-60);
const out = { version: (prev.version || 0) + 1, updated: new Date(now).toISOString(), hours: HOURS, readW, compW, blocks: kept, calib, changes: changes.length ? changes : ['No big changes: results were close to expected.'], summary, mistakes, history };
writeJSON('data/learning.json', out);
console.log('learning v' + out.version, changes);

// ---------- weekly AI review ----------
const review = readJSON('data/review.json', {});
const force = process.argv.includes('--review');
if (process.env.ANTHROPIC_API_KEY && (force || !review.t || now - Date.parse(review.t) > 6.5 * 864e5)) {
  try {
    const { text } = await claude({ model: cfg.model_review || 'claude-opus-5-5', search: false, maxTokens: 3000,
      system: 'You are the head trader reviewing an automated Bitcoin signal engine (ICT/smart-money setups graded A+/A/B, plus Kalshi 5/15/60-minute UP/DOWN bets). Be blunt and specific. Find patterns in the mistakes, say what to stop doing and what to do more. Suggest concrete rules the engine can apply (by hour, direction, grade, window, or setup component). Reply ONLY JSON: {"headline":"one sentence","what_failed":["short"],"what_worked":["short"],"lessons":["short"],"suggested_rules":[{"rule":"plain words","why":"short"}]}',
      user: 'Last ' + HOURS + 'h results (JSON):\n' + JSON.stringify({ summary, changes, blocks: kept, mistakes: mistakes.slice(0, 30), history: history.slice(-14) }) });
    writeJSON('data/review.json', { t: new Date().toISOString(), ...parseJSON(text) });
    console.log('weekly review written');
  } catch (e) { console.log('review error', e.message); }
}
