// RECENT LEAGUE LEVEL (id LV1, Dec 31, v13.68): how far the whole league ran above / below the player model's forecasts over the last days.
// Used by the past test (research/nba_prob/level_test.mjs, nightly in learn.yml). Numbers fixed before the first test run; a new number = a new id.
// First run Dec 31: 0 of 3 versions passed (L7 1 of 6 periods, L14 2 of 6, L7h 4 of 6), so nothing in the live model uses this.
import { KEYS } from './prob_model.mjs';
export const ID = 'LV1', MINN = 300, LO = 0.9, HI = 1.1;
export const VERS = { L7: { w: 7, s: 1 }, L14: { w: 14, s: 1 }, L7h: { w: 7, s: 0.5 } };
const dayAdd = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
// tot = { 'YYYY-MM-DD': { n, pts: [got, forecast], reb: ..., ... } } (forecasts made BEFORE those games). Returns { stat: multiplier } for day d.
export function levelOf(tot, d, { w, s }) { const from = dayAdd(d, -w), out = {}, acc = { n: 0 }; for (const k of KEYS) acc[k] = [0, 0];
  for (const [x, T] of Object.entries(tot)) { if (x < from || x >= d) continue; acc.n += T.n; for (const k of KEYS) { acc[k][0] += T[k][0]; acc[k][1] += T[k][1]; } }
  for (const k of KEYS) out[k] = acc.n >= MINN && acc[k][1] > 0 ? Math.pow(Math.min(HI, Math.max(LO, acc[k][0] / acc[k][1])), s) : 1;
  return out; }
