// ALWAYS-ON ROBOT RUNNER (v10.0, Dec 4): keeps the practice robot awake 24/7 on a server (Railway) instead of waiting for
// GitHub's 5-minute timer, which often ran 20-60 minutes late.
//  - Every CHECK_SECONDS (default 30) it runs the same robot (scripts/robot.mjs): new Zone/Crowd signals, stops, targets,
//    Kalshi 15-min practice bets. Same rules, same fake money. Nothing here places real orders.
//  - Every few minutes it runs the read-only account check (scripts/connect.mjs).
//  - It saves data/robot.json + data/connect.json back to the GitHub repo right away when a trade opens or closes, and at
//    least every SAVE_MINUTES (default 15: fewer GitHub Pages rebuilds, which GitHub caps at ~10 an hour) otherwise, so the app's Robot card stays current.
//  - While this runs, the GitHub "Practice robot" workflow sees runner:"server" in robot.json and skips itself (no double robot).
// Needs on the server: GITHUB_TOKEN (fine-grained, Contents read/write on the Edge repo only). Optional: the same Kalshi /
// Coinbase key variables as the GitHub secrets, for the connection check.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { commitFiles, blobSha } from '../scripts/gh_commit.mjs';
import { demoPrint, demoOrderNew } from '../scripts/demo_save.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const env = process.env;
const REPO = env.GITHUB_REPO || 'salimsherzad/edge', BRANCH = env.GITHUB_BRANCH || 'main', TOKEN = env.GITHUB_TOKEN;
const CHECK = Math.max(15, +(env.CHECK_SECONDS || 30)) * 1000, SAVE = Math.max(1, +(env.SAVE_MINUTES || 15)) * 60e3, CONNECT_EVERY = 10 * 60e3;
// The account check only runs here if the Kalshi/Coinbase keys were added on the server too; otherwise GitHub keeps doing it.
const HAS_KEYS = ['KALSHI_DEMO_KEY_ID', 'KALSHI_KEY_ID', 'COINBASE_KEY_NAME'].some(k => env[k]);
// The server's own key check goes to data/connect_server.json, so it never overwrites GitHub's check (data/connect.json).
const FILES = HAS_KEYS ? ['data/robot.json', 'data/lab.json', 'data/connect_server.json', 'data/scalper.json', 'data/open_scalps.json', 'data/combo15.json', 'data/demo_audit.json'] : ['data/robot.json', 'data/lab.json', 'data/scalper.json', 'data/open_scalps.json', 'data/combo15.json']; // open_scalps.json = session-open scalps (v12.20) // scalper.json = 10s zone scalper (v11.27) // lab.json = strategy lab (v10.9)
const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString().slice(0, 19).replace('T', ' '), ...a);

async function gh(p, opt = {}) {
  const r = await fetch(`https://api.github.com/repos/${REPO}/${p}`, { signal: AbortSignal.timeout(60e3), ...opt, headers: { authorization: `Bearer ${TOKEN}`, accept: 'application/vnd.github+json', 'user-agent': 'edge-robot-server', ...(opt.headers || {}) } });
  if (r.status === 404) return null; if (!r.ok) throw new Error(`GitHub ${r.status}: ${(await r.text()).slice(0, 200)}`); return r.json();
}
// Start from the newest saved robot state in the repo (the server's own disk is wiped on every redeploy).
// v12.90: GitHub leaves the content out of a file over 1 MB (data/robot.json is 0.9 MB and growing): such a file is read by its blob id.
// Without this a restart would quietly start the robot from the copy inside the server image, which can be days old now that data saves
// no longer redeploy the server.
async function fetchFile(f, ref) { const j = await gh(`contents/${f}?ref=${ref || BRANCH}`); if (!j || Array.isArray(j)) return null;
  if (j.content && j.encoding === 'base64' && j.content.replace(/\s/g, '').length) return Buffer.from(j.content, 'base64');
  if (j.sha) { const b = await gh(`git/blobs/${j.sha}`); if (b && b.content != null) return Buffer.from(b.content, b.encoding === 'base64' ? 'base64' : 'utf8'); } return null; }
