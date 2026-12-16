// Rules for the Kalshi safest combos (scripts/kalshi_combo.mjs). Pure functions, also used by the self-test.
// v12.47 (Salim, Dec 16): combos of 25 to 50 legs, not less. Three sizes from the same pool: 25, 37 and 50 legs.
export const SIZES = [{ id: 'c25', name: '25 legs', n: 25 }, { id: 'c37', name: '37 legs', n: 37 }, { id: 'c50', name: '50 legs', n: 50 }];
// MINP = the bar for a normal leg (lower of model and sportsbook). WEAKP = the bar for a "weaker" fill-in leg, used only after every
// normal leg of the pair is already in the combo, and marked as weaker in the app. GAP = how far Kalshi's price may sit below the model.
export const MINP = 0.90, WEAKP = 0.85, GAP = 0.10, MAXCOST = 0.985, PERPLAYER = 6, YESMIN = 22, MINLEGS = 25;
const COL = { pts: 5, reb: 6, ast: 7, tpm: 8 }, STAT = { pts: 'points', reb: 'rebounds', ast: 'assists', tpm: 'threes', pra: 'points + rebounds + assists' };
const val = (g, k) => k === 'pra' ? g[5] + g[6] + g[7] : g[COL[k]];
// ---- SPORTSBOOK (v12.45) ----
// ESPN lists each over/under prop as two rows in a row for one player: the OVER price, then the UNDER price (checked against the book's
// own "10+ points" milestone row, which carries the over price). Returns [{ id, k, line, pOver, over, under }].
const BK = { 'Total Points': 'pts', 'Total Rebounds': 'reb', 'Total Assists': 'ast', 'Total Points, Rebounds, and Assists': 'pra', 'Total 3-Point Field Goals': 'tpm' };
export function pairProps(items) { const out = [], aid = i => { const m = i.athlete && String(i.athlete.$ref || '').match(/athletes\/(\d+)/); return m && m[1]; };
  for (let i = 0; i + 1 < items.length; i++) { const a = items[i], b = items[i + 1], k = BK[a.type && a.type.name]; if (!k || !b.type || b.type.name !== a.type.name || !aid(a) || aid(a) !== aid(b)) continue;
    const line = +a.odds.total.value, o = +a.odds.decimal.value, u = +b.odds.decimal.value; if (!(line > 0) || +b.odds.total.value !== line || !(o > 1) || !(u > 1)) continue;
    out.push({ id: aid(a), k, line, pOver: +((1 / o) / (1 / o + 1 / u)).toFixed(3), over: o, under: u }); i++; }
  return out; }
const lg = p => Math.log(p / (1 - p)), sg = x => 1 / (1 + Math.exp(-x)), cl = p => Math.min(0.995, Math.max(0.005, p));
// The model's chance to reach x (x may sit between two model lines): straight line between the two nearest rows, on the odds scale.
export function modelAt(lines, x) { const ks = Object.keys(lines).map(Number).sort((a, b) => a - b); if (!ks.length || x < ks[0] || x > ks[ks.length - 1]) return null; if (lines[x] != null) return lines[x];
  let lo = ks[0], hi = ks[ks.length - 1]; for (const k of ks) { if (k < x) lo = k; if (k > x) { hi = k; break; } } const w = (x - lo) / (hi - lo); return sg(lg(cl(lines[lo])) * (1 - w) + lg(cl(lines[hi])) * w); }
