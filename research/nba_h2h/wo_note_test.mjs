// DOES A PLAYER'S OWN "WITH / WITHOUT THIS TEAMMATE" GAP CARRY ON? (Target T0 'what changed' notes, Dec 29.)
// Run: node research/nba_h2h/wo_note_test.mjs   (a few seconds)   Output: data/sports/h2h_wo.json (nightly in learn.yml)
//
// The Head-to-head card now shows each player's own record in the games a teammate who is out tonight has missed this season, next to
// the games they played together (scripts/h2h_wo_lib.mjs). Those are facts. The question here: may the card COLOR the note (green = he
// did more without him, red = less), i.e. does such a gap, seen BEFORE a game, tell which way that game goes?
//
// How (written Dec 29 before the first run, never changed after seeing results; a new number = a new test):
//   - a CASE = a player (12+ minutes over his last 5, 5+ games in his last 10 within 60 days) in a game he played, and a teammate who is
//     ABSENT that night: a regular (18+ minutes over his last 5, last game for this team, no row tonight, at most 20 team games missed in
//     a row, not traded). The player's split around that teammate is built from EARLIER games only, with the card's own rule
//     (h2h_wo_lib woSplit: same team, same season, 5+ games with, 3+ without). MORE = 15%+ more points + rebounds + assists without him,
//     LESS = 15%+ less, SAME = in between.
//   - only FRESH absences count for the verdict (the teammate has missed 0-2 team games before tonight): after that the player's last-10
//     average already holds the absence, and the card says so instead of coloring. LONG absences are reported next to it.
//   - RESULT = points + rebounds + assists that night / his own last-10 average, all cases of a group together. SIZE = MORE vs LESS in %.
//   - 6 equal periods in date order (25+ cases on each side needed for a period to count). LUCK = the MORE / LESS labels shuffled 300 times.
//   - REAL = MORE above LESS in all 6 periods, 3%+ overall, beyond 95% of the shuffles. LEANS = 5 of 6, 3%+, beyond 90%.
//     Otherwise NOT FOUND: the card then shows the numbers in grey, never green / red.
// Display only: no chance, pick or ticket reads this file. (The model's own with / without input 'wo' is a different, shrunk number and
// has its own new-days trial in data/sports/prob_trial.json.)
//
// PART 2 (Dec 30): THE OTHER DIRECTION, "TEAMMATE BACK TONIGHT". Rule written Dec 30 before the first run, never changed after seeing results:
//   - a CASE = the same kind of player in a game he played, and a teammate who is BACK that night: a regular (18+ minutes over his last
//     5 before the absence), plays tonight for this team, had no row in the team's 1-20 games right before tonight (same season, not
//     more than 60 days, did not play elsewhere in between). Split = the same woSplit from EARLIER games only (MORE / SAME / LESS).
//   - only LONG returns count for the verdict (he missed 3+ team games in a row: the player's last-10 average then holds 3+ games without
//     him, so if he did more without him that average is too high for tonight). SHORT returns (1-2 games missed) are reported next to it.
//   - RESULT = points + rebounds + assists that night / his own last-10 average. SIZE = MORE vs LESS in % (expected BELOW zero).
//   - REAL = MORE below LESS in all 6 periods, 3%+ lower overall, beyond 95% of 300 shuffles. LEANS = 5 of 6, 3%+, beyond 90%.
//     The card may write the note RED only when REAL / LEANS and the MORE group itself finished under its own last-10 average.
//   - Honest limit: the past test knows the teammate played. Live, "back" = he missed the last games and is not Out / Doubtful on the
//     injury report, so a late scratch is possible; the note says "if he plays".
import fs from 'node:fs'; import path from 'node:path';
import { allRows } from '../../scripts/prob_rows.mjs';
import { ROOT } from '../../scripts/lib.mjs';
import { woIndex, woSplit, seasonOf, FRESH, MINW, MINWO, CUT, BACKLONG } from '../../scripts/h2h_wo_lib.mjs';
export const NP = 6, GAP = 60, MAXMISS = 20, MINN = 25, DRAWS = 300, MINSIZE = 3, SUBJMIN = 12, REGMIN = 18;
const day = d => Math.round(Date.parse(d + 'T00:00:00Z') / 864e5), r1 = x => +x.toFixed(1);
const mean = (a, k) => a.reduce((s, x) => s + x[k], 0) / a.length, pra = x => x.pts + x.reb + x.ast;
// rows -> cases, oldest first: { d, side: 1 / 0 / -1, fresh: 1 / 0, got, base }
export function casesOf(rows) { const R = rows.filter(r => r && r.g && r.d && r.p && r.tm && !r.dnp && r.min > 0).slice().sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0), ix = woIndex(R);
  const byP = new Map(), tg = new Map(), games = new Map();
  for (const r of R) { if (!byP.has(r.p)) byP.set(r.p, []); byP.get(r.p).push(r); const k = r.tm + '|' + r.g; let G = tg.get(k); if (!G) { G = { g: r.g, d: r.d, tm: r.tm, P: new Map() }; tg.set(k, G); const sk = r.tm + '|' + seasonOf(r.d); if (!games.has(sk)) games.set(sk, []); games.get(sk).push(G); } G.P.set(r.p, r); }
  const idx = new Map(); for (const [p, a] of byP) a.forEach((r, i) => idx.set(p + '|' + r.g, i));
  const before = (p, g, d, n) => { const a = byP.get(p), j = idx.get(p + '|' + g); return a.slice(Math.max(0, j - n), j).filter(x => day(d) - day(x.d) <= GAP); };
  const C = [];
  for (const a of games.values()) for (let i = 1; i < a.length; i++) { const G = a[i], out = [], seen = new Set();
    for (let j = i - 1; j >= 0 && i - j <= MAXMISS + 1; j--) { if (day(G.d) - day(a[j].d) > GAP) break;
      for (const [q, row] of a[j].P) { if (seen.has(q)) continue; seen.add(q); if (G.P.has(q)) continue; // seen at his LAST game for this team; plays tonight = not absent
        const pr = byP.get(q), k = idx.get(q + '|' + row.g), nx = pr.slice(k + 1).find(x => x.d >= G.d) || null, between = pr.slice(k + 1).some(x => x.d < G.d);
        if (between || (nx && nx.tm !== G.tm)) continue; // played elsewhere since, or his next game is for another team (trade)
        const last = pr.slice(Math.max(0, k - 4), k + 1).filter(x => day(row.d) - day(x.d) <= GAP); if (last.length < 3 || mean(last, 'min') < REGMIN) continue;
        out.push({ q, missed: i - 1 - j }); } }
    if (!out.length) continue;
    for (const [p, row] of G.P) { const r10 = before(p, G.g, G.d, 10); if (r10.length < 5 || mean(r10.slice(-5), 'min') < SUBJMIN) continue; const base = r10.reduce((s, x) => s + pra(x), 0) / r10.length; if (!(base > 0)) continue;
      for (const o of out) { const sp = woSplit(ix, p, G.tm, o.q, G.d); if (!sp) continue; C.push({ d: G.d, side: sp.side, fresh: o.missed <= FRESH ? 1 : 0, got: pra(row), base }); } } }
  return C.sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0); }