async function pull() {
  for (const f of ['data/robot.json', 'data/lab.json', 'data/connect_server.json', 'data/scalper.json', 'data/open_scalps.json', 'data/combo15.json', 'data/demo_audit.json']) { try { const b = await fetchFile(f); if (b) { fs.mkdirSync(path.dirname(path.join(ROOT, f)), { recursive: true }); fs.writeFileSync(path.join(ROOT, f), b); log('loaded', f, 'from GitHub'); } } catch (e) { log('could not load', f, e.message); } }
}
// SAVES (v12.90): every save is ONE commit (scripts/gh_commit.mjs). Before, the 4-5 files went up as 4-5 commits within ~6 seconds and that
// burst made Railway redeploy the server about every 16 minutes (41 of 41 bursts on Dec 20-21; a commit that comes alone is skipped by
// railway.json watchPatterns). If the one-commit way fails, the old file-by-file way is used, 20 seconds apart, so it is never a burst.
const WHO = { name: 'edge-robot', email: 'edge-robot@users.noreply.github.com' };
const msgFor = (f, why) => f.includes('kalshi_lab') ? 'Kalshi lab forward test (server)' : f.includes('open_scalps') ? 'Session-open scalps (server)' : f.includes('combo15') ? '15-minute combos, paper (server)' : f.includes('demo_audit') ? 'Demo account audit (server)' : f.includes('robot') ? `Robot update (server${why ? ': ' + why : ''})` : f.includes('lab') ? 'Strategy lab update (server)' : 'Connection check (server)';
let oneFails = 0;
async function push(why, list) {
  const files = (list || FILES).filter(f => fs.existsSync(path.join(ROOT, f))).map(f => ({ path: f, body: fs.readFileSync(path.join(ROOT, f)) })); if (!files.length) return;
  if (oneFails < 3) { try { const r = await commitFiles({ gh, branch: BRANCH, files, who: WHO, message: ch => msgFor(ch.find(f => f === 'data/robot.json') || ch[0], why) }); oneFails = 0; return r; }
    catch (e) { oneFails++; log(`one-commit save failed (${oneFails} of 3 before it is switched off until the next start); saving file by file, 20 s apart:`, String(e && e.message || e).slice(0, 200)); } }
  let saved = 0;
  for (const f of files) {
    for (let i = 0; i < 3; i++) {
      try { const cur = await gh(`contents/${f.path}?ref=${BRANCH}`); if (cur && cur.sha === blobSha(f.body)) break;
        if (saved) await sleep(20e3); // never two commits inside Railway's ~10-second check
        await gh(`contents/${f.path}`, { method: 'PUT', body: JSON.stringify({ message: msgFor(f.path, why), content: f.body.toString('base64'), branch: BRANCH, sha: cur && cur.sha, committer: WHO }) });
        saved++; break; } catch (e) { log('save failed', f.path, e.message); await sleep(3000 * (i + 1)); }
    }
  }
}
const run = (script, extra) => new Promise(res => { const c = spawn(process.execPath, [script], { cwd: ROOT, env: { ...env, ...(extra || {}) }, stdio: ['ignore', 'pipe', 'pipe'] }); let out = '';
  c.stdout.on('data', d => out += d); c.stderr.on('data', d => out += d);
  const kill = setTimeout(() => c.kill('SIGKILL'), 5 * 60e3); c.on('close', code => { clearTimeout(kill); res({ code, out: out.trim() }); }); });
const read = f => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8')); } catch { return null; } };
const labPrint = B => B ? Object.values(B.strats || {}).map(a => (a.open ? a.open.k : '-') + a.closed.length).join('|') : '';
const fingerprint = L => L ? [L.open.length, L.closed.length, (L.kalshi?.open || []).length, (L.kalshi?.closed || []).length].join('|') : '';

// VISION TIMER (Dec 4, Salim): GitHub's own timer skips most scheduled runs, so the always-on server starts the Vision
// review (the "Vision bridge" workflow, which holds the OpenAI key) every 2 hours, 8 AM to midnight New York time.
// Needs the GITHUB_TOKEN to also have "Actions: Read and write"; without it, it logs one warning and the robot carries on.
let visionSlot = '', visionOff = false;
async function visionTick() {
  if (!TOKEN || visionOff) return;
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(new Date()).map(x => [x.type, x.value]));
  const h = +p.hour, m = +p.minute;
  if (!((h >= 8 && h % 2 === 0) || h === 0) || m < 7) return;
  const slot = `${p.year}-${p.month}-${p.day} ${h}`; if (slot === visionSlot) return;
  const H = { authorization: `Bearer ${TOKEN}`, accept: 'application/vnd.github+json', 'user-agent': 'edge-robot-server' };
  try {
    const runs = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/vision.yml/runs?per_page=1`, { headers: H });
    if (runs.status === 403 || runs.status === 401) { visionOff = true; log('VISION TIMER OFF: the server GITHUB_TOKEN needs "Actions: Read and write" to start Vision'); return; }
    const last = runs.ok ? ((await runs.json()).workflow_runs || [])[0] : null;
    if (last && Date.now() - Date.parse(last.created_at) < 90 * 60e3) { visionSlot = slot; return; } // already ran this slot
    const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/vision.yml/dispatches`, { method: 'POST', headers: { ...H, 'content-type': 'application/json' }, body: JSON.stringify({ ref: BRANCH }) });
    if (r.status === 403 || r.status === 401) { visionOff = true; log('VISION TIMER OFF: the server GITHUB_TOKEN needs "Actions: Read and write" to start Vision'); return; }
    if (r.ok) { visionSlot = slot; log('started the Vision review for', slot); } else log('Vision start failed', r.status, (await r.text()).slice(0, 200));
  } catch (e) { log('Vision start error', e.message); }
}

