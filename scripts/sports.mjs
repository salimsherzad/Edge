// Sports robot: builds each day's board, keeps confirming players through the day, resets daily.
// Runs on GitHub Actions (see .github/workflows/robots.yml). Writes data/sports/<SPORT>.json
import { readJSON, writeJSON, getJSON, claude, parseJSON, nyDate, sleep, banFilter } from './lib.mjs';
import { factSheet, verifyPicks, boxScore, grade, statType, gameState } from './nba.mjs';
import fs from 'fs';

const PATHS = { NBA: 'basketball/nba', NFL: 'football/nfl', NHL: 'hockey/nhl', MLB: 'baseball/mlb', NCAAB: 'basketball/mens-college-basketball', NCAAF: 'football/college-football', WNBA: 'basketball/wnba', Soccer: 'soccer/eng.1' };
const cfg = readJSON('data/config.json', {});
const sports = (cfg.sports || ['NBA']).filter(s => PATHS[s]);
const MAX_GAMES = cfg.max_games_per_run ?? 6;
const MAX_CALLS = cfg.max_calls_per_day ?? 40;
const today = nyDate();
const usage = readJSON('data/sports/_usage.json', {});
if (usage.date !== today) { usage.date = today; usage.calls = 0; }

const PICK = '{"player":"","team":"","position":"","target":"","last10":"e.g. hit 7 of last 10, avg 27.4","minutes":"projected minutes, e.g. 34","hit_prob":0.0,"status":"confirmed|expected|questionable","why":"short"}';
const SYS = (sport, stage) => `You are a disciplined, sharp ${sport} player-prop analyst working a full day's board. Today is ${new Date().toDateString()} (US Eastern).
Use web search to VERIFY current facts before every pick: the official injury report, who is OUT / doubtful / questionable / probable, confirmed or projected starting lineups and positions, minutes and usage trends, last 5-10 games, matchup and defense vs position, pace, rest and back-to-backs, and late news from official team and league accounts and trusted beat reporters/insiders on X/Twitter (search x.com posts by the league's official injury-report accounts, each team's official account and its beat reporters), the official league injury report, and ESPN.
Stage of this check: ${stage}. ${stage === 'final check' ? 'Lineups should be close to final: confirm who is actually active and starting, and drop anyone ruled out.' : stage === 'confirming' ? 'Re-check injury and status news since the last check; update targets if roles changed.' : 'Build the first version of the board.'}
Rules:
- How the pros pick props (follow every step): 1) MINUTES FIRST: project tonight's minutes from the last 5/10/20 games and season, then adjust for back-to-backs, rest, minutes limits, foul trouble and coach rotation habits. No minutes, no pick. 2) BLOWOUT RISK: check the spread and total. A big spread (about 10+) means starters can sit the 4th quarter, so avoid overs on stars in likely blowouts; a high total with a close spread is the best spot for overs. 3) ROLE AND POSITION: every target must fit what the player actually does in his role (guards: points, assists, threes, PRA; wings: points, rebounds, threes; bigs: rebounds, points, blocks, double-doubles). Never give a stat he does not regularly produce (no assists for non-passers, no threes for non-shooters). 4) INJURY CASCADE: when a teammate is out, decide who absorbs it. If a scorer sits, the next shooter's points rise; if a playmaker sits, the next ball-handler's assists rise. These are often the best spots (use them for Elevated). 5) HIT RATES: check how often he cleared the target over the last 5 and last 10 games, the season, and against this opponent. Around 60%+ over the last 10 is a solid signal, 70%+ is strong; he does not need to hit every game, but the target must be something he reaches regularly. 6) MATCHUP: use the opponent's defense against his position (not just team defense), the pace of both teams, and home/away splits. 7) Set the target at a level he realistically reaches tonight, not his best game. OVERS ONLY (Salim, Dec 13): every pick is an over ('X+ points', 'X+ rebounds', 'X+ assists', 'X+ PRA'); never give an under. If the evidence points down for a stat, skip that stat and pick one he clears. SAFETY LEVELS (strict): SAFEST picks need at least 80%, SAFE picks 60-79%, ELEVATED picks 50-60%. Reach a level by LOWERING THE TARGET rather than dropping the player: if a player has a 68% chance at 25+ points but 80% at 18+, the safest pick is '18+ points' and the safe pick can be '25+ points'. hit_prob must be your honest estimate; never inflate it. Apply the same logic to football (snap share, targets, routes, red-zone role), hockey (ice time, power-play role) and other sports.
- Three lists. "solid" = SAFEST: at least 80% to hit (use his floor, lower the number as needed). "safe" = SAFE: 60-79% to hit, a normal realistic line. "elevated" = ELEVATED: 50-60% to hit with real upside tonight (role boost from injuries, great matchup, hot streak). A player can appear in more than one list with different targets.
- No fixed number of picks: include every player with a real, verified edge. Never include a player who is OUT.
- status: "confirmed" only when the player is officially active/starting or clearly healthy with no doubt; "expected" when likely to play but not yet official; "questionable" when listed questionable or doubtful.
- target: concrete, like "25+ points", "Over 8.5 rebounds", "40+ PRA", "3+ threes". hit_prob: honest probability 0-1.
- Never state a fact you did not verify. If there is no edge, return empty lists.
Reply with ONLY one JSON object: {"summary":"one sentence","injuries":["Player (team) - status"],"teams":[{"team":"","note":"short: form, pace, motivation"}],"solid":[${PICK}],"safe":[${PICK}],"elevated":[${PICK}]}`;

