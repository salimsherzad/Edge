// Rules for the Kalshi safest combos (scripts/kalshi_combo.mjs). Pure functions, also used by the self-test.
export const SIZES = [{ id: 's8', name: 'Safest 8', n: 8 }, { id: 'm16', name: '16 legs', n: 16 }, { id: 'max', name: 'Max', n: 36 }];
export const MINP = 0.93, GAP = 0.10, MAXCOST = 0.985, PERPLAYER = 4, YESMIN = 22;
const COL = { pts: 5, reb: 6, ast: 7 }, STAT = { pts: 'points', reb: 'rebounds', ast: 'assists', pra: 'points + rebounds + assists' };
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
export function pickLegs(game, props, pages, book = {}) { const out = [];
  for (const t of game.teams || []) for (const q of t.players || []) { const kp = props[q.name], pg = pages[q.name]; if (!kp || !pg || q.status || q.back || !q.st) continue; const G = pg.g || []; if (G.length < 10) continue;
    const mine = [], bq = book[q.name] || {};
    for (const k of ['pts', 'reb', 'ast', 'pra']) { if (!kp[k] || !q.st[k]) continue; let bestY = null, bestN = null; const bk = bq[k] || null;
      for (const [L, ask, bid] of kp[k]) { const l10 = G.slice(-10).filter(x => val(x, k) >= L).length, se = G.filter(x => val(x, k) >= L).length / G.length;
        const my = chanceFor(q.st[k].lines, L, 'yes'), mn = chanceFor(q.st[k].lines, L, 'no');
        // third opinion (v12.45): the sportsbook's line. A leg the book gives under 90% is left out; no book line = model + games + price decide.
        const by = bookChance(q.st[k].lines, bk, my), bn0 = bookChance(q.st[k].lines, bk, mn), bn = bn0 == null ? null : +(1 - bn0).toFixed(3);
        if (my != null && my >= MINP && l10 >= 9 && se >= 0.9 && q.min >= YESMIN && ask > 0 && ask <= MAXCOST && ask >= my - GAP && (by == null || by >= BOOKMIN)) { const c = { side: 'yes', p: by == null ? my : Math.min(my, by), cost: ask, L, l10, se, bk: by }; if (!bestY || c.p > bestY.p + 0.005 || (Math.abs(c.p - bestY.p) <= 0.005 && c.cost < bestY.cost)) bestY = c; }
        const nc = bid > 0 ? +(1 - bid).toFixed(2) : null;
        if (mn != null && 1 - mn >= MINP && l10 <= 1 && se <= 0.1 && nc != null && nc <= MAXCOST && nc >= 1 - mn - GAP && (bn == null || bn >= BOOKMIN)) { const c = { side: 'no', p: bn == null ? 1 - mn : Math.min(1 - mn, bn), cost: nc, L, l10, se, bk: bn }; if (!bestN || c.p > bestN.p + 0.005 || (Math.abs(c.p - bestN.p) <= 0.005 && c.cost < bestN.cost)) bestN = c; } }
      for (const c of [bestY, bestN]) if (c) mine.push({ g: game.id, game: game.name, tm: t.abbr, team: t.name, p: q.name, pos: q.pos, k, stat: STAT[k], line: c.L, side: c.side, chance: +Math.min(0.985, c.p).toFixed(3), cost: c.cost, l10: c.l10, of: Math.min(10, G.length), season: [Math.round(c.se * G.length), G.length], ...(bk ? { book: { line: bk[0], lean: bk[1] >= 0.5 ? 'over' : 'under', pOver: bk[1], chance: c.bk } } : {}) }); }
    mine.sort((a, b) => b.chance - a.chance || a.cost - b.cost); out.push(...mine.slice(0, PERPLAYER)); }
  return out; }
// Combos from a pool of legs: the n safest legs for each size (a size is skipped when the pool has no more legs than the size below it).
export function buildCombos(legs) { const pool = [...legs].sort((a, b) => b.chance - a.chance || a.cost - b.cost), out = []; let last = 0;
  for (const s of SIZES) { const pick = pool.slice(0, s.n); if (pick.length < 2 || pick.length <= last) continue; last = pick.length;
    const said = pick.reduce((a, l) => a * l.chance, 1), cost = pick.reduce((a, l) => a * l.cost, 1);
    out.push({ size: s.id, name: s.id === 's8' ? s.name : pick.length + ' legs', legs: pick, said: +said.toFixed(4), cost: +cost.toFixed(4), pays: +(1 / cost).toFixed(2) }); }
  return out; }
// Grade one combo from the box scores. byGame = Map(game id -> Map(player -> row with pts / reb / ast)). No row = did not play = void leg.
export function gradeCombo(c, byGame) { let miss = 0, live = 0, cost = 1; const legs = c.legs.map(l => { const r = byGame.get(l.g) && byGame.get(l.g).get(l.p); if (!r) return { ...l, got: null, hit: null };
    const got = l.k === 'pra' ? r.pts + r.reb + r.ast : r[l.k], hit = (l.side === 'yes') === (got >= l.line) ? 1 : 0; live++; miss += 1 - hit; cost *= l.cost; return { ...l, got, hit }; });
  const result = !live ? 'void' : miss ? 'lost' : 'won'; return { legs, result, missed: miss, pnl: result === 'won' ? +(1 / cost - 1).toFixed(2) : result === 'lost' ? -1 : 0 }; }