// KALSHI LAB FORWARD TEST (Dec 5, Salim: keep testing thousands of Kalshi combinations live): every hour fetch the newest
// settled 15-min Bitcoin markets with their real prices and grade the frozen rules K1-K6 on them (research/kalshi_lab,
// ~5 s, read-only, no orders). Only the small forward_report.json is saved to GitHub; the price data stays on the server.
// Dec 7 (save storm): first run 10 minutes after a start, not at once. A start that saved this report right away, combined with a
// redeploy per commit, made a loop (a restart every few seconds, ~300 commits per file in 40 min, GitHub Pages builds all failing).
let lastKLab = Date.now() - 50 * 60e3;
async function kalshiLabTick() { if (Date.now() - lastKLab < 60 * 60e3) return; lastKLab = Date.now();
  for (const s of ['research/kalshi_lab/fetch.mjs', 'research/kalshi_lab/features.mjs', 'research/kalshi_lab/forward.mjs']) { const r = await run(s); if (r.code !== 0) { log('kalshi lab step failed', s, r.out.slice(-200)); return; } }
  if (TOKEN) await push('', ['research/kalshi_lab/forward_report.json']); log('kalshi lab forward test updated'); }

// MARKET BRIEF (Dec 5): the market-watch task commits data/market_brief.json (news, events, a pause window); the server
// doesn't redeploy for data changes, so it fetches the newest brief every 5 minutes for the robot to read.
let lastBrief = 0;
// KALSHI TARGET FOR THE APP (v11.42, Dec 8; first written in PR #7): Kalshi's API answers 403 to every web page, so the phone app could
// never read the 15-min market's target ("price to beat") and showed a Coinbase guess (~$50 off on Dec 7). The server can read Kalshi, so
// at each new window it writes {ticker, strike, close} to data/kalshi_now.json on the 'live' branch (not main: no GitHub Pages rebuilds).
let lastKT = '', lastKTtry = 0;
async function kalshiTargetTick() { if (!TOKEN || Date.now() - lastKTtry < 10e3) return; lastKTtry = Date.now();
  try { const j = await (await fetch('https://api.elections.kalshi.com/trade-api/v2/markets?series_ticker=KXBTC15M&status=open&limit=5')).json();
    const m = (j.markets || []).filter(x => Date.parse(x.close_time) > Date.now() && x.floor_strike != null).sort((a, b) => Date.parse(a.close_time) - Date.parse(b.close_time))[0];
    if (!m || m.ticker === lastKT) return;
    if (!(await gh('git/ref/heads/live'))) { const main = await gh(`git/ref/heads/${BRANCH}`); await gh('git/refs', { method: 'POST', body: JSON.stringify({ ref: 'refs/heads/live', sha: main.object.sha }) }); log('created live branch'); }
    const f = 'data/kalshi_now.json', cur = await gh(`contents/${f}?ref=live`), body = { ticker: m.ticker, strike: +m.floor_strike, open: m.open_time, close: m.close_time, posted: new Date().toISOString() };
    await gh(`contents/${f}`, { method: 'PUT', body: JSON.stringify({ message: 'Kalshi target ' + m.ticker + ' (server)', content: Buffer.from(JSON.stringify(body)).toString('base64'), branch: 'live', sha: cur && cur.sha, committer: { name: 'edge-robot', email: 'edge-robot@users.noreply.github.com' } }) });
    lastKT = m.ticker; log('kalshi target posted', m.ticker, m.floor_strike); } catch (e) { log('kalshi target error', String(e && e.message || e).slice(0, 160)); } }
