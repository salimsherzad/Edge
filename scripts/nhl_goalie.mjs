// NHL GOALIE SAVES, the robot step (v13.41, Dec 27, Fable builder, targets T0 "other leagues" + T1). Runs in the sports robot right
// after the NHL player chances (it needs the NHL head-to-head file for tonight's games and the box-score files that step tops up).
// Every run: (1) learn the model from EVERY finished game on file (scripts/nhl_goalie_lib.mjs, under 1 s), (2) say the chance of
// 20+ / 23+ / 25+ / 27+ / 30+ saves for every goalie on tonight's cards IF he starts -> data/sports/nhl_goalie.json, (3) keep the last
// look BEFORE each game starts in data/sports/nhl_goalie_ledger.json, and (4) once the box scores are in, grade that day: only the goalie
// who really started counts (the other one is left out); the model's best 10 chances next to the best 10 by the counting rule (how
// often he did it in his last 10 starts), same sums as the past test (research/nhl_goalie/test.mjs).
// SHADOW: chances + an honest record only. It picks nothing, bets nothing, and no price is involved.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, readJSON, writeJSON, nyDate } from './lib.mjs';
import { readBox } from './nhl_box.mjs';
import { score } from './nhl_prob_lib.mjs';
import * as L from './nhl_goalie_lib.mjs';
// THE BAR for new days, fixed Dec 27 before the first graded day: 10+ game days, 100+ best picks, best picks 3+ points above the
// counting rule's AND a lower error. Do not change it after seeing results.
export const BAR = { days: 10, legs: 100, lead: 0.03 }, TOP = 10, GIVE_UP_DAYS = 3;
const r3 = v => Math.round(v * 1000) / 1000;
// tonight's legs for one game card (not started): [[goalie id, name, team, opponent, target, model chance, counting rule, tie, 1 = expected / confirmed starter, expected saves]]
export function legsForGame(model, book, season, Gm) { const out = [], ln = Gm.odds ? [Gm.odds.ml == null ? null : Gm.odds.ml, Gm.odds.total == null ? null : Gm.odds.total] : null;
  for (const T of Gm.teams || []) { const O = (Gm.teams || []).find(x => x !== T); if (!O) continue;
    for (const p of T.players || []) { if (p.role !== 'G') continue; if (p.status && /out|reserve|suspend/i.test(p.status)) continue; const h = book.gl.get(String(p.id)); if (!h || h.length < L.MINPRIOR) continue;
      const ctx = L.ctxOf(book, season, String(T.id), String(O.id), !!T.home, Gm.day, ln); ctx.b2b = T.b2b ? 1 : 0; ctx.ob2b = O.b2b ? 1 : 0; // the card knows tonight's back-to-backs even when last night's box score is not in yet
      const row = { d: Gm.day, id: String(p.id), agg: L.aggOf(h), ctx }, x = Math.round(L.expected(model, row) * 10) / 10;
      for (const t of L.LINES) out.push([String(p.id), p.name, T.abbr, O.abbr, t, r3(L.chance(model, row, t)), L.countRule(row, t), r3(L.countTie(row)), p.starter ? 1 : 0, x]); } }
  return out; }
// grade one day's saved legs against the box scores; a goalie who did not start that game is left out (voided)
export function gradeDay(day, opens, B) { const legs = []; let voided = 0;
  for (const [gid, o] of opens) { const g = B.games[gid]; if (!g) continue; const st = new Map(L.startersOf(g).filter(Boolean).map(r => [r[1], r])); for (const l of o.legs) { const r = st.get(l[0]); if (!r) { voided++; continue; } legs.push({ day, name: l[1], tm: l[2], t: l[4], p: l[5], c: l[6], tie: l[7], y: r[3] >= l[4] ? 1 : 0, sv: r[3] }); } }
  const sc = score(legs, TOP), B10 = Array.from({ length: 10 }, () => [0, 0, 0]); for (const l of legs) { const b = B10[Math.min(9, Math.floor(l.p * 10))]; b[0]++; b[1] += l.p; b[2] += l.y; }
  const picks = [...legs].sort((x, y) => y.p - x.p).slice(0, TOP).map(l => [l.name, l.tm, l.t, l.p, l.y, l.sv]);
  return { n: legs.length, voided, eM: r3(sc.errM * legs.length || 0), eC: r3(sc.errC * legs.length || 0), topN: sc.topN || 0, mH: Math.round((sc.topM || 0) * (sc.topN || 0)), cH: Math.round((sc.topC || 0) * (sc.topN || 0)), bands: B10.map(b => [b[0], r3(b[1]), b[2]]), picks }; }
