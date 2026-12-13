// BRK on the 1-HOUR Kalshi market (Salim Dec 12: "5 minutes, 15 minutes, 1 hour, mix them"). Replay FIRST, before any paper stream.
// Market: KXBTCD "BTC above $X at the top of the hour", the rung nearest the price when the hour started (fetch_hour.mjs), bought at
// Kalshi's REAL 1-minute ask, fee rounded up, one bet an hour, held to the result.
// Two versions of the BRK rules, both fixed BEFORE looking at any result (no tuning on these days):
//   same   = exactly the 15-min robot's reads (5-min pressure, last 3 one-minute candles + 3-min momentum, 15m trend, the line),
//            first minute 8-40 of the hour that grades A/B/C (the 15-min minutes 2-10, stretched x4; grade C from minute 24).
//   scaled = every read stretched x4 to fit the hour: 20-min pressure, last 3 five-minute candles + 12-min momentum, 1-HOUR trend, the line.
// Zones and the break test are the robot's own (engine.js keyZones now and 2 hours ago; 0.05 hourly moves past the far edge after closing
// inside / on the other side in the last 45 min). Ask 10-88c. "Flipped" guard = the distance model with the minutes left in the hour.
// Controls: the OPPOSITE side and a RANDOM side in the same hours at the same minute, one minute late, thirds, luck check by day.
// Run: node research/kalshi_lab/fetch.mjs && node research/kalshi_lab/fetch_hour.mjs && node research/kalshi_lab/brk_hour_replay.mjs
//   -> data/brk_hour_replay.json (shown on the BRK box)
import fs from 'fs'; import vm from 'node:vm'; import zlib from 'zlib';
const D = new URL('./data/', import.meta.url).pathname, ROOT = new URL('../../', import.meta.url).pathname;
const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(ROOT + 'engine.js', 'utf8'), ctx); const E = ctx.window.E;
const load = n => fs.existsSync(D + n) ? JSON.parse(fs.readFileSync(D + n)) : JSON.parse(zlib.gunzipSync(fs.readFileSync(D + n + '.gz')));
const M = load('hmarkets.json'), C = load('hcandles.json'), B = load('btc1m.json');
const m1 = B.map(([t, o, h, l, c, v]) => ({ t, o, h, l, c, v })), bi = new Map(m1.map((b, i) => [b.t, i]));
const roll = sec => { const out = [], m = new Map(); for (const b of m1) { const k = Math.floor(b.t / sec) * sec; let x = m.get(k); if (!x) { x = { t: k, o: b.o, h: b.h, l: b.l, c: b.c, v: 0 }; m.set(k, x); out.push(x); } x.h = Math.max(x.h, b.h); x.l = Math.min(x.l, b.l); x.c = b.c; x.v += b.v; } return out; };
const c15 = roll(900), c60 = roll(3600), st15 = E.supertrend(c15).dir, st60 = E.supertrend(c60).dir;
const lb = (arr, t, g = 0) => { let lo = 0, hi = arr.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m].t + g <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
const atrMean = t => { const i = lb(c60, t, 3600); const c = c60.slice(Math.max(0, i - 14), i + 1); return c.length ? c.reduce((s, b) => s + b.h - b.l, 0) / c.length : 0; };
const zc = new Map(), zonesAt = (j15, j60) => { const k = j15 + '|' + j60; if (zc.has(k)) return zc.get(k); let K = null; if (j15 >= 119 && j60 >= 119) { try { K = E.keyZones(c15.slice(j15 - 119, j15 + 1), c60.slice(j60 - 119, j60 + 1), c60[j60].c, null, null); } catch (e) { } } zc.set(k, K); return K; };
const Phi = x => { const t = 1 / (1 + 0.2316419 * Math.abs(x)), d = 0.3989423 * Math.exp(-x * x / 2), p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; };
const hr = t => +new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }).format(new Date(t * 1000));
const fee1 = (n, p) => Math.ceil(0.07 * n * p * (1 - p) * 100) / 100;
const cmap = new Map(); const candle = (tk, ts) => { let m = cmap.get(tk); if (!m) { m = new Map((C[tk] || []).map(c => [c[0], c])); cmap.set(tk, m); } return m.get(ts); };