// v12.90: the same for the other files the GitHub robots rewrite and the server's scripts read from the server's own disk (nightly tests
// shown by the ready meter, the strategy lab's live list, the open-scalp picks): every 30 minutes. Until now they only stayed fresh by
// accident, because every save restarted the server with a new copy of the repo. A file that is not valid JSON is never written.
const REFRESH = ['data/zone_coins_test.json', 'data/crowd_years.json', 'data/strategy_library.json', 'data/lesson_streams.json', 'data/open_scalps_test.json']; let lastRefresh = Date.now();
async function briefTick() { if (!TOKEN || Date.now() - lastBrief < 5 * 60e3) return; lastBrief = Date.now();
  try { const j = await gh(`contents/data/market_brief.json?ref=${BRANCH}`); if (j && j.content) fs.writeFileSync(path.join(ROOT, 'data/market_brief.json'), Buffer.from(j.content, 'base64')); } catch (e) { log('brief fetch failed', e.message); }
  if (Date.now() - lastRefresh < 30 * 60e3) return; lastRefresh = Date.now();
  for (const f of REFRESH) { try { const b = await fetchFile(f); if (!b) continue; JSON.parse(b.toString('utf8')); const p = path.join(ROOT, f); if (fs.existsSync(p) && fs.readFileSync(p).equals(b)) continue; fs.writeFileSync(p, b); log('refreshed', f, 'from GitHub'); } catch (e) { log('refresh failed', f, String(e && e.message || e).slice(0, 120)); } } }

if (!TOKEN) log('WARNING: GITHUB_TOKEN is missing - the robot will run but the app will not see its results.');
log(`robot server starting: checks every ${CHECK / 1000}s, saves at least every ${SAVE / 60e3} min, repo ${REPO}`);
if (TOKEN) await pull();
// ZONE SCALPER (v11.27, Dec 7, Salim: "scalp between supply and demand on the 10-second chart, every 5 seconds"): its own loop next to the
// robot, practice money only (scripts/scalper.mjs). Saved with every robot save, and on its own at most every 10 minutes after a trade
// (GitHub Pages builds are capped at ~10 an hour).
const SCALP = Math.max(3, +(env.SCALP_SECONDS || 5)) * 1000; let SC = null, lastScalpSave = Date.now();
try { SC = (await import('../scripts/scalper.mjs')).createScalper(); log(`zone scalper on: every ${SCALP / 1000}s`); } catch (e) { log('scalper failed to start', e.message); }
if (SC) (async () => { for (;;) { const t0 = Date.now(); try { await SC.tick(); } catch (e) { log('scalper error', String(e && e.message || e).slice(0, 160)); }
  try { if (TOKEN && SC.dirty && Date.now() - lastScalpSave > 10 * 60e3 && Date.now() - START > 5 * 60e3) { await push('scalper', ['data/scalper.json']); SC.clean(); lastScalpSave = Date.now(); } } catch (e) { log('scalper save failed', e.message); }
  await sleep(Math.max(500, SCALP - (Date.now() - t0))); } })();
// MULTIPLIER ROBOT (v11.47, Dec 8, Salim: "same zones and confluences on the 30-45x multiplier markets, with a 5-minute robot"):
// practice money only (scripts/multi.mjs), every 60 s; saved at most every 15 min after a trade (Pages build cap).
// v11.52 (Salim Dec 8: "forget the multiplier markets, too slow, not profitable"): PAUSED. Set MULTI_ON = true to bring it back.
const MULTI_ON = false;
let MU = null, lastMultiSave = Date.now();
if (MULTI_ON) try { MU = (await import('../scripts/multi.mjs')).createMulti(); log('multiplier robot on: every 60s'); } catch (e) { log('multi failed to start', e.message); }
if (MU) (async () => { await sleep(20e3); for (;;) { const t0 = Date.now(); try { await MU.tick(); } catch (e) { log('multi error', String(e && e.message || e).slice(0, 160)); }
  try { if (TOKEN && Date.now() - lastMultiSave > (MU.dirty ? 15 : 30) * 60e3 && Date.now() - START > 5 * 60e3) { await push('multi', ['data/multi.json']); MU.clean(); lastMultiSave = Date.now(); } } catch (e) { log('multi save failed', e.message); }
  await sleep(Math.max(5000, 60e3 - (Date.now() - t0))); } })();
// KALSHI BET FLOW (v11.75, Salim Dec 9: "count UP bets and DOWN bets on Kalshi for 15 min and 1 hour"): read-only tally of Kalshi's
// public trades (scripts/kalshi_flow.mjs) every 8 s; published to data/kalshi_flow.json on the 'live' branch (no Pages rebuilds) every
// 45 s for the app's two "Kalshi bets" boxes. It snapshots and grades itself, so the forward test of this confluence keeps growing.
async function putLive(f, obj, msg) { if (!(await gh('git/ref/heads/live'))) { const main = await gh(`git/ref/heads/${BRANCH}`); await gh('git/refs', { method: 'POST', body: JSON.stringify({ ref: 'refs/heads/live', sha: main.object.sha }) }); }
  const cur = await gh(`contents/${f}?ref=live`); await gh(`contents/${f}`, { method: 'PUT', body: JSON.stringify({ message: msg, content: Buffer.from(JSON.stringify(obj)).toString('base64'), branch: 'live', sha: cur && cur.sha, committer: { name: 'edge-robot', email: 'edge-robot@users.noreply.github.com' } }) }); }
