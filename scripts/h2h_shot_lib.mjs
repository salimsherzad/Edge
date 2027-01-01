// DID HIS SHOTS FALL MORE (OR LESS) THAN USUAL LATELY? (T0 "what changed" notes, Jan 1.)
// A player's last 5 games can look strong only because more of his shots went in than normally do. Shots tried are his role;
// the share that falls swings from week to week. This reads, from box scores only, his points per shot tried over the last 5
// games next to his own usual, so the card can say "his recent points are above what his shots normally give".
// Facts only. Whether the note may be colored red / green is decided by research/nba_h2h/shot_note_test.mjs (nightly).
//
// RULE (written Jan 1 before the first test run; a new number = a new test, never tune after seeing results):
//   - a TRY = a shot from the field or 0.44 of a free throw (the usual way to count a trip to the line).
//   - LAST 5 = his 5 newest games, all inside 60 days and all with shot numbers, 40+ tries together.
//   - USUAL = the up to 30 games right before those 5: 10+ games with shot numbers and 100+ tries.
//   - GAP = (points per try in the last 5) / (points per try usual) - 1. HOT = +15% or more, COLD = -15% or less.
export const L5 = 5, USUALN = 30, MINU = 10, MINTRY5 = 40, MINTRYU = 100, CUT = 0.15, GAPDAYS = 60, FT = 0.44;
const day = d => Math.round(Date.parse(d + 'T00:00:00Z') / 864e5);
const has = r => r && typeof r.fga === 'number' && typeof r.fta === 'number' && r.fga >= 0 && r.fta >= 0;
const sums = a => { let pts = 0, tr = 0; for (const r of a) { pts += r.pts || 0; tr += r.fga + FT * r.fta; } return { pts, tr }; };
// games = his played games BEFORE tonight, oldest first (rows with d, pts, fga, fta). before = tonight's date. null = not enough to say.
export function shotGap(games, before) { if (!games || games.length < L5 + MINU) return null; const last = games.slice(-L5);
  if (last.some(r => !has(r) || day(before) - day(r.d) > GAPDAYS)) return null;
  const us = games.slice(0, -L5).slice(-USUALN).filter(has); if (us.length < MINU) return null;
  const a = sums(last), b = sums(us); if (a.tr < MINTRY5 || b.tr < MINTRYU || !(b.pts > 0)) return null;
  const e5 = a.pts / a.tr, eu = b.pts / b.tr, gap = e5 / eu - 1;
  return { e5: +e5.toFixed(2), eu: +eu.toFixed(2), n: us.length, p5: +(a.pts / L5).toFixed(1), fair: +(eu * a.tr / L5).toFixed(1), gap: +gap.toFixed(3), side: gap >= CUT ? 1 : gap <= -CUT ? -1 : 0 }; }
// the card's note, or null (no clear gap = no note: the card is long enough). SJ = data/sports/h2h_shot.json (the nightly test).
// RED (hot) only when the test found it real (or leaning) AND hot players themselves finished under their last-10 average in past games.
// GREEN (cold) only when the test found it real (or leaning) AND cold players finished above their last-10 average. Otherwise grey.
const pc = v => (Math.abs(v) < 10 ? Math.abs(v).toFixed(1) : Math.round(Math.abs(v))) + '%';
export function shotNote(SJ, sp) { if (!sp || !sp.side) return null; const v = SJ && SJ.verdict, ok = v === 'real' || v === 'leans', H = SJ && SJ.hot, C = SJ && SJ.cold, lean = v === 'leans' ? ', not in every period' : '';
  if (sp.side > 0) { const head = `His shots fell more than usual lately: ${sp.p5} pts a game over his last 5; at his usual shooting the same shots give about ${sp.fair}`;
    if (ok && H && typeof H.vsOwn === 'number' && H.vsOwn < 0) return { s: `${head} → his recent points look better than tonight will. Players like this scored ${pc(H.vsOwn)} under their last 10 in past games (tested${lean})`, d: -1 };
    return { s: `${head} → a drop after such a run was not proven in past games (tested)`, d: 0 }; }
  const head = `His shots fell less than usual lately: ${sp.p5} pts a game over his last 5; at his usual shooting the same shots give about ${sp.fair}`;
  if (ok && C && typeof C.vsOwn === 'number' && C.vsOwn > 0) return { s: `${head} → his recent points look worse than tonight will. Players like this scored ${pc(C.vsOwn)} above their last 10 in past games (tested${lean})`, d: 1 };
  return { s: `${head} → a bounce back after such a run was not proven in past games (tested)`, d: 0 }; }
