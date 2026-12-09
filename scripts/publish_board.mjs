// Used by the scheduled Claude session: takes picks (JSON file) for today's games,
// checks every pick against the verified box-score facts, and writes them into the board the app reads.
// Usage: node scripts/publish_board.mjs picks.json [SPORT]
// picks.json: {"games":[{"id":"<espn game id>","summary":"","injuries":[""],"solid":[pick],"safe":[pick],"elevated":[pick]}]}
// pick: {"player":"","target":"18+ points","hit_prob":0.82,"status":"confirmed|expected|questionable","why":"short"}
import fs from 'node:fs';
import { readJSON, writeJSON, nyDate, banFilter, dueOf, playerRule } from './lib.mjs';
import { verifyPicks } from './nba.mjs';
const [, , picksFile, sport = 'NBA'] = process.argv;
const input = JSON.parse(fs.readFileSync(picksFile, 'utf8'));
const facts = readJSON(`data/sports/facts/${sport}.json`, null);
const boardFile = `data/sports/${sport}.json`;
const board = readJSON(boardFile, null);
if (!board || board.date !== nyDate()) { console.error('No board for today yet: run the Sports robot first.'); process.exit(1); }
// PLAYER PATTERN (Dec 7, Salim: "follow the player's pattern: due to go up or due to go down"). For the pick's stat (and, for a
// combo, each part of it): DOWN = HOT tag, last game 15%+ above his 10-game average, or his last 3 games all above it -> pick dropped.
// UP = BOUNCE-BACK tag or last game 15%+ below his average -> kept and marked due:"up" (tickets use these first).
function due(f, p) { const fp = f && (f.players || []).find(x => x.player === p.player); const m = String(p.target).match(/^\d+(?:\.\d+)?\+\s*(.+)$/); return fp && m ? dueOf(fp.lines, m[1].trim()) : null; }
function steady(f, p) { const fp = f && (f.players || []).find(x => x.player === p.player); const m = String(p.target).match(/^(\d+(?:\.\d+)?)\+\s*(.+)$/); if (!fp || !m) return null;
  const ln = (fp.lines || []).find(l => l.stat === m[2].trim()), v = ln && ln.vals10; if (!v || v.length < 6) return null; const mean = v.reduce((s, x) => s + x, 0) / v.length; if (!mean) return null;
  const sd = Math.sqrt(v.reduce((s, x) => s + (x - mean) ** 2, 0) / v.length); return { r10: v.filter(x => x >= +m[1]).length / v.length, cv: sd / mean }; }
