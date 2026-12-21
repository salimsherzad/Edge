// READY METER (v12.43, Dec 15; Salim Dec 14: "is the robot ready?" + "size grows with the balance").
// One pure function: reads the practice robot's own record (data/robot.json) and answers, in plain rows, whether the
// Coinbase robot passes (1) the team board's go-live list and (2) the stricter honesty checks Vision asked for
// (profit without the single best trade, profit from the signals that still trade, each live signal on its own).
// The robot writes the answer to summary.ready on every run (scripts/robot.mjs); the app shows it on the Trade tab.
// DISPLAY ONLY: nothing here opens, sizes or closes a trade, and "ready" never switches real money on (Salim's call).
export const READY_RULES = { trades: 20, days: 5, zoneRate: 0.6, maxDrop: 0.2, errDays: 3, sigTrades: 20, kalshiBets: 20 };
const r2 = x => +(+x || 0).toFixed(2), sum = a => a.reduce((s, x) => s + (x.pnl || 0), 0);
const med = a => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const usd = x => (x < 0 ? '-$' : '+$') + Math.abs(x).toFixed(2), NAME = { zone: 'Zone', crowd: 'Crowd', rules: 'Rules' };
// "replayed" = closed before it was opened (an old signal booked late): left out of every count, as the go-live check does.
export const isClean = x => !(x.exitT && x.opened && x.exitT * 1000 < x.opened);

// v12.60: Zone's PAST TEST, replayed honestly (research/zone_coins/test.mjs -> data/zone_coins_test.json, re-run every night): the fill
// candle is replayed on 1-minute candles so a target made before the order filled is not counted as a win. Row only when the file is there.
export function zoneTestRow(Z) { const b = Z && (Z.coins || []).find(c => c.id === 'BTC'), h = b && b.m1, u = b && b.usd; if (!h || !u || !u.m1) return [];
  return [{ id: 'zonetest', g: 'honest', label: 'Zone still earns in the past test when every fill is replayed minute by minute', ok: !!h.pass,
    val: `${h.n} trades in ${b.days} days: won ${h.win}%, ${u.m1.avg < 0 ? '-$' : '+$'}${Math.abs(u.m1.avg)} a trade per Bitcoin after cost (the old count said ${b.robot.win}%, +$${u.robot.avg})` }]; }

// v12.89: CROWD's PAST TEST on the three years it had never seen (research/crowd_years.mjs -> data/crowd_years.json). Row only when the file is there.
export function crowdYearsRow(C) { const u = C && C.versions && C.versions['Crowd 24h (LIVE)'] && C.versions['Crowd 24h (LIVE)'].unseen; if (!u || !C.A) return [];
  return [{ id: 'crowdyears', g: 'honest', label: 'Crowd also earns on the 3 earlier years it was never tested on', ok: !!C.A.holdsUp,
    val: `${u.n.toLocaleString('en-US')} trades, ${u.won}% won, ${u.per < 0 ? '-$' : '+$'}${Math.abs(u.per)} a trade per Bitcoin after cost, up in ${C.A.periodsUp} of 6 half-years` }]; }

