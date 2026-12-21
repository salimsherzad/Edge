// DO THE "WHAT CHANGED" NOTES REALLY HAPPEN? (Target T0 NEXT 2, Dec 21.)
// Run: node research/nba_h2h/notes_test.mjs   (a few seconds)   Output: data/sports/h2h_notes.json (nightly in learn.yml)
//
// The Head-to-head cards (scripts/h2h.mjs) write green / red notes that were rules of thumb, never measured one by one:
//   "X out (main passer) -> more assists possible", "X out (main rebounder) -> more rebounds possible", "X out (14+ pts) -> more shots",
//   "opponent missing its rebounder -> easier rebounds", "opponent missing X at his position -> softer matchup",
//   "missed the team's last games -> minutes may be limited", "teammate out at his position -> more minutes possible" (bench players),
//   "playing more / less lately", "scoring more / less lately".
// This test replays each note on every past game with the same conditions the card uses, and measures what the player then did.
//
// How (written before the first run, never changed after seeing results):
//   - a SUBJECT = one player in one game he played, with 5+ earlier games in the last 60 days. r5 / r10 = his last 5 / 10 games before it.
//   - an ABSENT regular of a team = his last game was for this team, he averaged 18+ minutes in his last 5, he has no box-score row
//     tonight and has missed at most 20 team games in a row (the card reads the injury report; the box scores only show who did not
//     play). Trades are left out. His role = his main role in most of his last 5 (same rule as the card). FRESH = he has missed 0-2 games
//     before tonight, LONG = 3+ (then the teammates' recent numbers already include his absence).
//   - each note = the card's own condition (position, minutes, role) -> one stat. RESULT = that stat tonight / the player's own
//     last-10 average, all players of the note together, set against the same kind of player (same position / minutes filter) on
//     nights the note does NOT fire. +8% = these players did 8% better against their own average than the others did.
//   - 6 equal periods in date order. LUCK = the same number of players drawn at random from the "other nights" group, 300 times.
//   - REAL = the note's direction in all 6 periods, 2%+ overall, beyond 95% of the random draws. LEANS = 5 of 6, 2%+, beyond 90%.
//     Otherwise NOT FOUND: the card then says so in grey instead of a green / red note.
// Display only: no chance, pick or ticket reads this file.
import fs from 'node:fs'; import path from 'node:path';
import { allRows } from '../../scripts/prob_rows.mjs';
import { ROOT } from '../../scripts/lib.mjs';
export const NP = 6, GAP = 60, MAXMISS = 20, MINN = 25, DRAWS = 300;
const day = d => Math.round(Date.parse(d + 'T00:00:00Z') / 864e5), r1 = x => +x.toFixed(1);
const pgOf = p => /C/.test(p || '') ? 'C' : /F/.test(p || '') ? 'F' : 'G';
const roleOf = (p, r, a) => [['points', p / 12], ['rebounds', r / 6], ['assists', a / 4.5]].sort((x, y) => y[1] - x[1])[0][0];
const mean = (a, k) => a.reduce((s, x) => s + x[k], 0) / a.length;
const most = arr => { const m = {}; for (const x of arr) m[x] = (m[x] || 0) + 1; return Object.entries(m).sort((a, b) => b[1] - a[1])[0][0]; };
// the notes: id, plain name, the stat it speaks about, the direction the card gives it (+1 green, -1 red), who it is about
export const NOTES = [
  { id: 'passOut', k: 'ast', dir: 1, name: 'Main passer of his team out', who: 'guards, 18+ min', stat: 'assists' },
  { id: 'rebOut', k: 'reb', dir: 1, name: 'Main rebounder of his team out', who: 'forwards / centers, 18+ min', stat: 'rebounds' },
  { id: 'scoreOut', k: 'pts', dir: 1, name: 'A 14+ point teammate out', who: 'players, 18+ min', stat: 'points' },
  { id: 'oppReb', k: 'reb', dir: 1, name: 'Opponent missing a main rebounder', who: 'forwards / centers, 18+ min', stat: 'rebounds' },
  { id: 'oppPos', k: 'pts', dir: 1, name: 'Opponent missing a 16+ point player at his position', who: 'players, 18+ min', stat: 'points' },
  { id: 'back', k: 'min', dir: -1, name: "Back after missing the team's last 3+ games", who: 'players who return', stat: 'minutes' },
  { id: 'backPts', k: 'pts', dir: -1, name: "Back after missing the team's last 3+ games", who: 'players who return', stat: 'points' },
  { id: 'benchPos', k: 'min', dir: 1, name: 'Bench player, teammate out at his position', who: 'under 18 min', stat: 'minutes' },
  { id: 'benchPts', k: 'pts', dir: 1, name: 'Bench player, teammate out at his position', who: 'under 18 min', stat: 'points' },
  { id: 'minUp', k: 'min', dir: 1, name: 'Playing more lately (last 5 vs last 10, 4+ min)', who: 'players with 7+ games', stat: 'minutes' },
  { id: 'minDn', k: 'min', dir: -1, name: 'Playing less lately (last 5 vs last 10, 4+ min)', who: 'players with 7+ games', stat: 'minutes' },
  { id: 'hot', k: 'pts', dir: 1, name: 'Scoring more lately (last 5 vs last 10, 4+ pts)', who: 'players with 7+ games', stat: 'points' },
  { id: 'cold', k: 'pts', dir: -1, name: 'Scoring less lately (last 5 vs last 10, 4+ pts)', who: 'players with 7+ games', stat: 'points' }];
