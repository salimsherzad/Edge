// WHO WINS TODAY (v11.98, Salim Dec 11: "a separate list every day: which team is more likely to win, from the last 10 games, recent games
// and the last 5 games against the same opponent; the same list for college basketball").
// NBA and men's college basketball (all Division I). Free ESPN scoreboards, no key; finished days are cached in data/sports/winners_cache.json.
// MODEL (simple on purpose, tested below): team rating = half its season-to-date average margin + half its last-10 average margin;
// predicted home margin = home rating - away rating + home court (NBA 2.5, college 3.5, 0 on a neutral floor); chance = normal curve with
// spread 17.5 (NBA) / 15.5 (college) (calibrated so a 70% call wins about 70%: checked on 2,821 NBA and 10,745 college games). Head-to-head (last 5 meetings) and injuries are shown next to it, not mixed in (untested).
// HONEST CHECK: the same rule is replayed on every past game in the cache (only games before each date are used) and the hit rate and
// calibration are published, and every day's picks go into data/sports/winners_ledger.json and are graded the next day.
// The betting market's own chance (no-vig moneyline) is shown next to ours: when they disagree, the market is usually the better guess.
import { readJSON, writeJSON, getJSON, sleep } from './lib.mjs';
import { fullInjuries } from './espn_inj.mjs';
const LG = { nba: { path: 'basketball/nba', name: 'NBA', hca: 2.5, sd: 17.5, start: [10, 15], end: [6, 20], q: '' },
  ncaab: { path: 'basketball/mens-college-basketball', name: 'College basketball', hca: 3.5, sd: 15.5, start: [11, 1], end: [4, 10], q: '&groups=50&limit=500' } };
const ymd = d => d.toISOString().slice(0, 10);
const today = /^\d{4}-\d{2}-\d{2}$/.test(process.argv[2] || '') ? process.argv[2] : new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); // optional date arg (Salim: tomorrow's games)
const C = readJSON('data/sports/winners_cache.json', {}); const LEDGER = readJSON('data/sports/winners_ledger.json', { picks: [] });
const gj = async u => { try { return await getJSON(u); } catch (e) { return null; } };
const PHI = z => { const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2), p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; };
const seasonOf = (d, L) => { const [y, m] = d.split('-').map(Number); return m >= 8 ? y + 1 : y; }; // season named by the year it ends
const inSeason = (d, L) => { const [, m, dd] = d.split('-').map(Number); const v = m * 100 + dd; return v >= L.start[0] * 100 + L.start[1] || v <= L.end[0] * 100 + L.end[1]; };

async function history(key) { const L = LG[key], c = C[key] ||= { days: {} }; const curEnd = seasonOf(today, L);
  // three seasons back so the last 5 meetings of two teams are usually there
  const from = new Date(Date.UTC(curEnd - 3, L.start[0] - 1, L.start[1])); let fetched = 0;
  for (let d = from; ymd(d) < today; d = new Date(d.getTime() + 864e5)) { const day = ymd(d); if (!inSeason(day, L) || c.days[day]) continue;
    const recent = Date.parse(today) - Date.parse(day) < 3 * 864e5; // the last 2 days can still change (late games); refetch them
    const j = await gj(`https://site.api.espn.com/apis/site/v2/sports/${L.path}/scoreboard?dates=${day.replace(/-/g, '')}${L.q}`); if (!j) continue; fetched++;
    const g = []; for (const e of j.events || []) { const cp = e.competitions[0]; if (cp.status.type.state !== 'post') continue; const h = cp.competitors.find(x => x.homeAway === 'home'), a = cp.competitors.find(x => x.homeAway === 'away'); if (!h || !a) continue;
      g.push([h.team.id, a.team.id, +h.score, +a.score, cp.neutralSite ? 1 : 0, h.team.abbreviation, a.team.abbreviation]); }
    if (!recent) c.days[day] = g; else (c.recent ||= {})[day] = g;
    if (fetched % 20 === 0) await sleep(200); }
  const games = []; for (const [day, g] of Object.entries({ ...c.days, ...(c.recent || {}) })) for (const x of g) games.push({ d: day, h: x[0], a: x[1], hs: x[2], as: x[3], n: x[4], ha: x[5], aa: x[6] });
  return games.sort((a, b) => a.d.localeCompare(b.d)); }

