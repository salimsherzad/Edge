// SPORTS TIMER (v12.06, Dec 12, Fable builder T4): GitHub's own timer skips most of the Sports robot's scheduled runs (Dec 5-11: 1-2 of
// the 14 planned runs a day arrived, hours late), so the night's results were only graded when another task happened to start the robot.
// The always-on server (server/run.mjs) now starts the "Sports robot" workflow itself, the same way it already starts Vision:
//   3:17 AM New York  - grade last night's games (tracker, model chances, model tickets, winners) after the late West-coast games end
//   9:17 AM ... 11:17 PM, every 2 hours - build / confirm today's boards, head-to-head, model chances, freeze tickets before the first tip
// It never starts a run when one was started in the last 100 minutes (by anyone) or one is still running, so it only fills the gaps.
// Pure functions here (tested in scripts/selftest.mjs); the network part is sportsTick() below. Nothing here bets or trades.
export const SPORTS_HOURS = [3, 9, 11, 13, 15, 17, 19, 21, 23], SLOT_MIN = 17, SLOT_LEN = 120, GAP_MIN = 100;
export function nyParts(d) { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(d).map(x => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, h: +p.hour, m: +p.minute }; }
// The slot that is open right now (New York time), or null. A slot stays open for 2 hours, so a server restart or a GitHub hiccup at
// :17 doesn't lose it; the 11:17 PM slot runs past midnight and keeps the name of the day it started on.
export function sportsSlot(now) { const p = nyParts(new Date(now)), mins = p.h * 60 + p.m;
  for (const h of SPORTS_HOURS) { const s = h * 60 + SLOT_MIN; if (mins >= s && mins < s + SLOT_LEN) return `${p.day} ${h}`;
    if (s + SLOT_LEN > 1440 && mins < s + SLOT_LEN - 1440) return `${nyParts(new Date(now - 12 * 3600e3)).day} ${h}`; }
  return null; }
// Should the server start the Sports robot now? runs = newest runs of the workflow from GitHub ([{created_at, status}]).
export function sportsDue(now, runs, lastStartMs) { const slot = sportsSlot(now); if (!slot) return { due: false, why: 'no slot' };
  if (lastStartMs && now - lastStartMs < GAP_MIN * 60e3) return { due: false, slot, why: 'started by the server recently' };
  for (const r of runs || []) { if (r.status && r.status !== 'completed') return { due: false, slot, why: 'a run is still going' };
    if (now - Date.parse(r.created_at) < GAP_MIN * 60e3) return { due: false, slot, why: 'ran in the last 100 minutes' }; }
  return { due: true, slot }; }
// Network part, called from the server loop every ~30 s (it only talks to GitHub at most once every 5 minutes inside a slot).
export function createSportsTimer({ repo, branch, token, log = () => { }, fetchFn = fetch }) { let off = false, lastTry = 0, lastStart = 0, doneSlot = '';
  const H = { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'user-agent': 'edge-robot-server' }, base = `https://api.github.com/repos/${repo}/actions/workflows/sports.yml`;
  const denied = s => { if (s === 401 || s === 403) { off = true; log('SPORTS TIMER OFF: the server GITHUB_TOKEN needs "Actions: Read and write" to start the Sports robot'); return true; } return false; };
  return { async tick(now = Date.now()) { if (!token || off) return null; const slot = sportsSlot(now); if (!slot || slot === doneSlot || now - lastTry < 5 * 60e3) return null; lastTry = now;
    try { const rr = await fetchFn(`${base}/runs?per_page=5`, { headers: H }); if (denied(rr.status)) return null; if (!rr.ok) { log('sports timer: could not list runs', rr.status); return null; }
      const d = sportsDue(now, (await rr.json()).workflow_runs || [], lastStart);
      if (!d.due) { if (d.why === 'ran in the last 100 minutes') doneSlot = slot; return d; } // a still-going run is checked again in 5 minutes
      const r = await fetchFn(`${base}/dispatches`, { method: 'POST', headers: { ...H, 'content-type': 'application/json' }, body: JSON.stringify({ ref: branch }) }); if (denied(r.status)) return null;
      if (r.ok) { lastStart = now; doneSlot = slot; log('started the Sports robot for', slot); return { started: true, slot }; }
      log('Sports robot start failed', r.status, (await r.text()).slice(0, 200)); return null;
    } catch (e) { log('sports timer error', String(e && e.message || e).slice(0, 160)); return null; } } }; }
