// Sports robot: builds each day's board, keeps confirming players through the day, resets daily.
// Runs on GitHub Actions (see .github/workflows/robots.yml). Writes data/sports/<SPORT>.json
import { readJSON, writeJSON, getJSON, claude, parseJSON, nyDate, sleep } from './lib.mjs';

const PATHS = { NBA: 'basketball/nba', NFL: 'football/nfl', NHL: 'hockey/nhl', MLB: 'baseball/mlb', NCAAB: 'basketball/mens-college-basketball', NCAAF: 'football/college-football', WNBA: 'basketball/wnba', Soccer: 'soccer/eng.1' };
const cfg = readJSON('data/config.json', {});
const sports = (cfg.sports || ['NBA']).filter(s => PATHS[s]);
const MAX_GAMES = cfg.max_games_per_run ?? 6;
const MAX_CALLS = cfg.max_calls_per_day ?? 40;
const today = nyDate();
const usage = readJSON('data/sports/_usage.json', {});
if (usage.date !== today) { usage.date = today; usage.calls = 0; }

const PICK = '{"player":"","team":"","position":"","target":"","last10":"e.g. hit 8 of last 10, avg 27.4","hit_prob":0.0,"status":"confirmed|expected|questionable","why":"short"}';
const SYS = (sport, stage) => `You are a disciplined, sharp ${sport} player-prop analyst working a full day's board. Today is ${new Date().toDateString()} (US Eastern).
Use web search to VERIFY current facts before every pick: the official injury report, who is OUT / doubtful / questionable / probable, confirmed or projected starting lineups and positions, minutes and usage trends, last 5-10 games, matchup and defense vs position, pace, rest and back-to-backs, and late news from official team and league accounts and trusted beat reporters/insiders on X/Twitter.
Stage of this check: ${stage}. ${stage === 'final check' ? 'Lineups should be close to final: confirm who is actually active and starting, and drop anyone ruled out.' : stage === 'confirming' ? 'Re-check injury and status news since the last check; update targets if roles changed.' : 'Build the first version of the board.'}
Rules:
- Position and role rules (strict): every target must fit the player's position and real role. Guards: points, assists, threes, PRA. Wings/forwards: points, rebounds, threes, PRA. Centers/bigs: rebounds, points, blocks, double-doubles. Only pick a stat the player produces CONSISTENTLY: he must have cleared that target in at least 7 of his last 10 games (or his last-10 average must sit clearly above it) with stable minutes. Never give an assist target to a player who does not average real assists, never give a threes target to a non-shooter, never give a rebounds target to a guard unless he truly rebounds. Base each target on the last 10 games and season average, then adjust for tonight's minutes, matchup, pace and injuries around him. For football, hockey and other sports apply the same idea: only stats that match the player's position and role and that he hits consistently.
- Two lists only. "solid": reliable players likely to clear a realistic target. "elevated": players expected to go off tonight (role boost from injuries, great matchup, hot streak) - riskier, higher upside.
- No fixed number of picks: include every player with a real, verified edge. Never include a player who is OUT.
- status: "confirmed" only when the player is officially active/starting or clearly healthy with no doubt; "expected" when likely to play but not yet official; "questionable" when listed questionable or doubtful.
- target: concrete, like "25+ points", "Over 8.5 rebounds", "40+ PRA", "3+ threes". hit_prob: honest probability 0-1.
- Never state a fact you did not verify. If there is no edge, return empty lists.
Reply with ONLY one JSON object: {"summary":"one sentence","injuries":["Player (team) - status"],"teams":[{"team":"","note":"short: form, pace, motivation"}],"solid":[${PICK}],"elevated":[${PICK}]}`;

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
  if (!board || board.date !== today) board = { sport, date: today, updated: null, games: [] };
  const ymd = today.replace(/-/g, '');
  let events = [];
  try { events = (await getJSON(`https://site.api.espn.com/apis/site/v2/sports/${PATHS[sport]}/scoreboard?dates=${ymd}`)).events || []; }
  catch (e) { console.log(sport, 'schedule error', e.message); return false; }
  const now = Date.now(); let changed = false;
  const byId = new Map(board.games.map(g => [g.id, g]));
  board.games = events.map(e => {
    const c = (e.competitions || [])[0] || {}; const tm = (c.competitors || []).map(x => ({ ha: x.homeAway, name: x.team && (x.team.shortDisplayName || x.team.displayName), abbr: x.team && x.team.abbreviation }));
    const old = byId.get(e.id) || {};
    return Object.assign({ solid: [], elevated: [], injuries: [], teams: [], checks: 0 }, old, {
      id: e.id, name: e.name, short: e.shortName, start: e.date,
      away: tm.find(x => x.ha === 'away') || tm[0] || {}, home: tm.find(x => x.ha === 'home') || tm[1] || {},
      state: e.status && e.status.type && e.status.type.state, status: e.status && e.status.type && e.status.type.shortDetail
    });
  });
  for (const g of board.games) { const st = stageFor(g, now); if (g.stage !== st) { g.stage = st; changed = true; } }
  const due = board.games.filter(g => REFRESH_MIN[g.stage] && (!g.updated || now - Date.parse(g.updated) > REFRESH_MIN[g.stage] * 60000 || (g.stage === 'final check' && g.lastStage !== 'final check')))
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start)).slice(0, MAX_GAMES);
  for (const g of due) {
    if (usage.calls >= MAX_CALLS) { console.log('daily call budget reached'); break; }
    const model = g.checks ? (cfg.model_check || 'claude-sonnet-5-5') : (cfg.model_build || 'claude-opus-5-5');
    const prev = g.checks ? `\nPrevious board for this game (re-verify, keep what still holds, drop what changed): ${JSON.stringify({ solid: g.solid, elevated: g.elevated, injuries: g.injuries })}` : '';
    try {
      usage.calls++;
      const { text, srcs } = await claude({ system: SYS(sport, g.stage), user: `Game: ${g.name}, starts ${new Date(g.start).toLocaleString('en-US', { timeZone: 'America/New_York' })} ET.${prev}`, model, search: true, maxUses: 8, maxTokens: 7000 });
      const a = parseJSON(text);
      const clean = l => (l || []).filter(p => p && p.player && p.target && !/out/i.test(p.status || '')).map(p => ({ ...p, hit_prob: Math.max(0.03, Math.min(0.97, +p.hit_prob || 0.5)) }));
      Object.assign(g, { summary: a.summary || '', injuries: a.injuries || [], teams: a.teams || [], solid: clean(a.solid), elevated: clean(a.elevated), srcs: srcs.slice(0, 8), updated: new Date().toISOString(), lastStage: g.stage, checks: (g.checks || 0) + 1, model });
      changed = true; console.log(sport, g.short, g.stage, 'solid', g.solid.length, 'elevated', g.elevated.length);
    } catch (e) { console.log(sport, g.short, 'research error', e.message); }
    await sleep(1500);
  }
  if (changed) { board.updated = new Date().toISOString(); writeJSON(file, board); }
  return changed;
}

for (const sp of sports) await runSport(sp);
writeJSON('data/sports/_usage.json', usage);
console.log('sports robot done; calls today', usage.calls);