function state(games, L) { // per team: list of {d, opp, m (margin), w, home}
  const T = new Map(), add = (t, o) => { if (!T.has(t)) T.set(t, []); T.get(t).push(o); };
  for (const g of games) { add(g.h, { d: g.d, opp: g.a, oppA: g.aa, m: g.hs - g.as, w: g.hs > g.as, home: g.n ? 'N' : 'H', s: `${g.ha} ${g.hs} - ${g.aa} ${g.as}` }); add(g.a, { d: g.d, opp: g.h, oppA: g.ha, m: g.as - g.hs, w: g.as > g.hs, home: g.n ? 'N' : 'A', s: `${g.ha} ${g.hs} - ${g.aa} ${g.as}` }); }
  return T; }
const mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0;
function rating(list, d, L) { const se = seasonOf(d, L), prior = list.filter(x => x.d < d && seasonOf(x.d, L) === se); if (prior.length < 5) return null;
  const l10 = prior.slice(-10); return { r: 0.5 * mean(prior.map(x => x.m)) + 0.5 * mean(l10.map(x => x.m)), n: prior.length, w: prior.filter(x => x.w).length, l10w: l10.filter(x => x.w).length, l10n: l10.length, l10m: mean(l10.map(x => x.m)), sm: mean(prior.map(x => x.m)) }; }
function predict(Rh, Ra, neutral, L) { const m = Rh.r - Ra.r + (neutral ? 0 : L.hca); return { m, p: PHI(m / L.sd) }; }

function backtest(games, T, L) { const rows = []; for (const g of games) { const lh = T.get(g.h), la = T.get(g.a); const Rh = rating(lh, g.d, L), Ra = rating(la, g.d, L); if (!Rh || !Ra) continue;
    const { p } = predict(Rh, Ra, g.n, L); rows.push({ d: g.d, p: Math.max(p, 1 - p), ok: (p >= 0.5) === (g.hs > g.as) }); }
  if (!rows.length) return null; const half = Math.floor(rows.length / 2), rate = a => a.length ? +(100 * a.filter(x => x.ok).length / a.length).toFixed(1) : null;
  const bands = [[0.5, 0.6], [0.6, 0.7], [0.7, 0.8], [0.8, 1.01]].map(([lo, hi]) => { const b = rows.filter(x => x.p >= lo && x.p < hi); return { band: `${Math.round(lo * 100)}-${Math.min(99, Math.round(hi * 100))}%`, n: b.length, won: rate(b), said: b.length ? +(100 * mean(b.map(x => x.p))).toFixed(1) : null }; });
  return { n: rows.length, hit: rate(rows), halves: [rate(rows.slice(0, half)), rate(rows.slice(half))], bands, from: rows[0].d, to: rows[rows.length - 1].d }; }

