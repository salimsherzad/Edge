// PLAYER TRACKER (v9.0, Dec 4): sets a target for EVERY player in every finished NBA game, checks who hit it, saves why the
// misses happened, and builds a record per player / stat / position / situation. The daily board uses it to favor players
// who keep hitting their own targets and avoid the ones who keep missing.
// Target = the value the player reached in at least 7 of his previous 10 games (needs 6+ earlier games this season).
// Miss reasons: did not play, low minutes (blowout bench / foul trouble / injury / role), back-to-back, blowout game,
// or UNEXPLAINED: normal minutes, close game, and far below his usual. Unexplained drops are listed for the daily
// news/Reddit/X check; one bad night is usually just a bad night, so it is a flag to look into, not proof of anything.
// Free ESPN data, no API key. Run: node scripts/tracker.mjs (daily in the sports robot; first run backfills the season).
import { getJSON, sleep, readJSON, writeJSON } from './lib.mjs';
import { shotsOf, shotOk, fillShots } from './shots_lib.mjs'; // Dec 30: shot attempts on every row (fg / fga / tpa / fta), see shots_lib.mjs
const SITE = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba';
const DIR = 'data/sports/tracker';
const SEASON_START = '2026-10-20';
const STATS = { points: r => r.pts, rebounds: r => r.reb, assists: r => r.ast, threes: r => r.tpm, PRA: r => r.pts + r.reb + r.ast, 'pts+reb': r => r.pts + r.reb, 'pts+ast': r => r.pts + r.ast, 'reb+ast': r => r.reb + r.ast };
// only track a stat when the player's usual level makes it a real prop
const MIN_AVG = { points: 8, rebounds: 4, assists: 3, threes: 1.5, PRA: 15, 'pts+reb': 12, 'pts+ast': 11, 'reb+ast': 6 };

const db = readJSON(`${DIR}/games.json`, { done: [], rows: [] });
const done = new Set(db.done);
const ymd = d => d.toISOString().slice(0, 10);
const etToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const num = x => { const v = parseFloat(x); return isFinite(v) ? v : 0; };

// ---------- 1. collect finished games we haven't stored yet ----------
const lastDate = db.rows.length ? db.rows.reduce((m, r) => r.d > m ? r.d : m, SEASON_START) : SEASON_START;
const from = new Date(Date.parse(lastDate) - 2 * 864e5); let added = 0;
for (let d = from; ymd(d) < etToday; d = new Date(d.getTime() + 864e5)) {
  const day = ymd(d); let events = [];
  try { events = (await getJSON(`${SITE}/scoreboard?dates=${day.replace(/-/g, '')}`)).events || []; } catch (e) { console.log('scoreboard failed', day, e.message); continue; }
  for (const ev of events) {
    if (done.has(ev.id)) continue; const st = ev.status && ev.status.type; if (!st || st.state !== 'post') continue;
    let j; try { j = await getJSON(`${SITE}/summary?event=${ev.id}`); } catch (e) { console.log('summary failed', ev.id); continue; }
    await sleep(100);
    const comp = (j.header && j.header.competitions && j.header.competitions[0]) || {}; const teams = {};
    for (const c of comp.competitors || []) teams[c.team.id] = { abbr: c.team.abbreviation, ha: c.homeAway, score: num(c.score) };
    const ids = Object.keys(teams); if (ids.length !== 2) continue; let withShots = 0;
    for (const tb of (j.boxscore && j.boxscore.players) || []) {
      const me = teams[tb.team.id]; const opp = teams[ids.find(x => x !== tb.team.id)]; if (!me || !opp) continue;
      for (const s of tb.statistics || []) { const lab = (s.labels || []).map(x => String(x).toUpperCase()); const ix = k => lab.indexOf(k);
        for (const a of s.athletes || []) { const n = a.athlete && a.athlete.displayName; if (!n) continue; const v = a.stats || [];
          const row = { g: ev.id, d: day, p: n, tm: me.abbr, opp: opp.abbr, ha: me.ha === 'home' ? 'H' : 'A', pos: (a.athlete.position && a.athlete.position.abbreviation) || '', st: a.starter ? 1 : 0, mg: me.score - opp.score };
          if (a.didNotPlay || !v.length) { row.dnp = 1; row.why = a.reason || ''; }
          else Object.assign(row, { min: num(v[ix('MIN')]), pts: num(v[ix('PTS')]), reb: num(v[ix('REB')]), ast: num(v[ix('AST')]), tpm: num(String(v[ix('3PT')] || '0').split('-')[0]), pf: num(v[ix('PF')]) });
          if (!row.dnp) { const sh = shotsOf(v, ix); if (sh && shotOk(row, sh)) { Object.assign(row, sh); withShots++; } }
          db.rows.push(row); } } }
    if (withShots >= 10) (db.shots ||= []).push(ev.id);
    done.add(ev.id); added++;
  }
}
// older games of this season stored before Dec 30 have no shot attempts yet: fill up to 200 games a run (newest first, at most 2.5 minutes)
try { const f = await fillShots(db, { getJSON, sleep, max: 200 }); if (f.filled || f.left) console.log('tracker: shot attempts filled for', f.filled, 'older games,', f.left, 'left'); } catch (e) { console.log('shot fill failed:', e.message); }
db.done = [...done]; writeJSON(`${DIR}/games.json`, db);
console.log('tracker: added', added, 'games; total player-games', db.rows.length);

