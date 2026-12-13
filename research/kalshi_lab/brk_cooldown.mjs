// BRK replay: the robot's zone-break Kalshi 15-min stream (scripts/robot.mjs, v12.16) replayed on every settled KXBTC15M window we have,
// at Kalshi's REAL 1-minute ask, fee rounded up, one bet a window (first minute 2-10 that grades A/B/C), held to the result.
// Same rules as the robot: zones = engine.js keyZones now and 2 hours ago, break = 0.05 hourly moves past the far edge after closing
// inside / on the other side in the last 45 min; checks = pressure, continuation, 15m trend, line; grades A/B/C; ask 10-88c; "flipped" guard.
// One difference, said plainly: the live robot can also pass "pressure" from the live trade tape (flowRatio); history has no tape, so the
// replay uses the 5-minute candle pressure only (slightly fewer bets than live).
// Controls: the OPPOSITE side and a RANDOM side (average of the two sides) in the same windows at the same minute; thirds; luck check by day.
// Run: node research/kalshi_lab/fetch.mjs && node research/kalshi_lab/brk_replay.mjs   -> data/brk_replay.json (shown on the robot card)
import fs from 'fs'; import vm from 'node:vm'; import zlib from 'zlib';
const D = new URL('./data/', import.meta.url).pathname, ROOT = new URL('../../', import.meta.url).pathname;
const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(ROOT + 'engine.js', 'utf8'), ctx); const E = ctx.window.E;
const load = n => fs.existsSync(D + n) ? JSON.parse(fs.readFileSync(D + n)) : JSON.parse(zlib.gunzipSync(fs.readFileSync(D + n + '.gz')));
const M = load('markets.json'), C = load('candles.json'), B = load('btc1m.json');
const m1 = B.map(([t, o, h, l, c, v]) => ({ t, o, h, l, c, v })), bi = new Map(m1.map((b, i) => [b.t, i]));
const roll = sec => { const out = [], m = new Map(); for (const b of m1) { const k = Math.floor(b.t / sec) * sec; let x = m.get(k); if (!x) { x = { t: k, o: b.o, h: b.h, l: b.l, c: b.c, v: 0 }; m.set(k, x); out.push(x); } x.h = Math.max(x.h, b.h); x.l = Math.min(x.l, b.l); x.c = b.c; x.v += b.v; } return out; };
const c15 = roll(900), c60 = roll(3600), st15 = E.supertrend(c15).dir;
const lb = (arr, t, g = 0) => { let lo = 0, hi = arr.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m].t + g <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
const atrMean = t => { const i = lb(c60, t, 3600); const c = c60.slice(Math.max(0, i - 14), i + 1); return c.length ? c.reduce((s, b) => s + b.h - b.l, 0) / c.length : 0; };
const zc = new Map(), zonesAt = (j15, j60) => { const k = j15 + '|' + j60; if (zc.has(k)) return zc.get(k); let K = null; if (j15 >= 119 && j60 >= 119) { try { K = E.keyZones(c15.slice(j15 - 119, j15 + 1), c60.slice(j60 - 119, j60 + 1), c60[j60].c, null, null); } catch (e) { } } zc.set(k, K); return K; };
const Phi = x => { const t = 1 / (1 + 0.2316419 * Math.abs(x)), d = 0.3989423 * Math.exp(-x * x / 2), p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; };
const hr = t => +new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }).format(new Date(t * 1000));
const fee1 = (n, p) => Math.ceil(0.07 * n * p * (1 - p) * 100) / 100;

