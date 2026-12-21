// Rules for the price + model blend (scripts/price_blend.mjs). Pure functions, also used by the self-test.
// Question: does our player model know ANYTHING that Kalshi's price does not already know? If yes, a mix of the two must forecast
// better than the price alone on days it never saw, and only then can a "value" bet exist.
// A graded row (data/sports/prob_prices/DATE.json.gz) = [player, stat, line, model chance of YES, YES ask, YES bid, what he got (null = void)].
// The mix: chance = 1 / (1 + exp(-(a + b * logit(price) + c * logit(model)))), price = middle of ask and bid.
// a, b, c are fitted ONLY on earlier days (walk-forward). c is "how much the model adds on top of the price"; c = 0 -> nothing.
import { fee, sides } from './price_study_lib.mjs';
const clamp = p => Math.min(0.985, Math.max(0.015, p)), logit = p => Math.log(p / (1 - p)), sig = z => 1 / (1 + Math.exp(-z));
const r3 = x => +x.toFixed(3), r4 = x => +x.toFixed(4), sum = a => a.reduce((s, v) => s + v, 0);
export const MIN_FIT = 1500;          // graded lines needed before a mix is fitted at all
export const RIDGE = 1e-3;
// FROZEN forward tests (set Dec 18; a new number = a new id). The mix is always the one fitted on EARLIER days only.
//   M1 / M3 = buy the side (YES at the ask or NO at 1 - bid) the mix gives 1 / 3+ points more than its full cost (fee included).
// The mix stays close to the price, so bigger gaps almost never happen: the two levels were picked from how OFTEN they fire on Dec 15-17
// (about 45 and 4 bets a day), before looking at what any of them paid.
export const TESTS = [
  { id: 'M1', need: 0.01, label: 'Buy the side the mix puts 1+ point above its cost' },
  { id: 'M3', need: 0.03, label: 'Buy the side the mix puts 3+ points above its cost' }];
// Every day up to Dec 17 was looked at when these rules were written -> only days from FRESH_FROM on can prove anything.
export const FRESH_FROM = '2026-12-18';
export const NEED = { bets: 300, days: 10, t: 2 };
// One usable sample per graded row with both prices: y, the two inputs, the day and the player-day (lines of one player move together).
export function sample(date, r) { const [player, stat, line, m, ask, bid, got] = r; if (got == null || !(m >= 0 && m <= 1) || !(ask > 0 && ask < 1) || !(bid > 0 && bid < 1) || bid > ask) return null;
  const mid = (ask + bid) / 2; return { d: date, c: date + '|' + player, stat, y: got >= line ? 1 : 0, mid, m, lp: logit(clamp(mid)), lm: logit(clamp(m)), r }; }
const solve3 = (A, g) => { const M = A.map((row, i) => [...row, g[i]]); for (let i = 0; i < 3; i++) { let p = i; for (let k = i + 1; k < 3; k++) if (Math.abs(M[k][i]) > Math.abs(M[p][i])) p = k; [M[i], M[p]] = [M[p], M[i]]; if (Math.abs(M[i][i]) < 1e-12) return null;
  for (let k = 0; k < 3; k++) if (k !== i) { const f = M[k][i] / M[i][i]; for (let j = i; j < 4; j++) M[k][j] -= f * M[i][j]; } } return [0, 1, 2].map(i => M[i][3] / M[i][i]); };
const inv3 = A => { const cols = [0, 1, 2].map(j => solve3(A, [0, 1, 2].map(i => i === j ? 1 : 0))); if (cols.some(c => !c)) return null; return [0, 1, 2].map(i => [0, 1, 2].map(j => cols[j][i])); };
// Logistic fit (Newton steps, tiny ridge toward "price alone": a = 0, b = 1, c = 0). Returns { a, b, c, t } where t = c over its
// standard error counted by player-day (sandwich), or null when there is too little data.
export function fit(S) { if (S.length < 50) return null; let w = [0, 1, 0]; const X = S.map(s => [1, s.lp, s.lm]), prior = [0, 1, 0];
  for (let it = 0; it < 30; it++) { const H = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], g = [0, 0, 0];
    for (let n = 0; n < S.length; n++) { const x = X[n], p = sig(w[0] * x[0] + w[1] * x[1] + w[2] * x[2]), e = S[n].y - p, v = Math.max(p * (1 - p), 1e-6); for (let i = 0; i < 3; i++) { g[i] += e * x[i]; for (let j = 0; j < 3; j++) H[i][j] += v * x[i] * x[j]; } }
    for (let i = 0; i < 3; i++) { g[i] -= RIDGE * S.length * (w[i] - prior[i]); H[i][i] += RIDGE * S.length; }
    const st = solve3(H, g); if (!st) return null; w = w.map((v, i) => v + st[i]); if (Math.max(...st.map(Math.abs)) < 1e-8) break; }
  if (w.some(v => !isFinite(v))) return null;
  // cluster-robust (player-day) standard error of c
  const H = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], G = {}; for (let n = 0; n < S.length; n++) { const x = X[n], p = sig(w[0] * x[0] + w[1] * x[1] + w[2] * x[2]), e = S[n].y - p, v = Math.max(p * (1 - p), 1e-6), gc = G[S[n].c] || (G[S[n].c] = [0, 0, 0]); for (let i = 0; i < 3; i++) { gc[i] += e * x[i]; for (let j = 0; j < 3; j++) H[i][j] += v * x[i] * x[j]; } }
  const Hi = inv3(H); let t = 0; if (Hi) { const B = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; for (const gc of Object.values(G)) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) B[i][j] += gc[i] * gc[j];
    let v = 0; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) v += Hi[2][i] * B[i][j] * Hi[j][2]; t = v > 0 ? w[2] / Math.sqrt(v) : 0; }
  return { a: r4(w[0]), b: r4(w[1]), c: r4(w[2]), t: +t.toFixed(2), n: S.length }; }
