// DO REGULARS SIT THE SECOND NIGHT OF A BACK-TO-BACK? (Target T0 NEXT 1, Dec 18.)
// Run: node research/nba_h2h/rest_test.mjs   (a few seconds)   Output: data/sports/h2h_rest.json (nightly in learn.yml)
//
// The reasons test (factors_test.mjs) only sees players who PLAYED: it found no drop in their numbers on a back-to-back. The real risk
// of a back-to-back is the other one: the player does not play at all (rest), or plays fewer minutes. The box scores have no "did not
// play" rows, so a sit is read from what IS there: he played his team's last game, and has no row in this one.
//
// How (written before the first run, never changed after seeing results):
//   - a CASE = one team game + one regular of that team: he played the team's previous game (same season) for that team, and averaged
//     MINS+ minutes over his last 5-10 games. Known before the game. Cases where his next game is for another team (trade) are left out.
//   - SAT = he has no box-score row in this game. back-to-back = the previous game was yesterday.
//   - league answer: sit rate on back-to-backs vs all other games, overall, by minutes group, and in 6 equal periods (in date order).
//     REAL = the back-to-back rate is higher in all 6 periods; LEANS = 5 of 6; otherwise NOT SHOWN.
//   - minutes: when he does play, his minutes minus his own recent average, back-to-back vs other games (same 6 periods, same rule).
//   - "is it a habit?": for each back-to-back case the player's OWN earlier back-to-back cases only (3+ needed): sat in 1/3 or more of
//     them ("sitter") vs fewer. HABIT = sitters sit more often than the rest in both halves of the cases.
//   - players: every current regular's own record (cases / sat, all games on file and this season) for the Head-to-head notes.
// Display only: no chance, pick or ticket reads this file.
import fs from 'node:fs'; import path from 'node:path';
import { allRows } from '../../scripts/prob_rows.mjs';
import { ROOT } from '../../scripts/lib.mjs';
export const MINS = 28, NP = 6, GAP = 60;
const day = d => Math.round(Date.parse(d + 'T00:00:00Z') / 864e5), r1 = x => +x.toFixed(1), rate = (s, n) => n ? +(100 * s / n).toFixed(1) : null;
// rows -> cases, oldest first
export function casesOf(rows) { const R = rows.filter(r => r && r.g && r.d && r.p && r.tm && r.min > 0).slice().sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
  const games = new Map(), byP = new Map(); // team -> [{ g, d, P:Set }] ; player -> rows
  const tg = new Map(); for (const r of R) { const k = r.tm + '|' + r.g; let G = tg.get(k); if (!G) { G = { g: r.g, d: r.d, tm: r.tm, P: new Map() }; tg.set(k, G); if (!games.has(r.tm)) games.set(r.tm, []); games.get(r.tm).push(G); } G.P.set(r.p, r);
    if (!byP.has(r.p)) byP.set(r.p, []); byP.get(r.p).push(r); }
  const idx = new Map(); for (const [p, a] of byP) a.forEach((r, i) => idx.set(p + '|' + r.g, i));
  const out = [];
  for (const [tm, a] of games) for (let i = 1; i < a.length; i++) { const G = a[i], Pv = a[i - 1], gap = day(G.d) - day(Pv.d); if (gap < 1 || gap > GAP) continue;
    for (const [p] of Pv.P) { const pr = byP.get(p), j = idx.get(p + '|' + Pv.g), last = pr.slice(Math.max(0, j - 9), j + 1).filter(x => day(Pv.d) - day(x.d) <= GAP); if (last.length < 5) continue;
      const avg = last.reduce((s, x) => s + x.min, 0) / last.length; if (avg < MINS) continue;
      const row = G.P.get(p) || null, nx = pr[j + 1]; if (!row && nx && nx.tm !== tm) continue; // traded away
      out.push({ p, tm, d: G.d, b2b: gap === 1 ? 1 : 0, sat: row ? 0 : 1, avg, dm: row ? row.min - avg : null }); } }
  return out.sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0); }
const tally = C => { const o = { b: [0, 0], r: [0, 0], mb: [0, 0], mr: [0, 0] }; for (const c of C) { const k = c.b2b ? 'b' : 'r'; o[k][0]++; o[k][1] += c.sat; if (c.dm != null) { const m = c.b2b ? 'mb' : 'mr'; o[m][0]++; o[m][1] += c.dm; } }
  return { b2b: { n: o.b[0], sat: o.b[1], pct: rate(o.b[1], o.b[0]) }, rest: { n: o.r[0], sat: o.r[1], pct: rate(o.r[1], o.r[0]) }, minB2b: o.mb[0] ? r1(o.mb[1] / o.mb[0]) : null, minRest: o.mr[0] ? r1(o.mr[1] / o.mr[0]) : null }; };