// decision at the start of minute mm of the window opening at o (everything closed by then); returns the robot's read or null
function readAt(m, o, mm) { const Tn = o + mm * 60, j = bi.get(Tn - 60); if (j == null || j < 300) return null;
  const kc = C[m.t]; let kr = null, kn = null; for (const c of kc) { if (c[0] === Tn) kr = c; if (c[0] === Tn + 60) kn = c; } if (!kr || !kr[1] || !kr[2]) return null;
  const ya = kr[1], yb = kr[2], px = m1[j].c, strike = +m.k, aZ = atrMean(Tn) || 1;
  // zones: as of the last closed hour (the robot's ZK) and as of 2 hours ago (K2)
  const i60 = lb(c60, Tn, 3600), zs = []; if (i60 < 0) return null; const ZK = zonesAt(lb(c15, c60[i60].t + 3600, 900), i60);
  if (ZK) zs.push(ZK.dem.near, ZK.dem.strong, ZK.sup.near, ZK.sup.strong);
  const K2 = zonesAt(lb(c15, Tn - 7200, 900), lb(c60, Tn - 7200, 3600)); if (K2) zs.push(K2.dem.near, K2.dem.strong, K2.sup.near, K2.sup.strong);
  if (!ZK && !K2) return null;
  let brk = 0; const r0 = j - 44; const anyC = f => { for (let q = Math.max(0, r0); q <= j; q++) if (f(m1[q].c)) return true; return false; };
  for (const z of zs) { if (!z) continue; if (px < z.bot - 0.05 * aZ && anyC(c => c >= z.bot)) { if (brk > 0) { brk = 9; break; } brk = -1; } else if (px > z.top + 0.05 * aZ && anyC(c => c <= z.top)) { if (brk < 0) { brk = 9; break; } brk = 1; } }
  if (brk === 9) brk = 0;
  const lean = brk || (px >= strike ? 1 : -1);
  let pv = 0, vv = 0; for (let q = j - 4; q <= j; q++) { pv += m1[q].v * Math.sign(m1[q].c - m1[q].o); vv += m1[q].v; } const press = vv ? pv / vv : 0, mom = Math.sign(px - m1[j - 3].c);
  let ss = 0; for (let q = j - 59; q <= j; q++) { const r = Math.log(m1[q].c / m1[q - 1].c); ss += r * r; } const sd = Math.sqrt(ss / 60) * px, pUp = Phi((px - strike) / (sd * Math.sqrt(Math.max(1, 15 - mm)) + 1e-9));
  let up3 = 0; for (let q = j - 2; q <= j; q++) if (Math.sign(m1[q].c - m1[q].o) === lean) up3++;
  const ck = { pressure: press * lean > 0.1, continuation: up3 >= 2 && mom === lean, trend: st15[lb(c15, Tn, 900)] === lean, line: (px - strike) * lean > 0 };
  const nOk = Object.values(ck).filter(Boolean).length;
  const gr = brk ? (nOk >= 3 ? 'A' : nOk === 2 ? 'B' : null) : nOk === 4 ? 'B' : nOk === 3 && mm >= 6 ? 'C' : null;
  const side = lean > 0 ? 'yes' : 'no', ask = side === 'yes' ? ya : +(1 - yb).toFixed(3), opp = side === 'yes' ? +(1 - yb).toFixed(3) : ya;
  const flipped = side === 'yes' ? pUp < 0.35 : pUp > 0.65;
  const askNext = kn && kn[1] && kn[2] ? (side === 'yes' ? kn[1] : +(1 - kn[2]).toFixed(3)) : null;
  return { gr, brk, nOk, ck, lean, side, ask, opp, askNext, flipped, mm }; }

const bets = [], days = new Set(); let windows = 0;
for (const m of M) { if (!C[m.t] || C[m.t].length < 5 || (m.res !== 'yes' && m.res !== 'no')) continue; const o = Date.parse(m.o) / 1000; if (bi.get(o) == null || bi.get(o) < 120 * 60 + 400) continue;
  let any = false, prev = null, took = null, tookP = null;
  for (let mm = 2; mm <= 10; mm++) { const r = readAt(m, o, mm); if (!r) { prev = null; continue; } any = true;
    const ok = r.gr && r.ask >= 0.1 && r.ask <= 0.88 && !r.flipped;
    if (ok && !took) took = r;
    // Vision's persistence idea: the same side must also have had pressure + line one minute earlier
    if (ok && !tookP && prev && prev.lean === r.lean && prev.ck.pressure && prev.ck.line && r.ck.pressure && r.ck.line) tookP = r;
    prev = r; }
  if (!any) continue; windows++; const day = new Date(o * 1000).toISOString().slice(0, 10); days.add(day);
  const mk = (r, tag) => { const win = r.side === m.res, n = Math.max(1, Math.floor(10 / r.ask)), pnl = (win ? n * (1 - r.ask) : -n * r.ask) - fee1(n, r.ask);
    const wo = !win, pO = r.opp, okO = pO >= 0.03 && pO <= 0.97, nO = okO ? Math.max(1, Math.floor(10 / pO)) : 0, pnlO = okO ? (wo ? nO * (1 - pO) : -nO * pO) - fee1(nO, pO) : null;
    let pnlN = null; if (r.askNext && r.askNext >= 0.03 && r.askNext <= 0.97) { const nn = Math.max(1, Math.floor(10 / r.askNext)); pnlN = (win ? nn * (1 - r.askNext) : -nn * r.askNext) - fee1(nn, r.askNext); }
    return { tag, side: r.side, t: o, day, h: hr(o), g: r.gr, brk: r.brk ? 1 : 0, mm: r.mm, ask: r.ask, win, n, pnl, c: 100 * pnl / n, cO: pnlO == null ? null : 100 * pnlO / nO, cN: pnlN == null ? null : 100 * pnlN / Math.max(1, Math.floor(10 / r.askNext)) }; };
  if (took) bets.push(mk(took, 'brk')); if (tookP) bets.push(mk(tookP, 'persist')); }

