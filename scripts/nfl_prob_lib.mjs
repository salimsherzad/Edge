// NFL PLAYER CHANCES, the sums (v13.43, Dec 27, Fable builder, targets T0 "other leagues" + T1). Pure functions, no network.
// For every quarterback, runner and catcher with a real job: the chance he reaches a target THAT game (passing yards, completions,
// passing touchdowns; rushing yards, carries; catches, receiving yards; a touchdown), from what was known before the game only:
// his own numbers (last 16 / 6 / 3 games), how much he is used lately vs before (passes / carries / targets), the opponent's
// yards and points allowed so far this season, home / away, the sportsbook spread and total when on file, a week off, a short week.
// One small model per job and stat for the EXPECTED number, then the chance of "t or more", then a 2-number straightening per
// target, all learned from EARLIER games only. SHADOW: it shows chances and keeps an honest record; it picks nothing, bets nothing.
// Past test: research/nfl_prob/test.mjs. Robot: scripts/nfl_prob.mjs. Tested in scripts/selftest.mjs.
import { P } from './nfl_box.mjs';
import { pAtLeast, fitCal, score, bands } from './nhl_prob_lib.mjs';
export { score, bands };
export const ROLES = ['QB', 'RB', 'REC'];
export const ROLE_WORD = { QB: 'Quarterback', RB: 'Runner', REC: 'Catcher' };
// the targets the model is scored on ("t or more"), per job
export const LINES = { QB: { pyd: [200, 225, 250], cmp: [18, 20, 22], ptd: [1, 2] }, RB: { ryd: [40, 50, 60, 75], car: [10, 12, 15], td: [1] }, REC: { rec: [3, 4, 5], cyd: [30, 40, 50, 60], td: [1] } };
export const WORD = { pyd: 'passing yards', cmp: 'completions', ptd: 'passing TD', ryd: 'rushing yards', car: 'carries', rec: 'catches', cyd: 'receiving yards', td: 'touchdown' };
export const YARDS = { pyd: 1, ryd: 1, cyd: 1 }; // yard stats: wide spread, the chance comes from "expected vs target", not from a count curve
export const USE = { QB: 'att', RB: 'car', REC: 'tgt' }; // how much he is used
export const MINPRIOR = 6; // a player needs 6+ earlier games on file
export const NFEAT = 12;
const KEYS = ['att', 'cmp', 'pyd', 'ptd', 'car', 'ryd', 'tgt', 'rec', 'cyd', 'td'];
const ent = (g, r) => ({ d: g.d, att: r[P.att], cmp: r[P.cmp], pyd: r[P.pyd], ptd: r[P.ptd], car: r[P.car], ryd: r[P.ryd], tgt: r[P.tgt], rec: r[P.rec], cyd: r[P.cyd], td: r[P.rtd] + r[P.ctd] });
const days = (a, b) => (Date.parse(a) - Date.parse(b)) / 864e5;
// His job, from his last 5 games only (never from the game being predicted): QB 15+ passes a game; runner 5+ carries and more carries
// than targets; catcher 3+ targets. null = no real job (not scored, not shown).
export function roleOf(h) { const a = h.slice(-5), n = a.length || 1, s = k => a.reduce((x, e) => x + e[k], 0) / n; return s('att') >= 15 ? 'QB' : s('car') >= 5 && s('car') >= s('tgt') ? 'RB' : s('tgt') >= 3 ? 'REC' : null; }

// A running book of everything known so far (players' past games, each team's season so far and last game day).
export function newBook() { return { pl: new Map(), tm: new Map(), lg: new Map() }; }
const teamKey = (id, s) => id + ':' + s;
// sums over his last 16 / 6 / 3 games (any season, newest last in h)
export function aggOf(h) { const n = h.length, o = { n }; for (const [nm, w] of [['L', 16], ['M', 6], ['S', 3]]) { const a = h.slice(-w), x = { n: a.length }; for (const k of KEYS) x[k] = 0; for (const e of a) for (const k of KEYS) x[k] += Math.max(0, e[k]); o[nm] = x; }
  o.last16 = h.slice(-16); o.last10 = o.last16.slice(-10); o.lastDay = n ? h[n - 1].d : null; return o; }
