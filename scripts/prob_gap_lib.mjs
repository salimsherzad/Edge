// WHERE DOES KALSHI'S PRICE KNOW MORE THAN OUR PLAYER MODEL? (v13.66, Dec 31; target T1). Pure functions, also used by the self-test.
// Known so far: on the same lines Kalshi's price misses by less than our model (price + model mix, sportsbook anchor), and 24 new model
// inputs moved the model's error by about 1/50 of that gap. So before building input number 25 the robot now MEASURES where the gap sits:
// every graded Kalshi player line (data/sports/prob_prices/DATE.json.gz: model chance, ask, bid, what he got) is put into groups and the
// robot counts, per group, how much closer the price was than the model. The groups with far more than their share of the gap are where
// the next model work has to go. COUNTING ONLY: nothing here changes a chance, a pick, a ticket or a bet.
//
// RULES, ALL FIXED BEFORE THE FIRST RUN (Dec 31; do NOT tune after looking: a new group or cut-off = a new id):
//  miss = (chance - result)^2 with result 1 / 0; price = middle of ask and bid; gap of a line = model miss - price miss (+ = price closer).
//  What is known about the player comes from box scores BEFORE that day only (same reads as the model): expected minutes = his last 10
//  played games, newer ones count more (0.85 a game); needs 3+ earlier games, else the line is left out of the player groups.
//  Groups known BEFORE the game:
//   stat  = points / rebounds / assists / threes / PRA
//   band  = Kalshi's price: under 25c / 25-50c / 50-75c / 75c+
//   role  = starter (started 3+ of his last 5) / bench
//   mins  = expected minutes under 20 / 20-30 / 30+
//   mates = his team's regulars (18+ expected minutes, played for it within its last 5 games): none sat tonight / some sat but all of
//           them also missed the team's game before (old news) / at least one sat who played the game before (fresh news).
//           Who sat is read from the box score; almost always it was on the injury report before tip-off.
//   self  = he played his team's game before / he is back after missing it
//   sched = his team played yesterday / it did not
//   side  = our model 5+ points above the price / within 5 points / 5+ points below
//  Group known only AFTER the game (it shows WHAT KIND of thing the price knew, it can never be an input):
//   after = minutes he really played vs expected: under 75% / 75-125% / over 125%
//  A group is marked only when its gap differs from the gap of all other lines by a luck check counted per player-night (lines of one
//  player move together): FOUND = t 3+ and the same direction in both halves of the days; LIKELY = t 2+ and both halves. About 30
//  groups are checked, so one or two LIKELY marks by luck alone are normal: a mark is a place to look, never proof.
//  'extra' = the group's share of the whole gap minus its share of the lines (+ = the price's lead is concentrated there).
//  LEVEL (added Dec 31 AFTER the first run showed it, so it is an alarm and a plain count, not a test): per day the average chance our
//  model gave, the average price and how often the lines really hit, on the same lines. DRIFT alarm = on each of the last DRIFT.days
//  graded days the model's average was DRIFT.pts or more below (LOW) or above (HIGH) the price's average. Outcomes play no part in the
//  alarm, so one lucky or unlucky night cannot ring it.
const r4 = x => +x.toFixed(4), r3 = x => +x.toFixed(3), sum = a => a.reduce((s, v) => s + v, 0);
export const nk = s => String(s).normalize('NFD').replace(/[^a-zA-Z]/g, '').toLowerCase();
export const ID = 'G1', MIN_PRIOR = 3, REG_MIN = 18, MARK = { found: 3, likely: 2 }, DRIFT = { days: 5, pts: 0.02 };
export const FAMS = [
  { id: 'stat', q: 'Which stat?', when: 'before', keys: ['pts', 'reb', 'ast', 'tpm', 'pra'], names: { pts: 'Points', reb: 'Rebounds', ast: 'Assists', tpm: 'Threes', pra: 'Points + rebounds + assists' } },
  { id: 'band', q: 'How likely did Kalshi say?', when: 'before', keys: ['b0', 'b1', 'b2', 'b3'], names: { b0: 'Long shots (under 25¢)', b1: '25-50¢', b2: '50-75¢', b3: 'Favorites (75¢ and up)' } },
  { id: 'role', q: 'Starter or bench?', when: 'before', keys: ['st', 'bn'], names: { st: 'Starters', bn: 'Bench players' } },
  { id: 'mins', q: 'How much does he usually play?', when: 'before', keys: ['lo', 'mid', 'hi'], names: { lo: 'Under 20 minutes', mid: '20-30 minutes', hi: '30+ minutes' } },
  { id: 'mates', q: 'Were his regular teammates playing?', when: 'before', keys: ['none', 'old', 'fresh'], names: { none: 'All regulars played', old: 'Regulars out, but out before too', fresh: 'A regular sat who played the game before' } },
  { id: 'self', q: 'Did he play the game before?', when: 'before', keys: ['in', 'back'], names: { in: 'Played his team\'s last game', back: 'Back after missing it' } },
  { id: 'sched', q: 'Second night in a row?', when: 'before', keys: ['b2b', 'rest'], names: { b2b: 'His team played yesterday', rest: 'It did not' } },
  { id: 'side', q: 'Where did our model stand vs the price?', when: 'before', keys: ['hi', 'near', 'lo'], names: { hi: 'Model 5+ points ABOVE the price', near: 'Within 5 points', lo: 'Model 5+ points BELOW the price' } },
  { id: 'after', q: 'How many minutes did he really play? (known only after the game)', when: 'after', keys: ['less', 'usual', 'more'], names: { less: 'Far fewer than usual (under 75%)', usual: 'About his usual', more: 'Far more than usual (over 125%)' } }];