const ratio = A => { let g = 0, b = 0; for (const s of A) { g += s.got; b += s.base; } return b > 0 ? g / b : null; };
const eff = (A, B) => { const x = ratio(A), y = ratio(B); return x != null && y ? 100 * (x / y - 1) : null; };
const rng = seed => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; // seeded: the nightly file does not move from luck alone
export const verdictOf = (ok, size, luck) => size == null ? 'few' : ok === NP && size >= MINSIZE && luck >= 95 ? 'real' : ok >= NP - 1 && size >= MINSIZE && luck >= 90 ? 'leans' : 'no';
const grp = A => ({ n: A.length, vsOwn: A.length ? r1(100 * (ratio(A) - 1)) : null });
export function run(rows = allRows()) { const all = casesOf(rows); if (!all.length) return null; const F = all.filter(c => c.fresh), L = all.filter(c => !c.fresh), n = F.length;
  const M = F.filter(c => c.side > 0), Lo = F.filter(c => c.side < 0), S = F.filter(c => !c.side), size = M.length >= MINN && Lo.length >= MINN ? eff(M, Lo) : null;
  const per = []; let ok = 0; if (n) for (let p = 0; p < NP; p++) { const lo = F[Math.floor(p * n / NP)].d, hi = p === NP - 1 ? '9999' : F[Math.floor((p + 1) * n / NP)].d, inP = s => s.d >= lo && s.d < hi; const m = M.filter(inP), l = Lo.filter(inP), e = m.length >= MINN && l.length >= MINN ? eff(m, l) : null;
    per.push({ from: lo, more: m.length, less: l.length, size: e == null ? null : r1(e) }); if (e != null && e > 0) ok++; }
  let luck = null; if (size != null) { const rnd = rng(4242 + M.length), pool = M.concat(Lo); let below = 0;
    for (let d = 0; d < DRAWS; d++) { const a = pool.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } if (eff(a.slice(0, M.length), a.slice(M.length)) < size) below++; } luck = Math.round(100 * below / DRAWS); }
  const LM = L.filter(c => c.side > 0), LL = L.filter(c => c.side < 0), longSize = LM.length >= MINN && LL.length >= MINN ? eff(LM, LL) : null, verdict = verdictOf(ok, size, luck);
  return { updated: new Date().toISOString(), ran: new Date().toISOString().slice(0, 10), from: all[0].d, to: all[all.length - 1].d, cases: all.length, periods: NP, verdict, size: size == null ? null : r1(size), ok, luck,
    fresh: { n, more: grp(M), same: grp(S), less: grp(Lo) }, per, long: { n: L.length, more: grp(LM), less: grp(LL), size: longSize == null ? null : r1(longSize) },
    rule: `A case = a player in a game where a regular teammate is out, with his own earlier games this season split into with (${MINW}+) and without (${MINWO}+) that teammate. MORE = ${Math.round(CUT * 100)}%+ more points + rebounds + assists without him, LESS = ${Math.round(CUT * 100)}%+ less. Result = that night against his own last-10 average. Only absences of 0-${FRESH} games count. REAL = MORE above LESS in all ${NP} periods, ${MINSIZE}%+ overall, beyond 95% of ${DRAWS} shuffles. LEANS = ${NP - 1} of ${NP}, ${MINSIZE}%+, beyond 90%. Otherwise NOT FOUND and the card stays grey.` }; }
