// SPORTS TIMER (v12.06, Dec 12, Fable builder T4): GitHub's own timer skips most of the Sports robot's scheduled runs (Dec 5-11: 1-2 of
// the 14 planned runs a day arrived, hours late), so the night's results were only graded when another task happened to start the robot.
// The always-on server (server/run.mjs) now starts the "Sports robot" workflow itself, the same way it already starts Vision:
//   3:17 AM New York  - grade last night's games (tracker, model chances, model tickets, winners) after the late West-coast games end
//   9:17 AM ... 11:17 PM, every 2 hours - build / confirm today's boards, head-to-head, model chances, freeze tickets before the first tip
// It never starts a run when one was started in the last 100 minutes (by anyone) or one is still running, so it only fills the gaps.
// Pure functions here (tested in scripts/selftest.mjs); the network part is sportsTick() below. Nothing here bets or trades.
export const SPORTS_HOURS = [3, 9, 11, 13, 15, 17, 19, 21, 23], SLOT_MIN = 17, SLOT_LEN = 120, GAP_MIN = 100, COVER_MIN = 30;
// v13.41 (Dec 27): a run that started up to 100 minutes before a slot used to close the WHOLE slot. Dec 27: GitHub's own timer ran the
// robot at 1:39 AM New York, 98 minutes before the 3:17 AM slot, so the morning grading slot was skipped and nothing ran until 9:17 AM
// (7.5 hours). Now such a run closes the slot only when it started inside the slot or at most 30 minutes before it; otherwise the
// server waits until the 100 minutes are over and then starts the robot inside the same slot.
// Minutes since the open slot began (New York time), or null.
export function slotInto(now) { const p = nyParts(new Date(now)), mins = p.h * 60 + p.m; for (const h of SPORTS_HOURS) { const s = h * 60 + SLOT_MIN; if (mins >= s && mins < s + SLOT_LEN) return mins - s; if (s + SLOT_LEN > 1440 && mins < s + SLOT_LEN - 1440) return mins + 1440 - s; } return null; }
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
    const age = (now - Date.parse(r.created_at)) / 60e3; if (age < GAP_MIN) return { due: false, slot, why: 'ran in the last 100 minutes', covered: age <= (slotInto(now) || 0) + COVER_MIN }; }
  return { due: true, slot }; }
// PRE-TIP CHECK (v12.55, Dec 16, Fable builder T4 / T7): the 2-hourly slots left the biggest start time of the night (7:00 PM) with a last
// check at 5:17 PM, 1 hour 43 minutes early, so a player scratched after that stayed in the final combos and tickets. The server now
// reads tonight's start times from the robot's own file (data/sports/prob.json on GitHub, at most every 30 minutes) and starts one extra
// Sports robot run 35 to 8 minutes before EVERY different start time, unless a run already started inside that window or one is going.
export const PRE_OPEN = 35, PRE_CLOSE = 8, TIPS_EVERY_MIN = 30, PRE_CHECK_MIN = 3;
// Different start times (ms) still ahead, from prob.json's games ([{time}]); nothing further than 20 hours away.
export function tipTimes(prob, now) { const s = new Set(); for (const g of (prob && prob.games) || []) { const t = Date.parse(g && g.time); if (t > now && t - now < 20 * 3600e3) s.add(t); } return [...s].sort((a, b) => a - b); }
// The start time whose pre-tip window is open right now (the latest one if two overlap), or null.
export function preTipOpen(now, tips) { let hit = null; for (const t of tips || []) if (now >= t - PRE_OPEN * 60e3 && now < t - PRE_CLOSE * 60e3) hit = t; return hit; }
// Should the server start the pre-tip run now? Covered = a run (anyone's) already started inside this start time's window.
export function preTipDue(now, tips, runs, lastStartMs) { const tip = preTipOpen(now, tips); if (!tip) return { due: false, why: 'no start time close' }; const open = tip - PRE_OPEN * 60e3;
  if (lastStartMs && lastStartMs >= open) return { due: false, tip, why: 'covered' };
  for (const r of runs || []) if (r.status && r.status !== 'completed') return { due: false, tip, why: 'a run is still going' };
  for (const r of runs || []) if (Date.parse(r.created_at) >= open) return { due: false, tip, why: 'covered' };
  return { due: true, tip }; }
