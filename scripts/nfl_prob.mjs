// NFL PLAYER CHANCES, the robot step (v13.43, Dec 27, Fable builder, targets T0 "other leagues" + T1). Runs in the sports robot right
// after the NFL head-to-head (it needs that step's file for this week's games and the box-score file it tops up).
// Every run: (1) learn the model from EVERY finished game on file (scripts/nfl_prob_lib.mjs, ~1 s), (2) say the chance of each target
// for every quarterback / runner / catcher on this week's cards -> data/sports/nfl_prob.json, (3) keep the last look BEFORE each game
// starts in data/sports/nfl_prob_ledger.json, and (4) once the box scores are in, grade that game day: the model's best 20 chances next
// to the best 20 by the counting rule (how often he did it in his last 10 games), same sums as the past test (research/nfl_prob/test.mjs).
// SHADOW: chances + an honest record only. It picks nothing, bets nothing, and no price is involved.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, readJSON, writeJSON, nyDate } from './lib.mjs';
import { readBox, P } from './nfl_box.mjs';
import * as L from './nfl_prob_lib.mjs';
// THE BAR for new days, fixed Dec 27 before the first graded day (the NBA / NHL models' bar): 10+ game days, 150+ best picks, best picks
// 3+ points above the counting rule's AND a lower error. Do not change it after seeing results.
export const BAR = { days: 10, legs: 150, lead: 0.03 }, TOP = 20, GIVE_UP_DAYS = 4;
const r3 = v => Math.round(v * 1000) / 1000;
const OUT = /out|reserve|suspend|doubtful|unable|non-football/i;
const valOf = (r, k) => (k === 'td' ? r[P.rtd] + r[P.ctd] : r[P[k]]);
// the legs for one game card (not started): [[player id, name, team, opponent, stat, target, model chance, counting rule, tie, job, expected number]]
export function legsForGame(model, book, season, G) { const out = [], ln = G.odds ? [G.odds.spread == null ? null : G.odds.spread, G.odds.total == null ? null : G.odds.total] : null;
  for (const T of G.teams || []) { const O = (G.teams || []).find(x => x !== T); if (!O) continue;
    for (const p of T.players || []) { if (p.status && OUT.test(p.status)) continue; const h = book.pl.get(String(p.id)); if (!h || h.length < L.MINPRIOR) continue; const role = L.roleOf(h); if (!role) continue;
      if ((role === 'QB') !== (p.role === 'QB')) continue; // the card's quarterback must be a quarterback in his last games too (and no one else is)
      const row = { d: G.day, id: String(p.id), role, agg: L.aggOf(h), ctx: L.ctxOf(book, season, String(T.id), String(O.id), !!T.home, G.day, ln) };
      for (const [k, ts] of Object.entries(L.LINES[role])) for (const t of ts) { const c = L.chance(model, row, k, t); if (c == null) continue; out.push([String(p.id), p.name, T.abbr, O.abbr, k, t, r3(c), L.countRule(row, k, t), r3(L.countTie(row, k, t)), role, Math.round(L.expected(model, row, k) * 10) / 10]); } } }
  return out; }
// grade one day's saved legs against the box scores: a player who is not in the box score (did not play / no touch) is left out
export function gradeDay(day, opens, B) { const legs = []; let voided = 0;
  for (const [gid, o] of opens) { const g = B.games[gid]; if (!g) continue; const by = new Map(g.p.map(r => [r[P.id], r])); for (const l of o.legs) { const r = by.get(l[0]); if (!r) { voided++; continue; } legs.push({ day, name: l[1], tm: l[2], k: l[4], t: l[5], p: l[6], c: l[7], tie: l[8], y: valOf(r, l[4]) >= l[5] ? 1 : 0 }); } }
  const sc = L.score(legs, TOP), B10 = Array.from({ length: 10 }, () => [0, 0, 0]); for (const l of legs) { const b = B10[Math.min(9, Math.floor(l.p * 10))]; b[0]++; b[1] += l.p; b[2] += l.y; }
  const picks = [...legs].sort((x, y) => y.p - x.p).slice(0, TOP).map(l => [l.name, l.tm, l.k, l.t, l.p, l.y]);
  return { n: legs.length, voided, eM: r3(sc.errM * legs.length || 0), eC: r3(sc.errC * legs.length || 0), topN: sc.topN || 0, mH: Math.round((sc.topM || 0) * (sc.topN || 0)), cH: Math.round((sc.topC || 0) * (sc.topN || 0)), bands: B10.map(b => [b[0], r3(b[1]), b[2]]), picks }; }
