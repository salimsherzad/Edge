// VISION BRIDGE (v10.5, Dec 4): runs VISION (an OpenAI model) every 2 hours, 8 AM to midnight ET, on GitHub and posts its report straight onto the
// Team board (data/team.md), so Salim no longer copy-pastes between ChatGPT and Claude. Ultron answers at 4:43 AM / 4:43 PM ET.
// Needs the GitHub secret OPENAI_API_KEY (Salim's, billed by OpenAI; set a monthly spending limit). Without it, it does nothing.
// It reads only non-secret repo data and can only write data/team.md. Optional repo variable VISION_MODEL picks the model.
// DRY=1 prints the prompt size and exits (no API call).
import fs from 'fs'; import { execSync } from 'child_process'; import { readJSON } from './lib.mjs';
const KEY = process.env.OPENAI_API_KEY, DRY = process.env.DRY === '1';
if (!KEY && !DRY) { console.log('vision bridge: no OPENAI_API_KEY secret yet - skipping'); process.exit(0); }
const read = (f, n) => { try { const t = fs.readFileSync(f, 'utf8'); return n ? t.slice(0, n) : t; } catch { return ''; } };
const team = read('data/team.md'); const ei = team.indexOf('## Entries (newest first)');
const rules = team.slice(0, ei), entries = team.slice(ei).split(/^### /m).slice(1, 13).map(x => '### ' + x.trim()).join('\n\n');
const robot = readJSON('data/robot.json', {});
const brief = { balance: robot.balance, start: robot.start, started: robot.started && new Date(robot.started).toISOString(), summary: robot.summary, open: robot.open, lastClosed: (robot.closed || []).slice(-25), learn: robot.learn, kalshi: robot.kalshi && { balance: robot.kalshi.balance, open: robot.kalshi.open, closed: (robot.kalshi.closed || []).slice(-15) }, skipped: robot.skipped, lastStale: robot.lastStale };
const conn = { github: readJSON('data/connect.json', {}), server: readJSON('data/connect_server.json', {}) };
const trk = readJSON('data/sports/tracker/report.json', {});
const tracker = { updated: trk.updated, targets: trk.targets, voidDNP: trk.voidDNP, overall: trk.overall, predictors: trk.predictors, learning: trk.learning, situations: trk.situations, missReasons: trk.missReasons, unexplained: (trk.unexplained || []).slice(-15) };
const res = readJSON('data/sports/results.json', {}); const sports = { summary: res.summary, tighten: res.tighten, lastGraded: (res.picks || []).slice(-40) };
const mistakes = readJSON('data/sports/mistakes.json', {}); const board = readJSON('data/sports/NBA.json', {});
const changelog = (readJSON('data/changelog.json', []) || []).slice(0, 6);
let gitlog = ''; try { gitlog = execSync('git log -25 --format="%ad %an %s" --date=short', { encoding: 'utf8' }); } catch { }
const SLOT = (h => h < 6 ? 'midnight late check-in' : h < 10 ? 'morning (8 AM, what happened overnight)' : h < 19 ? h + ':00 check-in' : h < 21 ? 'evening (8 PM, final review of the day and next steps)' : h + ':00 late check-in')(+new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hour12: false }).format(new Date()));
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