// decision at the start of minute mm of the hour opening at o (everything closed by then)
function readAt(m, o, mm, scaled) { const Tn = o + mm * 60, j = bi.get(Tn - 60); if (j == null || j < 400) return null;
  const kr = candle(m.t, Tn), kn = candle(m.t, Tn + 60); if (!kr || !kr[1] || !kr[2]) return null;
  const ya = kr[1], yb = kr[2], px = m1[j].c, strike = +m.k, aZ = atrMean(Tn) || 1;
  const i60 = lb(c60, Tn, 3600), zs = []; if (i60 < 0) return null; const ZK = zonesAt(lb(c15, c60[i60].t + 3600, 900), i60);
  if (ZK) zs.push(ZK.dem.near, ZK.dem.strong, ZK.sup.near, ZK.sup.strong);
  const K2 = zonesAt(lb(c15, Tn - 7200, 900), lb(c60, Tn - 7200, 3600)); if (K2) zs.push(K2.dem.near, K2.dem.strong, K2.sup.near, K2.sup.strong);
  if (!ZK && !K2) return null;
  let brk = 0; const r0 = j - 44; const anyC = f => { for (let q = Math.max(0, r0); q <= j; q++) if (f(m1[q].c)) return true; return false; };
  for (const z of zs) { if (!z) continue; if (px < z.bot - 0.05 * aZ && anyC(c => c >= z.bot)) { if (brk > 0) { brk = 9; break; } brk = -1; } else if (px > z.top + 0.05 * aZ && anyC(c => c <= z.top)) { if (brk < 0) { brk = 9; break; } brk = 1; } }
  if (brk === 9) brk = 0;
  const lean = brk || (px >= strike ? 1 : -1), W = scaled ? 4 : 1;
  let pv = 0, vv = 0; for (let q = j - 5 * W + 1; q <= j; q++) { pv += m1[q].v * Math.sign(m1[q].c - m1[q].o); vv += m1[q].v; } const press = vv ? pv / vv : 0, mom = Math.sign(px - m1[j - 3 * W].c);
  let ss = 0; for (let q = j - 59; q <= j; q++) { const r = Math.log(m1[q].c / m1[q - 1].c); ss += r * r; } const sd = Math.sqrt(ss / 60) * px, pUp = Phi((px - strike) / (sd * Math.sqrt(Math.max(1, 60 - mm)) + 1e-9));
  // last 3 candles: one-minute candles, or (scaled) 5-minute blocks ending now
  const step = scaled ? 5 : 1; let up3 = 0; for (let k = 0; k < 3; k++) { const cl = m1[j - k * step].c, op = m1[j - k * step - step + 1].o; if (Math.sign(cl - op) === lean) up3++; }
  const trend = scaled ? st60[lb(c60, Tn, 3600)] : st15[lb(c15, Tn, 900)];
  const ck = { pressure: press * lean > 0.1, continuation: up3 >= 2 && mom === lean, trend: trend === lean, line: (px - strike) * lean > 0 };
  const nOk = Object.values(ck).filter(Boolean).length;
  const gr = brk ? (nOk >= 3 ? 'A' : nOk === 2 ? 'B' : null) : nOk === 4 ? 'B' : nOk === 3 && mm >= 24 ? 'C' : null;
  const side = lean > 0 ? 'yes' : 'no', ask = side === 'yes' ? ya : +(1 - yb).toFixed(3), opp = side === 'yes' ? +(1 - yb).toFixed(3) : ya;
  const flipped = side === 'yes' ? pUp < 0.35 : pUp > 0.65;
  const askNext = kn && kn[1] && kn[2] ? (side === 'yes' ? kn[1] : +(1 - kn[2]).toFixed(3)) : null;
  return { gr, brk, nOk, lean, side, ask, opp, askNext, flipped, mm }; }

