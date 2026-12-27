// NHL PLAYER CHANCES, the sums (v13.39, Dec 27, Fable builder, targets T0 "other leagues" + T1). Pure functions, no network.
// For every skater in a game: the chance he reaches a target (shots on goal 2+ / 3+ / 4+, a point, a goal, an assist) THAT night, from
// what was known before the game only: his own numbers (last 40 / 10 / 5 games), ice time and power-play time lately vs before, the
// opponent's shots / goals allowed so far this season, home / away, back-to-back for either team, the money line and the game total.
// One small Poisson model per stat (expected count), then the chance of "k or more", then a 2-number straightening per target, all
// learned from EARLIER games only. SHADOW: it shows chances and keeps an honest record; it picks nothing and bets nothing.
// Past test: research/nhl_prob/test.mjs. Robot: scripts/nhl_prob.mjs. Tested in scripts/selftest.mjs.
import { P } from './nhl_box.mjs';
export const STATS = ['s', 'pts', 'g', 'a'];
export const LINES = { s: [2, 3, 4], pts: [1], g: [1], a: [1] }; // the targets the model is scored on ("k or more")
export const WORD = { s: 'shots on goal', pts: 'point', g: 'goal', a: 'assist' };
export const MINPRIOR = 10; // a player needs 10+ earlier games on file
export const NFEAT = 14;
const dayBefore = d => new Date(Date.parse(d + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10);
const statOf = (r, k) => (k === 's' ? r[P.s] : k === 'g' ? r[P.g] : k === 'a' ? r[P.a] : r[P.g] + r[P.a]);
// money line -> the home team's chance to win (no vig removed; a rough read of who is the favorite)
export const mlProb = ml => (ml == null ? 0.5 : ml < 0 ? -ml / (-ml + 100) : 100 / (ml + 100));

// A running book of everything known so far (players' past games, each team's season totals and last game day).
export function newBook() { return { pl: new Map(), tm: new Map(), lg: new Map() }; }
const teamKey = (id, s) => id + ':' + s;
// what the model needs about one skater before a game: sums over his last 40 / 10 / 5 games (any season, newest last in h)
export function aggOf(h) { const n = h.length, o = { n }; for (const [nm, w] of [['L', 40], ['M', 10], ['S', 5]]) { const a = h.slice(-w), x = { n: a.length, toi: 0, pp: 0, s: 0, pts: 0, g: 0, a: 0 }; for (const e of a) { x.toi += e.toi; x.pp += e.pp; x.s += e.s; x.pts += e.pts; x.g += e.g; x.a += e.a; } o[nm] = x; }
  o.last40 = h.slice(-40); o.last10 = o.last40.slice(-10); o.lastDay = n ? h[n - 1].d : null; return o; }
// the game's setting for one side, known before the puck drops. opp = the opponent's season so far.
export function ctxOf(book, season, meId, opId, home, day, ln) { const op = book.tm.get(teamKey(opId, season)), me = book.tm.get(teamKey(meId, season)), lg = book.lg.get(season), yest = dayBefore(day);
  const lgS = lg && lg.n >= 40 ? lg.s / lg.n : 28, lgG = lg && lg.n >= 40 ? lg.g / lg.n : 3;
  const sa = op ? (op.sa + 10 * lgS) / (op.n + 10) : lgS, ga = op ? (op.ga + 10 * lgG) / (op.n + 10) : lgG; // pulled toward the league until 10 games
  const hp = ln && ln[0] != null ? mlProb(ln[0]) : 0.5;
  return { home: home ? 1 : 0, b2b: me && me.last === yest ? 1 : 0, ob2b: op && op.last === yest ? 1 : 0, sa: Math.log(sa / lgS), ga: Math.log(ga / lgG), fav: ln && ln[0] != null ? (home ? hp : 1 - hp) - 0.5 : 0, tot: ln && ln[1] != null ? ln[1] - 6 : 0 }; }
// add one finished game to the book (call AFTER its rows were made)
export function addGame(book, g) { const sh = [0, 0]; for (const r of g.p) sh[r[P.ti]] += r[P.s];
  for (let i = 0; i < 2; i++) { const k = teamKey(g.tm[i][0], g.s), o = book.tm.get(k) || { n: 0, sa: 0, ga: 0, last: null }; if (g.t === 2) { o.n++; o.sa += sh[1 - i]; o.ga += g.tm[1 - i][2]; } o.last = g.d; book.tm.set(k, o); }
  if (g.t === 2) { const l = book.lg.get(g.s) || { n: 0, s: 0, g: 0 }; l.n += 2; l.s += sh[0] + sh[1]; l.g += g.tm[0][2] + g.tm[1][2]; book.lg.set(g.s, l); }
  for (const r of g.p) { let h = book.pl.get(r[P.id]); if (!h) book.pl.set(r[P.id], (h = [])); h.push({ d: g.d, toi: r[P.toi], pp: r[P.pp], s: r[P.s], g: r[P.g], a: r[P.a], pts: r[P.g] + r[P.a] }); if (h.length > 45) h.shift(); } }
// Every skater-game with 10+ earlier games, oldest first: what was known before + what happened. games = oldest first.
export function buildRows(games) { const book = newBook(), rows = [];
  for (const g of games) { for (const r of g.p) { const h = book.pl.get(r[P.id]); if (!h || h.length < MINPRIOR) continue; const ti = r[P.ti], me = g.tm[ti], op = g.tm[1 - ti];
      rows.push({ d: g.d, gid: g.id, id: r[P.id], D: r[P.d] ? 1 : 0, po: g.t === 3 ? 1 : 0, agg: aggOf(h), ctx: ctxOf(book, g.s, me[0], op[0], !!me[3], g.d, g.ln), y: { s: r[P.s], pts: r[P.g] + r[P.a], g: r[P.g], a: r[P.a] } }); }
    addGame(book, g); }
  return { rows, book }; }

// ---------- the model ----------
// inputs for one stat: his long level (pulled toward the role's average), last 10 and last 5 next to it, ice-time and power-play
// trend, defenseman, the opponent, home, back-to-backs, favorite, game total, a long break
const shr = (sum, n, prior, m) => (sum + m * prior) / (n + m);
export function xOf(row, k, prior) { const a = row.agg, pr = prior[k][row.D], L = shr(a.L[k], a.L.n, pr, 8), x = new Array(NFEAT);
  const toiL = a.L.toi / Math.max(1, a.L.n), toiS = a.S.toi / Math.max(1, a.S.n), ppL = a.L.pp / Math.max(1, a.L.n), ppS = a.S.pp / Math.max(1, a.S.n);
  const gap = a.lastDay ? (Date.parse(row.d) - Date.parse(a.lastDay)) / 864e5 : 0;
  x[0] = 1; x[1] = Math.log(L); x[2] = Math.log(shr(a.M[k], a.M.n, L, 10) / L); x[3] = Math.log(shr(a.S[k], a.S.n, L, 10) / L);
  x[4] = Math.log((toiS + 60) / (toiL + 60)); x[5] = Math.log((ppS + 30) / (ppL + 30)); x[6] = row.D;
  x[7] = k === 's' ? row.ctx.sa : row.ctx.ga; x[8] = row.ctx.home; x[9] = row.ctx.b2b; x[10] = row.ctx.ob2b; x[11] = row.ctx.fav; x[12] = row.ctx.tot; x[13] = gap > 10 ? 1 : 0;
  return x; }
// solve A w = b (small, symmetric)
function solve(A, b) { const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) { let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(M[j][i]) > Math.abs(M[p][i])) p = j; [M[i], M[p]] = [M[p], M[i]]; const d = M[i][i] || 1e-12; for (let j = i; j <= n; j++) M[i][j] /= d;
    for (let j = 0; j < n; j++) if (j !== i) { const f = M[j][i]; if (f) for (let c = i; c <= n; c++) M[j][c] -= f * M[i][c]; } }
  return M.map(r => r[n]); }
