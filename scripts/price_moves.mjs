// KALSHI PRICE MOVES (v12.64, Dec 17; targets T2 / T7). Runs by itself in the sports robot, right after the model tickets
// (scripts/prob_tickets.mjs) and before the price study.
// Why: the price study showed Kalshi's price just before tip-off is fair and beats our model. But the robot sees prices all day, about
// every 2 hours. Two money questions were still open (fable_targets T2 / T7 ideas):
//   1) Is the same safe leg CHEAPER in the morning or close to the game? (When should Salim place a combo?)
//   2) Is the EARLY price weaker than the late one, and does our model (or the move itself) tell where the price will end up?
//      Only a signal the price does not already know can win; an early price is the one place where it may not know yet.
// Every run: (a) add this run's prices to today's day file (first price of the day + last price before each player's own tip-off, each
// with the model's chance at that moment): data/sports/price_moves/DATE.json.gz; (b) rebuild the study from every day file, graded from
// the box-score results the ticket robot saves (data/sports/prob_prices/DATE.json.gz) -> data/sports/price_moves.json.
// Four FROZEN paper tests (price_moves_lib.mjs TESTS). Dec 13-17 were rebuilt from the saved history (research/nba_prob/
// price_moves_backfill.mjs) and looked at when this was built, so a test is PROVEN only on days from Dec 18: 300+ bets on 10+ days,
// profit in both halves, ahead of the other side of the same lines, luck check t >= 2 by player-day. Paper only, nothing else changes.
// Run: node scripts/price_moves.mjs   (app: Sports > NBA > Kalshi safest combos > "Buy early or late?")
import fs from 'node:fs'; import zlib from 'node:zlib';
import { readJSON, ROOT } from './lib.mjs';
import { recal, chance, kOf } from './prob_model.mjs';
import { addSnapshot, buildMoves, STATS, todayOpen, moveRecord } from './price_moves_lib.mjs';
const TODAY = process.env.MOVES_TODAY || ROOT + '/data/sports/price_today.json';
const DIR = process.env.MOVES_DIR || ROOT + '/data/sports/price_moves', OUT = process.env.MOVES_OUT || ROOT + '/data/sports/price_moves.json', RES = process.env.PRICE_DIR || ROOT + '/data/sports/prob_prices';
export const nk = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\b(jr|sr|ii|iii|iv)\b/g, '').replace(/[^a-z]/g, '');
const gz = f => JSON.parse(zlib.gunzipSync(fs.readFileSync(f)));
// One run's files -> one snapshot in the day object. KP = kalshi_props.json, P = prob.json, PL = prob_ledger.json days[date] (the model's
// numbers for that slate). Names follow prob.json (the same names the results use). Returns lines used.
export function snapshot(day, KP, P, PL) { if (!KP || !P || KP.date !== day.date || P.date !== day.date) return 0;
  const tips = {}, canon = new Map(); for (const g of P.games || []) for (const s of g.teams || []) for (const pl of s.players || []) { canon.set(nk(pl.name), pl.name); if (g.time) tips[pl.name] = g.time; }
  const props = {}; for (const [name, st] of Object.entries(KP.props || {})) { const c = canon.get(nk(name)); if (c) props[c] = st; }
  const mu = PL && PL.players ? new Map(PL.players.map(x => [x.p, x.mu])) : null;
  const dvOf = PL && PL.players ? new Map(PL.players.map(x => [x.p, x.dv])) : null;
  const model = (p, k, line) => { try { const m = mu && mu.get(p), dv = dvOf && dvOf.get(p); return m && m[k] != null && PL.k && PL.k[k] ? recal(PL.cal && PL.cal[k], chance(m[k], kOf(PL.k[k], m[k], dv && dv[k]), line)) : null; } catch (e) { return null; } };
  return addSnapshot(day, KP.updated, props, tips, model); }
