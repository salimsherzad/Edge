// Real box scores for NBA picks: rosters + last-10 game logs from ESPN, hit rates computed in code.
// The AI is only allowed to choose targets these numbers support (it can go lower, never higher).
import { getJSON, sleep } from './lib.mjs';

const SITE = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba';
const WEB = 'https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba';
const cache = new Map();
async function cached(url) { if (!cache.has(url)) { cache.set(url, await getJSON(url)); await sleep(120); } return cache.get(url); }

export async function roster(teamId) {
  const j = await cached(`${SITE}/teams/${teamId}/roster`);
  const raw = Array.isArray(j.athletes) ? j.athletes.flatMap(a => Array.isArray(a.items) ? a.items : [a]) : [];
  return raw.map(a => ({ id: String(a.id), name: a.displayName || a.fullName, pos: a.position && (a.position.abbreviation || a.position.name) || '', inj: (a.injuries || []).map(x => x.status || x.type && x.type.description || '').join(', ') }));
}

export async function injuries(eventId) {
  try {
    const j = await cached(`${SITE}/summary?event=${eventId}`);
    const out = {};
    for (const t of j.injuries || []) for (const x of t.injuries || []) { const n = x.athlete && x.athlete.displayName; if (n) out[n] = x.status || (x.type && x.type.description) || 'injured'; }
    return out;
  } catch { return {}; }
}

const num = v => { const n = parseFloat(v); return isFinite(n) ? n : 0; };
const made = v => typeof v === 'string' && v.includes('-') ? num(v.split('-')[0]) : num(v);

export async function lastGames(athleteId, n = 10) {
  const j = await cached(`${WEB}/athletes/${athleteId}/gamelog`);
  const labels = (j.labels || []).map(x => String(x).toUpperCase());
  const ix = k => labels.indexOf(k);
  const meta = j.events || {};
  const rows = [];
  for (const st of j.seasonTypes || []) {
    if (/preseason/i.test(st.displayName || '')) continue;
    for (const cat of st.categories || []) for (const ev of cat.events || []) {
      const s = ev.stats || []; const m = meta[ev.eventId] || {};
      rows.push({ id: ev.eventId, date: m.gameDate || '', opp: m.opponent && (m.opponent.abbreviation || m.opponent.displayName) || '', min: num(s[ix('MIN')]), pts: num(s[ix('PTS')]), reb: num(s[ix('REB')]), ast: num(s[ix('AST')]), tpm: made(s[ix('3PT')]), blk: num(s[ix('BLK')]), stl: num(s[ix('STL')]) });
    }
  }
  const seen = new Set();
  return rows.filter(r => r.date && !seen.has(r.id) && seen.add(r.id)).sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).slice(0, n);
}

const STATS = [
  { key: 'pts', name: 'points', f: g => g.pts, min: 8, step: 1 },
  { key: 'reb', name: 'rebounds', f: g => g.reb, min: 4, step: 1 },
  { key: 'ast', name: 'assists', f: g => g.ast, min: 3, step: 1 },
  { key: 'tpm', name: 'threes', f: g => g.tpm, min: 1, step: 1 },
  { key: 'pra', name: 'PRA', f: g => g.pts + g.reb + g.ast, min: 15, step: 1 },
  { key: 'pr', name: 'pts+reb', f: g => g.pts + g.reb, min: 12, step: 1 },
  { key: 'pa', name: 'pts+ast', f: g => g.pts + g.ast, min: 12, step: 1 },
  { key: 'ra', name: 'reb+ast', f: g => g.reb + g.ast, min: 6, step: 1 }
];
const rate = (vals, t) => vals.length ? vals.filter(v => v >= t).length / vals.length : 0;

// Highest "N+" line that clears both the last-10 and last-5 bar.
function bestLine(vals10, s, bar) {
  const v5 = vals10.slice(0, 5); let best = null;
  for (let t = s.min; t <= Math.max(...vals10, s.min); t += s.step) {
    const r10 = rate(vals10, t), r5 = rate(v5, t);
    if (r10 >= bar && r5 >= bar) best = { t, r10, r5, h10: vals10.filter(v => v >= t).length, h5: v5.filter(v => v >= t).length };
  }
  return best;
}

