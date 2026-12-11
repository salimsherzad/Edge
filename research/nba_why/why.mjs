// WHY PLAYERS GO OFF / FALL FLAT (Salim, Dec 11: "find out why players play elevated or low - opponents, the other team, anything -
// collect it for every player over the last months and apply the same rules to the future").
// Input: the tracker's box scores (data/sports/tracker/games.json: every NBA player-game this season from ESPN).
// For every player-game with 6+ earlier games, his BASELINE = average of his previous 10 games (points, rebounds, assists, minutes).
//   HIGH game = stat at least 30% AND (pts +6 / reb +3 / ast +3) above his baseline.  LOW game = 30% and the same amount below.
// For every game we tag possible reasons, using ONLY information from before that game (no peeking), except minutes/margin/fouls,
// which are reported separately as "what happened in the game" (they explain, but you can't know them before tip):
//   BEFORE tip: key teammate out (a teammate averaging 15+ pts didn't play), 2+ key teammates out, key teammate back from 3+ missed games,
//   opponent's starting-caliber big out (a C/F averaging 7+ reb didn't play), opponent allows a lot / little of this stat to his position
//   (top / bottom third, season so far), back-to-back, home/away, opponent strong/weak (win % so far), high/low-scoring opponent games.
//   IN the game: minutes up 5+/down 5+, blowout (15+), close game, foul trouble (5+ PF), game total high/low.
// Output: for each stat and reason: how often HIGH / LOW happens with vs without it ("lift"), in two halves of the season (must agree),
// plus a per-player list of who reacts most to each reason, and last night's HIGH / LOW games with their reasons.
// Run: node research/nba_why/why.mjs [games.json] [out.json]
import fs from 'fs';
const IN = process.argv[2] || 'data/sports/tracker/games.json', OUT = process.argv[3] || 'data/sports/why.json';
const rows = JSON.parse(fs.readFileSync(IN, 'utf8')).rows;
const STATS = { pts: 6, reb: 3, ast: 3 }, NAME = { pts: 'points', reb: 'rebounds', ast: 'assists' };
const day = s => Date.parse(s) / 864e5;
const games = new Map(); // g -> {d, teams:{tm:{rows, pts}}}
for (const r of rows) { let G = games.get(r.g); if (!G) games.set(r.g, G = { g: r.g, d: r.d, teams: {} }); const T = G.teams[r.tm] ||= { tm: r.tm, opp: r.opp, rows: [], pts: 0 }; T.rows.push(r); if (!r.dnp) T.pts += r.pts || 0; }
const glist = [...games.values()].sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
// running state, updated AFTER each date so every tag uses earlier games only
const hist = new Map(); // player -> played rows
const teamRec = new Map(); // tm -> {w,l,ptsFor,ptsAg,n, dates:Set}
const allow = new Map(); // opp|posGroup|stat -> {sum,n}
const leagueAllow = new Map(); // posGroup|stat -> {sum,n}
const missed = new Map(); // player -> consecutive team games missed (dnp or absent)
const lastTeam = new Map(); // player -> team
const posG = p => /C/.test(p) ? 'C' : /F/.test(p) ? 'F' : 'G';
const avg = (a, f) => a.length ? a.reduce((s, x) => s + f(x), 0) / a.length : 0;
const out = []; // tagged player-games
let curDate = null, pending = [];
function commit() { // apply finished date's games to the running state
  for (const G of pending) { const tms = Object.values(G.teams); if (tms.length !== 2) continue;
    for (const T of tms) { const O = tms.find(x => x !== T); const R = teamRec.get(T.tm) || { w: 0, l: 0, pf: 0, pa: 0, n: 0, dates: new Set() }; R.n++; R.pf += T.pts; R.pa += O.pts; if (T.pts > O.pts) R.w++; else R.l++; R.dates.add(G.d); teamRec.set(T.tm, R);
      const seen = new Set();
      for (const r of T.rows) { seen.add(r.p); lastTeam.set(r.p, T.tm); if (r.dnp) { missed.set(r.p, (missed.get(r.p) || 0) + 1); continue; } missed.set(r.p, 0); const h = hist.get(r.p) || []; h.push(r); hist.set(r.p, h);
        for (const s of Object.keys(STATS)) { const k = O.tm + '|' + posG(r.pos) + '|' + s; const a = allow.get(k) || { sum: 0, n: 0 }; a.sum += r[s] * 36 / Math.max(r.min, 12); a.n++; allow.set(k, a);
          const L = leagueAllow.get(posG(r.pos) + '|' + s) || { sum: 0, n: 0 }; L.sum += r[s] * 36 / Math.max(r.min, 12); L.n++; leagueAllow.set(posG(r.pos) + '|' + s, L); } }
      for (const [p, tm] of lastTeam) if (tm === T.tm && !seen.has(p)) missed.set(p, (missed.get(p) || 0) + 1); } }
  pending = []; }