// the game's setting for one side, known before kick-off. ln = [home spread (minus = home favorite), total] or null.
export function ctxOf(book, season, meId, opId, home, day, ln) { const op = book.tm.get(teamKey(opId, season)), me = book.tm.get(teamKey(meId, season)), lg = book.lg.get(season);
  const L = lg && lg.n >= 32 ? { pass: lg.pass / lg.n, rush: lg.rush / lg.n, pts: lg.pts / lg.n } : { pass: 225, rush: 115, pts: 22.5 };
  const al = k => (op ? (op[k] + 4 * L[k]) / (op.n + 4) : L[k]); // pulled toward the league until a few games are in
  return { home: home ? 1 : 0, pass: Math.log(al('pass') / L.pass), rush: Math.log(al('rush') / L.rush), pts: Math.log(al('pts') / L.pts),
    spr: ln && ln[0] != null ? (home ? ln[0] : -ln[0]) / 7 : 0, tot: ln && ln[1] != null ? (ln[1] - 44) / 7 : 0, short: me && me.last && days(day, me.last) < 6 ? 1 : 0 }; }
// add one finished game to the book (call AFTER its rows were made)
export function addGame(book, g) { const yd = [[0, 0], [0, 0]]; for (const r of g.p) { yd[r[P.ti]][0] += r[P.pyd]; yd[r[P.ti]][1] += r[P.ryd]; }
  for (let i = 0; i < 2; i++) { const k = teamKey(g.tm[i][0], g.s), o = book.tm.get(k) || { n: 0, pass: 0, rush: 0, pts: 0, last: null }; if (g.t === 2) { o.n++; o.pass += yd[1 - i][0]; o.rush += yd[1 - i][1]; o.pts += g.tm[1 - i][2]; } o.last = g.d; book.tm.set(k, o); }
  if (g.t === 2) { const l = book.lg.get(g.s) || { n: 0, pass: 0, rush: 0, pts: 0 }; l.n += 2; l.pass += yd[0][0] + yd[1][0]; l.rush += yd[0][1] + yd[1][1]; l.pts += g.tm[0][2] + g.tm[1][2]; book.lg.set(g.s, l); }
  for (const r of g.p) { let h = book.pl.get(r[P.id]); if (!h) book.pl.set(r[P.id], (h = [])); h.push(ent(g, r)); if (h.length > 20) h.shift(); } }
const notReal = g => g.tm.some(t => t[0] === '31' || t[0] === '32'); // Pro Bowl "teams"
// Every player-game with 6+ earlier games and a real job, oldest first: what was known before + what happened. games = oldest first.
export function buildRows(games) { const book = newBook(), rows = [];
  for (const g of games) { if (notReal(g)) continue; for (const r of g.p) { const h = book.pl.get(r[P.id]); if (!h || h.length < MINPRIOR) continue; const role = roleOf(h); if (!role) continue; const ti = r[P.ti], me = g.tm[ti], op = g.tm[1 - ti], e = ent(g, r);
      rows.push({ d: g.d, gid: g.id, id: r[P.id], role, po: g.t === 3 ? 1 : 0, agg: aggOf(h), ctx: ctxOf(book, g.s, me[0], op[0], !!me[3], g.d, g.ln), y: e }); }
    addGame(book, g); }
  return { rows, book }; }

// ---------- the model ----------
const shr = (sum, n, prior, m) => (sum + m * prior) / (n + m);
// inputs for one stat: his long level (pulled toward the job's average), last 6 and last 3 next to it, used more / less lately,
// the opponent's defense (yards for yard stats, points for touchdowns), home, spread, total, a week off, a short week
export function xOf(row, k, prior) { const a = row.agg, u = USE[row.role], pr = prior[row.role][k], L = shr(a.L[k], a.L.n, pr, 4), x = new Array(NFEAT);
  const useL = a.L[u] / Math.max(1, a.L.n), useS = a.S[u] / Math.max(1, a.S.n), gap = a.lastDay ? days(row.d, a.lastDay) : 7, c = row.ctx, air = row.role !== 'RB';
  x[0] = 1; x[1] = Math.log(L); x[2] = Math.log(shr(a.M[k], a.M.n, L, 6) / L); x[3] = Math.log(shr(a.S[k], a.S.n, L, 6) / L);
  x[4] = Math.log((useS + 3) / (useL + 3)); x[5] = k === 'td' || k === 'ptd' ? 0 : air ? c.pass : c.rush; x[6] = c.home; x[7] = c.spr; x[8] = c.tot;
  x[9] = gap > 10 ? 1 : 0; x[10] = c.short; x[11] = k === 'td' || k === 'ptd' ? c.pts : 0;
  return x; }
function solve(A, b) { const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) { let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(M[j][i]) > Math.abs(M[p][i])) p = j; [M[i], M[p]] = [M[p], M[i]]; const d = M[i][i] || 1e-12; for (let j = i; j <= n; j++) M[i][j] /= d;
    for (let j = 0; j < n; j++) if (j !== i) { const f = M[j][i]; if (f) for (let c = i; c <= n; c++) M[j][c] -= f * M[i][c]; } }
  return M.map(r => r[n]); }