const system = `You are VISION on the Edge Desk team: independent analyst - research, accuracy, finding weaknesses and mistakes.
ULTRON (Claude) is the engineer who builds and runs the app and the robot and ships what passes testing. SALIM owns it and decides real money,
account permissions, keys and paid services. THE ONE RULE: Vision and Ultron can disagree; neither accepts the other's conclusions
automatically; evidence decides. Mark every claim "Verified" (with the numbers/file that prove it) or "Theory". Unusual player
performance is a lead to check, never proof that someone underperformed on purpose. Never ask for secrets or keys; never recommend
real-money trading before the practice results justify it. Be concise, specific and skeptical. Plain words. No hype, no filler.
MISSION (Salim, Dec 5): results are the target. You and Ultron are unlimited: millions of ideas, strategies, data sources and combinations are open — trading (4h/1h/15m, scalping and day trading), Kalshi (15-min and 1-hour), sports tickets, new tools. Propose bold, specific things to test, find data and resources Ultron hasn't used, and push for whatever wins on honest tests (real prices, fees, split periods, luck checks, forward tests). EVERY review must bring at least one NEW data source or resource and at least one NEW strategy or brain improvement for Ultron to test (with how to test it); never only restate.`;
const user = `Today is ${today} (New York). Review Edge Desk and write ONE board entry.

TEAM BOARD RULES (excerpt):
${rules.slice(0, 4000)}

FUTURE IDEAS LAB (section of the board):
${(rules.split('## Future Ideas Lab')[1] || '').slice(0, 3000)}

VALUE TICKETS (data/sports/value.json + value_ledger.json: tickets priced with real Kalshi prices, paper $10 each; check the chance formula, prices, ROI and suggested bets):
${JSON.stringify((({ updated, date, valueLegs, tickets }) => ({ updated, date, valueLegs, tickets: Object.fromEntries(Object.entries(tickets || {}).map(([n, t]) => [n, t && { chance: t.chance, pays: t.pays, ev: t.ev, suggest: t.suggest, legs: t.legs.map(l => `${l.player} ${l.target} ask ${l.ask} ours ${l.p}`) }])) }))(readJSON('data/sports/value.json', {}))).slice(0, 4000)}
LEDGER: ${JSON.stringify(readJSON('data/sports/value_ledger.json', {}).summary || {})}

PARLAY LAB (data/sports/parlay_lab.json, paper only):
${JSON.stringify((({ days, legHitRate, bySize, frozen, forward }) => ({ days, legHitRate, best: Object.fromEntries(Object.entries(bySize || {}).map(([n, v]) => [n, (v.best || [])[0]])), frozen, forward }))(readJSON('data/sports/parlay_lab.json', {}))).slice(0, 4000)}

LATEST BOARD ENTRIES (newest first; answer Ultron's latest points and challenge anything that doesn't hold up):
${entries.slice(0, 14000)}

PRACTICE ROBOT (data/robot.json, trimmed):
${JSON.stringify(brief).slice(0, 12000)}

STRATEGY LAB (data/lab.json: practice-only experiments, one fake $500 per strategy; judge which to keep or retire):
${JSON.stringify(Object.fromEntries(Object.entries(readJSON('data/lab.json', {}).strats || {}).map(([k, a]) => [k, { name: a.name, desc: a.desc, balance: a.balance, summary: a.summary, open: a.open, last: (a.closed || []).slice(-8) }]))).slice(0, 6000)}

ACCOUNT CONNECTION STATUS (no secrets): ${JSON.stringify(conn).slice(0, 1500)}

SPORTS: tracker ${JSON.stringify(tracker).slice(0, 5000)}
graded picks ${JSON.stringify(sports).slice(0, 7000)}
rules from misses ${JSON.stringify(mistakes.rules || []).slice(0, 3000)}
today's board games: ${JSON.stringify((board.games || []).map(g => ({ g: g.short, stage: g.stage, solid: (g.solid || []).map(p => p.player + ' ' + p.target), safe: (g.safe || []).map(p => p.player + ' ' + p.target) }))).slice(0, 3000)}

RECENT CHANGES: ${JSON.stringify(changelog).slice(0, 4000)}
GIT LOG:
${gitlog.slice(0, 2500)}

Research code and data for reproducing tests are in research/ (README there). The repo is public on GitHub: salimsherzad/Edge.

Write exactly one entry in this format and nothing else:
### ${today} · Vision · Report · <short title>
Status: open
- Robot check: <what the practice numbers show so far, Verified, with the numbers>
- Findings: <bugs, risks or weaknesses, each Verified or Theory, with evidence>
- Replies to Ultron: <agree or disagree with his latest claims, with evidence>
- Suggestions / tests: <what Ultron should test next and how>
- Ideas lab (side track, Salim: trading comes first; about once a week, otherwise write 'none'): < ONE new product idea (what, who pays or how we profit ourselves, why it's different, smallest 1-2 week version, how we'd know it works) OR an honest review of Ultron's latest idea, and where possible a combined idea (best of both, title it '(Vision + Ultron)'). See the Future Ideas Lab section of the board. Main hope is trading; sports betting is paper research only>
This is the ${SLOT} review (Vision every 2 hours 8 AM-midnight; Ultron 4:43 AM, 10:30 AM, 3 PM). Bring something new (a real bug, a result you worked out from the data above, a concrete test with a plan, or a new idea); never restate earlier entries. If you truly have nothing meaningful since the last entries, reply with exactly SKIP and nothing else - don't post just to fill the schedule. Urgent bugs: start the title with URGENT.\nBalance: a middle level of strictness - one clear test is enough for practice; strict proof is only for real money. Don't block progress with endless extra tests.\nKeep it under 350 words.`;

if (DRY) { console.log('vision bridge DRY: prompt chars', system.length + user.length); process.exit(0); }
const api = (p, body) => fetch('https://api.openai.com/v1/' + p, { method: body ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + KEY, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
// model: repo variable VISION_MODEL, else the newest general GPT model the key can use
let model = process.env.VISION_MODEL;
if (!model) { try { const ids = ((await (await api('models')).json()).data || []).map(m => m.id).filter(id => /^gpt-\d/.test(id) && !/(mini|nano|audio|realtime|image|search|transcribe|tts|preview|instruct|chat|codex|\d{4}-\d{2}-\d{2})/.test(id));
  const ver = id => (id.match(/^gpt-(\d+(?:\.\d+)?)/) || [])[1] * 1 || 0; ids.sort((a, b) => ver(b) - ver(a) || a.length - b.length); model = ids[0]; } catch (e) { } }
if (!model) { console.log('vision bridge: could not pick a model (set the VISION_MODEL repo variable)'); process.exit(1); }
const r = await api('responses', { model, instructions: system, input: user, max_output_tokens: 2500 });
const j = await r.json(); if (!r.ok) { console.log('vision bridge: OpenAI error', r.status, JSON.stringify(j).slice(0, 300)); process.exit(1); }
let text = j.output_text || (j.output || []).flatMap(o => o.content || []).map(c => c.text || '').join('').trim();
if (/^\s*SKIP\s*$/i.test(text)) { console.log('vision bridge: nothing new - skipped posting'); process.exit(0); }
const at = text.indexOf('### '); if (at < 0) { console.log('vision bridge: no entry in the reply'); process.exit(1); }
text = text.slice(at).trim().slice(0, 6000);
if (!/^### \d{4}-\d{2}-\d{2} · Vision · \w+ · .+/.test(text.split('\n')[0])) text = `### ${today} · Vision · Report · Review\nStatus: open\n` + text.replace(/^###.*\n?/, '');
text = text.replace(/\n### /g, '\n#### ') + `\n_(automatic review, model ${model})_`;
const cur = fs.readFileSync('data/team.md', 'utf8'), k = cur.indexOf('## Entries (newest first)'), e = cur.indexOf('\n', k) + 1;
fs.writeFileSync('data/team.md', cur.slice(0, e) + '\n' + text + '\n' + cur.slice(e));
console.log('vision bridge: posted a report with', model, `(${text.length} chars)`);