// ---------- results: grade finished games, learn from misses ----------
const results = readJSON('data/sports/results.json', { picks: [] });
const gradedIds = new Set(results.picks.map(p => p.key));
async function gradeBoard(board) {
  if (board.sport !== 'NBA') return 0; let n = 0;
  for (const g of board.games || []) {
    if (g.graded || !((g.solid || []).length + (g.safe || []).length + (g.elevated || []).length)) continue;
    // FIX Dec 4: the board was archived at midnight with games still 'in'/'pre', so they were never graded. Ask ESPN directly once a game is 2.5h+ old.
    if (g.state !== 'post' && g.start && Date.now() - Date.parse(g.start) > 2.5 * 3600e3) { try { const s = await gameState(g.id); if (s) g.state = s; } catch (e) { } }
    if (g.state !== 'post') continue;
    let box; try { box = await boxScore(g.id); } catch (e) { console.log('box score fetch failed', g.short, e.message); continue; }
    if (!Object.keys(box).length) continue;
    for (const kind of ['solid', 'safe', 'elevated']) for (const p of g[kind] || []) {
      const key = board.date + '|' + g.id + '|' + p.player + '|' + p.target; if (gradedIds.has(key)) continue;
      const r = grade(p, box); gradedIds.add(key);
      results.picks.push({ key, date: board.date, sport: board.sport, game: g.short, player: p.player, target: p.target, kind, stat: statType(p.target), prob: p.hit_prob, verified: !!p.verified, pattern: p.pattern || null, ...r }); n++;
    }
    g.graded = true;
  }
  return n;
}
function summarize() {
  const pk = results.picks.filter(p => p.result !== 'void');
  const grp = f => { const m = {}; for (const p of pk) { const k = f(p); (m[k] ||= { n: 0, hit: 0 }); m[k].n++; if (p.result === 'hit') m[k].hit++; } for (const v of Object.values(m)) v.rate = +(v.hit / v.n).toFixed(3); return m; };
  results.summary = { bySport: grp(p => p.sport), byKind: grp(p => p.sport + ' ' + p.kind), byStat: grp(p => p.sport + ' ' + p.kind + ' ' + p.stat), last7: grp(p => Date.now() - Date.parse(p.date) < 7 * 864e5 ? p.sport + ' ' + p.kind : 'older'), byPattern: grp(p => p.sport + ' ' + (p.pattern || 'unknown')) };
  // auto-tighten: if Solid misses its 80% promise, demand 9 of 10 next time
  const sol = results.summary.byKind['NBA solid']; results.tighten = !!(sol && sol.n >= 20 && sol.rate < 0.75);
  results.updated = new Date().toISOString(); results.picks = results.picks.slice(-1500);
}
function lessons(sport) {
  const s = results.summary && results.summary.byStat || {}; const out = [];
  for (const [k, v] of Object.entries(s)) if (k.startsWith(sport + ' ') && v.n >= 8) { const pct = Math.round(v.rate * 100); const need = k.includes('solid') ? 80 : k.includes(' safe') ? 60 : 50; if (pct < need - 5) out.push(`${k.slice(sport.length + 1)} picks hit only ${pct}% (${v.hit}/${v.n}) - be stricter, lower those lines or skip them`); else if (pct >= need + 5) out.push(`${k.slice(sport.length + 1)} picks hit ${pct}% (${v.hit}/${v.n}) - working well`); }
  const recentMiss = results.picks.filter(p => p.sport === sport && p.result === 'miss').slice(-12).map(p => `${p.player} ${p.target} (got ${p.actual})`);
  if (recentMiss.length) out.push('Recent misses to learn from: ' + recentMiss.join('; '));
  return out.length ? '\nLESSONS FROM OUR OWN GRADED RESULTS (apply them):\n- ' + out.join('\n- ') : '';
}
async function teamNews(sport, g) {
  if (sport !== 'NBA') return '';
  const items = [];
  for (const side of ['away', 'home']) { const t = g[side]; if (!t || !t.id) continue;
    try { const j = await getJSON(`https://site.api.espn.com/apis/site/v2/sports/basketball/nba/news?team=${t.id}&limit=5`); for (const a of (j.articles || []).slice(0, 5)) items.push(`[${t.abbr}] ${a.headline}${a.published ? ' (' + a.published.slice(0, 10) + ')' : ''}`); } catch { } }
  return items.length ? '\nLATEST ESPN TEAM NEWS:\n- ' + items.join('\n- ') : '';
}