const bets = [], days = new Set(); let hours = 0;
for (const m of M) { if (!C[m.t] || C[m.t].length < 20 || (m.res !== 'yes' && m.res !== 'no')) continue; const o = Date.parse(m.c) / 1000 - 3600; if (bi.get(o) == null || bi.get(o) < 120 * 60 + 400) continue;
  let any = false; const took = [null, null];
  for (let mm = 8; mm <= 40; mm++) for (const v of [0, 1]) { if (took[v]) continue; const r = readAt(m, o, mm, v === 1); if (!r) continue; any = true;
    if (r.gr && r.ask >= 0.1 && r.ask <= 0.88 && !r.flipped) took[v] = r; }
  if (!any) continue; hours++; const day = new Date(o * 1000).toISOString().slice(0, 10); days.add(day);
  const mk = (r, tag) => { const win = r.side === m.res, n = Math.max(1, Math.floor(10 / r.ask)), pnl = (win ? n * (1 - r.ask) : -n * r.ask) - fee1(n, r.ask);
    const pO = r.opp, okO = pO >= 0.03 && pO <= 0.97, nO = okO ? Math.max(1, Math.floor(10 / pO)) : 0, pnlO = okO ? (!win ? nO * (1 - pO) : -nO * pO) - fee1(nO, pO) : null;
    let cN = null; if (r.askNext && r.askNext >= 0.03 && r.askNext <= 0.97) { const nn = Math.max(1, Math.floor(10 / r.askNext)); cN = 100 * ((win ? nn * (1 - r.askNext) : -nn * r.askNext) - fee1(nn, r.askNext)) / nn; }
    return { tag, t: o, day, h: hr(o), g: r.gr, brk: r.brk ? 1 : 0, mm: r.mm, ask: r.ask, win, n, pnl, c: 100 * pnl / n, cO: pnlO == null ? null : 100 * pnlO / nO, cN }; };
  if (took[0]) bets.push(mk(took[0], 'same')); if (took[1]) bets.push(mk(took[1], 'scaled')); }

const nDays = days.size, r1 = x => Math.round(x * 10) / 10, r2 = x => Math.round(x * 100) / 100, dayList = [...days].sort();
function stat(a) { if (!a.length) return { bets: 0 }; const w = a.filter(b => b.win).length, mean = a.reduce((x, b) => x + b.c, 0) / a.length;
  const withO = a.filter(b => b.cO != null), opp = withO.length ? withO.reduce((x, b) => x + b.cO, 0) / withO.length : null, rnd = withO.length ? withO.reduce((x, b) => x + (b.c + b.cO) / 2, 0) / withO.length : null;
  const withN = a.filter(b => b.cN != null), late = withN.length ? withN.reduce((x, b) => x + b.cN, 0) / withN.length : null;
  const byD = new Map(); for (const b of a) { const d = byD.get(b.day) || [0, 0]; d[0] += b.c; d[1]++; byD.set(b.day, d); }
  const dv = [...byD.values()].map(d => d[0]), dm = dv.reduce((x, y) => x + y, 0) / dv.length, ds = Math.sqrt(dv.reduce((x, y) => x + (y - dm) ** 2, 0) / Math.max(1, dv.length - 1)), t = ds ? dm / (ds / Math.sqrt(dv.length)) : 0;
  return { bets: a.length, perDay: r1(a.length / nDays), winPct: r1(100 * w / a.length), avgPrice: r1(100 * a.reduce((x, b) => x + b.ask, 0) / a.length), centsPerContract: r2(mean), flat10: r2(a.reduce((x, b) => x + b.pnl, 0)), oppositeSide: opp == null ? null : r2(opp), randomSide: rnd == null ? null : r2(rnd), oneMinuteLate: late == null ? null : r2(late), luckT: r2(t) }; }
