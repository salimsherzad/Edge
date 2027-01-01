// FULL NBA INJURY LIST (v13.72, Jan 1 2027; target T4 / T0).
// Found Jan 1: ESPN's GAME SUMMARY shows only the 5 NEWEST injury entries per team. A player who has been out for a while drops off the
// end of that list as soon as 5 newer entries exist (Jan 1: P.J. Washington, Darryn Peterson, Kyshawn George were all OUT, none was on their
// game's list). Every reader of the summary then saw "no tag" = healthy: the head-to-head card said "X is back tonight", the model gave him
// chances and did not treat him as out for his teammates, and the injury log wrote "Off list".
// ESPN's LEAGUE injury page (free, no key) carries every entry. fullInjuries() adds the entries the game summary cut off.
// Rules: the game summary wins when a player is on both; an added entry is dropped as stale when the box scores show he PLAYED on a later
// day than the entry's date; if the league page cannot be read the summary is returned unchanged (same as before this file).
// Data repair only: no pick, model or bet rule changes here.
import fs from 'node:fs';
export const LEAGUE_URL = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/injuries';
export const CAP = 5; // what the game summary shows per team (seen Jan 1 2027; the merge does not depend on it)
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z ]/g, '').replace(/\s+(jr|sr|ii|iii|iv)$/, '').replace(/\s+/g, ' ').trim();
const etDate = iso => { try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso)); } catch (e) { return ''; } };

// the league page has no athlete id field: it is in the player-card link (.../player/_/id/4278078/pj-washington)
export const idOf = a => { if (a && a.id) return String(a.id); for (const l of (a && a.links) || []) { const m = /\/id\/(\d+)/.exec((l && l.href) || ''); if (m) return m[1]; } return ''; };
// last day each player really played (box-score rows; a "did not play" row does not count)
export function lastPlayedFrom(rows) { const m = new Map(); for (const r of rows || []) { if (!r || r.dnp || !(r.min > 0)) continue; const k = norm(r.p); if (!m.has(k) || m.get(k) < r.d) m.set(k, r.d); } return m; }

// pure: one game summary + the league page -> the summary's injury blocks with the cut-off entries added (marked extra: 1)
export function mergeInjuries(summ, league, lastPlayed) {
  const blocks = ((summ && summ.injuries) || []).map(t => ({ team: t.team, injuries: (t.injuries || []).slice() })), info = { added: 0, stale: 0, teams: 0 };
  if (!league || !Array.isArray(league.injuries)) return { injuries: blocks, info: { ...info, league: false } };
  const comps = (((summ && summ.header && summ.header.competitions) || [])[0] || {}).competitors || [];
  for (const c of comps) if (c && c.team && !blocks.some(b => b.team && String(b.team.id) === String(c.team.id))) blocks.push({ team: { id: String(c.team.id), abbreviation: c.team.abbreviation, displayName: c.team.displayName }, injuries: [] }); // a team with no entry in the summary
  for (const b of blocks) { const L = league.injuries.find(t => String(t.id) === String(b.team && b.team.id)); if (!L) continue; const have = new Set(b.injuries.map(i => String(i.athlete && i.athlete.id))), names = new Set(b.injuries.map(i => norm(i.athlete && i.athlete.displayName))); let add = 0;
    for (const i of L.injuries || []) { const a = i.athlete || {}, id = idOf(a); if (!id || !a.displayName || have.has(id) || names.has(norm(a.displayName))) continue; // no id = cannot be matched to the roster: left out
      const lp = lastPlayed && lastPlayed.get(norm(a.displayName)); if (lp && i.date && lp > etDate(i.date)) { info.stale++; continue; } // he has played since this entry was written
      have.add(id); names.add(norm(a.displayName)); b.injuries.push({ ...i, athlete: { ...a, id }, extra: 1 }); add++; }
    if (add) { info.added += add; info.teams++; } }
  return { injuries: blocks, info: { ...info, league: true } };
}

let LEAGUE, PLAYED;
// one call for the robots: returns the summary with the full injury blocks (other fields untouched). gj(url) -> JSON or null.
export async function fullInjuries(summ, gj, opts = {}) {
  if (!summ) return summ;
  if (LEAGUE === undefined) { try { LEAGUE = (await gj(LEAGUE_URL)) || null; } catch (e) { LEAGUE = null; } if (!LEAGUE || !Array.isArray(LEAGUE.injuries)) { LEAGUE = null; console.log('full injury list: league page not read, using the game lists only (5 newest per team)'); } }
  if (PLAYED === undefined) { try { PLAYED = lastPlayedFrom(JSON.parse(fs.readFileSync(opts.tracker || 'data/sports/tracker/games.json', 'utf8')).rows); } catch (e) { PLAYED = new Map(); } }
  const m = mergeInjuries(summ, LEAGUE, PLAYED); return { ...summ, injuries: m.injuries, injFull: m.info };
}