// The sportsbook's view of "reaches L": take the model's curve for this player and slide it so that it agrees with the book at the
// book's own line (the book says the over of 9.5 is 54%; the model said 60% -> every line moves down by the same step on the odds scale).
// Returns null when the book has no line for this stat or the line is outside the model's rows.
export function bookChance(lines, bk, m) { if (!bk || m == null) return null; const mb = modelAt(lines, Math.floor(bk[0]) + 1); if (mb == null) return null; return +sg(lg(cl(m)) + lg(cl(bk[1])) - lg(cl(mb))).toFixed(3); }
export const BOOKMIN = 0.90;
// Model chance to reach line L when the model has no row for exactly L: a cautious bound from the nearest row on the safe side.
// YES uses the nearest model line at or ABOVE L (reaching that means reaching L); NO uses the nearest line at or BELOW L.
export function chanceFor(lines, L, side) { let best = null; for (const k in lines) { const x = +k; if (side === 'yes' ? x >= L : x <= L) { if (best == null || (side === 'yes' ? x < best : x > best)) best = x; } } return best == null ? null : lines[best]; }
// All safe legs of one game. game = a prob.json game, props = kalshi_props.json props, pages = player_pages.json players.
// SAFETY FLAGS (Salim, Dec 16: "some legs are just unreliable"; "no real average: bad 3 days, then one huge night"). Facts about a leg read
// from the player's own games. Shown on the leg as a warning (see the test note at orderPool for why they do not change the ranking):
//  small = a YES on a small side-stat target (rebounds / assists / threes of 4 or less): one quiet night misses it
//  swing = this stat jumps around for him (spread of his last 15 games is 60%+ of his average)
//  mins  = his minutes jump around (spread of his last 10 games is 6+ minutes)
//  seen  = it has already gone the other way this season (NO: he reached the target before; YES: he missed it before)
//  boom  = no real daily level: a few big nights carry his average (his 3 biggest of the last 15 make 45%+ of the total)
//  recent = it went the other way in one of his last 5 games
//  role  = his role is different tonight (a teammate out = more for him: risky for NO; a teammate back = less for him: risky for YES)
// TEAM FLAGS (Salim, Dec 16: "if a team feels shaky, ignore it or take only the players you are sure about"):
//  b2b = second night in a row, blowout = the point spread is 10+ (starters can sit the 4th quarter), short = 2+ of the team's usual players are out.
export const SHAKY_BAR = +(process.env.SHAKY_BAR ?? 0.95); // a leg from a short-handed or blowout-risk team must be this sure, or it is left out
export function teamFlags({ b2b, spread, out }) { const f = []; if (b2b) f.push('b2b'); if (Math.abs(spread || 0) >= 10) f.push('blowout'); if ((out || 0) >= 2) f.push('short'); return f; }
export function legFlags(G, k, side, L, why, tf) { const f = [], v = g => val(g, k), sd = a => { const m = a.reduce((x, y) => x + y, 0) / a.length; return [m, Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length)]; };
  if (side === 'yes' && k !== 'pts' && k !== 'pra' && L <= 4) f.push('small');
  const [m, s] = sd(G.slice(-15).map(v)); if (m > 0 && s / m >= 0.6) f.push('swing');
  if (sd(G.slice(-10).map(g => g[4]))[1] >= 6) f.push('mins');
  const hits = G.filter(g => v(g) >= L).length; if (side === 'no' ? hits > 0 : hits < G.length) f.push('seen');
  // boom = no real daily level (Salim): a few big nights carry his average. His 3 biggest of the last 15 games make 45%+ of the total.
  const last = G.slice(-15).map(v), tot = last.reduce((x, y) => x + y, 0), top = [...last].sort((x, y) => y - x).slice(0, 3).reduce((x, y) => x + y, 0); if (last.length >= 10 && tot > 0 && top / tot >= 0.45) f.push('boom');
  // recent = it went the other way in one of his last 5 games (YES: he missed the target; NO: he reached it)
  const l5 = G.slice(-5).filter(g => v(g) >= L).length; if (side === 'no' ? l5 > 0 : l5 < Math.min(5, G.length)) f.push('recent');
  const w = (why || []).join(' '); if ((side === 'no' && /more for him/.test(w)) || (side === 'yes' && /less for him/.test(w))) f.push('role');
  for (const t of tf || []) f.push(t); // team flags (teamFlags): b2b, blowout, short
  return f; }
