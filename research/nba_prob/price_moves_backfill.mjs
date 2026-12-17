// ONE-TIME BACKFILL for the Kalshi price moves study (scripts/price_moves.mjs, v12.64, Dec 17).
// The sports robot has committed data/sports/kalshi_props.json (every Kalshi player line, ask + bid) about every 2 hours since Dec 13,
// together with the model's files of that same run (prob.json, prob_ledger.json). This script replays every one of those commits through
// the SAME code the robot now runs each time (snapshot() in scripts/price_moves.mjs) and writes the day files
// data/sports/price_moves/DATE.json.gz, so the study starts with the days that already happened instead of from zero.
// Nothing is invented: every price is a file the robot saved at that time; the model chance is the model as it was at that commit.
// Needs git history back to Dec 13:  git fetch --filter=blob:none --shallow-since=2026-12-12 origin main
// Run: node research/nba_prob/price_moves_backfill.mjs [outDir]
import { execFileSync } from 'node:child_process';
import { snapshot, saveDay } from '../../scripts/price_moves.mjs';
const OUT = process.argv[2] || 'data/sports/price_moves', REF = process.env.REF || 'origin/main';
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1 << 28 });
const show = (h, f) => { try { return JSON.parse(git('show', `${h}:${f}`)); } catch (e) { return null; } };
const commits = git('log', '--reverse', '--format=%H', REF, '--', 'data/sports/kalshi_props.json').trim().split('\n').filter(Boolean);
const days = {}; let used = 0, skipped = 0;
for (const h of commits) { const KP = show(h, 'data/sports/kalshi_props.json'); if (!KP || !KP.date) { skipped++; continue; }
  const day = days[KP.date] = days[KP.date] || { date: KP.date, snaps: 0, tips: {}, lines: {} }; if (day.last && KP.updated <= day.last) { skipped++; continue; }
  const P = show(h, 'data/sports/prob.json'), L = show(h, 'data/sports/prob_ledger.json'), PL = L && L.days && L.days[KP.date] || null;
  const n = snapshot(day, KP, P, PL); if (n) used++; else skipped++; }
for (const d of Object.values(days)) if (d.snaps) { saveDay(OUT, d); const L = Object.values(d.lines); console.log(d.date, 'runs', d.snaps, 'lines', L.length, 'with model', L.filter(x => x[0][3] != null).length, 'first', d.first, 'last', d.last); }
console.log('commits', commits.length, 'used', used, 'skipped', skipped);