const thirds = a => { const cut1 = dayList[Math.floor(dayList.length / 3)], cut2 = dayList[Math.floor(2 * dayList.length / 3)]; return [a.filter(b => b.day < cut1), a.filter(b => b.day >= cut1 && b.day < cut2), a.filter(b => b.day >= cut2)].map(x => { const q = stat(x); return { bets: q.bets, winPct: q.winPct ?? null, avgPrice: q.avgPrice ?? null, centsPerContract: q.centsPerContract ?? null }; }); };
const run10 = a => { let bal = 100, peak = 100, dd = 0, low = 100; for (const b of [...a].sort((x, y) => x.t - y.t)) { if (bal < 1) break; const n = Math.max(1, Math.floor(0.1 * bal / b.ask)); bal += (b.win ? n * (1 - b.ask) : -n * b.ask) - fee1(n, b.ask); peak = Math.max(peak, bal); low = Math.min(low, bal); dd = Math.max(dd, 1 - bal / peak); } return { end: r2(bal), low: r2(low), worstDropPct: r1(100 * dd) }; };
const grp = (name, a) => ({ name, ...stat(a), thirds: thirds(a) });
const sess = h => h < 3 || h >= 20 ? 'Asia' : h < 8 ? 'London' : h < 16 ? 'NY' : 'Eve';
const band = p => p < 0.4 ? 'under 40c' : p < 0.6 ? '40-59c' : p < 0.75 ? '60-74c' : '75-88c';
const verdictOf = a => { if (!a.bets) return 'NO BETS'; const pos3 = a.thirds.filter(x => x.centsPerContract > 0).length; return a.centsPerContract > 0 && pos3 === 3 && a.luckT >= 2 && a.centsPerContract > (a.randomSide ?? 0) ? 'EDGE' : a.centsPerContract > 0 && pos3 >= 2 ? 'UNPROVEN' : 'NO EDGE'; };
const plainOf = a => a.bets ? `${a.bets.toLocaleString()} bets in ${nDays} days (${a.perDay} a day): won ${a.winPct}% but paid ${a.avgPrice}c on average = ${a.centsPerContract >= 0 ? '+' : ''}${a.centsPerContract}c a contract after fees (random side ${a.randomSide}c). $100 at 10% a bet ended at $${a.run100.end}. In profit in ${a.thirds.filter(x => x.centsPerContract > 0).length} of 3 periods.` : 'no bets';
function version(tag, name) { const A = bets.filter(b => b.tag === tag), all = { ...grp(name, A), run100: run10(A) };
  return { name, all, verdict: verdictOf(all), plain: plainOf(all),
    byGrade: ['A', 'B', 'C'].map(g => grp('Grade ' + g, A.filter(b => b.g === g))),
    byBreak: [grp('Real zone break', A.filter(b => b.brk)), grp('No zone break (momentum only)', A.filter(b => !b.brk))],
    bySession: ['Asia', 'London', 'NY', 'Eve'].map(s => grp(s, A.filter(b => sess(b.h) === s))),
    byPrice: ['under 40c', '40-59c', '60-74c', '75-88c'].map(k => grp(k, A.filter(b => band(b.ask) === k))),
    byMinute: [[8, 15], [16, 23], [24, 31], [32, 40]].map(([a, z]) => grp(`minute ${a}-${z}`, A.filter(b => b.mm >= a && b.mm <= z))) }; }
const out = { updated: new Date().toISOString(), market: 'Kalshi 1-hour BTC (KXBTCD), the rung nearest the price when the hour started',
  note: 'BRK rules replayed on past Kalshi 1-hour markets at the real ask, fee included, one bet an hour (first minute 8-40 that grades), held to the result. Two versions fixed before the test: the 15-min reads as they are, and every read stretched x4. Not tuned on these days.',
  from: dayList[0], to: dayList.at(-1), days: nDays, hours, same: version('same', '15-min reads, 1-hour market'), scaled: version('scaled', 'Reads stretched x4, 1-hour market') };
// the paper stream may only be considered if a version shows an edge in EVERY period, past luck, ahead of a random side
out.verdict = [out.same.verdict, out.scaled.verdict].includes('EDGE') ? 'EDGE' : [out.same.verdict, out.scaled.verdict].includes('UNPROVEN') ? 'UNPROVEN' : 'NO EDGE';
fs.writeFileSync(ROOT + 'data/brk_hour_replay.json', JSON.stringify(out, null, 1));
const line = g => `${g.name.padEnd(36)} ${String(g.bets).padStart(5)} bets ${String(g.perDay ?? '').padStart(5)}/day  won ${String(g.winPct).padStart(5)}% at ${String(g.avgPrice).padStart(5)}c  ${String(g.centsPerContract).padStart(6)}c/contract  opp ${String(g.oppositeSide).padStart(6)}  rnd ${String(g.randomSide).padStart(6)}  late ${String(g.oneMinuteLate).padStart(6)}  t ${String(g.luckT).padStart(5)}  thirds ${(g.thirds || []).map(x => x.centsPerContract).join(' / ')}`;
console.log(out.from, '->', out.to, nDays, 'days', hours, 'hours');
for (const v of [out.same, out.scaled]) { console.log('\n== ' + v.name + ' ==', v.verdict, JSON.stringify(v.all.run100)); console.log(line(v.all)); for (const k of ['byGrade', 'byBreak', 'bySession', 'byPrice', 'byMinute']) for (const g of v[k]) console.log(line(g)); console.log(v.plain); }