let FL = null, lastFlowSave = 0; const START0 = Date.now();
try { let prev = null; if (TOKEN) { try { const j = await gh('contents/data/kalshi_flow.json?ref=live'); if (j && j.content) { const o = JSON.parse(Buffer.from(j.content, 'base64').toString()); prev = { hist15: o.hist15 || [], hist1: o.hist1 || [] }; } } catch (e) { } }
  FL = (await import('../scripts/kalshi_flow.mjs')).createFlow(prev); log('kalshi bet flow on: every 8s'); } catch (e) { log('kalshi flow failed to start', e.message); }
// 15-MINUTE BOARD (v12.87, Dec 21, Salim: a simple UP / DOWN page for crypto, commodities, FX and Treasuries): scripts/kalshi15_board.mjs reads
// Kalshi's live price of every listed 15-min market every 10 s (one request); it rides inside data/kalshi_flow.json ('board') so the phone needs no extra read.
// OUR CALL on the board (v13.26, Salim Dec 25: "predict the close from our own confluences, not Kalshi's price"): the robot's BRK call for this
// round + its record, read from the robot's own file on this disk at every board save (scripts/brk_call.mjs; read only, never throws).
let BRKCALL = null; try { BRKCALL = (await import('../scripts/brk_call.mjs')).brkCall; } catch (e) { log('brk call failed to load', e.message); }
function brkBoard() { try { if (!BRKCALL) return null; const o = BRKCALL(JSON.parse(fs.readFileSync(new URL('../data/robot.json', import.meta.url), 'utf8')), Date.now());
    try { const ev = (JSON.parse(fs.readFileSync(new URL('../data/news_cal.json', import.meta.url), 'utf8')).events || []).map(e => ({ t: Date.parse(e.t) / 1000, keys: e.keys, tier: e.tier })).filter(e => e.t > Date.now() / 1000 - 900 && e.t < Date.now() / 1000 + 3 * 3600).sort((a, b) => a.t - b.t)[0]; if (ev) o.news = ev; } catch (e) { } // v13.27: a scheduled US report inside 3 hours
    return o; } catch (e) { return null; } }
let BD = null, PREVNX = null, PREVCALLS = null; try { let prevB = null; if (TOKEN) { try { const j = await gh('contents/data/kalshi_flow.json?ref=live'); if (j && j.content) prevB = JSON.parse(Buffer.from(j.content, 'base64').toString()).board || null; } catch (e) { } } // keeps the own-read record across restarts
  PREVNX = (prevB && prevB.nx) || null; PREVCALLS = (prevB && prevB.calls) || null;
  BD = (await import('../scripts/kalshi15_board.mjs')).createBoard({ prev: prevB }); log('15-minute board on: every 10s'); } catch (e) { log('15-minute board failed to start', e.message); }
if (BD) (async () => { await sleep(12e3); for (;;) { const t0 = Date.now(); try { await Promise.race([BD.tick(), new Promise((_, rej) => setTimeout(() => rej(new Error('board tick timed out')), 60e3))]); } catch (e) { log('15-minute board error', String(e && e.message || e).slice(0, 160)); }
  await sleep(Math.max(2000, 10e3 - (Date.now() - t0))); } })();
// Watchdog (v11.88, Dec 10): a hung request froze this loop at 3:00:39 AM ET; each step now gives up after 90 s / 60 s and the loop goes on.
const within = (p, ms, what) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(what + ' timed out')), ms))]);
// OUR CALL FOR EVERY COIN (v13.28, Dec 25, Salim: "predict the next 15 minutes and the open round, not only for Bitcoin"): scripts/next_all.mjs runs
// the robot's before-the-round rule on each of the nine coins' own Coinbase candles (early look about once a minute, frozen at 1:00 left), grades
// every frozen call against Kalshi's own result and keeps a record per coin. Rides in the same file ('board.nx'). Read only: no orders, no keys.
// OUR CALL FOR COMMODITIES, CURRENCIES AND RATES (v13.29, Salim Dec 25: "our own reading for the other categories too, the same way as crypto"):
// scripts/calls15.mjs runs the same before-the-round rule on each market's own live candles (Yahoo's free 1-minute feed), applies the follow
// rule (a follower goes with its main market unless it has a real reason of its own = SPLIT), freezes at 1:15 left, grades after the round.
// Rides in the same file ('board.calls'). Public prices only; nothing bets. A failure here never stops anything else.
let CL = null; try { const { createRequire } = await import('node:module'); const EE = createRequire(import.meta.url)('../engine.js'), GR = JSON.parse(fs.readFileSync(new URL('../data/kalshi15_groups.json', import.meta.url), 'utf8')).rows.filter(x => x.cat !== 'crypto');
  CL = (await import('../scripts/calls15.mjs')).createCalls({ E: EE, groups: GR, prev: PREVCALLS }); log('other-market calls on:', GR.length, 'markets, once a minute'); } catch (e) { log('other-market calls failed to start', e.message); }
