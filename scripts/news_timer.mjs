// NEWS TIMER (v12.42, Dec 15, Fable builder T4): the News robot (news.yml: headlines for "Why is it moving?" + the stock and coin watch) is
// planned every 30 minutes, but GitHub's own timer delivers only 1-2 of those 48 runs a day (run list Dec 10-15), so the headlines in the
// app were often 10-20 hours old. The always-on server now starts the workflow itself when the newest run is more than 60 minutes old.
// It waits when a News run is going, and also when the Sports or Learning robot is going or queued: the three share one GitHub queue
// ("edge-data") that keeps only ONE waiting run, so a News run queued behind them could push a waiting Sports run out.
// Same shape as scripts/learn_timer.mjs / sports_timer.mjs. Nothing here bets or trades: it only starts the news workflow.
export const NEWS_GAP_MIN = 60, NEWS_CHECK_MIN = 10, NEWS_SHARED = ['sports.yml', 'learn.yml'];
// runs = newest runs of news.yml ([{created_at, status}]); others = newest runs of the workflows in the same queue.
export function newsDue(now, runs, others, lastStartMs) {
  if (lastStartMs && now - lastStartMs < NEWS_GAP_MIN * 60e3) return { due: false, why: 'started by the server recently' };
  for (const r of runs || []) { if (r.status && r.status !== 'completed') return { due: false, why: 'a news run is still going' };
    if (now - Date.parse(r.created_at) < NEWS_GAP_MIN * 60e3) return { due: false, why: 'ran in the last 60 minutes' }; }
  for (const r of others || []) if (r.status && r.status !== 'completed') return { due: false, why: 'another robot is using the queue' };
  return { due: true }; }
export function createNewsTimer({ repo, branch, token, log = () => { }, fetchFn = fetch }) { let off = false, lastTry = 0, lastStart = 0;
  const H = { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'user-agent': 'edge-robot-server' }, wf = f => `https://api.github.com/repos/${repo}/actions/workflows/${f}`;
  const denied = s => { if (s === 401 || s === 403) { off = true; log('NEWS TIMER OFF: the server GITHUB_TOKEN needs "Actions: Read and write" to start the News robot'); return true; } return false; };
  return { async tick(now = Date.now()) { if (!token || off || now - lastTry < NEWS_CHECK_MIN * 60e3) return null; lastTry = now;
    try { const rr = await fetchFn(`${wf('news.yml')}/runs?per_page=5`, { headers: H }); if (denied(rr.status)) return null; if (!rr.ok) { log('news timer: could not list runs', rr.status); return null; }
      const runs = (await rr.json()).workflow_runs || []; const first = newsDue(now, runs, [], lastStart); if (!first.due) return first; // most checks stop here: one request
      const others = []; for (const f of NEWS_SHARED) { const o = await fetchFn(`${wf(f)}/runs?per_page=3`, { headers: H }); if (denied(o.status)) return null; if (!o.ok) { log('news timer: could not list', f, o.status); return null; } others.push(...((await o.json()).workflow_runs || [])); }
      const d = newsDue(now, runs, others, lastStart); if (!d.due) return d;
      const r = await fetchFn(`${wf('news.yml')}/dispatches`, { method: 'POST', headers: { ...H, 'content-type': 'application/json' }, body: JSON.stringify({ ref: branch }) }); if (denied(r.status)) return null;
      if (r.ok) { lastStart = now; log('news timer: headlines over an hour old - started the News robot'); return { started: true }; }
      log('News robot start failed', r.status, (await r.text()).slice(0, 200)); return null;
    } catch (e) { log('news timer error', String(e && e.message || e).slice(0, 160)); return null; } } }; }
