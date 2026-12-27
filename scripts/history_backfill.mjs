// LAST SEASON'S BOX SCORES (Target T1, Dec 12): one-time backfill of every 2025-26 NBA game (regular season + playoffs) from ESPN,
// same row format as the tracker (data/sports/tracker/games.json). The probability model uses it for (a) a much longer honest
// walk-forward test (a full season instead of 7 weeks) and (b) each player's games vs tonight's opponent across seasons.
// Free ESPN data, no key. Resumable: run it again and it only fetches what is missing. Output: data/sports/tracker/history_2025.json.gz
// Run: node scripts/history_backfill.mjs   (already run once; the robot does not need to run it again)
import fs from 'node:fs'; import zlib from 'node:zlib'; import path from 'node:path';
import { getJSON, sleep, ROOT } from './lib.mjs';
const SITE = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba';
const FILE = path.join(ROOT, process.env.FILE || 'data/sports/tracker/history_2025.json.gz'); // Dec 27: FILE / FROM / TO / SEASON env = another season (2024-25 -> history_2024.json.gz)
const FROM = process.env.FROM || '2025-10-21', TO = process.env.TO || '2026-06-25';
const num = x => { const v = parseFloat(x); return isFinite(v) ? v : 0; };
const ymd = d => d.toISOString().slice(0, 10);
let db = { season: process.env.SEASON || '2025-26', done: [], days: [], rows: [] };
try { db = JSON.parse(zlib.gunzipSync(fs.readFileSync(FILE)).toString()); } catch {}
const done = new Set(db.done), days = new Set(db.days); let added = 0, fails = 0;
// all-star weekend teams (a handful of games each) are not real teams: drop those games
const clean = () => { const n = {}; for (const r of db.rows) (n[r.tm] ||= new Set()).add(r.g); const bad = new Set(db.rows.filter(r => n[r.tm].size < 20).map(r => r.g)); if (done.size > 600 && bad.size) db.rows = db.rows.filter(r => !bad.has(r.g)); };
const save = () => { db.done = [...done]; db.days = [...days].sort(); fs.writeFileSync(FILE, zlib.gzipSync(JSON.stringify(db))); };
for (let d = new Date(FROM + 'T12:00:00Z'); ymd(d) <= TO; d = new Date(d.getTime() + 864e5)) {
  const day = ymd(d); if (days.has(day)) continue; let events, ok = true;
  try { events = (await getJSON(`${SITE}/scoreboard?dates=${day.replace(/-/g, '')}`)).events || []; } catch (e) { console.log('scoreboard failed', day, e.message); fails++; continue; }
  for (const ev of events) {
    if (done.has(ev.id)) continue; const st = ev.status && ev.status.type; if (!st || st.state !== 'post' || !st.completed) continue;
    const type = ev.season && ev.season.type; if (type !== 2 && type !== 3) continue; // regular season and playoffs only (no preseason / all-star)
    let j; try { j = await getJSON(`${SITE}/summary?event=${ev.id}`); } catch (e) { console.log('summary failed', ev.id); ok = false; fails++; continue; }
    await sleep(60);
    const comp = (j.header && j.header.competitions && j.header.competitions[0]) || {}; const teams = {};
    for (const c of comp.competitors || []) teams[c.team.id] = { abbr: c.team.abbreviation, ha: c.homeAway, score: num(c.score) };
    const ids = Object.keys(teams); if (ids.length !== 2) continue; let n = 0;
    for (const tb of (j.boxscore && j.boxscore.players) || []) {
      const me = teams[tb.team.id]; const opp = teams[ids.find(x => x !== tb.team.id)]; if (!me || !opp) continue;
      for (const s of tb.statistics || []) { const lab = (s.labels || []).map(x => String(x).toUpperCase()); const ix = k => lab.indexOf(k);
        for (const a of s.athletes || []) { const nm = a.athlete && a.athlete.displayName; if (!nm) continue; const v = a.stats || [];
          const row = { g: ev.id, d: day, p: nm, tm: me.abbr, opp: opp.abbr, ha: me.ha === 'home' ? 'H' : 'A', pos: (a.athlete.position && a.athlete.position.abbreviation) || '', st: a.starter ? 1 : 0, mg: me.score - opp.score };
          if (type === 3) row.po = 1;
          if (a.didNotPlay || !v.length) { row.dnp = 1; } else { Object.assign(row, { min: num(v[ix('MIN')]), pts: num(v[ix('PTS')]), reb: num(v[ix('REB')]), ast: num(v[ix('AST')]), tpm: num(String(v[ix('3PT')] || '0').split('-')[0]), pf: num(v[ix('PF')]) }); n++; }
          db.rows.push(row); } } }
    if (n >= 10) { done.add(ev.id); added++; } else { db.rows = db.rows.filter(r => r.g !== ev.id); ok = false; }
  }
  if (ok) days.add(day); if (added && days.size % 10 === 0) save();
}
clean(); save(); console.log('history backfill: added', added, 'games; total games', done.size, 'player rows', db.rows.length, 'failed fetches', fails);
