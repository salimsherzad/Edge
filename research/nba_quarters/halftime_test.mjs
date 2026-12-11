// HALFTIME TEST (Salim, Dec 11: "everything proven with the record"). Question: after a HOT or SLOW first half, what does a player's
// second half really look like? Walk-forward: his "normal" first/second half = averages from his EARLIER games only (5+ needed).
// Hot first half = 1H at least 1.3x his normal 1H; slow = at most 0.6x. Then compare his actual 2H with his normal 2H, and check two
// simple live-line guesses: "pace" (final = 2 x first half) and "normal rest" (final = first half + his normal second half).
// Data: ESPN play-by-play, this season (research/nba_quarters/pbp_cache.json + tracker box scores). Run from repo root.
import fs from 'fs';
const rows = JSON.parse(fs.readFileSync('data/sports/tracker/games.json')).rows.filter(r => !r.dnp && r.min >= 15).sort((a, b) => a.d.localeCompare(b.d));
const C = JSON.parse(fs.readFileSync('research/nba_quarters/pbp_cache.json'));
const K = ['pts', 'reb', 'ast'], MINV = { pts: 10, reb: 4, ast: 3 }, hist = {}, R = {};
for (const r of rows) { const q = C[r.g] && C[r.g][r.p]; if (!q) continue; const h = hist[r.p] ||= [];
  K.forEach((k, i) => { const h1 = (q[1] ? q[1][i] : 0) + (q[2] ? q[2][i] : 0), tot = r[k], h2 = tot - h1;
    if (h.length >= 5) { const n1 = h.reduce((s, x) => s + x[i][0], 0) / h.length, n2 = h.reduce((s, x) => s + x[i][1], 0) / h.length;
      if (n1 + n2 >= MINV[k]) { const st = h1 >= 1.3 * n1 ? 'hot' : h1 <= 0.6 * n1 ? 'slow' : 'normal'; const o = (R[k + '|' + st] ||= { n: 0, h2: 0, n2: 0, underPace: 0, underRest: 0, overRest: 0, half1: [] });
        o.n++; o.h2 += h2; o.n2 += n2; if (tot < 2 * h1) o.underPace++; if (tot < h1 + n2) o.underRest++; if (tot > h1 + n2) o.overRest++;
        o.half1.push(r.d); } } });
  h.push(K.map((k, i) => { const h1 = (q[1] ? q[1][i] : 0) + (q[2] ? q[2][i] : 0); return [h1, r[k] - h1]; })); }
const out = {}; for (const [key, o] of Object.entries(R)) { const d = o.half1.sort(), mid = d[Math.floor(d.length / 2)];
  out[key] = { games: o.n, secondHalf: +(o.h2 / o.n).toFixed(2), normalSecondHalf: +(o.n2 / o.n).toFixed(2), ratio: +((o.h2 / o.n2)).toFixed(3),
    finalUnderPaceLine: +(o.underPace / o.n).toFixed(3), finalUnderNormalRest: +(o.underRest / o.n).toFixed(3), finalOverNormalRest: +(o.overRest / o.n).toFixed(3) }; }
// split-half check: same numbers on the first and second half of the dates
const split = {}; for (const part of [0, 1]) { const dates = [...new Set(rows.map(r => r.d))].sort(), cut = dates[Math.floor(dates.length / 2)];
  const H = {}, RR = {}; for (const r of rows) { if ((r.d >= cut) !== !!part) { } const q = C[r.g] && C[r.g][r.p]; if (!q) continue; const h = H[r.p] ||= [];
    K.forEach((k, i) => { const h1 = (q[1] ? q[1][i] : 0) + (q[2] ? q[2][i] : 0), h2 = r[k] - h1; if (h.length >= 5 && ((r.d >= cut) === !!part)) { const n1 = h.reduce((s, x) => s + x[i][0], 0) / h.length, n2 = h.reduce((s, x) => s + x[i][1], 0) / h.length;
      if (n1 + n2 >= MINV[k] && h1 >= 1.3 * n1) { const o = (RR[k] ||= { n: 0, h2: 0, n2: 0, up: 0 }); o.n++; o.h2 += h2; o.n2 += n2; if (r[k] < 2 * h1) o.up++; } } });
    h.push(K.map((k, i) => { const h1 = (q[1] ? q[1][i] : 0) + (q[2] ? q[2][i] : 0); return [h1, r[k] - h1]; })); }
  split[part ? 'later' : 'earlier'] = Object.fromEntries(Object.entries(RR).map(([k, o]) => [k, { hotGames: o.n, ratio: +(o.h2 / o.n2).toFixed(3), finalUnderPaceLine: +(o.up / o.n).toFixed(3) }])); }
const res = { updated: new Date().toISOString(), method: 'walk-forward; hot 1H >= 1.3x his normal 1H, slow <= 0.6x; players 15+ min', results: out, splitCheck: split };
fs.writeFileSync('research/nba_quarters/halftime_test.json', JSON.stringify(res, null, 1)); console.log(JSON.stringify(res, null, 1));
