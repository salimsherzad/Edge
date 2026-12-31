// DO THE COLLEGE "WHAT CHANGED" NOTES REALLY HAPPEN? (v13.63, Dec 30, Fable builder, target T0: "measure the college notes once the
// files are big enough" - 2,700+ games on file now.) Pure functions, no network. Used by scripts/cbb_h2h.mjs every sports run (the result
// is written into data/sports/cbb_h2h.json as 'measured' and each note on a card gets its tested size) and by research/cbb_h2h/notes_test.mjs.
//
// The college cards wrote green / red notes that were rules of thumb ("starting now", "playing more lately", "a regular has not played:
// his shots go to teammates", "the opponent allows a lot of points", big favorite, second game in two days ...). This replays every note on
// every past game in the box files with the card's OWN conditions (the flag functions below are the ones the card calls) and measures what
// the player then did.
//
// How (written before the first run, not changed after seeing results):
//   - a SUBJECT = one player in one game he played, who would have had a card: his team has TEAMMIN = 5+ earlier games on file that season,
//     he played in one of its last 3, he is among its 7 players with the most minutes (last 5 games) and has OWNMIN = 5+ earlier games.
//   - RESULT = points (and minutes) that day / his own average in his last 10 earlier games, all players of the note together, set against
//     the players on days the note does NOT fire. +6% = these players did 6% better against their own average than the others did.
//   - NP = 4 equal periods in date order (college files hold about one season, so 4, not the NBA's 6). LUCK = the same number of players
//     drawn at random from the other group, DRAWS = 300 times (fixed seed, so the file does not flap).
//   - REAL = the same direction in all 4 periods, 2%+ overall, beyond 95% of the random draws. LEANS = 3 of 4, 2%+, beyond 90%.
//     FEW = under MINN = 25 cases in a period. Otherwise NOT FOUND: the card then shows the note in grey and says so.
// Honest limits: only players who PLAYED that day can be measured (a note cannot see who sat); a team's games are on file from the first
// day it showed up on the board (its whole season so far) or as somebody's opponent, so small schools have gaps; the opponent line is
// not adjusted for schedule strength. Display only: nothing here picks, bets or trades.
import { P } from './cbb_box.mjs';
export const NP = 4, MINN = 25, DRAWS = 300, TEAMMIN = 5, OWNMIN = 5, SHOWN = 7, MIN_PCT = 2;
const r1 = v => Math.round(v * 10) / 10;
const dayNo = d => Math.round(Date.parse(d + 'T12:00:00Z') / 864e5);
// ---- the card's own conditions (scripts/cbb_h2h.mjs calls these) ----
// lines = his games this season with this team, newest first, each { st, min }
export function startFlag(lines) { const a = lines.slice(0, 3), b = lines.slice(3); if (a.length !== 3 || b.length < 3) return null;
  const sa = a.filter(x => x.st).length, sb = b.filter(x => x.st).length / b.length; return sa === 3 && sb < 0.5 ? 'startNow' : sa === 0 && sb > 0.5 ? 'benchNow' : null; }
export function minFlag(lines) { const a = lines.slice(0, 3), b = lines.slice(3); if (a.length !== 3 || b.length < 4) return null;
  const x = a.reduce((s, v) => s + v.min, 0) / 3, y = b.reduce((s, v) => s + v.min, 0) / b.length; return Math.abs(x - y) >= 4 ? { id: x > y ? 'minUp' : 'minDown', x, y } : null; }
// at = which of the team's games he played, newest first (0 = the team's last game)
export function missFlag(at) { const first = at[0]; let k = 1; while (k < at.length && at[k] === at[k - 1] + 1) k++; const gap = k < at.length ? at[k] - at[k - 1] - 1 : 0;
  return { missed: first >= 1 ? first : 0, back: first === 0 && k <= 2 && gap >= 2 ? { gap, k } : null }; }
// a regular who stopped playing: 18+ minutes a game, last played 2-4 team games ago (5+ = out for a while: already in the teammates' numbers)
export const goneFresh = (min5, first) => min5 >= 18 && first >= 2 && first <= 4;
export const defFlag = (pa, filePts) => pa - filePts >= 6 ? 'softDef' : pa - filePts <= -6 ? 'toughDef' : null;
export const spreadFlag = (spread, home) => spread != null && Math.abs(spread) >= 15 ? ((spread < 0) === !!home ? 'bigFav' : 'bigDog') : null;
export const restFlag = (lastDay, gameDay) => { const n = dayNo(gameDay) - dayNo(lastDay); return n === 1 ? 'b2b' : n >= 8 ? 'rest8' : null; };

