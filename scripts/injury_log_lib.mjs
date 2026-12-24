// INJURY TAG LOG: pure helpers (v13.19, Dec 24; target T1: "the injury-report tag needs a HISTORY of reports first").
// The robot only ever knew TODAY's injury list. To test "Day-To-Day / Questionable / Out" as a model input we need, for every past
// game, the tag each player carried BEFORE tip-off and what he then did. ESPN gives no history, so the robot saves it from now on.
// No picks, no rule changes: this file only records and counts.
export const TAGS = ['Out', 'Doubtful', 'Questionable', 'Day-To-Day', 'Probable', 'Off list']; // 'Off list' = was listed earlier, no longer listed at the last look before tip-off
export const READY = { days: 30, n: 100 }; // fixed before any data: a tag is tested as a model input only after 30 game days AND 100 graded cases of that tag
export const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z ]/g, '').replace(/\s+(jr|sr|ii|iii|iv)$/, '').replace(/\s+/g, ' ').trim();
export const etDate = iso => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
const tagOf = s => { const x = String(s || '').toLowerCase(); return /doubt/.test(x) ? 'Doubtful' : /question/.test(x) ? 'Questionable' : /probable/.test(x) ? 'Probable' : /day/.test(x) ? 'Day-To-Day' : /out|suspen|injured/.test(x) ? 'Out' : s ? String(s) : 'Out'; };

// one ESPN game summary -> the injury list as plain rows
export function readList(summ) { const out = [];
  for (const t of (summ && summ.injuries) || []) for (const i of t.injuries || []) { const a = i.athlete || {}; if (!a.id || !a.displayName) continue; const d = i.details || {};
    out.push({ id: String(a.id), n: a.displayName, tm: (t.team && t.team.abbreviation) || '', tag: tagOf(i.status || (i.type && i.type.description)), fs: (d.fantasyStatus && d.fantasyStatus.abbreviation) || '', why: [d.side && d.side !== 'Not Specified' ? d.side : '', d.type || '', d.detail && d.detail !== 'Not Specified' ? d.detail : ''].filter(Boolean).join(' ').trim(), since: i.date ? String(i.date).slice(0, 10) : '' }); }
  return out; }

// add one look at a game's list to its record. Only called before tip-off. A tag is written only when it CHANGED, with the time.
export function mergeGame(prev, list, nowIso, meta) { const g = prev ? JSON.parse(JSON.stringify(prev)) : { name: meta.name, start: meta.start, teams: meta.teams, first: nowIso, reads: 0, players: {} };
  Object.assign(g, { name: meta.name, start: meta.start, teams: meta.teams, last: nowIso, reads: (g.reads || 0) + 1 }); const t = nowIso.slice(0, 16), seen = new Set();
  for (const p of list) { seen.add(p.id); const o = g.players[p.id] || (g.players[p.id] = { n: p.n, tm: p.tm, tags: [] }), l = o.tags[o.tags.length - 1];
    if (!l || l[1] !== p.tag || (l[2] || '') !== p.fs) o.tags.push([t, p.tag, p.fs]); if (p.why) o.why = p.why; if (p.since) o.since = p.since; }
  for (const [id, o] of Object.entries(g.players)) if (!seen.has(id)) { const l = o.tags[o.tags.length - 1]; if (l && l[1] !== 'Off list') o.tags.push([t, 'Off list', '']); }
  return g; }

// his usual level = average of his last 10 games played before that day (needs 3)
export function usual(rows, d) { const r = rows.filter(x => x.d < d && x.min > 0).sort((a, b) => b.d.localeCompare(a.d)).slice(0, 10); if (r.length < 3) return null;
  const s = k => r.reduce((a, x) => a + (x[k] || 0), 0) / r.length; return { n: r.length, min: +s('min').toFixed(1), pra: +(s('pts') + s('reb') + s('ast')).toFixed(1), lastD: r[0].d }; }

// grade one game from the box scores. idx = { byP: Map(normName -> rows), byG: Map(gameId -> rows) }.
// rows: every player who was on the list at any look. base: the team's regulars who were NEVER on the list (the comparison group).
export function gradeGame(gid, g, date, idx) { const box = idx.byG.get(String(gid)) || [], rows = [], listed = new Set(), hrs = +((Date.parse(g.start) - Date.parse(g.last)) / 36e5).toFixed(1);
  if (!box.length) return { rows, base: { n: 0, played: 0, min: 0, uMin: 0, pra: 0, uPra: 0 }, void: 1 };
  const inBox = new Map(box.map(r => [norm(r.p), r]));
  for (const o of Object.values(g.players || {})) { const k = norm(o.n); listed.add(k); const u = usual(idx.byP.get(k) || [], date), b = inBox.get(k), played = b && b.min > 0 ? 1 : 0;
    rows.push({ d: date, g: String(gid), p: o.n, tm: o.tm, tag: o.tags[o.tags.length - 1][1], first: o.tags[0][1], hrs, since: o.since || '', why: o.why || '', reg: u && u.min >= 15 && daysBetween(u.lastD, date) <= 21 ? 1 : 0, played, min: played ? b.min : 0, pra: played ? b.pts + b.reb + b.ast : 0, uMin: u ? u.min : null, uPra: u ? u.pra : null }); }
  const base = { n: 0, played: 0, min: 0, uMin: 0, pra: 0, uPra: 0 }, tms = new Set(box.map(r => r.tm));
  for (const [k, pr] of idx.byP) { if (listed.has(k)) continue; const before = pr.filter(x => x.d < date); if (!before.length) continue; const lastRow = before.reduce((a, x) => (x.d > a.d ? x : a)); if (!tms.has(lastRow.tm) || daysBetween(lastRow.d, date) > 7) continue;
    const u = usual(pr, date); if (!u || u.min < 15) continue; const b = inBox.get(k), played = b && b.min > 0 ? 1 : 0; base.n++; base.played += played; if (played) { base.min += b.min; base.uMin += u.min; base.pra += b.pts + b.reb + b.ast; base.uPra += u.pra; } }
  for (const k of ['min', 'uMin', 'pra', 'uPra']) base[k] = +base[k].toFixed(1);
  return { rows, base }; }
