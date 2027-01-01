// AFTER A RUN WHERE HIS SHOTS FELL MORE (OR LESS) THAN USUAL, DOES HE COME BACK TO HIS LEVEL? (Target T0 'what changed' notes, Jan 1.)
// Run: node research/nba_h2h/shot_note_test.mjs   (a few seconds)   Output: data/sports/h2h_shot.json (nightly in learn.yml)
//
// The Head-to-head card can say "his shots fell more than usual lately" (scripts/h2h_shot_lib.mjs: points per shot tried over his last
// 5 games, 15%+ above / below his own usual). That is a fact. The question here: may the card COLOR it (red after a hot run = his last
// games look better than tonight will; green after a cold run), i.e. seen BEFORE a game, does it tell which way that game goes against
// the numbers Salim reads on the card (his last-10 average)?
//
// How (written Jan 1 before the first run, never changed after seeing results; a new number = a new test):
//   - a CASE = a player in a game he played, 12+ minutes over his last 5, 5+ games in his last 10 within 60 days, with a shot read from
//     EARLIER games only (the card's own rule, h2h_shot_lib shotGap). HOT = 15%+ more points per try than his usual, COLD = 15%+ fewer,
//     SAME = in between.
//   - RESULT = points that night / his own last-10 points average, all cases of a group together. SIZE = HOT vs COLD in % (expected
//     BELOW zero: the hot run is inside his last 10, so that average is too high for tonight).
//   - 6 equal periods in date order (25+ cases on each side needed for a period to count). LUCK = the HOT / COLD labels shuffled 300 times.
//   - REAL = HOT below COLD in all 6 periods, 3%+ lower overall, beyond 95% of the shuffles. LEANS = 5 of 6, 3%+, beyond 90%.
//     Otherwise NOT FOUND: the card then shows the numbers in grey.
//   - The card may write HOT in red only when REAL / LEANS and the HOT group itself finished under its own last-10 average; COLD in
//     green only when REAL / LEANS and the COLD group itself finished above it.
//   - Reported next to it, not part of the verdict: minutes that night against his last-10 minutes (is it the shots or the playing
//     time?), and the same points result against his SEASON-so-far average (does the run carry on a little against a longer average?).
// Display only: no chance, pick or ticket reads this file. (The model's own shot inputs 'shot' / 'vol' were tested on Dec 30 and are
// not switched on; this note explains the card, it does not change a number.)
import fs from 'node:fs'; import path from 'node:path';
import { allRows } from '../../scripts/prob_rows.mjs';
import { ROOT } from '../../scripts/lib.mjs';
import { shotGap, CUT, L5, MINTRY5, MINU } from '../../scripts/h2h_shot_lib.mjs';
export const NP = 6, GAP = 60, MINN = 25, DRAWS = 300, MINSIZE = 3, SUBJMIN = 12;
const day = d => Math.round(Date.parse(d + 'T00:00:00Z') / 864e5), r1 = x => +x.toFixed(1);
const mean = (a, k) => a.reduce((s, x) => s + x[k], 0) / a.length;
// rows -> cases, oldest first: { d, side: 1 / 0 / -1, got, base, min, bmin, sea }
export function casesOf(rows) { const R = rows.filter(r => r && r.g && r.d && r.p && !r.dnp && r.min > 0).slice().sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0), byP = new Map();
  for (const r of R) { if (!byP.has(r.p)) byP.set(r.p, []); byP.get(r.p).push(r); }
  const C = [];
  for (const a of byP.values()) for (let j = L5 + MINU; j < a.length; j++) { const row = a[j], prev = a.slice(0, j), r10 = prev.slice(-10).filter(x => day(row.d) - day(x.d) <= GAP);
    if (r10.length < 5 || mean(r10.slice(-5), 'min') < SUBJMIN) continue; const base = mean(r10, 'pts'); if (!(base > 0)) continue;
    const sp = shotGap(prev, row.d); if (!sp) continue;
    const sea = prev.filter(x => day(row.d) - day(x.d) <= 200); C.push({ d: row.d, side: sp.side, got: row.pts || 0, base, min: row.min, bmin: mean(r10, 'min'), sea: mean(sea, 'pts') }); }
  return C.sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0); }