const nDays = days.size, r1 = x => Math.round(x * 10) / 10, r2 = x => Math.round(x * 100) / 100;
function stat(a) { if (!a.length) return { bets: 0 }; const w = a.filter(b => b.win).length, cs = a.map(b => b.c), mean = cs.reduce((x, y) => x + y, 0) / a.length;
  const withO = a.filter(b => b.cO != null), opp = withO.length ? withO.reduce((x, b) => x + b.cO, 0) / withO.length : null, rnd = withO.length ? withO.reduce((x, b) => x + (b.c + b.cO) / 2, 0) / withO.length : null;
  const withN = a.filter(b => b.cN != null), late = withN.length ? withN.reduce((x, b) => x + b.cN, 0) / withN.length : null;
  // luck check by DAY (bets on one day lean the same way): t of the daily mean cents-per-contract totals
  const byD = new Map(); for (const b of a) { const d = byD.get(b.day) || [0, 0]; d[0] += b.c; d[1]++; byD.set(b.day, d); }
  const dv = [...byD.values()].map(d => d[0]), dm = dv.reduce((x, y) => x + y, 0) / dv.length, ds = Math.sqrt(dv.reduce((x, y) => x + (y - dm) ** 2, 0) / Math.max(1, dv.length - 1)), t = ds ? dm / (ds / Math.sqrt(dv.length)) : 0;
  return { bets: a.length, perDay: r1(a.length / nDays), winPct: r1(100 * w / a.length), avgPrice: r1(100 * a.reduce((x, b) => x + b.ask, 0) / a.length), centsPerContract: r2(mean), flat10: r2(a.reduce((x, b) => x + b.pnl, 0)), oppositeSide: opp == null ? null : r2(opp), randomSide: rnd == null ? null : r2(rnd), oneMinuteLate: late == null ? null : r2(late), luckT: r2(t) }; }
const thirds = a => { const s = [...a].sort((x, y) => x.t - y.t), ts = [...days].sort(), cut1 = ts[Math.floor(ts.length / 3)], cut2 = ts[Math.floor(2 * ts.length / 3)]; return [s.filter(b => b.day < cut1), s.filter(b => b.day >= cut1 && b.day < cut2), s.filter(b => b.day >= cut2)].map(x => { const q = stat(x); return { bets: q.bets, winPct: q.winPct, avgPrice: q.avgPrice, centsPerContract: q.centsPerContract }; }); };
// $100, 10% of balance a bet, in order (the robot's way)
const run10 = a => { let bal = 100, peak = 100, dd = 0, low = 100; for (const b of [...a].sort((x, y) => x.t - y.t)) { if (bal < 1) break; const n = Math.max(1, Math.floor(0.1 * bal / b.ask)); bal += (b.win ? n * (1 - b.ask) : -n * b.ask) - fee1(n, b.ask); peak = Math.max(peak, bal); low = Math.min(low, bal); dd = Math.max(dd, 1 - bal / peak); } return { end: r2(bal), low: r2(low), worstDropPct: r1(100 * dd) }; };
const A = bets.filter(b => b.tag === 'brk'), P = bets.filter(b => b.tag === 'persist');
const grp = (name, a) => ({ name, ...stat(a), thirds: thirds(a) });
const sess = h => h < 3 || h >= 20 ? 'Asia' : h < 8 ? 'London' : h < 16 ? 'NY' : 'Eve';
const band = p => p < 0.4 ? 'under 40c' : p < 0.6 ? '40-59c' : p < 0.75 ? '60-74c' : '75-88c';
const out = { updated: new Date().toISOString(), note: 'BRK rules replayed on past Kalshi 15-min windows at the real ask, fee included, one bet a window, held to the result. Not tuned on these days.',
  from: [...days].sort()[0], to: [...days].sort().at(-1), days: nDays, windows,
  all: { ...grp('All BRK bets', A), run100: run10(A) },
  byGrade: ['A', 'B', 'C'].map(g => grp('Grade ' + g, A.filter(b => b.g === g))),
  byBreak: [grp('Real zone break (A + B with a break)', A.filter(b => b.brk)), grp('No zone break (momentum only: B 4/4 + C)', A.filter(b => !b.brk))],
  bySession: ['Asia', 'London', 'NY', 'Eve'].map(s => grp(s, A.filter(b => sess(b.h) === s))),
  byPrice: ['under 40c', '40-59c', '60-74c', '75-88c'].map(k => grp(k, A.filter(b => band(b.ask) === k))),
  byMinute: [[2, 3], [4, 5], [6, 7], [8, 10]].map(([a, z]) => grp(`minute ${a}-${z}`, A.filter(b => b.mm >= a && b.mm <= z))),
  persistence: { ...grp('Vision: pressure + line two minutes in a row', P), run100: run10(P) } };

