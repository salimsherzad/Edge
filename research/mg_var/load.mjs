// Shared file readers for the leader-gap order test (rules: scripts/mg_var_lib.mjs). Data dir: research/mg_var/data (not committed).
import fs from 'node:fs'; import { fillSeconds } from '../../scripts/mg_var_lib.mjs';
export const DIR = process.env.DIR || new URL('./data', import.meta.url).pathname;
export const dayAdd = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
// Leader (OKX close of every second) and Coinbase (last trade of every second) for one UTC day, or null when a file is missing / thin.
export function prices(d) { const fb = `${DIR}/okx/${d}.json`, fc = `${DIR}/cb/${d}.json`; if (!fs.existsSync(fb) || !fs.existsSync(fc)) return null;
  const B = JSON.parse(fs.readFileSync(fb, 'utf8')), C = JSON.parse(fs.readFileSync(fc, 'utf8')); if (!B.ok || B.s.length < 80000 || !C.ok || C.s.length < 40000) return null;
  return { lead: fillSeconds(B.s), cb: fillSeconds(C.s, C.first), cbSeconds: C.s.length }; }
export const secOfDay = (t, d) => Math.round(t - Date.parse(d + 'T00:00:00Z') / 1000);