// BOARD FOLLOW-UP (v12.98, Dec 22, Fable builder T4 / T1): the day's picks ("Best overs") are written by a separate task about 10 minutes
// AFTER it starts the Sports robot, so the robot's last run before a game often read the OLDER board (Dec 20: the 6:36 PM board changed
// 12 picks in two games that started before the next run, so 7 final picks never got a model chance and the tickets kept the old picks).
// The robot now saves a small fingerprint of each not-started game's picks as it saw them (board_check.json 'sigs'); the server compares
// it with the board on GitHub every 3 minutes on a game day and starts ONE extra run when a game that is still 6+ minutes away has
// different picks. At most 2 starts for the same picks; never on top of a running or just-started run.
export const FOLLOW_LEAD = 6, FOLLOW_EVERY_MIN = 3, FOLLOW_TRIES = 2, FOLLOW_GAP_MIN = 4;
const fnv = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16); };
// { gameId: fingerprint of its picks } for every game that has not started (and is leadMin+ minutes away). No picks = ''.
export function boardSigs(board, now, leadMin = 0) { const out = {}; for (const g of (board && board.games) || []) { if (g.state !== 'pre' || !(Date.parse(g.start) > now + leadMin * 60e3)) continue;
    const a = []; for (const kind of ['solid', 'safe', 'elevated']) for (const p of g[kind] || []) a.push([kind, String(p.player || '').trim().toLowerCase(), String(p.target || '').replace(/\s+/g, ' ').trim().toLowerCase(), +p.hit_prob || 0].join('|'));
    out[String(g.id)] = a.length ? fnv(a.sort().join(';')) : ''; } return out; }
// Games (ids) whose picks on the board differ from what the robot last saw. check = board_check.json ({ date, sigs }).
export function boardBehind(board, check, now) { if (!board || board.date !== nyParts(new Date(now)).day) return []; const saw = check && check.date === board.date && check.sigs ? check.sigs : {};
  return Object.entries(boardSigs(board, now, FOLLOW_LEAD)).filter(([id, sig]) => (saw[id] || '') !== sig).map(([id, sig]) => id + ':' + sig).sort(); }
// Should the server start the follow-up run now? behind = boardBehind(...), tries = starts already made for exactly these picks.
export function followDue(now, behind, runs, lastStartMs, tries) { if (!behind || !behind.length) return { due: false, why: 'board is up to date' };
  if (tries >= FOLLOW_TRIES) return { due: false, why: 'tried' };
  if (lastStartMs && now - lastStartMs < FOLLOW_GAP_MIN * 60e3) return { due: false, why: 'just started' };
  for (const r of runs || []) { if (r.status && r.status !== 'completed') return { due: false, why: 'a run is still going' }; if (now - Date.parse(r.created_at) < FOLLOW_GAP_MIN * 60e3) return { due: false, why: 'just started' }; }
  return { due: true, games: behind.length }; }