const dayBefore = d => new Date(Date.parse(d + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10);
const played = r => !r.dnp && r.min > 0;

// Everything the box scores say. rows = tracker rows (any order). Returns ctx(name, date) -> what was known before that day + his minutes that night.
export function index(rows) { const byP = new Map(), byT = new Map(), gm = new Map();
  for (const r of rows) { if (!r || !r.d || !r.tm || !r.g) continue; const k = r.tm + '|' + r.g; let G = gm.get(k); if (!G) { G = { d: r.d, g: r.g, on: new Set() }; gm.set(k, G); (byT.get(r.tm) || byT.set(r.tm, []).get(r.tm)).push(G); }
    if (!played(r)) continue; const n = nk(r.p); G.on.add(n); (byP.get(n) || byP.set(n, []).get(n)).push(r); }
  for (const a of byP.values()) a.sort((x, y) => x.d < y.d ? -1 : x.d > y.d ? 1 : 0); for (const a of byT.values()) a.sort((x, y) => x.d < y.d ? -1 : x.d > y.d ? 1 : 0);
  const before = (a, d) => { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m].d < d) lo = m + 1; else hi = m; } return lo; };   // rows dated before d
  const em = (a, n) => { let s = 0, w = 0; for (let i = n - 1, k = 0; i >= 0 && k < 10; i--, k++) { const ww = 0.85 ** k; s += ww * a[i].min; w += ww; } return w ? s / w : 0; };
  const regCache = new Map();
  const regulars = (tm, d) => { const key = tm + '|' + d; if (regCache.has(key)) return regCache.get(key); const tg = byT.get(tm) || [], n = before(tg, d), out = [];
    if (n) { const cut = tg[Math.max(0, n - 5)].d, seen = new Set(); for (let i = Math.max(0, n - 5); i < n; i++) for (const p of tg[i].on) seen.add(p);
      for (const p of seen) { const a = byP.get(p), k = before(a, d); if (!k) continue; const last = a[k - 1]; if (last.tm !== tm || last.d < cut) continue; if (em(a, k) >= REG_MIN) out.push(p); } }
    regCache.set(key, out); return out; };
  return function ctx(name, d) { const n = nk(name), a = byP.get(n); if (!a) return null; const k = before(a, d), now = a[k] && a[k].d === d ? a[k] : null; if (!now || k < MIN_PRIOR) return null;
    const e = em(a, k), st5 = a.slice(Math.max(0, k - 5), k), tm = now.tm, tg = byT.get(tm) || [], tn = before(tg, d), prev = tn ? tg[tn - 1] : null, tonight = tg[tn] && tg[tn].d === d ? tg[tn] : null; if (!(e > 0) || !tonight) return null;
    const regs = regulars(tm, d).filter(p => p !== n), out = regs.filter(p => !tonight.on.has(p)), fresh = prev ? out.filter(p => prev.on.has(p)) : [];
    return { tm, em: e, starter: sum(st5.map(r => r.st ? 1 : 0)) >= 3, out: out.length, fresh: fresh.length, back: !!prev && !prev.on.has(n), b2b: !!prev && prev.d === dayBefore(d), min: now.min, ratio: now.min / e }; }; }

// The groups one line belongs to. s = a price_blend_lib sample ({ stat, mid, m }); c = ctx(...) or null (then player groups are skipped).
export function groupsOf(s, c) { const g = { stat: s.stat, band: s.mid < 0.25 ? 'b0' : s.mid < 0.5 ? 'b1' : s.mid < 0.75 ? 'b2' : 'b3', side: s.m - s.mid >= 0.05 ? 'hi' : s.mid - s.m >= 0.05 ? 'lo' : 'near' };
  if (c) { g.role = c.starter ? 'st' : 'bn'; g.mins = c.em < 20 ? 'lo' : c.em < 30 ? 'mid' : 'hi'; g.mates = !c.out ? 'none' : c.fresh ? 'fresh' : 'old'; g.self = c.back ? 'back' : 'in'; g.sched = c.b2b ? 'b2b' : 'rest'; g.after = c.ratio < 0.75 ? 'less' : c.ratio > 1.25 ? 'more' : 'usual'; }
  return g; }

