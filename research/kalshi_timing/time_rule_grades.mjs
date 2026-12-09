// KALSHI FAVORS, GRADED (v11.68, Salim Dec 9: "do the small math, give it grades A/B/C; after the third confirmation bet the favored side").
// Windows = every 15-min BTC window; line = Coinbase price at the window open (Kalshi's strike is the CF benchmark at the open: close to it);
// result = Coinbase close at 15:00 vs the line. Segments as in the app's box: 13-12, 10-9 and 8-7 minutes left (minutes 2, 5 and 7).
// Time share above the line inside a minute is estimated from the 1-min candle (path open -> nearer extreme -> other extreme -> close,
// equal time on each leg), because 10-second history doesn't exist for 120 days; the app measures it on real 10-s candles.
// Segment side = more time above/below; a tie goes to the time-weighted average distance, then the last price. Grade from the share on
// that side: A >= 80%, B 65-79%, C 50-64%. Usage: node time_rule_grades.mjs <btc1m.json: [[t,o,h,l,c],...]>
import fs from 'fs';
const B = JSON.parse(fs.readFileSync(process.argv[2])), at = new Map(B.map(r => [r[0], r]));
function legShare(a, b, k) { // fraction of a straight leg a->b spent above k, and its mean distance
  if (a === b) return { up: a >= k ? 1 : 0, dist: a - k }; const f = (k - a) / (b - a); let up;
  if (f <= 0 || f >= 1) up = (a + b) / 2 >= k ? 1 : 0; else up = b > a ? 1 - f : f; return { up, dist: (a + b) / 2 - k }; }
function minuteShare(r, k) { const [, o, h, l, c] = r, first = Math.abs(o - l) < Math.abs(o - h) ? l : h, second = first === l ? h : l;
  const L = [legShare(o, first, k), legShare(first, second, k), legShare(second, c, k)]; return { up: L.reduce((s, x) => s + x.up, 0) / 3, dist: L.reduce((s, x) => s + x.dist, 0) / 3, last: c }; }
const SEG = [2, 5, 7]; const rows = [];
for (const r0 of B) { const w0 = r0[0]; if (w0 % 900) continue; const m = []; let ok = true; for (let i = 0; i < 15; i++) { const x = at.get(w0 + 60 * i); if (!x) { ok = false; break; } m.push(x); } if (!ok) continue;
  const k = m[0][1], res = m[14][4] >= k ? 1 : -1; if (m[14][4] === k) continue;
  const seg = SEG.map(i => { const s = minuteShare(m[i], k), d = s.up > 0.5 ? 1 : s.up < 0.5 ? -1 : s.dist > 0 ? 1 : s.dist < 0 ? -1 : s.last >= k ? 1 : -1, share = d > 0 ? s.up : 1 - s.up; return { d, share, g: share >= 0.8 ? 'A' : share >= 0.65 ? 'B' : 'C' }; });
  const sum = seg.reduce((s, x) => s + x.d, 0), d = Math.sign(sum), agree = Math.abs(sum) === 3 ? 3 : 2, grades = seg.filter(x => x.d === d).map(x => x.g).sort().join('');
  let up8 = 0; for (let i = 0; i < 8; i++) up8 += minuteShare(m[i], k).up; const old = up8 > 4 ? 1 : up8 < 4 ? -1 : (m[8][4] >= k ? 1 : -1);
  rows.push({ t: w0, d, agree, grades, nA: grades.split('').filter(x => x === 'A').length, same6: (m[8][4] >= k ? 1 : -1) === d, won: d === res, oldWon: old === res }); }
const mid = rows[Math.floor(rows.length / 2)].t, pc = a => a.length ? (100 * a.filter(x => x.won).length / a.length).toFixed(1) + '%' : '-';
const show = (nm, f) => { const a = rows.filter(f), h1 = a.filter(x => x.t < mid), h2 = a.filter(x => x.t >= mid); console.log(nm.padEnd(44), String(a.length).padStart(6), `(${(100 * a.length / rows.length).toFixed(0)}%)`.padStart(6), pc(a).padStart(7), '| halves', pc(h1).padStart(6), pc(h2).padStart(6)); return { nm, n: a.length, share: +(a.length / rows.length).toFixed(3), win: +(a.filter(x => x.won).length / a.length).toFixed(3), h1: +(h1.filter(x => x.won).length / h1.length).toFixed(3), h2: +(h2.filter(x => x.won).length / h2.length).toFixed(3) }; };
console.log(`${rows.length} windows, ${new Date(rows[0].t * 1000).toISOString().slice(0, 10)} to ${new Date(rows.at(-1).t * 1000).toISOString().slice(0, 10)}`);
console.log('old rule (more time in the first 8 min): right', (100 * rows.filter(x => x.oldWon).length / rows.length).toFixed(1) + '%');
const out = [show('majority of 3 segments (all windows)', () => true), show('3/3 agree', x => x.agree === 3), show('2/3 agree', x => x.agree === 2),
  show('3/3 AAA', x => x.agree === 3 && x.nA === 3), show('3/3 two A', x => x.agree === 3 && x.nA === 2), show('3/3 one A', x => x.agree === 3 && x.nA === 1), show('3/3 no A', x => x.agree === 3 && x.nA === 0),
  show('3/3 + same side at 6:00 left', x => x.agree === 3 && x.same6), show('3/3 + OTHER side at 6:00 left', x => x.agree === 3 && !x.same6),
  show('3/3 AAA + same side at 6:00', x => x.agree === 3 && x.nA === 3 && x.same6), show('3/3 2+ A + same side at 6:00', x => x.agree === 3 && x.nA >= 2 && x.same6), show('3/3 not AAA + same side at 6:00', x => x.agree === 3 && x.nA < 3 && x.same6),
  show('2/3 + same side at 6:00 left', x => x.agree === 2 && x.same6), show('2/3 + OTHER side at 6:00 left', x => x.agree === 2 && !x.same6)];
fs.writeFileSync(new URL('./time_rule_grades_result.json', import.meta.url), JSON.stringify({ run: new Date().toISOString(), windows: rows.length, from: rows[0].t, to: rows.at(-1).t, rows: out }, null, 1));