// Poisson regression (log link) by Newton steps, a light pull toward zero on everything but the first two weights
function fitPoisson(X, y, iters = 12) { const n = NFEAT, w = new Array(n).fill(0); w[1] = 1; let mean = 0; for (const v of y) mean += v; mean /= Math.max(1, y.length);
  for (let it = 0; it < iters; it++) { const A = Array.from({ length: n }, () => new Array(n).fill(0)), g = new Array(n).fill(0);
    for (let r = 0; r < X.length; r++) { const x = X[r]; let e = 0; for (let j = 0; j < n; j++) e += w[j] * x[j]; const mu = Math.exp(Math.max(-8, Math.min(4, e))), d = y[r] - mu; for (let j = 0; j < n; j++) { g[j] += d * x[j]; const xj = mu * x[j]; for (let c = j; c < n; c++) A[j][c] += xj * x[c]; } }
    for (let j = 0; j < n; j++) { for (let c = 0; c < j; c++) A[j][c] = A[c][j]; if (j >= 2) { A[j][j] += 2; g[j] -= 2 * w[j]; } A[j][j] += 1e-9; }
    const st = solve(A, g); let big = 0; for (let j = 0; j < n; j++) { w[j] += st[j]; big = Math.max(big, Math.abs(st[j])); } if (big < 1e-7) break; }
  return w; }
export const muOf = (w, x) => { let e = 0; for (let j = 0; j < x.length; j++) e += w[j] * x[j]; return Math.exp(Math.max(-8, Math.min(4, e))); };
// chance of k or more when the count is Poisson with mean mu
export function pAtLeast(mu, k) { let term = Math.exp(-mu), cdf = 0; for (let i = 0; i < k; i++) { cdf += term; term *= mu / (i + 1); } return Math.min(1 - 1e-6, Math.max(1e-6, 1 - cdf)); }
const lgt = p => Math.log(p / (1 - p)), sig = z => 1 / (1 + Math.exp(-z));
// straighten the Poisson chance for one target: chance = sig(a + b * logit(poisson chance)), 2 numbers
export function fitCal(ps, ys) { let a = 0, b = 1; for (let it = 0; it < 25; it++) { let g0 = 0, g1 = 0, h00 = 1e-9, h01 = 0, h11 = 1e-9; for (let i = 0; i < ps.length; i++) { const z = lgt(ps[i]), p = sig(a + b * z), d = ys[i] - p, v = p * (1 - p); g0 += d; g1 += d * z; h00 += v; h01 += v * z; h11 += v * z * z; }
    const det = h00 * h11 - h01 * h01; if (!(Math.abs(det) > 1e-12)) break; const da = (g0 * h11 - g1 * h01) / det, db = (g1 * h00 - g0 * h01) / det; a += da; b += db; if (Math.abs(da) + Math.abs(db) < 1e-8) break; }
  return [a, b]; }
