// KALSHI'S EARLY LIST (id KL1, Dec 31, v13.69): is a player on Kalshi's player list 3+ hours before his tip-off, and does that say
// something the player model does not know? Used by research/nba_prob/kalshi_list.mjs (nightly in learn.yml).
// EVERYTHING HERE WAS FIXED BEFORE THE FIRST RUN. A new number = a new id. Counting + a forward check only: no chance, pick or ticket uses it.
export const ID = 'KL1';
export const EARLY_H = 3, EARLIER_H = 6;                 // "early" = first seen on the list 3+ hours before HIS tip-off (6+ is only counted)
export const BK = [[0, 15], [15, 22], [22, 28], [28, 99]]; // usual minutes = average of his last 10 games (known before the game); as UL1
export const bk = m => BK.findIndex(([a, b]) => m >= a && m < b);
export const BKN = BK.map(([a, b]) => b === 99 ? `${a}+ min` : `${a}-${b} min`);
export const MIN_DAYS = 5, MIN_LINES = 300, F_LO = 0.6, F_HI = 1.1; // correction needs 5 earlier days and 300 earlier lines in the bucket
export const FRESH_FROM = '2026-12-31';                  // days from here were not seen when the rule was fixed
export const NEED = { fresh: 10, t: 2, dayShare: 0.6 };
export const nk = s => String(s).normalize('NFD').replace(/[^a-zA-Z]/g, '').toLowerCase();
// One saved price day (data/sports/price_moves/DATE.json.gz: lines = 'player|stat|line' -> [open point, close point, n], point[0] = hours
// before his tip-off) -> Map(player key -> hours before tip-off when he was FIRST seen on the list).
export function firstSeen(day) { const m = new Map();
  for (const [key, L] of Object.entries((day && day.lines) || {})) { const h = L && L[0] && L[0][0]; if (!(h >= 0)) continue; const p = nk(key.split('|')[0]); if (!(m.get(p) >= h)) m.set(p, h); }
  return m; }
// 'E' early (3+ h before) | 'L' late (listed, first seen under 3 h before) | 'N' never listed
export const groupOf = (seen, player) => { const h = seen.get(nk(player)); return h == null ? 'N' : h >= EARLY_H ? 'E' : 'L'; };
export const cell = () => ({ n: 0, p: 0, y: 0, pp: 0, py: 0, pl: 0, mn: 0 }); // lines, sum said, sum hit, sum said^2, sum said x hit, players, minutes tonight
export function addLine(c, p, y) { c.n++; c.p += p; c.y += y; c.pp += p * p; c.py += p * y; }
export function addCell(a, b) { for (const k of Object.keys(a)) a[k] += b[k] || 0; return a; }
// squared miss of a cell when every chance in it is multiplied by f (f = 1: the model as it is)
export const missOf = (c, f = 1) => c.n ? (f * f * c.pp - 2 * f * c.py + c.y) / c.n : null;
// Correction for one bucket on day d: hit / said of NOT-early players (late + never) in that bucket over all EARLIER days only.
// ledger = { date: { E: [cells], L: [cells], N: [cells] } }
// gs = the groups corrected: ['L', 'N'] is the rule (known 3 h before). ['N'] was ADDED AFTER THE FIRST RUN as an upper bound only ("if the
// list at tip-off were known hours before"): it can never pass anything, it only says whether the lead is worth more days.
export function factorOf(ledger, d, b, gs = ['L', 'N']) { const c = cell(); let days = 0;
  for (const [x, D] of Object.entries(ledger)) { if (x >= d) continue; days++; for (const g of gs) addCell(c, D[g][b]); }
  if (days < MIN_DAYS || c.n < MIN_LINES || !(c.p > 0)) return 1; return Math.min(F_HI, Math.max(F_LO, c.y / c.p)); }
// Forward check: on every day with a usable correction, miss of the not-early lines with and without it.
export function forward(ledger, gs = ['L', 'N']) { const rows = [];
  for (const d of Object.keys(ledger).sort()) { let n = 0, b0 = 0, b1 = 0, used = false; const f = BK.map((_, b) => factorOf(ledger, d, b, gs));
    BK.forEach((_, b) => { const c = cell(); for (const g of gs) addCell(c, ledger[d][g][b]); if (!c.n) return; if (f[b] !== 1) used = true; n += c.n; b0 += missOf(c) * c.n; b1 += missOf(c, f[b]) * c.n; });
    if (used && n) rows.push({ d, n, base: b0 / n, corr: b1 / n, f: f.map(x => +x.toFixed(3)), fresh: d >= FRESH_FROM }); }
  const sum = R => { const n = R.reduce((s, r) => s + r.n, 0); if (!n) return { days: 0, n: 0 }; const diff = R.map(r => r.base - r.corr), m = diff.reduce((s, x) => s + x, 0) / R.length;
    const sd = R.length > 1 ? Math.sqrt(diff.reduce((s, x) => s + (x - m) ** 2, 0) / (R.length - 1)) : 0;
    return { days: R.length, n, base: +(R.reduce((s, r) => s + r.base * r.n, 0) / n).toFixed(5), corr: +(R.reduce((s, r) => s + r.corr * r.n, 0) / n).toFixed(5), better: R.filter(r => r.corr < r.base).length, t: sd > 0 ? +(m / (sd / Math.sqrt(R.length))).toFixed(2) : 0 }; };
  const all = sum(rows), fresh = sum(rows.filter(r => r.fresh)), h = Math.floor(rows.length / 2), half = [sum(rows.slice(0, h)), sum(rows.slice(h))];
  const ok = fresh.days >= NEED.fresh && fresh.corr < fresh.base && all.corr < all.base && half.every(x => x.days && x.corr < x.base) && all.better >= NEED.dayShare * all.days && all.t >= NEED.t;
  const stage = fresh.days < NEED.fresh ? 'testing' : ok ? 'passed' : 'failed';
  return { stage, all, fresh, half, rows: rows.map(r => ({ d: r.d, n: r.n, base: +r.base.toFixed(5), corr: +r.corr.toFixed(5), f: r.f, fresh: r.fresh })) }; }
