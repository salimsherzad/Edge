// SHOT ATTEMPTS FOR EVERY BOX-SCORE ROW (Target T1, Dec 30). The tracker rows only had the results (points, threes made). ESPN's box
// score also has HOW he got them: field goals made-attempted, threes made-attempted, free throws made-attempted. With the attempts the
// model can tell "he scored more because he shot more" (a role that stays) from "he scored more because more shots fell" (luck that
// usually fades). Added to a row as: fg (field goals made), fga (field goals tried), tpa (threes tried), fta (free throws tried).
// Free throws made = pts - 2 x fg - tpm, so it is not stored. Free ESPN data, no key.
// Used by scripts/tracker.mjs (new games get the fields at once; older games of this season are filled a few hundred a run) and
// scripts/shots_backfill.mjs (the past-season files, run once).
const SITE = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba';
// one athlete's stat list -> { fg, fga, tpa, fta } or null when the box score has no clean shot numbers
export function shotsOf(v, ix) { const pair = k => { const i = ix(k); return i < 0 ? [NaN, NaN] : String(v[i] == null ? '' : v[i]).split('-').map(x => x === '' ? NaN : Number(x)); };
  const [fg, fga] = pair('FG'), [tp, tpa] = pair('3PT'), [ft, fta] = pair('FT');
  return [fg, fga, tp, tpa, ft, fta].every(x => Number.isInteger(x) && x >= 0) && fg <= fga && tp <= tpa && ft <= fta && tpa <= fga ? { fg, fga, tpa, fta } : null; }
// every player's shots in one ESPN game summary: Map(name -> { fg, fga, tpa, fta })
export function shotsInSummary(j) { const out = new Map();
  for (const tb of (j && j.boxscore && j.boxscore.players) || []) for (const s of tb.statistics || []) { const lab = (s.labels || []).map(x => String(x).toUpperCase()), ix = k => lab.indexOf(k);
    for (const a of s.athletes || []) { const n = a.athlete && a.athlete.displayName; if (!n || a.didNotPlay || !(a.stats || []).length) continue; const sh = shotsOf(a.stats, ix); if (sh) out.set(n, sh); } }
  return out; }
// a row's shot numbers must agree with its points (2 x fg + threes + free throws made, free throws made between 0 and tried)
export const shotOk = (r, sh) => { const ft = r.pts - 2 * sh.fg - r.tpm; return ft >= 0 && ft <= sh.fta && r.tpm <= sh.tpa; };
// Fill the shot fields of games that do not have them yet. db = { done, rows, shots?, shotsTry? }; db.shots = games already filled,
// db.shotsTry = { game: failed tries } (a game is left alone after 3). Newest games first. Returns how many games were filled.
export async function fillShots(db, { getJSON, sleep, max = 200, ms = 150000, each } = {}) { const have = new Set(db.shots || []), tries = db.shotsTry || {}, byG = new Map();
  for (const r of db.rows) { if (r.dnp || !(r.min > 0)) continue; if (!byG.has(r.g)) byG.set(r.g, []); byG.get(r.g).push(r); }
  const need = [...byG.keys()].filter(g => !have.has(g) && (tries[g] || 0) < 3 && byG.get(g).some(r => r.fga == null)).sort((a, b) => (byG.get(b)[0].d < byG.get(a)[0].d ? -1 : 1));
  const t0 = Date.now(); let filled = 0, n = 0;
  for (const g of need) { if (n >= max || Date.now() - t0 > ms) break; n++; let j; try { j = await getJSON(`${SITE}/summary?event=${g}`); } catch { tries[g] = (tries[g] || 0) + 1; continue; }
    const S = shotsInSummary(j); let ok = 0; for (const r of byG.get(g)) { const sh = S.get(r.p); if (sh && shotOk(r, sh)) { Object.assign(r, sh); ok++; } }
    if (ok >= 10) { have.add(g); filled++; delete tries[g]; } else tries[g] = (tries[g] || 0) + 1;
    if (each) each(filled, need.length); if (sleep) await sleep(60); }
  db.shots = [...have]; if (Object.keys(tries).length) db.shotsTry = tries; else delete db.shotsTry; return { filled, left: need.length - filled }; }