// the running record over all graded days + where it stands against the bar
export function recordOf(days) { const o = { days: 0, legs: 0, eM: 0, eC: 0, topN: 0, mH: 0, cH: 0, better: 0, worse: 0, same: 0 }, B10 = Array.from({ length: 10 }, () => [0, 0, 0]);
  for (const d of Object.values(days || {})) { if (!d.n) continue; o.days++; o.legs += d.n; o.eM += d.eM; o.eC += d.eC; for (let i = 0; i < 10; i++) for (let j = 0; j < 3; j++) B10[i][j] += (d.bands[i] || [0, 0, 0])[j]; if (d.topN) { o.topN += d.topN; o.mH += d.mH; o.cH += d.cH; if (d.mH > d.cH) o.better++; else if (d.mH < d.cH) o.worse++; else o.same++; } }
  const rec = { days: o.days, legs: o.legs, err: o.legs ? r3(o.eM / o.legs) : null, errCount: o.legs ? r3(o.eC / o.legs) : null, bestLegs: o.topN, best: o.topN ? r3(o.mH / o.topN) : null, bestCount: o.topN ? r3(o.cH / o.topN) : null, bestHit: o.mH, bestCountHit: o.cH, daysBetter: o.better, daysWorse: o.worse, daysSame: o.same,
    bands: B10.map((b, i) => (b[0] ? { band: i * 10 + '-' + (i * 10 + 10) + '%', n: b[0], said: r3(b[1] / b[0]), hit: r3(b[2] / b[0]) } : null)).filter(Boolean) };
  const pc = v => (v * 100).toFixed(1) + '%', enough = rec.days >= BAR.days && rec.bestLegs >= BAR.legs, ahead = enough && rec.best - rec.bestCount >= BAR.lead && rec.err < rec.errCount;
  rec.stage = { state: !rec.days ? 'waiting' : !enough ? 'early' : ahead ? 'passed' : 'behind', bar: BAR,
    words: !rec.days ? 'No new game day graded yet. The first one comes after the first games it saw before they started.'
      : `${rec.days} new game day${rec.days > 1 ? 's' : ''}: the model's best 20 a day hit ${rec.bestLegs ? pc(rec.best) : 'n/a'} (${rec.bestHit} of ${rec.bestLegs}), counting his last 10 games ${rec.bestLegs ? pc(rec.bestCount) : 'n/a'} (${rec.bestCountHit} of ${rec.bestLegs}). ` + (!enough ? `Too early to say: the bar is ${BAR.days} game days.` : ahead ? 'NEW-DAYS TEST PASSED: better than counting on games it never saw. Hit rate only: no price has been beaten.' : 'Not ahead of the counting rule by the 3 points the bar asks for.') };
  return rec; }