// DISTANCE TABLE (v12.52, Salim's rule: "book says 20 points -> YES 10; book says 5 assists -> NO 10"), tested on the past season
// (research/nba_prob/far_line_test.mjs, 223 nights, walk-forward, stable in all 6 periods): how often a leg hit, by how far the target
// sits from the player's expected number that night. rows = [ratio, hit rate]; a NO needs target / expected AT LEAST the ratio, a YES AT MOST.
// So "half his number" is only 93% for points; 99% needs a NO at 2.5x (points, PRA), 3x (rebounds), 4x (assists) or a YES at a quarter.
export const FAR = { no: { pts: [[4, 0.995], [3, 0.995], [2.5, 0.992], [2, 0.973], [1.8, 0.953], [1.6, 0.922]], reb: [[4, 0.995], [3, 0.995], [2.5, 0.988], [2, 0.959], [1.8, 0.934], [1.6, 0.893]], ast: [[4, 0.995], [3, 0.988], [2.5, 0.972], [2, 0.936], [1.8, 0.910]], pra: [[3, 0.995], [2.5, 0.995], [2, 0.988], [1.8, 0.976], [1.6, 0.949]], tpm: [[4, 0.981], [3, 0.953], [2.5, 0.921]] },
  yes: { pts: [[0.25, 0.991], [0.33, 0.981], [0.4, 0.962], [0.5, 0.927]], reb: [[0.25, 0.992], [0.33, 0.979], [0.4, 0.963], [0.5, 0.938]], ast: [[0.25, 0.994], [0.33, 0.976], [0.4, 0.969], [0.5, 0.940]], pra: [[0.25, 0.995], [0.33, 0.990], [0.4, 0.985], [0.5, 0.964], [0.6, 0.925]], tpm: [[0.25, 0.940], [0.33, 0.938], [0.4, 0.916]] } };
export function farChance(k, side, L, exp) { if (!(exp > 0) || !FAR[side][k]) return null; const r = L / exp; for (const [x, p] of FAR[side][k]) if (side === 'no' ? r >= x : r <= x) return p; return null; }
// Every usable leg of one game. For each player and each stat (points, rebounds, assists, threes, PRA) it looks at every line Kalshi lists and keeps
// the safest YES (a low target) and the safest NO (a high target). The sportsbook works BOTH ways: when its odds lean to the under, the
// model's curve slides down, which makes NO targets safer and YES targets weaker (and the other way round when it leans to the over).
// tier 1 = normal leg (90%+, 9 of last 10 / at most 1 of last 10); tier 2 = weaker fill-in (85%+, 8 of last 10 / at most 2 of last 10).
export function pickLegs(game, props, pages, book = {}, all = false) { const out = []; // all = true: every line that passes (used to see whether a leg already in a combo still passes)
  for (const t of game.teams || []) for (const q of t.players || []) { const kp = props[q.name], pg = pages[q.name]; if (!kp || !pg || q.status || q.back || !q.st) continue; const G = pg.g || []; if (G.length < 10) continue;
    const mine = [], bq = book[q.name] || {}, better = (c, o) => !o || c.tier < o.tier || (c.tier === o.tier && (c.p > o.p + 0.005 || (Math.abs(c.p - o.p) <= 0.005 && c.cost < o.cost)));
    const every = [];
    for (const k of ['pts', 'reb', 'ast', 'tpm', 'pra']) { if (!kp[k] || !q.st[k]) continue; let bestY = null, bestN = null; const bk = bq[k] || null, cs = [];
      // isFar (4th value) = a line Kalshi prices at 2c or less / 99c or more: the safest ones; they pay almost nothing alone but count in a combo
      for (const [L, ask, bid, isFar] of kp[k]) { const l10 = G.slice(-10).filter(x => val(x, k) >= L).length, se = G.filter(x => val(x, k) >= L).length / G.length;
        let my = chanceFor(q.st[k].lines, L, 'yes'), mn = chanceFor(q.st[k].lines, L, 'no');
        // beyond the model's own rows its number is only a rough bound: there the tested distance table decides (never below the bound)
        if (q.st[k].lines[L] == null) { const fy = farChance(k, 'yes', L, q.st[k].exp), fn = farChance(k, 'no', L, q.st[k].exp); if (fy != null) my = Math.max(my ?? 0, fy); if (fn != null) mn = Math.min(mn ?? 1, 1 - fn); }
        const by = bookChance(q.st[k].lines, bk, my), bn0 = bookChance(q.st[k].lines, bk, mn), bn = bn0 == null ? null : +(1 - bn0).toFixed(3);
        if (my != null && q.min >= YESMIN && ask > 0 && ask <= (isFar ? 1 : MAXCOST) && ask >= my - GAP) { const p = by == null ? my : Math.min(my, by), tier = p >= MINP && l10 >= 9 && se >= 0.9 ? 1 : p >= WEAKP && l10 >= 8 && se >= 0.8 ? 2 : 0;
          if (tier) { const c = { side: 'yes', p, tier, cost: Math.min(ask, 0.995), L, l10, se, bk: by, far: isFar ? 1 : 0 }; cs.push(c); if (better(c, bestY)) bestY = c; } }
        const nc = bid > 0 ? +(1 - bid).toFixed(2) : isFar && ask <= 0.02 ? 0.995 : null;
        if (mn != null && nc != null && nc <= (isFar ? 1 : MAXCOST) && nc >= 1 - mn - GAP) { const p = bn == null ? 1 - mn : Math.min(1 - mn, bn), tier = p >= MINP && l10 <= 1 && se <= 0.1 ? 1 : p >= WEAKP && l10 <= 2 && se <= 0.2 ? 2 : 0;
          if (tier) { const c = { side: 'no', p, tier, cost: Math.min(nc, 0.995), L, l10, se, bk: bn, far: isFar ? 1 : 0 }; cs.push(c); if (better(c, bestN)) bestN = c; } } }
      const mk = c => ({ g: game.id, game: game.name, tm: t.abbr, team: t.name, p: q.name, pos: q.pos, k, stat: STAT[k], line: c.L, side: c.side, tier: c.tier === 1 && SHAKY_BAR && c.p < SHAKY_BAR && (q.tf || []).some(f => f === 'short' || f === 'blowout') ? 2 : c.tier, chance: +Math.min(0.995, c.p).toFixed(3), ...(c.far ? { far: 1 } : {}), cost: c.cost, l10: c.l10, of: Math.min(10, G.length), season: [Math.round(c.se * G.length), G.length], flags: legFlags(G, k, c.side, c.L, q.why, q.tf),
        ...(bk ? { book: { line: bk[0], lean: bk[1] >= 0.5 ? 'over' : 'under', pOver: bk[1], chance: c.bk, agrees: (bk[1] >= 0.5) === (c.side === 'yes') ? 1 : 0 } } : {}) });
      for (const c of [bestY, bestN]) if (c) mine.push(mk(c)); if (all) for (const c of cs) every.push(mk(c)); }
    if (all) { out.push(...every); continue; }
    mine.sort((a, b) => a.tier - b.tier || b.chance - a.chance || a.cost - b.cost); out.push(...mine.slice(0, PERPLAYER)); }
  return out; }
