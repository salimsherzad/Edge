// Salim, Dec 11: "for every game tonight, each player's last 5 games vs that opponent, with dates, points, rebounds, assists". First used for Celtics vs Spurs.
// Run: node research/nba_h2h/h2h.mjs <teamIdA> <teamIdB> [out.json]   (ESPN team ids; free, no key)
// Head-to-head: every current player's last 5 games vs tonight's opponent (any team he played for), from ESPN box scores.
import fs from 'fs';
const SITE = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba';
const [A, B] = [process.argv[2] || '2', process.argv[3] || '24']; // team ids
const cache = new Map();
async function gj(u) { if (cache.has(u)) return cache.get(u); for (let i = 0; i < 4; i++) { try { const r = await fetch(u, { signal: AbortSignal.timeout(15000) }); if (r.ok) { const j = await r.json(); cache.set(u, j); return j; } } catch (e) { } await new Promise(r => setTimeout(r, 500 * (i + 1))); } return null; }
const roster = async t => ((await gj(`${SITE}/teams/${t}/roster`)).athletes || []).map(a => ({ id: a.id, name: a.displayName, pos: a.position && a.position.abbreviation, num: a.jersey }));
const info = async t => (await gj(`${SITE}/teams/${t}`)).team;
async function events(t) { const out = []; for (const s of [2027, 2026, 2025, 2024, 2023]) for (const st of [2, 3]) { const j = await gj(`${SITE}/teams/${t}/schedule?season=${s}&seasontype=${st}`); for (const e of (j && j.events) || []) { const c = e.competitions[0]; if (!c.status || c.status.type.state !== 'post') continue; out.push({ id: e.id, date: e.date, name: e.name }); } } return out.sort((a, b) => b.date.localeCompare(a.date)); }
const num = x => { const v = parseFloat(x); return isFinite(v) ? v : 0; };
async function box(id) { const j = await gj(`${SITE}/summary?event=${id}`); if (!j) return null; const comp = j.header.competitions[0]; const teams = {}; for (const c of comp.competitors) teams[c.team.id] = { abbr: c.team.abbreviation, score: c.score, win: c.winner };
  const players = []; for (const tb of (j.boxscore && j.boxscore.players) || []) for (const s of tb.statistics || []) { const lab = s.labels.map(x => x.toUpperCase()), ix = k => lab.indexOf(k);
    for (const a of s.athletes || []) { const v = a.stats || []; players.push({ id: a.athlete.id, name: a.athlete.displayName, team: tb.team.id, dnp: a.didNotPlay || !v.length, why: a.reason || '', min: num(v[ix('MIN')]), pts: num(v[ix('PTS')]), reb: num(v[ix('REB')]), ast: num(v[ix('AST')]), tpm: num(String(v[ix('3PT')] || '0').split('-')[0]), starter: a.starter }); } }
  return { teams, players, date: comp.date }; }
async function side(us, them) { const R = await roster(us), T = await info(them), ev = await events(them); const want = new Map(R.map(p => [p.id, { ...p, games: [] }]));
  for (let i = 0; i < ev.length; i += 8) { const left = [...want.values()].filter(p => p.games.length < 5); if (!left.length) break;
    const bx = await Promise.all(ev.slice(i, i + 8).map(e => box(e.id)));
    bx.forEach((b, k) => { if (!b) return; for (const p of b.players) { const w = want.get(p.id); if (!w || w.games.length >= 5 || p.team === them || p.dnp || !p.min) continue; const opp = b.teams[them], me = b.teams[p.team];
      w.games.push({ date: ev[i + k].date.slice(0, 10), forTeam: me.abbr, score: `${me.abbr} ${me.score} - ${opp.abbr} ${opp.score}`, won: !!me.win, min: p.min, pts: p.pts, reb: p.reb, ast: p.ast, tpm: p.tpm, starter: !!p.starter }); } }); }
  return { team: (await info(us)).displayName, abbr: (await info(us)).abbreviation, vs: T.displayName, players: [...want.values()] }; }
async function series(a, b) { const ev = await events(a), out = []; for (const e of ev) { if (out.length >= 5) break; const bx = await box(e.id); if (!bx || !bx.teams[b]) continue; out.push({ date: e.date.slice(0, 10), score: Object.values(bx.teams).map(t => `${t.abbr} ${t.score}`).join(' - '), winner: Object.values(bx.teams).find(t => t.win)?.abbr }); } return out; }
const res = { made: new Date().toISOString(), series: await series(A, B), sides: [await side(A, B), await side(B, A)] };
fs.writeFileSync(process.argv[4] || 'h2h.json', JSON.stringify(res, null, 1));
console.log(JSON.stringify(res.series)); for (const s of res.sides) { console.log('\n' + s.team + ' vs ' + s.vs); for (const p of s.players) console.log(p.name, p.games.map(g => `${g.date} ${g.forTeam} ${g.pts}p ${g.reb}r ${g.ast}a ${g.min}m`).join(' | ') || 'no games'); }