// ---------- 2. targets, hits and miss reasons for every player-game ----------
const byP = new Map(); for (const r of db.rows) { if (!byP.has(r.p)) byP.set(r.p, []); byP.get(r.p).push(r); }
const teamDates = new Map(); for (const r of db.rows) { const k = r.tm; if (!teamDates.has(k)) teamDates.set(k, new Set()); teamDates.get(k).add(r.d); }
const b2b = r => teamDates.get(r.tm).has(ymd(new Date(Date.parse(r.d) - 864e5)));
const T = []; // graded targets
for (const [p, games] of byP) {
  games.sort((a, b) => a.d < b.d ? -1 : 1); const played = [];
  for (const r of games) {
    const prev = played.slice(-10);
    if (prev.length >= 6) { const avgMin = prev.reduce((s, x) => s + x.min, 0) / prev.length;
      for (const [stat, f] of Object.entries(STATS)) { const vals = prev.map(f).sort((a, b) => a - b); const avg = vals.reduce((s, x) => s + x, 0) / vals.length; if (avg < MIN_AVG[stat]) continue;
        const target = vals[Math.floor(0.3 * vals.length)]; if (target <= 0) continue;
        const ctx = { b2b: b2b(r) ? 1 : 0, ha: r.ha, blow: Math.abs(r.mg) >= 15 ? 1 : 0, won: r.mg > 0 ? 1 : 0 };
        // DNP = VOID, not a miss (Vision's audit, Dec 4): kept for the record, left out of every hit rate.
        if (r.dnp) { T.push({ p, stat, d: r.d, g: r.g, opp: r.opp, pos: r.pos, target, actual: null, hit: 0, dnp: 1, why: 'did not play' + (r.why ? ': ' + r.why : ''), ...ctx }); continue; }
        const actual = f(r), hit = actual >= target ? 1 : 0; let why = '';
        if (!hit) { const lowMin = r.min < 0.75 * avgMin;
          if (lowMin && ctx.blow) why = 'low minutes in a blowout'; else if (lowMin && r.pf >= 5) why = 'low minutes, foul trouble'; else if (lowMin) why = 'low minutes (injury, role or rest)';
          else if (ctx.b2b) why = 'back-to-back'; else if (ctx.blow) why = 'blowout game';
          else if (actual <= 0.5 * target && r.min >= 0.9 * avgMin && (stat === 'points' || stat === 'PRA')) why = 'UNEXPLAINED drop';
          else if (actual >= target - Math.max(1, 0.1 * target)) why = 'just missed'; else why = 'off night'; }
        T.push({ p, stat, d: r.d, g: r.g, opp: r.opp, pos: r.pos, target, actual, min: r.min, avgMin: Math.round(avgMin), hit, why, ...ctx }); } }
    if (!r.dnp && r.min > 0) played.push(r);
  }
}

// ---------- 3. records: per player+stat, per position, per situation ----------
const rate = xs => { const p = xs.filter(x => !x.dnp); return p.length ? +(p.filter(x => x.hit).length / p.length).toFixed(2) : null; };
const count = (xs, k) => { const m = {}; for (const x of xs) m[x[k]] = (m[x[k]] || 0) + 1; return Object.entries(m).sort((a, b) => b[1] - a[1]); };
const players = {};
for (const x of T) { if (x.dnp) continue; const k = x.p + '|' + x.stat; (players[k] ||= []).push(x); } // played games only; DNPs are void
const seasonAvg = (p, stat) => { const g = (byP.get(p) || []).filter(r => !r.dnp && r.min > 0); return g.length ? +(g.reduce((a, r) => a + STATS[stat](r), 0) / g.length).toFixed(1) : null; };
const rec = {};
for (const [k, xs] of Object.entries(players)) { const [p, stat] = k.split('|'); const last = xs.slice(-10); const miss = xs.filter(x => !x.hit);
  rec[k] = { p, stat, pos: xs.at(-1).pos, avg: seasonAvg(p, stat), games: (byP.get(p) || []).filter(r => !r.dnp).length, n: xs.length, rate: rate(xs), last10: rate(last), target: xs.at(-1).target,
    home: rate(xs.filter(x => x.ha === 'H')), away: rate(xs.filter(x => x.ha === 'A')), b2b: rate(xs.filter(x => x.b2b)), rest: rate(xs.filter(x => !x.b2b)),
    inWins: rate(xs.filter(x => x.won)), inLosses: rate(xs.filter(x => !x.won)), blowouts: rate(xs.filter(x => x.blow)),
    missWhy: count(miss, 'why').slice(0, 4), lastMiss: miss.length ? { d: miss.at(-1).d, actual: miss.at(-1).actual, why: miss.at(-1).why } : null }; }
