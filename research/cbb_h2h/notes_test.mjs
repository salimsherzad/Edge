// COLLEGE NOTES TEST (T0, Dec 30): do the college "what changed" notes really happen?
// Run: node research/cbb_h2h/notes_test.mjs   (a second or two; reads data/sports/cbb/box, writes nothing)
// The rule and the conditions live in scripts/cbb_notes_lib.mjs (written before the first run). The sports robot runs the same code every
// run inside scripts/cbb_h2h.mjs and writes the result into data/sports/cbb_h2h.json ('measured'), so the verdicts grow with the files.
import { readBox } from '../../scripts/cbb_box.mjs';
import { measureNotes, NP } from '../../scripts/cbb_notes_lib.mjs';
const B = readBox(), games = Object.values(B.games), t0 = Date.now(), M = measureNotes(games);
console.log(`${M.games} games on file, ${M.subjects} player-games with a card, ${M.from} -> ${M.to}, ${NP} periods ending ${M.periodEnds.join(' / ')} (${Date.now() - t0} ms)`);
console.log(M.rule + '\n');
for (const r of M.rows) console.log(`${r.id.padEnd(9)} ${r.k.padEnd(3)} n ${String(r.n).padStart(5)}  ${(r.pct > 0 ? '+' : '') + r.pct}%`.padEnd(34) + `periods [${r.per.map(p => p == null ? 'few' : (p > 0 ? '+' : '') + p).join(', ')}]  same way ${r.ok}/${NP}  beyond ${r.luck}% of random  -> ${r.verdict.toUpperCase()}   (${r.name}; card color before: ${r.dir > 0 ? 'green' : r.dir < 0 ? 'red' : 'grey'})`);
