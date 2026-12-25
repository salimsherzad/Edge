// OUR CALL FOR THE 15-MINUTE BOARD (v13.26, Dec 25, Salim: "predict where the round closes from our own read of all the confluences; I can
// already see Kalshi's price in Kalshi"). The robot's BRK rule is exactly that: a broken supply / demand zone + buyers or sellers pressing
// + the last candles + the 15-minute trend + the side of the target, called between minute 2 and 10 of a Bitcoin round, with a live paper
// record of every call. Until now it was only inside the robot's books. This turns the robot's file into one small object for the board:
// what we call THIS round (UP / DOWN / no call), why, and how the calls have done. Pure function: no network, no orders, nothing changed.
const r2 = v => +(+v).toFixed(2), r4 = v => +(+v).toFixed(4);
export const fee1 = p => Math.ceil(0.07 * p * (1 - p) * 100 - 1e-9) / 100; // Kalshi's fee for one contract, rounded up
export function parseWhy(why) { const s = String(why || ''), d = s.match(/BRK: (UP|DOWN)/), k = s.match(/(\d)\/4: ([^|]+)/), z = s.match(/(supply|demand) \$([\d,]+)-\$([\d,]+) broken/), checks = {};
  if (k) for (const w of k[2].trim().split(/\s+/)) { const m = w.match(/^([+-])(\w+)$/); if (m) checks[m[2]] = m[1] === '+'; }
  return { side: d ? (d[1] === 'UP' ? 'up' : 'down') : null, ok: k ? +k[1] : null, checks, zone: z ? { kind: z[1], lo: z[2], hi: z[3] } : null }; }
export function brkCall(L, nowMs) { const now = nowMs || Date.now(), round = Math.floor(now / 900e3) * 900e3, min = (now - round) / 60e3;
  const LB = (L && L.kalshi && L.kalshi.lab) || { open: [], closed: [] }, all = (LB.open || []).concat(LB.closed || []).filter(b => b.rule === 'BRK');
  const cur = all.find(b => b.t >= round && b.t <= now && Date.parse(b.close) > now), log = ((L && L.brkLog) || []).filter(e => e.t >= round && e.t <= now).pop(), N = (L && L.brkNow) || {}, last = N.last && N.last.t >= round && N.last.t <= now ? N.last : null;
  const out = { t: Math.round(now / 1000), round: round / 1000, close: round / 1000 + 900, state: 'wait' };
  if (cur) { const p = parseWhy(cur.why); Object.assign(out, { state: 'call', side: cur.side === 'yes' ? 'up' : 'down', grade: cur.grade, minute: cur.minute, price: cur.price, checks: cur.checks || p.checks, zone: p.zone }); }
  else if (log && !log.bet) { const p = parseWhy(log.why); Object.assign(out, { state: 'skip', skip: log.skip || 'coin flip', lean: p.side, ok: p.ok, checks: p.checks, zone: p.zone }); }
  else if (min >= 10.5) Object.assign(out, { state: 'skip', skip: 'no call this round' });
  else if (min >= 2 && last) { const p = parseWhy(last.why); Object.assign(out, { state: 'looking', lean: p.side, ok: p.ok, checks: p.checks, zone: p.zone, minute: last.minute }); }
  else if (min >= 2) out.state = 'looking';
  // the record: every settled call since the test began (the robot's own count) + what is still on file, bet by bet
  const done = all.filter(b => b.pnl != null && (b.result === 'yes' || b.result === 'no')).sort((a, b) => a.t - b.t);
  const rec = { n: N.settledBets || done.length, won: N.won != null ? N.won : done.filter(b => b.won).length, since: N.since ? new Date(N.since).toISOString().slice(0, 10) : null };
  if (done.length) { const pc = done.map(b => (b.won ? 1 : 0) - b.price - fee1(b.price)), half = Math.floor(done.length / 2), mean = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0;
    rec.file = { n: done.length, won: done.filter(b => b.won).length, price: r4(mean(done.map(b => b.price))), need: r4(mean(done.map(b => b.price + fee1(b.price)))), per: r4(mean(pc)), half: [r4(mean(pc.slice(0, half))), r4(mean(pc.slice(half)))], from: new Date(done[0].t).toISOString().slice(0, 10) };
    rec.grades = {}; for (const b of done) { const g = rec.grades[b.grade] ||= { n: 0, won: 0 }; g.n++; if (b.won) g.won++; }
    rec.last = done.slice(-12).map(b => ({ s: b.side === 'yes' ? 'u' : 'd', w: b.won ? 1 : 0 })); }
  const D = N.demo && N.demo.check; if (D && D.n) rec.demo = { n: D.n, won: D.won, pnl: N.demo.pnl != null ? r2(N.demo.pnl) : null, result: D.result || null };
  out.rec = rec;
  // v13.27 THE ROUND BEFORE IT OPENS: the robot's next-round call (engine.js nextCall: size of this round's move, RSI, zones, with the
  // 15-minute / 1-hour trend, structure and volume pressure as confluences). pre = the call that was frozen for THIS round before it opened;
  // next = the call for the NEXT round (early look on every run, frozen at 1:00 left). Record = every frozen call, graded by the robot.
  const nx = x => x ? { w: x.w, side: x.d > 0 ? 'up' : 'down', grade: x.g, why: x.why, st15: x.st15, st60: x.st60, str: x.str, vp: x.vp, zone: x.zone, rsi: x.rsi, mv: x.mv } : null;
  const NL = (L && L.nxLog) || [], pre = NL.find(x => x.w === round / 1000), nn = L && L.nxNow && L.nxNow.w === round / 1000 + 900 && now - L.nxNow.t < 300e3 ? L.nxNow : NL.find(x => x.w === round / 1000 + 900);
  if (pre) out.pre = nx(pre); if (nn) out.next = { ...nx(nn), final: nn.final === 0 ? 0 : 1 };
  const S = L && L.nextCallSum; if (S && S.n) out.nrec = { n: S.n, rate: S.rate, last50: S.last50, A: S.A, B: S.B, C: S.C };
  return out; }
