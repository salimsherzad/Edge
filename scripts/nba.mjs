// Real box scores for NBA picks: rosters + last-10 game logs from ESPN, hit rates computed in code.
// The AI is only allowed to choose targets these numbers support (it can go lower, never higher).
import { getJSON, sleep, readJSON } from './lib.mjs';
import { fullInjuries } from './espn_inj.mjs';
// Player tracker (scripts/tracker.mjs): season average, own-target record and miss reasons per player+stat, and recent unexplained drops.
let TRK = null; const trk = () => { if (!TRK) { const a = readJSON('data/sports/tracker/players.json', { rec: {} }), b = readJSON('data/sports/tracker/report.json', { unexplained: [] }); TRK = { rec: a.rec || {}, avgs: a.avgs || {}, odd: b.unexplained || [] }; } return TRK; };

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
    const j = await fullInjuries(await cached(`${SITE}/summary?event=${eventId}`), async u => { try { return await getJSON(u); } catch (e) { return null; } }); // v13.72: full list, not only the 5 newest per team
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
// Player patterns. Walk-forward test Dec 3 (120 regular players, 3,586 games; line set only from earlier games):
//   all games 61% hit a ~60% line; after 1 bad game 64% (small bounce-back); after 2 low games 62% (nothing);
//   after 3 good games in a row only 54% (the line is pumped up by the hot run) -> lower the line or skip;
//   a player's own good/bad rhythm (e.g. "3 good then 1 bad") did NOT predict the next game (same as random order);
//   lowering the line ~15% under the usual level raised hits to 78%. Results are tracked by tag to keep checking.
export function pattern(vals, mins) {
  const n = vals.length; if (n < 6) return null;
  const avg = vals.reduce((a, b) => a + b, 0) / n; if (avg < 2) return null;
  const mAvg = mins.reduce((a, b) => a + b, 0) / mins.length;
  const low = (i) => vals[i] < 0.85 * avg, high = (i) => vals[i] >= avg, normalMin = (i) => mins[i] >= 0.8 * mAvg;
  let flips = 0; for (let i = 0; i < n - 1; i++) if (high(i) !== high(i + 1)) flips++;
  let tag = 'NORMAL', note = '';
  if (high(0) && high(1) && high(2)) { tag = 'HOT'; note = `3 good games in a row (${vals[2]}, ${vals[1]}, ${vals[0]}): next game hits less often (54% in tests), use a lower line`; }
  else if (low(0) && !normalMin(0)) { tag = 'LOW MINUTES'; note = `last game only ${mins[0]} min: check why (injury, blowout, fouls) before picking`; }
  else if (vals[0] < 0.75 * avg && normalMin(0)) { tag = 'BOUNCE-BACK'; note = `bad last game (${vals[0]} vs avg ${avg.toFixed(1)}) on normal minutes: small bounce-back edge (64% in tests)`; }
  if (flips >= 7) note = (note ? note + '; ' : '') + 'up-and-down player (good and bad games swap)';
  return { tag, note, flips };
}

// TEAMMATE CONTEXT (Dec 4, Salim's catch: Maxey 24+ missed when Embiid and LeBron came back). From the season box scores
// (tracker games.json): which of a team's main scorers (15+ pts a game) MISSED some of the last 3 team games but are not ruled
// out today (= RETURNING, their teammates' recent numbers are inflated), and which are OUT today after playing (= more usage
// for others). For every player we also give his averages WITH vs WITHOUT each returning scorer this season.
let TG = null; const tg = () => { if (!TG) { const rows = readJSON('data/sports/tracker/games.json', { rows: [] }).rows || []; const byTm = new Map(); for (const r of rows) { if (!byTm.has(r.tm)) byTm.set(r.tm, []); byTm.get(r.tm).push(r); } TG = byTm; } return TG; };
const SF = { points: r => r.pts, rebounds: r => r.reb, assists: r => r.ast, PRA: r => r.pts + r.reb + r.ast, 'pts+ast': r => r.pts + r.ast, 'pts+reb': r => r.pts + r.reb };
export function teamContext(abbr, injuries) {
  const rows = tg().get(abbr) || []; if (!rows.length) return null;
  const games = [...new Set(rows.map(r => r.d + '|' + r.g))].sort().reverse(); const last3 = new Set(games.slice(0, 3).map(x => x.split('|')[1])), last5 = new Set(games.slice(0, 5).map(x => x.split('|')[1]));
  const byP = new Map(); for (const r of rows) { if (!byP.has(r.p)) byP.set(r.p, []); byP.get(r.p).push(r); }
  const played = r => r && !r.dnp && (r.min || 0) > 0;
  const stars = [...byP].map(([p, rs]) => { const pl = rs.filter(played); return { p, pts: pl.length ? pl.reduce((s, r) => s + r.pts, 0) / pl.length : 0, n: pl.length, gamesPlayed: new Set(pl.map(r => r.g)) }; }).filter(x => x.n >= 3 && x.pts >= 15);
  const st = name => String((injuries || {})[name] || '');
  const returning = stars.filter(x => [...last3].some(g => !x.gamesPlayed.has(g)) && !/out|doubtful|suspend/i.test(st(x.p)) && x.gamesPlayed.size >= 3)
    .map(x => ({ name: x.p, ptsAvg: +x.pts.toFixed(1), missedOfLast3: [...last3].filter(g => !x.gamesPlayed.has(g)).length, status: st(x.p) || 'not on injury report' }));
  const out = stars.filter(x => /out|doubtful|suspend/i.test(st(x.p)) && [...last5].filter(g => x.gamesPlayed.has(g)).length >= 2).map(x => ({ name: x.p, ptsAvg: +x.pts.toFixed(1), status: st(x.p) }));
  // each player's averages with vs without each returning scorer
  const split = name => { const mine = (byP.get(name) || []).filter(played); const res = {}; for (const R of returning) { if (R.name === name) continue; const g = stars.find(x => x.p === R.name).gamesPlayed;
      const w = mine.filter(r => g.has(r.g)), wo = mine.filter(r => !g.has(r.g)); if (w.length < 2 || wo.length < 2) continue;
      res[R.name] = Object.fromEntries(Object.entries(SF).map(([k, f]) => [k, { with: +(w.reduce((s, r) => s + f(r), 0) / w.length).toFixed(1), without: +(wo.reduce((s, r) => s + f(r), 0) / wo.length).toFixed(1) }])); res[R.name].games = { with: w.length, without: wo.length }; }
    return res; };
  return { returning, out, split };
}