const LV = { solid: 0.8, safe: 0.6, elevated: 0.5 }; let kept = 0, dropped = 0, banDrops = 0, patDrops = 0; const ruleDrops = [];
const banned = readJSON('data/sports/banned.json', { players: [] });
for (const gi of input.games || []) {
  const g = board.games.find(x => String(x.id) === String(gi.id)); if (!g) { console.log('unknown game', gi.id); continue; }
  const f = facts && (facts.games || []).find(x => String(x.id) === String(gi.id));
  for (const k of ['solid', 'safe', 'elevated']) {
    let list = gi[k] || [];
    if (f && f.players && f.players.length) list = verifyPicks(list, f, k);
    const bf = banFilter(list, banned, k); list = bf.list; banDrops += bf.dropped.length;
    { const before = list.length; list = list.filter(p => p.pattern !== 'HOT' && due(f, p) !== 'down'); patDrops += before - list.length; // due for a low game: avoid
      for (const p of list) if (due(f, p) === 'up') p.due = 'up';
      // CONSISTENT ELEVATED (Salim, Dec 7: "elevated should be consistent players, best prediction, best pattern"): an Elevated pick
      // needs 6/10+ at its line over the last 10 and a steady player (game-to-game swing, sd/mean, at most 35%).
      if (k === 'elevated') { const b4 = list.length; list = list.filter(p => { const c = steady(f, p); return c && c.r10 >= 0.6 && c.cv <= 0.35; }); patDrops += b4 - list.length; } } // due for a better game: marked so tickets take them first
    // PLAYER RULES (Salim, Dec 9): stars only when due up or very consistent on that stat; players whose minutes jump around never.
    // ELEVATED = lower lines in the player's good range: at or under his 10-game AND season average (never above his normal).
    if (f && f.players && f.players.length) { const b4 = list.length; list = list.filter(p => { const r = playerRule(f, p.player, p.target); if (!r.ok) { ruleDrops.push(`${p.player} ${p.target}: ${r.why}`); return false; } if (r.star) p.star = r.star; return true; });
      if (k === 'elevated') list = list.filter(p => { const fp = f.players.find(x => x.player === p.player), m = String(p.target).match(/^(\d+(?:\.\d+)?)\+\s*(.+)$/), ln = fp && m && (fp.lines || []).find(l => l.stat === m[2].trim()); if (!ln) return false;
        const cap = Math.min(ln.avg10 || Infinity, (ln.season && ln.season.avg) || Infinity); if (+m[1] > cap) { ruleDrops.push(`${p.player} ${p.target}: Elevated line above his normal (${cap})`); return false; } return true; });
      patDrops += b4 - list.length; }
    // FANDUEL STATS ONLY (Salim, Dec 7): pts+reb, pts+ast and reb+ast are only offered as one over/under line on FanDuel, so they
    // can't go on his tickets. Board picks are points, rebounds, assists, threes or PRA only.
    { const b4 = list.length; list = list.filter(p => !/\+\s*(pts\+reb|pts\+ast|reb\+ast)\s*$/.test(String(p.target))); patDrops += b4 - list.length; }
    const before = (gi[k] || []).length; list = list.filter(p => (+p.hit_prob || 0) >= LV[k] && !/out/i.test(p.status || ''));
    dropped += before - list.length; kept += list.length; g[k] = list;
  }
  // AVOID TONIGHT: players due for a low game (HOT pattern) or on the ban list
  const avoid = [];
  if (f && f.players) for (const fp of f.players) {
    const bh = banFilter([{ player: fp.player, target: '1+ points' }], banned).dropped.length && banFilter([{ player: fp.player, target: '1+ rebounds' }], banned).dropped.length;
    if (bh) { const e = (banned.players || []).find(b => b.player.toLowerCase() === fp.player.toLowerCase()); avoid.push({ player: fp.player, team: fp.teamAbbr || fp.team, why: 'Ban list' + (e && e.why && !/^Salim's ban list$/.test(e.why) ? ': ' + e.why : '') }); continue; }
    const hot = (fp.lines || []).filter(l => ['points', 'rebounds', 'assists', 'PRA'].includes(l.stat) && l.pattern && l.pattern.tag === 'HOT');
    if (hot.length) avoid.push({ player: fp.player, team: fp.teamAbbr || fp.team, why: 'Due for a low game: ' + hot.map(l => `${l.stat} (last 3: ${l.vals10.slice(0, 3).reverse().join(', ')}, avg ${l.avg10})`).join('; '), avg: Math.max(...hot.map(l => l.avg10)) });
  }
  g.avoid = avoid.sort((a, b) => (b.avg || 99) - (a.avg || 99)).slice(0, 8);
  Object.assign(g, { summary: gi.summary || g.summary || '', injuries: gi.injuries || g.injuries || [], teams: gi.teams || g.teams || [], srcs: (gi.srcs || []).slice(0, 8), verified: !!(f && f.players && f.players.length), updated: new Date().toISOString(), lastStage: g.stage, checks: (g.checks || 0) + 1, model: 'claude-scheduled' });
}
board.updated = new Date().toISOString(); writeJSON(boardFile, board);
if (ruleDrops.length) console.log('player rules dropped:\n  ' + ruleDrops.join('\n  '));
console.log(`published: kept ${kept} picks, dropped ${dropped} that failed the box-score check or safety level (${banDrops} from the ban list, ${patDrops} due for a low game)`);
