// KALSHI SAFEST COMBOS (v12.44, Dec 15, Salim's request): big YES / NO combos for Kalshi's combo builder, made by the robot, no hand picks.
// For each pair of tonight's games (4 teams): every player, every line Kalshi lists (points, rebounds, assists, PRA), and two kinds of legs:
//   YES = a LOW target he almost always reaches.   NO = a HIGH target he almost never reaches.
// A leg is used only when ALL of these agree:
//   - the player model (data/sports/prob.json) gives the leg 90% or more (YES: chance to reach; NO: chance NOT to reach),
//   - his own games this season agree (YES: reached in 90%+ of games and 9+ of the last 10; NO: reached in 10% or fewer and at most 1 of the last 10),
//   - he is not on the injury report and not just back from missed games; YES legs need 22+ expected minutes,
//   - Kalshi's price does not disagree by 10+ points (when the price is much lower than the model, the price was right more often),
//   - v12.45: the SPORTSBOOK agrees (scripts/book_props.mjs: DraftKings' over/under line and which side its odds lean to). The model's curve
//     is slid to match the book at the book's line; a leg the book then gives under 90% is left out, and the leg's chance is the LOWER of
//     model and book. A player with no book line is judged by the other three checks.
// v12.52 (Salim): NO weaker legs. Only normal legs (90%+ and his own games agree) go into a combo; if a pair has fewer than 25 of them the
// combo is shorter and says so. Far lines Kalshi prices at 2c / 99c are used too (the safest legs), with the tested distance table.
// One YES and one NO per stat per player at most, 6 legs a player at most. v12.47 (Salim): three sizes per pair, 25 / 37 / 50 legs, never
// fewer than 25 when the games allow it: normal legs are 90%+; when those run out, weaker 85%+ legs fill the bigger sizes (marked, and counted on the combo).
// The pair is CHECKED on every sports-robot run (about every 2 hours) until its first game starts, and only changed when something changed
// (v12.48): legs that still pass stay; a leg that stops passing comes out with the reason; new legs go on the end. The last version
// before the tip is graded.
// HONEST: no leg is 100%. On the first two priced days, legs the model gave 95%+ hit 98% (225 legs), 90-95% legs hit 91%. So an 8-leg
// combo should win roughly 4 times in 5, a 36-leg combo roughly 1 time in 4 or less. The file says that number on every combo.
// PAPER ONLY, self-grading: combos freeze when the pair's first game starts; after the games the robot grades every leg from the box
// scores (a player who did not play = void leg) and keeps a running record per size in data/sports/kalshi_combo_ledger.json.
// Output: data/sports/kalshi_combo.json (app: Sports > NBA > "Kalshi safest combos"). Run: node scripts/kalshi_combo.mjs
import fs from 'node:fs';
import { pickLegs, buildCombos, gradeCombo, SIZES, updatePool, orderPool, legKey, teamFlags } from './kalshi_combo_lib.mjs';
const rd = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const P = rd('data/sports/prob.json', null), K = rd('data/sports/kalshi_props.json', null), PG = rd('data/sports/player_pages.json', null), TR = rd('data/sports/tracker/games.json', { done: [], rows: [] }), BKP = rd('data/sports/book_props.json', null);
const BOOK = BKP && P && BKP.date === P.date ? BKP.players || {} : {};
// v12.52: Kalshi's far lines (2c or less / 99c or more, saved separately by value.mjs) join the normal ones, marked with a 4th value
if (K && K.far) for (const n in K.far) for (const k in K.far[n]) { const have = new Set(((K.props[n] || {})[k] || []).map(x => x[0])); for (const x of K.far[n][k]) if (!have.has(x[0])) (((K.props[n] ||= {})[k]) ||= []).push([x[0], x[1], x[2], 1]); K.props[n][k].sort((a, b) => a[0] - b[0]); }
const OUT = 'data/sports/kalshi_combo.json', LED = 'data/sports/kalshi_combo_ledger.json';
const prev = rd(OUT, null), L = rd(LED, { days: {}, record: null });
// Past-season test of this exact rule (research/nba_prob/combo_test.mjs, re-run every night by the Learning robot): how often ALL legs really
// hit on nights the model had never seen. Carried into the app file so the screen shows the tested number next to tonight's combos.
const PT = rd('data/sports/kalshi_combo_test.json', null);
const past = PT && Array.isArray(PT.sizes) && PT.sizes[0] && PT.sizes[0].combos >= 100 ? { updated: PT.updated, from: PT.from, to: PT.to, days: PT.days, legHit: PT.legs && PT.legs.all ? PT.legs.all.hit : null, legN: PT.legs && PT.legs.all ? PT.legs.all.n : null,
  sizes: PT.sizes.map(r => ({ id: r.id, name: r.name, combos: r.combos, legsAvg: r.legsAvg, win: r.win, said: r.said, logWin: r.log ? r.log.win : null, maxLegCost: r.maxLegCost })),
  // v12.59: the same test for the "All games tonight" combo (the N surest legs of a whole night with 3+ games)
  day: PT.day && Array.isArray(PT.day.sizes) ? { nights: PT.day.nights, poolAvg: PT.day.poolAvg, sizes: PT.day.sizes.filter(r => r.nights >= 30).map(r => ({ n: r.n, nights: r.nights, win: r.win, said: r.said, legHit: r.legHit, oneMiss: r.oneMiss, logWin: r.log ? r.log.win : null, maxLegCost: r.maxLegCost })) } : null } : null;