// one full pass with everything handed in (so the selftest can run it on made-up files)
export function step({ B, H, ledger, now = Date.now(), today = nyDate(now) }) { const games = Object.entries(B.games).map(([id, g]) => ({ id, ...g })).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : a.id < b.id ? -1 : 1));
  const { rows, book } = L.buildRows(games), model = L.fit(rows), led = ledger && ledger.open ? ledger : { started: today, bar: BAR, open: {}, days: {} };
  // 1. this week: every game on the cards that has not started -> chances; the ledger keeps the LAST look before the start
  const out = { games: [], players: {}, top: [] };
  for (const G of (H && H.games) || []) { if (G.started || !(Date.parse(G.time) > now) || B.games[G.id]) continue; const legs = legsForGame(model, book, H.season, G); if (!legs.length) continue;
    led.open[G.id] = { day: G.day, time: G.time, at: new Date(now).toISOString(), legs }; out.games.push({ id: G.id, short: G.short, time: G.time, day: G.day, legs: legs.length });
    for (const l of legs) { const o = (out.players[l[0]] = out.players[l[0]] || { role: l[9], x: {} }); o.x[l[4]] = l[10]; o[l[4] + l[5]] = [l[6], Math.round(l[7] * 10)]; out.top.push({ name: l[1], tm: l[2], opp: l[3], g: G.short, k: l[4], t: l[5], p: l[6], c: Math.round(l[7] * 10) }); } }
  out.top.sort((a, b) => b.p - a.p); out.top = out.top.slice(0, TOP);
  // 2. grade: a day is graded once every saved game of that day is in the box-score file (or 4 days later with what is there)
  const byDay = new Map(); for (const [gid, o] of Object.entries(led.open)) { if (!byDay.has(o.day)) byDay.set(o.day, []); byDay.get(o.day).push([gid, o]); }
  let graded = 0; for (const [day, opens] of byDay) { const allIn = opens.every(([gid]) => B.games[gid]), old = (Date.parse(today) - Date.parse(day)) / 864e5 >= GIVE_UP_DAYS; if (!(day < today) || (!allIn && !old)) continue;
    const d = gradeDay(day, opens, B); if (d.n) { led.days[day] = { ...d, games: opens.filter(([gid]) => B.games[gid]).length }; graded++; } for (const [gid] of opens) delete led.open[gid]; }
  const keep = Object.keys(led.days).sort(); for (const d of keep.slice(0, -3)) delete led.days[d].picks; // picks only for the newest days (small file)
  const record = recordOf(led.days), lastDay = keep[keep.length - 1] || null;
  return { model, rows: rows.length, games: games.length, out, ledger: led, record, graded, last: lastDay ? { day: lastDay, ...led.days[lastDay] } : null }; }
if (process.argv[1] && process.argv[1].endsWith('nfl_prob.mjs')) { const t0 = Date.now(), B = readBox(), H = readJSON('data/sports/nfl_h2h.json', null), T = readJSON('data/sports/nfl_prob_test.json', null);
  if (!Object.keys(B.games).length) { console.log('nfl prob: no box scores on file, nothing done'); process.exit(0); }
  const R = step({ B, H, ledger: readJSON('data/sports/nfl_prob_ledger.json', null) });
  R.ledger.updated = new Date().toISOString(); fs.writeFileSync(path.join(ROOT, 'data/sports/nfl_prob_ledger.json'), JSON.stringify(R.ledger) + '\n'); // one line: many small rows
  writeJSON('data/sports/nfl_prob.json', { updated: new Date().toISOString(), season: (H && H.season) || null, week: (H && H.weekName) || null, mode: 'shadow',
    note: 'NFL player chances from a model that learns from every finished game on file. Shadow mode: chances and an honest record, no pick, no bet, no price.',
    learned: { games: R.games, playerGames: R.rows, byJob: R.model.n }, targets: L.LINES,
    test: T ? { passed: !!T.passed, ran: (T.updated || '').slice(0, 10), from: T.testFrom, to: T.testTo, days: T.testDays, legs: T.legs, best: T.best, bestCount: T.bestCount, bestLegs: T.bestLegs, err: T.err, errCount10: T.errCount10, errCount16: T.errCount16, blocks: (T.blocks || []).map(b => [b.from, b.to, b.best, b.bestCount]), rule: T.rule, bands: T.bands, bestMix: T.bestMix } : null,
    record: R.record, last: R.last, games: R.out.games, top: R.out.top, players: R.out.players });
  console.log(`nfl prob: learned ${R.rows} player-games (${R.games} games), ${R.out.games.length} games waiting, ${Object.keys(R.out.players).length} players, ${R.graded} day(s) graded now, record ${R.record.days} days · ${((Date.now() - t0) / 1000).toFixed(0)} s`); }