export const loadDay = (dir, date) => { try { return gz(`${dir}/${date}.json.gz`); } catch (e) { return { date, snaps: 0, tips: {}, lines: {} }; } };
export const saveDay = (dir, day) => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(`${dir}/${day.date}.json.gz`, zlib.gzipSync(JSON.stringify({ ...day, cols: ['open', 'close', 'runs that saw the line'], point: ['hours before his tip-off', 'YES ask', 'YES bid', 'model chance at that moment'] }))); };
// results: player|stat -> what he got (null = did not play), from the graded price files of the ticket robot
export function resultsFrom(dir) { const by = new Map(); for (const f of (fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter(x => /^\d{4}-\d\d-\d\d\.json\.gz$/.test(x))) { try { const j = gz(`${dir}/${f}`), d = j.date || f.slice(0, 10), m = new Map(); for (const r of j.legs || []) m.set(r[0] + '|' + r[1], r[6] ?? null); by.set(d, m); } catch (e) { console.log('price moves: unreadable', f, e.message); } }
  return (date, player, stat) => { const m = by.get(date); if (!m) return undefined; const k = player + '|' + stat; return m.has(k) ? m.get(k) : undefined; }; }
export function study(dir = DIR, res = RES) { const days = []; for (const f of (fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter(x => /^\d{4}-\d\d-\d\d\.json\.gz$/.test(x)).sort()) { try { days.push(gz(`${dir}/${f}`)); } catch (e) { console.log('price moves: unreadable', f, e.message); } }
  return buildMoves(days, resultsFrom(res)); }

if (import.meta.url === `file://${process.argv[1]}`) {
  // (a) this run's prices
  const KP = readJSON('data/sports/kalshi_props.json', null), P = readJSON('data/sports/prob.json', null);
  if (KP && KP.date && P && P.date === KP.date && Date.now() - Date.parse(KP.updated) < 3 * 3600e3) { const day = loadDay(DIR, KP.date);
    if (day.last && KP.updated <= day.last) console.log('price moves: prices not newer than the last saved run, nothing added');
    else { const PL = (readJSON('data/sports/prob_ledger.json', { days: {} }).days || {})[KP.date] || null, n = snapshot(day, KP, P, PL); if (n) { saveDay(DIR, day); console.log('price moves: saved run', day.snaps, 'for', KP.date, '|', n, 'lines before tip-off,', Object.keys(day.lines).length, 'lines today'); } else console.log('price moves: every game has started, nothing added'); } }
  else console.log('price moves: no fresh Kalshi prices for today, nothing added');
  // (b) the study
  const S = study();
  fs.writeFileSync(OUT, JSON.stringify({ updated: new Date().toISOString(), mode: 'paper', src: 'Kalshi NBA player lines: the first price the robot saw each day and the last one before each player\'s game, graded from the box scores', stats: STATS, ...S,
    note: `Early = first price of the day, ${S.rule.openMinH}+ hours before his game. Late = last price inside the final ${S.rule.closeMaxH} hours. "Back" = what $1 brought back on average after Kalshi's fee. A player who did not play is a void. The four tests have fixed rules; days before ${S.freshFrom} were seen when the rules were written and cannot prove anything.` }));
  // (c) v13.35: today's first price vs the last one per line, for the player pages (display only; the app shows it under Kalshi's price)
  try { const d = (KP && KP.date) || (P && P.date) || null, T = d ? todayOpen(loadDay(DIR, d)) : { date: null, first: null, last: null, lines: 0, moved: 0, players: {} };
    fs.writeFileSync(TODAY, JSON.stringify({ updated: new Date().toISOString(), ...T, record: moveRecord(S),
      note: 'Per line: Kalshi\'s price (middle of bid and ask) at the robot\'s first look today and at its last look before his game, and the change in cents. Rows: [line, first, last, change, hours before tip-off at the first look, at the last look, 1 = rough first price (10c+ between bid and ask)]. record = what a 5+ point move has meant so far in the paper study (price_moves.json). Display only.' }) + '\n');
    console.log('price moves: today file', T.date, '|', T.lines, 'lines with two looks,', T.moved, 'moved 5c or more'); } catch (e) { console.log('price moves: today file failed', e.message); }
  console.log('price moves:', S.days, 'days,', S.both, 'lines with an early and a late price | error early', S.drift.errOpen, 'late', S.drift.errClose, '| safe legs cheaper:', S.safeCheaper, S.safeDiff, '| tests', S.tests.map(t => `${t.id} ${t.all.n} bets back ${t.all.roi == null ? '-' : (1 + t.all.roi).toFixed(3)} (fresh ${t.fresh.n}) ${t.status}`).join(', ')); }