// PART 2: rows -> cases where a regular teammate is BACK tonight, oldest first: { d, side, long: 1 / 0, got, base }
export function backCasesOf(rows) { const R = rows.filter(r => r && r.g && r.d && r.p && r.tm && !r.dnp && r.min > 0).slice().sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0), ix = woIndex(R);
  const byP = new Map(), tg = new Map(), games = new Map();
  for (const r of R) { if (!byP.has(r.p)) byP.set(r.p, []); byP.get(r.p).push(r); const k = r.tm + '|' + r.g; let G = tg.get(k); if (!G) { G = { g: r.g, d: r.d, tm: r.tm, P: new Map() }; tg.set(k, G); const sk = r.tm + '|' + seasonOf(r.d); if (!games.has(sk)) games.set(sk, []); games.get(sk).push(G); } G.P.set(r.p, r); }
  const idx = new Map(); for (const [p, a] of byP) a.forEach((r, i) => idx.set(p + '|' + r.g, i));
  const before = (p, g, d, n) => { const a = byP.get(p), j = idx.get(p + '|' + g); return a.slice(Math.max(0, j - n), j).filter(x => day(d) - day(x.d) <= GAP); };
  const C = [];
  for (const a of games.values()) { const pos = new Map(a.map((G, i) => [G.g, i]));
    for (let i = 2; i < a.length; i++) { const G = a[i], back = [];
      for (const q of G.P.keys()) { const pr = byP.get(q), k = idx.get(q + '|' + G.g); if (!k) continue; const prev = pr[k - 1]; if (prev.tm !== G.tm || !pos.has(prev.g)) continue; // his game before tonight was for this team, this season
        const missed = i - 1 - pos.get(prev.g); if (missed < 1 || missed > MAXMISS || day(G.d) - day(prev.d) > GAP) continue;
        const last = pr.slice(Math.max(0, k - 5), k).filter(x => day(prev.d) - day(x.d) <= GAP); if (last.length < 3 || mean(last, 'min') < REGMIN) continue;
        back.push({ q, missed }); }
      if (!back.length) continue;
      for (const [p, row] of G.P) { const r10 = before(p, G.g, G.d, 10); if (r10.length < 5 || mean(r10.slice(-5), 'min') < SUBJMIN) continue; const base = r10.reduce((s, x) => s + pra(x), 0) / r10.length; if (!(base > 0)) continue;
        for (const o of back) { if (o.q === p) continue; const sp = woSplit(ix, p, G.tm, o.q, G.d); if (!sp) continue; C.push({ d: G.d, side: sp.side, long: o.missed >= BACKLONG ? 1 : 0, got: pra(row), base }); } } } }
  return C.sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0); }
