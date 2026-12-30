// HIS OWN GAMES WITH / WITHOUT A TEAMMATE (T0 "what changed" notes, Dec 29).
// The Head-to-head card already says "X out (22 pts) -> more shots for him possible", measured over ALL players together. This adds the
// player's OWN record: what HE did this season in the games that teammate missed, next to the games they played together.
// Facts only (box scores). Whether the gap may be colored green / red is decided by research/nba_h2h/wo_note_test.mjs (nightly).
//
// RULE (written Dec 29 before the first test run; a new number = a new test, never tune after seeing results):
//   - games = the player's games for THIS team in THIS season, from the teammate's first game for the team on, before tonight (last 40).
//   - WITH = games the teammate also played; WITHOUT = games the teammate has no box-score row. Needs 5+ WITH and 3+ WITHOUT.
//   - GAP = (points + rebounds + assists per game WITHOUT) / (the same WITH) - 1. MORE = +15% or more, LESS = -15% or less.
export const MINW = 5, MINWO = 3, CUT = 0.15, LAST = 40, FRESH = 2, BACKLONG = 3; // BACKLONG (Dec 30): a teammate's return counts as 'long' after 3+ missed games
const r1 = x => +x.toFixed(1);
export const seasonOf = d => { const y = +d.slice(0, 4), m = +d.slice(5, 7); return m >= 8 ? y + 1 : y; };
// index of box-score rows (played rows only): each player's games per team and season in date order, and who played each team game
export function woIndex(rows) { const by = new Map(), pl = new Map();
  for (const r of rows) { if (!r || r.dnp || !(r.min > 0) || !r.g || !r.d || !r.p || !r.tm) continue; const k = r.p + '|' + r.tm + '|' + seasonOf(r.d);
    if (!by.has(k)) by.set(k, []); by.get(k).push(r); const gk = r.g + '|' + r.tm; if (!pl.has(gk)) pl.set(gk, new Set()); pl.get(gk).add(r.p); }
  for (const a of by.values()) a.sort((x, y) => x.d < y.d ? -1 : x.d > y.d ? 1 : 0); return { by, pl }; }
const line = a => ({ n: a.length, pts: r1(a.reduce((s, x) => s + x.pts, 0) / a.length), reb: r1(a.reduce((s, x) => s + x.reb, 0) / a.length), ast: r1(a.reduce((s, x) => s + x.ast, 0) / a.length), min: r1(a.reduce((s, x) => s + x.min, 0) / a.length) });
// player p's split around teammate q on team tm, from games before 'before' (a date). null = not enough games on either side.
export function woSplit(ix, p, tm, q, before) { if (p === q) return null; const sn = seasonOf(before), mine = ix.by.get(p + '|' + tm + '|' + sn), his = ix.by.get(q + '|' + tm + '|' + sn); if (!mine || !his) return null;
  const from = his[0].d, g = mine.filter(x => x.d < before && x.d >= from).slice(-LAST), W = [], O = [];
  for (const x of g) { const s = ix.pl.get(x.g + '|' + tm); (s && s.has(q) ? W : O).push(x); }
  if (W.length < MINW || O.length < MINWO) return null; const w = line(W), wo = line(O), a = w.pts + w.reb + w.ast, b = wo.pts + wo.reb + wo.ast; if (!(a > 0)) return null;
  const gap = b / a - 1; return { w, wo, gap: +gap.toFixed(3), side: gap >= CUT ? 1 : gap <= -CUT ? -1 : 0 }; }
// the card's note. missed = team games the teammate has already missed in a row (null = unknown). WJ = data/sports/h2h_wo.json (the test).
// GREEN only when the test found the gap real (or leaning) AND the absence is fresh (0-2 games): after that his recent numbers hold it already.
// Never RED (first run, Dec 29): players who did LESS without a teammate still played above their own average on such nights
// (+5.9%; a missing regular lifts everyone a little), so "less" is only "no extra lift", said in grey.
const sg = v => (v > 0 ? '+' : '') + Math.round(v) + '%';
export function woNote(WJ, name, sp, missed) { const v = WJ && WJ.verdict, ok = (v === 'real' || v === 'leans') && WJ.fresh && WJ.fresh.more && typeof WJ.fresh.more.vsOwn === 'number', fresh = missed != null && missed <= FRESH;
  const head = `Without ${name} this season (${sp.wo.n} games): ${sp.wo.pts} pts, ${sp.wo.reb} reb, ${sp.wo.ast} ast in ${Math.round(sp.wo.min)} min. With him (${sp.w.n} games): ${sp.w.pts} / ${sp.w.reb} / ${sp.w.ast} in ${Math.round(sp.w.min)} min`;
  const pct = Math.round(Math.abs(sp.gap) * 100), dir = sp.side > 0 ? 'more' : 'less'; let tail, d = 0;
  if (!sp.side) tail = 'about the same either way';
  else if (!fresh) tail = `${pct}% ${dir} without him; he has been out a while, so his recent games already show it`;
  else if (!ok) tail = `${pct}% ${dir} without him (few games; in past games such a gap did not carry on reliably, tested)`;
  else if (sp.side > 0) { d = 1; tail = `${pct}% more without him. In past games players like this did ${sg(WJ.fresh.more.vsOwn)} over their usual on such nights (tested${v === 'leans' ? ', not in every period' : ''})`; }
  else tail = `${pct}% less without him: no extra lift expected, but no drop either (tested)`;
  return { s: `${head} → ${tail}`, d }; }
// TEAMMATE BACK TONIGHT (Dec 30): the other direction. The teammate missed the team's last 'missed' games and is not Out / Doubtful tonight.
// RED only when the nightly test (WJ.back) found it real (or leaning), he missed 3+ games (BACKLONG: the player's last 10 then hold games
// without him), the player did 15%+ MORE without him, and that group finished under its own last-10 in past games. Everything else is grey.
export function woBackNote(WJ, name, sp, missed, status = null) { const B = WJ && WJ.back, v = B && B.verdict, vs = B && B.long && B.long.more && B.long.more.vsOwn, ok = (v === 'real' || v === 'leans') && typeof vs === 'number' && vs < 0, long = missed != null && missed >= BACKLONG;
  const head = `${name} is back tonight after missing ${missed} game${missed === 1 ? '' : 's'} (${status ? `listed ${status}: ` : ''}if he plays). With him this season (${sp.w.n} games): ${sp.w.pts} pts, ${sp.w.reb} reb, ${sp.w.ast} ast in ${Math.round(sp.w.min)} min. Without him (${sp.wo.n} games): ${sp.wo.pts} / ${sp.wo.reb} / ${sp.wo.ast} in ${Math.round(sp.wo.min)} min`;
  const pct = Math.round(Math.abs(sp.gap) * 100); let tail, d = 0;
  if (!sp.side) tail = 'about the same either way';
  else if (sp.side < 0) tail = `${pct}% less without him: his return did not lower players like this in past games (tested)`;
  else if (!long) tail = `${pct}% more without him; he missed only ${missed} game${missed === 1 ? '' : 's'}, so his recent numbers are mostly with him already`;
  else if (!ok) tail = `${pct}% more without him, and his recent games were without him (a drop tonight was not proven in past games, tested)`;
  else { d = -1; tail = `${pct}% more without him, and his last games were without him, so his recent numbers look better than tonight will. When such a teammate returned, players like this did ${sg(vs)} against their last 10 (past games, tested${v === 'leans' ? ', not in every period' : ''})`; }
  return { s: `${head} → ${tail}`, d }; }

