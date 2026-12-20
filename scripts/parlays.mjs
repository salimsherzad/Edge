// PARLAY TRACKER (v10.10, Dec 4, Salim): paper-tracks parlays built from each day's NBA board, NO money.
// Salim stopped betting sports because his big parlays never hit. His method (style "salim"): walk the games in order and fill
// one ticket per tier, never mixing tiers: Safest tickets of ~20-25 legs, Safe tickets of ~17-18, Elevated tickets of ~10-12.
// Goal he set: a way to win at least 1 ticket a day (1 of 5-7). Math: 20 legs at 85% each hit only 0.85^20 = 4% of the time,
// so the tracker also runs SHORTER tickets side by side to find a size and mix that actually wins.
// Legs are graded from data/sports/results.json (the same box-score grades as the board). A DNP leg is removed, like FanDuel.
// Output: data/sports/parlays.json. Run: node scripts/parlays.mjs (safe to run any time; rebuilds every day it can).
import fs from 'fs';
import { readJSON, writeJSON, playerRule } from './lib.mjs';
import { rankChance } from './board_check_lib.mjs';
const BCHK = readJSON('data/sports/board_check.json', null); // switch-over hook (v12.79): the model's chance ranks the 3 legs per game only while board_check.json says on

const results = readJSON('data/sports/results.json', { picks: [] });
const grades = new Map(results.picks.map(p => [p.key, p]));
const boards = [];
try { for (const f of fs.readdirSync('data/sports/history').filter(f => /^NBA-\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort()) boards.push(readJSON('data/sports/history/' + f, null)); } catch { }
const cur = readJSON('data/sports/NBA.json', null); if (cur && cur.date && !boards.some(b => b && b.date === cur.date)) boards.push(cur);

const TIERS = { solid: 'Safest', safe: 'Safe', elevated: 'Elevated' };
const SIZE = { solid: 20, safe: 17, elevated: 11 }; // Salim's ticket sizes
// GAME ORDER (Dec 7, Salim: "the first leg should be from the first game, then move on like that, so I don't go up and down"):
// every ticket lists its legs game by game, earliest tip-off first (board order breaks ties), same game's legs together.
function inGameOrder(b, legs) { const ord = new Map((b.games || []).map((g, i) => [g.short, [Date.parse(g.start) || 0, i]]));
  const k = l => ord.get(l.game) || [Infinity, 99]; return legs.map((l, i) => [l, i]).sort(([x, i], [y, j]) => k(x)[0] - k(y)[0] || k(x)[1] - k(y)[1] || i - j).map(([l]) => l); }
const legOf = (b, g, kind, p) => ({ key: b.date + '|' + g.id + '|' + p.player + '|' + p.target, player: p.player, target: p.target, game: g.short, kind, prob: p.hit_prob || null, ...(p.due ? { due: p.due } : {}) });

// Salim's way: games in board order, one tier at a time, close a ticket once it has SIZE legs (finishing the game it's on).
function salimTickets(b, kind) { const out = []; let cur = [];
  for (const g of b.games || []) { for (const p of g[kind] || []) cur.push(legOf(b, g, kind, p)); if (cur.length >= SIZE[kind]) { out.push(cur); cur = []; } }
  if (cur.length) { if (cur.length < Math.ceil(SIZE[kind] / 2) && out.length) out[out.length - 1].push(...cur); else out.push(cur); }
  return out.map((legs, i) => ({ style: 'salim', name: `Salim-style ${TIERS[kind]} #${i + 1}`, tier: TIERS[kind], legs })); }
// Shorter experiments: the strongest legs by chance, spread over different games.
function best(b, kinds, n, name) { const all = []; for (const g of b.games || []) for (const k of kinds) for (const p of g[k] || []) all.push(legOf(b, g, k, p));
  all.sort((x, y) => (y.prob || 0) - (x.prob || 0)); const legs = [], used = new Map();
  for (const l of all) { if (legs.length >= n) break; if ((used.get(l.game) || 0) >= Math.ceil(n / Math.max(1, (b.games || []).length)) + 1) continue; if (legs.some(x => x.player === l.player)) continue; legs.push(l); used.set(l.game, (used.get(l.game) || 0) + 1); }
  return legs.length >= Math.min(n, 2) ? [{ style: name.split(' ')[0].toLowerCase() + n, name, tier: kinds.map(k => TIERS[k]).join('+'), legs: inGameOrder(b, legs) }] : []; }
function perGame(b) { return (b.games || []).map(g => ({ g, legs: [...(g.solid || [])].sort((x, y) => rankChance(y, BCHK) - rankChance(x, BCHK)).slice(0, 3).map(p => legOf(b, g, 'solid', p)) }))
  .filter(x => x.legs.length >= 2).map(x => ({ style: 'game3', name: `Same-game 3 Safest (${x.g.short})`, tier: 'Safest', legs: x.legs })); }

// TIER TICKETS (Dec 7, Salim): 3 Safest, 3 Safe and 3 Elevated tickets a day, never mixing tiers. A = his full size
// (Safest 20, Safe 17, Elevated 11, or every leg the board has), B = mid, C = short. Strongest legs first (one per player
// while possible), then listed in game order.
const TIER_SIZES = { solid: [8, 7, 6], safe: [10, 9, 7], elevated: [15, 12, 10] }; // Safest 6-8 (Salim Dec 6: 'safest around 7-8'), // Safe 7-10 legs, Elevated 10-15 legs (Salim, Dec 7)
// Ranked the Best-tickets way (Dec 7, Salim: "3 categories made from the best tickets"): due-up players first, then the biggest
// cushion (line as a share of his season average: the parlay lab's strongest signal), then the box-score chance.
const FACTS_T = readJSON('data/sports/facts/NBA.json', { games: [] }); const FP_T = new Map(); for (const g of FACTS_T.games || []) for (const p of g.players || []) FP_T.set(p.player, p);
function cushion(b, l) { if (b.date !== FACTS_T.date) return 1; const m = String(l.target).match(/^(\d+(?:\.\d+)?)\+\s*(.+)$/), F = FP_T.get(l.player); if (!m || !F) return 1;
  const ln = (F.lines || []).find(x => x.stat === m[2].trim()), sa = ln && ((ln.season && ln.season.avg) || ln.avg10); return sa ? +m[1] / sa : 1; }
function steadyT(b, l) { if (b.date !== FACTS_T.date) return null; const m = String(l.target).match(/^(\d+(?:\.\d+)?)\+\s*(.+)$/), F = FP_T.get(l.player); if (!m || !F) return null;
  const ln = (F.lines || []).find(x => x.stat === m[2].trim()), v = ln && ln.vals10; if (!v || !v.length) return null; const mean = v.reduce((s, x) => s + x, 0) / v.length;
  return { r10: v.filter(x => x >= +m[1]).length / v.length, cv: mean ? Math.sqrt(v.reduce((s, x) => s + (x - mean) ** 2, 0) / v.length) / mean : 1 }; }
// SURE PLAYERS ONLY (Salim, Dec 7: "one ticket shouldn't include players like Tyler Herro unless you're 100% sure"): a ticket leg
// needs a steady player on that stat (swing sd/mean <= 35%) or 9/10+ at the line; players on Salim's unpredictable list
// (banned.json noElevate) only as a near-lock: 10/10 at the line and set at or under ~65% of his season average.
const BANNED_T = readJSON('data/sports/banned.json', { players: [] }); const SHAKY = new Set((BANNED_T.players || []).filter(x => x.noElevate).map(x => x.player.toLowerCase()));
// UNRELIABLE LATELY (v11.40, Salim Dec 8: "keep the bad players off"): 3+ graded picks in the last 7 days and under 60% hit = treated
// like the unpredictable list (near-locks only). MINUTES (Dec 7 review: 32+ min players hit 23/26, under 32 min 11/17): ticket legs need
// 30+ min a night (last 5), Safe/Elevated legs 32+.
const UNREL = (() => { const cut = Date.now() - 7 * 864e5, m = {}; for (const p of results.picks) { if ((p.result !== 'hit' && p.result !== 'miss') || Date.parse(p.date) < cut) continue; const s = (m[p.player.toLowerCase()] ||= { h: 0, n: 0 }); s.n++; if (p.result === 'hit') s.h++; }
  return new Set(Object.entries(m).filter(([, s]) => s.n >= 3 && s.h / s.n < 0.6).map(([k]) => k)); })();
const minsOf = l => { const F = FP_T.get(l.player); return F ? F.min5 || 0 : null; };
function sure(b, l) { const c = steadyT(b, l); if (!c) return b.date !== FACTS_T.date; // past days: no facts to check, keep as built
  if (b.date >= NEW_TIERS_FROM) { const G = (FACTS_T.games || []).find(g => (g.players || []).some(p => p.player === l.player)); if (G && !playerRule(G, l.player, l.target).ok) return false; }
  const mn = minsOf(l); if (mn != null && (mn < 30 || (l.kind !== 'solid' && mn < 32))) return false;
  const nm = String(l.player).toLowerCase(); if (SHAKY.has(nm) || UNREL.has(nm)) return c.r10 >= 1 && cushion(b, l) <= 0.66; return c.cv <= 0.35 || c.r10 >= 0.9; }
// TRUSTED (Elevated tickets, Salim Dec 8: "Elevated should always have the good, consistent players you can trust"): steady on that stat
// (swing <= 30%, 8/10+ at the line), 32+ min, not on the unpredictable or unreliable-lately lists.
function trusted(b, l) { const c = steadyT(b, l), mn = minsOf(l), nm = String(l.player).toLowerCase(); if (!c) return b.date !== FACTS_T.date;
  return c.cv <= 0.30 && c.r10 >= 0.8 && (mn == null || mn >= 32) && !SHAKY.has(nm) && !UNREL.has(nm); }
function tierTickets(b) { const out = []; const USED_ALL = new Map();
  for (const kind of ['solid', 'safe', 'elevated']) { const all = []; for (const g of b.games || []) for (const p of g[kind] || []) all.push(legOf(b, g, kind, p));
    // ELEVATED 10-15 LEGS / SAFE 7-10 LEGS (Salim, Dec 7): every pick of the tier first; Elevated is then filled up with the
    // strongest Safe, then Safest picks (his Dec 6 recipe); Safe only with Safest picks, and only when the board is short.
    const fill = []; if (kind !== 'solid') for (const k2 of (kind === 'elevated' ? ['safe', 'solid'] : ['solid'])) { const f = []; for (const g of b.games || []) for (const p of g[k2] || []) f.push(legOf(b, g, k2, p)); for (const l of f) l.__r = cushion(b, l);
      f.sort((x, y) => (y.due === 'up') - (x.due === 'up') || Math.round((x.__r - y.__r) * 10) || (y.prob || 0) - (x.prob || 0)); for (const l of f) delete l.__r; fill.push(...f); }
    { const chk = kind === 'elevated' ? (l => sure(b, l) && trusted(b, l)) : (l => sure(b, l)); const ok = all.filter(chk); all.length = 0; all.push(...ok); const okf = fill.filter(chk); fill.length = 0; fill.push(...okf); }
    if (all.length + fill.length < 2) continue; for (const l of all) l.__r = cushion(b, l);
    if (kind === 'elevated') { for (const l of all) { const c = steadyT(b, l); l.__h = c ? c.r10 : 0; l.__v = c ? c.cv : 1; } // Elevated: most consistent first (Salim)
      all.sort((x, y) => (y.due === 'up') - (x.due === 'up') || Math.round((y.__h - x.__h) * 10) || x.__v - y.__v); for (const l of all) { delete l.__h; delete l.__v; } }
    else all.sort((x, y) => (y.due === 'up') - (x.due === 'up') || Math.round((x.__r - y.__r) * 10) || (y.prob || 0) - (x.prob || 0)); for (const l of all) delete l.__r; // due-up first, then cushion, then chance
    const firsts = [], seconds = [], seen = new Set(); for (const l of all) (seen.has(l.player) ? seconds : firsts).push(l), seen.add(l.player);
    // one leg per player first: this tier's players, then fill players not on the ticket yet; second legs of a player only if still short
    let ranked = [...firsts, ...seconds];
    if (kind !== 'solid') { const sd = new Set(firsts.map(l => l.player)), ff = [], fs = []; for (const l of fill) (sd.has(l.player) ? fs : ff).push(l), sd.add(l.player); ranked = [...firsts, ...ff, ...seconds, ...fs]; }
    // SEPARATE PLAYERS (v11.40, Salim Dec 8: "with more than 3 games, each ticket should have separate players, so one player can't sink
    // two tickets"): with 4+ games the 3 tickets of a tier share NO player, and a player already on another tier's ticket is used last
    // (at most 2 tickets in all). Players are dealt round-robin in rank order so every ticket gets strong legs; short boards = fewer/shorter tickets.
    if ((b.games || []).length > 3) { const mk = cap => { const pool = [], sp = new Set(); for (const l of ranked) { if (sp.has(l.player) || (USED_ALL.get(l.player) || 0) >= cap) continue; sp.add(l.player); pool.push(l); } return pool; };
      let pool = mk(2); if (pool.length < 3) pool = mk(3); // short board: a player may then be on one ticket per tier
      const ownK = pool.filter(l => l.kind === kind), other = pool.filter(l => l.kind !== kind), order = l => (USED_ALL.get(l.player) || 0);
      const seq = [...ownK.sort((x, y) => order(x) - order(y)), ...other.sort((x, y) => order(x) - order(y))];
      const nT = seq.length >= 9 ? 3 : seq.length >= 6 ? 2 : seq.length >= 3 ? 1 : 0, caps = TIER_SIZES[kind].slice(0, nT), T = caps.map(() => []);
      let i = 0; for (const l of seq) { let k = 0; while (k < nT && T[i % nT].length >= caps[i % nT]) { i++; k++; } if (k >= nT) break; T[i % nT].push(l); i++; }
      T.forEach((t, j) => { if (t.length < 3) return; for (const l of t) USED_ALL.set(l.player, (USED_ALL.get(l.player) || 0) + 1); const L = 'ABC'[j];
        out.push({ style: 'tier-' + kind + L, name: `${TIERS[kind]} ${L}`, tier: TIERS[kind], legs: inGameOrder(b, t), split: true }); });
      continue; }
    let sizes = TIER_SIZES[kind].map(n => Math.min(n, ranked.length)); for (let i = 1; i < sizes.length; i++) if (sizes[i] >= sizes[i - 1]) sizes[i] = sizes[i - 1] - 1;
    // DIFFERENT MIXES (Salim, Dec 7: "if one player fails all 3 tickets fail... the best players in all the tickets, but not all of them"):
    // a small CORE (the best-ranked legs) rides on all 3 tickets; every other player goes on at most 2 of the 3 when the board allows,
    // and each ticket takes the least-used players first, so A, B and C differ and one miss can't sink the whole tier.
    const nCore = Math.min(3, Math.floor(Math.min(...sizes.filter(n => n >= 2)) / 3)), core = [], cp = new Set();
    for (const l of ranked) { if (core.length >= nCore) break; if (kind === 'elevated' && l.kind !== 'elevated') continue; if (!cp.has(l.player)) { core.push(l); cp.add(l.player); } }
    const use = new Map(), own = ranked.filter(l => l.kind === kind && !cp.has(l.player)), rest = ranked.filter(l => !cp.has(l.player) && (kind !== 'elevated' || l.kind !== 'elevated')); // Elevated filler = Safe/Safest legs only
    sizes.forEach((n, i) => { if (n < 2) return; const t = [...core], inT = new Set(cp);
      const take = (list, cap, max) => { for (const l of list) { if (t.length >= max) break; if (inT.has(l.player) || (use.get(l.player) || 0) >= cap) continue; t.push(l); inT.add(l.player); } };
      // Elevated: about a third of the ticket stays true Elevated legs, rotated (least-used first)
      if (kind === 'elevated') { const q = Math.min(n, core.length + Math.max(2, Math.floor(own.length * 2 / 3))); for (const cap of [1, 2]) take(own, cap, q); } // each Elevated leg on ~2 of 3 tickets
      for (const cap of [1, 2, 3]) take(rest, cap, n); for (const l of rest) { if (t.length >= n) break; if (!t.includes(l)) t.push(l); }
      for (const l of t) if (!cp.has(l.player)) use.set(l.player, (use.get(l.player) || 0) + 1);
      const L = 'ABC'[i]; out.push({ style: 'tier-' + kind + L, name: `${TIERS[kind]} ${L}`, tier: TIERS[kind], legs: inGameOrder(b, t.slice(0, n)), core: core.map(l => l.key) }); }); }
  return out; }

// SALIM'S TICKETS v2 (Dec 9, Salim): every day 3 Safest+Safe tickets of 15-20 legs and 3 Elevated tickets of 10-15 legs.
// Each ticket covers only 2 games (3 at most), games that tip off close together, so a ticket is decided the same evening.
// The board already follows his player rules (lib.mjs playerRule: stars only when due up or very consistent; no players whose
// minutes jump around; Elevated = steady middle-of-the-list players on lower lines).
const NEW_TIERS_FROM = '2026-12-09';
function gameGroups(b) { const gs = [...(b.games || [])].sort((x, y) => (Date.parse(x.start) || 0) - (Date.parse(y.start) || 0)), n = gs.length;
  if (n <= 3) return n ? [gs] : []; const sizes = []; let left = n; while (left > 0) { const k = left === 4 ? 2 : left === 2 ? 2 : 3; sizes.push(Math.min(k, left)); left -= k; }
  const out = []; let i = 0; for (const k of sizes) { out.push(gs.slice(i, i + k)); i += k; } return out; }
function tierTickets2(b) { const out = [], groups = gameGroups(b); if (!groups.length) return out;
  const SPEC = [{ id: 'mix', kinds: ['solid', 'safe'], tier: 'Safe', label: 'Safest+Safe', sizes: [20, 17, 15], min: 6 },
    { id: 'elevated', kinds: ['elevated'], fill: ['safe', 'solid'], tier: 'Elevated', label: 'Elevated', sizes: [15, 12, 10], min: 5 }];
  for (const S of SPEC) {
    const legsIn = (gs, kinds) => { const a = []; for (const g of gs) for (const k of kinds) for (const p of g[k] || []) a.push(legOf(b, g, k, p)); return a.filter(l => sure(b, l) && (k => k !== 'elevated' || trusted(b, l))(l.kind)); };
    const rank = list => { for (const l of list) l.__r = cushion(b, l); list.sort((x, y) => (y.due === 'up') - (x.due === 'up') || Math.round((x.__r - y.__r) * 10) || (y.prob || 0) - (x.prob || 0)); for (const l of list) delete l.__r; return list; };
    // one ticket per game group (biggest groups first); with fewer groups than 3, extra tickets reuse a group with a different mix
    const order = groups.map((gs, i) => ({ gs, i, n: legsIn(gs, [...S.kinds, ...(S.fill || [])]).length })).sort((x, y) => y.n - x.n);
    const plan = []; for (let t = 0; t < 3 && order.length; t++) plan.push(order[t % order.length]);
    const used = new Map();
    plan.forEach((G, t) => { const own = rank(legsIn(G.gs, S.kinds)), fill = S.fill ? rank(legsIn(G.gs, S.fill)) : [], size = S.sizes[t], tk = [], inT = new Map();
      const take = (list, perPlayer, useCap) => { for (const l of list) { if (tk.length >= size) break; if (tk.includes(l) || (inT.get(l.player) || 0) >= perPlayer || (used.get(l.key) || 0) >= useCap) continue; tk.push(l); inT.set(l.player, (inT.get(l.player) || 0) + 1); } };
      // one leg per player first, least-used legs first (so the 3 tickets differ), then a 2nd leg per player only if still short
      for (const cap of [1, 2, 3]) { take(own, 1, cap); take(fill, 1, cap); } for (const cap of [1, 2, 3]) { take(own, 2, cap); take(fill, 2, cap); }
      if (tk.length < S.min || tk.filter(l => S.kinds.includes(l.kind)).length < (S.fill ? 3 : S.min)) return; // an Elevated ticket needs 3+ real Elevated legs for (const l of tk) used.set(l.key, (used.get(l.key) || 0) + 1);
      const L = 'ABC'[t]; out.push({ style: 'tier-' + S.id + L, name: `${S.label} ${L}`, tier: S.tier, games: G.gs.map(g => g.short), legs: inGameOrder(b, tk) }); }); }
  return out; }
function tierTicketsFor(b) { return b.date >= NEW_TIERS_FROM ? tierTickets2(b) : tierTickets(b); }

function gradeTicket(T) { let hit = 0, miss = 0, voided = 0, open = 0; const missed = [];
  for (const l of T.legs) { const r = grades.get(l.key); l.result = r ? r.result : null; l.actual = r ? r.actual : null; l.min = r ? r.min : null;
    if (!r) open++; else if (r.result === 'hit') hit++; else if (r.result === 'miss') { miss++; missed.push(`${l.player} ${l.target} (got ${r.actual ?? '?'}${r.min != null ? ' in ' + r.min + ' min' : ''})`); } else voided++; }
  const chance = T.legs.filter(l => l.prob).reduce((s, l) => s * l.prob, 1);
  return Object.assign(T, { n: T.legs.length, hit, miss, voided, open, missed, chanceOnPaper: +chance.toFixed(4), result: miss ? 'lost' : open ? 'pending' : 'won' }); }

const P = { updated: new Date().toISOString(), note: 'Paper parlays only (no money). Built from each day\'s published NBA board. "salim" = Salim\'s method; others are shorter experiments to find tickets that win.', days: {} };
for (const b of boards) { if (!b || !b.date || !(b.games || []).length) continue;
  const tickets = [...['solid', 'safe', 'elevated'].flatMap(k => salimTickets(b, k)), ...best(b, ['solid'], 4, 'Best 4 Safest'), ...best(b, ['solid'], 6, 'Best 6 Safest'), ...best(b, ['solid', 'safe'], 5, 'Best 5 Safest+Safe'), ...perGame(b), ...tierTicketsFor(b)].map(gradeTicket);
  P.days[b.date] = { games: b.games.length, tickets, won: tickets.filter(t => t.result === 'won').length, lost: tickets.filter(t => t.result === 'lost').length, pending: tickets.filter(t => t.result === 'pending').length }; }

// Scoreboard per style: tickets, wins, days with at least one win, how many legs a losing ticket usually missed.
const by = {}; for (const [d, D] of Object.entries(P.days)) for (const t of D.tickets) { if (t.result === 'pending') continue; const k = t.style === 'salim' ? 'salim ' + t.tier : t.style;
  const s = (by[k] ||= { name: t.style === 'salim' ? 'Salim-style ' + t.tier : t.name.replace(/ \(.*\)$/, ''), tickets: 0, won: 0, avgLegs: 0, missedPerLoss: 0, days: new Set(), winDays: new Set() });
  s.tickets++; s.avgLegs += t.n; s.days.add(d); if (t.result === 'won') { s.won++; s.winDays.add(d); } else s.missedPerLoss += t.miss; }
P.summary = Object.fromEntries(Object.entries(by).map(([k, s]) => [k, { name: s.name, tickets: s.tickets, won: s.won, winRate: +(s.won / s.tickets).toFixed(3), avgLegs: +(s.avgLegs / s.tickets).toFixed(1),
  missedPerLoss: s.tickets - s.won ? +(s.missedPerLoss / (s.tickets - s.won)).toFixed(1) : 0, days: s.days.size, daysWithAWin: s.winDays.size }]));
// Leg hit rate by tier, to size tickets: a ticket of n legs at rate r wins about r^n of the time.
const legs = results.picks.filter(p => p.result === 'hit' || p.result === 'miss'); const rate = k => { const a = legs.filter(p => p.kind === k); return a.length ? a.filter(p => p.result === 'hit').length / a.length : null; };
P.legRates = Object.fromEntries(['solid', 'safe', 'elevated'].map(k => { const r = rate(k); return [TIERS[k], r == null ? null : { legHitRate: +r.toFixed(3), win20: +(r ** 20).toFixed(4), win10: +(r ** 10).toFixed(4), win6: +(r ** 6).toFixed(3), win4: +(r ** 4).toFixed(3),
  maxLegsFor1in5: Math.max(1, Math.floor(Math.log(0.2) / Math.log(r))) }]; }));
// ---- BEST TICKETS (Dec 5, Salim: "a separate section with all the good tickets"): today's tickets built from the board's three
// categories with the parlay lab's best tested rule for each ticket size (data/sports/parlay_lab.json, rules chosen on one half of
// the season and checked on the other). Locked when the first game starts, then graded leg by leg like every other ticket.
{ const LAB = readJSON('data/sports/parlay_lab.json', {}), BT = readJSON('data/sports/best_tickets.json', null) || { note: 'Paper only. 3 Safest, 3 Safe, 3 Elevated tier tickets first, then extra tickets; every ticket lists legs in game order.', days: {} };
  const facts = readJSON('data/sports/facts/NBA.json', { games: [] }); const fp = new Map(); for (const g of facts.games || []) for (const p of g.players || []) fp.set(p.player, p);
  const COMBO = /^(PRA|pts\+reb|pts\+ast|reb\+ast)$/;
  const legsOf = b => { const out = []; for (const g of b.games || []) for (const k of ['solid', 'safe', 'elevated']) for (const p of g[k] || []) {
      const m = String(p.target).match(/^(\d+(?:\.\d+)?)\+\s*(.+)$/); if (!m) continue; const line = +m[1], stat = m[2].trim();
      const F = fp.get(p.player), ln = F && (F.lines || []).find(l => l.stat === stat); const sa = ln && ln.season && ln.season.avg || (ln && ln.avg10) || null;
      const v10 = ln && ln.vals10 || null; const r10 = v10 ? v10.filter(x => x >= line).length / v10.length : (p.hit_prob || 0);
      if (!sure(b, legOf(b, g, k, p))) continue; // sure players only (Salim)
      out.push({ ...legOf(b, g, k, p), gameId: g.id, start: g.start, stat, line, ratio: sa ? line / sa : 1, r10, minAvg: p.minutes || (F && F.min5) || 0, starter: (p.minutes || (F && F.min5) || 0) >= 28, combo: COMBO.test(stat) }); }
    return out; };
  const build = (rule, legs, relax) => { const r = relax === 2 ? { ...rule, stats: 'all', cushion: 9, perGame: 99, minMin: 0, starters: false } : relax ? { ...rule, stats: 'all', cushion: 9 } : rule; // relax 1: any stat; relax 2: small slates
    const pool = legs.filter(l => (r.tier === 'solid+safe' ? l.kind !== 'elevated' : l.kind === r.tier) && l.ratio <= r.cushion && l.minAvg >= r.minMin && (!r.starters || l.starter)
      && (r.stats === 'all' || (r.stats === 'singles' ? !l.combo : r.stats === 'combos' ? l.combo : l.stat === r.stats)))
      .sort(r.sort === 'cushion' ? (a, b) => a.ratio - b.ratio || b.r10 - a.r10 : (a, b) => b.r10 - a.r10 || a.ratio - b.ratio);
    const t = [], usedP = new Set(), perG = new Map(); for (const l of pool) { if (t.length >= r.n) break; if (usedP.has(l.player) || (perG.get(l.gameId) || 0) >= r.perGame) continue; t.push(l); usedP.add(l.player); perG.set(l.gameId, (perG.get(l.gameId) || 0) + 1); }
    return t.length >= r.n ? t : null; };
  const cur = boards.at(-1);
  if (cur && cur.date && LAB.bySize) { const first = Math.min(...(cur.games || []).map(g => Date.parse(g.start)).filter(Boolean)); const D = BT.days[cur.date];
    if (!D || !D.locked) { if (Date.now() < first || process.env.BT_FORCE === "1") { /* BT_FORCE=1: test only */ const legs = legsOf(cur), tickets = [];
        for (const [n, S] of Object.entries(LAB.bySize)) { const top = (S.best || [])[0]; if (!top || +n < 3) continue; let t = build(top.rule, legs, false), relaxed = false; if (!t) { t = build(top.rule, legs, 1); relaxed = true; } if (!t) t = build(top.rule, legs, 2); if (!t) continue;
          tickets.push({ n: +n, rule: top.id, relaxed, record: `${top.all.won}/${top.all.tickets} tickets won in testing, a win on ${top.all.dayWin}% of days`, legs: inGameOrder(cur, t).map(l => ({ key: l.key, player: l.player, target: l.target, game: l.game, kind: l.kind })) }); }
        const tiers = tierTicketsFor(cur).map(t => ({ id: t.style, name: t.name, tier: t.tier, ...(t.games ? { games: t.games } : {}), legs: t.legs.map(l => ({ key: l.key, player: l.player, target: l.target, game: l.game, kind: l.kind })) }));
        BT.days[cur.date] = { built: new Date().toISOString(), tiers, tickets }; }
      else if (D) D.locked = true; } }
  for (const D of Object.values(BT.days)) for (const t of [...(D.tiers || []), ...(D.tickets || [])]) gradeTicket(t);
  const doneT = Object.values(BT.days).flatMap(D => D.tiers || []).filter(t => t.result !== 'pending');
  BT.tierSummary = Object.fromEntries([...new Set(doneT.map(t => t.name))].sort().map(nm => { const a = doneT.filter(t => t.name === nm); return [nm, `${a.filter(t => t.result === 'won').length}/${a.length}`]; }));
  const done = Object.values(BT.days).flatMap(D => D.tickets || []).filter(t => t.result !== 'pending');
  BT.summary = { tickets: done.length, won: done.filter(t => t.result === 'won').length, bySize: Object.fromEntries([...new Set(done.map(t => t.n))].sort((a, b) => a - b).map(n => { const a = done.filter(t => t.n === n); return [n, `${a.filter(t => t.result === 'won').length}/${a.length}`]; })) };
  BT.updated = new Date().toISOString(); writeJSON('data/sports/best_tickets.json', BT);
  console.log('best tickets', cur && cur.date, JSON.stringify((BT.days[cur && cur.date] || {}).tickets?.map(t => t.n + (t.relaxed ? 'r' : '')) || []), JSON.stringify(BT.summary)); }
writeJSON('data/sports/parlays.json', P);
for (const [d, D] of Object.entries(P.days)) console.log(d, `won ${D.won}, lost ${D.lost}, pending ${D.pending}`);
console.log('leg rates', JSON.stringify(P.legRates)); console.log('styles', JSON.stringify(P.summary));
