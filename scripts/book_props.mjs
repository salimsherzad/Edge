// SPORTSBOOK PLAYER LINES (v12.45, Dec 16, Salim's idea: "the side the sportsbook's odds lean to is the likelier side").
// Free, no key: ESPN's public odds feed carries DraftKings' player props for every NBA game on game day: the over/under line for points,
// rebounds, assists, threes and PRA, with the price of each side. From the two prices the robot removes the bookmaker's cut and gets the
// book's own chance of the OVER. Output: data/sports/book_props.json { players: { name: { pts: [line, chance of over, over price, under price], ... } } }.
// Used by scripts/kalshi_combo.mjs as a third opinion next to the model and the player's own games. Lines of a game that has started are
// kept as they were before tip (never replaced with live odds). Run: node scripts/book_props.mjs
import fs from 'node:fs';
import { pairProps } from './kalshi_combo_lib.mjs';
const rd = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const gj = async (u) => { for (let a = 0; a < 3; a++) { try { const r = await fetch(u, { signal: AbortSignal.timeout(15000) }); if (r.ok) return await r.json(); if (r.status === 404) return null; } catch (e) { } await new Promise(z => setTimeout(z, 800 * (a + 1))); } return null; };
const OUT = 'data/sports/book_props.json', P = rd('data/sports/prob.json', null), prev = rd(OUT, null);
if (!P || !(P.games || []).length) { console.log('book props: no games'); process.exit(0); }
const keep = prev && prev.date === P.date ? prev : { games: {}, ids: {} }, ids = { ...(prev && prev.ids || {}) }, games = {}, now = +process.env.BOOK_NOW || Date.now(); // BOOK_NOW = test hook (pretend clock)
const CORE = 'https://sports.core.api.espn.com/v2/sports/basketball/leagues/nba', SITE = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba';
for (const g of P.games) { const started = Date.parse(g.time) <= now;
  if (started && keep.games[g.id]) { games[g.id] = keep.games[g.id]; continue; } if (started) continue; // no pre-game lines saved: leave it out rather than use live odds
  const od = await gj(`${CORE}/events/${g.id}/competitions/${g.id}/odds?limit=20`); const it = od && (od.items || []).find(x => x.propBets && x.provider && String(x.provider.id) === '100') || od && (od.items || []).find(x => x.propBets && !/live/i.test(x.provider && x.provider.name || ''));
  if (!it) { if (keep.games[g.id]) games[g.id] = keep.games[g.id]; continue; }
  const pb = await gj(it.propBets.$ref.replace(/^http:/, 'https:') + '&limit=1000'); if (!pb || !(pb.items || []).length) { if (keep.games[g.id]) games[g.id] = keep.games[g.id]; continue; }
  const rows = pairProps(pb.items), need = [...new Set(rows.map(r => r.id))].filter(id => !ids[id]);
  if (need.length) { const sm = await gj(`${SITE}/summary?event=${g.id}`); for (const c of (sm && sm.header && sm.header.competitions[0].competitors) || []) { const ro = await gj(`${SITE}/teams/${c.team.id}/roster`); for (const a of (ro && ro.athletes) || []) ids[a.id] = a.displayName || a.fullName; } }
  const players = {}; for (const r of rows) { const nm = ids[r.id]; if (!nm) continue; (players[nm] = players[nm] || {})[r.k] = [r.line, r.pOver, r.over, r.under]; }
  games[g.id] = { name: g.name, book: it.provider.name, at: new Date().toISOString(), players }; }
const players = {}; for (const id in games) Object.assign(players, games[id].players);
fs.writeFileSync(OUT, JSON.stringify({ updated: new Date().toISOString(), date: P.date, src: 'DraftKings player lines via ESPN (free)', note: 'player -> stat -> [over/under line, the book\'s chance of the OVER after removing its cut, over price, under price (decimal)]', count: Object.keys(players).length, games, players, ids }));
console.log('book props:', P.date, Object.keys(games).length, 'of', P.games.length, 'games,', Object.keys(players).length, 'players with lines');
