// LATE PERFORMERS (Salim, Dec 11: "some players don't play much or score in the 1st quarter, sometimes the 2nd, then when their odds get
// bigger they start playing in the 3rd/4th and reach the target - which players start performing later in the game?").
// From ESPN play-by-play of every game this season in the tracker: each player's points / rebounds / assists by quarter. For each player:
// share of his output after halftime, and the COMEBACK RATE: in games where he was well behind his normal pace at halftime (first-half
// output under 35% of his season average), how often he still finished at or above his season average. League baseline for comparison.
// That is what a live bet on his "over" needs: a slow first half that is NOT the end of the story. Run from repo root:
//   node research/nba_quarters/quarters.mjs   -> data/sports/quarters.json (cache: research/nba_quarters/pbp_cache.json)
import fs from 'fs';
const rows = JSON.parse(fs.readFileSync('data/sports/tracker/games.json')).rows.filter(r => !r.dnp && r.min);
const CF = 'research/nba_quarters/pbp_cache.json', C = fs.existsSync(CF) ? JSON.parse(fs.readFileSync(CF)) : {};
const ids = [...new Set(rows.map(r => r.g))]; let fetched = 0;
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (const id of ids) { if (C[id]) continue;
  try { const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event=${id}`); const j = await r.json(); const P = j.plays || []; if (P.length < 100) continue;
    const names = {}; for (const tb of (j.boxscore && j.boxscore.players) || []) for (const st of tb.statistics || []) for (const a of st.athletes || []) names[a.athlete.id] = a.athlete.displayName;
    const q = {}; const add = (pid, per, k, v) => { if (!pid || !names[pid]) return; const n = names[pid]; q[n] ||= {}; const Q = Math.min(per, 5); q[n][Q] ||= [0, 0, 0]; q[n][Q][k] += v; };
    for (const p of P) { const per = p.period && p.period.number, part = (p.participants || []).map(x => x.athlete && x.athlete.id), t = (p.type && p.type.text) || '';
      if (p.scoringPlay && p.scoreValue) { add(part[0], per, 0, p.scoreValue); if (part[1] && /assist/i.test(p.text || '')) add(part[1], per, 2, 1); }
      else if (/rebound/i.test(t) && !/team/i.test(p.text || '')) add(part[0], per, 1, 1); }
    C[id] = q; fetched++; if (fetched % 25 === 0) { fs.writeFileSync(CF, JSON.stringify(C)); console.log('fetched', fetched); } await sleep(80);
  } catch (e) { } }
fs.writeFileSync(CF, JSON.stringify(C));
// per player
const byP = {}; for (const r of rows) { const q = C[r.g] && C[r.g][r.p]; if (!q) continue; (byP[r.p] ||= { tm: r.tm, pos: r.pos, g: [] }).g.push({ d: r.d, min: r.min, tot: [r.pts, r.reb, r.ast], q }); byP[r.p].tm = r.tm; }
const K = ['pts', 'reb', 'ast'], out = {}, base = K.map(() => ({ n: 0, ok: 0 }));
for (const [name, P] of Object.entries(byP)) { const G = P.g.filter(x => x.min >= 10); if (G.length < 10) continue; const res = { team: P.tm, pos: P.pos, n: G.length, min: +(G.reduce((s, x) => s + x.min, 0) / G.length).toFixed(1) };
  K.forEach((k, i) => { const avg = G.reduce((s, x) => s + x.tot[i], 0) / G.length; const h1 = g => (g.q[1] ? g.q[1][i] : 0) + (g.q[2] ? g.q[2][i] : 0); const pb = per => +(G.reduce((s, x) => s + (x.q[per] ? x.q[per][i] : 0), 0) / G.length).toFixed(1);
    const tot = G.reduce((s, x) => s + x.tot[i], 0), first = G.reduce((s, x) => s + h1(x), 0); const slow = G.filter(x => h1(x) < 0.35 * avg), ok = slow.filter(x => x.tot[i] >= avg);
    if (avg >= { pts: 10, reb: 4, ast: 3 }[k]) { base[i].n += slow.length; base[i].ok += ok.length; }
    res[k] = { avg: +avg.toFixed(1), q: [pb(1), pb(2), pb(3), pb(4)], secondHalf: tot ? +((tot - first) / tot).toFixed(2) : null, slow: slow.length, comeback: ok.length }; });
  out[name] = res; }
const league = K.map((k, i) => ({ k, slowGames: base[i].n, comebackRate: base[i].n ? +(base[i].ok / base[i].n).toFixed(3) : null }));
fs.writeFileSync('data/sports/quarters.json', JSON.stringify({ updated: new Date().toISOString(), games: Object.keys(C).length, league, players: out }));
console.log('games', Object.keys(C).length, 'players', Object.keys(out).length, JSON.stringify(league));
