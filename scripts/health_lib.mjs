// ROBOT CHECK (target T4, Dec 27): one list of every robot's files, how old each may get, and plain words when one is late.
// Pure functions (no network, no files): scripts/health.mjs reads the files and calls judge(); the selftest replays known stuck days.
// Limits come from the real run history (GitHub run list, Dec 13 - Dec 27), see research/health/README.md:
//   Sports robot: longest healthy gap 330 min (night), 2 h in the evening -> late after 3.5 h from 17:00 to 04:00 UTC, else after 6 h.
//     Replayed on 300 real runs this rings exactly twice: Dec 22 (431 min gap) and Dec 27 (457 min gap, the timer bug fixed in v13.41).
//   News robot: longest gap since the server timer (Dec 16) 98 min -> late after 3 h. Nightly learning: longest gap 26 h -> late after 34 h.
//   Stock watch: works every 5-6 h -> late after 9 h. Connection check: scripts/connect.mjs rewrites the file only when a status changes or it is 6 h old (v13.67: the old 3 h limit
//     rang on calm days, e.g. Dec 31 10:24 -> 15:20 UTC with every account connected) -> late after 6 h 40 min (6 h + a 10-min check + a 15-min save + margin). Server files: every 5-10 min.
export const MIN = 60000, HOUR = 3600000, DAY = 86400000;
export const sportsLimit = now => { const h = new Date(now).getUTCHours(); return (h >= 17 || h < 4) ? 210 : 360; };
export const nyDate = now => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(now));
export const stamp = v => { if (v == null) return null; if (typeof v === 'number') return v < 2e10 ? v * 1000 : v; const t = Date.parse(v); return isFinite(t) ? t : null; };
const dayAdd = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * DAY).toISOString().slice(0, 10);
export const span = min => { min = Math.max(0, Math.round(min)); if (min < 90) return min + ' min'; const h = min / 60; if (h < 48) return (Math.round(h * 10) / 10).toString().replace(/\.0$/, '') + ' h'; return Math.round(h / 24) + ' days'; };
export const dayWords = d => { const t = Date.parse(String(d).slice(0, 10) + 'T12:00:00Z'); return isFinite(t) ? new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : String(d); };