// the running record over all graded days + where it stands against the bar
export function recordOf(days) { const o = { days: 0, legs: 0, eM: 0, eC: 0, topN: 0, mH: 0, cH: 0, better: 0, worse: 0, same: 0 }, B10 = Array.from({ length: 10 }, () => [0, 0, 0]);
  for (const d of Object.values(days || {})) { if (!d.n) continue; o.days++; o.legs += d.n; o.eM += d.eM; o.eC += d.eC; for (let i = 0; i < 10; i++) for (let j = 0; j < 3; j++) B10[i][j] += (d.bands[i] || [0, 0, 0])[j]; if (d.topN) { o.topN += d.topN; o.mH += d.mH; o.cH += d.cH; if (d.mH > d.cH) o.better++; else if (d.mH < d.cH) o.worse++; else o.same++; } }
  const rec = { days: o.days, legs: o.legs, err: o.legs ? r3(o.eM / o.legs) : null, errCount: o.legs ? r3(o.eC / o.legs) : null, bestLegs: o.topN, best: o.topN ? r3(o.mH / o.topN) : null, bestCount: o.topN ? r3(o.cH / o.topN) : null, bestHit: o.mH, bestCountHit: o.cH, daysBetter: o.better, daysWorse: o.worse, daysSame: o.same,
    bands: B10.map((b, i) => (b[0] ? { band: i * 10 + '-' + (i * 10 + 10) + '%', n: b[0], said: r3(b[1] / b[0]), hit: r3(b[2] / b[0]) } : null)).filter(Boolean) };
  const pc = v => (v * 100).toFixed(1) + '%', enough = rec.days >= BAR.days && rec.bestLegs >= BAR.legs, ahead = enough && rec.best - rec.bestCount >= BAR.lead && rec.err < rec.errCount;
  rec.stage = { state: !rec.days ? 'waiting' : !enough ? 'early' : ahead ? 'passed' : 'behind', bar: BAR,
    words: !rec.days ? 'No new day graded yet. The first one comes the morning after the first games it saw before they started.'
      : `${rec.days} new day${rec.days > 1 ? 's' : ''}: the model's best 10 a day hit ${rec.bestLegs ? pc(rec.best) : 'n/a'} (${rec.bestHit} of ${rec.bestLegs}), counting his last 10 starts ${rec.bestLegs ? pc(rec.bestCount) : 'n/a'} (${rec.bestCountHit} of ${rec.bestLegs}). ` + (!enough ? `Too early to say: the bar is ${BAR.days} game days.` : ahead ? 'NEW-DAYS TEST PASSED: better than counting on games it never saw. Hit rate only: no price has been beaten.' : 'Not ahead of the counting rule by the 3 points the bar asks for.') };
  return rec; }