for (const G of glist) {
  if (G.d !== curDate) { commit(); curDate = G.d; }
  pending.push(G); const tms = Object.values(G.teams); if (tms.length !== 2) continue;
  // opponent allow ranks (per position group and stat) from earlier games only
  const rankOf = (opp, pg, s) => { const vals = [...allow.entries()].filter(([k, a]) => k.endsWith('|' + pg + '|' + s) && a.n >= 30).map(([k, a]) => [k.split('|')[0], a.sum / a.n]).sort((a, b) => b[1] - a[1]);
    const i = vals.findIndex(v => v[0] === opp); return i < 0 || vals.length < 15 ? null : i / (vals.length - 1); }; // 0 = allows the most
  for (const T of tms) { const O = tms.find(x => x !== T);
    const keyOut = (team, minPts) => team.rows.filter(r => r.dnp).map(r => r.p).concat([...lastTeam].filter(([p, tm]) => tm === team.tm && !team.rows.some(r => r.p === p)).map(([p]) => p))
      .filter(p => { const h = (hist.get(p) || []).slice(-10); return h.length >= 5 && avg(h, x => x.pts) >= minPts && (missed.get(p) || 0) < 15; });
    const ourOut = keyOut(T, 15), oppBigOut = O.rows.filter(r => r.dnp).concat([...lastTeam].filter(([p, tm]) => tm === O.tm && !O.rows.some(r => r.p === p)).map(([p]) => ({ p })))
      .filter(r => { const h = (hist.get(r.p) || []).slice(-10); return h.length >= 5 && avg(h, x => x.reb) >= 7 && avg(h, x => x.min) >= 24 && (missed.get(r.p) || 0) < 15; });
    const backs = T.rows.filter(r => !r.dnp && (missed.get(r.p) || 0) >= 3 && avg((hist.get(r.p) || []).slice(-10), x => x.pts) >= 15).map(r => r.p);
    const R = teamRec.get(T.tm), RO = teamRec.get(O.tm); const b2b = R && R.dates.has(new Date((day(G.d) - 1) * 864e5).toISOString().slice(0, 10));
    const oppWin = RO && RO.n >= 8 ? RO.w / RO.n : null, oppTot = RO && RO.n >= 8 ? (RO.pf + RO.pa) / RO.n : null;
    const total = T.pts + O.pts, margin = T.pts - O.pts;
    for (const r of T.rows) { if (r.dnp) continue; const h = (hist.get(r.p) || []).slice(-10); if (h.length < 6) continue;
      const bm = avg(h, x => x.min); if (bm < 15) continue;
      const tags = { pre: [], game: [] };
      if (ourOut.filter(p => p !== r.p).length >= 2) tags.pre.push('2+ key teammates out'); else if (ourOut.filter(p => p !== r.p).length) tags.pre.push('key teammate out');
      if (backs.filter(p => p !== r.p).length) tags.pre.push('key teammate back');
      if (oppBigOut.length) tags.pre.push('opp big out');
      if (b2b) tags.pre.push('back-to-back'); tags.pre.push(r.ha === 'H' ? 'home' : 'away');
      if (oppWin != null) tags.pre.push(oppWin >= 0.6 ? 'opp strong' : oppWin <= 0.4 ? 'opp weak' : 'opp average');
      if (oppTot != null) tags.pre.push(oppTot >= 232 ? 'opp high-scoring games' : oppTot <= 218 ? 'opp low-scoring games' : 'opp normal-scoring games');
      const m = r.min - bm; tags.game.push(m >= 5 ? 'minutes up 5+' : m <= -5 ? 'minutes down 5+' : 'normal minutes');
      tags.game.push(Math.abs(margin) >= 15 ? (margin > 0 ? 'won by 15+' : 'lost by 15+') : Math.abs(margin) <= 6 ? 'close game' : 'normal margin');
      if (r.pf >= 5) tags.game.push('foul trouble'); if (total >= 240) tags.game.push('game total 240+'); else if (total <= 210) tags.game.push('game total 210 or less');
      const rec = { p: r.p, d: r.d, tm: r.tm, opp: r.opp, pos: posG(r.pos), st: r.st, min: r.min, bm: +bm.toFixed(1), tags, res: {} };
      for (const s of Object.keys(STATS)) { const b = avg(h, x => x[s]); const v = r[s]; const rk = rankOf(O.tm, posG(r.pos), s);
        const up = b >= (s === 'pts' ? 8 : s === 'reb' ? 4 : 3) && v >= b * 1.3 && v - b >= STATS[s], dn = b >= (s === 'pts' ? 8 : s === 'reb' ? 4 : 3) && v <= b * 0.7 && b - v >= STATS[s];
        rec.res[s] = { b: +b.toFixed(1), v, hi: up ? 1 : 0, lo: dn ? 1 : 0, ok: b >= (s === 'pts' ? 8 : s === 'reb' ? 4 : 3) ? 1 : 0, oppAllow: rk == null ? null : rk <= 0.33 ? 'opp allows a lot' : rk >= 0.67 ? 'opp allows little' : 'opp allows average' }; }
      out.push(rec); } } }
