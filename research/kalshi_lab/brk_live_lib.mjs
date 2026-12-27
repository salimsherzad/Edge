// BRK live check, the math (pure functions; used by brk_live_check.mjs and scripts/selftest.mjs).
// Question it answers: the live BRK paper stream is far ahead while the past-price replay of the same rules says NO EDGE. Which one is wrong?
//  1. PRICES: was the price the paper bet "paid" really on Kalshi's screen? (Kalshi's own 1-minute record of the ask, the minute before the
//     bet and at the end of the bet's minute.)
//  2. GRADING: does every result match Kalshi's settled result?
//  3. SAME WINDOWS: what did the replay do in exactly the windows the live stream ran through?
//  4. STRETCH: how often did the replay have a stretch this good in the past, and what came right after?
// Everything is counted the replay's way so the numbers compare: $10 a bet, fee rounded up, cents per contract after the fee.
export const fee1 = (n, p) => Math.ceil(0.07 * n * p * (1 - p) * 100) / 100;
export const cents = (p, win) => { const n = Math.max(1, Math.floor(10 / p)), pnl = (win ? n * (1 - p) : -n * p) - fee1(n, p); return { n, pnl, c: 100 * pnl / n }; };
const r1 = x => x == null || !isFinite(x) ? null : Math.round(x * 10) / 10, r2 = x => x == null || !isFinite(x) ? null : Math.round(x * 100) / 100;
const mean = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : null;