export function readyMeter(L, now, opt = {}) {
  const R = READY_RULES, risk = opt.risk ?? 0.02, retired = opt.retired || { rules: 1 }, start = L.start || 500;
  const all = (L.closed || []).filter(x => x && typeof x.pnl === 'number'), clean = all.filter(isClean);
  const pnl = sum(clean), first = Math.min(...clean.map(x => x.opened || x.t * 1000)), last = Math.max(...clean.map(x => (x.exitT || 0) * 1000 || x.opened || 0));
  const days = clean.length ? Math.max(0, (last - first) / 864e5) : 0;
  let peak = start, bal = start, drop = 0; for (const x of all) { bal = typeof x.balanceAfter === 'number' ? x.balanceAfter : bal + x.pnl; if (bal > peak) peak = bal; drop = Math.max(drop, (peak - bal) / peak); }
  const best = clean.reduce((b, x) => !b || x.pnl > b.pnl ? x : b, null), noBest = pnl - (best ? best.pnl : 0);
  const sigs = [...new Set(clean.map(x => x.sig))].filter(Boolean), liveSigs = ['zone', 'crowd', ...sigs.filter(s => s !== 'zone' && s !== 'crowd' && !retired[s])].filter(s => !retired[s]);
  const per = s => { const c = clean.filter(x => x.sig === s), p = sum(c), b = c.length ? Math.max(...c.map(x => x.pnl)) : 0;
    return { sig: s, name: NAME[s] || s, n: c.length, won: c.filter(x => x.pnl > 0).length, pnl: r2(p), best: r2(b), noBest: r2(p - b), need: Math.max(0, R.sigTrades - c.length) }; };
  const S = liveSigs.map(per), old = sigs.filter(s => retired[s]).map(per), zone = S.find(x => x.sig === 'zone') || per('zone');
  const livePnl = S.reduce((a, x) => a + x.pnl, 0), lost = (L.dropped || []).filter(x => now - (x.at || 0) < R.errDays * 864e5).length;
  const rows = [
    { id: 'trades', g: 'rule', label: `${R.trades}+ finished trades over ${R.days}+ days`, ok: clean.length >= R.trades && days >= R.days, val: `${clean.length} trades, ${Math.round(days)} days` },
    { id: 'profit', g: 'rule', label: 'In profit after costs', ok: pnl > 0, val: usd(pnl) },
    { id: 'zone', g: 'rule', label: `Zone signal wins ${R.zoneRate * 100}%+`, ok: zone.n > 0 && zone.won / zone.n >= R.zoneRate, val: zone.n ? `${Math.round(zone.won / zone.n * 100)}% (${zone.won} of ${zone.n})` : 'no trades yet' },
    { id: 'drop', g: 'rule', label: `Worst drop under ${R.maxDrop * 100}%`, ok: drop < R.maxDrop, val: (drop * 100).toFixed(1) + '%' },
    { id: 'lost', g: 'rule', label: `No trade lost track of in ${R.errDays} days`, ok: lost === 0, val: lost ? lost + ' dropped' : 'none' },
    { id: 'nobest', g: 'honest', label: 'Still in profit without the one best trade', ok: clean.length > 1 && noBest > 0, val: best ? `${usd(noBest)} (best trade: ${NAME[best.sig] || best.sig} ${usd(best.pnl)})` : 'no trades yet' },
    { id: 'live', g: 'honest', label: `Signals still trading (${S.map(x => x.name).join(' + ')}) in profit together`, ok: livePnl > 0, val: usd(livePnl) + (old.length ? ` (retired ${old.map(x => x.name + ' ' + usd(x.pnl)).join(', ')} not counted)` : '') },
    ...S.map(x => ({ id: 'sig:' + x.sig, g: 'honest', label: `${x.name}: ${R.sigTrades}+ trades and in profit without its best trade`, ok: x.n >= R.sigTrades && x.pnl > 0 && x.noBest > 0,
      val: x.n ? `${x.n} trades, ${usd(x.pnl)}, without its best ${usd(x.noBest)}` + (x.need ? `, ${x.need} more trades needed` : '') : `no trades yet, ${x.need} needed` })),
    ...crowdYearsRow(opt.crowdYears), ...zoneTestRow(opt.zoneTest) ];
  const pass = rows.filter(x => x.ok).length, rulePass = rows.filter(x => x.g === 'rule' && x.ok).length, ruleN = rows.filter(x => x.g === 'rule').length;
  const k = (L.summary || {}).kalshi || null, kal = k && k.n != null ? { n: k.n, pnl: r2(k.pnl), ok: k.n >= R.kalshiBets && k.pnl > 0 } : null;
  // SIZE: the robot risks a fixed share of whatever the balance is, so the dollars grow (and shrink) with it by themselves.
  const recent = clean.filter(x => !retired[x.sig] && x.size && x.e && typeof x.balanceAfter === 'number').slice(-20), lev0 = med(recent.map(x => x.size * x.e / (x.balanceAfter - x.pnl))), lev = lev0 == null ? null : +lev0.toFixed(1);
  const b = typeof L.balance === 'number' ? L.balance : start, ex = [b, ...[1000, 2000, 5000, 10000, 20000, 50000].filter(v => v > b * 1.2).slice(0, 2)];
  const size = { riskPct: risk, lev, levN: recent.length, rows: ex.map(v => ({ bal: Math.round(v), risk: r2(v * risk), pos: lev == null ? null : Math.round(v * lev) })) };
  return { at: new Date(now).toISOString(), ready: pass === rows.length, pass, of: rows.length, rulePass, ruleN, trades: clean.length, replayed: all.length - clean.length, days: +days.toFixed(1),
    pnl: r2(pnl), noBest: r2(noBest), livePnl: r2(livePnl), drop: +drop.toFixed(4), rows, signals: S, retired: old, kalshi: kal, size,
    note: 'Practice money. Rows 1-' + ruleN + ' are the team board go-live list; the rest are the stricter checks (no single lucky trade, each live signal on its own). Robot errors and Vision objections are judged in the nightly summary. Real money is always Salim\'s decision.' };
}