commit();
// ---------- factor table ----------
const dates = [...new Set(out.map(x => x.d))].sort(), mid = dates[Math.floor(dates.length / 2)];
const factors = {};
for (const s of Object.keys(STATS)) { const pool = out.filter(x => x.res[s].ok); const tagSet = new Set(); for (const x of pool) { [...x.tags.pre, ...x.tags.game].forEach(t => tagSet.add(t)); if (x.res[s].oppAllow) tagSet.add(x.res[s].oppAllow); }
  const has = (x, t) => x.tags.pre.includes(t) || x.tags.game.includes(t) || x.res[s].oppAllow === t;
  const rate = (a, k) => a.length ? a.filter(x => x.res[s][k]).length / a.length : 0;
  const baseHi = rate(pool, 'hi'), baseLo = rate(pool, 'lo');
  factors[NAME[s]] = { n: pool.length, highRate: +(100 * baseHi).toFixed(1), lowRate: +(100 * baseLo).toFixed(1), tags: [] };
  for (const t of tagSet) { const w = pool.filter(x => has(x, t)); if (w.length < 150) continue; const h1 = w.filter(x => x.d < mid), h2 = w.filter(x => x.d >= mid), wo = pool.filter(x => !has(x, t));
    const pre = !['minutes up 5+', 'minutes down 5+', 'normal minutes', 'won by 15+', 'lost by 15+', 'close game', 'normal margin', 'foul trouble', 'game total 240+', 'game total 210 or less'].includes(t);
    factors[NAME[s]].tags.push({ tag: t, knownBeforeTip: pre, n: w.length, high: +(100 * rate(w, 'hi')).toFixed(1), highWithout: +(100 * rate(wo, 'hi')).toFixed(1), low: +(100 * rate(w, 'lo')).toFixed(1), lowWithout: +(100 * rate(wo, 'lo')).toFixed(1),
      highHalves: [+(100 * rate(h1, 'hi')).toFixed(1), +(100 * rate(h2, 'hi')).toFixed(1)], lowHalves: [+(100 * rate(h1, 'lo')).toFixed(1), +(100 * rate(h2, 'lo')).toFixed(1)] }); }
  factors[NAME[s]].tags.sort((a, b) => (b.high - b.highWithout) - (a.high - a.highWithout)); }