const ratio = (A, g = 'got', b = 'base') => { let x = 0, y = 0; for (const s of A) { x += s[g]; y += s[b]; } return y > 0 ? x / y : null; };
const eff = (A, B) => { const x = ratio(A), y = ratio(B); return x != null && y ? 100 * (x / y - 1) : null; };
const rng = seed => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; // seeded: the nightly file does not move from luck alone
export const verdictOf = (ok, size, luck) => size == null ? 'few' : ok === NP && size <= -MINSIZE && luck >= 95 ? 'real' : ok >= NP - 1 && size <= -MINSIZE && luck >= 90 ? 'leans' : 'no';
const grp = A => ({ n: A.length, vsOwn: A.length ? r1(100 * (ratio(A) - 1)) : null, min: A.length ? r1(100 * (ratio(A, 'min', 'bmin') - 1)) : null, vsSeason: A.length ? r1(100 * (ratio(A, 'got', 'sea') - 1)) : null });
export function run(rows = allRows()) { const all = casesOf(rows); if (!all.length) return null; const n = all.length;
  const H = all.filter(c => c.side > 0), Co = all.filter(c => c.side < 0), S = all.filter(c => !c.side), size = H.length >= MINN && Co.length >= MINN ? eff(H, Co) : null;
  const per = []; let ok = 0; for (let p = 0; p < NP; p++) { const lo = all[Math.floor(p * n / NP)].d, hi = p === NP - 1 ? '9999' : all[Math.floor((p + 1) * n / NP)].d, inP = s => s.d >= lo && s.d < hi; const h = H.filter(inP), c = Co.filter(inP), e = h.length >= MINN && c.length >= MINN ? eff(h, c) : null;
    per.push({ from: lo, hot: h.length, cold: c.length, size: e == null ? null : r1(e) }); if (e != null && e < 0) ok++; }
  let luck = null; if (size != null) { const rnd = rng(7373 + H.length), pool = H.concat(Co); let above = 0;
    for (let d = 0; d < DRAWS; d++) { const a = pool.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } if (eff(a.slice(0, H.length), a.slice(H.length)) > size) above++; } luck = Math.round(100 * above / DRAWS); }
  const verdict = verdictOf(ok, size, luck);
  return { updated: new Date().toISOString(), ran: new Date().toISOString().slice(0, 10), from: all[0].d, to: all[n - 1].d, cases: n, periods: NP, verdict, size: size == null ? null : r1(size), ok, luck,
    hot: grp(H), same: grp(S), cold: grp(Co), per,
    rule: `A case = a player in a game he played, with his points per shot tried over his last ${L5} games (${MINTRY5}+ tries; a free throw counts 0.44) set against his own usual from the games before. HOT = ${Math.round(CUT * 100)}%+ more points per try than usual, COLD = ${Math.round(CUT * 100)}%+ fewer. Result = points that night against his own last-10 average. REAL = HOT below COLD in all ${NP} periods, ${MINSIZE}%+ lower overall, beyond 95% of ${DRAWS} shuffles. LEANS = ${NP - 1} of ${NP}, ${MINSIZE}%+, beyond 90%. Otherwise NOT FOUND and the card stays grey.` }; }
if (import.meta.url === `file://${process.argv[1]}`) { const out = run(); if (!out) { console.log('shot note test: no rows'); process.exit(0); }
  fs.writeFileSync(path.join(ROOT, 'data/sports/h2h_shot.json'), JSON.stringify(out));
  const g = (k, x) => `${k} ${x.n} (pts ${x.vsOwn}% vs last 10, ${x.vsSeason}% vs season, min ${x.min}%)`;
  console.log(`shot note test: ${out.cases} cases ${out.from} -> ${out.to}; ${g('HOT', out.hot)}, ${g('SAME', out.same)}, ${g('COLD', out.cold)}`);
  console.log(`size ${out.size}% | periods ${JSON.stringify(out.per.map(p => p.size))} ${out.ok}/${NP} | luck ${out.luck} | verdict ${out.verdict}`); }