// Network part, called from the server loop every ~30 s (it only talks to GitHub at most once every 5 minutes inside a slot).
export function createSportsTimer({ repo, branch, token, log = () => { }, fetchFn = fetch }) { let off = false, lastTry = 0, lastStart = 0, doneSlot = '';
  const H = { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'user-agent': 'edge-robot-server' }, base = `https://api.github.com/repos/${repo}/actions/workflows/sports.yml`;
  const denied = s => { if (s === 401 || s === 403) { off = true; log('SPORTS TIMER OFF: the server GITHUB_TOKEN needs "Actions: Read and write" to start the Sports robot'); return true; } return false; };
  let tips = [], tipsAt = 0, donePre = 0, lastPreTry = 0; const start = async () => { const r = await fetchFn(`${base}/dispatches`, { method: 'POST', headers: { ...H, 'content-type': 'application/json' }, body: JSON.stringify({ ref: branch }) }); if (denied(r.status)) return null; if (!r.ok) log('Sports robot start failed', r.status, (await r.text()).slice(0, 200)); return r.ok; };
  // pre-tip part: returns a result when it handled this tick, undefined when no start time is close (then the 2-hourly slots decide)
  const preTick = async now => { if (now - tipsAt >= TIPS_EVERY_MIN * 60e3) { tipsAt = now;
      try { const r = await fetchFn(`https://api.github.com/repos/${repo}/contents/data/sports/prob.json?ref=${branch}`, { headers: { ...H, accept: 'application/vnd.github.raw+json' } }); if (r.ok) tips = tipTimes(await r.json(), now); else log('sports timer: could not read the start times', r.status); } catch (e) { log('sports timer: start times error', String(e && e.message || e).slice(0, 120)); } }
    const tip = preTipOpen(now, tips); if (!tip || tip === donePre) return undefined; if (now - lastPreTry < PRE_CHECK_MIN * 60e3) return null; lastPreTry = now;
    const rr = await fetchFn(`${base}/runs?per_page=5`, { headers: H }); if (denied(rr.status)) return null; if (!rr.ok) { log('sports timer: could not list runs', rr.status); return null; }
    const d = preTipDue(now, tips, (await rr.json()).workflow_runs || [], lastStart); if (!d.due) { if (d.why === 'covered') donePre = tip; return d; }
    const ok = await start(); if (ok) { lastStart = now; donePre = tip; log('started the Sports robot: last check before the', new Date(tip).toISOString().slice(11, 16), 'UTC games'); return { started: true, pre: tip }; } return null; };
  // board follow-up part: undefined = nothing to do (the 2-hourly slots decide), otherwise this tick is handled
  let lastFollow = 0; const tried = new Map(), raw = async f => { const r = await fetchFn(`https://api.github.com/repos/${repo}/contents/${f}?ref=${branch}`, { headers: { ...H, accept: 'application/vnd.github.raw+json' } }); return r.ok ? await r.json() : null; };
  const followTick = async now => { if (!tips.some(t => t - now > FOLLOW_LEAD * 60e3) || now - lastFollow < FOLLOW_EVERY_MIN * 60e3) return undefined; lastFollow = now;
    const board = await raw('data/sports/NBA.json'); if (!board || !Array.isArray(board.games)) return undefined; const behind = boardBehind(board, await raw('data/sports/board_check.json'), now); if (!behind.length) return undefined;
    const key = behind.join(','), rr = await fetchFn(`${base}/runs?per_page=5`, { headers: H }); if (denied(rr.status)) return null; if (!rr.ok) { log('sports timer: could not list runs', rr.status); return null; }
    const d = followDue(now, behind, (await rr.json()).workflow_runs || [], lastStart, tried.get(key) || 0); if (!d.due) return d.why === 'tried' ? undefined : d;
    const ok = await start(); if (ok) { lastStart = now; tried.set(key, (tried.get(key) || 0) + 1); if (tried.size > 50) tried.delete(tried.keys().next().value); log('started the Sports robot: the board has new picks for', behind.length, 'game(s) not started yet'); return { started: true, follow: behind.length }; } return null; };
  return { tips: () => tips, async tick(now = Date.now()) { if (!token || off) return null;
    try { const p = await preTick(now); if (p !== undefined) return p; } catch (e) { log('sports timer pre-tip error', String(e && e.message || e).slice(0, 160)); }
    if (off) return null; try { const f = await followTick(now); if (f !== undefined) return f; } catch (e) { log('sports timer board follow-up error', String(e && e.message || e).slice(0, 160)); }
    if (off) return null; const slot = sportsSlot(now); if (!slot || slot === doneSlot || now - lastTry < 5 * 60e3) return null; lastTry = now;
    try { const rr = await fetchFn(`${base}/runs?per_page=5`, { headers: H }); if (denied(rr.status)) return null; if (!rr.ok) { log('sports timer: could not list runs', rr.status); return null; }
      const d = sportsDue(now, (await rr.json()).workflow_runs || [], lastStart);
      if (!d.due) { if (d.why === 'ran in the last 100 minutes' && d.covered !== false) doneSlot = slot; return d; } // a still-going run is checked again in 5 minutes
      const r = await fetchFn(`${base}/dispatches`, { method: 'POST', headers: { ...H, 'content-type': 'application/json' }, body: JSON.stringify({ ref: branch }) }); if (denied(r.status)) return null;
      if (r.ok) { lastStart = now; doneSlot = slot; log('started the Sports robot for', slot); return { started: true, slot }; }
      log('Sports robot start failed', r.status, (await r.text()).slice(0, 200)); return null;
    } catch (e) { log('sports timer error', String(e && e.message || e).slice(0, 160)); return null; } } }; }