// Build the verified fact sheet for one game.
// Player rhythm (tested Dec 2 on 377 player lines, vs. the same games in random order):
// after 2 low games in a row the next game hit the line 86% (random order: 78%) -> real bounce-back.
// after 3 good games in a row: 59% (random: 58%) -> no sign of a planned "dip"; one bad game alone: tiny effect.
export function pattern(vals, mins) {
  const n = vals.length; if (n < 6) return null;
  const avg = vals.reduce((a, b) => a + b, 0) / n; if (avg < 2) return null;
  const sd = Math.sqrt(vals.reduce((a, v) => a + (v - avg) ** 2, 0) / n); const cv = sd / avg;
  const mAvg = mins.reduce((a, b) => a + b, 0) / mins.length;
  const low = (i) => vals[i] < 0.85 * avg, high = (i) => vals[i] >= avg;
  const normalMin = (i) => mins[i] >= 0.8 * mAvg; // low game not caused by short minutes (injury/blowout)
  let afterLow = 0, afterLowN = 0, flips = 0;
  for (let i = 0; i < n - 1; i++) { if (low(i + 1)) { afterLowN++; if (high(i)) afterLow++; } } // vals[0] = most recent
  for (let i = 0; i < n - 1; i++) if (high(i) !== high(i + 1)) flips++;
  let tag = 'NORMAL', note = '';
  if (low(0) && low(1) && normalMin(0) && normalMin(1)) { tag = 'BOUNCE-BACK'; note = `2 low games in a row on normal minutes (${vals[1]}, ${vals[0]} vs avg ${avg.toFixed(1)}): due to bounce back`; }
  else if (low(0) && !normalMin(0)) { tag = 'LOW MINUTES'; note = `last game only ${mins[0]} min (check why: injury, blowout, foul trouble)`; }
  else if (vals[0] < 0.75 * avg && normalMin(0)) { tag = 'ONE BAD GAME'; note = `bad last game (${vals[0]} vs avg ${avg.toFixed(1)}), likely back to normal`; }
  else if (flips >= 7 && high(0)) { tag = 'UP-AND-DOWN'; note = `swaps good/bad games (${flips} swaps in ${n}); last one was good, so next may be low: be careful`; }
  else if (flips >= 7 && low(0)) { tag = 'BOUNCE-BACK'; note = `swaps good/bad games (${flips} swaps in ${n}); last one was low, so next should be good`; }
  else if (high(0) && high(1) && high(2)) { tag = 'HOT'; note = '3 good games in a row'; }
  if (cv < 0.18) note = (note ? note + '; ' : '') + 'very steady player';
  
  return { tag, note, steady: +(1 - Math.min(cv, 1)).toFixed(2), flips, afterLow: afterLowN ? `${afterLow}/${afterLowN}` : null };
}

export async function factSheet(game, solidBar = 0.8) {
  const out = { players: [], injuries: {} };
  out.injuries = await injuries(game.id);
  for (const side of ['away', 'home']) {
    const tm = game[side]; if (!tm || !tm.id) continue;
    let ro = []; try { ro = await roster(tm.id); } catch (e) { console.log('roster error', tm.name, e.message); continue; }
    for (const p of ro) {
      const status = out.injuries[p.name] || p.inj || '';
      if (/out|suspend/i.test(status)) continue;
      let g; try { g = await lastGames(p.id, 10); } catch { continue; }
      if (g.length < 5) continue;
      const min5 = g.slice(0, 5).reduce((a, x) => a + x.min, 0) / 5;
      if (min5 < 18) continue;
      const lines = [];
      for (const s of STATS) {
        const vals = g.map(s.f); const avg10 = vals.reduce((a, b) => a + b, 0) / vals.length;
        const solid = bestLine(vals, s, solidBar), safe = bestLine(vals, s, 0.6), elev = bestLine(vals, s, 0.5);
        if (solid || safe || elev) lines.push({ stat: s.name, last5: vals.slice(0, 5), vals10: vals, avg10: +avg10.toFixed(1), pattern: ['points', 'rebounds', 'assists', 'PRA'].includes(s.name) ? pattern(vals, g.map(x => x.min)) : null, solid: solid && { target: `${solid.t}+ ${s.name}`, l10: `${solid.h10}/10`, l5: `${solid.h5}/5`, rate: +solid.r10.toFixed(2) }, safe: safe ? { target: `${safe.t}+ ${s.name}`, l10: `${safe.h10}/10`, l5: `${safe.h5}/5`, rate: +safe.r10.toFixed(2) } : null, elevated: elev ? { target: `${elev.t}+ ${s.name}`, l10: `${elev.h10}/10`, l5: `${elev.h5}/5`, rate: +elev.r10.toFixed(2) } : null });
      }
      if (lines.length) out.players.push({ player: p.name, team: tm.name, teamAbbr: tm.abbr, position: p.pos, status: status || 'no injury listed', min5: +min5.toFixed(1), lines });
    }
  }
  return out;
}