// 1) grade every saved day whose games are all finished
const done = new Set(TR.done || []), byGame = new Map(); for (const r of TR.rows || []) { if (!byGame.has(r.g)) byGame.set(r.g, new Map()); byGame.get(r.g).set(r.p, r); }
if (prev && prev.groups && prev.date && !L.days[prev.date]) L.days[prev.date] = { groups: prev.groups };
for (const d of Object.keys(L.days)) for (const g of L.days[d].groups) { if (g.graded || !g.frozen || !g.games.every(x => done.has(x.id))) continue;
  for (const c of g.combos) Object.assign(c, gradeCombo(c, byGame)); g.graded = 1; }
for (const d of Object.keys(L.days)) L.days[d].groups = L.days[d].groups.filter(g => g.frozen); // a pair that never froze was never a real ticket
const RS = [...SIZES, { id: 'best', name: 'All normal legs' }];
// v12.59: the "All games tonight" combo keeps its own record (recD), apart from the pairs of games: a whole night and one pair are different bets
const blank = () => Object.fromEntries(RS.map(s => [s.id, { name: s.name, combos: 0, won: 0, lost: 0, legs: 0, legsHit: 0, said: 0, pnl: 0 }]));
const rec = blank(), recD = blank(), side = { yes: [0, 0], no: [0, 0] };
for (const d of Object.keys(L.days)) for (const g of L.days[d].groups) if (g.graded) for (const c of g.combos) { const r = (g.day ? recD : rec)[c.size]; if (!r || c.result === 'void') continue; r.combos++; r.won += c.result === 'won' ? 1 : 0; r.lost += c.result === 'lost' ? 1 : 0; r.said += c.said; r.pnl = +(r.pnl + (c.pnl || 0)).toFixed(2);
  for (const l of c.legs) if (l.hit != null) { r.legs++; r.legsHit += l.hit; if (!g.day && c === g.combos.reduce((a, b) => (b.legs.length > a.legs.length ? b : a))) { side[l.side][0]++; side[l.side][1] += l.hit; } } }
