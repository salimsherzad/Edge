// PERP LAB (v12.38, Dec 14, Fable builder, target T3 NEXT 2): reads of the Bitcoin PERPETUAL FUTURE (OKX BTC-USDT-SWAP, the leveraged
// market) that Kalshi's 15-min price might not know yet. Pure rules, shared by the past-data test (research/kalshi_lead/perp_test.mjs)
// and the live paper test (scripts/lead_lab.mjs), so both always read the same thing.
// Rows = finished 1-minute bars, oldest first: [minute start (s), perp close, spot index close, perp volume (BTC), perp open].
//  - premium = how far the future trades above the spot index, in 1/10000s. Leveraged buyers push the future up first.
//    pz  = premium now minus its usual level (median of the 60 minutes before).   dp5 = premium now minus 5 minutes ago.
//  - volume: v1 = this minute's volume / the usual minute (median of the 60 before); v5 = the same for the last 5 minutes.
//    d1 = was the minute up or down; ret5 = the future's move over 5 minutes.
const med = a => { const s = [...a].sort((x, y) => x - y); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : null; };
export const prem = r => (r[1] - r[2]) / r[2] * 1e4;
export function perpRead(rows, i = rows.length - 1) {
  if (i < 60) return null; const r = rows[i]; if (r[0] - rows[i - 60][0] !== 3600) return null; // a missing minute: no read
  const base = rows.slice(i - 60, i), mp = med(base.map(prem)), mv = med(base.map(x => x[3])); if (!(mv > 0)) return null;
  let v5 = 0; for (let k = i - 4; k <= i; k++) v5 += rows[k][3];
  return { t: r[0] + 60, pz: prem(r) - mp, dp5: prem(r) - prem(rows[i - 5]), v1: r[3] / mv, d1: Math.sign(r[1] - r[4]), v5: v5 / (5 * mv), ret5: Math.log(r[1] / rows[i - 5][1]) * 1e4 }; }
// The frozen perp signals. Each returns +1 (bet UP), -1 (bet DOWN) or 0 (quiet). A changed number = a new id.
// Thresholds were set from how OFTEN each happens on 80 days of minutes (about 1 minute in 10 and 1 in 30: research/kalshi_lead/perp_test.mjs --freq), before any result was read.
export const PERPSIG = [
  { id: 'PZ-10', label: 'Futures pulled ahead of the normal price', f: x => Math.abs(x.pz) >= 1.0 ? Math.sign(x.pz) : 0 },
  { id: 'PZ-15', label: 'Futures pulled far ahead of the normal price', f: x => Math.abs(x.pz) >= 1.5 ? Math.sign(x.pz) : 0 },
  { id: 'DP-12', label: 'Futures gained on the normal price in 5 minutes', f: x => Math.abs(x.dp5) >= 1.2 ? Math.sign(x.dp5) : 0 },
  { id: 'DP-18', label: 'Futures gained a lot on the normal price in 5 minutes', f: x => Math.abs(x.dp5) >= 1.8 ? Math.sign(x.dp5) : 0 },
  { id: 'V1-35', label: 'Futures volume burst in 1 minute (3.5x usual)', f: x => x.v1 >= 3.5 ? x.d1 : 0 },
  { id: 'V1-70', label: 'Futures volume burst in 1 minute (7x usual)', f: x => x.v1 >= 7 ? x.d1 : 0 },
  { id: 'V5-30', label: 'Futures volume high for 5 minutes (3x usual)', f: x => x.v5 >= 3 ? Math.sign(x.ret5) : 0 },
  { id: 'V5-60', label: 'Futures volume high for 5 minutes (6x usual)', f: x => x.v5 >= 6 ? Math.sign(x.ret5) : 0 },
];
// OPEN INTEREST reads (one every 5 minutes). Rows: [time (s), open interest (BTC), takers' buy/sell volume ratio, accounts long/short ratio].
//  oi5 = change in open interest over the last 5 minutes, in 1/10000s (up = new leveraged positions, down = positions closed or wiped out).
//  tk = takers' buy volume / sell volume over those 5 minutes (2 = twice as much bought at the ask as sold at the bid).
// ret5 (the future's own 5-minute move, from perpRead) gives the side for the open-interest signals.
// rows[j] must be the newest row that was FINISHED at the moment of the read (Binance stamps a row with the start of its 5 minutes).
export function oiRead(rows, j, ret5) { if (j < 1 || rows[j][0] - rows[j - 1][0] !== 300 || !(rows[j - 1][1] > 0)) return null;
  return { t: rows[j][0], oi5: Math.log(rows[j][1] / rows[j - 1][1]) * 1e4, tk: rows[j][2], ret5 }; }
// Thresholds from frequency only (1 five-minute step in 10 and 1 in 30 on 79 days): research/kalshi_lead/fetch_oi.mjs.
export const OISIG = [
  { id: 'OU-14', label: 'New futures positions opened (0.14%+ in 5 min), bet the move', f: x => x.oi5 >= 14 ? Math.sign(x.ret5) : 0 },
  { id: 'OU-30', label: 'Many new futures positions opened (0.3%+ in 5 min), bet the move', f: x => x.oi5 >= 30 ? Math.sign(x.ret5) : 0 },
  { id: 'OD-14', label: 'Futures positions closed (0.14%+ in 5 min), bet the move', f: x => x.oi5 <= -14 ? Math.sign(x.ret5) : 0 },
  { id: 'OD-30', label: 'Many futures positions closed (0.3%+ in 5 min), bet the move', f: x => x.oi5 <= -30 ? Math.sign(x.ret5) : 0 },
  { id: 'TK-20', label: 'Futures takers 2x heavier on one side (5 min)', f: x => x.tk >= 2 ? 1 : x.tk > 0 && x.tk <= 0.5 ? -1 : 0 },
  { id: 'TK-27', label: 'Futures takers 2.7x heavier on one side (5 min)', f: x => x.tk >= 2.7 ? 1 : x.tk > 0 && x.tk <= 0.37 ? -1 : 0 },
];
