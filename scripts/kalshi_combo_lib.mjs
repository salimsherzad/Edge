// Rules for the Kalshi safest combos (scripts/kalshi_combo.mjs). Pure functions, also used by the self-test.
export const SIZES = [{ id: 's8', name: 'Safest 8', n: 8 }, { id: 'm16', name: '16 legs', n: 16 }, { id: 'max', name: 'Max', n: 36 }];
export const MINP = 0.93, GAP = 0.10, MAXCOST = 0.985, PERPLAYER = 4, YESMIN = 22;
const COL = { pts: 5, reb: 6, ast: 7 }, STAT = { pts: 'points', reb: 'rebounds', ast: 'assists', pra: 'points + rebounds + assists' };
const val = (g, k) => k === 'pra' ? g[5] + g[6] + g[7] : g[COL[k]];
// Model chance to reach line L when the model has no row for exactly L: a cautious bound from the nearest row on the safe side.
// YES uses the nearest model line at or ABOVE L (reaching that means reaching L); NO uses the nearest line at or BELOW L.
export function chanceFor(lines, L, side) { let best = null; for (const k in lines) { const x = +k; if (side === 'yes' ? x >= L : x <= L) { if (best == null || (side === 'yes' ? x < best : x > best)) best = x; } } return best == null ? null : lines[best]; }
// All safe legs of one game. game = a prob.json game, props = kalshi_props.json props, pages = player_pages.json players.
export function pickLegs(game, props, pages) { const out = [];
  for (const t of game.teams || []) for (const q of t.players || []) { const kp = props[q.name], pg = pages[q.name]; if (!kp || !pg || q.status || q.back || !q.st) continue; const G = pg.g || []; if (G.length < 10) continue;
    const mine = [];
    for (const k of ['pts', 'reb', 'ast', 'pra']) { if (!kp[k] || !q.st[k]) continue; let bestY = null, bestN = null;
      for (const [L, ask, bid] of kp[k]) { const l10 = G.slice(-10).filter(x => val(x, k) >= L).length, se = G.filter(x => val(x, k) >= L).length / G.length;
        const my = chanceFor(q.st[k].lines, L, 'yes'), mn = chanceFor(q.st[k].lines, L, 'no');
        if (my != null && my >= MINP && l10 >= 9 && se >= 0.9 && q.min >= YESMIN && ask > 0 && ask <= MAXCOST && ask >= my - GAP) { const c = { side: 'yes', p: my, cost: ask, L, l10, se }; if (!bestY || c.p > bestY.p + 0.005 || (Math.abs(c.p - bestY.p) <= 0.005 && c.cost < bestY.cost)) bestY = c; }
        const nc = bid > 0 ? +(1 - bid).toFixed(2) : null;
        if (mn != null && 1 - mn >= MINP && l10 <= 1 && se <= 0.1 && nc != null && nc <= MAXCOST && nc >= 1 - mn - GAP) { const c = { side: 'no', p: 1 - mn, cost: nc, L, l10, se }; if (!bestN || c.p > bestN.p + 0.005 || (Math.abs(c.p - bestN.p) <= 0.005 && c.cost < bestN.cost)) bestN = c; } }
      for (const c of [bestY, bestN]) if (c) mine.push({ g: game.id, game: game.name, tm: t.abbr, team: t.name, p: q.name, pos: q.pos, k, stat: STAT[k], line: c.L, side: c.side, chance: +Math.min(0.985, c.p).toFixed(3), cost: c.cost, l10: c.l10, of: Math.min(10, G.length), season: [Math.round(c.se * G.length), G.length] }); }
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