// rows -> subjects with the note flags, oldest first. Each subject: { d, base: {stat: last-10 avg}, got: {stat}, f: {id: 1 fires / 0 same kind of player, no note}, fr: {id: 1 fresh / 0 long} }
export function subjectsOf(rows) { const R = rows.filter(r => r && r.g && r.d && r.p && r.tm && r.min > 0).slice().sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
  const byP = new Map(), tg = new Map(), games = new Map();
  for (const r of R) { if (!byP.has(r.p)) byP.set(r.p, []); byP.get(r.p).push(r); const k = r.tm + '|' + r.g; let G = tg.get(k); if (!G) { G = { g: r.g, d: r.d, tm: r.tm, opp: r.opp, P: new Map() }; tg.set(k, G); if (!games.has(r.tm)) games.set(r.tm, []); games.get(r.tm).push(G); } G.P.set(r.p, r); }
  const idx = new Map(); for (const [p, a] of byP) a.forEach((r, i) => idx.set(p + '|' + r.g, i));
  const before = (p, g, d, n) => { const a = byP.get(p), j = idx.get(p + '|' + g); return a.slice(Math.max(0, j - n), j).filter(x => day(d) - day(x.d) <= GAP); };
  // absent regulars of every team game
  const absent = new Map(); // tm|g -> [{ p, pos, role, pts, reb, ast, min, missed }]
  for (const [tm, a] of games) for (let i = 1; i < a.length; i++) { const G = a[i], out = [], seen = new Set();
    for (let j = i - 1; j >= 0 && i - j <= MAXMISS + 1; j--) { if (day(G.d) - day(a[j].d) > GAP) break;
      for (const [p, row] of a[j].P) { if (seen.has(p)) continue; seen.add(p); if (G.P.has(p)) continue; // seen at his LAST game for this team; plays tonight = not absent
        const pr = byP.get(p), k = idx.get(p + '|' + row.g), nx = pr.slice(k + 1).find(x => x.d >= G.d) || null, between = pr.slice(k + 1).some(x => x.d < G.d);
        if (between || (nx && nx.tm !== tm)) continue; // played elsewhere since, or his next game is for another team (trade)
        const last = pr.slice(Math.max(0, k - 4), k + 1).filter(x => day(row.d) - day(x.d) <= GAP); if (last.length < 3 || mean(last, 'min') < 18) continue;
        out.push({ p, pos: pgOf(row.pos), role: most(last.map(x => roleOf(x.pts, x.reb, x.ast))), pts: mean(last, 'pts'), reb: mean(last, 'reb'), ast: mean(last, 'ast'), min: mean(last, 'min'), missed: i - 1 - j }); } }
    absent.set(tm + '|' + G.g, out); }
  const S = [];
  for (const [tm, a] of games) for (let i = 0; i < a.length; i++) { const G = a[i], mine = absent.get(tm + '|' + G.g) || [], theirs = absent.get(G.opp + '|' + G.g) || [];
    for (const [p, row] of G.P) { const r10 = before(p, G.g, G.d, 10); if (r10.length < 5) continue; const r5 = r10.slice(-5), mins = mean(r5, 'min'), P = pgOf(row.pos), f = {}, fr = {};
      const base = { pts: mean(r10, 'pts'), reb: mean(r10, 'reb'), ast: mean(r10, 'ast'), min: mean(r10, 'min') };
      const set = (id, hit, fresh) => { if (hit) { f[id] = 1; fr[id] = fr[id] || (fresh ? 1 : 0); } else if (f[id] === undefined) f[id] = 0; };
      if (mins >= 18) { // the card: one note per absent teammate, first match wins (passer for a guard, rebounder for a big, else 14+ pts)
        if (P === 'G') set('passOut', 0); else set('rebOut', 0); set('scoreOut', 0); if (P !== 'G') set('oppReb', 0); set('oppPos', 0);
        for (const o of mine) { if (o.role === 'assists' && P === 'G') set('passOut', 1, o.missed <= 2); else if (o.role === 'rebounds' && P !== 'G') set('rebOut', 1, o.missed <= 2); else if (o.pts >= 14) set('scoreOut', 1, o.missed <= 2); }
        for (const o of theirs) { if (o.role === 'rebounds' && P !== 'G') set('oppReb', 1, o.missed <= 2); else if (o.pts >= 16 && o.pos === P) set('oppPos', 1, o.missed <= 2); } }
      else { set('benchPos', 0); set('benchPts', 0); for (const o of mine) if (o.pos === P) { set('benchPos', 1, o.missed <= 2); set('benchPts', 1, o.missed <= 2); } }
      // back from missing games: his last game is older than the team's 3rd last game (the card's rule), same team
      const lastRow = r10[r10.length - 1], missed = lastRow.tm === tm ? a.slice(0, i).filter(x => x.d > lastRow.d).length : 0; set('back', missed >= 3, 1); set('backPts', missed >= 3, 1);
      if (r10.length >= 7) { const m5 = mean(r5, 'min'), p5 = mean(r5, 'pts'); set('minUp', m5 - base.min >= 4, 1); set('minDn', base.min - m5 >= 4, 1); set('hot', p5 - base.pts >= 4, 1); set('cold', base.pts - p5 >= 4, 1); }
      S.push({ d: G.d, base, got: { pts: row.pts, reb: row.reb, ast: row.ast, min: row.min }, f, fr }); } }
  return S.sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0); }