function stageFor(g, now) {
  if (g.state === 'post') return 'done';
  const mins = (Date.parse(g.start) - now) / 60000;
  if (g.state === 'in' || mins <= 0) return 'started';
  if (mins <= 75) return 'final check';
  if (mins <= 240) return 'confirming';
  return 'building';
}
const REFRESH_MIN = { 'building': 360, 'confirming': 120, 'final check': 45 };

async function runSport(sport) {
  const file = `data/sports/${sport}.json`;
  let board = readJSON(file, null);
  if (board && board.date !== today) { await gradeBoard(board); writeJSON(`data/sports/history/${sport}-${board.date}.json`, board); }
  // also finish grading the last few archived boards (games that ended after midnight)
  try { for (const f of fs.readdirSync('data/sports/history').filter(f => f.startsWith(sport + '-')).sort().slice(-3)) { const h = readJSON('data/sports/history/' + f, null); if (h && h.games && h.games.some(g => !g.graded && ((g.solid || []).length + (g.safe || []).length + (g.elevated || []).length))) { if (await gradeBoard(h)) writeJSON('data/sports/history/' + f, h); } } } catch (e) { console.log('history grading failed', e.message); }
  if (!board || board.date !== today) board = { sport, date: today, updated: null, games: [] };
  const ymd = today.replace(/-/g, '');
  let events = [];
  try { events = (await getJSON(`https://site.api.espn.com/apis/site/v2/sports/${PATHS[sport]}/scoreboard?dates=${ymd}`)).events || []; }
  catch (e) { console.log(sport, 'schedule error', e.message); return false; }
  const now = Date.now(); let changed = false;
  const byId = new Map(board.games.map(g => [g.id, g]));
  board.games = events.map(e => {
    const c = (e.competitions || [])[0] || {}; const tm = (c.competitors || []).map(x => ({ ha: x.homeAway, id: x.team && x.team.id, name: x.team && (x.team.shortDisplayName || x.team.displayName), abbr: x.team && x.team.abbreviation }));
    const old = byId.get(e.id) || {};
    return Object.assign({ solid: [], safe: [], elevated: [], injuries: [], teams: [], checks: 0 }, old, {
      id: e.id, name: e.name, short: e.shortName, start: e.date,
      away: tm.find(x => x.ha === 'away') || tm[0] || {}, home: tm.find(x => x.ha === 'home') || tm[1] || {},
      state: e.status && e.status.type && e.status.type.state, status: e.status && e.status.type && e.status.type.shortDetail
    });
  });
  for (const g of board.games) { const st = stageFor(g, now); if (g.stage !== st) { g.stage = st; changed = true; } }
  if (await gradeBoard(board)) changed = true;
  if (sport === 'NBA') {
    const factsFile = `data/sports/facts/${sport}.json`; const factsOld = readJSON(factsFile, {});
    const fx = { sport, date: today, updated: new Date().toISOString(), tighten: !!results.tighten, lessons: lessons(sport), games: [] };
    for (const g of board.games.filter(x => x.stage !== 'done' && x.stage !== 'started')) {
      const old = factsOld.date === today && (factsOld.games || []).find(x => x.id === g.id);
      if (old && Date.now() - Date.parse(old.updated) < 50 * 60000) { fx.games.push(old); continue; }
      try { const f = await factSheet(g, results.tighten ? 0.9 : 0.8); fx.games.push({ id: g.id, name: g.name, short: g.short, start: g.start, stage: g.stage, away: g.away, home: g.home, updated: new Date().toISOString(), injuries: f.injuries, news: (await teamNews(sport, g)).trim(), unexplainedDrops: f.unexplainedDrops || [], teamNews: f.teamNews || {}, players: f.players }); console.log(sport, g.short, 'facts for', f.players.length, 'players'); }
      catch (e) { console.log(sport, g.short, 'facts error', e.message); }
    }
    writeJSON(factsFile, fx); changed = true;
  }
  if (cfg.ai_picks === 'scheduled' || !process.env.ANTHROPIC_API_KEY) { if (changed) { board.updated = board.updated || null; writeJSON(file, board); } return changed; }
  const due = board.games.filter(g => REFRESH_MIN[g.stage] && (!g.updated || now - Date.parse(g.updated) > REFRESH_MIN[g.stage] * 60000 || (g.stage === 'final check' && g.lastStage !== 'final check')))
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start)).slice(0, MAX_GAMES);
  for (const g of due) {
    if (usage.calls >= MAX_CALLS) { console.log('daily call budget reached'); break; }
    const model = g.checks ? (cfg.model_check || 'claude-sonnet-5-5') : (cfg.model_build || 'claude-opus-5-5');
    const prev = g.checks ? `\nPrevious board for this game (re-verify, keep what still holds, drop what changed): ${JSON.stringify({ solid: g.solid, safe: g.safe, elevated: g.elevated, injuries: g.injuries })}` : '';
    let facts = null;
    if (sport === 'NBA') { try { facts = await factSheet(g, results.tighten ? 0.9 : 0.8); console.log(sport, g.short, 'verified players', facts.players.length); if (!facts.players.length) facts = null; } catch (e) { console.log('box score error', e.message); facts = null; } }
    const factTxt = facts ? `\n\nVERIFIED BOX-SCORE FACTS (from official game logs, computed in code - trust these over anything you read):\n${JSON.stringify(facts)}\nHARD RULES: pick ONLY players listed above, ONLY from their listed lines. For a SAFEST (solid) pick use that player's "solid" target or a LOWER number of the same stat; for a SAFE pick use his "safe" target or lower; for an ELEVATED pick use his "elevated" target or lower. Never go above the listed target. Use web search only for news: injuries, lineup changes, minutes, blowout risk, role changes since the last game. Drop a player if the news hurts his minutes or role.` : '';
    try {
      usage.calls++;
      const news = await teamNews(sport, g);
      const { text, srcs } = await claude({ system: SYS(sport, g.stage) + lessons(sport), user: `Game: ${g.name}, starts ${new Date(g.start).toLocaleString('en-US', { timeZone: 'America/New_York' })} ET.${prev}${news}${factTxt}`, model, search: true, maxUses: 8, maxTokens: 7000 });
      const a = parseJSON(text);
      if (facts) { a.solid = verifyPicks(a.solid, facts, 'solid'); a.safe = verifyPicks(a.safe, facts, 'safe'); a.elevated = verifyPicks(a.elevated, facts, 'elevated'); }
      { const banned = readJSON('data/sports/banned.json', { players: [] }); for (const k of ['solid', 'safe', 'elevated']) a[k] = banFilter(a[k], banned, k).list.filter(p => p.pattern !== 'HOT'); }
      // second pass: anything under the safety level gets its line lowered instead of being dropped
      const weak = [...(a.solid || []).filter(p => (+p.hit_prob || 0) < 0.8).map(p => ({ ...p, list: 'solid', need: 0.8 })), ...(a.safe || []).filter(p => (+p.hit_prob || 0) < 0.6).map(p => ({ ...p, list: 'safe', need: 0.6 })), ...(a.elevated || []).filter(p => (+p.hit_prob || 0) < 0.5).map(p => ({ ...p, list: 'elevated', need: 0.5 }))];
      if (!facts && weak.length && usage.calls < MAX_CALLS) {
        try {
          usage.calls++;
          const r2 = await claude({ system: 'You adjust player-prop targets to safer lines. For each pick, LOWER the number (points, rebounds, assists, PRA, threes, yards...) until the player clears it with at least the required probability, based on his recent game logs, minutes and role tonight. Keep the same stat type unless another stat in his role is clearly safer. Give an honest hit_prob. If no realistic line reaches the level, drop the pick. Reply ONLY JSON: {"picks":[{"player":"","list":"solid|safe|elevated","target":"","last10":"","hit_prob":0.0,"why":"short"}]}', user: JSON.stringify(weak), model: cfg.model_check || 'claude-sonnet-5-5', search: true, maxUses: 4, maxTokens: 4000 });
          const fixed = parseJSON(r2.text).picks || [];
          for (const f of fixed) { const L = f.list === 'elevated' ? a.elevated : f.list === 'safe' ? a.safe : a.solid; const o = (L || []).find(x => x.player === f.player); if (o) Object.assign(o, { target: f.target, hit_prob: f.hit_prob, last10: f.last10 || o.last10, why: f.why || o.why, lowered: true }); }
        } catch (e) { console.log('lower-line pass error', e.message); }
      }
      const clean = (l, min) => (l || []).filter(p => p && p.player && p.target && !/out/i.test(p.status || '') && (+p.hit_prob || 0) >= min).map(p => ({ ...p, hit_prob: Math.max(0.03, Math.min(0.97, +p.hit_prob || 0.5)) }));
      Object.assign(g, { verified: !!facts, summary: a.summary || '', injuries: a.injuries || [], teams: a.teams || [], solid: clean(a.solid, 0.8), safe: clean(a.safe, 0.6), elevated: clean(a.elevated, 0.5), srcs: srcs.slice(0, 8), updated: new Date().toISOString(), lastStage: g.stage, checks: (g.checks || 0) + 1, model });
      changed = true; console.log(sport, g.short, g.stage, 'safest', g.solid.length, 'safe', g.safe.length, 'elevated', g.elevated.length);
    } catch (e) { console.log(sport, g.short, 'research error', e.message); }
    await sleep(1500);
  }
  if (changed) { board.updated = new Date().toISOString(); writeJSON(file, board); }
  return changed;
}

for (const sp of sports) await runSport(sp);
summarize(); writeJSON('data/sports/results.json', results);
writeJSON('data/sports/_usage.json', usage);
console.log('sports robot done; calls today', usage.calls);