// mean and spread of per-player-night averages -> Welch t of group vs rest
const clusters = L => { const m = new Map(); for (const x of L) { const v = m.get(x.c) || [0, 0]; v[0] += x.gap; v[1]++; m.set(x.c, v); } return [...m.values()].map(v => v[0] / v[1]); };
const ms = a => { const n = a.length, m = n ? sum(a) / n : 0, v = n > 1 ? sum(a.map(x => (x - m) ** 2)) / (n - 1) : 0; return { n, m, v }; };
export function welch(A, B) { const a = ms(clusters(A)), b = ms(clusters(B)); if (a.n < 2 || b.n < 2) return 0; const se = Math.sqrt(a.v / a.n + b.v / b.n); return se > 1e-12 ? (a.m - b.m) / se : 0; }
const gapOf = L => L.length ? sum(L.map(x => x.gap)) / L.length : null;

// Level per day + the drift alarm. L rows carry m (model chance), p (price) and y (1 / 0).
export function level(L) { const by = new Map(); for (const x of L) { const v = by.get(x.d) || [0, 0, 0, 0]; v[0]++; v[1] += x.m; v[2] += x.p; v[3] += x.y; by.set(x.d, v); }
  const byDay = [...by.entries()].sort((a, b) => a[0] < b[0] ? -1 : 1).map(([date, v]) => ({ date, n: v[0], model: r3(v[1] / v[0]), price: r3(v[2] / v[0]), hit: r3(v[3] / v[0]), diff: r3((v[1] - v[2]) / v[0]) }));
  const last = byDay.slice(-DRIFT.days), full = last.length === DRIFT.days, drift = full && last.every(d => d.diff <= -DRIFT.pts) ? 'low' : full && last.every(d => d.diff >= DRIFT.pts) ? 'high' : '';
  const agg = X => { const n = sum(X.map(d => d.n)); return n ? { days: X.length, n, model: r3(sum(X.map(d => d.model * d.n)) / n), price: r3(sum(X.map(d => d.price * d.n)) / n), hit: r3(sum(X.map(d => d.hit * d.n)) / n) } : null; };
  let run = 0; for (let i = byDay.length - 1; i >= 0 && drift && (drift === 'low' ? byDay[i].diff <= -DRIFT.pts : byDay[i].diff >= DRIFT.pts); i--) run++;
  return { byDay, drift, run, since: drift ? byDay[byDay.length - run].date : null, last: agg(drift ? byDay.slice(-run) : last), before: agg(drift ? byDay.slice(0, -run) : byDay.slice(0, -DRIFT.days)) }; }

// The whole study. L = [{ d, c (player-night), gap, eM, eP, m, p, y, g: groupsOf }]. Halves = first / second half of the days.
export function study(L) { const days = [...new Set(L.map(x => x.d))].sort(), cutDay = days[Math.floor(days.length / 2)], tot = sum(L.map(x => x.gap));
  const one = (X, label) => ({ n: X.length, nights: new Set(X.map(x => x.c)).size, model: X.length ? r4(sum(X.map(x => x.eM)) / X.length) : null, price: X.length ? r4(sum(X.map(x => x.eP)) / X.length) : null, gap: X.length ? r4(gapOf(X)) : null, ...label });
  const all = one(L, {}); { const c = ms(clusters(L)); all.t = c.n > 1 && c.v > 0 ? +(c.m / Math.sqrt(c.v / c.n)).toFixed(2) : 0; all.half = days.length > 1 ? [gapOf(L.filter(x => x.d < cutDay)), gapOf(L.filter(x => x.d >= cutDay))].map(v => v == null ? null : r4(v)) : [null, all.gap]; }
  const fams = FAMS.map(F => { const base = L.filter(x => x.g[F.id] != null), bt = sum(base.map(x => x.gap));
    const rows = F.keys.map(k => { const A = base.filter(x => x.g[F.id] === k), B = base.filter(x => x.g[F.id] !== k), r = one(A, { key: k, name: F.names[k] }); if (!A.length) return { ...r, share: 0, part: null, extra: null, t: 0, half: [null, null], mark: '' };
      const dA = h => { const a = gapOf(A.filter(h)), b = gapOf(B.filter(h)); return a == null || b == null ? null : a - b; }, h = days.length > 1 ? [dA(x => x.d < cutDay), dA(x => x.d >= cutDay)] : [null, null], t = B.length ? welch(A, B) : 0;
      const same = h[0] != null && h[1] != null && Math.sign(h[0]) === Math.sign(h[1]) && Math.sign(h[0]) === Math.sign(t) && h[0] !== 0, lvl = same && Math.abs(t) >= MARK.found ? 'found' : same && Math.abs(t) >= MARK.likely ? 'likely' : '';
      const share = A.length / base.length, part = bt > 0 ? sum(A.map(x => x.gap)) / bt : null;
      return { ...r, share: r3(share), part: part == null ? null : r3(part), extra: part == null ? null : r3(part - share), t: +t.toFixed(2), half: h.map(v => v == null ? null : r4(v)), mark: lvl ? (t > 0 ? 'more-' : 'less-') + lvl : '' }; });
    return { id: F.id, q: F.q, when: F.when, n: base.length, rows }; });
  return { id: ID, days: days.length, from: days[0] || null, to: days.at(-1) || null, all, total: r4(tot), fams, level: level(L) }; }