// VISION Dec 12 COOLDOWN TEST: after a LOSING momentum-only bet (no zone break), skip the next two windows on the SAME side unless they have a real zone break.
const As = [...A].sort((x, y) => x.t - y.t); const keep = []; let block = null;
for (const b of As) { if (block && b.side === block.side && b.t <= block.until && !b.brk) continue; keep.push(b); if (!b.win && !b.brk) block = { side: b.side, until: b.t + 2 * 900 }; }
const skipped = As.filter(b => !keep.includes(b));
const tot = a => a.reduce((x, b) => x + b.pnl, 0);
console.log('CURRENT  ', JSON.stringify(stat(A)), 'thirds', thirds(A).map(x => x.centsPerContract).join(' / '), 'run', JSON.stringify(run10(A)));
console.log('COOLDOWN ', JSON.stringify(stat(keep)), 'thirds', thirds(keep).map(x => x.centsPerContract).join(' / '), 'run', JSON.stringify(run10(keep)));
console.log('SKIPPED  ', JSON.stringify(stat(skipped)));
const by3$ = a => thirds(a).map((q, k) => q); const cuts = (() => { const ts = [...days].sort(); return [ts[Math.floor(ts.length / 3)], ts[Math.floor(2 * ts.length / 3)]]; })();
const third$ = a => [a.filter(b => b.day < cuts[0]), a.filter(b => b.day >= cuts[0] && b.day < cuts[1]), a.filter(b => b.day >= cuts[1])].map(tot);
const d3 = third$(keep).map((v, k) => +(v - third$(A)[k]).toFixed(2)); console.log('$ diff (flat $10 bets) by third', d3, 'ALL', +(tot(keep) - tot(A)).toFixed(2));
let sd = 17; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647; let beat = 0;
for (let i = 0; i < 500; i++) { const idx = new Set(); while (idx.size < skipped.length) idx.add(Math.floor(rnd() * As.length)); if (tot(keep) > tot(As.filter((_, j) => !idx.has(j)))) beat++; }
console.log('beats', beat / 5, '% of random skips of', skipped.length);
process.exit(0);
// plain verdict for the app card
const pos3 = out.all.thirds.filter(x => x.centsPerContract > 0).length, a = out.all;
out.verdict = a.centsPerContract > 0 && pos3 === 3 && a.luckT >= 2 && a.centsPerContract > (a.randomSide ?? 0) ? 'EDGE' : a.centsPerContract > 0 && pos3 >= 2 ? 'UNPROVEN' : 'NO EDGE';
out.plain = `${a.bets.toLocaleString()} bets in ${nDays} days (${a.perDay} a day): won ${a.winPct}% but paid ${a.avgPrice}c on average = ${a.centsPerContract >= 0 ? '+' : ''}${a.centsPerContract}c a contract after fees (random side ${a.randomSide}c). $100 at 10% a bet ended at $${a.run100.end} (worst drop ${a.run100.worstDropPct}%). In profit in ${pos3} of 3 periods.`;
fs.writeFileSync(D + 'brk_replay.json', JSON.stringify(out, null, 1)); fs.writeFileSync(ROOT + 'data/brk_replay.json', JSON.stringify(out, null, 1)); // the app's robot card reads this copy
if (process.env.BRK_DEBUG) for (const b of A.filter(b => b.day === out.to)) console.log(new Date(b.t * 1000).toISOString().slice(11, 16), b.g, b.brk ? 'break' : 'no break', 'min', b.mm, b.ask, b.win ? 'WON' : 'lost');
const line = g => `${g.name.padEnd(46)} ${String(g.bets).padStart(5)} bets ${String(g.perDay ?? '').padStart(5)}/day  won ${String(g.winPct).padStart(5)}% at ${String(g.avgPrice).padStart(5)}c  ${String(g.centsPerContract).padStart(6)}c/contract  opp ${String(g.oppositeSide).padStart(6)}  rnd ${String(g.randomSide).padStart(6)}  late ${String(g.oneMinuteLate).padStart(6)}  t ${String(g.luckT).padStart(5)}  thirds ${(g.thirds || []).map(x => x.centsPerContract).join(' / ')}`;
console.log(out.from, '->', out.to, nDays, 'days', windows, 'windows'); console.log(line(out.all), JSON.stringify(a.run100));
for (const k of ['byGrade', 'byBreak', 'bySession', 'byPrice', 'byMinute']) for (const g of out[k]) console.log(line(g));
console.log(line(out.persistence), JSON.stringify(out.persistence.run100)); console.log(out.verdict, '|', out.plain);