// ---------- per player: who reacts to what (pre-tip reasons only, 3+ games with the reason) ----------
const players = {};
for (const s of Object.keys(STATS)) for (const t of ['key teammate out', '2+ key teammates out', 'key teammate back', 'opp big out', 'back-to-back', 'opp allows a lot', 'opp allows little', 'opp weak', 'opp strong']) {
  const byP = new Map(); for (const x of out) { if (!x.res[s].ok) continue; const k = x.p; if (!byP.has(k)) byP.set(k, { w: [], wo: [] }); const has = x.tags.pre.includes(t) || x.res[s].oppAllow === t; byP.get(k)[has ? 'w' : 'wo'].push(x); }
  for (const [p, o] of byP) { if (o.w.length < 3 || o.wo.length < 5) continue; const dW = avg(o.w, x => x.res[s].v - x.res[s].b), dWo = avg(o.wo, x => x.res[s].v - x.res[s].b); const diff = dW - dWo;
    if (Math.abs(diff) < (s === 'pts' ? 4 : 2)) continue; (players[p] ||= []).push({ stat: NAME[s], when: t, games: o.w.length, vsUsual: +dW.toFixed(1), otherwise: +dWo.toFixed(1) }); } }
// ---------- latest night ----------
const last = dates[dates.length - 1];
const night = out.filter(x => x.d === last).flatMap(x => Object.keys(STATS).filter(s => x.res[s].hi || x.res[s].lo).map(s => ({ p: x.p, tm: x.tm, opp: x.opp, stat: NAME[s], dir: x.res[s].hi ? 'HIGH' : 'LOW', v: x.res[s].v, usual: x.res[s].b, min: x.min, usualMin: x.bm,
  reasons: [...x.tags.pre.filter(t => !/^(home|away|opp average|opp normal-scoring games)$/.test(t)), ...(x.res[s].oppAllow && x.res[s].oppAllow !== 'opp allows average' ? [x.res[s].oppAllow] : []), ...x.tags.game.filter(t => !/^(normal minutes|normal margin)$/.test(t))] })))
  .sort((a, b) => Math.abs(b.v - b.usual) / Math.max(b.usual, 1) - Math.abs(a.v - a.usual) / Math.max(a.usual, 1));
const res = { updated: new Date().toISOString(), from: dates[0], to: last, playerGames: out.length, rule: 'HIGH = 30%+ and +6 pts / +3 reb / +3 ast above his last-10 average; LOW = the same below. Reasons known before tip use earlier games only.', factors, players, lastNight: { date: last, games: night } };
fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
for (const [st, F] of Object.entries(factors)) { console.log(`\n== ${st}: ${F.n} games, HIGH ${F.highRate}%, LOW ${F.lowRate}% ==`);
  for (const t of F.tags) console.log(`${t.knownBeforeTip ? 'PRE ' : 'GAME'} ${t.tag.padEnd(26)} n=${String(t.n).padStart(5)} HIGH ${t.high}% (vs ${t.highWithout}%) halves ${t.highHalves.join('/')} | LOW ${t.low}% (vs ${t.lowWithout}%) halves ${t.lowHalves.join('/')}`); }
console.log('\nlast night', last, night.length, 'HIGH/LOW games; players with reactions:', Object.keys(players).length);