const ratio = (A, k) => { let g = 0, b = 0; for (const s of A) { g += s.got[k]; b += s.base[k]; } return b > 0 ? g / b : null; };
const eff = (A, B, k) => { const x = ratio(A, k), y = ratio(B, k); return x != null && y ? 100 * (x / y - 1) : null; };
// small seeded generator so the nightly file does not change from luck alone
const rng = seed => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
export const verdictOf = (ok, pct, luck) => ok === NP && Math.abs(pct) >= 2 && luck >= 95 ? 'real' : ok >= NP - 1 && Math.abs(pct) >= 2 && luck >= 90 ? 'leans' : 'no';
export function run(rows = allRows()) { const S = subjectsOf(rows), n = S.length; if (!n) return null; const out = [];
  for (const N of NOTES) { const hit = S.filter(s => s.f[N.id] === 1), ctl = S.filter(s => s.f[N.id] === 0), pct = eff(hit, ctl, N.k); if (pct == null || hit.length < MINN) { out.push({ id: N.id, name: N.name, who: N.who, stat: N.stat, k: N.k, dir: N.dir, n: hit.length, verdict: 'few' }); continue; }
    const per = []; let ok = 0; for (let p = 0; p < NP; p++) { const lo = S[Math.floor(p * n / NP)].d, hi = p === NP - 1 ? '9999' : S[Math.floor((p + 1) * n / NP)].d, inP = s => s.d >= lo && s.d < hi; const h = hit.filter(inP), c = ctl.filter(inP), e = h.length >= MINN ? eff(h, c, N.k) : null; per.push(e == null ? null : r1(e)); if (e != null && e * N.dir > 0) ok++; }
    // luck: same-size random groups from the other nights
    const rnd = rng(12345 + hit.length), k = N.k; let below = 0; for (let d = 0; d < DRAWS; d++) { let g = 0, b = 0; for (let i = 0; i < hit.length; i++) { const s = ctl[Math.floor(rnd() * ctl.length)]; g += s.got[k]; b += s.base[k]; } const e = 100 * ((g / b) / ratio(ctl, k) - 1); if (e * N.dir < pct * N.dir) below++; }
    const luck = Math.round(100 * below / DRAWS), fresh = hit.filter(s => s.fr[N.id] === 1), long = hit.filter(s => s.fr[N.id] === 0), split = long.length >= MINN && fresh.length >= MINN;
    out.push({ id: N.id, name: N.name, who: N.who, stat: N.stat, k, dir: N.dir, n: hit.length, other: ctl.length, pct: r1(pct), per, ok, luck, verdict: verdictOf(ok, pct * N.dir > 0 ? pct : 0, luck),
      fresh: split ? { n: fresh.length, pct: r1(eff(fresh, ctl, k)) } : null, long: split ? { n: long.length, pct: r1(eff(long, ctl, k)) } : null }); }
  return { updated: new Date().toISOString(), ran: new Date().toISOString().slice(0, 10), from: S[0].d, to: S[n - 1].d, subjects: n, periods: NP,
    rule: `Each note is replayed on every past game with the card's own conditions. The number = how these players did against their own last-10 average, set against the same kind of player on nights without the note. REAL = the note's direction in all ${NP} periods, 2%+ overall and beyond 95% of ${DRAWS} random draws. LEANS = ${NP - 1} of ${NP}, 2%+, beyond 90%. Otherwise NOT FOUND.`,
    notes: out }; }