export async function factSheet(game, solidBar = 0.8) {
  const out = { players: [], injuries: {} };
  out.injuries = await injuries(game.id);
  out.teamNews = {};
  for (const side of ['away', 'home']) {
    const tm = game[side]; if (!tm || !tm.id) continue;
    let TC = null; try { TC = teamContext(tm.abbr, out.injuries); } catch (e) { console.log('team context error', tm.abbr, e.message); }
    if (TC && (TC.returning.length || TC.out.length)) out.teamNews[tm.abbr] = { returning: TC.returning, out: TC.out };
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
        const tr = trk().rec[p.name + '|' + s.name]; const av = trk().avgs[p.name]; const season = tr ? { avg: tr.avg, games: tr.games, ownTargetHit: tr.rate, n: tr.n, missWhy: tr.missWhy.map(([w, c]) => w + ' x' + c).join(', ') } : av ? { avg: av[s.name], games: av.games } : null;
        if (solid || safe || elev) lines.push({ season, stat: s.name, last5: vals.slice(0, 5), vals10: vals, avg10: +avg10.toFixed(1), pattern: ['points', 'rebounds', 'assists', 'PRA'].includes(s.name) ? pattern(vals, g.map(x => x.min)) : null, solid: solid && { target: `${solid.t}+ ${s.name}`, l10: `${solid.h10}/10`, l5: `${solid.h5}/5`, rate: +solid.r10.toFixed(2) }, safe: safe ? { target: `${safe.t}+ ${s.name}`, l10: `${safe.h10}/10`, l5: `${safe.h5}/5`, rate: +safe.r10.toFixed(2) } : null, elevated: elev ? { target: `${elev.t}+ ${s.name}`, l10: `${elev.h10}/10`, l5: `${elev.h5}/5`, rate: +elev.r10.toFixed(2) } : null });
      }
      const odd = trk().odd.filter(x => x.p === p.name); if (odd.length) out.unexplainedDrops = (out.unexplainedDrops || []).concat(odd.map(x => `${p.name} ${x.d}: ${x.actual} ${x.stat} vs target ${x.target} in ${x.min} min`));
      let context = null; if (TC && (TC.returning.length || TC.out.length)) { const sp = TC.split(p.name); const ret = TC.returning.filter(R => R.name !== p.name);
        context = { teammatesReturning: ret.map(R => R.name), teammatesOut: TC.out.filter(O => O.name !== p.name).map(O => O.name), withWithout: sp,
          note: [ret.length ? `${ret.map(R => R.name).join(' and ')} back (missed recent games): ` + (Object.entries(sp).map(([n, v]) => `${v.points.without} pts without ${n.split(' ').pop()}, ${v.points.with} with`).join('; ') || 'his recent numbers may be inflated') : '', TC.out.filter(O => O.name !== p.name).length ? `${TC.out.filter(O => O.name !== p.name).map(O => O.name).join(' and ')} out: more shots for others` : ''].filter(Boolean).join(' | ') }; }
      if (lines.length) out.players.push({ player: p.name, team: tm.name, teamAbbr: tm.abbr, position: p.pos, status: status || 'no injury listed', min5: +min5.toFixed(1), mins10: g.map(x => x.min), context, lines }); // mins10: minutes newest first (player rules, Dec 9)
    }
  }
  return out;
}

// Highest line allowed, as a share of the 10-game average (elevated = no cap, it is the aggressive tier).
export const CUSHION = { solid: 0.8, safe: 0.9 };
// SEASON CAP (Dec 4 tracker, 17,898 targets): lines under 70% of the season average hit ~78% (under 60%: 82%), 80-90% hit 65%,
// above the average 49%. Safest is capped at 65% of the season average (between the 82% and 75% buckets), Safe at 85%.
export const SEASON_CAP = { solid: 0.65, safe: 0.85, solidPoints: 0.6 };
// Out-of-sample check (Vision's audit, Dec 4; caps judged on the second half of the season, unseen): <=65% hit 82%, <=85% hit 74%.
// By stat, points (and pts+ast) at 65% hit only 77% unseen, so their Safest cap is 60% (81-85% in both halves).

