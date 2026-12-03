// Used by the scheduled Claude session: takes picks (JSON file) for today's games,
// checks every pick against the verified box-score facts, and writes them into the board the app reads.
// Usage: node scripts/publish_board.mjs picks.json [SPORT]
// picks.json: {"games":[{"id":"<espn game id>","summary":"","injuries":[""],"solid":[pick],"safe":[pick],"elevated":[pick]}]}
// pick: {"player":"","target":"18+ points","hit_prob":0.82,"status":"confirmed|expected|questionable","why":"short"}
import fs from 'node:fs';
import { readJSON, writeJSON, nyDate, banFilter } from './lib.mjs';
import { verifyPicks } from './nba.mjs';
const [, , picksFile, sport = 'NBA'] = process.argv;
const input = JSON.parse(fs.readFileSync(picksFile, 'utf8'));
const facts = readJSON(`data/sports/facts/${sport}.json`, null);
const boardFile = `data/sports/${sport}.json`;
const board = readJSON(boardFile, null);
if (!board || board.date !== nyDate()) { console.error('No board for today yet: run the Sports robot first.'); process.exit(1); }
const LV = { solid: 0.8, safe: 0.6, elevated: 0.5 }; let kept = 0, dropped = 0, banDrops = 0, patDrops = 0;
const banned = readJSON('data/sports/banned.json', { players: [] });
for (const gi of input.games || []) {
  const g = board.games.find(x => String(x.id) === String(gi.id)); if (!g) { console.log('unknown game', gi.id); continue; }
  const f = facts && (facts.games || []).find(x => String(x.id) === String(gi.id));
  for (const k of ['solid', 'safe', 'elevated']) {
    let list = gi[k] || [];
    if (f && f.players && f.players.length) list = verifyPicks(list, f, k);
    const bf = banFilter(list, banned); list = bf.list; banDrops += bf.dropped.length;
    { const before = list.length; list = list.filter(p => p.pattern !== 'HOT'); patDrops += before - list.length; } // due for a low game: avoid
    const before = (gi[k] || []).length; list = list.filter(p => (+p.hit_prob || 0) >= LV[k] && !/out/i.test(p.status || ''));
    dropped += before - list.length; kept += list.length; g[k] = list;
  }
  Object.assign(g, { summary: gi.summary || g.summary || '', injuries: gi.injuries || g.injuries || [], teams: gi.teams || g.teams || [], srcs: (gi.srcs || []).slice(0, 8), verified: !!(f && f.players && f.players.length), updated: new Date().toISOString(), lastStage: g.stage, checks: (g.checks || 0) + 1, model: 'claude-scheduled' });
}
board.updated = new Date().toISOString(); writeJSON(boardFile, board);
console.log(`published: kept ${kept} picks, dropped ${dropped} that failed the box-score check or safety level (${banDrops} from the ban list, ${patDrops} due for a low game)`);
