// NHL GOALIE SAVES, the sums (v13.41, Dec 27, Fable builder, targets T0 "other leagues" + T1). Pure functions, no network.
// For the goalie who STARTS a game: the chance he makes 20+ / 23+ / 25+ / 27+ / 30+ saves that night, from what was known before the
// game only: his own saves in his last starts, his save rate, how many shots the opponent takes and scores with, how many shots his own
// team allows, home / away, back-to-backs, the money line and the game total. One small Poisson model for the expected saves, then a
// 2-number straightening per target (saves swing more than a pure count), all learned from EARLIER games only.
// A "start" = the goalie who was in net longest for his team that game (the box score does not name the starter). The chance is
// "IF he starts": who starts is not the model's call. SHADOW: chances + an honest record; it picks nothing and bets nothing.
// Past test: research/nhl_goalie/test.mjs. Robot: scripts/nhl_goalie.mjs. Tested in scripts/selftest.mjs.
import { G } from './nhl_box.mjs';
import { fitCal, pAtLeast, mlProb } from './nhl_prob_lib.mjs';
export const LINES = [20, 23, 25, 27, 30]; // "k or more saves" (25+ is the sportsbook's "over 24.5")
export const MINPRIOR = 5, NF = 12; // a goalie needs 5+ earlier starts on file
const dayBefore = d => new Date(Date.parse(d + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10);
const tk = (id, s) => id + ':' + s, shr = (sum, n, prior, m) => (sum + m * prior) / (n + m);
export function newBook() { return { gl: new Map(), tm: new Map(), lg: new Map() }; }
// the goalie who started for each side: longest in net -> [row | null, row | null]
export function startersOf(g) { const out = [null, null]; for (const r of g.g || []) { const i = r[G.ti]; if (i !== 0 && i !== 1) continue; if (!out[i] || r[G.toi] > out[i][G.toi]) out[i] = r; } return out; }
// what is known about one goalie before a game: his last 40 starts (newest last)
export function aggOf(h) { const a = h.slice(-40), sum = (x, w) => { const b = x.slice(-w); let sv = 0, sa = 0; for (const e of b) { sv += e.sv; sa += e.sa; } return { n: b.length, sv, sa }; };
  return { n: h.length, L: sum(a, 30), S: sum(a, 5), R: sum(a, 40), last10: a.slice(-10), last40: a, lastDay: h.length ? h[h.length - 1].d : null }; }
// the league so far this season (per team-game): shots, goals; plain numbers until 40 team-games are in
// (the first days of a season use last season's level: saves per start fell every season on file, 26.7 -> 24.9 -> 24.4 -> 23.9)
export function lgOf(book, season) { let l = book.lg.get(season); if (!(l && l.n >= 40)) l = book.lg.get(season - 1); const ok = l && l.n >= 40; return { s: ok ? l.s / l.n : 28, g: ok ? l.g / l.n : 3 }; }
// the game's setting for one goalie's side. me = his team, op = the opponent (season so far, pulled toward the league until 10 games)
export function ctxOf(book, season, meId, opId, home, day, ln) { const op = book.tm.get(tk(opId, season)), me = book.tm.get(tk(meId, season)), lg = lgOf(book, season), yest = dayBefore(day);
  const osf = op ? (op.sf + 10 * lg.s) / (op.n + 10) : lg.s, ogf = op ? (op.gf + 10 * lg.g) / (op.n + 10) : lg.g, tsa = me ? (me.sa + 10 * lg.s) / (me.n + 10) : lg.s, hp = ln && ln[0] != null ? mlProb(ln[0]) : 0.5;
  return { home: home ? 1 : 0, b2b: me && me.last === yest ? 1 : 0, ob2b: op && op.last === yest ? 1 : 0, osf: Math.log(osf / lg.s), ogf: Math.log(ogf / lg.g), tsa: Math.log(tsa / lg.s), fav: ln && ln[0] != null ? (home ? hp : 1 - hp) - 0.5 : 0, tot: ln && ln[1] != null ? ln[1] - 6 : 0, lgSv: lg.s - lg.g, lgRate: 1 - lg.g / lg.s }; }
// add one finished game to the book (call AFTER its rows were made)
export function addGame(book, g) { const sh = [0, 0]; for (const r of g.p) sh[r[0]] += r[6];
  for (let i = 0; i < 2; i++) { const k = tk(g.tm[i][0], g.s), o = book.tm.get(k) || { n: 0, sf: 0, sa: 0, gf: 0, ga: 0, last: null }; if (g.t === 2) { o.n++; o.sf += sh[i]; o.sa += sh[1 - i]; o.gf += g.tm[i][2]; o.ga += g.tm[1 - i][2]; } o.last = g.d; book.tm.set(k, o); }
  if (g.t === 2) { const l = book.lg.get(g.s) || { n: 0, s: 0, g: 0 }; l.n += 2; l.s += sh[0] + sh[1]; l.g += g.tm[0][2] + g.tm[1][2]; book.lg.set(g.s, l); }
  for (const r of startersOf(g)) { if (!r) continue; let h = book.gl.get(r[G.id]); if (!h) book.gl.set(r[G.id], (h = [])); h.push({ d: g.d, sa: r[G.sa], sv: r[G.sv], ga: r[G.ga], toi: r[G.toi] }); if (h.length > 45) h.shift(); } }
// Every start by a goalie with 5+ earlier starts, oldest first: what was known before + the saves he made. games = oldest first.
export function buildRows(games) { const book = newBook(), rows = [];
  for (const g of games) { const st = startersOf(g); for (let i = 0; i < 2; i++) { const r = st[i]; if (!r) continue; const h = book.gl.get(r[G.id]); if (!h || h.length < MINPRIOR) continue; const me = g.tm[i], op = g.tm[1 - i];
      rows.push({ d: g.d, gid: g.id, id: r[G.id], agg: aggOf(h), ctx: ctxOf(book, g.s, me[0], op[0], !!me[3], g.d, g.ln), y: r[G.sv] }); }
    addGame(book, g); }
  return { rows, book }; }
// the model's inputs for one start
export function xOf(row) { const a = row.agg, c = row.ctx, L = shr(a.L.sv, a.L.n, c.lgSv, 8), x = new Array(NF);
  x[0] = 1; x[1] = Math.log(L / c.lgSv); x[2] = Math.log(shr(a.S.sv, a.S.n, L, 5) / L); x[3] = c.osf; x[4] = c.tsa; x[5] = c.ogf;
  x[6] = (a.R.sv + 300 * c.lgRate) / (a.R.sa + 300) - c.lgRate; x[7] = c.home; x[8] = c.b2b; x[9] = c.ob2b; x[10] = c.fav; x[11] = c.tot; return x; }
const lgt = p => Math.log(p / (1 - p)), sig = z => 1 / (1 + Math.exp(-z));
// expected saves = the league's saves per team-game THIS season (off) x what the inputs say. The league level is not learned:
// version 1 (Dec 27) learned an absolute level from older seasons and said every chance ~5 points too high, because saves keep falling.
export const muOf = (w, x, off = 1) => { let e = 0; for (let j = 0; j < x.length; j++) e += w[j] * x[j]; return off * Math.exp(Math.max(-1.5, Math.min(1.5, e))); };
function solve(A, b) { const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) { let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(M[j][i]) > Math.abs(M[p][i])) p = j; [M[i], M[p]] = [M[p], M[i]]; const d = M[i][i] || 1e-12; for (let j = i; j <= n; j++) M[i][j] /= d;
    for (let j = 0; j < n; j++) if (j !== i) { const f = M[j][i]; if (f) for (let c = i; c <= n; c++) M[j][c] -= f * M[i][c]; } }
  return M.map(r => r[n]); }