// Keep only AI picks that match the fact sheet (right team, target at or below a verified line).
export function verifyPicks(list, facts, kind) {
  const byName = new Map(facts.players.map(p => [p.player.toLowerCase(), p]));
  const res = [];
  for (const pk of list || []) {
    const fp = byName.get(String(pk.player || '').toLowerCase()); if (!fp) continue;
    const m = String(pk.target || '').match(/(\d+(?:\.\d+)?)\s*\+?\s*(.*)$/); if (!m) continue;
    let want = parseFloat(m[1]); const statTxt = m[2].toLowerCase().replace('over', '').trim();
    const ln = fp.lines.find(l => statTxt.includes(l.stat.toLowerCase()) || (l.stat === 'threes' && /3|three/.test(statTxt)) || (l.stat === 'PRA' && /pra|pts\s*\+\s*reb\s*\+\s*ast/.test(statTxt)));
    if (!ln) continue;
    // TEAMMATES RETURNING (mistakes rule, Dec 4): scoring props on a player whose main teammates are back: no Safe/Elevated; Safest only
    // at or below 65% of what he averages WITH those teammates this season.
    const scoring = /^(points|PRA|pts\+ast|pts\+reb)$/.test(ln.stat), back = fp.context && fp.context.teammatesReturning && fp.context.teammatesReturning.length;
    if (scoring && back && kind !== 'solid') continue;
    let withCap = null; if (scoring && back) { const ws = Object.values(fp.context.withWithout || {}).map(v => v[ln.stat] && v[ln.stat].with).filter(x => x > 0); if (ws.length) withCap = Math.floor(Math.min(...ws) * 0.65); }
    const ref = kind === 'solid' ? ln.solid : kind === 'safe' ? (ln.safe || ln.solid) : (ln.elevated || ln.safe || ln.solid); if (!ref) continue;
    const refT = parseFloat(ref.target); if (want > refT) continue; // never above what the box scores support
    // CUSHION (Dec 3 check of Dec 2 board): Solid picks with the line under 80% of the 10-game average hit 23/27,
    // Solid lines at 80%+ of the average hit only 4/11. Safe lines at 90%+ hit 50%. Lower the line instead of dropping the player.
    const capF = CUSHION[kind]; let lowered = null;
    if (capF && ln.avg10 > 0) { let cap = Math.floor(ln.avg10 * capF); const sc = kind === 'solid' && /^(points|pts\+ast)$/.test(ln.stat) ? SEASON_CAP.solidPoints : SEASON_CAP[kind]; if (sc && ln.season && ln.season.avg > 0 && ln.season.games >= 6) cap = Math.min(cap, Math.floor(ln.season.avg * sc)); if (want > cap && cap >= 1) { lowered = want; want = cap; } }
    if (withCap != null && withCap >= 1 && want > withCap) { lowered = lowered ?? want; want = withCap; } // teammates back: line from his WITH-teammates average
    const v10 = ln.vals10 || ln.last5, v5 = v10.slice(0, 5);
    const h10 = v10.filter(v => v >= want).length, h5 = v5.filter(v => v >= want).length, r10 = h10 / v10.length;
    const out = lowered == null ? pk : { ...pk, target: String(pk.target).replace(m[1], String(want)), why: `${pk.why ? pk.why + '; ' : ''}line lowered from ${lowered}+ for a safety cushion${withCap != null && want === withCap ? ' (teammates back)' : ''}`, hit_prob: Math.max(+pk.hit_prob || 0, r10) };
    res.push({ ...out, team: fp.team, position: fp.position, teammates: fp.context ? fp.context.note : null, last10: `Hit ${h10}/${v10.length} last 10 · ${h5}/5 last 5 · last 5: ${v5.join(', ')} · avg ${ln.avg10}${ln.pattern && (ln.pattern.tag !== 'NORMAL' || ln.pattern.note) ? ` · Pattern: ${ln.pattern.tag}${ln.pattern.note ? ' (' + ln.pattern.note + ')' : ''}` : ''}`, pattern: ln.pattern ? ln.pattern.tag : null, minutes: fp.min5, hit_prob: +Math.min(+out.hit_prob || r10, r10 + 0.05, 0.95).toFixed(2), verified: true }); // cap 95% (Dec 8: a 10/10 streak is not a 100% chance; graded picks at 90%+ hit 59/67 = 88%)
  }
  return res;
}

// ---------- grading finished games ----------
// Game state straight from ESPN (pre / in / post). Used so a board archived at midnight still gets graded once its games end.
export async function gameState(eventId) { const j = await getJSON(`${SITE}/summary?event=${eventId}`); const c = j.header && j.header.competitions && j.header.competitions[0]; return c && c.status && c.status.type ? c.status.type.state : null; }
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