// Keep only AI picks that match the fact sheet (right team, target at or below a verified line).
export function verifyPicks(list, facts, kind) {
  const byName = new Map(facts.players.map(p => [p.player.toLowerCase(), p]));
  const res = [];
  for (const pk of list || []) {
    const fp = byName.get(String(pk.player || '').toLowerCase()); if (!fp) continue;
    const m = String(pk.target || '').match(/(\d+(?:\.\d+)?)\s*\+?\s*(.*)$/); if (!m) continue;
    const want = parseFloat(m[1]); const statTxt = m[2].toLowerCase().replace('over', '').trim();
    const ln = fp.lines.find(l => statTxt.includes(l.stat.toLowerCase()) || (l.stat === 'threes' && /3|three/.test(statTxt)) || (l.stat === 'PRA' && /pra|pts\s*\+\s*reb\s*\+\s*ast/.test(statTxt)));
    if (!ln) continue;
    const ref = kind === 'solid' ? ln.solid : kind === 'safe' ? (ln.safe || ln.solid) : (ln.elevated || ln.safe || ln.solid); if (!ref) continue;
    const refT = parseFloat(ref.target); if (want > refT) continue; // never above what the box scores support
    const v10 = ln.vals10 || ln.last5, v5 = v10.slice(0, 5);
    const h10 = v10.filter(v => v >= want).length, h5 = v5.filter(v => v >= want).length, r10 = h10 / v10.length;
    res.push({ ...pk, team: fp.team, position: fp.position, last10: `Hit ${h10}/${v10.length} last 10 · ${h5}/5 last 5 · last 5: ${v5.join(', ')} · avg ${ln.avg10}${ln.pattern && (ln.pattern.tag !== 'NORMAL' || ln.pattern.note) ? ` · Pattern: ${ln.pattern.tag}${ln.pattern.note ? ' (' + ln.pattern.note + ')' : ''}` : ''}`, pattern: ln.pattern ? ln.pattern.tag : null, minutes: fp.min5, hit_prob: +Math.min(+pk.hit_prob || r10, r10 + 0.05).toFixed(2), verified: true });
  }
  return res;
}

// ---------- grading finished games ----------
export async function boxScore(eventId) {
  const j = await cached(`${SITE}/summary?event=${eventId}`);
  const out = {};
  for (const team of (j.boxscore && j.boxscore.players) || []) for (const st of team.statistics || []) {
    const labels = (st.labels || st.names || st.keys || []).map(x => String(x).toUpperCase());
    const ix = k => labels.indexOf(k);
    for (const a of st.athletes || []) {
      const n = a.athlete && a.athlete.displayName; const s = a.stats || []; if (!n) continue;
      if (a.didNotPlay || !s.length) { out[n] = { dnp: true }; continue; }
      out[n] = { pts: num(s[ix('PTS')]), reb: num(s[ix('REB')]), ast: num(s[ix('AST')]), tpm: made(s[ix('3PT')]), blk: num(s[ix('BLK')]), stl: num(s[ix('STL')]), min: num(s[ix('MIN')]) };
    }
  }
  return out;
}
const STAT_OF = t => { t = t.toLowerCase();
  if (/pra|pts\s*\+\s*reb\s*\+\s*ast|points\s*\+\s*rebounds\s*\+\s*assists/.test(t)) return g => g.pts + g.reb + g.ast;
  if (/pts\s*\+\s*reb|points\s*\+\s*rebounds/.test(t)) return g => g.pts + g.reb;
  if (/pts\s*\+\s*ast|points\s*\+\s*assists/.test(t)) return g => g.pts + g.ast;
  if (/reb\s*\+\s*ast|rebounds\s*\+\s*assists/.test(t)) return g => g.reb + g.ast;
  if (/three|3pm|3-point|3pt/.test(t)) return g => g.tpm;
  if (/rebound/.test(t)) return g => g.reb; if (/assist/.test(t)) return g => g.ast; if (/block/.test(t)) return g => g.blk; if (/steal/.test(t)) return g => g.stl;
  if (/point/.test(t)) return g => g.pts; return null; };
export function statType(target) { const t = String(target).toLowerCase(); return /pra/.test(t) ? 'PRA' : /\+/.test(t.replace(/^\s*\d+(\.\d+)?\s*\+/, '')) ? 'combo' : /three/.test(t) ? 'threes' : /rebound/.test(t) ? 'rebounds' : /assist/.test(t) ? 'assists' : /point/.test(t) ? 'points' : 'other'; }
export function grade(pick, box) {
  const b = box[pick.player]; if (!b) return { result: 'void', why: 'no box score' }; if (b.dnp) return { result: 'void', why: 'did not play' };
  const t = String(pick.target); const under = /under/i.test(t); const m = t.match(/(\d+(?:\.\d+)?)/); const f = STAT_OF(t); if (!m || !f) return { result: 'void', why: 'unreadable target' };
  const line = parseFloat(m[1]), actual = f(b); const plus = /\+/.test(t.slice(m.index, m.index + m[0].length + 2));
  const hit = under ? actual < line : plus ? actual >= line : actual > line;
  return { result: hit ? 'hit' : 'miss', actual, min: b.min };
}
