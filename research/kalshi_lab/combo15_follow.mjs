// DO THE 15-MINUTE MARKETS FOLLOW EACH OTHER? (v13.07, Dec 23; first past check for the combo bettor, scripts/combo15_lib.mjs)
// Run: node research/kalshi_lab/combo15_follow.mjs   Output: research/kalshi_lab/combo15_follow.json   (public Kalshi results only, ~1 minute)
// For each of the 28 fifteen-minute markets: the results (up / down) of its newest settled windows. Then, per group, on the windows where
// every market of the group has a result: how often each market ended on its leader's side, and how often the WHOLE group ended one way.
// This is the "one arrow, many targets" claim measured with NO prices: it says how linked the results are, not whether a combo pays.
// (A coin-flip group of n independent markets would all agree in 2 x 0.5^n of windows: 5 markets 6%, 9 markets 0.4%.)
import fs from 'node:fs'; import { GROUPS, SERIES } from '../../scripts/combo15_lib.mjs';
const K = 'https://api.elections.kalshi.com/trade-api/v2', sleep = ms => new Promise(r => setTimeout(r, ms)), PAGES = +(process.env.PAGES || 2);
async function get(path) { for (let i = 0; i < 5; i++) { await sleep(260); try { const r = await fetch(K + path); if (r.status === 429) { await sleep(2000 * (i + 1)); continue; } if (!r.ok) return null; return await r.json(); } catch (e) { await sleep(1000); } } return null; }
const R = {}; // series -> { closeTime: 'yes' | 'no' }
for (const s of SERIES) { R[s] = {}; let cursor = ''; for (let p = 0; p < PAGES; p++) { const j = await get(`/markets?series_ticker=${s}&status=settled&limit=1000${cursor ? '&cursor=' + cursor : ''}`); if (!j) break; for (const m of j.markets || []) if (m.result === 'yes' || m.result === 'no') R[s][m.close_time] = m.result; cursor = j.cursor; if (!cursor || !(j.markets || []).length) break; }
  process.stdout.write(s.replace('KX', '').replace('15M', '') + ' ' + Object.keys(R[s]).length + ' | '); }
const dir = (g, s, r) => (r === 'yes' ? 1 : -1) * (g.inv && g.inv.includes(s) ? -1 : 1), pct = (a, b) => b ? +(100 * a / b).toFixed(1) : null;
const out = { ran: new Date().toISOString(), note: 'Results only, no prices: how linked the 15-minute markets are. Not a profit test.', groups: {} };
for (const [gk, g] of Object.entries(GROUPS)) { if (g.legs.length < 2) continue; const times = Object.keys(R[g.lead]).filter(t => g.legs.every(s => R[s][t])).sort(); const rows = g.legs.filter(s => s !== g.lead).map(s => { const n = times.length, same = times.filter(t => dir(g, s, R[s][t]) === dir(g, g.lead, R[g.lead][t])).length; return { s, n, followPct: pct(same, n) }; });
  const all = times.filter(t => { const d = g.legs.map(s => dir(g, s, R[s][t])); return d.every(x => x === d[0]); }).length, up = times.filter(t => R[g.lead][t] === 'yes').length;
  // halves: is the link the same in the older and the newer half?
  const h = times.length >> 1, allIn = ts => pct(ts.filter(t => { const d = g.legs.map(s => dir(g, s, R[s][t])); return d.every(x => x === d[0]); }).length, ts.length);
  out.groups[gk] = { name: g.name, lead: g.lead, markets: g.legs.length, windows: times.length, from: times[0] || null, to: times[times.length - 1] || null, leaderUpPct: pct(up, times.length), allSamePct: pct(all, times.length), allSameHalves: [allIn(times.slice(0, h)), allIn(times.slice(h))], ifNoLinkPct: +(100 * 2 * 0.5 ** g.legs.length).toFixed(1), rows };
  console.log(`\n${g.name}: ${times.length} windows (${(times[0] || '').slice(0, 10)} -> ${(times[times.length - 1] || '').slice(0, 10)}) | all ${g.legs.length} the same way ${out.groups[gk].allSamePct}% (halves ${out.groups[gk].allSameHalves.join(' / ')}; no link would be ${out.groups[gk].ifNoLinkPct}%) | follow leader: ${rows.map(r => r.s.replace('KX', '').replace('15M', '') + ' ' + r.followPct + '%').join(', ')}`); }
// everything together: windows where all four groups' leaders have a result -> do the group leaders agree? (crypto vs gold vs rates vs dollar)
fs.writeFileSync(new URL('./combo15_follow.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
