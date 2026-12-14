// LEARN WATCHDOG (v12.32, Dec 14, Fable builder T4): the nightly "Learning robot" (learn.yml: 48-hour replay, BRK replays, session-open test,
// next-window mistake check, player-model input test) has one GitHub-timed run a day. GitHub delivers it hours off schedule, and when that one
// run fails (Dec 14: its save step died, the whole night's results were lost) nothing ran it again until the next night.
// The always-on server now checks once every 30 minutes: if there is NO successful run in the last 26 hours, nothing is running, and nobody
// started one in the last 3 hours, it starts the workflow itself. So a missed or failed night heals by itself (at most ~8 tries a day).
// Pure function + network part, same shape as scripts/sports_timer.mjs. Nothing here bets or trades: it only starts the learning workflow.
export const OK_HOURS = 26, RETRY_HOURS = 3, CHECK_MIN = 30;
// runs = newest runs of learn.yml from GitHub ([{created_at, status, conclusion}]).
export function learnDue(now, runs, lastStartMs) {
  if (lastStartMs && now - lastStartMs < RETRY_HOURS * 3600e3) return { due: false, why: 'started by the server recently' };
  for (const r of runs || []) { const age = now - Date.parse(r.created_at);
    if (r.status && r.status !== 'completed') return { due: false, why: 'a run is still going' };
    if (age < RETRY_HOURS * 3600e3) return { due: false, why: 'a run started in the last 3 hours' };
    if (r.conclusion === 'success' && age < OK_HOURS * 3600e3) return { due: false, why: 'a good run in the last 26 hours' }; }
  return { due: true }; }
export function createLearnTimer({ repo, branch, token, log = () => { }, fetchFn = fetch }) { let off = false, lastTry = 0, lastStart = 0;
  const H = { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'user-agent': 'edge-robot-server' }, base = `https://api.github.com/repos/${repo}/actions/workflows/learn.yml`;
  const denied = s => { if (s === 401 || s === 403) { off = true; log('LEARN WATCHDOG OFF: the server GITHUB_TOKEN needs "Actions: Read and write" to start the Learning robot'); return true; } return false; };
  return { async tick(now = Date.now()) { if (!token || off || now - lastTry < CHECK_MIN * 60e3) return null; lastTry = now;
    try { const rr = await fetchFn(`${base}/runs?per_page=10`, { headers: H }); if (denied(rr.status)) return null; if (!rr.ok) { log('learn watchdog: could not list runs', rr.status); return null; }
      const d = learnDue(now, (await rr.json()).workflow_runs || [], lastStart); if (!d.due) return d;
      const r = await fetchFn(`${base}/dispatches`, { method: 'POST', headers: { ...H, 'content-type': 'application/json' }, body: JSON.stringify({ ref: branch }) }); if (denied(r.status)) return null;
      if (r.ok) { lastStart = now; log('learn watchdog: no good Learning robot run in 26 hours - started one'); return { started: true }; }
      log('Learning robot start failed', r.status, (await r.text()).slice(0, 200)); return null;
    } catch (e) { log('learn watchdog error', String(e && e.message || e).slice(0, 160)); return null; } } }; }