// v13.65 KALSHI WEEKLY PAUSE: Kalshi stops all trading every Thursday 3:00-5:00 AM New York time (exchange/status trading_active false on
// Dec 31 09:45 UTC; the 15-minute lab saved nothing 08:00-10:00 UTC on Dec 17, Dec 24 and Dec 31, every 2 min before and after). The labs
// have no market to read then, so the minutes of that pause inside the look-back are added to their limit (no false "server late").
export const inKalshiPause = ms => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms)).map(x => [x.type, x.value])); return p.weekday === 'Thu' && +p.hour >= 3 && +p.hour < 5; };
export function kalshiPauseMin(now, base) { let m = 0; for (let t = now - (base + 120) * MIN; t < now; t += 5 * MIN) if (inKalshiPause(t)) m += 5; return m; }
// src: 'disk' = the file in this run's checkout (main), 'main' / 'live' = read fresh from GitHub (the server saves these every few minutes).
export const GROUPS = [
  { id: 'server', name: 'Trading robot + 15-minute board', what: 'The always-on server: practice trades, the 15-minute board, the Kalshi labs.', fix: 'The server may be down or restarting.' },
  { id: 'news', name: 'News robot', what: 'Headlines for "Why is it moving?", about every hour.', fix: 'The server starts it every hour; GitHub may be slow.' },
  { id: 'sports', name: 'Sports robot', what: 'Head-to-head, model chances, tickets and prices for NBA / NHL / NFL / college.', fix: 'A step may have failed, or no run was started.' },
  { id: 'learn', name: 'Nightly learning', what: 'The past tests that re-run every night.', fix: 'The night run failed or did not start.' },
  { id: 'watch', name: 'Stock + coin watch', what: '"Worth a look": big stocks far down, new listings, new coins.', fix: 'A source refused the robot.' },
  { id: 'connect', name: 'Connections', what: 'Kalshi and Coinbase sign-in check (read only).', fix: 'A key may have expired (your call).' },
  { id: 'vision', name: 'Vision (ChatGPT) reviews', what: 'The second opinion on the Team board.', fix: 'Its OpenAI account needs a look (your call).' },
];
const S = (path, name) => ({ id: path, group: 'sports', name, src: 'disk', path, limit: sportsLimit });
const L = (path, name) => ({ id: path, group: 'learn', name, src: 'disk', path, limit: () => 34 * 60 });
export const PARTS = [
  { id: 'robot', group: 'server', name: 'Practice robot', src: 'main', path: 'data/robot.json', limit: () => 25 },
  { id: 'board', group: 'server', name: '15-minute board', src: 'live', path: 'data/kalshi_flow.json', limit: () => 20 },
  { id: 'lead', group: 'server', name: 'Kalshi 15-minute lab', src: 'live', path: 'data/lead_lab.json', limit: now => 20 + kalshiPauseMin(now, 20) },
  // v13.53: the 1-hour lab saves only after a new paper bet or grade, so quiet evenings go up to 89 min with the server alive
  // (Dec 25-29, 799 saves: 44 false alarms at 20 min, 0 at 95). A server stop is still caught in 20 min by the robot / board / 15-minute lab.
  { id: 'hour', group: 'server', name: 'Kalshi 1-hour lab', src: 'live', path: 'data/lead_hour.json', limit: now => 95 + kalshiPauseMin(now, 95) },
  { id: 'news', group: 'news', name: 'Headlines', src: 'disk', path: 'data/news.json', limit: () => 180 },
  S('data/sports/h2h.json', 'NBA head-to-head'), S('data/sports/prob.json', 'NBA model chances'), S('data/sports/prob_tickets.json', 'Model tickets'),
  S('data/sports/player_pages.json', 'Player pages'), S('data/sports/price_today.json', 'Kalshi prices today'), S('data/sports/value.json', 'Value tickets'),
  S('data/sports/nhl_prob.json', 'NHL model chances'), S('data/sports/nhl_goalie.json', 'NHL goalie chances'), S('data/sports/nhl_price.json', 'NHL price check'), S('data/sports/nfl_prob.json', 'NFL model chances'), S('data/sports/nfl_price.json', 'NFL price check'),
  S('data/sports/cbb_h2h.json', 'College head-to-head'), S('data/sports/winners.json', 'Who wins today'),
  L('data/learning.json', 'Robot lessons'), L('data/zone_maker.json', 'Zone tests'), L('data/perp_test.json', 'Futures signals test'), L('data/news_test.json', 'News minutes test'),
  L('data/sports/prob_tickets_test.json', 'Ticket past test'), L('data/sports/prob_inputs.json', 'Model input test'), L('data/sports/nhl_prob_test.json', 'NHL past test'), L('data/xs_mom.json', 'Coin strength test'),
  { id: 'watch', group: 'watch', name: 'Daily report', src: 'disk', path: 'data/watch.json', limit: () => 9 * 60 },
  { id: 'connect', group: 'connect', name: 'Connection check', src: 'disk', path: 'data/connect_server.json', limit: () => 400 },
];
export const WATCH_PARTS = { stocks: 'Big stocks far down', ipos: 'New stocks (IPO list)', coins: 'New coins', tokens: 'Tokenized-share headlines' };
export const WATCH_STALE_H = 36, VISION_DAYS = 2, CHECK_OLD_MIN = 180;