export const mix = (F, mid, m) => sig(F.a + F.b * logit(clamp(mid)) + F.c * logit(clamp(m)));
// The model's share in the mix, in plain words: 0 = the price says it all, 0.5 = both count the same.
export const share = F => { const b = Math.max(F.b, 0), c = Math.max(F.c, 0); return b + c > 0 ? r3(c / (b + c)) : 0; };
// The bet a test makes on one graded row with the mix chance q, or null. ctl = the other side of the same line.
export function betFor(T, r, q) { const s = sides(r); if (!s) return null; const ey = s.yes ? q - s.yes.cost : -9, en = s.no ? 1 - q - s.no.cost : -9, side = ey >= en ? 'yes' : 'no', a = s[side], b = s[side === 'yes' ? 'no' : 'yes'], e = Math.max(ey, en);
  if (!a || !(e >= T.need - 1e-9)) return null; return { side, win: a.win, pnl: a.pnl, cost: a.cost, ctl: b ? b.pnl : null }; }
function tally(bets) { const n = bets.length, dl = [...new Set(bets.map(b => b.d))].sort(), roi = n ? sum(bets.map(b => b.pnl)) / n : null, cb = bets.filter(b => b.ctl != null), ctl = cb.length ? sum(cb.map(b => b.ctl)) / cb.length : null;
  const mid = dl[Math.floor(dl.length / 2)], h1 = bets.filter(b => b.d < mid), h2 = bets.filter(b => b.d >= mid), hr = h => h.length ? r4(sum(h.map(b => b.pnl)) / h.length) : null;
  const cl = {}; for (const b of bets) cl[b.c] = (cl[b.c] || 0) + b.pnl; const cv = Object.values(cl), cm = cv.length ? sum(cv) / cv.length : 0, sd = cv.length > 1 ? Math.sqrt(sum(cv.map(v => (v - cm) ** 2)) / (cv.length - 1)) : 0, t = sd > 1e-9 ? cm / (sd / Math.sqrt(cv.length)) : 0;
  return { n, days: dl.length, players: cv.length, yes: bets.filter(b => b.side === 'yes').length, won: n ? r3(sum(bets.map(b => b.win)) / n) : null, paid: n ? r3(sum(bets.map(b => b.cost)) / n) : null, roi: roi == null ? null : r4(roi), half: dl.length > 1 ? [hr(h1), hr(h2)] : [null, hr(h2)], ctl: ctl == null ? null : r4(ctl), t: +t.toFixed(2) }; }