if (CL) (async () => { await sleep(30e3); for (;;) { const t0 = Date.now(); try { await within(CL.tick(), 50e3, 'other-market calls'); } catch (e) { log('other-market calls error', String(e && e.message || e).slice(0, 160)); } await sleep(Math.max(5e3, 60e3 - (Date.now() - t0))); } })();
let NX = null; try { NX = (await import('../scripts/next_all.mjs')).createNextAll({ prev: PREVNX }); log('every-coin call on: 9 coins, about once a minute'); } catch (e) { log('every-coin call failed to start', e.message); }
if (NX) (async () => { await sleep(20e3); for (;;) { try { await within(NX.tick(), 90e3, 'every-coin call'); } catch (e) { log('every-coin call error', String(e && e.message || e).slice(0, 160)); } await sleep(4e3); } })();
if (FL) (async () => { await sleep(5e3); for (;;) { const t0 = Date.now(); try { await within(FL.tick(), 90e3, 'flow tick'); } catch (e) { log('kalshi flow error', String(e && e.message || e).slice(0, 160)); }
  try { if (TOKEN && (FL.dirty || (BD && BD.dirty) || (NX && NX.dirty)) && Date.now() - lastFlowSave > 45e3 && (!BD || BD.ready || Date.now() - START0 > 60e3)) { await within(putLive('data/kalshi_flow.json', BD ? { ...FL.state(), board: { ...BD.state(), brk: brkBoard(), ...(NX ? { nx: NX.state() } : {}), ...(CL ? { calls: CL.state() } : {}) } } : FL.state(), 'Kalshi bet flow (server)'), 60e3, 'flow save'); FL.clean(); if (BD) BD.clean(); if (NX) NX.clean(); lastFlowSave = Date.now(); } } catch (e) { log('kalshi flow save failed', String(e && e.message || e).slice(0, 160)); }
  await sleep(Math.max(2000, 8e3 - (Date.now() - t0))); } })();
// LEAD LAB (v12.04, Dec 11, Fable builder T3): self-grading forward test of "Bitcoin just jumped on a big exchange; is Kalshi's 15-min price
// still stale?" (scripts/lead_lab.mjs). Read-only, paper only, SHADOW mode (the robot never bets from it). Checks every second; its record
// is saved to data/lead_lab.json on the 'live' branch (no Pages rebuilds) at most every 2 minutes, only after a new paper bet or grade.
let LL = null, lastLeadSave = Date.now();
try { let prevL = null; if (TOKEN) { try { const j = await gh('contents/data/lead_lab.json?ref=live'); if (j && j.content) prevL = JSON.parse(Buffer.from(j.content, 'base64').toString()); } catch (e) { } }
  LL = (await import('../scripts/lead_lab.mjs')).createLead(prevL); log('lead lab on: every 1s (shadow, paper only)'); } catch (e) { log('lead lab failed to start', e.message); }
if (LL) (async () => { await sleep(8e3); for (;;) { const t0 = Date.now(); try { await within(LL.tick(), 30e3, 'lead tick'); } catch (e) { log('lead lab error', String(e && e.message || e).slice(0, 160)); }
  try { if (TOKEN && LL.dirty && Date.now() - lastLeadSave > 120e3) { lastLeadSave = Date.now(); await within(putLive('data/lead_lab.json', LL.state(), 'Lead lab (server)'), 60e3, 'lead save'); LL.clean(); } } catch (e) { log('lead lab save failed', String(e && e.message || e).slice(0, 160)); }
  await sleep(Math.max(150, 1000 - (Date.now() - t0))); } })();
// HOUR LAB (v13.00, Dec 22, Fable builder T3): the lead lab's leader-vs-Coinbase gap, tested on Kalshi's 1-HOUR Bitcoin market (KXBTCD rung nearest
// the price): paying the ask + an order waiting at the bid (scripts/lead_hour.mjs). It reads the lead lab's own 1-second prices, so it adds no
// exchange requests; it asks Kalshi only when the gap fires or an order is waiting. Read-only, paper only, SHADOW mode. Saved to
// data/lead_hour.json on the 'live' branch at most every 3 minutes, only after a new paper bet or grade.
let LH = null, lastHourSave = Date.now();
if (LL) { try { let prevH = null; if (TOKEN) { try { const j = await gh('contents/data/lead_hour.json?ref=live'); if (j && j.content) prevH = JSON.parse(Buffer.from(j.content, 'base64').toString()); } catch (e) { } }
  LH = (await import('../scripts/lead_hour.mjs')).createHour({ prev: prevH, feed: () => LL.feed() }); log('hour lab on: every 1s (shadow, paper only)'); } catch (e) { log('hour lab failed to start', e.message); } }