// the notes: id, plain name, the color the card gave it before the test (+1 green, -1 red, 0 grey)
export const NOTES = [
  { id: 'startNow', dir: 1, name: 'Starting now (started his last 3, bench before)' },
  { id: 'benchNow', dir: -1, name: 'Off the bench now (did not start his last 3)' },
  { id: 'minUp', dir: 1, name: 'Playing more lately (4+ minutes more in his last 3)' },
  { id: 'minDown', dir: -1, name: 'Playing less lately (4+ minutes less in his last 3)' },
  { id: 'missed', dir: -1, name: "Did not play in his team's last game(s)" },
  { id: 'back', dir: -1, name: 'Just back after missing 2+ games' },
  { id: 'mateOut', dir: 1, name: 'A regular teammate (18+ min) has not played for 2-4 games' },
  { id: 'softDef', dir: 1, name: 'Opponent allows 6+ points more than most' },
  { id: 'toughDef', dir: -1, name: 'Opponent allows 6+ points fewer than most' },
  { id: 'bigFav', dir: 0, name: 'His team is a 15+ point favorite' },
  { id: 'bigDog', dir: 0, name: 'His team is a 15+ point underdog' },
  { id: 'b2b', dir: 0, name: 'His team also played yesterday' },
  { id: 'rest8', dir: 0, name: 'His team has not played for 8+ days' },
  { id: 'home', dir: 0, name: 'Home game (not a neutral court)' }];
export const STATS = { pts: 'points', min: 'minutes' };

// Replay: every past game oldest first, only with what was on file before it. games = [{ d, s, n, tm, sp, p }] in any order.
export function replay(games) { const gs = [...games].sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0)), TS = new Map(), FILE = new Map(), out = [];
  for (const g of gs) { const fa = FILE.get(g.s) || { n: 0, pts: 0 }, sides = [0, 1].map(ti => TS.get(g.s + '|' + g.tm[ti][0]) || null);
    for (let ti = 0; ti < 2; ti++) { const T = sides[ti], O = sides[1 - ti]; if (!T || T.n < TEAMMIN) continue; const n = T.n, cands = [];
      for (const [pid, es] of T.pl) { const at = [], l = []; for (let i = es.length - 1; i >= 0; i--) { at.push(n - 1 - es[i].gi); l.push(es[i].r); }
        const l5 = l.slice(0, 5), min5 = l5.reduce((s, r) => s + r[P.min], 0) / l5.length; cands.push({ pid, at, l, min5 }); }
      const shown = new Set(cands.filter(c => c.at[0] <= 2).sort((a, b) => b.min5 - a.min5).slice(0, SHOWN).map(c => c.pid)), gone = cands.filter(c => goneFresh(c.min5, c.at[0])).map(c => c.pid);
      const team = []; { const f = O && O.n >= 4 && fa.n >= 60 ? defFlag(O.pa / O.n, fa.pts / fa.n) : null; if (f) team.push(f);
        const s = g.sp && g.sp[0] != null ? spreadFlag(g.sp[0], g.tm[ti][3]) : null; if (s) team.push(s); const r = restFlag(T.last, g.d); if (r) team.push(r); if (g.tm[ti][3] && !g.n) team.push('home'); }
      for (const r of g.p) { if (r[P.ti] !== ti || !shown.has(r[P.id])) continue; const c = cands.find(x => x.pid === r[P.id]); if (c.l.length < OWNMIN) continue;
        const lines = c.l.map(x => ({ st: x[P.st], min: x[P.min] })), l10 = c.l.slice(0, 10), notes = [...team], sf = startFlag(lines), mf = minFlag(lines), ms = missFlag(c.at);
        if (sf) notes.push(sf); if (mf) notes.push(mf.id); if (ms.missed) notes.push('missed'); if (ms.back) notes.push('back'); if (gone.some(id => id !== c.pid)) notes.push('mateOut');
        out.push({ d: g.d, pts: r[P.pts], min: r[P.min], bpts: l10.reduce((s, x) => s + x[P.pts], 0) / l10.length, bmin: l10.reduce((s, x) => s + x[P.min], 0) / l10.length, notes }); } }
    for (let ti = 0; ti < 2; ti++) { const key = g.s + '|' + g.tm[ti][0]; let T = TS.get(key); if (!T) { T = { n: 0, pa: 0, last: null, pl: new Map() }; TS.set(key, T); }
      for (const r of g.p) if (r[P.ti] === ti) { if (!T.pl.has(r[P.id])) T.pl.set(r[P.id], []); T.pl.get(r[P.id]).push({ gi: T.n, r }); }
      T.n++; T.pa += g.tm[1 - ti][2]; T.last = g.d; fa.n++; fa.pts += g.tm[ti][2]; }
    FILE.set(g.s, fa); }
  return out; }