const errs = (S, f) => S.length ? r4(sum(S.map(s => (f(s) - s.y) ** 2)) / S.length) : null;
// The whole study. days = [{ date, rows }]. Every forecast for a day comes from a mix fitted on the days before it.
// opt.trainFrom (v12.92, used by scripts/book_anchor_lib.mjs only): once the earlier days dated trainFrom or later hold MIN_FIT lines, the mix
// is fitted on those days alone (older days were saved a less exact way). Without it nothing changes.
export function buildBlend(days, freshFrom = FRESH_FROM, opt = {}) { days = [...days].sort((a, b) => a.date < b.date ? -1 : 1);
  const pick = xs => { if (!opt.trainFrom) return xs; const s = xs.filter(x => x.date >= opt.trainFrom); return s.reduce((n, x) => n + x.S.length, 0) >= MIN_FIT ? s : xs; };
  const per = days.map(d => ({ date: d.date, S: d.rows.map(r => sample(d.date, r)).filter(Boolean) })), fwd = [], byDay = [];
  for (let i = 0; i < per.length; i++) { const train = pick(per.slice(0, i)).flatMap(x => x.S); if (train.length < MIN_FIT || !per[i].S.length) continue; const F = fit(train); if (!F) continue;
    const S = per[i].S.map(s => ({ ...s, q: mix(F, s.mid, s.m) })); fwd.push(...S);
    byDay.push({ date: per[i].date, n: S.length, price: errs(S, s => s.mid), model: errs(S, s => s.m), mix: errs(S, s => s.q), share: share(F), c: F.c, t: F.t, fresh: per[i].date >= freshFrom ? 1 : 0 }); }
  const all = per.flatMap(x => x.S), now = all.length >= MIN_FIT ? fit(pick(per).flatMap(x => x.S)) : null, fr = fwd.filter(s => s.d >= freshFrom), fd = byDay.filter(d => d.fresh), mid = fd.length ? fd[Math.floor(fd.length / 2)].date : null;
  const part = S => ({ n: S.length, price: errs(S, s => s.mid), model: errs(S, s => s.m), mix: errs(S, s => s.q) });
  const stats = {}; for (const s of fwd) (stats[s.stat] = stats[s.stat] || []).push(s);
  const tests = TESTS.map(T => { const bets = []; for (const s of fwd) { const b = betFor(T, s.r, s.q); if (b) bets.push({ ...b, d: s.d, c: s.c }); }
    const A = tally(bets), Fz = tally(bets.filter(b => b.d >= freshFrom)), enough = Fz.n >= NEED.bets && Fz.days >= NEED.days;
    const status = enough && Fz.roi > 0 && Fz.half[0] > 0 && Fz.half[1] > 0 && (Fz.ctl == null || Fz.roi > Fz.ctl) && Fz.t >= NEED.t ? 'proven' : enough && Fz.roi < 0 && Fz.t <= -NEED.t ? 'dropped' : 'testing';
    return { id: T.id, need: T.need, label: T.label, status, all: A, fresh: Fz }; });
  // Is the mix a better forecast than the price alone? PROVEN = 10+ fresh days, lower error than the price on the fresh days as a whole,
  // in both halves and on 7 of every 10 days, and the model's weight clearly above zero (t >= 2 by player-day) on all the data.
  const F = part(fr), h1 = part(fr.filter(s => s.d < mid)), h2 = part(fr.filter(s => s.d >= mid)), wonDays = fd.filter(d => d.mix < d.price).length;
  const better = fd.length >= NEED.days && F.mix < F.price && h1.mix < h1.price && h2.mix < h2.price && wonDays >= 0.7 * fd.length && now && now.t >= NEED.t;
  const worse = fd.length >= NEED.days && F.mix >= F.price && wonDays <= 0.3 * fd.length;
  const status = better ? 'proven' : worse ? 'dropped' : 'testing', A = part(fwd), sh = now ? share(now) : null;
  const verdict = !now ? `Collecting: ${all.length} of ${MIN_FIT} graded lines needed before the mix is fitted.`
    : status === 'proven' ? `PROVEN on ${fd.length} new days: price and model together forecast better than Kalshi's price alone. Our model counts for ${Math.round(sh * 100)}% of the mix.`
    : status === 'dropped' ? `After ${fd.length} new days the mix is no better than Kalshi's price alone: our model adds nothing the price does not already know.`
    : `In test: ${fd.length} of ${NEED.days} new days. On the ${byDay.length} past day${byDay.length === 1 ? '' : 's'} checked the mix was ${A.mix < A.price ? 'a little closer than' : 'no closer than'} the price alone (${byDay.filter(d => d.mix < d.price).length} of ${byDay.length} days); our model counts for ${Math.round(sh * 100)}% of the mix${now.t >= 2 ? '' : ', which could still be luck'}.`;
  return { days: days.length, from: days.length ? days[0].date : null, to: days.length ? days[days.length - 1].date : null, lines: all.length, freshFrom, freshDays: fd.length, need: NEED,
    now: now && { ...now, share: sh }, status, wonDays: byDay.filter(d => d.mix < d.price).length, checkedDays: byDay.length, fwd: A, fresh: { ...F, half: [h1, h2], wonDays }, byDay,
    byStat: Object.fromEntries(Object.entries(stats).map(([k, S]) => [k, part(S)])), tests, verdict }; }
// Tonight: every listed Kalshi line that also has a model chance -> the mix chance and how far each side sits above its cost.
// props = kalshi_props.json props (player -> stat -> [[line, ask, bid]]), chances = (player, stat, line) -> model chance or null.
export function tonight(F, props, chance) { const out = []; if (!F) return out;
  for (const [player, st] of Object.entries(props || {})) for (const [stat, rows] of Object.entries(st)) for (const [line, ask, bid] of rows) { const m = chance(player, stat, line); if (m == null || !(ask > 0 && ask < 1) || !(bid > 0 && bid < 1) || bid > ask) continue;
    const q = mix(F, (ask + bid) / 2, m), cy = ask + fee(ask), pn = 1 - bid, cn = pn + fee(pn), ey = q - cy, en = 1 - q - cn, side = ey >= en ? 'yes' : 'no';
    out.push({ player, stat, line, side, q: r3(side === 'yes' ? q : 1 - q), cost: r3(side === 'yes' ? cy : cn), edge: r3(Math.max(ey, en)), m: r3(side === 'yes' ? m : 1 - m) }); }
  return out.sort((a, b) => b.edge - a.edge); }