// Plain words for the phone. S = study(...) result.
export function words(S) { if (!S.all.n) return 'No graded Kalshi lines yet.'; const a = S.all, lead = a.gap > 0;
  const head = lead ? `On ${a.n.toLocaleString()} graded lines (${S.days} days) Kalshi's price missed by less than our model (${(a.price * 100).toFixed(2)} vs ${(a.model * 100).toFixed(2)}, lower is better).` : `On ${a.n.toLocaleString()} graded lines (${S.days} days) our model missed by no more than Kalshi's price (${(a.model * 100).toFixed(2)} vs ${(a.price * 100).toFixed(2)}).`;
  const marks = []; for (const F of S.fams) for (const r of F.rows) if (/^more-/.test(r.mark)) marks.push({ F, r });
  // 'band' and 'side' are left out of the sentence: mid-priced lines always carry more of any gap, and where model and price agree there is no gap to share
  const PL = ['stat', 'role', 'mins', 'mates', 'self', 'sched']; marks.sort((x, y) => Math.abs(y.r.t) - Math.abs(x.r.t)); const top = marks.filter(x => PL.includes(x.F.id)).slice(0, 3), aft = marks.find(x => x.F.when === 'after');
  const pc = v => Math.round(100 * v) + '%', QN = { stat: 'which stat', role: 'starter or bench', mins: 'usual minutes', mates: 'teammates out', self: 'back from a missed game', sched: 'second night in a row' };
  const quiet = S.fams.filter(F => PL.includes(F.id) && !F.rows.some(r => r.mark)).map(F => QN[F.id]);
  const t1 = top.length ? ' Kinds of lines where the price is further ahead: ' + top.map(x => `${x.r.name.toLowerCase()} (${pc(x.r.share)} of the lines, ${x.r.part == null ? '-' : pc(x.r.part)} of the gap${/likely/.test(x.r.mark) ? ', likely' : ''})`).join('; ') + '.' + (quiet.length ? ' No difference found for: ' + quiet.join(', ') + '.' : '') : lead ? ' No kind of player or game known before tip-off stands out: the price is ahead by about the same everywhere.' : '';
  const sd = S.fams.find(F => F.id === 'side'), lo = sd && sd.rows.find(r => r.key === 'lo'), hi = sd && sd.rows.find(r => r.key === 'hi');
  const t15 = lead && lo && hi && lo.n && hi.n && lo.gap > 0 && hi.gap > 0 ? ` Where the two were 5+ points apart the price was the closer one both ways: when our model was lower (${pc(lo.share)} of the lines, ${lo.part == null ? '-' : pc(lo.part)} of the gap) and when it was higher (${pc(hi.share)}, ${hi.part == null ? '-' : pc(hi.part)}).` : '';
  const t2 = aft ? ` After the game: a big part sits in nights he played ${aft.r.key === 'less' ? 'far fewer' : aft.r.key === 'more' ? 'far more' : 'his usual'} minutes than usual (${pc(aft.r.share)} of the lines, ${aft.r.part == null ? '-' : pc(aft.r.part)} of the gap), so the price knows more than we do about who is about to play ${aft.r.key === 'less' ? 'less' : 'more'}.` : '';
  const V = S.level, pt = v => Math.round(100 * v), t3 = V && V.drift && V.last ? ` ALARM: on each of the last ${V.run} graded days (since ${V.since.slice(5)}) our model's chances were too ${V.drift}: it said ${pt(V.last.model)}% on average, the price ${pt(V.last.price)}%, and ${pt(V.last.hit)}% really hit.` : '';
  return head + t1 + t15 + t2 + t3; }