const daysBetween = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);

const cell = () => ({ n: 0, played: 0, k: 0, min: 0, uMin: 0, pra: 0, uPra: 0 });
const add = (c, r) => { c.n++; c.played += r.played; if (r.played && r.uMin) { c.k++; c.min += r.min; c.uMin += r.uMin; c.pra += r.pra; c.uPra += r.uPra; } };
const fin = (c, extra) => Object.assign(extra, { n: c.n, played: c.played, playedPct: c.n ? +(100 * c.played / c.n).toFixed(1) : null, withUsual: c.k, minPct: c.uMin ? Math.round(100 * c.min / c.uMin) : null, praPct: c.uPra ? Math.round(100 * c.pra / c.uPra) : null });

// all graded days -> the record the app shows. Only REGULARS count in the tag table (15+ usual minutes, played in the last 3 weeks):
// a man out for the season proves nothing about tonight's tag.
export function summarize(days, today, nowIso) { const graded = days.filter(d => d.graded).sort((a, b) => a.date.localeCompare(b.date)), by = {}, mv = {}, all = cell(), b = cell(); let total = 0, late = 0;
  for (const d of graded) { for (const r of d.rows || []) { total++; if (!r.reg) continue; add(by[r.tag] || (by[r.tag] = cell()), r); add(all, r); if (r.first !== r.tag) { const k = r.first + ' > ' + r.tag; add(mv[k] || (mv[k] = cell()), r); } if (r.hrs > 3) late++; }
    const x = d.base || {}; b.n += x.n || 0; b.played += x.played || 0; b.k += x.played || 0; b.min += x.min || 0; b.uMin += x.uMin || 0; b.pra += x.pra || 0; b.uPra += x.uPra || 0; }
  const tags = Object.keys(by).sort((x, y) => (TAGS.indexOf(x) + 99 * (TAGS.indexOf(x) < 0)) - (TAGS.indexOf(y) + 99 * (TAGS.indexOf(y) < 0))).map(t => fin(by[t], { tag: t, ready: graded.length >= READY.days && by[t].n >= READY.n }));
  const moves = Object.keys(mv).sort((x, y) => mv[y].n - mv[x].n).slice(0, 8).map(k => fin(mv[k], { move: k }));
  const recent = graded.slice(-6).flatMap(d => (d.rows || []).filter(r => r.reg && r.tag !== 'Out')).slice(-40).reverse().map(r => ({ d: r.d, p: r.p, tm: r.tm, tag: r.tag, first: r.first, why: r.why, played: r.played, min: r.min, uMin: r.uMin, pra: r.pra, uPra: r.uPra }));
  return { updated: nowIso, since: graded.length ? graded[0].date : (today && today.date) || null, days: graded.length, cases: total, regulars: all.n, lateLook: late,
    note: 'Every run before tip-off the robot saves each game\'s injury list (ESPN). After the game it checks the box score: did he play, and how much of his usual minutes and points + rebounds + assists (average of his last 10 games) did he make. Regulars only (15+ usual minutes, played in the last 3 weeks). "Not on the list" = the same teams\' other regulars. Counting only: no pick or rule uses this yet.',
    rule: `A tag is tested as a model input only after ${READY.days} game days and ${READY.n} cases of that tag (fixed Dec 24, before any data).`, need: READY,
    base: fin(b, { tag: 'Not on the list' }), tags, moves, recent, today: today || null }; }

// tonight's list for the app: who is tagged right now, per game
export function todayView(date, day) { if (!day || !day.games) return null; const games = [], byTag = {}; let listed = 0;
  for (const [gid, g] of Object.entries(day.games)) { const pl = Object.values(g.players || {}).map(o => ({ p: o.n, tm: o.tm, tag: o.tags[o.tags.length - 1][1], first: o.tags[0][1], at: o.tags[o.tags.length - 1][0], why: o.why || '' })).filter(x => x.tag !== 'Off list' || x.first !== 'Off list');
    for (const x of pl) { listed++; byTag[x.tag] = (byTag[x.tag] || 0) + 1; } games.push({ id: gid, name: g.name, start: g.start, last: g.last, reads: g.reads, players: pl.sort((a, b) => TAGS.indexOf(a.tag) - TAGS.indexOf(b.tag) || a.tm.localeCompare(b.tm)) }); }
  return { date, games: games.sort((a, b) => String(a.start).localeCompare(String(b.start))), listed, byTag }; }