function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const ratio = (rows, k) => { let a = 0, b = 0; for (const x of rows) { a += x[k]; b += x['b' + k]; } return b > 0 ? a / b : null; };
export function verdictOf(per, pct, luck) { if (per.some(p => p == null)) return 'few'; const sg = Math.sign(pct), ok = per.filter(p => p !== 0 && Math.sign(p) === sg).length, big = Math.abs(pct) >= MIN_PCT;
  return big && ok === NP && luck >= 95 ? 'real' : big && ok >= NP - 1 && luck >= 90 ? 'leans' : 'no'; }
// subjects from replay() -> one row per note and stat
export function judgeNotes(subjects) { const S = [...subjects].sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0)), n = S.length, rows = [], rnd = rng(20261230);
  const ends = []; for (let i = 1; i <= NP; i++) ends.push(n ? S[Math.min(n - 1, Math.ceil(i * n / NP) - 1)].d : null);
  const perOf = x => { let i = 0; while (i < NP - 1 && x.d > ends[i]) i++; return i; };
  for (const N of NOTES) { const inN = S.filter(x => x.notes.includes(N.id)), other = S.filter(x => !x.notes.includes(N.id));
    for (const k of Object.keys(STATS)) { const ra = ratio(inN, k), rb = ratio(other, k); if (!inN.length || ra == null || rb == null) { rows.push({ id: N.id, k, name: N.name, dir: N.dir, n: inN.length, other: other.length, pct: 0, per: [], ok: 0, luck: 0, verdict: 'few' }); continue; }
      const pct = r1(100 * (ra / rb - 1)), per = [];
      for (let i = 0; i < NP; i++) { const a = inN.filter(x => perOf(x) === i), b = other.filter(x => perOf(x) === i), x = ratio(a, k), y = ratio(b, k); per.push(a.length >= MINN && x != null && y != null ? r1(100 * (x / y - 1)) : null); }
      let below = 0; const m = Math.min(inN.length, other.length);
      for (let dr = 0; dr < DRAWS; dr++) { let a = 0, b = 0; for (let j = 0; j < m; j++) { const x = other[Math.floor(rnd() * other.length)]; a += x[k]; b += x['b' + k]; } const p = b > 0 ? 100 * ((a / b) / rb - 1) : 0; if (Math.abs(p) < Math.abs(pct)) below++; }
      const luck = Math.round(100 * below / DRAWS), sg = Math.sign(pct);
      rows.push({ id: N.id, k, name: N.name, dir: N.dir, n: inN.length, other: other.length, pct, per, ok: per.filter(p => p != null && p !== 0 && Math.sign(p) === sg).length, luck, verdict: verdictOf(per, pct, luck) }); } }
  return { subjects: n, from: n ? S[0].d : null, to: n ? S[n - 1].d : null, periodEnds: ends, rows }; }
export const RULE = `Each note is replayed on every past college game on file with the card's own conditions. The number = how these players did against their own last-10 average, set against the players on days without the note. REAL = the same direction in all ${NP} periods, ${MIN_PCT}%+ overall and beyond 95% of ${DRAWS} random draws. LIKELY = ${NP - 1} of ${NP}, ${MIN_PCT}%+, beyond 90%. Otherwise NOT FOUND (the note turns grey on the cards). Only players who played that day can be counted.`;
export function measureNotes(games) { const j = judgeNotes(replay(games)); return { ...j, games: games.length, rule: RULE, stats: STATS }; }
export const noteRow = (M, id, k = 'pts') => ((M && M.rows) || []).find(r => r.id === id && r.k === k) || null;
// The card's line for one note: the plain words + what the test found; d = the color (only a tested direction gets one).
// Before the test the card colored by rule of thumb (dir); now: REAL / LIKELY on points -> green / red by what really happened; else grey.
// team = 1: a note about the whole team (the numbers are those of its main players).
export function tested(M, id, s, team) { const p = noteRow(M, id, 'pts'), m = noteRow(M, id, 'min'), sg = v => (v > 0 ? '+' : '') + v + '%', own = team ? 'for the main players vs their own average' : 'vs his own average';
  if (!p || p.verdict === 'few') return { s: `${s} (not tested yet: too few past cases)`, d: 0 };
  const hit = r => r && (r.verdict === 'real' || r.verdict === 'leans'), parts = [], n = p.n.toLocaleString('en-US');
  if (hit(p)) parts.push(`points ${sg(p.pct)}`); if (hit(m)) parts.push(`minutes ${sg(m.pct)}`);
  if (!parts.length) return { s: `${s} · tested on ${n} past cases: no clear change found`, d: 0 };
  return { s: `${s} · tested on ${n} past cases: ${parts.join(', ')} ${own}${hit(p) ? '' : ' (points: no clear change)'}`, d: hit(p) ? Math.sign(p.pct) : 0 }; }