// live: [{ tk, side, p, t (ms), g, brk, min }]   markets: [{ t, o, res }] (settled, any order)   candles: { ticker: [[end_ts, yes ask, yes bid, yes ask low, yes bid high]] }
// replay: [[ticker, side, minute, grade, break 0/1, ask, won 0/1]] (one row a window the replay bet)
export function check(live, markets, candles, replay) {
  const M = [...markets].sort((a, b) => Date.parse(a.o) - Date.parse(b.o)), idx = new Map(M.map((m, i) => [m.t, i])), R = new Map(replay.map(x => [x[0], x]));
  const rows = []; let waiting = 0, wrong = 0, checked = 0;
  for (const x of live) { const i = idx.get(x.tk); if (i == null) { waiting++; continue; } const m = M[i], win = m.res === x.side;
    if (x.res) { checked++; if (x.res !== m.res) wrong++; }
    const ts = Math.floor(x.t / 1000), e0 = Math.floor(ts / 60) * 60, kc = candles[x.tk] || [], c0 = kc.find(c => c[0] === e0), c1 = kc.find(c => c[0] === e0 + 60);
    const ask = c => c && c[1] && c[2] ? (x.side === 'yes' ? c[1] : +(1 - c[2]).toFixed(3)) : null, low = c => !c ? null : x.side === 'yes' ? c[3] : c[4] ? +(1 - c[4]).toFixed(3) : null;
    rows.push({ ...x, i, win, day: new Date(Date.parse(m.o)).toISOString().slice(0, 10), a0: ask(c0), a1: ask(c1), l1: low(c1), rp: R.get(x.tk) || null }); }
  if (!rows.length) return { live: { bets: 0, waiting }, verdict: 'EARLY', plain: 'No settled live BRK bets to check yet.' };
  rows.sort((a, b) => a.t - b.t);
  const cs = (a, pf) => r2(mean(a.map(r => cents(pf(r), r.win).c))), wp = a => a.length ? r1(100 * a.filter(r => r.win).length / a.length) : null;
  const days = [...new Set(rows.map(r => r.day))].sort();
  const liveOut = { bets: rows.length, waiting, from: days[0], to: days.at(-1), days: days.length, winPct: wp(rows), avgPaid: r1(100 * mean(rows.map(r => r.p))), cents: cs(rows, r => r.p), flat10: r2(rows.reduce((s, r) => s + cents(r.p, r.win).pnl, 0)) };
  // 1. prices
  const pr = rows.filter(r => r.a0 != null && r.a1 != null), notThere = pr.filter(r => r.p < Math.min(r.a0, r.l1 ?? r.a0) - 0.005);
  const price = { n: pr.length, paid: r1(100 * mean(pr.map(r => r.p))), askBefore: r1(100 * mean(pr.map(r => r.a0))), askMinuteEnd: r1(100 * mean(pr.map(r => r.a1))), cheaperThanRecord: notThere.length,
    centsPaid: cs(pr, r => r.p), centsAskBefore: cs(pr, r => r.a0), centsMinuteEnd: cs(pr.filter(r => r.a1 > 0.02 && r.a1 < 0.99), r => r.a1) };
  price.ok = pr.length > 0 && price.paid >= price.askBefore - 1; // on average within 1c of Kalshi's own record: the paper price was really there
  // 3. same windows
  const i0 = rows[0].i, i1 = Math.max(...rows.map(r => r.i)), span = M.slice(i0, i1 + 1), liveTk = new Map(rows.map(r => [r.tk, r]));
  const rIn = span.filter(m => R.has(m.t)).map(m => R.get(m.t)), rc = a => r2(mean(a.map(x => cents(x[5], !!x[6]).c)));
  const both = rows.filter(r => r.rp && r.rp[1] === r.side), opp = rows.filter(r => r.rp && r.rp[1] !== r.side), lo = rows.filter(r => !r.rp), ro = rIn.filter(x => !liveTk.has(x[0]));
  const same = { windows: span.length, liveBets: rows.length, replayBets: rIn.length, replayCents: rc(rIn), replayWinPct: rIn.length ? r1(100 * rIn.filter(x => x[6]).length / rIn.length) : null,
    replayFlat10: r2(rIn.reduce((s, x) => s + cents(x[5], !!x[6]).pnl, 0)),
    both: { n: both.length, liveCents: cs(both, r => r.p), replayCents: rc(both.map(r => r.rp)) }, opposite: { n: opp.length, liveCents: cs(opp, r => r.p), replayCents: rc(opp.map(r => r.rp)) },
    liveOnly: { n: lo.length, cents: cs(lo, r => r.p) }, replayOnly: { n: ro.length, cents: rc(ro) } };
  // by day (newest 10)
  const rDay = new Map(); for (const m of span) { const x = R.get(m.t); if (!x) continue; const d = new Date(Date.parse(m.o)).toISOString().slice(0, 10); (rDay.get(d) || rDay.set(d, []).get(d)).push(x); }
  const byDay = days.slice(-10).map(d => { const a = rows.filter(r => r.day === d), b = rDay.get(d) || []; return { day: d, bets: a.length, winPct: wp(a), liveCents: cs(a, r => r.p), replayBets: b.length, replayCents: rc(b) }; });
  // 4. stretch: blocks of the same number of windows in the replay's past (before the live stream started), every 4 hours
  const W = span.length, cOf = M.map(m => { const x = R.get(m.t); return x ? cents(x[5], !!x[6]).c : null; });
  const blk = (s, e) => { let sum = 0, n = 0; for (let q = s; q < e; q++) if (cOf[q] != null) { sum += cOf[q]; n++; } return n >= Math.max(10, W / 4) ? sum / n : null; };
  let st = 0, good = 0; const after = [];
  if (W >= 48 && same.replayCents != null) for (let s = 0; s + W <= i0; s += 16) { const c = blk(s, s + W); if (c == null) continue; st++; if (c >= same.replayCents) { good++; if (s + 2 * W <= i0) { const nx = blk(s + W, s + 2 * W); if (nx != null) after.push(nx); } } }
  const stretch = { windows: W, hours: Math.round(W / 4), replayNow: same.replayCents, past: st, asGood: good, asGoodPct: st ? r1(100 * good / st) : null, after: after.length, afterCents: r2(mean(after)), afterPosPct: after.length ? r1(100 * after.filter(x => x > 0).length / after.length) : null };
  // verdict
  const gap = both.length ? same.both.liveCents - same.both.replayCents : null;
  const verdict = rows.length < 100 ? 'EARLY' : !price.ok ? 'PAPER PRICE TOO KIND' : wrong > 0 ? 'GRADING MISMATCH' : liveOut.cents <= 0 ? 'LOSING LIKE THE TEST'
    : same.replayCents > 0 && (gap == null || gap < 5) ? 'GOOD STRETCH' : 'LIVE AHEAD OF THE TEST';
  const sg = x => (x > 0 ? '+' : '') + x + 'c', dd = Math.round(W / 96 * 10) / 10;
  const plain = verdict === 'EARLY' ? `Only ${rows.length} settled live bets so far; the check needs 100.`
    : verdict === 'PAPER PRICE TOO KIND' ? `The paper bets "paid" ${price.paid}c on average but Kalshi's own record shows ${price.askBefore}c the minute before: the paper result is too good. At the recorded price the live bets made ${sg(price.centsAskBefore)} a contract.`
    : verdict === 'GRADING MISMATCH' ? `${wrong} live results do not match Kalshi's settled result: the paper balance is wrong until this is fixed.`
    : verdict === 'LOSING LIKE THE TEST' ? `Live bets are at ${sg(liveOut.cents)} a contract, the same story as the past test.`
    : verdict === 'GOOD STRETCH' ? `The paper prices are real and the results match Kalshi. The past test made money in the same ${dd} days too (${sg(same.replayCents)} a contract; live ${sg(liveOut.cents)}). So this is a good stretch for these rules, not a new edge: ${stretch.past ? `about ${Math.round(stretch.asGoodPct)} in 100 past stretches of this length were as good or better${stretch.after ? `, and the stretch right after them averaged ${sg(stretch.afterCents)}` : ''}.` : 'not enough past data to say how rare.'}`
    : `The paper prices are real, yet live bets (${sg(liveOut.cents)} a contract) are ahead of the past test in the same windows (${sg(same.replayCents)}). Something the live robot sees (the live trade tape) may help: a lead to keep watching, not proof.`;
  return { live: liveOut, price, grading: { checked, wrong }, same, byDay, stretch, verdict, plain };
}
// ledger merge: keep every live BRK bet ever seen (the robot's own list only keeps the newest 600 bets of all rules)
export function mergeLedger(old, lab) { const have = new Map((old || []).map(x => [x[0], x]));
  for (const b of lab) if (b.rule === 'BRK' && b.ticker && b.side && b.price > 0 && b.t) have.set(b.ticker, [b.ticker, b.side, b.price, b.t, b.grade || '', b.brk ? 1 : 0, b.minute ?? null, b.result || null, b.checks ? Object.values(b.checks).filter(Boolean).length : (have.get(b.ticker)?.[8] ?? null)]); // v13.40: [8] = checks passed (2-4 of 4)
  return [...have.values()].sort((a, b) => a[3] - b[3]); }