// Combos from a pool of legs. Normal legs first; weaker fill-in legs only after every normal leg is used (each combo says how many). Then the 25 / 37 / 50
// safest legs (a size is skipped when the pool has no more legs than the size below). A pool that cannot reach 25 gives one combo with
// everything it has, flagged short, so the app can say so instead of padding it with bad legs.
export const legKey = l => [l.g, l.p, l.k, l.side, l.line].join('|');
// TESTED Dec 16 and NOT used for ranking: putting legs with fewer safety flags first (and treating boom-or-bust legs as weaker) left the
// 25-leg combo where it was on the past season (all hit 16.3% -> 16.4%, legs 92.5% -> 92.2%, 3 periods up / 2 down). The model's chance
// already carries most of what the flags say (no flag: said 92.6%, hit 93.6%; flagged: said 90.4%, hit 90.9%). So flags are SHOWN, not ranked on.
export function orderPool(legs) { const srt = (a, b) => b.chance - a.chance || a.cost - b.cost; return [...legs.filter(l => l.tier !== 2).sort(srt), ...legs.filter(l => l.tier === 2).sort(srt)]; }
// v12.48 (Salim: "not rebuilt, just updated if anything changes"): keep the combo as it is from run to run.
//  - a leg already in the pool STAYS, in its place, as long as it still passes (its numbers are refreshed),
//  - a leg that no longer passes (injury report, Kalshi dropped the line, chance or price moved) is taken out,
//  - new legs are only added at the end (a better-looking new line never pushes out a leg that still passes),
//  - normal legs stay ahead of weaker ones. Returns the new ordered pool and what went out / came in.
// prev = the saved ordered pool, passing = every line that passes now (pickLegs all = true), picks = the best new legs (pickLegs).
export function updatePool(prev, passing, picks) { const ok = new Map(passing.map(l => [legKey(l), l])), kept = [], out = [];
  for (const l of prev) { const n = ok.get(legKey(l)); if (n) kept.push(n); else out.push(l); }
  const slot = l => [l.g, l.p, l.k, l.side].join('|'), used = new Set(kept.map(slot)), per = {}; for (const l of kept) per[l.g + '|' + l.p] = (per[l.g + '|' + l.p] || 0) + 1;
  const add = []; for (const l of orderPool(picks)) { const pk = l.g + '|' + l.p; if (used.has(slot(l)) || (per[pk] || 0) >= PERPLAYER) continue; used.add(slot(l)); per[pk] = (per[pk] || 0) + 1; add.push(l); }
  const all = [...kept, ...add]; return { pool: [...all.filter(l => l.tier !== 2), ...all.filter(l => l.tier === 2)], out, add }; }