if (LH) (async () => { await sleep(40e3); for (;;) { const t0 = Date.now(); try { await within(LH.tick(), 45e3, 'hour tick'); } catch (e) { log('hour lab error', String(e && e.message || e).slice(0, 160)); }
  try { if (TOKEN && LH.dirty && Date.now() - lastHourSave > 180e3) { lastHourSave = Date.now(); await within(putLive('data/lead_hour.json', LH.state(), 'Hour lab (server)'), 60e3, 'hour save'); LH.clean(); } } catch (e) { log('hour lab save failed', String(e && e.message || e).slice(0, 160)); }
  await sleep(Math.max(150, 1000 - (Date.now() - t0))); } })();
// SPORTS TIMER (v12.06, Dec 12, Fable builder T4): GitHub skips most of the Sports robot's scheduled runs, so the server starts that workflow
// itself (3:17 AM New York to grade last night, then every 2 hours 9:17 AM - 11:17 PM), only when nobody started it in the last 100 minutes
// (scripts/sports_timer.mjs). Uses the same "Actions: Read and write" permission as the Vision timer. Read-only for money: it only starts the robot.
let ST = null; try { ST = (await import('../scripts/sports_timer.mjs')).createSportsTimer({ repo: REPO, branch: BRANCH, token: TOKEN, log }); log('sports timer on'); } catch (e) { log('sports timer failed to start', e.message); }
// LEARN WATCHDOG (v12.32, Dec 14, Fable builder T4): if the nightly Learning robot has no successful run in 26 hours (missed by GitHub's timer
// or failed), the server starts it again, at most once every 3 hours (scripts/learn_timer.mjs). It only starts the workflow; no money.
let LT = null; try { LT = (await import('../scripts/learn_timer.mjs')).createLearnTimer({ repo: REPO, branch: BRANCH, token: TOKEN, log }); log('learn watchdog on'); } catch (e) { log('learn watchdog failed to start', e.message); }
// NEWS TIMER (v12.42, Dec 15, Fable builder T4): GitHub delivers only 1-2 of the News robot's 48 planned runs a day, so the server starts it
// when the newest run is over 60 minutes old and the shared queue is free (scripts/news_timer.mjs). It only starts the workflow; no money.
let NT = null; try { NT = (await import('../scripts/news_timer.mjs')).createNewsTimer({ repo: REPO, branch: BRANCH, token: TOKEN, log }); log('news timer on'); } catch (e) { log('news timer failed to start', e.message); }
let lastSave = Date.now(), lastConnect = 0, lastPrint = '', fails = 0, lastLabSave = Date.now(); const START = Date.now();
// Crash guard (Dec 7): log instead of dying, so Railway's restart policy doesn't turn one error into a restart (and save) loop.
process.on('unhandledRejection', e => log('unhandled rejection', String(e && e.message || e).slice(0, 200))); process.on('uncaughtException', e => log('uncaught exception', String(e && e.message || e).slice(0, 200)));
// STALL GUARD (v12.90): the server now stays up for days instead of ~16 minutes, so a frozen main loop would no longer be hidden by the
// next restart. If no pass of the loop below finishes for 20 minutes, the server stops itself and Railway starts it again (restart policy
// ALWAYS). At most one restart per 20 minutes, so it can never become a restart loop.
let lastPass = Date.now(); setInterval(() => { if (Date.now() - lastPass > 20 * 60e3) { log('STALL GUARD: no robot pass finished in 20 minutes; stopping so the server is started again'); process.exit(1); } }, 60e3).unref();
for (;;) { try {
  const t0 = Date.now(), L0 = read('data/robot.json'), before = fingerprint(L0), demoBefore = demoPrint(L0);
  await briefTick();
  await kalshiTargetTick();
  const r = await run('scripts/robot.mjs');
  if (r.code !== 0) { fails++; log('robot run failed', r.code, r.out.slice(-400)); } else fails = 0;
  const L = read('data/robot.json');
  if (L) { L.runner = 'server'; L.serverSeen = new Date().toISOString(); fs.writeFileSync(path.join(ROOT, 'data/robot.json'), JSON.stringify(L, null, 1) + '\n'); }
  if (r.out && r.out !== lastPrint) { log(r.out.split('\n').at(-1)); lastPrint = r.out; }
  // DEMO ORDER SAVE (v13.22): a Kalshi demo order that just went out is saved to GitHub NOW, before the slower steps below. A restart
  // (code merge = redeploy, or Railway's own) starts again from GitHub's copy; until now that copy could be 15 minutes old and the order was
  // forgotten (2 cases Dec 24-25). Data files only, so it can never cause a redeploy; at most one save per order.
  let earlySave = 0;
  if (TOKEN && demoOrderNew(demoBefore, L)) { try { await push('demo order'); earlySave = Date.now(); lastSave = earlySave; log('demo order saved to GitHub at once'); } catch (e) { log('demo order save failed', String(e && e.message || e).slice(0, 160)); } }
  if (HAS_KEYS && Date.now() - lastConnect > CONNECT_EVERY) { const c = await run('scripts/connect.mjs', { CONNECT_OUT: 'data/connect_server.json' }); if (c.code !== 0) log('connection check failed', c.out.slice(-300)); lastConnect = Date.now(); }
  // STRATEGY LAB (v10.9): practice-only experiments on every timeframe, each with its own fake $500 (scripts/lab.mjs).
  const labBefore = labPrint(read('data/lab.json')); const lr = await run('scripts/lab.mjs');
  if (lr.code !== 0) log('lab run failed', lr.code, lr.out.slice(-300)); else if (/opened|closed/.test(lr.out)) log(lr.out.split('\n').filter(x => /opened|closed/.test(x)).join(' | '));
  const labChanged = labPrint(read('data/lab.json')) !== labBefore;
  // SESSION-OPEN SCALPS (v12.20): its own fake $500 at the Asia / London / New York opens (scripts/open_scalps.mjs). Practice only; works at most every ~5 min.
  { const osr = await run('scripts/open_scalps.mjs'); if (osr.code !== 0) log('open scalps failed', osr.out.slice(-200)); else if (/opened|closed/.test(osr.out)) log(osr.out.split('\n').at(-1)); }
  // 15-MINUTE COMBOS (v13.07, Salim Dec 23): paper tickets of 5-20 legs across Kalshi's 15-minute markets (scripts/combo15.mjs). Public data only;
  // works twice per window (build at minutes 4-7, grade after the close). Paper only: it places no order.
  { const cb = await run('scripts/combo15.mjs'); if (cb.code !== 0) log('combo15 failed', cb.out.slice(-200)); else if (/combo15:/.test(cb.out)) log(cb.out.split('\n').filter(x => /combo15:/.test(x)).at(-1)); }
  // DEMO ACCOUNT AUDIT (v13.16): once per 15-minute window, the demo books against Kalshi's own fill + settlement records (scripts/demo_audit.mjs).
  // Read only (GET), demo host only; without the demo keys it does nothing.
  if (HAS_KEYS) { const da = await run('scripts/demo_audit.mjs'); if (da.code !== 0) log('demo audit failed', da.out.slice(-200)); else if (/demo audit/.test(da.out)) log(da.out.split('\n').filter(x => /demo audit/.test(x)).at(-1)); }
  await visionTick();
  if (ST && Date.now() - START > 5 * 60e3) await within(ST.tick(), 60e3, 'sports timer').catch(e => log('sports timer error', String(e && e.message || e).slice(0, 160)));
  if (LT && Date.now() - START > 10 * 60e3) await within(LT.tick(), 60e3, 'learn watchdog').catch(e => log('learn watchdog error', String(e && e.message || e).slice(0, 160)));
  if (NT && Date.now() - START > 7 * 60e3) await within(NT.tick(), 60e3, 'news timer').catch(e => log('news timer error', String(e && e.message || e).slice(0, 160)));
  try { await kalshiLabTick(); } catch (e) { log('kalshi lab error', e.message); }
  // Saves (Dec 7): a robot trade change saves at once; lab-only changes at most every 5 minutes; nothing but trades in the first
  // 5 minutes after a start; otherwise every SAVE minutes. Keeps GitHub Pages under its ~10 builds/hour.
  const tradeChanged = fingerprint(L) !== before, labDue = labChanged && Date.now() - lastLabSave > 5 * 60e3, warm = Date.now() - START > 5 * 60e3;
  const changed = tradeChanged || (warm && labDue);
  if (earlySave && changed) await sleep(Math.max(0, 20e3 - (Date.now() - earlySave))); // never two commits inside Railway's ~10-second check
  if (TOKEN && (changed || (warm && Date.now() - lastSave > SAVE))) { await push(tradeChanged ? 'trade' : ''); lastSave = Date.now(); lastLabSave = Date.now(); if (SC) { SC.clean(); lastScalpSave = Date.now(); } if (changed) log('change saved to GitHub'); }
  lastPass = Date.now();
  await sleep(Math.max(1000, CHECK * (fails > 3 ? 4 : 1) - (Date.now() - t0)));
  } catch (e) { log('loop error', String(e && e.message || e).slice(0, 200)); await sleep(CHECK); } }