// Poisson regression (log link, league level as a fixed offset) by Newton steps; a light pull toward zero on everything but the level.
export function fitPoisson(X, y, off, iters = 15) { const n = NF, w = new Array(n).fill(0);
  for (let it = 0; it < iters; it++) { const A = Array.from({ length: n }, () => new Array(n).fill(0)), g = new Array(n).fill(0);
    for (let r = 0; r < X.length; r++) { const x = X[r], mu = muOf(w, x, off[r]), d = y[r] - mu; for (let j = 0; j < n; j++) { g[j] += d * x[j]; const xj = mu * x[j]; for (let c = j; c < n; c++) A[j][c] += xj * x[c]; } }
    for (let j = 0; j < n; j++) { for (let c = 0; c < j; c++) A[j][c] = A[c][j]; if (j >= 1) { A[j][j] += 2; g[j] -= 2 * w[j]; } A[j][j] += 1e-9; }
    const st = solve(A, g); let big = 0; for (let j = 0; j < n; j++) { w[j] += st[j]; big = Math.max(big, Math.abs(st[j])); } if (big < 1e-7) break; }
  return w; }
// Learn everything from rows (all of them EARLIER than whatever will be predicted).
export function fit(rows) { const X = rows.map(xOf), y = rows.map(r => r.y), off = rows.map(r => r.ctx.lgSv), w = fitPoisson(X, y, off), cal = {};
  for (const t of LINES) cal[t] = fitCal(X.map((x, i) => pAtLeast(muOf(w, x, off[i]), t)), y.map(v => (v >= t ? 1 : 0)));
  return { w, cal, n: rows.length }; }
export const expected = (model, row) => muOf(model.w, xOf(row), row.ctx.lgSv);
// the model's chance that this start ends with "t or more" saves
export function chance(model, row, t) { const p = pAtLeast(expected(model, row), t), c = model.cal[t]; return c ? sig(c[0] + c[1] * lgt(p)) : p; }
// THE COUNTING RULE the model is measured against (what the goalie cards show): how often he did it in his last 10 starts; and last 40
export const countRule = (row, t) => { const a = row.agg.last10; return a.filter(e => e.sv >= t).length / Math.max(1, a.length); };
export const countLong = (row, t) => { const a = row.agg.last40; return a.filter(e => e.sv >= t).length / Math.max(1, a.length); };
export const countTie = row => row.agg.L.sv / Math.max(1, row.agg.L.n);
export function legsOf(model, rows) { const out = []; for (const r of rows) for (const t of LINES) out.push({ day: r.d, t, p: chance(model, r, t), c: countRule(r, t), c40: countLong(r, t), tie: countTie(r), y: r.y >= t ? 1 : 0 }); return out; }