export const backVerdictOf = (ok, size, luck) => size == null ? 'few' : ok === NP && size <= -MINSIZE && luck >= 95 ? 'real' : ok >= NP - 1 && size <= -MINSIZE && luck >= 90 ? 'leans' : 'no';
export function runBack(rows = allRows()) { const all = backCasesOf(rows); if (!all.length) return null; const F = all.filter(c => c.long), Sh = all.filter(c => !c.long), n = F.length;
  const M = F.filter(c => c.side > 0), Lo = F.filter(c => c.side < 0), S = F.filter(c => !c.side), size = M.length >= MINN && Lo.length >= MINN ? eff(M, Lo) : null;
  const per = []; let ok = 0; if (n) for (let p = 0; p < NP; p++) { const lo = F[Math.floor(p * n / NP)].d, hi = p === NP - 1 ? '9999' : F[Math.floor((p + 1) * n / NP)].d, inP = s => s.d >= lo && s.d < hi; const m = M.filter(inP), l = Lo.filter(inP), e = m.length >= MINN && l.length >= MINN ? eff(m, l) : null;
    per.push({ from: lo, more: m.length, less: l.length, size: e == null ? null : r1(e) }); if (e != null && e < 0) ok++; }
  let luck = null; if (size != null) { const rnd = rng(9191 + M.length), pool = M.concat(Lo); let above = 0;
    for (let d = 0; d < DRAWS; d++) { const a = pool.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } if (eff(a.slice(0, M.length), a.slice(M.length)) > size) above++; } luck = Math.round(100 * above / DRAWS); }
  const SM = Sh.filter(c => c.side > 0), SL = Sh.filter(c => c.side < 0), shortSize = SM.length >= MINN && SL.length >= MINN ? eff(SM, SL) : null, verdict = backVerdictOf(ok, size, luck);
  return { from: all[0].d, to: all[all.length - 1].d, cases: all.length, verdict, size: size == null ? null : r1(size), ok, luck,
    long: { n, more: grp(M), same: grp(S), less: grp(Lo) }, per, short: { n: Sh.length, more: grp(SM), less: grp(SL), size: shortSize == null ? null : r1(shortSize) },
    rule: `A case = a player in a game where a regular teammate is back after missing games, with his own earlier games this season split into with (${MINW}+) and without (${MINWO}+) that teammate. Result = that night against his own last-10 average. Only returns after ${BACKLONG}+ missed games count (his last 10 then hold games without the teammate). REAL = players who did ${Math.round(CUT * 100)}%+ MORE without him finish below those who did LESS in all ${NP} periods, ${MINSIZE}%+ lower overall, beyond 95% of ${DRAWS} shuffles. LEANS = ${NP - 1} of ${NP}, ${MINSIZE}%+, beyond 90%. Otherwise NOT FOUND and the card stays grey. The past test knows the teammate played; live a late scratch is possible.` }; }
if (import.meta.url === `file://${process.argv[1]}`) { const rows = allRows(), out = run(rows); if (!out) { console.log('with / without note test: no rows'); process.exit(0); }
  const bk = runBack(rows); if (bk) out.back = bk;
  fs.writeFileSync(path.join(ROOT, 'data/sports/h2h_wo.json'), JSON.stringify(out));
  console.log(`with / without note test: ${out.cases} cases ${out.from} -> ${out.to}; fresh ${out.fresh.n}: MORE ${out.fresh.more.n} (${out.fresh.more.vsOwn}% vs own avg), SAME ${out.fresh.same.n} (${out.fresh.same.vsOwn}%), LESS ${out.fresh.less.n} (${out.fresh.less.vsOwn}%)`);
  console.log(`size ${out.size}% | periods ${JSON.stringify(out.per.map(p => p.size))} ${out.ok}/${NP} | luck ${out.luck} | verdict ${out.verdict} | long ${out.long.n}: size ${out.long.size}%`); 
  if (bk) { console.log(`teammate BACK test: ${bk.cases} cases; long returns ${bk.long.n}: MORE ${bk.long.more.n} (${bk.long.more.vsOwn}% vs own avg), SAME ${bk.long.same.n} (${bk.long.same.vsOwn}%), LESS ${bk.long.less.n} (${bk.long.less.vsOwn}%)`);
    console.log(`size ${bk.size}% | periods ${JSON.stringify(bk.per.map(p => p.size))} ${bk.ok}/${NP} | luck ${bk.luck} | verdict ${bk.verdict} | short ${bk.short.n}: MORE ${bk.short.more.vsOwn}% LESS ${bk.short.less.vsOwn}% size ${bk.short.size}%`); } }