// Learn everything from rows (all of them EARLIER than whatever will be predicted).
export function fit(rows) { const prior = {}, w = {}, cal = {};
  for (const k of STATS) { const s = [0, 0], n = [0, 0]; for (const r of rows) { s[r.D] += r.y[k]; n[r.D]++; } prior[k] = [Math.max(0.02, s[0] / Math.max(1, n[0])), Math.max(0.02, s[1] / Math.max(1, n[1]))]; }
  for (const k of STATS) { const X = rows.map(r => xOf(r, k, prior)), y = rows.map(r => r.y[k]); w[k] = fitPoisson(X, y); cal[k] = {};
    for (const t of LINES[k]) cal[k][t] = fitCal(X.map(x => pAtLeast(muOf(w[k], x), t)), y.map(v => (v >= t ? 1 : 0))); }
  return { prior, w, cal, n: rows.length }; }
// the model's chance that this row's player reaches "t or more" of stat k
export function chance(model, row, k, t) { const mu = muOf(model.w[k], xOf(row, k, model.prior)), c = model.cal[k][t], p = pAtLeast(mu, t); return c ? sig(c[0] + c[1] * lgt(p)) : p; }
// THE COUNTING RULE the model is measured against (what the cards show today): how often he reached it in his last 10 games
export const countRule = (row, k, t) => { const a = row.agg.last10; return a.filter(e => e[k] >= t).length / Math.max(1, a.length); };
// a stronger yardstick: the same count over his last 40 games
export const countLong = (row, k, t) => { const a = row.agg.last40; return a.filter(e => e[k] >= t).length / Math.max(1, a.length); };
// tie-break for the counting rule's list: his last-40 average of the stat
export const countTie = (row, k) => row.agg.L[k] / Math.max(1, row.agg.L.n);

// ---------- scoring (the past test and the live record use the same sums) ----------
// legs = [{ day, p (model), c (counting rule), tie, y 0/1 }]. Error = average squared miss (lower is better).
export function score(legs, top = 20) { const o = { n: legs.length, errM: 0, errC: 0, errL: 0, hit: 0 }; if (!legs.length) return o; for (const l of legs) { o.errM += (l.p - l.y) ** 2; o.errC += (l.c - l.y) ** 2; o.errL += ((l.c40 == null ? l.c : l.c40) - l.y) ** 2; o.hit += l.y; }
  o.errM /= o.n; o.errC /= o.n; o.errL /= o.n; o.base = o.hit / o.n; delete o.hit;
  const by = new Map(); for (const l of legs) { if (!by.has(l.day)) by.set(l.day, []); by.get(l.day).push(l); }
  let mN = 0, mH = 0, cN = 0, cH = 0, better = 0, worse = 0; for (const a of by.values()) { if (a.length < top * 2) continue; const m = [...a].sort((x, y) => y.p - x.p).slice(0, top), c = [...a].sort((x, y) => y.c - x.c || y.tie - x.tie).slice(0, top), mh = m.filter(l => l.y).length, ch = c.filter(l => l.y).length; mN += top; cN += top; mH += mh; cH += ch; if (mh > ch) better++; else if (mh < ch) worse++; }
  o.days = by.size; o.topM = mN ? mH / mN : null; o.topC = cN ? cH / cN : null; o.topN = mN; o.daysBetter = better; o.daysWorse = worse; return o; }
// "when it said X%, how often did it happen": bands of 10 points
export function bands(legs, key = 'p') { const B = Array.from({ length: 10 }, () => ({ n: 0, said: 0, hit: 0 })); for (const l of legs) { const b = B[Math.min(9, Math.floor(l[key] * 10))]; b.n++; b.said += l[key]; b.hit += l.y; }
  return B.map((b, i) => (b.n ? { band: i * 10 + '-' + (i * 10 + 10) + '%', n: b.n, said: +(b.said / b.n).toFixed(3), hit: +(b.hit / b.n).toFixed(3) } : null)).filter(Boolean); }
export function legsOf(model, rows) { const out = []; for (const r of rows) for (const k of STATS) for (const t of LINES[k]) out.push({ day: r.d, k, t, D: r.D, p: chance(model, r, k, t), c: countRule(r, k, t), c40: countLong(r, k, t), tie: countTie(r, k), y: r.y[k] >= t ? 1 : 0 }); return out; }