// WHAT PREDICTS A HIT (Dec 4, 17,898 targets): how low the target sits vs the player's season average before the game.
// Under 70% of his average hit ~78% in both halves of the season; above his average ~49%. Team edge only mattered above 80%.
const pre = {}; for (const xs of Object.values(players)) { for (const x of xs) { const g = (byP.get(x.p) || []).filter(r => !r.dnp && r.min > 0 && r.d < x.d); if (g.length < 6) continue; const av = g.reduce((a, r) => a + STATS[x.stat](r), 0) / g.length; if (!av) continue; const q = x.target / av;
  const b = q < 0.6 ? 'under 60%' : q < 0.7 ? '60-70%' : q < 0.8 ? '70-80%' : q < 0.9 ? '80-90%' : q < 1 ? '90-100%' : 'above his average'; (pre[b] ||= []).push(x); } }
const predictors = Object.fromEntries(['under 60%', '60-70%', '70-80%', '80-90%', '90-100%', 'above his average'].filter(k => pre[k]).map(k => [k, { n: pre[k].length, hit: rate(pre[k]) }]));
// LEARNING CHECK: does a player's earlier hit rate on a stat predict his NEXT game? (each target vs his record before that game)
const cal = {}; for (const xs of Object.values(players)) { xs.sort((a, b) => a.d < b.d ? -1 : 1); let h = 0; xs.forEach((x, i) => { if (i >= 8) { const pr = h / i; const b = pr >= 0.9 ? '90%+' : pr >= 0.8 ? '80-89%' : pr >= 0.7 ? '70-79%' : pr >= 0.6 ? '60-69%' : pr >= 0.5 ? '50-59%' : 'under 50%'; (cal[b] ||= []).push(x); } h += x.hit; }); }
const learning = Object.fromEntries(['90%+', '80-89%', '70-79%', '60-69%', '50-59%', 'under 50%'].filter(k => cal[k]).map(k => [k, { n: cal[k].length, nextGameHit: rate(cal[k]) }]));
const group = f => { const m = {}; for (const x of T) { const k = f(x); if (!k) continue; (m[k] ||= []).push(x); } return Object.fromEntries(Object.entries(m).filter(([, v]) => v.length >= 30).map(([k, v]) => [k, { n: v.length, rate: rate(v) }])); };
const recent = T.filter(x => Date.parse(x.d) > Date.now() - 14 * 864e5);
const report = {
  updated: new Date().toISOString(), since: SEASON_START, playerGames: db.rows.length, targets: T.filter(x => !x.dnp).length, voidDNP: T.filter(x => x.dnp).length, overall: rate(T),
  note: 'Target = what the player reached in 7 of his previous 10 games. About 70% should hit by design; the useful part is who beats that, who falls short, and why.',
  reliable: Object.values(rec).filter(r => r.n >= 10 && r.rate >= 0.8 && r.last10 >= 0.7).sort((a, b) => b.rate - a.rate || b.n - a.n).slice(0, 60),
  unreliable: Object.values(rec).filter(r => r.n >= 10 && r.rate <= 0.5).sort((a, b) => a.rate - b.rate).slice(0, 40),
  byStat: group(x => x.stat), byPosStat: group(x => x.pos && x.pos + ' ' + x.stat),
  situations: { home: rate(T.filter(x => x.ha === 'H')), away: rate(T.filter(x => x.ha === 'A')), backToBack: rate(T.filter(x => x.b2b)), rested: rate(T.filter(x => !x.b2b)), teamWon: rate(T.filter(x => x.won)), teamLost: rate(T.filter(x => !x.won)), blowout: rate(T.filter(x => x.blow)), closeGame: rate(T.filter(x => !x.blow)) },
  predictors, // target as a share of season average -> hit rate
  learning, // record before the game -> hit rate in the next game
  missReasons: count(T.filter(x => !x.hit && !x.dnp), 'why').slice(0, 10),
  unexplained: recent.filter(x => x.why === 'UNEXPLAINED drop').map(x => ({ p: x.p, d: x.d, stat: x.stat, target: x.target, actual: x.actual, min: x.min, avgMin: x.avgMin, opp: x.opp })).slice(-40)
};
if (process.env.TDUMP) (await import("fs")).writeFileSync(process.env.TDUMP, JSON.stringify(T));
const avgs = {}; for (const [p, g] of byP) { const pl = g.filter(r => !r.dnp && r.min > 0); if (pl.length < 3) continue; avgs[p] = { games: pl.length }; for (const [k, f] of Object.entries(STATS)) avgs[p][k] = +(pl.reduce((a, r) => a + f(r), 0) / pl.length).toFixed(1); }
writeJSON(`${DIR}/players.json`, { updated: report.updated, rec, avgs });
writeJSON(`${DIR}/report.json`, report);
console.log('tracker: targets', T.length, 'overall hit', report.overall, 'reliable', report.reliable.length, 'unexplained (14d)', report.unexplained.length);