export const verdictOf = k => k === NP ? 'real' : k === NP - 1 ? 'leans' : 'no';
export function run(rows = allRows(), season = null) { const C = casesOf(rows), n = C.length; if (!n) return null;
  const per = Array.from({ length: NP }, (_, p) => tally(C.slice(Math.floor(p * n / NP), Math.floor((p + 1) * n / NP))));
  const all = tally(C), up = per.filter(x => x.b2b.pct != null && x.rest.pct != null && x.b2b.pct > x.rest.pct).length, minDn = per.filter(x => x.minB2b != null && x.minRest != null && x.minB2b < x.minRest).length;
  // habit: his own earlier back-to-back cases only
  const seen = new Map(), H = []; for (const c of C) { if (!c.b2b) continue; const s = seen.get(c.p) || [0, 0]; if (s[0] >= 3) H.push({ sitter: s[1] / s[0] >= 1 / 3 ? 1 : 0, sat: c.sat }); s[0]++; s[1] += c.sat; seen.set(c.p, s); }
  const hab = A => { const o = { yes: [0, 0], no: [0, 0] }; for (const h of A) { const k = h.sitter ? 'yes' : 'no'; o[k][0]++; o[k][1] += h.sat; } return { sitter: { n: o.yes[0], sat: o.yes[1], pct: rate(o.yes[1], o.yes[0]) }, other: { n: o.no[0], sat: o.no[1], pct: rate(o.no[1], o.no[0]) } }; };
  const hAll = hab(H), hHalf = [hab(H.slice(0, H.length >> 1)), hab(H.slice(H.length >> 1))], habit = hHalf.every(x => x.sitter.n >= 20 && x.sitter.pct > x.other.pct);
  // players: own record, all cases and this season (season start = first date after the summer gap)
  const dates = [...new Set(C.map(c => c.d))]; let start = season; if (!start) { start = dates[0]; for (let i = 1; i < dates.length; i++) if (day(dates[i]) - day(dates[i - 1]) > GAP) start = dates[i]; }
  const P = {}; for (const c of C) { if (!c.b2b) continue; const x = P[c.p] || (P[c.p] = [0, 0, 0, 0, '']); x[0]++; x[1] += c.sat; if (c.d >= start) { x[2]++; x[3] += c.sat; } if (c.sat) x[4] = c.d; }
  const cur = new Set(C.filter(c => c.d >= start).map(c => c.p)); for (const p of Object.keys(P)) if (!cur.has(p)) delete P[p];
  return { updated: new Date().toISOString(), ran: new Date().toISOString().slice(0, 10), from: C[0].d, to: C[n - 1].d, season: start, cases: n, mins: MINS, periods: NP,
    rule: `A regular = played his team's last game and averages ${MINS}+ minutes. Sat = no box-score row in this game. REAL = regulars sit more often on a back-to-back than on other nights in all ${NP} periods; LEANS = ${NP - 1} of ${NP}.`,
    all, per: per.map(x => [x.b2b.pct, x.rest.pct, x.b2b.n, x.minB2b, x.minRest]), up, verdict: verdictOf(up), minDn, minVerdict: verdictOf(minDn),
    groups: [[MINS, 32, `${MINS}-32 minutes`], [32, 99, '32+ minutes']].map(([lo, hi, name]) => ({ name, ...tally(C.filter(c => c.avg >= lo && c.avg < hi)) })),
    habit: { real: habit, all: hAll, halves: hHalf, rule: 'Sitter = sat 1/3 or more of his own earlier back-to-backs (3+ on file). HABIT = sitters sit more than the others in both halves.' },
    players: P, playersKey: ['back-to-backs on file', 'sat', 'this season', 'sat this season', 'last sat'] }; }
// plain note for one player on a back-to-back night (scripts/h2h.mjs). null when the file is missing or has nothing to say.
export function restNote(RJ, name) { if (!RJ || !RJ.all || !RJ.all.b2b || !RJ.all.rest || RJ.verdict === 'no' || !RJ.verdict) return null; const L = RJ.all, x = RJ.players && RJ.players[name], lg = Math.round(L.b2b.pct), ot = Math.round(L.rest.pct);
  if (!x || x[0] < 3) return { t: `Back-to-back tonight: regulars sat ${lg}% of these games vs ${ot}% of other nights (tested). Watch the injury report`, risk: 0 };
  const own = `he sat ${x[1]} of his ${x[0]} back-to-backs on file${x[2] ? ` (${x[3]} of ${x[2]} this season)` : ''}`;
  if (x[1] / x[0] >= 1 / 3) return { t: `Back-to-back tonight: ${own}${RJ.habit && RJ.habit.real ? '. Players who sat before sit again more often (tested)' : ''}. Wait until he is confirmed in`, risk: 1 };
  return { t: `Back-to-back tonight: ${own} (all regulars: ${lg}%, other nights ${ot}%)`, risk: 0 }; }
if (import.meta.url === `file://${process.argv[1]}`) { const out = run(); if (!out) { console.log('rest test: no rows'); process.exit(0); }
  fs.writeFileSync(path.join(ROOT, 'data/sports/h2h_rest.json'), JSON.stringify(out));
  console.log(`rest test: ${out.cases} cases ${out.from} -> ${out.to} (this season from ${out.season})`);
  console.log(`sat: back-to-back ${out.all.b2b.pct}% (${out.all.b2b.sat}/${out.all.b2b.n}) vs other nights ${out.all.rest.pct}% (${out.all.rest.sat}/${out.all.rest.n}); higher in ${out.up}/${NP} periods -> ${out.verdict}`);
  console.log('periods [b2b %, other %, b2b n, min b2b, min other]:', JSON.stringify(out.per));
  console.log(`minutes vs own average when he plays: back-to-back ${out.all.minB2b} vs other ${out.all.minRest}; lower in ${out.minDn}/${NP} -> ${out.minVerdict}`);
  for (const g of out.groups) console.log(g.name, `b2b ${g.b2b.pct}% (${g.b2b.n}) vs ${g.rest.pct}% (${g.rest.n})`);
  console.log('habit:', JSON.stringify(out.habit.all), 'halves', JSON.stringify(out.habit.halves), '->', out.habit.real);
  console.log('players:', Object.keys(out.players).length, Object.entries(out.players).sort((a, b) => b[1][1] - a[1][1]).slice(0, 8).map(([p, x]) => `${p} ${x[1]}/${x[0]}`).join(', ')); }