// for scripts/h2h.mjs: the measured ending of a note, or null (file missing / too few cases = the old wording stays).
// returns { v: 'real' | 'leans' | 'in' | 'no', pct, t: plain ending }. missed = games the absent player has already missed: the FRESH / LONG
// size is used when both exist; 'in' = he has been out so long that the recent numbers already include it (under 2% left).
export const sgn = v => (v > 0 ? '+' : '') + (Math.abs(v) >= 10 ? Math.round(v) : v) + '%';
export function noteOf(NJ, id, missed = null) { const x = NJ && Array.isArray(NJ.notes) ? NJ.notes.find(o => o.id === id) : null; if (!x || !x.verdict || x.verdict === 'few' || typeof x.pct !== 'number') return null;
  if (x.verdict === 'no') return { v: 'no', pct: x.pct, t: `no clear change in ${x.stat} in past games (${sgn(x.pct)}, tested)` };
  const part = missed != null && x.fresh && x.long ? (missed <= 2 ? x.fresh : x.long) : null, pct = part ? part.pct : x.pct;
  if (part && missed > 2 && Math.abs(pct) < 2) return { v: 'in', pct, t: `already out ${missed} games, so his recent numbers already include it (tested)` };
  return { v: x.verdict, pct, t: `${sgn(pct)} ${x.stat} in past games like this (${part && missed > 2 ? `out ${missed} games already, so partly in his numbers; ` : ''}tested${x.verdict === 'leans' ? ', not in every period' : ''})` }; }
if (import.meta.url === `file://${process.argv[1]}`) { const out = run(); if (!out) { console.log('notes test: no rows'); process.exit(0); }
  fs.writeFileSync(path.join(ROOT, 'data/sports/h2h_notes.json'), JSON.stringify(out));
  console.log(`notes test: ${out.subjects} player-games ${out.from} -> ${out.to}`);
  for (const x of out.notes) console.log(x.id.padEnd(9), String(x.n).padStart(6), x.verdict.padEnd(5), x.pct == null ? '' : `${x.pct > 0 ? '+' : ''}${x.pct}% ${x.stat}`, x.per ? JSON.stringify(x.per) : '', x.ok != null ? `${x.ok}/${NP}` : '', x.luck != null ? `luck ${x.luck}` : '', x.fresh ? `fresh ${x.fresh.pct}% (${x.fresh.n}) long ${x.long.pct}% (${x.long.n})` : ''); }
