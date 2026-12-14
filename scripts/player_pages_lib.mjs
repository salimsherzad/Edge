// PLAYER PAGES (Target T2 item 5, v12.31, Dec 13) - the numbers behind the "tap a player" page in Sports > NBA > Model chances.
// Pure functions, no files, so scripts/selftest.mjs can check them. Runner: scripts/player_pages.mjs.
// For every player in tonight's model list: his game log (this season, padded with last season up to 20 games), his last 5 meetings with
// tonight's opponent (any season, any team he was on), which of tonight's missing teammates were also out in each past game, and how much
// tonight's opponent gives up to his position compared with the league (this season, per minute, rank 1 = gives up the most).
// Nothing here picks or changes a bet: it is history shown next to the model chance. Box scores: ESPN (tracker).
import { STAT, KEYS, pg } from './prob_model.mjs';

const played = r => !r.dnp && r.min > 0;
// one game as a short list: [date, opponent, home 1/0, started 1/0, minutes, points, rebounds, assists, threes, teammates-out bits]
const pack = (r, wo) => [r.d, r.opp, r.ha === 'H' ? 1 : 0, r.st ? 1 : 0, Math.round(r.min), r.pts || 0, r.reb || 0, r.ast || 0, r.tpm || 0, wo || 0];

// Opponent defense vs each position group, this season only: stat per minute allowed to G / F / C, compared with the league
// (pulled toward the league by 1,500 minutes like the model does). Returns Map 'TEAM|POS' -> { stat: [pct vs league, rank of 30] }.
export function defenseTable(rows, seasonStart) {
  const lg = {}, tm = {};
  for (const r of rows) { if (r.d < seasonStart || !played(r)) continue; const P = pg(r.pos);
    for (const k of KEYS) { const v = STAT[k](r); const a = lg[P + '|' + k] || (lg[P + '|' + k] = { s: 0, m: 0 }); a.s += v; a.m += r.min;
      const b = tm[r.opp + '|' + P + '|' + k] || (tm[r.opp + '|' + P + '|' + k] = { s: 0, m: 0 }); b.s += v; b.m += r.min; } }
  const teams = [...new Set(Object.keys(tm).map(x => x.split('|')[0]))], out = new Map();
  for (const P of ['G', 'F', 'C']) for (const k of KEYS) { const L = lg[P + '|' + k]; if (!L || !L.m || !L.s) continue; const lr = L.s / L.m;
    const f = teams.map(t => { const d = tm[t + '|' + P + '|' + k] || { s: 0, m: 0 }; return [t, ((d.s + lr * 1500) / (d.m + 1500)) / lr - 1]; }).sort((a, b) => b[1] - a[1]);
    f.forEach(([t, v], i) => { const key = t + '|' + P; if (!out.has(key)) out.set(key, { of: teams.length }); out.get(key)[k] = [+v.toFixed(3), i + 1]; }); }
  return out;
}

// prob = data/sports/prob.json (tonight's games / teams / players from the model). rows = every box-score row (both seasons).
export function buildPages(rows, seasonStart, prob) {
  const byP = new Map(), playedIn = new Map(); // player -> his played rows (date order); 'game|team' -> names who played
  for (const r of rows) { if (!played(r)) continue; if (!byP.has(r.p)) byP.set(r.p, []); byP.get(r.p).push(r);
    const k = r.g + '|' + r.tm; if (!playedIn.has(k)) playedIn.set(k, new Set()); playedIn.get(k).add(r.p); }
  for (const g of byP.values()) g.sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
  const def = defenseTable(rows, seasonStart), players = {};
  for (const G of (prob && prob.games) || []) for (const T of G.teams) { const O = G.teams.find(x => x !== T); if (!O) continue; const out = (T.missing || []).slice(0, 4);
    for (const p of T.players) { const all = byP.get(p.name) || []; if (!all.length) continue;
      const sea = all.filter(r => r.d >= seasonStart), old = all.filter(r => r.d < seasonStart);
      const log = old.slice(Math.max(0, old.length - Math.max(0, 20 - sea.length))).concat(sea);
      const g = log.map(r => { let wo = 0; if (r.d >= seasonStart && r.tm === T.abbr) { const s = playedIn.get(r.g + '|' + r.tm); out.forEach((n, i) => { if (n !== p.name && s && !s.has(n)) wo |= 1 << i; }); } return pack(r, wo); });
      const d = def.get(O.abbr + '|' + pg(p.pos)) || null;
      players[p.name] = { tm: T.abbr, opp: O.abbr, home: T.home ? 1 : 0, pos: pg(p.pos), out, def: d, g, vs: all.filter(r => r.opp === O.abbr).slice(-5).map(r => pack(r, 0)) }; } }
  return players;
}

// The same sums the app does for one line (kept here so the selftest can check the app's numbers): [hits, games] for each split.
export function splits(P, stat, line, seasonStart) {
  const val = x => stat === 'pra' ? x[5] + x[6] + x[7] : x[{ pts: 5, reb: 6, ast: 7, tpm: 8 }[stat]];
  const hr = a => [a.filter(x => val(x) >= line).length, a.length], sea = P.g.filter(x => x[0] >= seasonStart);
  return { l5: hr(P.g.slice(-5)), l10: hr(P.g.slice(-10)), l20: hr(P.g.slice(-20)), season: hr(sea), vs: hr(P.vs), venue: hr(sea.filter(x => x[2] === P.home)),
    without: P.out.map((n, i) => ({ name: n, r: hr(sea.filter(x => x[9] & (1 << i))) })) };
}

// KALSHI PRICE on the player page (v12.37, Dec 14). The app does the same sums for the chosen line: buying at the ask costs the ask plus
// Kalshi's fee (7% x price x (1 - price)), so the line has to hit "need" of the time just to break even. gap = model chance - need.
// bucket = the row of prob_tickets.json record.priced that holds our live record for lines like this one (same cut-offs as BUCKETS in
// scripts/prob_tickets.mjs); veto = the robot's price check (model 10+ points above the price on a 50%+ line: left out of tickets).
export const PRICE_BUCKETS = ['Model below the price', 'Model 0-5 points above', 'Model 5-10 points above', 'Model 10+ points above'];
export function priceRead(chance, ask) { if (!(ask > 0 && ask < 1)) return null; const need = ask + 0.07 * ask * (1 - ask), gap = chance - need;
  return { need, gap, bucket: gap < 0 ? 0 : gap < 0.05 ? 1 : gap < 0.1 ? 2 : 3, veto: chance >= 0.5 && gap >= 0.1 }; }
// the name key the app uses to find a player's Kalshi lines (accents, Jr./III and punctuation dropped), same as nk() in prob_tickets.mjs
export const nameKey = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\b(jr|sr|ii|iii|iv)\b/g, '').replace(/[^a-z]/g, '');