// facts: { now, t: { partId: ms | null }, miss: { partId: 'could not read' | 'missing' }, sports: { h2hDate, probDate, openDays: [..] },
//          watch: { stocks: { stale, at }, ... }, connect: { kalshi: 'connected', ... } | null, visionLast: 'YYYY-MM-DD' | null }
// -> rows per group: { id, name, what, state: 'ok' | 'late' | 'unknown', ageMin (oldest part), late: [{ id, name, words }], unknown: [names] }
export function judge(f) {
  const now = f.now, out = GROUPS.map(g => ({ id: g.id, name: g.name, what: g.what, fix: g.fix, state: 'ok', ageMin: null, late: [], unknown: [] })), by = Object.fromEntries(out.map(g => [g.id, g]));
  for (const p of PARTS) { const g = by[p.group], t = f.t ? f.t[p.id] : null, miss = f.miss && f.miss[p.id];
    if (miss === 'could not read') { g.unknown.push(p.name); continue; }
    if (t == null) { g.late.push({ id: p.id, name: p.name, words: p.name + ': file missing or has no time' }); continue; }
    const age = (now - t) / MIN, lim = p.limit(now); if (g.ageMin == null || age > g.ageMin) g.ageMin = Math.round(age);
    if (age > lim) g.late.push({ id: p.id, name: p.name, words: `${p.name}: last update ${span(age)} ago (should be under ${span(lim)})`, ageMin: Math.round(age), limit: lim }); }
  // sports: the robot must be on today's games from late morning (New York), and must have graded finished days
  const sp = f.sports || {}, today = nyDate(now), utcMin = new Date(now).getUTCHours() * 60 + new Date(now).getUTCMinutes(), dayOn = utcMin >= 15 * 60 + 30 || utcMin < 5 * 60;
  if (dayOn) for (const [k, nm] of [['h2hDate', 'NBA head-to-head'], ['probDate', 'NBA model chances']]) if (sp[k] && sp[k] < today) by.sports.late.push({ id: 'day:' + k, name: nm, words: `${nm}: still on ${dayWords(sp[k])}, not on today (${dayWords(today)})` });
  for (const d of sp.openDays || []) if (d <= dayAdd(today, -2) || (d === dayAdd(today, -1) && utcMin >= 15 * 60 + 30)) by.sports.late.push({ id: 'grade:' + d, name: 'Grading', words: `Model chances: the games of ${dayWords(d)} are not graded yet` });
  // watch: a part that could not refresh for 36+ hours (each part keeps its last good list and says so)
  for (const k of Object.keys(WATCH_PARTS)) { const w = (f.watch || {})[k]; if (!w || !w.stale) continue; const at = stamp(w.at); if (at == null || now - at > WATCH_STALE_H * HOUR) by.watch.late.push({ id: 'watch:' + k, name: WATCH_PARTS[k], words: `${WATCH_PARTS[k]}: could not refresh since ${at == null ? 'the start' : dayWords(new Date(at).toISOString())} (the list shown is that old)` }); }
  // connections: the check itself says which account is not connected. 'busy: too many requests (429)' is the exchange asking one check to wait
  // (seen Dec 30 05:46 UTC on Kalshi demo, connected again 7 min later): not a key problem, so no red box; a real stop shows as a late file or 'key rejected'.
  if (f.connect) for (const [k, nm] of [['kalshi', 'Kalshi'], ['kalshiDemo', 'Kalshi demo'], ['coinbase', 'Coinbase']]) { const s = f.connect[k]; if (s && s !== 'connected' && !/^busy/i.test(s)) by.connect.late.push({ id: 'conn:' + k, name: nm, words: `${nm}: ${String(s).slice(0, 40)}` }); }
  // Vision: newest entry on the Team board
  if (f.visionLast !== undefined) { const d = f.visionLast; if (!d) by.vision.late.push({ id: 'vision', name: 'Vision', words: 'No Vision report found on the Team board' }); else { const days = Math.round((Date.parse(today + 'T12:00:00Z') - Date.parse(d + 'T12:00:00Z')) / DAY); by.vision.ageMin = days * 1440; if (days > VISION_DAYS) by.vision.late.push({ id: 'vision', name: 'Vision', words: `No report since ${dayWords(d)} (${days} days)` }); } }
  for (const g of out) g.state = g.late.length ? 'late' : (g.unknown.length && g.ageMin == null) ? 'unknown' : 'ok';
  return out;
}

// One plain headline for the app.
export function headline(rows) { const late = rows.filter(r => r.state === 'late'), unk = rows.filter(r => r.state === 'unknown');
  if (!late.length) return { ok: true, words: unk.length ? `Robots running (${unk.map(r => r.name).join(', ')}: could not be read this time)` : `All ${rows.length} robots are running` };
  return { ok: false, words: `${late.length} of ${rows.length} need a look: ${late.map(r => r.name).join(', ')}` }; }

// Problem log: a problem opens when a part is first seen late and closes when it is fine again. Nothing is ever rewritten.
// log: { open: { id: { group, name, words, from } }, closed: [{ id, group, name, words, from, to, min }] } (newest closed first, 80 kept)
export function logUpdate(log, rows, now) { const L = { open: { ...((log && log.open) || {}) }, closed: [...((log && log.closed) || [])] }, iso = new Date(now).toISOString(), seen = new Set();
  const unknownGroups = new Set(rows.filter(r => r.unknown.length).map(r => r.id));
  for (const r of rows) for (const p of r.late) { seen.add(p.id); if (!L.open[p.id]) L.open[p.id] = { group: r.id, name: r.name, words: p.words, from: iso }; else L.open[p.id].words = p.words; }
  for (const id of Object.keys(L.open)) { if (seen.has(id)) continue; const o = L.open[id]; if (unknownGroups.has(o.group)) continue; // could not read = not proof it is fixed
    L.closed.unshift({ id, group: o.group, name: o.name, words: o.words, from: o.from, to: iso, min: Math.round((now - Date.parse(o.from)) / MIN) }); delete L.open[id]; }
  L.closed = L.closed.slice(0, 80); return L; }
export const weekCount = (log, now) => Object.keys(log.open).length + log.closed.filter(c => now - Date.parse(c.to) < 7 * DAY).length;

// Replay for the test: given the start times (ms) of good runs and a limit, when would the check have rung? -> [{ from, to, min }]
export function replay(times, limit, lag = 6 * MIN) { const T = times.map(t => t + lag).sort((a, b) => a - b), out = [];
  for (let i = 1; i < T.length; i++) for (let t = T[i - 1]; t < T[i]; t += MIN) if ((t - T[i - 1]) / MIN > limit(t)) { out.push({ from: t, to: T[i], min: Math.round((T[i] - t) / MIN) }); break; }
  return out; }