// withBest (v12.49, Salim: "it does not have to be a specific number, whatever fits the games, as long as it is 25 or more"): also make
// the combo of ALL normal legs when there are 25-50 of them, and flag the one to show first (best = the biggest combo with no weaker
// leg in it; if the games have fewer than 25 normal legs, the smallest combo).
export function buildCombos(legs, keepOrder = false, withBest = false) {
  // v12.52 (Salim: "there should be no weaker legs; if you are not sure, skip it"): only normal legs go into a combo. Fill-in legs are never used.
  const pool = (keepOrder ? legs : orderPool(legs)).filter(l => l.tier !== 2), out = []; let last = 0; // normal legs always come first, so a size only reaches into the weaker legs when the normal ones run out
  const mk = (id, pick, short) => { const said = pick.reduce((a, l) => a * l.chance, 1), cost = pick.reduce((a, l) => a * l.cost, 1); return { size: id, name: pick.length + ' legs', legs: pick, weak: pick.filter(l => l.tier === 2).length, ...(short ? { short: 1 } : {}), said: +said.toFixed(4), cost: +cost.toFixed(4), pays: +(1 / cost).toFixed(2) }; };
  if (pool.length < MINLEGS) return pool.length >= 2 ? [{ ...mk(SIZES[0].id, pool, 1), ...(withBest ? { best: 1 } : {}) }] : [];
  for (const s of SIZES) { const pick = pool.slice(0, s.n); if (pick.length <= last) continue; last = pick.length; out.push(mk(s.id, pick)); }
  if (withBest) { const n1 = pool.filter(l => l.tier !== 2).length; if (n1 >= MINLEGS && n1 <= SIZES[SIZES.length - 1].n && !out.some(c => c.legs.length === n1)) { out.push(mk('best', pool.slice(0, n1))); out.sort((a, b) => a.legs.length - b.legs.length); }
    (out.find(c => c.legs.length >= MINLEGS) || out[out.length - 1]).best = 1; } // the star = the 25 surest legs (bigger sizes add the next surest)
  return out; }
// Grade one combo from the box scores. byGame = Map(game id -> Map(player -> row with pts / reb / ast)). No row = did not play = void leg.
export function gradeCombo(c, byGame) { let miss = 0, live = 0, cost = 1; const legs = c.legs.map(l => { const r = byGame.get(l.g) && byGame.get(l.g).get(l.p); if (!r) return { ...l, got: null, hit: null };
    const got = l.k === 'pra' ? r.pts + r.reb + r.ast : r[l.k]; if (got == null) return { ...l, got: null, hit: null }; const hit = (l.side === 'yes') === (got >= l.line) ? 1 : 0; live++; miss += 1 - hit; cost *= l.cost; return { ...l, got, hit }; });
  const result = !live ? 'void' : miss ? 'lost' : 'won'; return { legs, result, missed: miss, pnl: result === 'won' ? +(1 / cost - 1).toFixed(2) : result === 'lost' ? -1 : 0 }; }