L.record = { sizes: Object.values(rec).map((r, i) => ({ id: RS[i].id, ...r, said: r.combos ? +(r.said / r.combos).toFixed(3) : null })), day: Object.values(recD).map((r, i) => ({ id: RS[i].id, ...r, said: r.combos ? +(r.said / r.combos).toFixed(3) : null })), yes: { legs: side.yes[0], hit: side.yes[1] }, no: { legs: side.no[0], hit: side.no[1] }, days: Object.keys(L.days).filter(d => L.days[d].groups.some(g => g.graded)).length };
const ds = Object.keys(L.days).sort(); while (ds.length > 60) delete L.days[ds.shift()];
// 2) build tonight's combos
let out = prev;
if (P && K && PG && P.date === K.date && (P.games || []).length) { const now = Date.now(), games = [...P.games].sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
  const old = prev && prev.date === P.date ? prev.groups : []; const groups = [];
  // pairs of games by start time (a single game left over stands alone); a pair already frozen is kept as it was
  // v12.47: a pair keeps updating with every run (fresh prices, injuries, sportsbook lines) until its first game starts; then it is final
  for (const g of old) if (!g.frozen && Date.parse(g.first) <= now) { g.frozen = 1; g.frozenAt = prev.updated; }
  const frozenIds = new Set(old.filter(g => g.frozen && !g.day).flatMap(g => g.games.map(x => x.id))); for (const g of old) if (g.frozen) groups.push(g);
  const open = games.filter(g => !frozenIds.has(g.id) && Date.parse(g.time) > now);
  // TEAM FLAGS (v12.53, Salim: "if a team feels shaky, ignore it or take only the players you are sure about"): second night in a row,
  // a 10+ point spread (starters can sit), 2+ usual players out. A leg from a short-handed or blowout-risk team must be 95%+ or it is
  // left out. Past season: sure legs from steady teams hit 94.5%, from shaky teams 93.4%; with this bar legs hit 94.6% (was 94.0%).
  { const yday = new Date(Date.parse(P.date + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10);
    for (const g of games) for (const t of g.teams || []) { const b2b = (t.players || []).some(q => { const G = PG.players[q.name] && PG.players[q.name].g; return G && G.length && G[G.length - 1][0] === yday; });
      const tf = teamFlags({ b2b, spread: g.odds && g.odds.spread, out: (t.missing || []).length }); for (const q of t.players || []) q.tf = tf; t.tf = tf; } }
  // v12.48 (Salim: "not rebuilt, just updated if anything changes"): a pair that already has a combo keeps it. Legs that still pass stay in
  // place; a leg comes out only when it no longer passes (the reason is saved), and a new leg is only added at the end.
  const sn = { pts: 'points', reb: 'rebounds', ast: 'assists', tpm: 'threes', pra: 'PRA' }, brief = l => ({ p: l.p, tm: l.tm, side: l.side, line: l.line, k: l.k, text: `${l.p}: ${l.side === 'yes' ? 'YES' : 'NO'} ${l.line}+ ${sn[l.k]}` });
  const whyOut = (l, pair) => { const g = pair.find(x => x.id === l.g), q = g && g.teams.flatMap(t => t.players || []).find(x => x.name === l.p); if (!q) return 'not expected to play';
    if (q.status) return 'now on the injury report (' + q.status + ')'; if (q.back) return 'just back from missed games'; const kl = K.props[l.p] && K.props[l.p][l.k]; if (!kl || !kl.some(x => x[0] === l.line)) return 'Kalshi no longer lists this line';
    return 'no longer passes (his chance or the price moved)'; };
  const make = (pair, day) => { const picks = pair.flatMap(g => pickLegs(g, K.props, PG.players, BOOK)), key = pair.map(g => g.id).join('+');
    const first = Math.min(...pair.map(g => Date.parse(g.time))), was = old.find(g => !g.frozen && !!g.day === !!day && (day || g.games.map(x => x.id).join('+') === key) && Array.isArray(g.legs) && g.legs.length); // an empty pair (Kalshi had no lines yet) starts fresh, with no change note
    let pool, changes = was ? was.changes || [] : [], built = was ? was.built : new Date().toISOString();
    if (was) { const u = updatePool(was.legs, pair.flatMap(g => pickLegs(g, K.props, PG.players, BOOK, true)), picks); pool = u.pool;
      if (u.out.length || u.add.length) changes = [{ at: new Date().toISOString(), out: u.out.map(l => ({ ...brief(l), why: whyOut(l, pair) })), in: u.add.map(brief) }, ...changes].slice(0, 8); }
    else pool = orderPool(picks);
    const shaky = pair.flatMap(g => (g.teams || []).filter(t => (t.tf || []).some(f => f === 'short' || f === 'blowout')).map(t => ({ tm: t.abbr, why: t.tf.filter(f => f !== 'b2b') })));
    return { ...(day ? { day: 1 } : {}), games: pair.map(g => ({ id: g.id, name: g.name, time: g.time })), first: new Date(first).toISOString(), frozen: 0, built, checked: new Date().toISOString(), pool: pool.length, legs: pool, changes, shaky, combos: buildCombos(pool, true, true) }; };
  for (let i = 0; i < open.length; i += 2) groups.push(make(open.slice(i, i + 2), false));
  // ALL GAMES TODAY (v12.53): two games rarely hold 25 sure legs, a full night does. One combo from every game that has not started,
  // the 25 / 37 / 50 surest legs of the whole night. Final when the first of those games starts. One per day.
  { const dayOpen = games.filter(g => Date.parse(g.time) > now); if (!old.some(g => g.day && g.frozen) && dayOpen.length > 2) groups.push(make(dayOpen, true)); }
  groups.sort((a, b) => (b.day ? 1 : 0) - (a.day ? 1 : 0) || Date.parse(a.first) - Date.parse(b.first));
  out = { updated: new Date().toISOString(), date: P.date, mode: 'paper', priceAt: K.updated, book: BKP && BKP.date === P.date ? { src: BKP.src, players: BKP.count, at: BKP.updated } : null, groups, record: L.record, past,
    note: 'Safest YES / NO legs for Kalshi combos, built by the robot from the player model, each player\'s own games and Kalshi\'s price. No leg is 100%: the chance that ALL legs hit is written on every combo. Paper only, graded every day.' };
  L.days[P.date] = { groups: groups.filter(g => g.frozen) }; if (!L.days[P.date].groups.length) delete L.days[P.date];
} else if (out) { out.record = L.record; out.past = past; }
if (out) fs.writeFileSync(OUT, JSON.stringify(out)); fs.writeFileSync(LED, JSON.stringify(L));
console.log('kalshi combos:', out ? out.date + ' ' + out.groups.map(g => g.games.map(x => x.name.replace(/ at /, ' @ ')).join(' + ') + ' -> ' + g.combos.map(c => c.legs.length + ' legs ' + Math.round(c.said * 100) + '%').join(', ') + (g.frozen ? ' (frozen)' : '')).join(' | ') : 'no data', '| record', JSON.stringify(L.record.sizes.map(r => [r.id, r.won, r.combos])));
