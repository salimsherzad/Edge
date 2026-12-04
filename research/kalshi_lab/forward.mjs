// KALSHI LAB, step 4: the real proof. Every rule in candidates.json is graded ONLY on markets that opened after it was frozen.
// Promotion to the Kalshi DEMO lab needs: 150+ forward bets, positive after fees, and positive in each forward fortnight.
import fs from 'fs'; import { sim, stat, name } from './rules.mjs';
const D = new URL('./data/', import.meta.url).pathname, R = JSON.parse(fs.readFileSync(D + 'feats.json')).sort((a, b) => a.t - b.t);
const CF = new URL('./candidates.json', import.meta.url), cands = fs.existsSync(CF) ? JSON.parse(fs.readFileSync(CF)) : [];
const rep = cands.map(c => { const fz = Date.parse(c.frozen) / 1000, xs = sim(R.filter(r => r.t >= fz), c.rule), s = stat(xs);
  const fort = []; for (let t = fz; t < (R.at(-1)?.t || fz); t += 14 * 86400) fort.push(stat(xs.filter(x => x.t >= t && x.t < t + 14 * 86400)));
  const ready = s.n >= 150 && s.avg > 0 && fort.every(f => f.n === 0 || f.avg > 0);
  return { id: c.id, rule: name(c.rule), frozen: c.frozen, backtest: c.backtest, forward: s, fortnights: fort.map(f => +(f.avg * 100).toFixed(1)), status: ready ? 'READY for demo' : s.n < 150 ? 'collecting' : 'failed' }; });
fs.writeFileSync(new URL('./forward_report.json', import.meta.url), JSON.stringify({ run: new Date().toISOString(), rep }, null, 1));
for (const r of rep) console.log(r.id.padEnd(4), r.status.padEnd(15), `forward ${r.forward.n} bets ${(r.forward.avg * 100).toFixed(1)}c/bet ${Math.round(r.forward.win * 100)}% won | ${r.rule}`);