const out = { updated: new Date().toISOString(), date: today, leagues: {} };
for (const key of Object.keys(LG)) { const L = LG[key]; const games = await history(key), T = state(games, L);
  const sb = await gj(`https://site.api.espn.com/apis/site/v2/sports/${L.path}/scoreboard?dates=${today.replace(/-/g, '')}${L.q}`), list = [];
  for (const e of (sb && sb.events) || []) { const cp = e.competitions[0], h = cp.competitors.find(x => x.homeAway === 'home'), a = cp.competitors.find(x => x.homeAway === 'away'); if (!h || !a) continue;
    const Rh = rating(T.get(h.team.id) || [], today, L), Ra = rating(T.get(a.team.id) || [], today, L);
    const summ0 = await gj(`https://site.api.espn.com/apis/site/v2/sports/${L.path}/summary?event=${e.id}`), summ = L.path === 'basketball/nba' ? await fullInjuries(summ0, gj) : summ0; const pc = ((summ && summ.pickcenter) || [])[0];
    let market = null; if (pc && pc.homeTeamOdds && pc.awayTeamOdds && pc.homeTeamOdds.moneyLine && pc.awayTeamOdds.moneyLine) { const imp = ml => ml < 0 ? -ml / (-ml + 100) : 100 / (ml + 100); const ph = imp(pc.homeTeamOdds.moneyLine), pa = imp(pc.awayTeamOdds.moneyLine); market = { home: +(ph / (ph + pa)).toFixed(3), line: pc.details || '' }; }
    const outs = {}; for (const t of (summ && summ.injuries) || []) outs[t.team.id] = (t.injuries || []).filter(i => /out/i.test(i.status || '')).map(i => i.athlete.displayName);
    const meet = (T.get(h.team.id) || []).filter(x => x.opp === a.team.id).slice(-5).reverse().map(x => ({ d: x.d, s: x.s, w: x.w ? h.team.abbreviation : a.team.abbreviation }));
    const side = (c, R) => ({ id: c.team.id, abbr: c.team.abbreviation, name: c.team.displayName, rank: c.curatedRank && c.curatedRank.current < 99 ? c.curatedRank.current : null, rec: (c.records || [])[0] ? c.records[0].summary : null,
      l10: R ? `${R.l10w}-${R.l10n - R.l10w}` : null, l10m: R ? +R.l10m.toFixed(1) : null, sm: R ? +R.sm.toFixed(1) : null, out: outs[c.team.id] || [] });
    const g = { id: e.id, time: e.date, neutral: !!cp.neutralSite, home: side(h, Rh), away: side(a, Ra), meet, market, state: cp.status.type.state };
    if (Rh && Ra) { const pr = predict(Rh, Ra, cp.neutralSite, L); g.pick = pr.p >= 0.5 ? 'home' : 'away'; g.p = +Math.max(pr.p, 1 - pr.p).toFixed(3); g.margin = +Math.abs(pr.m).toFixed(1);
      if (market) { const mp = g.pick === 'home' ? market.home : 1 - market.home; g.marketP = +mp.toFixed(3); g.agree = mp >= 0.5; } }
    const hm = meet.filter(x => x.w === h.team.abbreviation).length; g.meetSummary = meet.length ? `${h.team.abbreviation} ${hm}-${meet.length - hm} in the last ${meet.length}` : 'no recent meetings';
    list.push(g);
    if (g.pick && g.state === 'pre' && !LEDGER.picks.some(x => x.id === g.id)) LEDGER.picks.push({ id: g.id, lg: key, d: today, pick: g[g.pick].id, pickA: g[g.pick].abbr, p: g.p, marketP: g.marketP ?? null, res: null }); }
  list.sort((x, y) => (y.p || 0) - (x.p || 0));
  out.leagues[key] = { name: L.name, games: list, backtest: backtest(games, T, L) };
  // grade the ledger from the cached results
  for (const x of LEDGER.picks.filter(x => x.lg === key && x.res == null && x.d < today)) { const gm = games.find(g => g.d >= x.d && g.d <= ymd(new Date(Date.parse(x.d) + 2 * 864e5)) && (g.h === x.pick || g.a === x.pick)); if (gm) x.res = ((gm.h === x.pick) === (gm.hs > gm.as)) ? 1 : 0; }
  const done = LEDGER.picks.filter(x => x.lg === key && x.res != null); out.leagues[key].live = { n: done.length, won: done.filter(x => x.res === 1).length };
  console.log('winners:', key, list.length, 'games today; backtest', JSON.stringify(out.leagues[key].backtest && { n: out.leagues[key].backtest.n, hit: out.leagues[key].backtest.hit, halves: out.leagues[key].backtest.halves })); }
LEDGER.picks = LEDGER.picks.slice(-3000);
writeJSON(process.argv[2] ? `data/sports/winners_${today}.json` : 'data/sports/winners.json', out); writeJSON('data/sports/winners_ledger.json', LEDGER); writeJSON('data/sports/winners_cache.json', C);