const clampE = e => Math.max(-8, Math.min(7, e));
// expected-number model (log link) by Newton steps, a light pull toward zero on everything but the first two weights
function fitMean(X, y, iters = 15) { const n = NFEAT, w = new Array(n).fill(0); w[1] = 1; let m = 0; for (const v of y) m += v; m = m / Math.max(1, y.length) || 1; const pen = 2 * m; // the pull is sized to the stat (yards vs counts)
  for (let it = 0; it < iters; it++) { const A = Array.from({ length: n }, () => new Array(n).fill(0)), g = new Array(n).fill(0);
    for (let r = 0; r < X.length; r++) { const x = X[r]; let e = 0; for (let j = 0; j < n; j++) e += w[j] * x[j]; const mu = Math.exp(clampE(e)), d = y[r] - mu; for (let j = 0; j < n; j++) { if (!x[j]) continue; g[j] += d * x[j]; const xj = mu * x[j]; for (let c = j; c < n; c++) A[j][c] += xj * x[c]; } }
    for (let j = 0; j < n; j++) { for (let c = 0; c < j; c++) A[j][c] = A[c][j]; if (j >= 2) { A[j][j] += pen; g[j] -= pen * w[j]; } A[j][j] += 1e-9; }
    const st = solve(A, g); let big = 0; for (let j = 0; j < n; j++) { w[j] += st[j]; big = Math.max(big, Math.abs(st[j])); } if (big < 1e-7) break; }
  return w; }
export const muOf = (w, x) => { let e = 0; for (let j = 0; j < x.length; j++) e += w[j] * x[j]; return Math.exp(clampE(e)); };
const lgt = p => Math.log(p / (1 - p)), sig = z => 1 / (1 + Math.exp(-z)), clip = p => Math.min(1 - 1e-6, Math.max(1e-6, p));
// the first read of "t or more" from the expected number: a count curve for counts, "expected vs target" for yards
export const rawP = (k, mu, t) => (YARDS[k] ? clip(sig(2.5 * Math.log(Math.max(0.5, mu) / t))) : pAtLeast(mu, t));
// Learn everything from rows (all of them EARLIER than whatever will be predicted).
export function fit(rows) { const prior = {}, w = {}, cal = {}, n = {};
  for (const role of ROLES) { const rs = rows.filter(r => r.role === role); prior[role] = {}; w[role] = {}; cal[role] = {}; n[role] = rs.length;
    for (const k of Object.keys(LINES[role])) { let s = 0; for (const r of rs) s += Math.max(0, r.y[k]); prior[role][k] = Math.max(0.05, s / Math.max(1, rs.length)); }
    if (rs.length < 200) continue; // too few games of this job to learn from: no chances for it
    for (const k of Object.keys(LINES[role])) { const X = rs.map(r => xOf(r, k, prior)), y = rs.map(r => Math.max(0, r.y[k])); w[role][k] = fitMean(X, y); cal[role][k] = {};
      for (const t of LINES[role][k]) cal[role][k][t] = fitCal(X.map(x => rawP(k, muOf(w[role][k], x), t)), rs.map(r => (r.y[k] >= t ? 1 : 0))); } }
  return { prior, w, cal, n, rows: rows.length }; }
// the model's expected number and its chance that this row's player reaches "t or more" of stat k (null when the job was not learned)
export const expected = (model, row, k) => (model.w[row.role] && model.w[row.role][k] ? muOf(model.w[row.role][k], xOf(row, k, model.prior)) : null);
export function chance(model, row, k, t) { const mu = expected(model, row, k); if (mu == null) return null; const c = model.cal[row.role][k][t], p = rawP(k, mu, t); return c ? clip(sig(c[0] + c[1] * lgt(p))) : p; }
// THE COUNTING RULE the model is measured against (what the cards show): how often he reached it in his last 10 games
export const countRule = (row, k, t) => { const a = row.agg.last10; return a.filter(e => e[k] >= t).length / Math.max(1, a.length); };
// a stronger yardstick: the same count over his last 16 games (about a season)
export const countLong = (row, k, t) => { const a = row.agg.last16; return a.filter(e => e[k] >= t).length / Math.max(1, a.length); };
// tie-break for the counting rule's list: how far his last-16 average is above the target
export const countTie = (row, k, t) => row.agg.L[k] / Math.max(1, row.agg.L.n) / t;
export function legsOf(model, rows) { const out = []; for (const r of rows) for (const [k, ts] of Object.entries(LINES[r.role])) for (const t of ts) { const p = chance(model, r, k, t); if (p == null) continue; out.push({ day: r.d, role: r.role, k, t, p, c: countRule(r, k, t), c40: countLong(r, k, t), tie: countTie(r, k, t), y: r.y[k] >= t ? 1 : 0 }); } return out; }