// one full pass with everything handed in (so the selftest can run it on made-up files)
export function step({ B, H, ledger, now = Date.now(), today = nyDate(now) }) { const games = Object.entries(B.games).map(([id, g]) => ({ id, ...g })).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : a.id < b.id ? -1 : 1));
  const { rows, book } = L.buildRows(games), model = L.fit(rows), led = ledger && ledger.open ? ledger : { started: today, bar: BAR, open: {}, days: {} };
  // 1. tonight: every game on the cards that has not started; the ledger keeps the LAST look before the start
  const out = { games: [], goalies: {} };
  for (const Gm of (H && H.games) || []) { if (Gm.started || !(Date.parse(Gm.time) > now)) continue; const legs = legsForGame(model, book, H.season, Gm); if (!legs.length) continue;
    led.open[Gm.id] = { day: Gm.day, time: Gm.time, at: new Date(now).toISOString(), legs }; out.games.push({ id: Gm.id, short: Gm.short, time: Gm.time, day: Gm.day, legs: legs.length });
    for (const l of legs) { const o = out.goalies[l[0]] = out.goalies[l[0]] || { name: l[1], tm: l[2], opp: l[3], g: Gm.short, time: Gm.time, st: l[8], x: l[9], c: {} }; o.c[l[4]] = [l[5], Math.round(l[6] * 10)]; } }
  // 2. grade: a day is graded once every saved game of that day is in the box-score file (or 3 days later with what is there)
  const byDay = new Map(); for (const [gid, o] of Object.entries(led.open)) { if (!byDay.has(o.day)) byDay.set(o.day, []); byDay.get(o.day).push([gid, o]); }
  let graded = 0; for (const [day, opens] of byDay) { const allIn = opens.every(([gid]) => B.games[gid]), old = (Date.parse(today) - Date.parse(day)) / 864e5 >= GIVE_UP_DAYS; if (!(day < today) || (!allIn && !old)) continue;
    const d = gradeDay(day, opens, B); if (d.n) { led.days[day] = { ...d, games: opens.filter(([gid]) => B.games[gid]).length }; graded++; } for (const [gid] of opens) delete led.open[gid]; }
  const keep = Object.keys(led.days).sort(); for (const d of keep.slice(0, -3)) delete led.days[d].picks; // picks only for the newest days (small file)
  const record = recordOf(led.days), lastDay = keep[keep.length - 1] || null;
  return { model, rows: rows.length, games: games.length, out, ledger: led, record, graded, last: lastDay ? { day: lastDay, ...led.days[lastDay] } : null }; }
if (process.argv[1] && process.argv[1].endsWith('nhl_goalie.mjs')) { const t0 = Date.now(), B = readBox(), H = readJSON('data/sports/nhl_h2h.json', null), T = readJSON('data/sports/nhl_goalie_test.json', null);
  if (!Object.keys(B.games).length) { console.log('nhl goalie: no box scores on file, nothing done'); process.exit(0); }
  const R = step({ B, H, ledger: readJSON('data/sports/nhl_goalie_ledger.json', null) });
  R.ledger.updated = new Date().toISOString(); fs.writeFileSync(path.join(ROOT, 'data/sports/nhl_goalie_ledger.json'), JSON.stringify(R.ledger) + '\n');
  writeJSON('data/sports/nhl_goalie.json', { updated: new Date().toISOString(), date: (H && H.date) || nyDate(), mode: 'shadow',
    note: 'NHL goalie saves: the chance of each saves target IF the goalie starts, from a model that learns from every finished game on file. Shadow mode: chances and an honest record, no pick, no bet, no price.',
    learned: { games: R.games, starts: R.rows }, lines: L.LINES,
    test: T ? { passed: !!T.passed, ran: (T.updated || '').slice(0, 10), from: T.testFrom, to: T.testTo, days: T.testDays, starts: T.starts, legs: T.legs, best: T.best, bestCount: T.bestCount, bestLegs: T.bestLegs, err: T.err, errCount10: T.errCount10, errCount40: T.errCount40, savesOff: T.savesOff, blocks: (T.blocks || []).map(b => [b.from, b.to, b.best, b.bestCount]), rule: T.rule, bands: T.bands, firstTry: T.firstTry || null } : null,
    record: R.record, last: R.last, games: R.out.games, goalies: R.out.goalies });
  console.log(`nhl goalie: learned ${R.rows} starts (${R.games} games), ${R.out.games.length} games waiting, ${Object.keys(R.out.goalies).length} goalies, ${R.graded} day(s) graded now, record ${R.record.days} days · ${((Date.now() - t0) / 1000).toFixed(0)} s`); }
