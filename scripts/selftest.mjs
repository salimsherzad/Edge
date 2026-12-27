// Self-test run before every push (by the daily upgrade job and by hand): node scripts/selftest.mjs
// Checks: engine loads and runs on synthetic markets, the app's script parses, robots parse, JSON data files parse.
import fs from 'node:fs'; import vm from 'node:vm'; import { createRequire } from 'node:module'; import { execFileSync } from 'node:child_process';
const require = createRequire(import.meta.url); const ok = []; const fail = [];
const t = (name, fn) => { try { fn(); ok.push(name); } catch (e) { fail.push(name + ': ' + e.message); } };
const E = require('../engine.js');
const gen = (n, step, start, vol, t0) => { let p = start; const o = []; for (let i = 0; i < n; i++) { const op = p; let h = op, l = op; for (let k = 0; k < 6; k++) { p += (Math.random() - 0.5) * vol; h = Math.max(h, p); l = Math.min(l, p); } o.push({ t: t0 + i * step, o: op, h, l, c: p, v: Math.random() * 20 + 1 }); } return o; };
const nowS = Math.floor(Date.now() / 60000) * 60;
t('engine runs on 200 random markets', () => { for (let r = 0; r < 200; r++) {
  const c1 = gen(400, 60, 60000, 25, nowS - 399 * 60), c5 = gen(150, 300, 60000, 60, nowS - 150 * 300), c15 = gen(120, 900, 60000, 110, nowS - 120 * 900), c60 = gen(250, 3600, 60000, 300, nowS - 250 * 3600), c6h = gen(120, 21600, 60000, 800, nowS - 120 * 21600);
  const R = E.reads({ c1, c5, c15, c60, eth5: c5, flow: null, ai: null, now: Date.now() }); const s = E.score(R.list); if (!isFinite(s)) throw new Error('score NaN');
  for (const H of [5, 15, 60]) { const f = E.windowFc(H, Date.now(), c1, s, 0.6, null); if (!isFinite(f.pUp)) throw new Error('pUp NaN'); }
  const su = E.setup({ c1, c5, c60, c6h, eth1: c1, btc15: c15, eth15: c15, sol15: c15, flowDir: 0, nowMs: Date.now() }); if (su && !['A+', 'A', 'B'].includes(su.grade)) throw new Error('bad grade');
  const chk = E.tradeChecks({ c15, c60, c6h, eth60: c60, eth15: c15, sol15: c15, ai: null, now: Date.now(), price: c1[c1.length - 1].c }); E.tradePlan({ c60, price: c1[c1.length - 1].c }, chk, 500, 8);
} });
t('learning file loads into engine', () => { E.setLearn(JSON.parse(fs.readFileSync('data/learning.json', 'utf8'))); E.setLearn({}); });
t('app script parses', () => { const h = fs.readFileSync('index.html', 'utf8'); const i = h.lastIndexOf('<script>'), j = h.lastIndexOf('</script>'); new vm.Script(h.slice(i + 8, j)); });
for (const f of ['engine.js', ...fs.readdirSync('scripts').filter(x => x.endsWith('.mjs')).map(x => 'scripts/' + x)]) t(f + ' parses', () => { execFileSync(process.execPath, ['--check', f]); });
for (const f of fs.readdirSync('data').filter(x => x.endsWith('.json'))) t('data/' + f + ' is valid JSON', () => JSON.parse(fs.readFileSync('data/' + f, 'utf8')));
for (const f of fs.readdirSync('data/sports').filter(x => x.endsWith('.json'))) t('data/sports/' + f + ' is valid JSON', () => JSON.parse(fs.readFileSync('data/sports/' + f, 'utf8')));
t('calibration shrinks only when too sure', () => { E.setLearn({ calib: { 15: { n: 500, k: 0.8 }, 5: { n: 500, k: 1.1 } } }); if (Math.abs(E.calP(15, 0.7) - 0.66) > 1e-9) throw new Error('no shrink'); if (E.calP(5, 0.7) !== 0.7) throw new Error('stretched'); if (E.calP(60, 0.7) !== 0.7) throw new Error('missing calib changed p'); E.setLearn({}); });
// Stale-feed guard (v12.76): the Dec 19 Coinbase halt (flat candles, zero volume, fresh timestamps) must stop the robot; a normal market must not.
{ const F = await import('./feed_guard.mjs');
  t('feed guard: halt, reopen wait, normal market, record', () => { const T0 = 1797696000, mk = (k, v) => ({ t: T0 + k * 900, v }); // T0 = Dec 19 16:00 UTC
    const pre = [mk(-3, 49.9), mk(-2, 56.3), mk(-1, 38.9)], halt = [mk(0, 0.0002), mk(1, 0), mk(2, 0), mk(3, 0), mk(4, 0), mk(5, 0), mk(6, 0), mk(7, 0)], post = [mk(8, 12.5), mk(9, 31), mk(10, 28), mk(11, 30)];
    const at = (min, n, tick) => F.feedState({ now: (T0 + min * 60) * 1000, tickerTime: new Date(tick * 1000).toISOString(), c15: pre.concat(halt, post).slice(0, 3 + n) }), last = T0 + 291;
    if (!at(4, 0, T0 + 239).ok) throw new Error('blocked a live market');
    const h1 = at(9, 0, last); if (h1.ok || h1.why !== 'halt') throw new Error('halt not seen after 4 min: ' + JSON.stringify(h1));
    const h2 = at(100, 6, last); if (h2.ok || h2.why !== 'halt' || h2.age < 5000) throw new Error('2-hour halt not seen (the Dec 19 miss)');
    const r1 = at(136, 9, T0 + 136 * 60 - 1); if (r1.ok || r1.why !== 'reopen') throw new Error('traded 3 minutes after the reopen');
    const r2 = at(166, 10, T0 + 166 * 60 - 1); if (r2.ok || r2.why !== 'reopen') throw new Error('traded with a zero-volume candle still in the last 3'); });
  t('feed guard: free again after 3 real candles, gap, unknown ticker, log', () => { const T0 = 1797696000, mk = (k, v) => ({ t: T0 + k * 900, v });
    const c = [mk(7, 0), mk(8, 12.5), mk(9, 31), mk(10, 28)], now = (T0 + 11 * 900 + 20) * 1000, tick = new Date(now - 2000).toISOString();
    if (!F.feedState({ now, tickerTime: tick, c15: c }).ok) throw new Error('not free after 3 real candles');
    if (F.feedState({ now, tickerTime: tick, c15: c.slice(0, 3) }).why !== 'gap' && F.feedState({ now, tickerTime: tick, c15: c.slice(0, 3) }).ok) throw new Error('flat candle in the last 3 not blocked');
    if (F.feedState({ now: now + 3600e3, tickerTime: null, c15: c }).why !== 'gap') throw new Error('old candles not seen as a gap');
    if (!F.feedState({ now, tickerTime: null, c15: c.map(b => ({ t: b.t })) }).ok) throw new Error('candles without volume data must not block');
    const L = {}; F.feedRecord(L, { ok: false, why: 'halt', age: 300 }, now, 47159.99); const since = L.feed.since; F.feedRecord(L, { ok: false, why: 'reopen', age: 1 }, now + 60e3, 46700);
    if (L.feed.since !== since || L.feed.px0 !== 47159.99 || L.feedLog) throw new Error('halt start lost'); F.feedRecord(L, { ok: true, age: 1 }, now + 120e3, 46700);
    if (!L.feed.ok || L.feedLog.length !== 1 || L.feedLog[0].move !== -0.98 || L.feedLog[0].from !== since) throw new Error('halt not logged ' + JSON.stringify(L.feedLog)); });
  t('feed guard is wired into the robot and the lab', () => { const r = fs.readFileSync('scripts/robot.mjs', 'utf8'), l = fs.readFileSync('scripts/lab.mjs', 'utf8');
    if (!/stale = !FEED\.ok/.test(r) || !/feedRecord\(L, FEED, now, live\)/.test(r)) throw new Error('robot.mjs does not use the guard'); if (!/Coinbase is not trading/.test(l)) throw new Error('lab.mjs does not wait during a halt'); }); }
// Lead lab (v12.04): the paper-bet math must stay honest (ask from the book, fee rounded up, proven only with enough fresh bets).
{ const L = await import('./lead_lab.mjs');
  t('lead lab: ask, fee, grading, verdict', () => { const a = L.askFromBook({ orderbook_fp: { yes_dollars: [['0.68', '10'], ['0.70', '5']], no_dollars: [['0.27', '9'], ['0.29', '3']] } });
    if (a.yes !== 0.71 || a.no !== 0.3) throw new Error('ask ' + JSON.stringify(a)); if (L.fee(0.5) !== 0.02) throw new Error('fee');
    const g = L.grade({ d: 1, p: 0.6, po: 0.41 }, 'yes'); if (g.win !== 1 || Math.abs(g.pnl - 0.38) > 1e-9 || Math.abs(g.ctl + 0.43) > 1e-9) throw new Error('grade ' + JSON.stringify(g));
    // v12.05: bets inside one 15-min window share one result, so the record counts WINDOWS and the luck check uses the window as the unit.
    const mk = (wins, per, ev, seed) => { const r = { n: 0, w: 0, p: 0, pnl: 0, q: 0, c: 0, cn: 0, wn: 0, gs2: 0, gsn: 0, gn2: 0 }; for (let i = 0; i < wins; i++) { const win = (i * 7 + seed) % 10 < (0.5 + ev + 0.02) * 10 ? 1 : 0; L.addWindow(r, Array.from({ length: per }, () => ({ win, p: 0.5, pnl: win - 0.52, ctl: (1 - win) - 0.55 }))); } return r; };
    const few = L.verdict({ '2026-12-01': mk(40, 1, 0.2, 0) }); if (few.status !== 'testing') throw new Error('proven too early');
    const D = {}; for (let i = 1; i <= 8; i++) D['2026-12-0' + i] = mk(30, 1, 0.18, i); const vD = L.verdict(D); if (vD.status !== 'proven' || vD.first.status !== 'proven' || vD.wnd !== 240) throw new Error('not proven ' + JSON.stringify(vD));
    const X = {}; for (let i = 1; i <= 8; i++) X['2026-12-0' + i] = mk(30, 1, -0.12, i); if (L.verdict(X).status !== 'dropped') throw new Error('not dropped');
    // 240 bets but only 8 windows (30 copies of the same result each): must NOT be proven, and the window luck check must be far below the naive one
    const R = {}; for (let i = 1; i <= 8; i++) R['2026-12-0' + i] = mk(1, 30, i % 4 ? 0.48 : -0.52, 0); const vR = L.verdict(R); if (vR.status === 'proven' || vR.wnd !== 8 || vR.n !== 240 || vR.first.n !== 8) throw new Error('repeats counted as proof ' + JSON.stringify(vR));
    // same windows with 1 bet or with 5 identical bets each: same luck check (copies add no evidence)
    const one = L.verdict({ a: mk(60, 1, 0.1, 3), b: mk(60, 1, 0.1, 5) }), five = L.verdict({ a: mk(60, 5, 0.1, 3), b: mk(60, 5, 0.1, 5) }); if (Math.abs(one.t - five.t) > 0.02 || five.n !== 600 || five.wnd !== 120) throw new Error('cluster t ' + one.t + ' vs ' + five.t);
    // a day saved before v12.05 (no window split) counts as ONE window, however many bets it holds
    const old = L.verdict({ '2026-12-11': { n: 60, w: 40, p: 36, pnl: 3.2, q: 12, c: -6, cn: 60 } }); if (old.wnd !== 1 || old.old !== 1 || old.first.n !== 0 || old.status !== 'testing') throw new Error('old day ' + JSON.stringify(old));
    // v12.35 book signals: imbalance counts only the top L price steps of each side; a thin or one-sided book gives no signal
    const OB = { orderbook_fp: { yes_dollars: [['0.46', '500'], ['0.47', '100'], ['0.48', '300']], no_dollars: [['0.49', '900'], ['0.50', '50'], ['0.51', '100']] } };
    if (L.bookImb(OB, 1) !== 0.5 || L.bookImb(OB, 2) !== 0.4545 || L.bookImb(OB, 3) !== -0.0769) throw new Error('book imbalance ' + [1, 2, 3].map(k => L.bookImb(OB, k)));
    if (L.bookImb({ orderbook_fp: { yes_dollars: [['0.48', '90']], no_dollars: [['0.51', '100']] } }, 1) !== null || L.bookImb({ orderbook_fp: { yes_dollars: [['0.48', '900']], no_dollars: [] } }, 1) !== null) throw new Error('thin or one-sided book gave a signal');
    if (L.SIGNALS.filter(s => s.kind === 'book').length !== 3 || !L.SIGNALS.some(s => s.id === L.MBSIG)) throw new Error('book signals missing');
    const buf = []; for (let i = 0; i <= 10; i++) buf.push([100 + i, 50000 * (1 + i * 1e-4)]); const r = L.retBps(buf, 110, 5); if (!(r > 4.9 && r < 5.1)) throw new Error('ret ' + r); if (L.retBps(buf, 120, 5) !== null) throw new Error('stale price used'); }); }
// Rest lab (v12.26): a resting paper order fills only when real trades would have filled it; no fill = no bet; restarts never invent fills.
// Follow stage (v12.66): PROVEN starts a second record from zero by itself; only bets after that moment count; it is never restarted;
// CONFIRMED needs the full bar again on the new record alone, and a record at or below zero by then has FAILED.
{ const L = await import('./lead_lab.mjs');
  t('lead lab: follow stage (second record after PROVEN)', () => { if (L.TESTS() !== 25 || L.STAKE !== 5) throw new Error('tests ' + L.TESTS());
    const pr = { id: 'G3', status: 'proven', n: 500, wnd: 200, days: 8, ev: 0.03, t: 2.4, first: { status: 'testing', n: 200, days: 8, ev: 0.01, t: 0.5 } }, fo = { id: 'G5', status: 'testing', n: 400, wnd: 180, days: 8, ev: 0.005, t: 0.4, first: { status: 'proven', n: 180, days: 8, ev: 0.04, t: 2.2 } }, no = { id: 'J3-8', status: 'testing', first: { status: 'dropped' } };
    const rest = [{ id: 'MG', status: 'proven', n: 680, wnd: 330, days: 7, ev: 0.041, t: 2.65 }, { id: 'MGx', status: 'dropped', n: 600, wnd: 330, days: 7, ev: -0.04, t: -2.7 }], F = {};
    const st = L.followStart(F, [pr, fo, no], rest, 1000); if (st.join() !== 'G3,G5,MG' || F.G3.kind !== 'all' || F.G5.kind !== 'first' || F.G5.at.wnd !== 180 || F.MG.kind !== 'rest' || F.MG.t0 !== 1000 || F.MGx || F['J3-8']) throw new Error('start ' + JSON.stringify(F));
    L.followAdd(F.MG, '2026-12-19', [{ win: 1, p: 0.52, pnl: 0.48 }, { win: 0, p: 0.4, pnl: -0.4 }]); if (F.MG.bets !== 2 || F.MG.usd !== -0.48 || F.MG.peak !== 4.32 || F.MG.dd !== 4.8) throw new Error('wallet ' + JSON.stringify(F.MG));
    if (L.followStart(F, [pr, fo], rest, 2000).length || F.MG.t0 !== 1000 || F.MG.bets !== 2) throw new Error('follow record restarted');
    if (L.followVerdict(F.MG).status !== 'confirming' || L.followVerdict(F.G3).n !== 0) throw new Error('verdict on a young record');
    const fill = (ev, seed) => { const X = L.newFollow('rest', {}, 0); for (let d = 1; d <= 8; d++) for (let i = 0; i < 30; i++) { const win = (i * 7 + d + seed) % 10 < (0.52 + ev) * 10 ? 1 : 0; L.followAdd(X, '2026-12-0' + d, [{ win, p: 0.5, pnl: win - 0.5 }]); } return L.followVerdict(X); };
    const good = fill(0.18, 0), bad = fill(-0.12, 0); if (good.status !== 'confirmed' || good.wnd !== 240 || bad.status !== 'failed') throw new Error('confirm / fail ' + good.status + ' ' + bad.status);
    const src = fs.readFileSync('scripts/lead_lab.mjs', 'utf8'), app = fs.readFileSync('index.html', 'utf8');
    if (!src.includes('o.t >= F.t0') || !src.includes('b.t >= F.t0') || !src.includes('fstate: S.follow') || !src.includes('follow: prev.fstate || {}')) throw new Error('follow record not wired into grading / saving');
    if (!app.includes('Second check · does a winner keep winning?') || !app.includes('${restHtml}${followHtml}${raceHtml}${perpHtml}')) throw new Error('app box missing'); }); }
// Perp lab (v12.38): the futures reads must use finished minutes only, and the nightly test file must keep its honest shape.
{ const Pl = await import('./perp_lab.mjs');
  t('perp lab: premium, volume and open-interest reads', () => { const rows = []; for (let i = 0; i < 61; i++) rows.push([i * 60, 50000 + 5, 50000, 10, 50000 + 5]);
    rows.push([61 * 60, 50000 + 15, 50000, 80, 50000 + 5]); const x = Pl.perpRead(rows);
    if (!x || Math.abs(x.pz - 2) > 1e-6 || Math.abs(x.dp5 - 2) > 1e-6 || x.v1 !== 8 || x.d1 !== 1 || Math.abs(x.v5 - 2.4) > 1e-9 || x.t !== 62 * 60) throw new Error('read ' + JSON.stringify(x));
    const fire = id => Pl.PERPSIG.find(s => s.id === id).f(x); if (fire('PZ-15') !== 1 || fire('DP-18') !== 1 || fire('V1-70') !== 1 || fire('V5-30') !== 0) throw new Error('signals');
    const gap = rows.slice(); gap[30] = [gap[30][0] - 1, ...gap[30].slice(1)]; if (Pl.perpRead(rows.slice(0, 40)) !== null || Pl.perpRead([...rows.slice(0, 30), ...rows.slice(31)]) !== null) throw new Error('read with a missing minute');
    const o = [[0, 1000, 1, 1], [300, 1004, 2.5, 1], [900, 1004, 1, 1]], y = Pl.oiRead(o, 1, -3); if (!y || Math.abs(y.oi5 - Math.log(1.004) * 1e4) > 1e-9 || y.tk !== 2.5) throw new Error('oi read');
    const of = id => Pl.OISIG.find(s => s.id === id).f(y); if (of('OU-30') !== -1 || of('OU-14') !== -1 || of('OD-14') !== 0 || of('TK-20') !== 1 || of('TK-27') !== 0) throw new Error('oi signals');
    if (Pl.oiRead(o, 2, 1) !== null) throw new Error('oi read across a gap');
    if (new Set([...Pl.PERPSIG, ...Pl.OISIG].map(s => s.id)).size !== 14) throw new Error('signal ids'); });
  t('perp test file: honest shape', () => { const j = JSON.parse(fs.readFileSync('data/perp_test.json', 'utf8'));
    if (!(j.days >= 79) || !(j.windows >= 7000) || j.rows.length !== 14 || !j.fresh || j.fresh.from !== '2026-12-16') throw new Error('shape');
    for (const r of j.rows) for (const k of ['with', 'against']) { const f = r.fresh[k]; if (f.status === 'proven' && !(f.windows >= 150 && f.days >= 7 && f.ev_c >= 1 && f.t >= 2 && f.ev_c > f.opposite_c)) throw new Error('proven too early: ' + r.id); }
    if (j.fresh.proven.length && j.fresh.days < 7) throw new Error('proven before 7 fresh days');
    const y = fs.readFileSync('.github/workflows/learn.yml', 'utf8'); if (!y.includes('research/kalshi_lead/perp_test.mjs')) throw new Error('nightly step missing'); }); }
// News minutes (v12.96): calendar of big US reports + three fixed bets on every report; nothing PROVEN on a handful of reports.
{ const Nc = await import('./news_cal.mjs'), Nt = await import('../research/kalshi_lead/news_test.mjs');
  t('news calendar: release minute, New York slots, merge keeps the past', () => {
    if (Nc.releaseOf('2026-12-10T13:29:00Z') !== Date.parse('2026-12-10T13:30:00Z') || Nc.releaseOf('2026-10-22T12:25:00Z') !== Date.parse('2026-10-22T12:30:00Z') || Nc.releaseOf('2026-10-28T17:59:00Z') !== Date.parse('2026-10-28T18:00:00Z')) throw new Error('release minute');
    if (Nc.slotOk(Nc.releaseOf('2026-10-29T15:13:19Z')) || Nc.releaseOf('2026-10-29T15:05:00Z') !== null || Nc.releaseOf('2026-12-10T13:30:00Z') !== null || Nc.releaseOf('nope') !== null) throw new Error('an early / odd close must give no usable time');
    if (Nc.etHM(Date.parse('2026-10-22T12:30:00Z')) !== '08:30' || Nc.etHM(Date.parse('2026-12-10T13:30:00Z')) !== '08:30' || !Nc.slotOk(Date.parse('2026-12-09T19:00:00Z')) || Nc.slotOk(Date.parse('2026-12-09T19:15:00Z')) || Nc.slotOk(Date.parse('2026-07-01T13:30:00Z'))) throw new Error('New York time (summer / winter)');
    const ev = Nc.eventTimes([{ event_ticker: 'A', close_time: 'x' }, { event_ticker: 'A', close_time: 'y' }, { event_ticker: 'A', close_time: 'y' }, { event_ticker: 'B', close_time: 'z' }, { close_time: 'q' }]);
    if (ev.length !== 2 || ev.find(e => e.ev === 'A').close !== 'y') throw new Error('event time = the close most markets share');
    const now = Date.parse('2026-12-22T00:00:00Z'), prev = [{ t: '2026-10-14T12:30:00Z', keys: ['CPI'], src: ['kalshi'] }, { t: '2027-01-13T13:30:00Z', keys: ['CPI'], src: ['kalshi'] }];
    const m = Nc.mergeCal(prev, [{ ms: Date.parse('2026-12-10T13:30:00Z'), key: 'CLAIMS', src: 'kalshi' }, { ms: Date.parse('2026-12-10T13:30:00Z'), key: 'CPI', src: 'kalshi' }, { ms: Date.parse('2026-12-17T13:30:00Z'), key: 'CLAIMS', src: 'kalshi' }, { ms: Date.parse('2027-01-14T13:30:00Z'), key: 'CPI', src: 'kalshi' }], now);
    if (m.length !== 4 || m[0].t !== '2026-10-14T12:30:00Z' || m[1].keys.join() !== 'CLAIMS,CPI' || m[1].tier !== 'big' || m[2].tier !== 'small' || m[3].t !== '2027-01-14T13:30:00Z') throw new Error('merge: past kept, same minute joined, coming rebuilt ' + JSON.stringify(m));
    if (Nc.SOURCES.filter(s => s.tier === 'big').map(s => s.key).join() !== 'CPI,JOBS,FED,PCE,GDP') throw new Error('big list changed'); });
  t('news test: bets at the real ask, sides, bar', () => { const mkt = (o, res, rows) => ({ o, c: o + 900, res, cm: new Map(rows.map(r => [r[0], r])) });
    const m0 = mkt(0, 'yes', [[60, 0.72, 0.70], [180, 0.40, 0.38]]), m1 = mkt(900, 'no', [[960, 0.55, 0.53]]), b = Nt.betsFor(m0, m1);
    if (b.N1.p !== 0.72 || b.N1.win !== 1 || Math.abs(b.N1.pnl - (1 - 0.72 - 0.02)) > 1e-9 || b.N1x.p !== 0.3 || b.N1x.win !== 0) throw new Error('N1 ' + JSON.stringify(b.N1) + JSON.stringify(b.N1x));
    if (b.N3.p !== 0.62 || b.N3.win !== 0 || b.N3x.p !== 0.4 || b.N3x.win !== 1) throw new Error('N3: the side in front at 0.39 is DOWN ' + JSON.stringify(b.N3));
    if (b.ND.p !== 0.55 || b.ND.win !== 0 || b.NDx.p !== 0.47 || b.NDx.win !== 1) throw new Error('ND follows the report window result');
    if (Nt.betAt(m0, 60, 1) === null || Nt.betAt(mkt(0, 'yes', [[60, 0.95, 0.94]]), 60, 1) !== null || Nt.betAt(m0, 120, 1) !== null || Nt.leaderAt(mkt(0, 'yes', [[60, 0.51, 0.49]]), 60) !== 0) throw new Error('price band / missing minute / no side in front');
    const st = Nt.stat([{ p: 0.5, win: 1, pnl: 0.48 }, { p: 0.5, win: 0, pnl: -0.52 }]); if (st.n !== 2 || st.won !== 0.5 || st.ev_c !== -2) throw new Error('stat');
    const good = { n: 45, ev_c: 5, t: 2.5 }, fr = { n: 15, ev_c: 1 }, opp = { ev_c: -7 }, nor = { ev_c: -2.5 };
    if (Nt.judge(good, [2, 3], fr, opp, nor) !== 'proven' || Nt.judge({ ...good, n: 39 }, [2, 3], fr, opp, nor) !== 'too few' || Nt.judge(good, [2, 3], { n: 14, ev_c: 9 }, opp, nor) !== 'too few' || Nt.judge(good, [-1, 9], fr, opp, nor) !== 'no edge' || Nt.judge(good, [2, 3], { n: 15, ev_c: -1 }, opp, nor) !== 'no edge' || Nt.judge({ ...good, t: 1.9 }, [2, 3], fr, opp, nor) !== 'no edge') throw new Error('bar');
    if (Nt.RULES.length !== 6 || Nt.FRESH_FROM !== '2026-12-22' || Nt.NEED.events !== 40 || Nt.NEED.fresh !== 15) throw new Error('frozen rules changed'); });
  t('news test file: honest shape + wired', () => { const j = JSON.parse(fs.readFileSync('data/news_test.json', 'utf8')), cal = JSON.parse(fs.readFileSync('data/news_cal.json', 'utf8'));
    if (!(j.reports >= 22) || !(j.windows >= 8000) || j.rows.length !== 6 || j.freshFrom !== '2026-12-22' || !(cal.counts.past >= 30) || !(j.move.big > j.move.ordinary)) throw new Error('shape');
    for (const r of j.rows) if (r.status === 'proven' && !(r.n >= 40 && r.fresh.n >= 15 && r.ev_c >= 1 && r.t >= 2 && r.fresh.ev_c > 0 && r.ev_c > r.opposite_c && r.ev_c > r.normal.ev_c)) throw new Error('proven too early: ' + r.id);
    if (j.reports < 40 && (j.proven.length || !/TOO FEW/.test(j.verdict))) throw new Error('under 40 reports must say too few');
    for (const e of cal.events) if (!['08:30', '10:00', '14:00'].includes(e.et)) throw new Error('odd release time ' + e.t);
    const y = fs.readFileSync('.github/workflows/learn.yml', 'utf8'), app = fs.readFileSync('index.html', 'utf8');
    if (!y.includes('scripts/news_cal.mjs') || !y.includes('research/kalshi_lead/news_test.mjs')) throw new Error('nightly step missing');
    if (!app.includes("data/news_test.json") || !app.includes('${perpHtml}${newsHtml}') || !app.includes('News minutes · is there a bet')) throw new Error('app box missing'); }); }
// Kalshi safest combos (v12.44): only legs the model, the player's own games and Kalshi's price agree on; honest all-hit chance; fair grading.
{ const Kc = await import('./kalshi_combo_lib.mjs');
  t('kalshi combos: leg rules, sizes, grading', () => { const G = []; for (let i = 0; i < 20; i++) G.push(['d', 'X', 1, 1, 30, 14 + (i % 3), 5, 3, 1, 0]);
    const game = { id: 'g1', name: 'A at B', teams: [{ abbr: 'B', name: 'Bees', players: [
      { name: 'Safe Guy', pos: 'G', min: 30, status: null, st: { pts: { lines: { 8: 0.97, 10: 0.95, 15: 0.5, 25: 0.03 } }, reb: { lines: { 2: 0.96, 8: 0.04 } }, ast: { lines: { 2: 0.8, 8: 0.02 } }, pra: { lines: { 15: 0.96, 40: 0.02 } } } },
      { name: 'Hurt Guy', pos: 'G', min: 30, status: 'Day-To-Day', st: { pts: { lines: { 10: 0.99 } } } }] }] };
    const props = { 'Safe Guy': { pts: [[10, 0.93, 0.92], [15, 0.6, 0.58], [25, 0.05, 0.04], [5, 0.7, 0.69]], reb: [[2, 0.95, 0.94], [8, 0.05, 0.03]], ast: [[2, 0.9, 0.88], [8, 0.03, 0]] }, 'Hurt Guy': { pts: [[10, 0.95, 0.94]] } };
    const legs = Kc.pickLegs(game, props, { 'Safe Guy': { g: G }, 'Hurt Guy': { g: G } }), key = l => l.side + l.k + l.line;
    if (legs.some(l => l.p === 'Hurt Guy')) throw new Error('used a player on the injury report');
    const ks = legs.map(key).sort().join(','); if (ks !== 'nopts25,noreb8,yespts10,yesreb2') throw new Error('legs ' + ks); // pts 5+ at 70c: price disagrees; ast 2+: model 80%; ast 8+ NO: no bid
    if (legs.length > Kc.PERPLAYER || legs.some(l => l.chance < Kc.MINP || l.chance > 0.995)) throw new Error('caps');
    if (Kc.chanceFor({ 8: 0.97, 10: 0.95 }, 5, 'yes') !== 0.97 || Kc.chanceFor({ 8: 0.97, 10: 0.95 }, 12, 'yes') !== null || Kc.chanceFor({ 20: 0.1, 25: 0.03 }, 30, 'no') !== 0.03) throw new Error('bound');
    const cs = Kc.buildCombos(legs); if (cs.length !== 1 || cs[0].legs.length !== 4 || !cs[0].short || Math.abs(cs[0].said - legs.reduce((a, l) => a * l.chance, 1)) > 1e-3 || !(cs[0].pays > 1)) throw new Error('combo');
    const row = (pts, reb) => new Map([['g1', new Map([['Safe Guy', { pts, reb, ast: 3 }]])]]);
    if (Kc.gradeCombo(cs[0], row(14, 5)).result !== 'won' || Kc.gradeCombo(cs[0], row(9, 5)).result !== 'lost' || Kc.gradeCombo(cs[0], row(26, 5)).missed !== 1 || Kc.gradeCombo(cs[0], row(14, 8)).result !== 'lost' || Kc.gradeCombo(cs[0], new Map()).result !== 'void') throw new Error('grading');
    // sportsbook third opinion: over row then under row, the book's cut removed, the model curve slid to the book's line, weak legs out
    const it = (id, type, total, dec) => ({ athlete: { $ref: 'http://x/athletes/' + id + '?l=en' }, type: { name: type }, odds: { total: { value: String(total) }, decimal: { value: String(dec) } } });
    const pr = Kc.pairProps([it(7, 'Total Points', 9.5, 1.8), it(7, 'Total Points', 9.5, 2), it(7, 'Points Milestones', '10+', 1.8), it(8, 'Total Assists', 2.5, 1.5), it(9, 'Total Assists', 2.5, 2.5)]);
    if (pr.length !== 1 || pr[0].id !== '7' || pr[0].k !== 'pts' || pr[0].line !== 9.5 || Math.abs(pr[0].pOver - 0.526) > 1e-3) throw new Error('book pairs ' + JSON.stringify(pr));
    if (Kc.modelAt({ 8: 0.9, 10: 0.8 }, 10) !== 0.8 || !(Kc.modelAt({ 8: 0.9, 10: 0.8 }, 9) > 0.8 && Kc.modelAt({ 8: 0.9, 10: 0.8 }, 9) < 0.9) || Kc.modelAt({ 8: 0.9 }, 12) !== null) throw new Error('modelAt');
    const ln = { 8: 0.97, 10: 0.95, 15: 0.5, 25: 0.03 }; if (Kc.bookChance(ln, [14.5, 0.5], 0.95) !== 0.95 || !(Kc.bookChance(ln, [14.5, 0.2], 0.95) < 0.9) || !(Kc.bookChance(ln, [14.5, 0.8], 0.95) > 0.95) || Kc.bookChance(ln, null, 0.95) !== null) throw new Error('book chance');
    const low = Kc.pickLegs(game, props, { 'Safe Guy': { g: G }, 'Hurt Guy': { g: G } }, { 'Safe Guy': { pts: [14.5, 0.2, 3, 1.3] } }).map(key);
    if (low.includes('yespts10') || !low.includes('nopts25') || !low.includes('yesreb2')) throw new Error('book veto ' + low);
    const agree = Kc.pickLegs(game, props, { 'Safe Guy': { g: G }, 'Hurt Guy': { g: G } }, { 'Safe Guy': { pts: [14.5, 0.5, 1.9, 1.9] } }).find(l => key(l) === 'yespts10'); if (!agree || !agree.book || agree.book.line !== 14.5 || agree.chance > 0.95) throw new Error('book tag');
    if (!fs.readFileSync('.github/workflows/sports.yml', 'utf8').includes('scripts/book_props.mjs')) throw new Error('book lines not in the sports robot');
    // v12.47: 25 / 37 / 50 legs; normal legs first, weaker fill-ins only after them and counted; never a size without new legs
    const mkL = (i, tier, ch) => ({ p: 'P' + i, k: 'pts', side: 'no', line: 30, tier, chance: ch, cost: 0.95 }), L40 = [...Array(30)].map((_, i) => mkL(i, 1, 0.95)).concat([...Array(10)].map((_, i) => mkL(100 + i, 2, 0.97)));
    const c3 = Kc.buildCombos(L40); if (c3.map(c => c.legs.length).join() !== '25,30' || c3.some(c => c.weak || c.short || c.legs.some(l => l.tier === 2))) throw new Error('sizes ' + c3.map(c => c.legs.length + '/' + c.weak));
    if (Kc.buildCombos(L40.slice(0, 25)).length !== 1 || Kc.SIZES.map(z => z.n).join() !== '25,37,50' || Kc.SIZES[0].n !== Kc.MINLEGS) throw new Error('25 to 50');
    // v12.48: updated, not rebuilt. Legs that still pass keep their place; only a leg that stops passing leaves; new legs go on the end.
    const U = (g, pl, k, side, line, tier, ch) => ({ g, p: pl, k, side, line, tier, chance: ch, cost: 0.95 }), prevP = [U('g', 'A', 'pts', 'no', 30, 1, 0.93), U('g', 'B', 'reb', 'no', 10, 1, 0.97), U('g', 'C', 'ast', 'no', 8, 2, 0.88)];
    const same = Kc.updatePool(prevP, prevP, [U('g', 'B', 'reb', 'no', 12, 1, 0.99), ...prevP]); if (same.out.length || same.add.length || same.pool.map(Kc.legKey).join() !== prevP.map(Kc.legKey).join()) throw new Error('a combo changed although nothing changed');
    const ch1 = Kc.updatePool(prevP, [prevP[0], prevP[2], U('g', 'D', 'pts', 'no', 25, 1, 0.99)], [prevP[0], prevP[2], U('g', 'D', 'pts', 'no', 25, 1, 0.99)]);
    if (ch1.out.length !== 1 || ch1.out[0].p !== 'B' || ch1.add.length !== 1 || ch1.pool.map(l => l.p).join('') !== 'ADC') throw new Error('update ' + ch1.pool.map(l => l.p).join(''));
    if (Kc.buildCombos(ch1.pool, true)[0].legs.map(l => l.p).join('') !== 'AD') throw new Error('order not kept / weaker leg used');
    // v12.49: "whatever fits the games, 25 or more": the all-normal-legs combo is added and starred; sizes used by the past test are untouched
    const cb = Kc.buildCombos(L40, false, true); if (cb.map(c => c.legs.length).join() !== '25,30' || cb.filter(c => c.best).length !== 1 || cb.find(c => c.best).legs.length !== 25 || cb.find(c => c.best).weak !== 0) throw new Error('best combo ' + cb.map(c => c.legs.length + (c.best ? '*' : '')));
    if (Kc.buildCombos(L40, false).some(c => c.best || c.size === 'best')) throw new Error('past-test sizes changed');
    const few = Kc.buildCombos(L40.slice(20), false, true); if (few.length !== 1 || !few[0].short || !few[0].best) throw new Error('short best');
    const wk = Kc.buildCombos(L40.slice(10), false, true); if (wk.length !== 1 || wk[0].legs.length !== 20 || !wk[0].best || !wk[0].short || wk[0].weak !== 0) throw new Error('weaker legs used'); // 20 normal + 10 weaker -> a short combo of the 20, never padded
    { const h = fs.readFileSync('index.html', 'utf8'); if (h.indexOf('id="nbaCombo"') > h.indexOf('id="nbaOvers"') || h.indexOf('id="nbaCombo"') < h.indexOf('id="v-sports"')) throw new Error('Kalshi combos are not at the top of the Sports tab'); }
    // safety flags (Salim's patterns): boom-or-bust scorer, went the other way recently, small side-stat target, role change tonight
    const gl = v => ['d', 'X', 1, 1, 30, v, 5, 3, 1, 0], BB = [5, 4, 30, 5, 3, 6, 28, 4, 5, 3, 31, 5, 4, 6, 5].map(gl), ST = [14, 15, 16, 14, 15, 16, 14, 15, 16, 14, 15, 16, 14, 15, 16].map(gl);
    if (!Kc.legFlags(BB, 'pts', 'yes', 3, []).includes('boom') || Kc.legFlags(ST, 'pts', 'yes', 10, []).length) throw new Error('boom flag ' + Kc.legFlags(ST, 'pts', 'yes', 10, []));
    if (!Kc.legFlags(ST, 'pts', 'no', 16, []).includes('recent') || !Kc.legFlags(ST, 'ast', 'yes', 2, []).includes('small') || !Kc.legFlags(ST, 'pts', 'no', 30, ['teammates out (more for him) +6%']).includes('role') || Kc.legFlags(ST, 'pts', 'yes', 10, ['teammates out (more for him) +6%']).includes('role')) throw new Error('flags');
    // v12.52 distance table + far lines: half his number is NOT safe for points; 2.5x is; a 1c far line can be used as a NO at 99.5c
    if (Kc.farChance('pts', 'yes', 10, 20) !== 0.927 || Kc.farChance('pts', 'no', 50, 20) !== 0.992 || Kc.farChance('ast', 'no', 10, 5) !== 0.936 || Kc.farChance('pts', 'no', 25, 20) !== null || Kc.farChance('reb', 'yes', 2, 8) !== 0.992) throw new Error('distance table');
    const gFar = { id: 'g1', name: 'A at B', teams: [{ abbr: 'B', name: 'Bees', players: [{ name: 'Safe Guy', pos: 'G', min: 30, status: null, st: { pts: { exp: 15, lines: { 10: 0.95, 15: 0.5, 25: 0.03 } } } }] }] };
    const lf = Kc.pickLegs(gFar, { 'Safe Guy': { pts: [[45, 0.01, 0, 1], [45.5, 0.5, 0]] } }, { 'Safe Guy': { g: G } }).find(l => l.line === 45); if (!lf || lf.side !== 'no' || !lf.far || lf.chance < 0.99 || lf.chance > 0.995 || lf.cost !== 0.995) throw new Error('far line ' + JSON.stringify(lf));
    if (!fs.readFileSync('scripts/value.mjs', 'utf8').includes('farProps')) throw new Error('far lines are thrown away again');
    // v12.53 team flags: a leg from a short-handed or blowout-risk team needs 95%+; a back-to-back alone changes nothing (tested: no effect)
    if (Kc.teamFlags({ b2b: 1, spread: -11.5, out: 2 }).join() !== 'b2b,blowout,short' || Kc.teamFlags({ b2b: 0, spread: 4, out: 1 }).length) throw new Error('team flags');
    const tfLegs = tf => { const g2 = JSON.parse(JSON.stringify(game)); g2.teams[0].players[0].tf = tf; g2.teams[0].players[0].st.pts.lines[10] = 0.93; g2.teams[0].players[0].st.pts.lines[8] = 0.94; return Kc.buildCombos(Kc.pickLegs(g2, props, { 'Safe Guy': { g: G }, 'Hurt Guy': { g: G } })).flatMap(c => c.legs).map(key).sort().join(','); };
    if (tfLegs(['b2b']) !== 'nopts25,noreb8,yespts10,yesreb2' || tfLegs(['short']) !== 'nopts25,noreb8,yesreb2' || tfLegs(['blowout']) !== 'nopts25,noreb8,yesreb2') throw new Error('shaky team bar ' + tfLegs(['short']));
    const j = JSON.parse(fs.readFileSync('data/sports/kalshi_combo.json', 'utf8')); for (const g of j.groups) for (const c of g.combos) { if (c.said > 0.999 || c.legs.some(l => l.chance > 0.995)) throw new Error('a combo claims 100%'); }
    if (!fs.readFileSync('.github/workflows/sports.yml', 'utf8').includes('scripts/kalshi_combo.mjs')) throw new Error('not in the sports robot');
    // v12.45 past-season test: the file exists, is a real walk-forward (100+ nights, 300+ combos), never claims 100%, and re-runs nightly
    const pt = JSON.parse(fs.readFileSync('data/sports/kalshi_combo_test.json', 'utf8')), s8 = pt.sizes[0]; // the smallest size (25 legs since v12.47)
    if (!(pt.days >= 100) || !(s8.combos >= 300) || !(s8.win > 0.03 && s8.win < 0.99) || !(pt.legs.all.hit < 0.995) || s8.periods.length !== pt.periods) throw new Error('combo past test looks wrong');
    if (!fs.readFileSync('.github/workflows/learn.yml', 'utf8').includes('research/nba_prob/combo_test.mjs')) throw new Error('past test not in the nightly run');
    if (!fs.readFileSync('scripts/kalshi_combo.mjs', 'utf8').includes('kalshi_combo_test.json')) throw new Error('combo robot does not carry the past test');
    // v12.59 whole-night combo: tested on 100+ nights, more legs never win more often, never claims 100%, own live record, shown in the app
    const dy = pt.day, d25 = dy && dy.sizes.find(r => r.n === 25), d10 = dy && dy.sizes.find(r => r.n === 10);
    if (!dy || !(dy.nights >= 100) || !d25 || !(d25.nights >= 60) || !(d25.win > 0.02 && d25.win < 0.9) || !(d10.win > d25.win) || d25.periods.length !== pt.periods) throw new Error('whole-night combo test looks wrong: ' + JSON.stringify(d25));
    const kc = fs.readFileSync('scripts/kalshi_combo.mjs', 'utf8'); if (!kc.includes('PT.day') || !kc.includes('recD')) throw new Error('combo robot does not carry the whole-night test / record');
    if (!fs.readFileSync('index.html', 'utf8').includes('PT.day')) throw new Error('app does not show the whole-night test'); }); }
{ const Rl = await import('./rest_lab.mjs');
  t('rest lab: book bid, fill rules, grading, verdict', () => { const b = Rl.bidFromBook({ orderbook_fp: { yes_dollars: [['0.68', '10'], ['0.70', '55.5']], no_dollars: [['0.27', '9'], ['0.29', '3']] } });
    if (b.yes.p !== 0.7 || b.yes.q !== 55.5 || b.no.p !== 0.29) throw new Error('bid ' + JSON.stringify(b));
    const O = (side, p, q0) => ({ side, p, q0, t: 100, until: 160, cum: 0, s: 0, e: 0 });
    let o = Rl.applyTrade(O('yes', 0.7, 50), { t: 110, taker: 'yes', yp: 0.71, n: 999 }); if (o.s || o.e) throw new Error('a buyer of YES cannot fill a YES bid');
    o = Rl.applyTrade(O('yes', 0.7, 50), { t: 100.2, taker: 'no', yp: 0.6, n: 999 }); if (o.s || o.e) throw new Error('filled before the order could be in the queue');
    o = Rl.applyTrade(O('yes', 0.7, 50), { t: 161, taker: 'no', yp: 0.6, n: 999 }); if (o.s || o.e) throw new Error('filled after the order ended');
    o = Rl.applyTrade(O('yes', 0.7, 50), { t: 110, taker: 'no', yp: 0.7, n: 30 }); if (o.s || !o.e) throw new Error('queue ahead ignored'); Rl.applyTrade(o, { t: 111, taker: 'no', yp: 0.7, n: 21 }); if (!o.s) throw new Error('not filled after the queue cleared');
    o = Rl.applyTrade(O('yes', 0.7, 1e9), { t: 110, taker: 'no', yp: 0.69, n: 1 }); if (!o.s) throw new Error('trade through the price must fill');
    o = Rl.applyTrade(O('no', 0.3, 1e9), { t: 110, taker: 'yes', yp: 0.71, n: 1 }); if (!o.s) throw new Error('NO bid: YES bought at 71c = NO sold at 29c, below our 30c');
    o = Rl.applyTrade(O('no', 0.3, 1e9), { t: 110, taker: 'yes', yp: 0.69, n: 1 }); if (o.s || o.e) throw new Error('NO bid filled by a better-priced sale');
    const g = Rl.gradeFill({ side: 'no', p: 0.3 }, 'no', Rl.makerFee('quadratic')); if (g.win !== 1 || Math.abs(g.pnl - 0.7) > 1e-9) throw new Error('grade'); if (Rl.makerFee('quadratic_with_maker_fees')(0.5) !== 0.01) throw new Error('maker fee');
    const r = Rl.addOrders(Rl.newRow(), [{ ...O('yes', 0.6, 40), s: 1, e: 1 }, { ...O('yes', 0.6, 40), s: 0, e: 1 }, O('yes', 0.6, 40)], 'yes', Rl.makerFee('quadratic'));
    if (r.o !== 3 || r.n !== 1 || r.ln !== 2 || r.wn !== 1 || Math.abs(r.pnl - 0.4) > 1e-9 || Math.abs(r.lpnl - 0.8) > 1e-9) throw new Error('row ' + JSON.stringify(r));
    const v = Rl.restVerdict({ MC: { '2026-12-13': r } }); if (v[0].posted !== 3 || v[0].n !== 1 || v[0].status !== 'testing' || v[0].easy.n !== 2 || v[1].posted !== 0) throw new Error('verdict ' + JSON.stringify(v[0]));
    // 240 windows of fills on 8 days: with-the-jump wins, against loses -> MJ proven, MJx dropped
    const day = (ev, i) => { const x = Rl.newRow(); for (let k = 0; k < 30; k++) { const win = (k * 7 + i) % 10 < (0.5 + ev) * 10 ? 'yes' : 'no'; Rl.addOrders(x, [{ ...O('yes', 0.5, 0), s: 1, e: 1 }, O('yes', 0.5, 0)], win, () => 0); } return x; };
    const W = {}, X = {}; for (let i = 1; i <= 8; i++) { W['2026-12-0' + i] = day(0.2, i); X['2026-12-0' + i] = day(-0.2, i); } const vv = Rl.restVerdict({ MJ: W, MJx: X });
    if (vv[1].status !== 'proven' || vv[2].status !== 'dropped' || vv[1].fill !== 0.5) throw new Error('proven/dropped ' + JSON.stringify(vv.slice(1, 3))); });
  // Speed check (v12.71): late copies of the leader-gap order are measured only; they must never join the streams that can be PROVEN / followed.
  t('rest lab: speed check (late orders) measures only', () => { const O = (p, lt, mv, s) => ({ side: 'yes', p, q0: 10, t: 100, until: 160, cum: 0, s, e: s, lt, mv });
    if (Rl.RACE.join() !== '0,1,3' || Rl.RACEOF.join() !== 'MG,MGx' || Rl.raceId('MG', 1) !== 'MG+1' || Rl.STREAMS.some(x => x.id.includes('+'))) throw new Error('race ids');
    const mk = (p, lt, mv, wins) => { const x = Rl.newRow(); for (let k = 0; k < 120; k++) { const ord = [O(p, lt, mv, 1)]; Rl.addOrders(x, ord, k < wins ? 'yes' : 'no', () => 0); Rl.addRace(x, ord); } return x; };
    const st = { 'MG+0': { '2026-12-19': mk(0.5, 0, 0, 66) }, 'MG+1': { '2026-12-19': mk(0.51, 1.2, 0.01, 60) }, 'MG+3': { '2026-12-19': mk(0.52, 3.3, 0.02, 60) } }, R = Rl.raceVerdict(st, '2026-12-18T22:00:00Z'), g = l => R.rows.find(r => r.id === 'MG+' + l);
    if (R.rows.length !== 6 || !R.ready || g(0).ev !== 0.05 || g(1).ev !== -0.01 || g(1).lateS !== 1.2 || g(1).move !== 0.01 || g(1).up !== 1 || g(3).ev !== -0.02 || g(0).up !== 0) throw new Error('race rows ' + JSON.stringify(R.rows.slice(0, 3)));
    if (!/1-second delay takes it away/.test(R.verdict)) throw new Error('race verdict ' + R.verdict);
    const young = Rl.raceVerdict({ 'MG+0': { '2026-12-19': Rl.addOrders(Rl.newRow(), [O(0.5, 0, 0, 1)], 'yes', () => 0) } }); if (young.ready || !/Still collecting/.test(young.verdict)) throw new Error('young race record must not conclude');
    if (Rl.restVerdict(st).some(r => r.posted) ) throw new Error('race orders leaked into the real streams');
    const src = fs.readFileSync('scripts/lead_lab.mjs', 'utf8'), app = fs.readFileSync('index.html', 'utf8');
    if (!src.includes("if (v.includes('+')) addRace(st[d], mineV)") || !src.includes('race: raceVerdict(S.mstats, S.rstarted)') || !src.includes('rstarted: prev.rstarted || null') || !src.includes('raceQ.push(')) throw new Error('speed check not wired into the lab');
    if (!app.includes('Speed check · what if our order arrives late?')) throw new Error('app box missing');
    // v12.80: the words use the measured delay (the live "1 s" copy lands ~2 s late, the "3 s" copy ~4 s late)
    const st2 = { 'MG+0': { '2026-12-19': mk(0.5, 0, 0, 66) }, 'MG+1': { '2026-12-19': mk(0.5, 1.95, 0, 66) }, 'MG+3': { '2026-12-19': mk(0.5, 3.9, 0, 66) } }, R2 = Rl.raceVerdict(st2);
    if (!/about 2 seconds late/.test(R2.verdict) || !/holds even 4 seconds late/.test(R2.verdict) || / 1 second late| 3 seconds late/.test(R2.verdict)) throw new Error('race words must use the measured delay: ' + R2.verdict); });
  // Time to Kalshi (v12.80): reads are timed into fixed bands; the verdict compares our slow case with the delays the speed check really covered.
  t('rest lab: time to Kalshi measures only and never understates', () => { const O = (p, lt, s) => ({ side: 'yes', p, q0: 10, t: 100, until: 160, cum: 0, s, e: s, lt, mv: 0 });
    const mk = (p, lt, wins) => { const x = Rl.newRow(); for (let k = 0; k < 120; k++) { const ord = [O(p, lt, 1)]; Rl.addOrders(x, ord, k < wins ? 'yes' : 'no', () => 0); Rl.addRace(x, ord); } return x; };
    const race = w3 => Rl.raceVerdict({ 'MG+0': { '2026-12-19': mk(0.5, 0, 66) }, 'MG+1': { '2026-12-19': mk(0.5, 1.95, 66) }, 'MG+3': { '2026-12-19': mk(0.5, 3.9, w3) } });
    const fill = f => { const d = {}; for (let i = 0; i < 1000; i++) Rl.addLink(d, '2026-12-20', f(i)); return d; };
    const one = Rl.addLink({}, '2026-12-20', 101); if (one['2026-12-20'].b[1] !== 1 || one['2026-12-20'].n !== 1) throw new Error('band: 101 ms belongs to the 200 ms band');
    Rl.addLink(one, '2026-12-20', null); Rl.addLink(one, '2026-12-20', 4500); if (one['2026-12-20'].f !== 2 || one['2026-12-20'].n !== 1) throw new Error('failed / over 4 s reads must count as failed');
    const y = Rl.linkVerdict(one, race(66)); if (y.ready || y.fits !== null || !/Still timing/.test(y.verdict)) throw new Error('young link record must not conclude');
    const fast = Rl.linkVerdict(fill(i => i % 10 ? 150 : 900), race(66)); if (!fast.ready || fast.med !== 0.2 || fast.p90 !== 0.2 || fast.p99 !== 1 || fast.fits !== true || !/speed is not what stands/.test(fast.verdict)) throw new Error('fast link ' + JSON.stringify(fast));
    const mid = Rl.linkVerdict(fill(() => 2500), race(40)); if (mid.p90 !== 3 || mid.fits !== false || !/did not keep the result/.test(mid.verdict)) throw new Error('a delay the check lost at must read as too slow ' + mid.verdict);
    const midOk = Rl.linkVerdict(fill(() => 2500), race(66)); if (midOk.fits !== true) throw new Error('covered by the longer tested delay');
    const slow = Rl.linkVerdict(fill(i => i % 2 ? 3900 : 3950), race(66)); if (slow.p90 !== 4 || slow.fits !== false || !/slower than the longest delay/.test(slow.verdict)) throw new Error('slower than every tested delay must not pass ' + slow.verdict);
    const nor = Rl.linkVerdict(fill(() => 150)); if (nor.fits !== null || !/no order is ever sent/.test(nor.verdict)) throw new Error('without a finished speed check it only reports the time');
    const many = {}; for (let i = 1; i <= 40; i++) Rl.addLink(many, '2026-11-' + String(i).padStart(2, '0'), 100); if (Object.keys(many).length !== Rl.LINKDAYS) throw new Error('keeps only the newest days');
    if (Rl.STREAMS.some(x => /link/i.test(x.id))) throw new Error('link is not a stream');
    const src = fs.readFileSync('scripts/lead_lab.mjs', 'utf8'), app = fs.readFileSync('index.html', 'utf8');
    if (!src.includes('link: prev.lstate || {}') || !src.includes('lstate: S.link') || src.split('await bookRead(M.ticker)').length !== 3 || !src.includes('addLink(S.link, day(t0 / 1000), j ? Date.now() - t0 : null)')) throw new Error('time to Kalshi not wired into the lab');
    if (!app.includes('How fast do we reach Kalshi?') || !app.includes('{linkHtml}</div>')) throw new Error('app box missing'); }); }
// Session-open scalps (v12.20): open times follow daylight saving, same-candle stop+target = stop, cost charged, and the live stream
// gives the same trade no matter how often it runs (no double counting).
{ const O = await import('./open_scalps_lib.mjs'), St = await import('./open_scalps.mjs');
  t('open scalps: opens, worst-case fills, stream runs once per trade', () => { const h = (d, s) => { const o = O.opensFor(Date.parse(d + 'T00:00:00Z') / 1000).find(x => x.s === s); return o ? new Date(o.T * 1000).toISOString().slice(11, 16) : null; };
    if (h('2026-07-01', 'london') !== '07:00' || h('2026-12-14', 'london') !== '08:00' || h('2026-07-01', 'ny') !== '13:30' || h('2026-12-14', 'ny') !== '14:30' || h('2026-12-14', 'asia') !== '00:00' || h('2026-12-12', 'ny') !== null) throw new Error('open times');
    const mk = (t, o, hi, lo, c) => ({ t, o, h: hi, l: lo, c }); const both = O.sim([mk(0, 100, 100, 100, 100), mk(300, 100, 400, -200, 100)], 0, 1, 100, 0, 300, 9e9, false); if (both.why !== 'stop' || both.pnl !== -130) throw new Error('same-candle must be a stop with cost ' + JSON.stringify(both));
    const win = O.sim([mk(0, 100, 100, 100, 100), mk(300, 100, 400, 50, 100)], 0, 1, 100, 0, 300, 9e9, false); if (win.why !== 'target' || win.pnl !== 170) throw new Error('target');
    // a made-up Monday: flat market, then a hard push up in the first 30 minutes of the Asia open, then a fall through the target
    const T = Date.parse('2026-12-14T00:00:00Z') / 1000, c5 = []; for (let i = -120; i < 0; i++) c5.push(mk(T + i * 300, 50000, 50010, 49990, 50000)); for (let i = 0; i < 6; i++) c5.push(mk(T + i * 300, 50000 + i * 50, 50000 + i * 50 + 55, 50000 + i * 50 - 5, 50000 + (i + 1) * 50)); for (let i = 6; i < 30; i++) c5.push(mk(T + i * 300, 50300 - (i - 6) * 40, 50300 - (i - 6) * 40 + 5, 50300 - (i - 5) * 40 - 5, 50300 - (i - 5) * 40));
    const rules = [{ s: 'asia', key: 'fam=drive,n=6,k=0.5,dir=-1,tp=2,hold=6', qualified: true }], S = { startedT: T - 3600, start: 500, balance: 500 };
    for (let n = 150; n <= c5.length; n++) { St.step(S, c5.slice(0, n), c5[n - 1].t + 320, rules); St.step(S, c5.slice(0, n), c5[n - 1].t + 330, rules); }
    if (S.tot.n !== 1 || S.trades.length !== 1 || S.trades[0].d !== -1 || S.trades[0].why !== 'target' || !(S.balance > 500) || S.open.length) throw new Error('stream ' + JSON.stringify({ tot: S.tot, tr: S.trades, bal: S.balance }));
    const exp = 500 + Math.round(Math.min(1, 0.02 * 500 / (300 + 30)) * (600 - 30) * 100) / 100; if (Math.abs(S.balance - exp) > 0.011) throw new Error('size ' + S.balance + ' vs ' + exp); }); }
// Sports timer (v12.06): the server starts the Sports robot only inside a slot, never twice within 100 minutes, never on top of a running one.
{ const S = await import('./sports_timer.mjs'); const at = (iso) => Date.parse(iso); // December = New York is UTC-5
  t('sports timer: slots, gaps, no double start', () => {
    if (S.sportsSlot(at('2026-12-12T08:16:00Z')) !== null) throw new Error('3:16 AM should be closed'); if (S.sportsSlot(at('2026-12-12T08:17:00Z')) !== '2026-12-12 3') throw new Error('3:17 AM slot');
    if (S.sportsSlot(at('2026-12-12T10:30:00Z')) !== null) throw new Error('5:30 AM should be closed'); if (S.sportsSlot(at('2026-12-12T14:20:00Z')) !== '2026-12-12 9') throw new Error('9:20 AM slot');
    if (S.sportsSlot(at('2026-12-13T05:10:00Z')) !== '2026-12-12 23') throw new Error('12:10 AM belongs to the 11 PM slot: ' + S.sportsSlot(at('2026-12-13T05:10:00Z'))); if (S.sportsSlot(at('2026-12-13T06:17:00Z')) !== null) throw new Error('1:17 AM should be closed');
    if (S.sportsSlot(at('2026-07-01T07:17:00Z')) !== '2026-07-01 3') throw new Error('summer time slot');
    const now = at('2026-12-12T08:20:00Z'); if (!S.sportsDue(now, [{ created_at: '2026-12-12T01:26:01Z', status: 'completed' }], 0).due) throw new Error('should start');
    if (S.sportsDue(now, [{ created_at: '2026-12-12T07:00:00Z', status: 'completed' }], 0).due) throw new Error('ran 80 min ago'); if (S.sportsDue(now, [{ created_at: '2026-12-12T03:00:00Z', status: 'in_progress' }], 0).due) throw new Error('one is running');
    if (S.sportsDue(now, [], now - 30 * 60e3).due) throw new Error('server started one 30 min ago'); if (S.sportsDue(at('2026-12-12T10:30:00Z'), [], 0).due) throw new Error('no slot'); });
  const calls = []; let runs = [{ created_at: '2026-12-12T01:26:01Z', status: 'completed' }]; const fake = async (u, o) => { calls.push((o && o.method) || 'GET'); return u.endsWith('/dispatches') ? { ok: true, status: 204, text: async () => '' } : { ok: true, status: 200, json: async () => ({ workflow_runs: runs }) }; };
  const T = S.createSportsTimer({ repo: 'x/y', branch: 'main', token: 't', fetchFn: fake }); const n0 = Date.parse('2026-12-12T08:20:00Z');
  const a = await T.tick(n0), b = await T.tick(n0 + 6 * 60e3), c = await T.tick(n0 + 30 * 60e3); runs = []; const d = await T.tick(n0 + 6 * 3600e3 + 60e3), e = await T.tick(n0 + 6 * 3600e3 + 7 * 60e3);
  t('sports timer: one start per slot', () => { if (!a || !a.started || b || c) throw new Error('first slot ' + JSON.stringify([a, b, c])); if (!d || !d.started || e) throw new Error('next slot ' + JSON.stringify([d, e])); if (calls.filter(x => x === 'POST').length !== 2) throw new Error('posts ' + calls.join(',')); }); }
// Pre-tip check (v12.55): one extra Sports robot run 35 to 8 minutes before every different start time, never twice for the same one.
{ const S = await import('./sports_timer.mjs'); const at = (iso) => Date.parse(iso), prob = { games: [{ time: '2026-12-17T00:00Z' }, { time: '2026-12-17T00:00Z' }, { time: '2026-12-17T00:30Z' }, { time: '2026-12-16T20:00Z' }, { time: 'x' }] };
  t('pre-tip check: windows and cover', () => { const tips = S.tipTimes(prob, at('2026-12-16T22:00:00Z')); if (tips.length !== 2 || tips[0] !== at('2026-12-17T00:00Z')) throw new Error('tips ' + JSON.stringify(tips));
    if (S.preTipOpen(at('2026-12-16T23:24:00Z'), tips) !== null) throw new Error('36 min before: closed'); if (S.preTipOpen(at('2026-12-16T23:25:00Z'), tips) !== tips[0]) throw new Error('35 min before: open');
    if (S.preTipOpen(at('2026-12-16T23:52:00Z'), tips) !== null) throw new Error('8 min before: closed'); if (S.preTipOpen(at('2026-12-16T23:56:00Z'), tips) !== tips[1]) throw new Error('second start time');
    const now = at('2026-12-16T23:30:00Z'); if (!S.preTipDue(now, tips, [{ created_at: '2026-12-16T22:17:30Z', status: 'completed' }], 0).due) throw new Error('last run 5:17 PM: should start');
    if (S.preTipDue(now, tips, [{ created_at: '2026-12-16T23:26:00Z', status: 'completed' }], 0).why !== 'covered') throw new Error('a run inside the window covers it'); if (S.preTipDue(now, tips, [{ created_at: '2026-12-16T23:00:00Z', status: 'queued' }], 0).due) throw new Error('one is going');
    if (S.preTipDue(now, tips, [], now - 60e3).why !== 'covered') throw new Error('server just started one'); if (S.preTipDue(at('2026-12-16T22:00:00Z'), tips, [], 0).due) throw new Error('2 h before: nothing'); });
  const calls = []; let runs = [{ created_at: '2026-12-16T22:17:30Z', status: 'completed' }]; const fake = async (u, o) => { calls.push((o && o.method) || 'GET'); return u.endsWith('/dispatches') ? { ok: true, status: 204, text: async () => '' } : u.includes('prob.json') ? { ok: true, status: 200, json: async () => prob } : { ok: true, status: 200, json: async () => ({ workflow_runs: runs }) }; };
  const T = S.createSportsTimer({ repo: 'x/y', branch: 'main', token: 't', fetchFn: fake }); const n0 = at('2026-12-16T23:26:00Z'); // 6:26 PM New York: inside the 5:17 PM slot AND the 7:00 PM pre-tip window
  const a = await T.tick(n0), b = await T.tick(n0 + 4 * 60e3), c = await T.tick(n0 + 30 * 60e3), d = await T.tick(n0 + 34 * 60e3), e = await T.tick(n0 + 52 * 60e3); // 6:56 = 7:30 window; 7:18 PM = the 7:17 slot, but the server started a run 22 min ago
  t('pre-tip check: one start per start time', () => { if (!a || !a.started || a.pre !== at('2026-12-17T00:00Z') || (b && b.started)) throw new Error('first ' + JSON.stringify([a, b])); if (!c || !c.started || c.pre !== at('2026-12-17T00:30Z') || (d && d.started)) throw new Error('second ' + JSON.stringify([c, d]));
    if (e && e.started) throw new Error('regular slot must wait after a pre-tip run ' + JSON.stringify(e)); if (calls.filter(x => x === 'POST').length !== 2) throw new Error('posts ' + calls.join(',')); }); }
// Board follow-up (v12.98): one extra Sports robot run when the board's picks for a game not started differ from what the robot last saw.
{ const S = await import('./sports_timer.mjs'), BL = await import('./board_check_lib.mjs'), fs2 = await import('node:fs'); const at = (iso) => Date.parse(iso), now = at('2026-12-21T23:40:00Z'); // 6:40 PM New York
  const pk = (player, target, hit_prob) => ({ player, target, hit_prob }), mkB = (extra) => ({ date: '2026-12-21', games: [
    { id: 1, state: 'pre', start: '2026-12-22T00:00:00Z', solid: [pk('A B', '7+ rebounds', 0.9)], safe: extra ? [pk('C D', '10+ points', 0.8)] : [] },
    { id: 2, state: 'pre', start: '2026-12-21T23:44:00Z', solid: [pk('E F', '3+ assists', 0.9)] }, // 4 minutes away: too late for a run
    { id: 3, state: 'in', start: '2026-12-21T23:00:00Z', solid: [pk('G H', '5+ rebounds', 0.9)] }, { id: 4, state: 'pre', start: '2026-12-22T02:00:00Z' }] });
  t('board follow-up: fingerprints, only games not started, 6+ minutes away', () => { const old = mkB(false), neu = mkB(true), saw = { date: '2026-12-21', sigs: S.boardSigs(old, at('2026-12-21T23:26:00Z')) };
    if (Object.keys(saw.sigs).join() !== '1,2,4' || saw.sigs[4] !== '' || !saw.sigs[1]) throw new Error('sigs ' + JSON.stringify(saw.sigs));
    if (S.boardBehind(old, saw, now).length) throw new Error('same board: nothing to do'); const b = S.boardBehind(neu, saw, now); if (b.length !== 1 || !b[0].startsWith('1:')) throw new Error('behind ' + JSON.stringify(b));
    const swap = mkB(false); swap.games[0].solid = [pk('A B', '7+ rebounds', 0.9)].reverse(); if (S.boardBehind(swap, saw, now).length) throw new Error('order must not matter');
    const prob = mkB(false); prob.games[0].solid[0].hit_prob = 0.85; if (S.boardBehind(prob, saw, now).length !== 1) throw new Error('a changed chance counts');
    const late = mkB(false); late.games[1].solid.push(pk('X', '1+ threes', 0.9)); late.games[2].solid = []; if (S.boardBehind(late, saw, now).length) throw new Error('started or about-to-start games never start a run');
    if (S.boardBehind(neu, { date: '2026-12-20', sigs: saw.sigs }, now).length !== 1 || S.boardBehind({ ...neu, date: '2026-12-20' }, saw, now).length || S.boardBehind(null, saw, now).length) throw new Error('dates');
    if (!S.followDue(now, b, [{ created_at: '2026-12-21T23:25:40Z', status: 'completed' }], 0, 0).due) throw new Error('should start');
    if (S.followDue(now, b, [{ created_at: '2026-12-21T23:38:00Z', status: 'completed' }], 0, 0).due || S.followDue(now, b, [{ created_at: '2026-12-21T23:00:00Z', status: 'in_progress' }], 0, 0).due || S.followDue(now, b, [], now - 60e3, 0).due || S.followDue(now, b, [], 0, 2).due || S.followDue(now, [], [], 0, 0).due) throw new Error('must wait'); });
  let board = mkB(false), check = { date: '2026-12-21', sigs: S.boardSigs(board, at('2026-12-21T23:26:00Z')) }, runs = [{ created_at: '2026-12-21T23:26:00Z', status: 'completed' }]; const calls = [];
  const fake = async (u, o) => { calls.push((o && o.method) || 'GET'); return u.endsWith('/dispatches') ? { ok: true, status: 204, text: async () => '' } : u.includes('prob.json') ? { ok: true, status: 200, json: async () => ({ games: [{ time: '2026-12-22T00:00:00Z' }, { time: '2026-12-22T02:00:00Z' }] }) } : u.includes('NBA.json') ? { ok: true, status: 200, json: async () => board } : u.includes('board_check.json') ? { ok: true, status: 200, json: async () => check } : { ok: true, status: 200, json: async () => ({ workflow_runs: runs }) }; };
  const T = S.createSportsTimer({ repo: 'x/y', branch: 'main', token: 't', fetchFn: fake }); const n0 = at('2026-12-21T23:30:00Z');
  const a = await T.tick(n0); board = mkB(true); const b = await T.tick(n0 + 4 * 60e3), c = await T.tick(n0 + 7.5 * 60e3); runs = [{ created_at: '2026-12-21T23:34:00Z', status: 'completed' }];
  const d = await T.tick(n0 + 12 * 60e3), e = await T.tick(n0 + 16 * 60e3); check = { date: '2026-12-21', sigs: S.boardSigs(board, n0 + 17 * 60e3) }; const f = await T.tick(n0 + 20 * 60e3);
  t('board follow-up: one start per board change, at most 2 tries, quiet once the robot caught up', () => { if (a && a.started) throw new Error('same board, pre-tip covered: no start ' + JSON.stringify(a));
    if (!b || !b.started || b.follow !== 1) throw new Error('board changed: start ' + JSON.stringify(b)); if (c && c.started) throw new Error('just started: wait ' + JSON.stringify(c));
    if (!d || !d.started) throw new Error('robot still behind after its run: second try ' + JSON.stringify(d)); if ((e && e.started) || (f && f.started)) throw new Error('third try or start after catching up ' + JSON.stringify([e, f]));
    if (calls.filter(x => x === 'POST').length !== 2) throw new Error('posts ' + calls.filter(x => x === 'POST').length); });
  t('board check: a void or replaced pick no longer holds a day back; wired', () => { const rows = [{ kind: 'solid', pb: 0.9, pm: 0.8, p: 'A B', tg: '7+ rebounds' }, { kind: 'safe', pb: 0.8, pm: 0.7, p: 'C D', tg: '10+ points' }, { kind: 'safe', pb: 0.8, pm: 0.7, p: 'E F', tg: '3+ assists' }, { kind: 'safe', pb: 0.8, pm: 0.7, p: 'G H', tg: '2+ threes' }];
    const res = { 'A B': 'hit', 'C D': 'void', 'G H': 'miss' }, fin = new Set([BL.pickKey('A B', '7+ rebounds'), BL.pickKey('C D', '10+ points'), BL.pickKey('G H', '2+ threes')]), S1 = BL.settleDay(rows, r => res[r.p], fin);
    if (S1.open || S1.voided !== 1 || S1.dropped !== 1 || S1.done.length !== 2 || S1.done[0][3] !== 1 || S1.done[1][3] !== 0) throw new Error('settle ' + JSON.stringify(S1));
    if (BL.settleDay(rows, r => res[r.p], null).open !== 1) throw new Error('final board unknown: wait'); if (BL.settleDay(rows, r => r.p === 'G H' ? 'pending' : res[r.p], fin).open !== 1) throw new Error('pending waits');
    fin.add(BL.pickKey('E F', '3+ assists')); if (BL.settleDay(rows, r => res[r.p], fin).open !== 1) throw new Error('a final pick without a result waits');
    const bc = fs2.readFileSync('scripts/board_check.mjs', 'utf8'), app = fs2.readFileSync('index.html', 'utf8'); if (!bc.includes('sigs: B && B.date === today ? boardSigs(B, now)') || !bc.includes('settleDay(rows') || !app.includes('J.cover && J.cover.final')) throw new Error('not wired');
    const j = JSON.parse(fs2.readFileSync('data/sports/board_check.json', 'utf8')); if (j.cover && !(j.cover.rated <= j.cover.final)) throw new Error('cover: more rated than final picks'); }); }
{ const S = await import('./learn_timer.mjs'); const at = (iso) => Date.parse(iso), now = at('2026-12-14T12:00:00Z'), run = (iso, conclusion, status = 'completed') => ({ created_at: iso, status, conclusion }); // learn watchdog (v12.32)
  t('learn watchdog: restarts a failed or missed night only', () => { if (!S.learnDue(now, [run('2026-12-14T01:06:00Z', 'failure'), run('2026-12-13T01:18:00Z', 'success')], 0).due) throw new Error('failed night, last good 35 h ago: should start');
    if (S.learnDue(now, [run('2026-12-14T01:06:00Z', 'success')], 0).due) throw new Error('good run 11 h ago'); if (S.learnDue(now, [run('2026-12-14T10:00:00Z', 'failure')], 0).due) throw new Error('a run 2 h ago: wait');
    if (S.learnDue(now, [run('2026-12-14T03:00:00Z', null, 'in_progress')], 0).due) throw new Error('one is running'); if (S.learnDue(now, [], now - 3600e3).due) throw new Error('server started one 1 h ago'); if (!S.learnDue(now, [], 0).due) throw new Error('no runs at all: should start'); });
  const calls = []; let runs = [run('2026-12-14T01:06:00Z', 'failure')]; const fake = async (u, o) => { calls.push((o && o.method) || 'GET'); return u.endsWith('/dispatches') ? { ok: true, status: 204, text: async () => '' } : { ok: true, status: 200, json: async () => ({ workflow_runs: runs }) }; };
  const T = S.createLearnTimer({ repo: 'x/y', branch: 'main', token: 't', fetchFn: fake }); const a = await T.tick(now), b = await T.tick(now + 10 * 60e3), c = await T.tick(now + 40 * 60e3); runs = [run('2026-12-14T12:00:00Z', 'success'), ...runs]; const d = await T.tick(now + 5 * 3600e3);
  t('learn watchdog: one start, then quiet', () => { if (!a || !a.started || b || (c && c.started) || (d && d.started)) throw new Error(JSON.stringify([a, b, c, d])); if (calls.filter(x => x === 'POST').length !== 1) throw new Error('posts ' + calls.join(',')); });
  { const N = await import('./news_timer.mjs'), n1 = at('2026-12-15T18:00:00Z'); // news timer (v12.42)
    t('news timer: starts only when the headlines are over an hour old and the queue is free', () => { if (!N.newsDue(n1, [run('2026-12-15T11:22:00Z', 'success')], [run('2026-12-15T17:25:00Z', 'success')], 0).due) throw new Error('7 h old, queue free: should start');
      if (N.newsDue(n1, [run('2026-12-15T17:20:00Z', 'failure')], [], 0).due) throw new Error('a run 40 min ago: wait'); if (N.newsDue(n1, [run('2026-12-15T16:00:00Z', null, 'queued')], [], 0).due) throw new Error('a news run is waiting');
      if (N.newsDue(n1, [run('2026-12-15T11:22:00Z', 'success')], [run('2026-12-15T17:58:00Z', null, 'in_progress')], 0).due) throw new Error('Sports robot running: wait'); if (N.newsDue(n1, [], [], n1 - 30 * 60e3).due) throw new Error('server started one 30 min ago'); if (!N.newsDue(n1, [], [], 0).due) throw new Error('no runs at all: should start'); });
    const nc = []; let nr = [run('2026-12-15T11:22:00Z', 'success')], busy = true; const nf = async (u, o) => { nc.push((o && o.method) || 'GET'); return u.endsWith('/dispatches') ? { ok: true, status: 204, text: async () => '' } : { ok: true, status: 200, json: async () => ({ workflow_runs: u.includes('news.yml') ? nr : busy && u.includes('sports.yml') ? [run('2026-12-15T17:58:00Z', null, 'in_progress')] : [] }) }; };
    const NT = N.createNewsTimer({ repo: 'x/y', branch: 'main', token: 't', fetchFn: nf }); const a1 = await NT.tick(n1), a2 = await NT.tick(n1 + 5 * 60e3); busy = false; const a3 = await NT.tick(n1 + 11 * 60e3); nr = [run('2026-12-15T18:11:00Z', 'success'), ...nr]; const a4 = await NT.tick(n1 + 40 * 60e3), a5 = await NT.tick(n1 + 75 * 60e3);
    t('news timer: waits for the queue, one start an hour', () => { if ((a1 && a1.started) || a2 || !a3 || !a3.started || (a4 && a4.started) || !a5 || !a5.started) throw new Error(JSON.stringify([a1, a2, a3, a4, a5])); if (nc.filter(x => x === 'POST').length !== 2) throw new Error('posts ' + nc.join(','));
      const srv = fs.readFileSync('server/run.mjs', 'utf8'); if (!srv.includes('createNewsTimer') || !srv.includes('NT.tick()')) throw new Error('news timer not in the server loop'); }); }
  t('workflows: save steps drop stray file changes before pulling', () => { for (const f of fs.readdirSync('.github/workflows')) { const y = fs.readFileSync('.github/workflows/' + f, 'utf8'); for (const line of y.split('\n')) if (line.includes('git pull --rebase') && !line.includes('git reset -q --hard && git pull --rebase')) throw new Error(f + ': a changed file outside data/ would block the pull and lose the run (Dec 14)'); } }); }
{ const P = await import('./prob_model.mjs'); // final correction of the player model: old saved days (2 numbers) still read the same; the new step correction rises, stays inside 0-1 and bends the top end down
  t('player model: final correction old + new', () => { const o = P.recal([0, 1], 0.8); if (Math.abs(o - 0.8) > 1e-9) throw new Error('old ' + o); const c = [0, 1, [0.05, 0.5, 0.95], [0.05, 0.5, 0.93]]; let prev = -1;
    for (let p = 0.001; p < 1; p += 0.001) { const q = P.recal(c, p); if (!(q >= prev - 1e-12) || q < 0 || q > 1) throw new Error('not rising at ' + p); prev = q; } if (Math.abs(P.recal(c, 0.95) - 0.93) > 1e-6 || !(P.recal(c, 0.99) < 0.99)) throw new Error('top end'); if (P.OPT.short) throw new Error('minutes mix on: ledgers must store minutes first'); }); }
{ const P = await import('./prob_model.mjs'); // extra inputs: all OFF unless the nightly test passed; switching one on adds exactly one number per stat; "games he just missed" counts right
  t('player model: extra inputs off by default + layoff count', () => { if (P.xOn().length) throw new Error('an extra input is on in the code: ' + P.xOn()); if (P.XTRA.some(n => !P.XNAME[n])) throw new Error('name missing');
    const rows = []; const day = i => new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10); const mk = (i, p, tm, opp, min) => ({ d: day(i), g: 'g' + i, p, tm, opp, ha: 'H', pos: 'G', st: 1, min, pts: 10, reb: 4, ast: 3, tpm: 1, mg: 2, dnp: !min });
    for (let i = 0; i < 12; i++) { rows.push(mk(i, 'A', 'T1', 'T2', i >= 8 && i < 11 ? 0 : 30), mk(i, 'B', 'T1', 'T2', 30), mk(i, 'C', 'T2', 'T1', 30)); rows[rows.length - 1].ha = 'A'; }
    const a = P.buildSamples(rows).samples, la = a.filter(x => x.p === 'A').pop(), lb = a.filter(x => x.p === 'B').pop(); if (la.missed !== 3 || lb.missed !== 0) throw new Error('missed ' + la.missed + ' ' + lb.missed); if (la.X.pts.length !== P.FEATS.length) throw new Error('inputs ' + la.X.pts.length);
    try { P.OPT.x = { layoff: true, last1: true }; const x = P.buildSamples(rows).samples.filter(x => x.p === 'A').pop(); if (x.X.pts.length !== P.FEATS.length + 2 || Math.abs(x.X.pts[P.FEATS.length] - 0.5) > 1e-9) throw new Error('layoff input ' + x.X.pts.slice(P.FEATS.length)); } finally { P.OPT.x = {}; } }); }
{ const P = await import('./prob_model.mjs'); // "back from time out" inputs (Dec 24): lay3 = yes / no on the first game after 3+ missed team games; back = 1 on the 2nd game back, 0.5 on the 3rd, 0 after; a player who never sat stays 0; the two new names are LAST in the list (saved models keep their column order)
  t('player model: back-from-time-out inputs (lay3, back)', () => { if (P.XTRA.slice(14, 16).join() !== 'lay3,back') throw new Error('new inputs must be appended last: ' + P.XTRA.slice(14, 16));
    const rows = []; const day = i => new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10); const mk = (i, p, tm, opp, min) => ({ d: day(i), g: 'g' + i, p, tm, opp, ha: tm === 'T1' ? 'H' : 'A', pos: 'G', st: 1, min, pts: 10, reb: 4, ast: 3, tpm: 1, mg: 2, dnp: !min });
    for (let i = 0; i < 15; i++) rows.push(mk(i, 'A', 'T1', 'T2', i >= 8 && i < 11 ? 0 : 30), mk(i, 'B', 'T1', 'T2', 30), mk(i, 'C', 'T2', 'T1', 30));
    try { P.OPT.x = { lay3: true, back: true }; const sm = P.buildSamples(rows).samples, n = P.FEATS.length, at = (p, i) => { const x = sm.find(x => x.p === p && x.d === day(i)); if (x.X.pts.length !== n + 2) throw new Error('columns ' + x.X.pts.length); return x.X.pts.slice(n).join(); };
      const got = [at('A', 11), at('A', 12), at('A', 13), at('A', 14), at('B', 12), at('A', 7)].join(' | '); if (got !== '1,0 | 0,1 | 0,0.5 | 0,0 | 0,0 | 0,0') throw new Error(got); } finally { P.OPT.x = {}; } }); }
{ const P = await import('./prob_model.mjs'); // pattern inputs (Dec 17): the boom input adds NO column (it only widens / narrows his own curve); a wide player gets a wider curve, a steady one a narrower curve; old saved days (no dv, no g) read exactly as before
  t('player model: boom-or-bust spread input + pattern inputs', () => { if (!P.SPREADX.every(n => P.XTRA.includes(n))) throw new Error('spread input not listed');
    const rows = []; const day = i => new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10); const mk = (i, p, tm, opp, pts) => ({ d: day(i), g: 'g' + i, p, tm, opp, ha: tm === 'T1' ? 'H' : 'A', pos: 'G', st: 1, min: 30, pts, reb: 4, ast: 3, tpm: 1, mg: 2 });
    for (let i = 0; i < 12; i++) rows.push(mk(i, 'steady', 'T1', 'T2', 15), mk(i, 'boom', 'T1', 'T2', i % 3 === 2 ? 39 : 3), mk(i, 'C', 'T2', 'T1', 12));
    try { P.OPT.x = { boom: true, med: true, run2: true }; const sm = P.buildSamples(rows).samples, a = sm.filter(x => x.p === 'steady').pop(), b = sm.filter(x => x.p === 'boom').pop();
      if (a.X.pts.length !== P.FEATS.length + 2) throw new Error('columns ' + a.X.pts.length); if (!(b.dv.pts[1] > 100) || a.dv.pts[1] !== 0) throw new Error('own spread ' + b.dv.pts + ' ' + a.dv.pts);
      if (!(b.X.pts[P.FEATS.length] < -0.5)) throw new Error('middle game of a boom player should sit under his level: ' + b.X.pts[P.FEATS.length]);
      const K0 = { c: 4, e: 0 }, K = { c: 4, e: 0, g: 0.5, zb: P.zRaw(K0, [15, 40]) }; if (P.kOf(K0, 15, b.dv.pts) !== P.kOf(K0, 15) || P.kOf(K, 15) !== P.kOf(K0, 15) || P.kOf({ ...K, g: 0 }, 15, b.dv.pts) !== 4) throw new Error('old days must read the same');
      if (!(P.kOf(K, 15, b.dv.pts) < P.kOf(K, 15) && P.kOf(K, 15, a.dv.pts) > P.kOf(K, 15))) throw new Error('wide player must get the wider curve');
      const wide = P.chance(15, P.kOf(K, 15, b.dv.pts), 8), tight = P.chance(15, P.kOf(K, 15, a.dv.pts), 8); if (!(wide < tight)) throw new Error('a low target is LESS safe for a boom-or-bust player: ' + wide + ' ' + tight); } finally { P.OPT.x = {}; } }); }
{ const P = await import('./prob_model.mjs'), R = await import('./prob_rows.mjs'); // real game lines (v12.36): sign of the spread is right, the inputs read the line, no line = the stand-in (never a crash)
  t('player model: real game lines (spread sign, team points input)', () => { const pc = (sp, hf) => ({ spread: sp, overUnder: 230, homeTeamOdds: { favorite: hf }, awayTeamOdds: { favorite: !hf } });
    const a = R.lineOf(pc(-5.5, true)), b = R.lineOf(pc(5.5, false)), c = R.lineOf(pc(-5.5, false)); if (a[0] !== -5.5 || b[0] !== 5.5 || c[0] !== 5.5 || a[1] !== 230) throw new Error('line ' + JSON.stringify([a, b, c])); if (R.lineOf({ spread: 3, overUnder: 0 }) || R.lineOf(null)) throw new Error('bad line kept');
    const rows = []; const day = i => new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10); const mk = (i, p, tm, opp, ha) => ({ d: day(i), g: 'g' + i, p, tm, opp, ha, pos: 'G', st: 1, min: 30, pts: 10, reb: 4, ast: 3, tpm: 1, mg: ha === 'H' ? 2 : -2 });
    for (let i = 0; i < 9; i++) rows.push(mk(i, 'A', 'T1', 'T2', 'H'), mk(i, 'C', 'T2', 'T1', 'A'));
    try { P.OPT.x = { tot: true, spr: true, sprSt: true }; const n = P.FEATS.length, last = o => { const s = P.buildSamples(rows, o).samples; return [s.filter(x => x.p === 'A').pop().X.pts.slice(n), s.filter(x => x.p === 'C').pop().X.pts.slice(n)]; };
      const [h, w] = last({ g8: [-4, 24] }), [h0] = last({}); /* toy league: 20 points a game, so a 24 total with the home team -4 = 14 home / 10 away */ if (h.length !== 3 || !(h[0] > w[0]) || Math.abs(h[1] - 0.4) > 1e-9 || Math.abs(w[1] - 0.4) > 1e-9 || Math.abs(h[2] - 0.4) > 1e-9 || Math.abs(w[0]) > 1e-9) throw new Error('line inputs ' + JSON.stringify([h, w]));
      if (Math.abs(Math.exp(h[0]) * 10 - 14) > 1e-6) throw new Error('team points ' + h[0]); if (h0.length !== 3 || h0.some(v => !isFinite(v))) throw new Error('no-line fallback ' + h0); } finally { P.OPT.x = {}; } }); }
{ const L = await import('./player_pages_lib.mjs'); // player pages (v12.31): the hit rates shown on a player's page are counted right (last 5/10, season, vs opponent, home, teammate out)
  t('player pages: hit rates + teammate-out games + defense rank', () => { const day = i => new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10), rows = [];
    const mk = (d, g, p, tm, opp, ha, min, pts) => ({ d, g, p, tm, opp, ha, pos: 'G', st: 1, min, pts, reb: 2, ast: 1, tpm: 0, mg: 1, dnp: !min });
    rows.push(mk('2026-03-01', 'old1', 'A', 'T1', 'T2', 'A', 30, 30)); // last season, vs tonight's opponent
    for (let i = 0; i < 8; i++) { const opp = i % 2 ? 'T2' : 'T3', ha = i < 4 ? 'H' : 'A'; rows.push(mk(day(i), 'g' + i, 'A', 'T1', opp, ha, 30, 10 + i), mk(day(i), 'g' + i, 'B', 'T1', opp, ha, i >= 6 ? 0 : 30, 5), mk(day(i), 'g' + i, 'C', opp, 'T1', ha === 'H' ? 'A' : 'H', 30, opp === 'T2' ? 20 : 8)); }
    const prob = { games: [{ teams: [{ abbr: 'T1', home: true, missing: ['B'], players: [{ name: 'A', pos: 'G' }] }, { abbr: 'T2', home: false, missing: [], players: [{ name: 'C', pos: 'G' }] }] }] };
    const P = L.buildPages(rows, day(0), prob), a = P.A, s = L.splits(a, 'pts', 14, day(0)), eq = (x, y, n) => { if (x[0] !== y[0] || x[1] !== y[1]) throw new Error(n + ' ' + x + ' want ' + y); };
    if (a.g.length !== 9 || a.vs.length !== 5 || a.opp !== 'T2' || a.home !== 1) throw new Error('page ' + a.g.length + ' ' + a.vs.length);
    eq(s.l5, [4, 5], 'last 5'); eq(s.l10, [5, 9], 'last 10'); eq(s.season, [4, 8], 'season'); eq(s.vs, [3, 5], 'vs'); eq(s.venue, [0, 4], 'home'); eq(s.without[0].r, [2, 2], 'without B');
    const d1 = L.defenseTable(rows, day(0)).get('T1|G'), d2 = L.defenseTable(rows, day(0)).get('T2|G'); if (!(d1.pts[0] > 0 && d2.pts[0] < 0 && d1.pts[1] < d2.pts[1])) throw new Error('defense ' + JSON.stringify([d1, d2])); }); }
{ const L = await import('./player_pages_lib.mjs'), fs = await import('node:fs'); // player page Kalshi price (v12.37): break-even with fee, same buckets as the ticket robot's record, app uses the same sums
  t('player pages: Kalshi price read (break-even, buckets, app in step)', () => { const r = L.priceRead(0.85, 0.8), near = (a, b) => Math.abs(a - b) < 1e-9;
    if (!near(r.need, 0.8112) || !near(r.gap, 0.0388) || r.bucket !== 1 || r.veto) throw new Error('read ' + JSON.stringify(r));
    if (L.priceRead(0.8, 0.8).bucket !== 0 || L.priceRead(0.88, 0.8).bucket !== 2 || !L.priceRead(0.95, 0.8).veto || L.priceRead(0.45, 0.3).veto || L.priceRead(0.9, 0) || L.priceRead(0.9, 1)) throw new Error('buckets');
    if (L.nameKey('Moussa Diabaté') !== L.nameKey('Moussa Diabate') || L.nameKey('Jaren Jackson Jr.') !== 'jarenjackson') throw new Error('name key');
    const here = new URL('.', import.meta.url), tix = fs.readFileSync(new URL('prob_tickets.mjs', here), 'utf8'), app = fs.readFileSync(new URL('../index.html', here), 'utf8');
    for (const n of L.PRICE_BUCKETS) if (!tix.includes("['" + n + "'")) throw new Error('ticket robot bucket renamed: ' + n);
    if (!tix.includes('VETO = 0.10') || !tix.includes('x.chance - x.ask - fee')) throw new Error('ticket robot price check changed');
    if (!app.includes('need = ask + 0.07 * ask * (1 - ask), gap = ch - need, b = gap < 0 ? 0 : gap < 0.05 ? 1 : gap < 0.1 ? 2 : 3')) throw new Error('app price sums differ from priceRead');
    if (!app.includes("data/sports/kalshi_props.json?t=") || !app.includes('data-ppfind="1"') || !app.includes('id="ppQ"')) throw new Error('app price / find wiring missing'); }); }
// Model tickets full-season past test (v12.73): the nightly result file is sane, the ticket robot reads it, the workflow runs it and saves under data/
{ const fs = await import('node:fs'), L = await import('./prob_tickets_lib.mjs');
  t('model tickets: full-season past test file + wiring', () => { const here = new URL('.', import.meta.url), T = JSON.parse(fs.readFileSync(new URL('../data/sports/prob_tickets_test.json', here), 'utf8'));
    if (!(T.days >= 200) || T.periods.length !== 6 || T.styles.length !== L.STYLES.length) throw new Error('shape ' + T.days + ' ' + T.styles.length);
    for (const s of T.styles) { if (!L.STYLES.some(x => x.id === s.id) || s.periods.length !== 6 || !(s.tickets >= 300) || !(s.win > 0 && s.win < 1) || !(s.ahead >= 0 && s.ahead <= 6) || s.of !== 6) throw new Error('style ' + s.id);
      if (Math.abs(s.needsPay - 1 / s.win) > 0.006 + 0.0006 / (s.win * s.win) || s.worst > s.win + 1e-9) throw new Error('sums ' + s.id); } // win is saved rounded to 3 places, so 1 / win can be off by 0.0005 / win^2 (v12.83: a 24.7% style tripped the old flat 0.01)
    if (T.allAhead !== T.styles.filter(s => s.ahead === 6).length) throw new Error('allAhead');
    const tix = fs.readFileSync(new URL('prob_tickets.mjs', here), 'utf8'), wf = fs.readFileSync(new URL('../.github/workflows/learn.yml', here), 'utf8'), test = fs.readFileSync(new URL('../research/nba_prob/tickets_test.mjs', here), 'utf8'), app = fs.readFileSync(new URL('../index.html', here), 'utf8');
    if (!tix.includes("readJSON('data/sports/prob_tickets_test.json', null)") || !wf.includes('node research/nba_prob/tickets_test.mjs') || !test.includes('../../data/sports/prob_tickets_test.json') || !test.includes('s.d < d')) throw new Error('wiring');
    if (!app.includes('function ptixTable(R, T)') || !app.includes('${ptixTable(R, T)}')) throw new Error('app table missing'); });
  t('model tickets: picked-leg check (slide fitted on earlier days only, kept only when better in every period)', () => { const here = new URL('.', import.meta.url);
    // made-up season: legs said 90% but really hit 80% -> the slide must find it and be kept; legs that hit as said -> no slide kept
    let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648; const mk = real => { const out = []; for (let i = 0; i < 240; i++) { const d = 'D' + String(i).padStart(3, '0'), tp = Math.floor(i * 6 / 240); for (let j = 0; j < 12; j++) { const c = 0.88 + 0.02 * rnd(), hit = rnd() < (real ?? c) ? 1 : 0; out.push({ d, t: tp, id: '1-safe', band: 'safe', won: hit, legs: [{ key: d + j, c, hit }] }); } } return out; };
    const bad = L.pickedStudy(mk(0.8), 6), good = L.pickedStudy(mk(null), 6);
    if (!bad.bands.safe.keep || !(bad.slides.safe < -0.5) || Math.abs(L.slideP(0.89, bad.slides.safe) - 0.8) > 0.03 || bad.bands.safe.periods[0].n >= 480) throw new Error('biased legs not caught ' + JSON.stringify(bad.slides));
    if (good.keep.length || Object.keys(good.slides).length) throw new Error('slide kept on honest legs');
    if (L.slideP(0.9, 0) !== 0.9 || L.fitSlide([{ c: 0.9, hit: 1 }]) !== 0) throw new Error('no-slide cases');
    const T = JSON.parse(fs.readFileSync(new URL('../data/sports/prob_tickets_test.json', here), 'utf8')), K = T.picked; if (!K || !K.verdict) throw new Error('prob_tickets_test.json has no picked part');
    for (const b of Object.keys(L.BANDS)) { const x = K.bands[b]; if (!x || !(x.legs >= 1000) || x.periods.length !== 6 || x.keep !== (x.of === 6 && x.better === 6) || !x.first) throw new Error('band ' + b); if (x.keep !== (K.slides[b] != null)) throw new Error('slides ' + b); }
    const tix = fs.readFileSync(new URL('prob_tickets.mjs', here), 'utf8'), test = fs.readFileSync(new URL('../research/nba_prob/tickets_test.mjs', here), 'utf8'), app = fs.readFileSync(new URL('../index.html', here), 'utf8');
    if (!tix.includes('T.picked.slides') || !tix.includes('honestP(l.chance, S.band)') || !tix.includes('T.picked.tilt.tilts') || !test.includes('R.picked = pickedStudy(PICKED, NP)') || !app.includes('${ptixPicked(T)}') || !app.includes('function ptixPicked(T)')) throw new Error('wiring'); });
  t('model tickets: second try, tilt inside the band (earlier days only, kept only when better in every period, wired)', () => { const here = new URL('.', import.meta.url);
    // made-up season: inside the band the HIGHER the chance said, the LOWER the real hit rate -> the tilt must find a flat / falling slope and be kept; honest legs -> not kept
    let seed = 11; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648; const mk = bad => { const out = []; for (let i = 0; i < 240; i++) { const d = 'D' + String(i).padStart(3, '0'), tp = Math.floor(i * 6 / 240); for (let j = 0; j < 40; j++) { const c = 0.8 + 0.1 * rnd(), hit = rnd() < (bad ? 1.55 - c : c) ? 1 : 0; out.push({ d, t: tp, id: '1-safe', band: 'safe', won: hit, legs: [{ key: d + j, c, hit }] }); } } return out; };
    const bad = L.tiltStudy(mk(true), 6), good = L.tiltStudy(mk(false), 6), x = bad.bands.safe;
    if (!x.keep || !bad.tilts.safe || !(x.w[1] < 0.5) || !(L.tiltP(0.895, x.w) < 0.75) || !(Math.abs(x.first.zTilt) < Math.abs(x.first.z)) || x.periods[0].n >= 1600) throw new Error('falling slope not caught ' + JSON.stringify(x.w));
    if (good.keep.length || Object.keys(good.tilts).length) throw new Error('tilt kept on honest legs ' + JSON.stringify(good.bands.safe.w));
    if (L.tiltP(0.9, null) !== 0.9 || Math.abs(L.tiltP(0.9, [0, 1]) - 0.9) > 1e-9 || L.fitTilt([{ c: 0.9, hit: 1 }]) !== null || L.fitTilt([...Array(400)].map((_, i) => ({ c: 0.85, hit: i % 5 ? 1 : 0 }))) !== null) throw new Error('no-tilt cases');
    const w = L.fitTilt([...Array(2000)].map((_, i) => ({ c: 0.8 + 0.1 * rnd(), hit: 1 - (i % 2) }))); if (!w || !(w[1] >= 0 && w[1] <= 2) || Math.abs(L.tiltP(0.85, w) - 0.5) > 0.03) throw new Error('fit level ' + JSON.stringify(w));
    const T = JSON.parse(fs.readFileSync(new URL('../data/sports/prob_tickets_test.json', here), 'utf8')), K = T.picked && T.picked.tilt; if (!K || !K.verdict) throw new Error('prob_tickets_test.json has no second-try part');
    for (const b of Object.keys(L.BANDS)) { const y = K.bands[b]; if (!y || !(y.legs >= 1000) || y.periods.length !== 6 || y.keep !== (y.of === 6 && y.better === 6 && !!y.w) || !y.first) throw new Error('band ' + b); if (y.keep !== (K.tilts[b] != null)) throw new Error('tilts ' + b); }
    const test = fs.readFileSync(new URL('../research/nba_prob/tickets_test.mjs', here), 'utf8'), app = fs.readFileSync(new URL('../index.html', here), 'utf8');
    if (!test.includes('K.tilt = tiltStudy(PICKED, NP)') || !app.includes('K.tilt') || !app.includes('Second try')) throw new Error('wiring'); });
  t('model tickets: legs moving together (link measured on earlier days only, kept only when better in every period, wired)', () => { const here = new URL('.', import.meta.url);
    // made-up season: every night one shared coin pushes all legs up or down together -> the link must be found (clearly above 0) and the correction kept; legs on their own -> link ~0, not kept
    let seed = 5; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648; const mk = linked => { const out = []; for (let i = 0; i < 1200; i++) { const d = 'D' + String(i).padStart(4, '0'), tp = Math.floor(i * 6 / 1200), up = rnd() < 0.5; const legs = [...Array(12)].map((_, j) => { const c = 0.8, hit = rnd() < (linked ? (up ? 0.98 : 0.62) : c) ? 1 : 0; return { key: d + j, c, hit, tm: 'T' + (j % 4), game: 'G' + (j % 4 >> 1) }; });
        for (let j = 0; j < 12; j += 4) { const lg = legs.slice(j, j + 4); out.push({ d, t: tp, id: '4-safe', band: 'safe', won: lg.every(l => l.hit) ? 1 : 0, legs: lg }); } for (let j = 0; j < 12; j += 2) { const lg = legs.slice(j, j + 2); out.push({ d, t: tp, id: '2-safe', band: 'safe', won: lg.every(l => l.hit) ? 1 : 0, legs: lg }); } } return out; };
    const bad = L.togetherStudy(mk(true), 6, 120), good = L.togetherStudy(mk(false), 6, 120);
    if (!bad.keep || !bad.rho || !(bad.rho.other > 0.1) || !(bad.tickets.together > bad.tickets.said) || Math.abs(bad.tickets.together - bad.tickets.won) > Math.abs(bad.tickets.said - bad.tickets.won)) throw new Error('linked legs not caught ' + JSON.stringify([bad.better, bad.kinds.other.rho, bad.tickets]));
    if (good.keep || good.rho || Math.abs(good.kinds.other.rho) > 0.03) throw new Error('correction kept on legs that go their own way ' + JSON.stringify(good.kinds.other));
    if (bad.periods[0].n >= 1800) throw new Error('first days scored without earlier pairs');
    const a = { c: 0.8, tm: 'A', game: 'A-B' }, b = { c: 0.8, tm: 'A', game: 'A-B' }, c = { c: 0.8, tm: 'B', game: 'A-B' }, e = { c: 0.8, tm: 'C', game: 'C-D' };
    if (L.kindOf(a, b) !== 'team' || L.kindOf(a, c) !== 'opp' || L.kindOf(a, e) !== 'other' || Math.abs(L.togetherP([a, e], null) - 0.64) > 1e-9 || Math.abs(L.togetherP([a, e], { other: 0.1 }) - 0.656) > 1e-9 || Math.abs(L.togetherP([a, b], { other: 0.1, team: -0.1 }) - 0.624) > 1e-9) throw new Error('togetherP');
    const T = JSON.parse(fs.readFileSync(new URL('../data/sports/prob_tickets_test.json', here), 'utf8')), G = T.together; if (!G || !G.verdict) throw new Error('prob_tickets_test.json has no together part');
    for (const k of L.KINDS) { const x = G.kinds[k]; if (!x || !(x.pairs >= 5000) || x.periods.length !== 6 || !(Math.abs(x.rho) < 0.5)) throw new Error('kind ' + k); }
    if (!(G.tickets.n >= 5000) || G.periods.length !== 6 || G.keep !== (G.of === 6 && G.better === 6) || G.keep !== (G.rho != null)) throw new Error('keep rule');
    const tix = fs.readFileSync(new URL('prob_tickets.mjs', here), 'utf8'), test = fs.readFileSync(new URL('../research/nba_prob/tickets_test.mjs', here), 'utf8'), app = fs.readFileSync(new URL('../index.html', here), 'utf8');
    if (!tix.includes('T.together.keep && T.together.rho') || !tix.includes('togetherP(tk.legs.map(') || !test.includes('R.together = togetherStudy(PICKED, NP)') || !app.includes('${ptixTogether(T)}') || !app.includes('function ptixTogether(T)')) throw new Error('wiring'); }); }
// Zone own exit (v12.39): an open Zone trade is closed at its own stop even when the rebuild no longer lists it (broken zone), never silently dropped.
{ const Z = await import('./zone_exit.mjs'), fs = await import('node:fs');
  t('zone exit: stop booked when the trade vanished from the rebuild', () => {
    const mk = (t, h, l, c) => ({ t, o: c, h, l, c }), T0 = 1797307200, c15 = [mk(T0 - 900, 45300, 45200, 45250), mk(T0, 45200, 45100, 45150), mk(T0 + 900, 45180, 45000, 45050), mk(T0 + 1800, 45060, 44665, 44700), mk(T0 + 2700, 44800, 44444, 44500)];
    const P = { sig: 'zone', t: T0, d: 1, e: 45125, stop: 44870, tp: 45385, how: null, k: 'zone:1:' + T0, size: 0.04396, opened: (T0 + 120) * 1000 }, Tn = T0 + 3600 + 30, now = Tn * 1000;
    const gone = Z.settleOpen(P, undefined, c15, Tn, now); if (!gone.close || gone.close.how !== 'stop' || gone.close.exitPx !== 44870 || gone.close.exitT !== T0 + 2700) throw new Error('vanished zone not stopped ' + JSON.stringify(gone));
    const still = Z.settleOpen(P, { how: null }, c15, Tn, now); if (!still.close || still.close.how !== 'stop') throw new Error('own stop must beat a rebuild that says open');
    if (Z.settleOpen(P, undefined, c15, T0 + 1800 + 30, now).close) throw new Error('closed before the stop bar finished');
    const own = Z.settleOpen(P, { how: 'target', exitT: T0 + 900, exitPx: 45300 }, c15, T0 + 1800 + 30, now); if (own.close) throw new Error('rebuilt target must not close a trade whose own levels are untouched');
    const short = Z.settleOpen({ ...P, d: -1, stop: 45400, tp: 44700 }, undefined, c15, Tn, now); if (!short.close || short.close.how !== 'target' || short.close.exitPx !== 44700) throw new Error('short target ' + JSON.stringify(short));
    const crowd = { sig: 'crowd', t: T0, d: 1, e: 45125, stop: 44000, tp: null, opened: now - 4 * 86400e3 }; if (!Z.settleOpen(crowd, undefined, c15, Tn, now).drop || Z.settleOpen({ ...crowd, opened: now - 3600e3 }, undefined, c15, Tn, now).drop) throw new Error('3-day safety drop');
    const cr = Z.settleOpen(crowd, { how: '24 hours', exitT: T0 + 900, exitPx: 45050 }, c15, Tn, now); if (!cr.close || cr.close.exitPx !== 45050) throw new Error('crowd close from the rebuild');
    const rb = fs.readFileSync(new URL('./robot.mjs', import.meta.url), 'utf8'); if (!rb.includes('settleOpen(P, T, c15, Tn, now, st15, zm1)') || !rb.includes('L.dropped')) throw new Error('robot does not use settleOpen'); }); }
// Crowd own exit (v12.40): a Crowd trade that vanished from the rebuild closes on its own stop / trend flip / 24 h, not dropped.
{ const Z = await import('./zone_exit.mjs');
  t('crowd exit: vanished Crowd trade judged on its own stop and trend flip', () => {
    const mk = (t, h, l, c) => ({ t, o: c, h, l, c }), T0 = 1797326100, c15 = [mk(T0 - 900, 44700, 44600, 44655), mk(T0, 44800, 44600, 44700), mk(T0 + 900, 44750, 43700, 43800), mk(T0 + 1800, 43900, 43600, 43700)];
    const P = { sig: 'crowd', t: T0, d: 1, e: 44655, stop: 43821, tp: null, opened: (T0 + 5) * 1000 }, Tn = T0 + 2700 + 30, now = Tn * 1000, up = [1, 1, 1, 1];
    const s = Z.settleOpen(P, undefined, c15, Tn, now, up); if (!s.close || s.close.how !== 'stop' || s.close.exitPx !== 43821 || s.close.exitT !== T0 + 1800) throw new Error('crowd stop ' + JSON.stringify(s));
    const f = Z.settleOpen({ ...P, stop: 43000 }, undefined, c15, Tn, now, [1, 1, -1, -1]); if (!f.close || f.close.how !== 'trend flip' || f.close.exitPx !== 43800) throw new Error('crowd flip ' + JSON.stringify(f));
    if (Z.settleOpen({ ...P, stop: 43000 }, undefined, c15, Tn, now, up).close) throw new Error('open crowd closed early');
    if (Z.crowdOwnExit(P, c15, Tn, [1]) !== null) throw new Error('bad trend data must not judge');
    const r = Z.settleOpen(P, { how: null }, c15, Tn, now, up); if (r.close) throw new Error('rebuild still decides while it lists the trade'); }); }
// Stock + coin watch (v12.41): the rules on made-up numbers (drop + profit rule, shells, coin list diff, the record never re-prices an idea).
{ const W = await import('./watch_lib.mjs'), fs = await import('node:fs');
  t('watch: rules, shells, coin diff, honest record, wiring', () => {
    const ramp = (a, b, n = 250) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1)), f = W.priceFacts(ramp(200, 100)), up = W.priceFacts(ramp(100, 200));
    if (!f || f.drop !== 50 || f.above200 !== false || up.drop !== 0 || W.priceFacts(ramp(1, 2, 30)) !== null) throw new Error('price facts ' + JSON.stringify(f));
    const P = W.pickStocks([{ sym: 'A', name: 'A', f, profit: 5e9 }, { sym: 'B', name: 'B', f, profit: -1 }, { sym: 'C', name: 'C', f, profit: null }, { sym: 'D', name: 'D', f: up, profit: 9e9 }, { sym: 'E', name: 'E', f: W.priceFacts(ramp(200, 100, 100)), profit: 1e9 }]);
    if (P.length !== 1 || P[0].sym !== 'A' || !/^Risk: /.test(P[0].risk) || !P[0].fact.includes('50% below')) throw new Error('stock rule ' + JSON.stringify(P.map(x => x.sym)));
    const I = W.ipoRows([{ dealID: 1, companyName: 'Real Co', proposedTickerSymbol: 'RC', expectedPriceDate: '12/18/2026', proposedSharePrice: '15.00-17.00', dollarValueOfSharesOffered: '$300,000,000' }, { dealID: 2, companyName: 'Zed Acquisition Corp', proposedTickerSymbol: 'ZEDU', expectedPriceDate: '12/16/2026', proposedSharePrice: '10.00' }, { dealID: 3, companyName: 'Far Co', expectedPriceDate: '2/01/2027' }],
      [{ dealID: 4, companyName: 'Old Co', proposedTickerSymbol: 'OC', pricedDate: '11/01/2026', proposedSharePrice: '9.00' }, { dealID: 5, companyName: 'New Co', proposedTickerSymbol: 'NC', pricedDate: '12/10/2026', proposedSharePrice: '9.00', dollarValueOfSharesOffered: '$8,000,000' }], '2026-12-15');
    if (I.map(r => r.name).join() !== 'Real Co,New Co,Zed Acquisition Corp' || !I[2].shell || I[0].date !== '2026-12-18' || !/very small/.test(I[1].risk)) throw new Error('ipo rows ' + JSON.stringify(I.map(r => r.name)));
    const prod = n => Array.from({ length: n }, (_, i) => ({ base_currency: 'C' + i, quote_currency: 'USD', status: 'online' })), k = prod(150).map(p => p.base_currency);
    const d0 = W.diffCoins(prod(150), []), d1 = W.diffCoins([...prod(150), { base_currency: 'NEW', quote_currency: 'USD', status: 'online' }, { base_currency: 'OFF', quote_currency: 'USD', status: 'delisted' }], k), d2 = W.diffCoins(prod(20), k), d3 = W.diffCoins(prod(200), k);
    if (d0.fresh.length || !d0.reset || d1.fresh.join() !== 'NEW' || !d2.bad || d2.known !== k || d3.fresh.length || !d3.reset) throw new Error('coin diff');
    const now = Date.parse('2026-12-15T12:00:00Z'), N = W.tokenNews([{ t: now - 3600e3, title: 'Nasdaq plans venue for tokenized stocks', src: 'x', link: 'https://a' }, { t: now - 7200e3, title: 'Nasdaq plans venue for tokenized stocks - Other', src: 'y', link: 'https://b' }, { t: now - 3600e3, title: 'Bitcoin falls again', src: 'x' }, { t: now - 20 * 86400e3, title: 'Old tokenized shares story', src: 'x' }], now);
    if (N.length !== 1) throw new Error('token news ' + N.length);
    const L = []; if (!W.addIdea(L, { id: 'stock:A', kind: 'stock', first: '2026-12-10', px0: 100, bench0: 50 }) || W.addIdea(L, { id: 'stock:A', kind: 'stock', first: '2026-12-12', px0: 80, bench0: 50 }) || W.addIdea(L, { id: 'stock:Z', kind: 'stock', first: '2026-12-12', px0: 0 })) throw new Error('idea added twice / without a price');
    W.addIdea(L, { id: 'stock:T', kind: 'stock', first: '2026-12-15', px0: 10, bench0: 50 });
    const g = W.gradeLedger(L, x => x.id === 'stock:A' ? { px: 110, bench: 51 } : { px: 5, bench: 51 }, '2026-12-15');
    if (g.ledger[0].px0 !== 100 || g.ledger[0].chg !== 10 || g.record.stock.n !== 1 || g.record.stock.avg !== 10 || g.record.stock.bench !== 2 || g.record.stock.ahead !== 1) throw new Error('record ' + JSON.stringify(g.record)); // today's idea is not graded yet
    const y = fs.readFileSync('.github/workflows/news.yml', 'utf8'), app = fs.readFileSync('index.html', 'utf8'), src = fs.readFileSync(new URL('./watch.mjs', import.meta.url), 'utf8');
    if (!fs.readFileSync('.github/workflows/sports.yml', 'utf8').includes('scripts/watch.mjs')) throw new Error('watch not in the Sports robot (the server-timed one)');
    if (!y.includes('scripts/watch.mjs') || !y.includes('data/watch.json data/watch_ledger.json data/watch_state.json')) throw new Error('watch not in the News robot');
    if (!app.includes('id="watchCard"') || !app.includes("data/watch.json?t=") || !app.includes('loadWatch()')) throw new Error('app card missing');
    if (/\bbuy now\b|guarantee/i.test(src + app.slice(app.indexOf('function renderWatch'), app.indexOf('// MARKET BRIEF')))) throw new Error('watch must never read like a tip'); }); }
// Fill-candle target (v12.60): a target touched inside the candle that filled a Zone order counts only when it is certain it came AFTER the fill.
{ const Z = await import('./zone_exit.mjs'), ZL = await import('./zone_coins_lib.mjs'), M = await import('./ready_lib.mjs'), MKZ = await import('../research/zone_coins/maker.mjs'), fs = await import('node:fs');
  t('zone exit: no win from a high made before the fill (fill candle)', () => {
    const mk = (t, o, h, l, c) => ({ t, o, h, l, c }), T0 = 1797307200;
    // long: candle opens high (86,400), falls through the fill (85,700) and closes at 85,930; target 86,150 was only touched on the way down
    const c15 = [mk(T0 - 900, 86500, 86600, 86400, 86420), mk(T0, 86420, 86500, 85650, 85930), mk(T0 + 900, 85930, 86000, 85000, 85100)];
    const P = { sig: 'zone', t: T0, d: 1, e: 85746, stop: 85050, tp: 86147, opened: (T0 + 600) * 1000 }, Tn = T0 + 1800 + 5;
    const a = Z.zoneOwnExit(P, c15, T0 + 900 + 5); if (a.how) throw new Error('phantom same-candle target booked ' + JSON.stringify(a));
    const b = Z.zoneOwnExit(P, c15, Tn); if (b.how !== 'stop' || b.exitT !== T0 + 1800) throw new Error('should stop out next candle ' + JSON.stringify(b));
    const m1ok = [{ t: T0 + 660, h: 86200, l: 85800, c: 86000 }], m1early = [{ t: T0 + 60, h: 86400, l: 86200, c: 86250 }];
    if (Z.zoneOwnExit(P, c15, T0 + 905, m1ok).how !== 'target') throw new Error('a 1-minute candle after the open that reaches the target must count');
    if (Z.zoneOwnExit(P, c15, T0 + 905, m1early).how) throw new Error('a 1-minute candle from before the open must not count');
    const cl = [c15[0], mk(T0, 86420, 86500, 85650, 86200)]; if (Z.zoneOwnExit(P, cl, T0 + 905).how !== 'target') throw new Error('fill candle closing past the target must count');
    if (Z.zoneOwnExit({ ...P, opened: (T0 + 1000) * 1000 }, cl, T0 + 905).how) throw new Error('opened after the candle closed: its high is history');
    const later = [c15[0], mk(T0, 86420, 86500, 85650, 85930), mk(T0 + 900, 85930, 86200, 85900, 86100)]; if (Z.zoneOwnExit(P, later, Tn).how !== 'target') throw new Error('later candles count as before');
    // shared rule code: robot-style counts it, honest styles do not
    const r = ZL.exitOf(c15, 1, 1, 85746, 85050, 86147, T0, 'robot'), h = ZL.exitOf(c15, 1, 1, 85746, 85050, 86147, T0, 'close');
    if (r.how !== 'target' || h.how !== 'stop') throw new Error('lib exit styles ' + r.how + ' / ' + h.how);
    const mm = new Map([[T0, [{ t: T0, o: 86420, h: 86500, l: 86100, c: 86120 }, { t: T0 + 60, o: 86120, h: 86130, l: 85650, c: 85900 }, ...Array.from({ length: 13 }, (_, i) => ({ t: T0 + 120 + i * 60, o: 85900, h: 85990, l: 85850, c: 85930 }))]]]);
    if (ZL.exitOf(c15, 1, 1, 85746, 85050, 86147, T0, 'm1', mm, 85706).how !== 'stop') throw new Error('1-minute replay must not count the early high');
    const row = M.zoneTestRow({ coins: [{ id: 'BTC', days: 370, robot: { win: 74 }, m1: { n: 890, win: 61, pass: false }, usd: { robot: { avg: 50 }, m1: { avg: -15 } } }] });
    if (row.length !== 1 || row[0].ok || !row[0].val.includes('-$15') || M.zoneTestRow(null).length) throw new Error('ready row for the honest Zone test');
    // v12.89: Crowd's three unseen years block "ready", and the app shows them; the main Kalshi Zone bet is watch only
    const cy = JSON.parse(fs.readFileSync(new URL('../data/crowd_years.json', import.meta.url))), cr = M.crowdYearsRow(cy); if (cr.length !== 1 || cr[0].ok !== cy.A.holdsUp || M.crowdYearsRow(null).length) throw new Error('ready row for Crowd on unseen years');
    if (!fs.readFileSync(new URL('./robot.mjs', import.meta.url), 'utf8').includes('if (KZONE_WATCH)') || !fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8').includes('function cyrHTML()')) throw new Error('Crowd years box / Kalshi Zone watch not wired');
    const rb = fs.readFileSync(new URL('./robot.mjs', import.meta.url), 'utf8'), app = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8'), wf = fs.readFileSync(new URL('../.github/workflows/learn.yml', import.meta.url), 'utf8');
    const rule = '(k > j || (d > 0 ? x.c >= tp : x.c <= tp))'; if (!rb.includes(rule) || !app.includes(rule)) throw new Error('robot / app still count a fill-candle target without the close check');
    if (!app.includes('function zctHTML()') || !app.includes("data/zone_coins_test.json?t=") || !wf.includes('research/zone_coins/test.mjs')) throw new Error('honest Zone test not wired (app box / nightly step)');
    // v12.61: the honest re-count of the Zone studies is wired (nightly step, app box) and its output keeps its shape
    if (!app.includes('function zstHTML()') || !app.includes("data/zone_studies.json?t=") || !wf.includes('research/zone_coins/studies.mjs')) throw new Error('honest Zone studies not wired (app box / nightly step)');
    const zs = JSON.parse(fs.readFileSync(new URL('../data/zone_studies.json', import.meta.url), 'utf8')), xw = zs.expiry;
    if (!xw || typeof xw.keep !== 'boolean' || !(xw.n > 0) || xw.periods.length !== zs.periods || zs.session.length !== 4 || !(zs.all.n > 300)) throw new Error('zone_studies.json shape');
    if (xw.keep !== (xw.usd > 0 && xw.periodsUp >= 4 && xw.aheadOfRandom >= 0.9)) throw new Error('zone_studies keep does not follow its fixed rule');
    if (!xw.keep && ZL.E.EXPIRY_SIZE !== 1) throw new Error('Friday window failed the honest count but the robot still sizes it up');
    // v12.75: the honest re-run of the Dec 4 version search is wired (nightly step, app box), keeps its shape, and a longer hold reaches exitOf
    if (!app.includes('function zvHTML()') || !app.includes("data/zone_variants.json?t=") || !wf.includes('research/zone_coins/variants.mjs')) throw new Error('honest Zone version search not wired (app box / nightly step)');
    const zv = JSON.parse(fs.readFileSync(new URL('../data/zone_variants.json', import.meta.url), 'utf8'));
    if (!(zv.tried > 4000) || zv.shown.length !== 4 || zv.shown.some(x => x.exact.periods.length !== zv.periods || x.notReal > x.sameCandleWins) || zv.count.sure.allUp > zv.count.old.allUp || (zv.leads.length === 0) !== /^NO VERSION PASSES/.test(zv.verdict)) throw new Error('zone_variants.json shape');
    if (zv.leads.some(l => !l.beatsRandom || l.periods.some(v => !(v > 0)))) throw new Error('a Zone version is called a lead without passing its fixed rule');
    // v12.86: Zone with resting-order costs: wired (nightly step, app box), cost maths right, verdict follows its fixed rule
    if (!app.includes('function zmHTML()') || !app.includes("data/zone_maker.json?t=") || !wf.includes('research/zone_coins/maker.mjs')) throw new Error('Zone maker-cost test not wired (app box / nightly step)');
    { const MK = MKZ, pub = MK.FEES.find(f => f.verdict);
      if (!pub || MK.FEES.filter(f => f.verdict).length !== 1 || MK.strictPx({ how: 'target', exitPx: 105 }, 1, 100) !== 100 || MK.strictPx({ how: 'stop', exitPx: 90 }, 1, 100) !== 90 - MK.SLIP || MK.strictPx({ how: 'stop', exitPx: 110 }, -1, 100) !== 110 + MK.SLIP) throw new Error('maker test: exit prices (target at its price, stop with slippage)');
      const free = MK.FEES.find(f => f.key === 'free'); if (Math.abs(MK.feeUsd(pub, 50000, 50500, 'target') - (10 + 10.1)) > 1e-9 || Math.abs(MK.feeUsd(free, 50000, 49000, 'stop') - 14.7) > 1e-9 || MK.feeUsd(free, 50000, 50500, 'target') !== 0) throw new Error('maker test: fee maths');
      const zm = JSON.parse(fs.readFileSync(new URL('../data/zone_maker.json', import.meta.url), 'utf8'));
      if (zm.rows.length !== 4 || zm.verdictCase !== pub.key || zm.rows.some(r => r.gross.periods.length !== zm.periods || !r.fees[pub.key] || r.fees[pub.key].usd > r.gross.usd || r.fees.free.usd < r.fees[pub.key].usd) || (zm.leads.length === 0) !== /^NO VERSION PASSES/.test(zm.verdict)) throw new Error('zone_maker.json shape');
      for (const r of zm.rows) { const ok = r.fees[pub.key].allUp && r.aheadOfRandom && !!r.prev && r.prev.fees[pub.key].usd > 0; if (r.lead !== ok || zm.leads.includes(r.key) !== ok) throw new Error('zone_maker: a version is called a lead without passing its fixed rule'); } }
    const flat = Array.from({ length: 40 }, (_, i) => ({ t: T0 + i * 900, o: 100, h: 100.5, l: 99.5, c: 100 }));
    if (ZL.exitOf(flat, 0, 1, 100, 90, 110, T0, 'close', null, null, 8 * 3600).exitT !== T0 + 8 * 3600 || ZL.exitOf(flat, 0, 1, 100, 90, 110, T0, 'close').how !== null) throw new Error('exitOf longest-hold argument'); }); }
// Ready meter (v12.43): go-live list + stricter checks from the robot's own record; display only, written by the robot every run.
{ const M = await import('./ready_lib.mjs');
  t('ready meter: go-live rows, best-trade check, replayed trades out, size, wired in', () => {
    const D = 864e5, t0 = Date.parse('2026-12-01T00:00:00Z'), now = t0 + 12 * D; let bal = 500; const closed = [];
    const add = (sig, pnl, day, o = {}) => { bal += pnl; closed.push({ sig, pnl, opened: t0 + day * D, exitT: (t0 + day * D) / 1000 + 3600, e: 50000, size: 0.02, balanceAfter: +bal.toFixed(2), ...o }); };
    add('crowd', 111, 0); for (let i = 0; i < 12; i++) add('zone', i % 3 ? 3 : -9, 1 + i * 0.5); for (let i = 0; i < 9; i++) add('rules', 4, 2 + i * 0.5); add('zone', 50, 0.2, { exitT: t0 / 1000 - 99 }); // last one = replayed (closed before opened)
    const L = { start: 500, balance: bal, closed, summary: { kalshi: { n: 28, pnl: -109.1 } } }, R = M.readyMeter(L, now, { risk: 0.02, retired: { rules: 1 } }), row = id => R.rows.find(x => x.id === id);
    if (R.trades !== 22 || R.replayed !== 1 || R.pnl !== 135 || R.noBest !== 24) throw new Error('counts ' + JSON.stringify([R.trades, R.replayed, R.pnl, R.noBest]));
    if (!row('trades').ok || !row('profit').ok || !row('zone').ok || !row('drop').ok || !row('lost').ok || R.rulePass !== 5) throw new Error('rule rows');
    if (!row('nobest').ok || R.livePnl !== 99 || !row('live').ok || row('sig:zone').ok || row('sig:crowd').ok || R.ready || R.rows.some(x => x.id === 'sig:rules')) throw new Error('honest rows ' + JSON.stringify(R.rows.map(x => [x.id, x.ok])));
    if (R.signals.find(x => x.sig === 'crowd').need !== 19 || R.signals.find(x => x.sig === 'zone').need !== 8 || R.kalshi.ok) throw new Error('needs');
    if (R.size.riskPct !== 0.02 || R.size.rows[0].risk !== +(bal * 0.02).toFixed(2) || R.size.rows[1].bal !== 1000 || R.size.rows[1].risk !== 20 || !(R.size.lev > 1)) throw new Error('size ' + JSON.stringify(R.size));
    const one = M.readyMeter({ start: 500, balance: 480, closed: [{ sig: 'zone', pnl: -20, opened: t0, exitT: t0 / 1000 + 60, balanceAfter: 480 }], dropped: [{ at: now - D }] }, now);
    if (one.ready || one.rows.find(x => x.id === 'profit').ok || one.rows.find(x => x.id === 'lost').ok || one.rows.find(x => x.id === 'nobest').ok || one.drop !== 0.04) throw new Error('losing case');
    const empty = M.readyMeter({ closed: [] }, now); if (empty.ready || empty.pass > 2 || empty.trades !== 0) throw new Error('empty record must not be ready ' + empty.pass);
    let b2 = 500; const good = []; for (let i = 0; i < 25; i++) for (const sg of ['zone', 'crowd']) { b2 += 5; good.push({ sig: sg, pnl: 5, opened: t0 + i * D / 4, exitT: (t0 + i * D / 4) / 1000 + 600, e: 50000, size: 0.02, balanceAfter: b2 }); }
    if (!M.readyMeter({ start: 500, balance: b2, closed: good }, now).ready) throw new Error('a clean winning record must read ready');
    const rob = fs.readFileSync(new URL('./robot.mjs', import.meta.url), 'utf8'), app = fs.readFileSync('index.html', 'utf8');
    if (!rob.includes("try { L.summary.ready = readyMeter(L, now, { risk: RISK, retired: RETIRED, zoneTest: readJSON('data/zone_coins_test.json', null), crowdYears: readJSON('data/crowd_years.json', null) }); } catch")) throw new Error('robot does not write summary.ready (or not inside try/catch)');
    if (!app.includes('function readyHTML(r)') || !app.includes('${(() => { try { return readyHTML(r); } catch (e) { return \'\'; } })()}') || !app.includes("import('./scripts/ready_lib.mjs")) throw new Error('app meter missing');
    if (!app.includes('Risks ' + Math.round(+rob.match(/RISK = ([\d.]+)/)[1] * 100) + '% of its balance per trade')) throw new Error('app note and robot RISK differ'); }); }
// Sportsbook line record (v12.49): lines saved before the game, graded from the box score, frozen paper tests that cannot be "proven" early.
{ const Br = await import('./book_record_lib.mjs');
  t('book record: snapshot, grading, honest tests', () => {
    const book = { date: '2026-12-16', games: { g1: { players: { A: { pts: [10.5, 0.6, 1.6, 2.3], reb: [4.5, 0.4, 2.4, 1.55] }, B: { pts: [20.5, 0.5, 1.9, 1.9] } } } } };
    const prob = { date: '2026-12-16', games: [{ id: 'g1', time: '2026-12-17T00:00Z', teams: [{ players: [{ name: 'A', st: { pts: { lines: { 10: 0.8, 12: 0.6 } }, reb: { lines: { 4: 0.5, 6: 0.2 } } } }] }] }] };
    const before = Date.parse('2026-12-16T20:00Z'), rows = Br.snapshot(book, prob, [], before); if (rows.length !== 3) throw new Error('rows ' + rows.length);
    const a = rows.find(r => r[1] === 'A' && r[2] === 'pts'); if (!(a[7] > 0.6 && a[7] < 0.8)) throw new Error('model at 11+ must sit between the 10+ and 12+ rows: ' + a[7]);
    if (rows.find(r => r[1] === 'B')[7] !== null) throw new Error('no model row -> null');
    const moved = { ...book, games: { g1: { players: { A: { pts: [12.5, 0.5, 1.9, 1.9] } } } } }, after = Br.snapshot(moved, prob, rows, Date.parse('2026-12-17T01:00Z'));
    if (JSON.stringify(after) !== JSON.stringify(rows)) throw new Error('a started game must keep its pre-game rows');
    const by = new Map([['g1', new Map([['A', { pts: 14, reb: 3, ast: 2 }]])]]), g = Br.gradeRows(rows, by);
    if (g.find(r => r[1] === 'A' && r[2] === 'pts')[8] !== 14 || g.find(r => r[1] === 'B')[8] !== null) throw new Error('grading / void');
    const b1 = Br.betFor('LEAN55', g.find(r => r[1] === 'A' && r[2] === 'pts')); if (!b1 || b1.side !== 'over' || b1.win !== 1 || Math.abs(b1.pnl - 0.6) > 1e-9 || b1.ctl !== -1) throw new Error('lean bet');
    const b2 = Br.betFor('LEAN55', g.find(r => r[1] === 'A' && r[2] === 'reb')); if (!b2 || b2.side !== 'under' || b2.win !== 1 || Math.abs(b2.pnl - 0.55) > 1e-9) throw new Error('lean under bet');
    if (Br.betFor('E5', g.find(r => r[1] === 'B')) !== null || Br.betFor('LEAN55', [0, 0, 'pts', 10, 0.6, 1.6, 2.3, null, 10]) !== null) throw new Error('void / push must not be a bet');
    const R = Br.buildRecord([{ date: '2026-12-16', rows: g }]); if (R.legs !== 2 || R.voids !== 1 || R.lean.hit !== 2 || R.days !== 1) throw new Error('record ' + JSON.stringify(R.lean));
    // 400 winning bets on ONE day must not be "proven" (needs 10 days); 12 good days may be
    const mk = (d, n, got) => ({ date: d, rows: Array.from({ length: n }, (_, i) => ['g' + d, 'P' + i, 'pts', 10.5, 0.6, 1.6, 2.3, 0.7, got(i)]) });
    if (Br.buildRecord([mk('2026-12-01', 400, () => 12)]).tests.some(x => x.status !== 'testing')) throw new Error('proven on one day');
    const many = Array.from({ length: 12 }, (_, d) => mk('2026-12-' + String(d + 1).padStart(2, '0'), 40, i => i % 4 ? 12 : 8)), T = Br.buildRecord(many).tests.find(x => x.id === 'LEAN55');
    if (T.status !== 'proven' || !(T.roi > 0) || T.n !== 480) throw new Error('a clear 12-day winner must read proven: ' + JSON.stringify(T));
    const lose = Array.from({ length: 12 }, (_, d) => mk('2026-12-' + String(d + 1).padStart(2, '0'), 40, i => i % 4 ? 8 : 12)); if (Br.buildRecord(lose).tests.find(x => x.id === 'LEAN55').status !== 'dropped') throw new Error('a clear loser must be dropped');
    if (!fs.readFileSync('.github/workflows/sports.yml', 'utf8').includes('scripts/book_record.mjs')) throw new Error('not in the sports robot');
    const j = JSON.parse(fs.readFileSync('data/sports/book_record.json', 'utf8')); for (const x of j.tests) if (x.status === 'proven' && !(x.n >= 300 && x.days >= 10 && x.roi > 0 && x.t >= 2)) throw new Error('proven too early: ' + x.id);
    const app = fs.readFileSync('index.html', 'utf8'); if (!app.includes('function bookRecHTML(B)') || !app.includes("try { return bookRecHTML(BKR); } catch (e) { return ''; }")) throw new Error('app box missing'); }); }
// Kalshi price study (v12.63): YES costs the ask, NO costs 1 - bid, fee on both; voids are no bet; nothing is "proven" on days already seen.
{ const Ps = await import('./price_study_lib.mjs');
  t('price study: both sides priced right, voids, honest tests', () => {
    const s = Ps.sides(['A', 'pts', 10, 0.7, 0.5, 0.48, 12]); if (!s || s.hit !== 1 || Math.abs(s.yes.cost - 0.5175) > 1e-9 || Math.abs(s.yes.pnl - (1 / 0.5175 - 1)) > 1e-9 || s.no.pnl !== -1 || Math.abs(s.no.cost - (0.52 + 0.07 * 0.52 * 0.48)) > 1e-9) throw new Error('sides ' + JSON.stringify(s));
    if (Ps.sides(['A', 'pts', 10, 0.7, 0.5, 0.48, null]) !== null) throw new Error('did not play must be a void');
    if (Ps.sides(['A', 'pts', 10, 0.7, 0.5, null, 9]).no !== null) throw new Error('no bid -> NO cannot be bought');
    const T = id => Ps.TESTS.find(x => x.id === id);
    if (!Ps.betFor(T('Y10'), ['A', 'pts', 10, 0.7, 0.5, 0.48, 12]) || Ps.betFor(T('Y10'), ['A', 'pts', 10, 0.6, 0.5, 0.48, 12]) || !Ps.betFor(T('Y5'), ['A', 'pts', 10, 0.6, 0.5, 0.48, 12])) throw new Error('YES edge must count the fee');
    const n = Ps.betFor(T('N10'), ['A', 'pts', 10, 0.2, 0.5, 0.48, 9]); if (!n || n.win !== 1 || n.ctl !== -1 || Ps.betFor(T('N5'), ['A', 'pts', 10, 0.45, 0.5, 0.48, 9])) throw new Error('NO bet');
    // 12 clearly winning days: PROVEN only when they are fresh days; the same days before the rules were fixed stay IN TEST
    const mk = (d, got) => ({ date: d, rows: Array.from({ length: 40 }, (_, i) => ['P' + i, 'pts', 10, 0.7, 0.5, 0.48, got(i)]) });
    const dec = Array.from({ length: 12 }, (_, d) => mk('2026-12-' + String(d + 1).padStart(2, '0'), i => i % 4 ? 12 : 8)), jan = Array.from({ length: 12 }, (_, d) => mk('2027-01-' + String(d + 1).padStart(2, '0'), i => i % 4 ? 12 : 8));
    const y = S => S.tests.find(x => x.id === 'Y10'); if (y(Ps.buildStudy(dec)).status !== 'testing' || !(y(Ps.buildStudy(dec)).all.roi > 0)) throw new Error('days already seen must not prove a test');
    const J = Ps.buildStudy(jan); if (y(J).status !== 'proven' || y(J).fresh.n !== 480 || J.lines !== 480) throw new Error('a clear fresh winner must read proven: ' + JSON.stringify(y(J)));
    if (y(Ps.buildStudy([mk('2027-01-01', () => 12), mk('2027-01-02', () => 12)])).status !== 'testing') throw new Error('proven on two days');
    const lose = Array.from({ length: 12 }, (_, d) => mk('2027-01-' + String(d + 1).padStart(2, '0'), i => i % 4 ? 8 : 12)); if (y(Ps.buildStudy(lose)).status !== 'dropped') throw new Error('a clear loser must be dropped');
    if (Ps.FRESH_FROM !== '2026-12-17') throw new Error('the fresh-day line must not move (a new rule = a new id)');
    if (!fs.readFileSync('.github/workflows/sports.yml', 'utf8').includes('scripts/price_study.mjs')) throw new Error('not in the sports robot');
    const j = JSON.parse(fs.readFileSync('data/sports/price_study.json', 'utf8')); for (const x of j.tests) if (x.status === 'proven' && !(x.fresh.n >= 300 && x.fresh.days >= 10 && x.fresh.roi > 0 && x.fresh.t >= 2)) throw new Error('proven too early: ' + x.id);
    const app = fs.readFileSync('index.html', 'utf8'); if (!app.includes('function priceStudyHTML(P)') || !app.includes("try { return priceStudyHTML(PST); } catch (e) { return ''; }")) throw new Error('app box missing'); }); }
// Kalshi price moves (v12.64): first price of the day vs last price before each player's game; prices after tip-off never count; honest tests.
{ const Pm = await import('./price_moves_lib.mjs');
  t('price moves: open / close kept right, after tip-off ignored, costs, honest tests', () => {
    const day = { date: '2027-01-05' }, tips = { A: '2027-01-06T00:00:00Z' }, pr = (ask, bid) => ({ A: { pts: [[10, ask, bid]], stl: [[1, 0.5, 0.4]] } });
    Pm.addSnapshot(day, '2027-01-05T10:00:00Z', pr(0.50, 0.46), tips, () => 0.7); Pm.addSnapshot(day, '2027-01-05T16:00:00Z', pr(0.55, 0.53), tips, () => 0.6); Pm.addSnapshot(day, '2027-01-05T23:00:00Z', pr(0.60, 0.59), tips, () => 0.65);
    if (Pm.addSnapshot(day, '2027-01-06T00:30:00Z', pr(0.99, 0.98), tips, () => 0.9) !== 0) throw new Error('a price after tip-off was used');
    const L = day.lines['A|pts|10']; if (Object.keys(day.lines).length !== 1 || !L || L[0][0] !== 14 || L[0][1] !== 0.5 || L[0][3] !== 0.7 || L[1][0] !== 1 || L[1][1] !== 0.6 || L[1][2] !== 0.59 || L[2] !== 3 || day.snaps !== 3) throw new Error('open / close ' + JSON.stringify(day));
    if (Math.abs(Pm.costOf(L[0], 'yes') - 0.5175) > 1e-9 || Math.abs(Pm.costOf(L[0], 'no') - (0.54 + 0.07 * 0.54 * 0.46)) > 1e-9 || Pm.costOf([5, 0.5, null, null], 'no') !== null) throw new Error('cost');
    // 12 days x 40 players: model 70% in the morning at a 50c ask, price rises to 60c, 3 of 4 hit
    const mk = d => ({ date: d, lines: Object.fromEntries(Array.from({ length: 40 }, (_, i) => ['P' + i + '|pts|10', [[14, 0.50, 0.46, 0.7], [1, 0.60, 0.59, 0.65], 3]])) });
    const got = (d, p) => +p.slice(1) % 4 ? 12 : 8, T = (S, id) => S.tests.find(x => x.id === id);
    const dec = Pm.buildMoves(Array.from({ length: 12 }, (_, d) => mk('2026-12-' + String(d + 1).padStart(2, '0'))), got), jan = Pm.buildMoves(Array.from({ length: 12 }, (_, d) => mk('2027-01-' + String(d + 1).padStart(2, '0'))), got);
    if (T(dec, 'OY10').status !== 'testing' || !(T(dec, 'OY10').all.roi > 0)) throw new Error('days already seen must not prove a test');
    if (T(jan, 'OY10').status !== 'proven' || T(jan, 'OY10').fresh.n !== 480 || !(T(jan, 'OY10').all.mark > 0) || T(jan, 'OY10').all.markOur !== 1) throw new Error('a clear fresh winner must read proven: ' + JSON.stringify(T(jan, 'OY10')));
    if (T(jan, 'MU5').all.n !== 480 || T(jan, 'MD5').all.n !== 0 || T(jan, 'ON10').all.n !== 0) throw new Error('move tests');
    if (jan.both !== 480 || !(jan.drift.errClose < jan.drift.errOpen) || Math.abs(jan.drift.move - 0.115) > 1e-9) throw new Error('drift ' + JSON.stringify(jan.drift));
    const v = Pm.buildMoves([mk('2027-01-01')], (d, p) => p === 'P0' ? null : p === 'P1' ? undefined : 12); if (v.voids !== 1 || v.waiting !== 1 || v.graded !== 38) throw new Error('void / not graded yet');
    // a line seen only close to the game has no "early" price: it must not enter the early-vs-late numbers
    const late = Pm.buildMoves([{ date: '2027-01-01', lines: { 'A|pts|10': [[2.5, 0.5, 0.46, 0.7], [1, 0.6, 0.59, 0.65], 2] } }], () => 12); if (late.both !== 0 || T(late, 'OY10').all.n !== 0) throw new Error('late-only line counted as early');
    if (Pm.FRESH_FROM !== '2026-12-18' || Pm.TESTS.map(x => x.id).join() !== 'OY10,ON10,MU5,MD5') throw new Error('the frozen rules must not move (a new rule = a new id)');
    if (!fs.readFileSync('.github/workflows/sports.yml', 'utf8').includes('scripts/price_moves.mjs')) throw new Error('not in the sports robot');
    const j = JSON.parse(fs.readFileSync('data/sports/price_moves.json', 'utf8')); for (const x of j.tests) if (x.status === 'proven' && !(x.fresh.n >= 300 && x.fresh.days >= 10 && x.fresh.roi > 0 && x.fresh.t >= 2)) throw new Error('proven too early: ' + x.id);
    const app = fs.readFileSync('index.html', 'utf8'); if (!app.includes('function priceMovesHTML(M)') || !app.includes("try { return priceMovesHTML(PMV); } catch (e) { return ''; }")) throw new Error('app box missing'); }); }
// Price today on the player page (v13.35): first look vs last look per line from the day file; one look or no bid = no move; rough first price flagged.
{ const Pm = await import('./price_moves_lib.mjs'), fs = await import('node:fs');
  t('price today: first vs last look per line, no move from one look, rough first price, record, wired', () => {
    const day = { date: '2027-01-05' }, tips = { 'A B': '2027-01-06T00:00:00Z' }, pr = (a1, b1, a2, b2) => ({ 'A B': { pts: [[10, a1, b1], [20, a2, b2]] } });
    Pm.addSnapshot(day, '2027-01-05T10:00:00Z', pr(0.50, 0.46, 0.30, 0.10), tips, () => 0.7); Pm.addSnapshot(day, '2027-01-05T23:00:00Z', pr(0.60, 0.58, 0.20, 0.18), tips, () => 0.6);
    const T = Pm.todayOpen(day), P = T.players['A B']; if (T.date !== '2027-01-05' || T.lines !== 2 || T.moved !== 1 || !P || P.tip !== '2027-01-06T00:00:00.000Z') throw new Error('today file ' + JSON.stringify(T).slice(0, 200));
    const [a, b] = P.s.pts; if (a[0] !== 10 || a[1] !== 0.48 || a[2] !== 0.59 || a[3] !== 11 || a[4] !== 14 || a[5] !== 1 || a[6] !== 0) throw new Error('line row ' + a.join());
    if (b[0] !== 20 || b[3] !== -1 || b[6] !== 1) throw new Error('rough first price ' + b.join()); // 20c mid -> 19c mid, first look had 20c between bid and ask
    if (Pm.moveOf([[5, 0.5, 0.4, null], [5, 0.5, 0.4, null], 1]) !== null || Pm.moveOf([[9, 0.5, null, null], [1, 0.6, 0.5, null], 2]) !== null || Pm.moveOf([[9, 0.5, 0.4, null], [8.5, 0.6, 0.5, null], 2]) !== null) throw new Error('one look / no bid / under an hour must give no move');
    const one = { date: 'x', lines: { 'C|pts|5': [[5, 0.5, 0.4, null], [5, 0.5, 0.4, null], 1] } }; if (Pm.todayOpen(one).lines !== 0 || Pm.todayOpen(null).lines !== 0) throw new Error('empty day');
    const R = Pm.moveRecord({ gradedDays: 3, drift: { errOpen: 0.2, errClose: 0.1 }, tests: [{ id: 'MU5', status: 'testing', all: { n: 10, days: 3, roi: -0.02 } }, { id: 'MD5', status: 'testing', all: { n: 0 } }] }); if (!R.up || R.up.n !== 10 || R.down !== null || R.days !== 3) throw new Error('record');
    const j = JSON.parse(fs.readFileSync('data/sports/price_today.json', 'utf8')); if (!j.players || !('record' in j) || !('date' in j)) throw new Error('file shape');
    for (const P of Object.values(j.players)) for (const rows of Object.values(P.s)) for (const r of rows) if (r.length !== 7 || !(r[1] > 0 && r[1] < 1 && r[2] > 0 && r[2] < 1) || Math.abs(r[3] - (r[2] - r[1]) * 100) > 0.6 || !(r[4] - r[5] >= 1)) throw new Error('bad row ' + r.join());
    if (!fs.readFileSync('scripts/price_moves.mjs', 'utf8').includes('todayOpen(loadDay(DIR, d))')) throw new Error('not written by the price-moves step');
    const app = fs.readFileSync('index.html', 'utf8'); if (!app.includes('function ppMoveHTML(name, k, line, date)') || !app.includes('price += ppMoveHTML(p.name, k, line, PROB.date)') || !app.includes("getJSON('data/sports/price_today.json?t='")) throw new Error('app box missing'); }); }
// Price + model mix (v12.70): the mix is fitted on earlier days only; a useless model gets no weight; nothing is proven on days already seen.
{ const Pb = await import('./price_blend_lib.mjs');
  t('price mix: walk-forward, model weight honest, frozen tests, proven only on new days', () => {
    let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648, cl = p => Math.min(0.97, Math.max(0.03, p));
    // truth = the "true" chance; the price sees it with a little noise; the model is either pure noise (knows nothing) or sees truth too
    const mk = (date, n, modelKnows, flip) => ({ date, rows: Array.from({ length: n }, (_, i) => { const tr = 0.1 + 0.8 * rnd(), pr = cl(tr + (rnd() - 0.5) * (modelKnows ? 0.3 : 0.04)), m = modelKnows ? cl(tr + (rnd() - 0.5) * 0.04) : cl(0.1 + 0.8 * rnd()), hit = rnd() < tr ? 1 : 0; return ['P' + (i % 60), 'pts', 10, +m.toFixed(3), +(pr + 0.005).toFixed(3), +(pr - 0.005).toFixed(3), (flip ? 1 - hit : hit) ? 12 : 8]; }) });
    const dd = (mo, k) => mo + String(k + 1).padStart(2, '0');
    seed = 7; const dumb = Pb.buildBlend(Array.from({ length: 12 }, (_, k) => mk(dd('2027-01-', k), 600, false)));
    if (!dumb.now || dumb.now.share > 0.08 || dumb.now.t >= 2 || dumb.status === 'proven') throw new Error('a model that knows nothing must get no weight: ' + JSON.stringify(dumb.now) + ' ' + dumb.status);
    seed = 7; const smart = Pb.buildBlend(Array.from({ length: 13 }, (_, k) => mk(dd('2027-01-', k), 600, true)));
    if (smart.status !== 'proven' || !(smart.now.share > 0.6) || !(smart.fresh.mix < smart.fresh.price) || smart.freshDays !== 10) throw new Error('a model that knows more must read proven: ' + smart.status + ' ' + JSON.stringify(smart.now) + ' ' + smart.freshDays);
    seed = 7; const seen = Pb.buildBlend(Array.from({ length: 13 }, (_, k) => mk(dd('2026-12-', k), 600, true)));
    if (seen.status !== 'testing' || seen.freshDays !== 0 || seen.tests.some(x => x.status !== 'testing')) throw new Error('days already seen must not prove anything');
    // walk-forward: the forecast for a day must not depend on that day's own results
    seed = 7; const A = Array.from({ length: 5 }, (_, k) => mk(dd('2027-01-', k), 600, true)); seed = 7; const B2 = Array.from({ length: 5 }, (_, k) => mk(dd('2027-01-', k), 600, true, k === 4));
    const la = Pb.buildBlend(A).byDay.at(-1), lb = Pb.buildBlend(B2).byDay.at(-1); if (la.date !== '2027-01-05' || la.c !== lb.c || la.share !== lb.share) throw new Error('the mix used the day it was scored on');
    if (Pb.buildBlend(A).byDay[0].date !== '2027-01-04') throw new Error('the mix must wait for ' + Pb.MIN_FIT + ' earlier lines');
    // a bet must clear the fee: mix 0.53 vs ask 0.50 -> cost 0.5175 -> M1 fires, M3 does not; and it takes the better side
    const T = id => Pb.TESTS.find(x => x.id === id), r = ['A', 'pts', 10, 0.6, 0.5, 0.48, 12];
    const b1 = Pb.betFor(T('M1'), r, 0.53); if (!b1 || b1.side !== 'yes' || b1.win !== 1 || Pb.betFor(T('M3'), r, 0.53) || Pb.betFor(T('M1'), r, 0.5)) throw new Error('bet must count the fee');
    const bn = Pb.betFor(T('M3'), r, 0.3); if (!bn || bn.side !== 'no' || bn.win !== 0 || bn.pnl !== -1) throw new Error('NO side');
    if (Pb.sample('d', ['A', 'pts', 10, 0.6, 0.5, 0.48, null]) || Pb.sample('d', ['A', 'pts', 10, 0.6, 0.5, null, 9])) throw new Error('void / unpriced rows must be left out');
    if (Pb.FRESH_FROM !== '2026-12-18' || Pb.TESTS.map(x => x.id + x.need).join() !== 'M10.01,M30.03') throw new Error('the frozen rules must not move (a new rule = a new id)');
    const tn = Pb.tonight({ a: 0, b: 1, c: 0 }, { 'A B': { pts: [[10, 0.5, 0.48], [15, 0.3, 0]] } }, () => 0.9); if (tn.length !== 1 || tn[0].edge > 0) throw new Error('tonight list');
    if (!fs.readFileSync('.github/workflows/sports.yml', 'utf8').includes('scripts/price_blend.mjs')) throw new Error('not in the sports robot');
    const src = fs.readFileSync('scripts/price_blend.mjs', 'utf8'); if (!src.includes('list: proven ?')) throw new Error("tonight's list must wait for a proven test");
    const j = JSON.parse(fs.readFileSync('data/sports/price_blend.json', 'utf8')); if (j.status === 'proven' && !(j.freshDays >= 10 && j.fresh.mix < j.fresh.price && j.now.t >= 2)) throw new Error('mix proven too early');
    for (const x of j.tests) if (x.status === 'proven' && !(x.fresh.n >= 300 && x.fresh.days >= 10 && x.fresh.roi > 0 && x.fresh.t >= 2)) throw new Error('proven too early: ' + x.id);
    if ((j.tonight && j.tonight.list || []).length && !j.tests.some(x => x.status === 'proven')) throw new Error('an unproven list is published');
    const app = fs.readFileSync('index.html', 'utf8'); if (!app.includes('function priceBlendHTML(P)') || !app.includes("try { return priceBlendHTML(PBL); } catch (e) { return ''; }")) throw new Error('app box missing'); }); }
// BRK live check (v12.57): live paper bets vs Kalshi's price record and the replay in the same windows; the verdict must be the honest one.
{ const Bl = await import('../research/kalshi_lab/brk_live_lib.mjs');
  const mkW = (n, liveP, recP) => { const M = [], C = {}, live = [], rep = []; for (let i = 0; i < n; i++) { const o = 1797000000 + i * 900, tk = 'W' + i, win = i % 10 < 7; M.push({ t: tk, o: new Date(o * 1000).toISOString(), res: win ? 'yes' : 'no' });
      C[tk] = [[o + 120, recP, recP - 0.01, recP, recP - 0.01], [o + 180, recP, recP - 0.01, recP, recP - 0.01]]; rep.push([tk, 'yes', 2, 'B', 0, recP, win ? 1 : 0]); if (i >= n - 120) live.push({ tk, side: 'yes', p: liveP, t: (o + 130) * 1000, res: win ? 'yes' : 'no' }); } return [live, M, C, rep]; };
  t('BRK live check: real prices + replay also up = good stretch', () => { const r = Bl.check(...mkW(600, 0.64, 0.64)); if (r.verdict !== 'GOOD STRETCH' || !r.price.ok || r.grading.wrong || r.live.bets !== 120 || r.same.replayBets !== 120) throw new Error(JSON.stringify([r.verdict, r.live.bets, r.same.replayBets])); });
  t('BRK live check: paper price below Kalshi\'s record is called out', () => { const r = Bl.check(...mkW(600, 0.55, 0.64)); if (r.verdict !== 'PAPER PRICE TOO KIND' || r.price.cheaperThanRecord !== 120) throw new Error(r.verdict); });
  t('BRK live check: a wrong result is called out; under 100 bets is early', () => { const [l, M, C, R] = mkW(600, 0.64, 0.64); l[5].res = l[5].res === 'yes' ? 'no' : 'yes'; if (Bl.check(l, M, C, R).verdict !== 'GRADING MISMATCH') throw new Error('mismatch');
    if (Bl.check(l.slice(0, 50), M, C, R).verdict !== 'EARLY') throw new Error('early'); if (Bl.cents(0.64, true).c <= 0 || Bl.cents(0.64, false).c >= -64) throw new Error('fee');
    if (Bl.mergeLedger([['a', 'yes', 0.5, 1, 'A', 0, 2, 'yes']], [{ rule: 'BRK', ticker: 'b', side: 'no', price: 0.6, t: 2 }, { rule: 'MAX', ticker: 'c', side: 'no', price: 0.6, t: 3 }]).length !== 2) throw new Error('ledger'); });
  t('BRK live check: wired + file shape', () => { if (!fs.readFileSync('.github/workflows/learn.yml', 'utf8').includes('research/kalshi_lab/brk_live_check.mjs')) throw new Error('nightly step missing');
    const j = JSON.parse(fs.readFileSync('data/brk_live_check.json', 'utf8')); if (!j.verdict || !j.plain || !j.live || !(j.live.bets >= 200) || !j.same || !j.price) throw new Error('shape');
    const app = fs.readFileSync('index.html', 'utf8'); if (!app.includes('function brkLiveHTML(L)') || !app.includes("try { return brkLiveHTML(BRKL); } catch (e) { return ''; }")) throw new Error('app box missing'); }); }
{ const L = await import('./h2h_factors_lib.mjs'), T = await import('../research/nba_h2h/factors_test.mjs'), fs = await import('node:fs'); // measured reasons (v12.69): only tested reasons get a size; unproven ones are said to be unproven
  t('H2H measured reasons: rule + lines + wired', () => { if (T.verdictOf(5, 6) !== 'proven' || T.verdictOf(4, 6) !== 'leans' || T.verdictOf(4, 5) !== 'leans' || T.verdictOf(5, 4) !== 'no' || T.verdictOf(3, 6) !== 'no') throw new Error('rule');
    const st = v => ({ pts: { verdict: v }, reb: { verdict: 'no' }, ast: { verdict: v }, tpm: { verdict: 'no' } }), FX = { factors: [{ id: 'out', i: 2, name: 'Teammates out', lo: 'teammates back', hi: 'teammates out', stats: st('proven'), best: 'proven' }, { id: 'b2b', i: 3, bin: 1, name: 'B2B', hi: 'played yesterday', stats: st('no'), best: 'no' }, { id: 'start', i: 4, bin: 1, name: 'Starter', hi: 'starts', stats: st('proven'), best: 'proven' }] };
    const beta = Object.fromEntries(L.MOVE_STATS.map(k => [k, [0, 1, 0.2, -0.5, 0.3]])), X = Object.fromEntries(L.MOVE_STATS.map(k => [k, [1, 2, 0.5, 1, 1]])), m = L.movesOf(FX, beta, X);
    if (m.length !== 1 || m[0][0] !== 'teammates out' || m[0][1].pts !== 11 || m[0][1].ast !== 11 || 'reb' in m[0][1] || m[0][2] !== 1) throw new Error('moves ' + JSON.stringify(m));
    const X2 = Object.fromEntries(L.MOVE_STATS.map(k => [k, [1, 2, -0.5, 0, 0]])), m2 = L.movesOf(FX, beta, X2); if (m2.length !== 1 || m2[0][0] !== 'teammates back' || m2[0][1].pts !== -10) throw new Error('moves back');
    if (L.movesOf(null, beta, X).length || !L.unproven(FX, 'b2b') || L.unproven(FX, 'out') || L.unproven(null, 'b2b') || L.unproven(FX, 'zzz')) throw new Error('unproven');
    const j = JSON.parse(fs.readFileSync('data/sports/h2h_factors.json', 'utf8')); if (!(j.games > 20000) || j.periods !== 6 || j.factors.length !== T.FACTORS.length || !j.factors.every(f => ['pts', 'reb', 'ast', 'tpm', 'pra'].every(k => f.stats[k] && ['proven', 'leans', 'no'].includes(f.stats[k].verdict) && f.stats[k].verdict === T.verdictOf(f.stats[k].helps, f.stats[k].dir)))) throw new Error('file shape');
    if (!fs.readFileSync('.github/workflows/learn.yml', 'utf8').includes('research/nba_h2h/factors_test.mjs')) throw new Error('nightly step missing');
    if (!fs.readFileSync('scripts/prob_engine.mjs', 'utf8').includes('movesOf(FX, M.beta, f.X)') || !fs.readFileSync('scripts/h2h.mjs', 'utf8').includes("unproven(FX, 'b2b')")) throw new Error('robot not wired');
    const app = fs.readFileSync('index.html', 'utf8'); if (!app.includes('function h2hMovesHTML(mv)') || !app.includes('function h2hFactorsHTML(F)') || !app.includes('return h2hFactorsHTML(H2HF)')) throw new Error('app box missing'); }); }
{ const T = await import('../research/nba_h2h/notes_test.mjs'), fs = await import('node:fs'); // notes test (v12.94): rule-of-thumb notes end with the measured size; unproven ones go grey
  t('H2H notes test: rule + replay + note wording + wired', () => { if (T.verdictOf(6, 5, 96) !== 'real' || T.verdictOf(6, 5, 92) !== 'leans' || T.verdictOf(5, 5, 99) !== 'leans' || T.verdictOf(6, 1.5, 99) !== 'no' || T.verdictOf(4, 9, 99) !== 'no' || T.verdictOf(6, 0, 99) !== 'no') throw new Error('rule');
    // tiny replay: team A's star (30 min, 20 pts) plays 6 games, then sits; his teammate must be flagged scoreOut (fresh) in game 7 only, and the star 'back' when he returns after 3 missed
    const rows = [], mk = (g, d, p, tm, opp, min, pts) => rows.push({ g, d, p, tm, opp, pos: 'G', min, pts, reb: 3, ast: 2, tpm: 1 });
    for (let i = 1; i <= 10; i++) { const d = `2026-11-${String(i * 2).padStart(2, '0')}`, g = 'g' + i; if (i <= 6 || i === 10) mk(g, d, 'Star', 'A', 'B', 30, 20); mk(g, d, 'Mate', 'A', 'B', 28, 10 + (i > 6 ? 4 : 0)); mk(g, d, 'Opp', 'B', 'A', 30, 15); }
    const S = T.subjectsOf(rows), mate = S.filter(s => s.got.pts === 14 || s.got.pts === 10), fired = S.filter(s => s.f.scoreOut === 1);
    if (fired.length !== 3 || fired.some(s => s.got.pts !== 14) || fired[0].fr.scoreOut !== 1) throw new Error('teammate-out replay ' + fired.length);
    if (S.filter(s => s.f.back === 1).length !== 1 || !S.some(s => s.f.oppPos === 1)) throw new Error('back / opponent replay');
    const NJ = { notes: [{ id: 'a', verdict: 'real', pct: 10.4, stat: 'points', fresh: { pct: 14 }, long: { pct: 1.3 } }, { id: 'b', verdict: 'no', pct: 0.8, stat: 'points' }, { id: 'c', verdict: 'few' }, { id: 'd', verdict: 'leans', pct: -8.9, stat: 'points' }] };
    const a = T.noteOf(NJ, 'a', 0), al = T.noteOf(NJ, 'a', 5), b = T.noteOf(NJ, 'b'), d = T.noteOf(NJ, 'd');
    if (a.v !== 'real' || !/^\+14% points in past games like this \(tested\)$/.test(a.t) || al.v !== 'in' || !/already out 5 games/.test(al.t) || b.v !== 'no' || !/no clear change in points/.test(b.t) || !/not in every period/.test(d.t) || T.noteOf(NJ, 'c') !== null || T.noteOf(null, 'a') !== null || T.noteOf(NJ, 'zz') !== null) throw new Error('note wording');
    const j = JSON.parse(fs.readFileSync('data/sports/h2h_notes.json', 'utf8')); if (!(j.subjects > 20000) || j.periods !== 6 || j.notes.length !== T.NOTES.length) throw new Error('file shape');
    for (const x of j.notes) { if (x.verdict === 'few') continue; if (x.per.length !== 6 || x.verdict !== T.verdictOf(x.ok, x.pct * x.dir > 0 ? x.pct : 0, x.luck) || !(x.n >= T.MINN)) throw new Error('row ' + x.id); }
    const h = fs.readFileSync('scripts/h2h.mjs', 'utf8'); if (!fs.readFileSync('.github/workflows/learn.yml', 'utf8').includes('research/nba_h2h/notes_test.mjs') || !h.includes("meas('scoreOut'") || !h.includes("noteOf(NJ, 'back')")) throw new Error('not wired');
    const app = fs.readFileSync('index.html', 'utf8'); if (!app.includes('function h2hNotesHTML(N)') || !app.includes('return h2hNotesHTML(H2HN)')) throw new Error('app box missing'); }); }
{ const T = await import('../research/nba_h2h/rest_test.mjs'), fs = await import('node:fs'); // back-to-back rest (v12.72): sits are read from the box scores; the note only speaks when the test says it is real
  t('H2H back-to-back rest: cases + rule + note + wired', () => { const row = (g, d, p, tm, min) => ({ g, d, p, tm, min, pts: 1 }), R = [];
    for (let i = 0; i < 6; i++) for (const p of ['A', 'B', 'C']) R.push(row('g' + i, '2026-11-' + String(1 + 2 * i).padStart(2, '0'), p, 'XX', p === 'C' ? 10 : 34)); // 6 games every other day, A and B regulars, C bench
    R.push(row('g6', '2026-11-12', 'A', 'XX', 30)); // back-to-back (11th -> 12th): A plays, B sits, C (bench) is no case
    R.push(row('g7', '2026-11-14', 'A', 'YY', 30)); // A traded: his XX game on the 15th is not a sit
    R.push(row('g8', '2026-11-15', 'C', 'XX', 12));
    const C = T.casesOf(R), b = C.filter(c => c.d === '2026-11-12'); if (b.length !== 2 || !b.every(c => c.b2b === 1) || b.find(c => c.p === 'A').sat !== 0 || b.find(c => c.p === 'B').sat !== 1 || C.some(c => c.p === 'C') || C.some(c => c.d === '2026-11-15')) throw new Error('cases ' + JSON.stringify(C.slice(-4)));
    if (C.filter(c => c.d === '2026-11-11').length !== 2 || C.some(c => c.d === '2026-11-11' && (c.b2b || c.sat))) throw new Error('rested night');
    if (T.verdictOf(6) !== 'real' || T.verdictOf(5) !== 'leans' || T.verdictOf(4) !== 'no') throw new Error('rule');
    const RJ = { verdict: 'real', all: { b2b: { pct: 13.4 }, rest: { pct: 5.9 } }, habit: { real: true }, players: { Sit: [6, 3, 2, 1, ''], Play: [8, 1, 0, 0, ''], New: [2, 2, 2, 2, ''] } };
    const a = T.restNote(RJ, 'Sit'), p = T.restNote(RJ, 'Play'), n = T.restNote(RJ, 'New'), u = T.restNote(RJ, 'Nobody');
    if (a.risk !== 1 || !/sat 3 of his 6/.test(a.t) || !/confirmed in/.test(a.t) || p.risk !== 0 || !/sat 1 of his 8/.test(p.t) || n.risk !== 0 || /he sat/.test(n.t) || u.risk !== 0 || !/13%/.test(u.t)) throw new Error('note');
    if (T.restNote({ ...RJ, verdict: 'no' }, 'Sit') !== null || T.restNote(null, 'Sit') !== null) throw new Error('note must stay silent when unproven');
    const j = JSON.parse(fs.readFileSync('data/sports/h2h_rest.json', 'utf8')); if (!(j.cases > 5000) || j.periods !== 6 || j.per.length !== 6 || j.verdict !== T.verdictOf(j.up) || j.minVerdict !== T.verdictOf(j.minDn) || !(j.all.b2b.n > 500) || !(Object.keys(j.players).length > 50)) throw new Error('file shape');
    if (!fs.readFileSync('.github/workflows/learn.yml', 'utf8').includes('research/nba_h2h/rest_test.mjs') || !fs.readFileSync('scripts/h2h.mjs', 'utf8').includes('restNote(RJ, p.name)')) throw new Error('not wired');
    const app = fs.readFileSync('index.html', 'utf8'); if (!app.includes('function h2hRestHTML(R, J)') || !app.includes('return h2hRestHTML(H2HR, J)')) throw new Error('app box missing'); }); }
{ const B = await import('./board_check_lib.mjs'), fs = await import('node:fs'); // board check (v12.79): Claude's chance vs the model's chance on the real board; the switch needs every check of the fixed rule
  t('Board check: targets + rule + switch + wired', () => {
    const pt = B.parseTarget; if (JSON.stringify(pt('7+ rebounds')) !== '{"n":7,"k":"reb"}' || pt('Over 8.5 rebounds').n !== 9 || pt('20+ PRA').k !== 'pra' || pt('3+ threes').k !== 'tpm' || pt('16+ points').k !== 'pts' || pt('4+ assists').k !== 'ast' || pt('12+ pts+reb').k !== 'pr' || pt('Over 11.5 assists + points').k !== 'pa' || pt('9+ reb+ast').k !== 'ra' || !B.isPair('12+ pts+reb') || B.isPair('20+ PRA') || B.isPair('7+ rebounds') || pt('12+ pts+stl') !== null || pt('win') !== null) throw new Error('targets');
    if (B.pickKey('Nikola Jokić', '7+  Rebounds') !== B.pickKey('nikola jokic', '7+ rebounds') || B.pickKey('Jaren Jackson Jr.', 'x') !== B.pickKey('Jaren Jackson', 'x')) throw new Error('names');
    // model clearly better on 12 days, 30 picks a day: every check true -> passed; too few days -> not passed; Claude better -> not passed
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, mk = (nd, good) => { const R = []; for (let d = 0; d < nd; d++) for (let i = 0; i < 30; i++) { const tr = 0.55 + 0.4 * rnd(), y = rnd() < tr ? 1 : 0, noisy = Math.min(0.97, Math.max(0.5, 0.75 + 0.6 * (rnd() - 0.5))); R.push({ d: '2026-12-' + String(d + 1).padStart(2, '0'), kind: 'solid', pb: good ? noisy : tr, pm: good ? tr : noisy, y }); } return R; };
    const a = B.score(mk(12, true)), b = B.score(mk(6, true)), c = B.score(mk(12, false));
    if (!a.passed || !Object.values(a.checks).every(Boolean) || a.all.n !== 360 || !/MODEL TAKES OVER/.test(a.verdict)) throw new Error('should pass ' + JSON.stringify(a.checks));
    if (b.passed || b.checks.days || !/In test/.test(b.verdict)) throw new Error('6 days must not pass'); if (c.passed || c.checks.forecast || !/stays in charge/.test(c.verdict)) throw new Error('Claude better must not pass');
    if (B.score([]).passed || B.RULE.days !== 10 || B.RULE.picks !== 300 || B.RULE.t !== 2) throw new Error('rule changed: a new rule needs a new record');
    const pick = { player: 'A B', target: '7+ rebounds', hit_prob: 0.9 }, td = { picks: { [B.pickKey('A B', '7+ rebounds')]: 0.8 } };
    if (B.rankChance(pick, { on: false, today: td }) !== 0.9 || B.rankChance(pick, { on: true, today: td }) !== 0.8 || B.rankChance(pick, null) !== 0.9 || B.rankChance({ ...pick, player: 'C' }, { on: true, today: td }) !== 0.9) throw new Error('switch');
    // the mix (v12.84): fixed half-and-half; takes over only when it passes the rule against Claude AND against the model
    if (B.MIXW !== 0.5 || B.mixChance(0.9, 0.9) !== 0.9 || !(B.mixChance(0.9, 0.6) > 0.6 && B.mixChance(0.9, 0.6) < 0.9) || B.mixChance(0.6, 0.9) !== B.mixChance(0.9, 0.6)) throw new Error('mix formula');
    { const mk2 = nd => { const R = []; for (let d = 0; d < nd; d++) for (let i = 0; i < 30; i++) { const tr = 0.55 + 0.4 * rnd(), y = rnd() < tr ? 1 : 0, lg = v => Math.log(v / (1 - v)), ns = () => 1.6 * (rnd() - 0.5), sg = z => Math.min(0.98, Math.max(0.02, 1 / (1 + Math.exp(-z)))); R.push({ d: '2026-12-' + String(d + 1).padStart(2, '0'), kind: 'solid', pb: sg(lg(tr) + ns()), pm: sg(lg(tr) - ns() * 0 + 1.6 * (rnd() - 0.5)), y }); } return R; };
      const good = B.scoreMix(mk2(28)), few = B.scoreMix(mk2(6)), bad = B.scoreMix(mk(12, true)); // two equally noisy forecasts -> the mix beats both; model clearly better -> the mix must not take over
      if (!(good.all.mix.sq < good.all.claude.sq && good.all.mix.sq < good.all.model.sq) || good.passed !== (Object.values(good.checksClaude).every(Boolean) && Object.values(good.checksModel).every(Boolean))) throw new Error('mix of two noisy forecasts should be closer ' + JSON.stringify(good.all));
      if (few.passed || !/In test/.test(few.verdict) || bad.passed || bad.checksModel.forecast || !/does not take over/.test(bad.verdict) || B.scoreMix([]).passed || B.scoreMix([]).n !== 0) throw new Error('mix must not pass');
      const mxp = B.mixChance(0.9, 0.8); if (B.rankChance(pick, { on: true, mixOn: true, today: td }) !== mxp || B.rankChance(pick, { on: false, mixOn: true, today: td }) !== mxp || B.rankChance({ ...pick, player: 'C' }, { mixOn: true, today: td }) !== 0.9 || B.rankChance(pick, { on: true, mixOn: false, today: td }) !== 0.8) throw new Error('mix switch'); }
    const D = { k: { reb: { c: 2, e: 1 } }, cal: {}, players: [{ p: 'A B', mu: { reb: 9 } }] }, m7 = B.modelChance(D, 'a b', '7+ rebounds'), m12 = B.modelChance(D, 'A B', '12+ rebounds');
    if (!(m7 > m12 && m7 < 1 && m12 > 0) || B.modelChance(D, 'A B', '9+ pts+reb') !== null || B.modelChance(D, 'Nobody', '7+ rebounds') !== null) throw new Error('model chance ' + m7 + ' ' + m12);
    const j = JSON.parse(fs.readFileSync('data/sports/board_check.json', 'utf8')), pj = JSON.parse(fs.readFileSync('data/sports/board_check_past.json', 'utf8'));
    if (typeof j.on !== 'boolean' || j.on !== !!j.fresh.passed || !j.fresh.checks || !j.today || !(pj.used > 300) || pj.kind !== 'replay' || !pj.all.board || !pj.bands) throw new Error('file shape');
    if (!pj.mix || pj.mix.w !== 0.5 || pj.mix.n !== pj.used || !(pj.mix.all.mix.sq > 0) || typeof pj.mix.passed !== 'boolean' || ('mixOn' in j && j.mixOn !== !!(j.mix && j.mix.passed))) throw new Error('mix file shape');
    { const bc = fs.readFileSync('scripts/board_check.mjs', 'utf8'); if (!bc.includes('scoreMix(rows)') || !bc.includes('mixOn = !!mix.passed') || !fs.readFileSync('research/nba_prob/board_test.mjs', 'utf8').includes('mix: MX')) throw new Error('mix not wired'); }
    const sy = fs.readFileSync('.github/workflows/sports.yml', 'utf8'); if (!(sy.indexOf('scripts/board_check.mjs') > sy.indexOf('scripts/sports.mjs') && sy.indexOf('scripts/board_check.mjs') < sy.indexOf('scripts/parlays.mjs'))) throw new Error('must run after the board and before the tickets');
    if (!fs.readFileSync('.github/workflows/learn.yml', 'utf8').includes('research/nba_prob/board_test.mjs') || !fs.readFileSync('scripts/my_tickets.mjs', 'utf8').includes('rankChance(p, BCHK)') || !fs.readFileSync('scripts/parlays.mjs', 'utf8').includes('rankChance(y, BCHK)')) throw new Error('not wired');
    const app = fs.readFileSync('index.html', 'utf8'); if (!app.includes('function bchkHTML(J)') || !app.includes('${bchkHTML(BCHK)}') || !app.includes('BCHK && BCHK.on && mo ? mo : cl')) throw new Error('app box missing'); if (!app.includes('BCHK && BCHK.mixOn && mo && cl ? bchkMix(cl, mo)') || !app.includes('${mixBox}') || !app.includes('0.5 * lg(m) + 0.5 * lg(c)')) throw new Error('app mix missing'); }); }
{ const B = await import('./board_check_lib.mjs'), PP = await import('./prob_pairs_lib.mjs'), fs = await import('node:fs'); // two-stat targets (v12.99): pts+reb / pts+ast / reb+ast chance, own record, never in the fixed rule's picks
  t('Two-stat targets: chance + own record + wired', () => {
    const D = { k: { reb: { c: 2, e: 1 }, pr: { c: 0.1, e: 1.5 } }, cal: {}, players: [{ p: 'A B', mu: { pts: 14, reb: 6, ast: 3 } }] };
    const lo = B.modelChance(D, 'a b', '12+ pts+reb'), mid = B.modelChance(D, 'A B', '20+ pts+reb'), hi = B.modelChance(D, 'A B', '30+ pts+reb');
    if (!(lo > mid && mid > hi && lo < 1 && hi > 0 && mid > 0.4 && mid < 0.65)) throw new Error('pair chance ' + [lo, mid, hi]);
    if (B.modelChance(D, 'A B', '9+ pts+ast') !== null || PP.pairMu('ra', { reb: 6, ast: 3 }) !== 9 || PP.pairMu('pr', { reb: 6 }) !== null || PP.pairVal('pa', { pts: 10, reb: 4, ast: 5 }) !== 15) throw new Error('pair without its spread must not be rated');
    // fitted on made-up games where the pair really is wider than two separate counts: the fit must return a usable spread and a correction
    { const S = []; let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648; for (let i = 0; i < 400; i++) { const lvl = 6 + 20 * rnd(), f = 0.5 + rnd(), y = { pts: Math.round(lvl * f), reb: Math.round(0.4 * lvl * f), ast: Math.round(0.2 * lvl * f) }; S.push({ em: 30, X: { pts: [Math.log(lvl)], reb: [Math.log(0.4 * lvl)], ast: [Math.log(0.2 * lvl)] }, y, base: { pts: lvl, reb: 0.4 * lvl, ast: 0.2 * lvl } }); }
      const P = PP.fitPairs({ beta: { pts: [1], reb: [1], ast: [1] } }, S); for (const k of PP.PKEYS) { if (!(P.k[k].c > 0) || !Array.isArray(P.cal[k])) throw new Error('fit ' + k); const a = PP.pairChance(P, k, { pts: 14, reb: 6, ast: 3 }, 5), b = PP.pairChance(P, k, { pts: 14, reb: 6, ast: 3 }, 40); if (!(a > 0.8 && b < 0.2)) throw new Error('fitted chance ' + k + ' ' + a + ' ' + b); } }
    const eng = fs.readFileSync('scripts/prob_engine.mjs', 'utf8'), bc = fs.readFileSync('scripts/board_check.mjs', 'utf8'); if (!eng.includes('fitPairs(M, samples)') || !eng.includes('k: { ...M.k, ...PM.k }, cal: { ...M.cal, ...PM.cal }') || !bc.includes('(isPair(tg) ? prow : rows)') || !bc.includes('filter(([, r]) => !isPair(r.tg))')) throw new Error('not wired / pair picks must stay out of the fixed rule');
    if (!fs.readFileSync('.github/workflows/learn.yml', 'utf8').includes('research/nba_prob/pairs_test.mjs') || !fs.readFileSync('research/nba_prob/board_test.mjs', 'utf8').includes('isPair(p.target)')) throw new Error('tests not wired');
    const j = JSON.parse(fs.readFileSync('data/sports/prob_pairs_test.json', 'utf8')); if (!(j.days > 200) || !(j.lines > 100000) || j.periods.length !== 6 || typeof j.passed !== 'boolean' || j.passed !== (j.checks.honest && j.checks.closerEveryPeriod && j.checks.top) || !j.byPair.pr || !j.byPair.pa || !j.byPair.ra) throw new Error('prob_pairs_test.json shape');
    const bj = JSON.parse(fs.readFileSync('data/sports/board_check.json', 'utf8')); if ((bj.pairs && !bj.today.pairs) || Object.keys(bj.today.picks).some(k => B.isPair(k.split('|')[1]))) throw new Error('board_check.json: pair picks must be in today.pairs only');
    const app = fs.readFileSync('index.html', 'utf8'); if (!app.includes('const bchkPair = p =>') || !app.includes('function bchkPairHTML(J, T)') || !app.includes('${bchkPairHTML(BCHK, PAIRT)}')) throw new Error('app box missing'); }); }
{ const N = await import('./nfl_h2h_lib.mjs'), X = await import('./nfl_box.mjs'), fs = await import('node:fs'); // NFL head-to-head (v12.82): box-score rows, targets "in all but one", measured-reasons rule, file + wiring
  t('NFL head-to-head: sums + rule + file + wired', () => { const row = (ti, id, o = {}) => { const r = [ti, id, 'P' + id, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; for (const [k, v] of Object.entries(o)) r[X.P[k]] = v; return r; };
    const B = { games: { a: { d: '2026-10-04', s: 2026, t: 2, w: 4, tm: [['1', 'AAA', 20, 1], ['2', 'BBB', 17, 0]], ln: [-3, 44], p: [row(0, 'q', { cmp: 20, att: 30, pyd: 250, ptd: 2 }), row(0, 'w', { rec: 5, cyd: 60, tgt: 8, ctd: 1 }), row(1, 'r', { car: 15, ryd: 80, rec: 2, cyd: 10, tgt: 3 })] },
      b: { d: '2026-11-01', s: 2026, t: 2, w: 8, tm: [['2', 'BBB', 10, 1], ['1', 'AAA', 24, 0]], ln: null, p: [row(1, 'w', { rec: 3, cyd: 41, tgt: 5 }), row(0, 'r', { car: 9, ryd: 30 })] }, pb: { d: '2026-02-01', s: 2025, t: 3, w: 5, tm: [['31', 'AFC', 1, 1], ['32', 'NFC', 2, 0]], ln: null, p: [row(0, 'w', { rec: 1 })] } } };
    const I = N.indexBox(B); if (I.games.length !== 2 || I.games[0].id !== 'b' || I.byP.get('w').length !== 2) throw new Error('index');
    const l = N.lineOf(I.byP.get('w')[1], 'WR'); if (l.tm !== 'AAA' || l.opp !== 'BBB' || l.ha !== 'H' || l.res !== 'W 20-17' || l.cyd !== 60 || l.td !== 1 || 'pyd' in l) throw new Error('line');
    const rb = N.lineOf(I.byP.get('r')[1], 'RB'); if (rb.scr !== 90 || rb.res !== 'L 17-20' || rb.ha !== 'A') throw new Error('runner line');
    const five = [70, 55, 62, 20, 90].map(v => ({ rec: 4, cyd: v, td: 0 })), tg = N.targetsOf(five, 'WR'); if (tg.find(x => x.k === 'cyd').t !== 50 || tg.find(x => x.k === 'cyd').hit !== 4 || tg.find(x => x.k === 'rec').t !== 4 || tg.some(x => x.k === 'td')) throw new Error('targets: highest step reached in all but one');
    if (N.targetsOf(five.slice(0, 1), 'WR').length || N.targetsOf(five.slice(0, 3), 'WR').find(x => x.k === 'cyd').t !== 50) throw new Error('targets: 3 or fewer games need all of them');
    if (N.verdictOf(3, 3, 5) !== 'holds' || N.verdictOf(4, 3, -5) !== 'leans' || N.verdictOf(2, 2, 9) !== 'no' || N.verdictOf(5, 5, 1.9) !== 'no' || N.verdictOf(5, 3, 6) !== 'no') throw new Error('rule');
    if (N.roleOf('FB') !== 'RB' || N.roleOf('G') !== null || X.lineOf({ details: 'BBB -3.5', overUnder: 41.5 }, 'AAA', 'BBB')[0] !== 3.5 || X.lineOf({ details: 'AAA -7', overUnder: 50 }, 'AAA', 'BBB')[0] !== -7) throw new Error('role / line');
    const bx = X.readBox(), ng = Object.keys(bx.games).length; if (!(ng > 1200)) throw new Error('box file has ' + ng + ' games'); const M = N.measure(N.indexBox(bx).games);
    const e = M.find(r => r.role === 'RB' && r.cond === 'tough'); if (!e || !(e.n > 300) || e.verdict !== N.verdictOf(e.seasons.length, e.seasons.filter(p => Math.sign(p[1]) === Math.sign(e.pct) && p[1] !== 0).length, e.pct)) throw new Error('measured');
    const j = JSON.parse(fs.readFileSync('data/sports/nfl_h2h.json', 'utf8')); if (!Array.isArray(j.games) || !j.measured || !(j.measured.rows.length >= 15) || !(j.box.games > 1200)) throw new Error('file shape');
    for (const g of j.games) for (const T of g.teams) for (const p of T.players) if (!N.COLS[p.role] || p.h2h.length > 5 || p.recent.length > 5 || p.h2h.some(x => x.opp !== g.teams.find(o => o !== T).abbr && !x.opp)) throw new Error('player card ' + p.name);
    const sy = fs.readFileSync('.github/workflows/sports.yml', 'utf8'); if (!sy.includes('timeout 240 node scripts/nfl_h2h.mjs ||')) throw new Error('not in the sports robot');
    const app = fs.readFileSync('index.html', 'utf8'); if (!app.includes('<div id="nflH2H"></div>') || !app.includes('function renderNflH2H()') || !app.includes("typeof loadNflH2H === 'function'") || !app.includes('function nflMeasuredHTML(M)')) throw new Error('app box missing'); }); }
{ const N = await import('./nhl_h2h_lib.mjs'), X = await import('./nhl_box.mjs'), fs = await import('node:fs'); // NHL head-to-head (v12.83): box-score rows, targets "in all but one", team ranks, measured-reasons rule, files + wiring
  t('NHL head-to-head: sums + rule + file + wired', () => { const sk = (ti, id, d, toi, g, a, s, pp = 0, bs = 0) => [ti, id, d, toi, g, a, s, pp, bs, 0], pad = ti => Array.from({ length: 9 }, (_, i) => sk(ti, 'x' + ti + i, 0, 600, 0, 0, 1));
    const B = { names: {}, games: { a: { d: '2026-10-10', s: 2027, t: 2, tm: [['1', 'AAA', 4, 1], ['2', 'BBB', 2, 0]], ln: [-210, 6.5], p: [sk(0, 'f', 0, 1110, 1, 1, 4, 180), sk(1, 'd', 1, 1500, 0, 1, 2, 0, 3), ...pad(0), ...pad(1)], g: [[0, 'k', 30, 28, 2, 3600], [1, 'j', 25, 21, 4, 3550]] },
      b: { d: '2026-11-02', s: 2027, t: 2, tm: [['2', 'BBB', 1, 1], ['1', 'AAA', 3, 0]], ln: null, p: [sk(1, 'f', 0, 960, 0, 0, 2), sk(0, 'd', 1, 1380, 0, 0, 1, 0, 1), ...pad(0), ...pad(1)], g: [[1, 'k', 20, 19, 1, 3600]] } } };
    const I = N.indexBox(B); if (I.games.length !== 2 || I.games[0].id !== 'b' || I.byP.get('f').length !== 2 || I.byG.get('k').length !== 2) throw new Error('index');
    const am = N.abbrMap([{ tm: [['1', 'NEW'], ['2', 'BBB']] }, { tm: [['1', 'OLD'], ['3', 'CCC']] }]); if (am.get('1') !== 'NEW' || am.get('3') !== 'CCC') throw new Error('short names: newest game wins');
    { const fe = I.byP.get('f')[1], ids = fe.g.tm.map(t => t[0]), ren = N.lineOf(fe, 'F', new Map([[ids[fe.r[0]], 'ME2'], [ids[1 - fe.r[0]], 'OP2']])); if (ren.tm !== 'ME2' || ren.opp !== 'OP2') throw new Error('renamed team keeps one name'); }
    const l = N.lineOf(I.byP.get('f')[1], 'F'); if (l.tm !== 'AAA' || l.opp !== 'BBB' || l.ha !== 'H' || l.res !== 'W 4-2' || l.toi !== 18.5 || l.pts !== 2 || l.s !== 4 || l.pp !== 3 || 'bs' in l) throw new Error('forward line');
    const dl = N.lineOf(I.byP.get('d')[1], 'D'), gl = N.lineOf(I.byG.get('k')[0], 'G'); if (dl.bs !== 3 || dl.res !== 'L 2-4' || dl.ha !== 'A' || gl.sv !== 19 || gl.sa !== 20 || gl.ga !== 1 || gl.res !== 'W 3-1' || gl.toi !== 60) throw new Error('defenseman / goalie line');
    const five = [3, 2, 4, 0, 5].map(v => ({ s: v, pts: v > 2 ? 1 : 0, g: 0, a: 0 })), tg = N.targetsOf(five, 'F'); if (tg.find(x => x.k === 's').t !== 2 || tg.find(x => x.k === 's').hit !== 4 || tg.some(x => x.k === 'pts' || x.k === 'g')) throw new Error('targets: highest step reached in all but one');
    if (N.targetsOf(five.slice(0, 1), 'F').length || N.targetsOf(five.slice(0, 3), 'F').find(x => x.k === 's').t !== 2 || N.targetsOf([{ sv: 26 }, { sv: 31 }, { sv: 22 }], 'G')[0].t !== 22) throw new Error('targets: 3 or fewer games need all of them');
    if (N.sideOf(-210, true) !== 'fav' || N.sideOf(-210, false) !== 'dog' || N.sideOf(170, false) !== 'fav' || N.sideOf(170, true) !== 'dog' || N.sideOf(-120, true) !== 'mid' || N.sideOf(null, true) !== null) throw new Error('favorite / underdog');
    if (N.dayBefore('2027-01-01') !== '2026-12-31' || X.secs('18:32') !== 1112 || X.secs('') !== 0 || X.lineOf({ overUnder: 6.5, homeTeamOdds: { moneyLine: -185 } })[0] !== -185 || X.lineOf(null) !== null) throw new Error('day / clock / line');
    if (N.verdictOf(3, 3, 5) !== 'holds' || N.verdictOf(4, 3, -5) !== 'leans' || N.verdictOf(2, 2, 9) !== 'no' || N.verdictOf(5, 5, 1.9) !== 'no') throw new Error('rule');
    const bx = X.readBox(), ng = Object.keys(bx.games).length; if (!(ng > 4000)) throw new Error('box files have ' + ng + ' games'); const J = N.indexBox(bx), M = N.measure(J.games), R = N.teamRanks(J.games, J.games[0].s);
    const e = M.find(r => r.role === 'G' && r.cond === 'busy'); if (!e || !(e.n > 800) || e.verdict !== N.verdictOf(e.seasons.length, e.seasons.filter(p => Math.sign(p[1]) === Math.sign(e.pct) && p[1] !== 0).length, e.pct)) throw new Error('measured');
    const r0 = Object.values(R)[0]; if (Object.keys(R).length < 30 || !r0.sa || !r0.sf || !r0.ga || !(r0.sa.avg > 15 && r0.sa.avg < 45)) throw new Error('team ranks');
    const j = JSON.parse(fs.readFileSync('data/sports/nhl_h2h.json', 'utf8')); if (!Array.isArray(j.games) || !j.measured || !(j.measured.rows.length >= 25) || !(j.box.games > 4000)) throw new Error('file shape');
    for (const g of j.games) for (const T of g.teams) { if (!g.started && T.players.length && (T.players.filter(p => p.role === 'F').length > 9 || T.players.filter(p => p.role === 'D').length > 4 || T.players.filter(p => p.role === 'G').length > 2)) throw new Error('too many players ' + T.abbr); for (const p of T.players) if (!N.COLS[p.role] || p.h2h.length > 5 || p.recent.length > 5 || p.h2h.some(x => x.opp !== g.teams.find(o => o !== T).abbr)) throw new Error('player card ' + p.name); }
    const sy = fs.readFileSync('.github/workflows/sports.yml', 'utf8'); if (!sy.includes('timeout 240 node scripts/nhl_h2h.mjs ||')) throw new Error('not in the sports robot');
    const app = fs.readFileSync('index.html', 'utf8'); if (!app.includes('<div id="nhlH2H"></div>') || !app.includes('function renderNhlH2H()') || !app.includes("typeof loadNhlH2H === 'function'") || !app.includes('function nhlMeasuredHTML(M)')) throw new Error('app box missing'); }); }
// v13.39: NHL player chances (shadow): chance maths, no look-ahead, the model learns a known pattern, save-before-start + grading on made-up files, past-test file, wiring
{ const L = await import('./nhl_prob_lib.mjs'), R = await import('./nhl_prob.mjs'), fs = await import('node:fs');
  // made-up league: 4 teams, 10 skaters each; skater i shoots Poisson(rate i) with a fixed pseudo-random stream
  let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }, pois = m => { let l = Math.exp(-m), k = 0, p = rnd(); while (p > l) { k++; p *= rnd(); } return k; };
  const rate = (t, i) => 0.6 + 0.45 * i + (t === 0 ? 0.3 : 0), games = {}; let n = 0;
  const mk = (day, h, a) => { const p = []; for (const [ti, t] of [[0, h], [1, a]]) for (let i = 0; i < 10; i++) { const sh = pois(rate(t, i)), g = rnd() < 0.1 * (1 + i / 5) ? 1 : 0, as = rnd() < 0.2 ? 1 : 0; p.push([ti, 'p' + t + '_' + i, i >= 7 ? 1 : 0, 900 + 30 * i, g, as, sh, 60, 0, 0]); } games['g' + (n++)] = { d: day, s: 2027, t: 2, tm: [[String(h), 'T' + h, 3, 1], [String(a), 'T' + a, 2, 0]], ln: [-120, 6], p, g: [] }; };
  const day = k => new Date(Date.parse('2026-10-01T12:00:00Z') + k * 864e5).toISOString().slice(0, 10);
  for (let k = 0; k < 120; k++) { mk(day(k), k % 2 ? 0 : 1, k % 2 ? 1 : 0); mk(day(k), k % 2 ? 2 : 3, k % 2 ? 3 : 2); }
  const list = () => Object.entries(games).map(([id, g]) => ({ id, ...g })).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : a.id < b.id ? -1 : 1));
  t('NHL chances: chance of "k or more" and the counting rule', () => { const p2 = L.pAtLeast(2, 2), want = 1 - Math.exp(-2) * 3; if (Math.abs(p2 - want) > 1e-9 || Math.abs(L.pAtLeast(1.3, 1) - (1 - Math.exp(-1.3))) > 1e-9 || !(L.pAtLeast(3, 4) < L.pAtLeast(3, 3))) throw new Error('poisson');
    if (Math.abs(L.mlProb(-150) - 0.6) > 1e-9 || Math.abs(L.mlProb(150) - 0.4) > 1e-9 || L.mlProb(null) !== 0.5) throw new Error('money line');
    const row = { agg: L.aggOf(Array.from({ length: 12 }, (_, i) => ({ d: day(i), toi: 900, pp: 0, s: i % 3, g: 0, a: 0, pts: 0 }))) }; if (L.countRule(row, 's', 2) !== 0.4 || L.countRule(row, 's', 1) !== 0.7 || row.agg.L.n !== 12 || row.agg.S.n !== 5) throw new Error('counting rule ' + L.countRule(row, 's', 2)); });
  t('NHL chances: a row uses only earlier games (no look-ahead)', () => { const a = L.buildRows(list()).rows, last = list().pop(), keep = last.p.map(r => [...r]); for (const r of games[last.id].p) { r[6] += 9; r[4] += 3; } games[last.id].tm[0][2] = 12; const b = L.buildRows(list()).rows; games[last.id].p = keep; games[last.id].tm[0][2] = 3;
    const ra = a.filter(r => r.gid === last.id), rb = b.filter(r => r.gid === last.id); if (!ra.length || ra.length !== rb.length) throw new Error('rows'); for (let i = 0; i < ra.length; i++) { if (JSON.stringify([ra[i].agg.L, ra[i].agg.M, ra[i].agg.S, ra[i].ctx]) !== JSON.stringify([rb[i].agg.L, rb[i].agg.M, rb[i].agg.S, rb[i].ctx])) throw new Error('a game changed its own inputs'); if (rb[i].y.s !== ra[i].y.s + 9) throw new Error('result not read'); }
    if (a.some(r => r.agg.n < L.MINPRIOR)) throw new Error('player with too few games'); });
  t('NHL chances: the model learns a known pattern and beats counting on later games', () => { const rows = L.buildRows(list()).rows, cut = day(80), tr = rows.filter(r => r.d < cut), te = rows.filter(r => r.d >= cut), m = L.fit(tr), legs = L.legsOf(m, te).filter(l => l.k === 's'), sc = L.score(legs, 5);
    if (!(sc.errM < sc.errC)) throw new Error(`model error ${sc.errM} vs counting ${sc.errC}`); const hi = te.find(r => r.id === 'p0_9'), lo = te.find(r => r.id === 'p1_0'), ph = L.chance(m, hi, 's', 3), pl = L.chance(m, lo, 's', 3), th = 1 - L.pAtLeast(rate(0, 9), 3), tl = L.pAtLeast(rate(1, 0), 3);
    if (!(ph > 0.6 && pl < 0.2) || Math.abs(ph - (1 - th)) > 0.15 || Math.abs(pl - tl) > 0.1) throw new Error(`chances ${ph} / ${pl}`); const bd = L.bands(legs).filter(b => b.n >= 150); if (bd.some(b => Math.abs(b.said - b.hit) > 0.08)) throw new Error('not honest ' + JSON.stringify(bd)); });
  t('NHL chances: last look before the start is saved, the day is graded from the box scores', () => { const B0 = { games: { ...games } }, G = { id: 'new1', short: 'T1 @ T0', time: '2027-01-30T00:00Z', day: '2027-01-29', odds: { ml: -150, total: 6 }, teams: [{ id: '0', abbr: 'T0', home: true, b2b: 0, players: Array.from({ length: 10 }, (_, i) => ({ id: 'p0_' + i, name: 'A' + i, role: i >= 7 ? 'D' : 'F', status: i === 3 ? 'Out' : null })).concat([{ id: 'gk', name: 'Goalie', role: 'G' }]) }, { id: '1', abbr: 'T1', home: false, b2b: 1, players: Array.from({ length: 10 }, (_, i) => ({ id: 'p1_' + i, name: 'B' + i, role: i >= 7 ? 'D' : 'F' })) }] };
    const H = { season: 2027, games: [G, { ...G, id: 'new2', started: 1 }] }, a = R.step({ B: B0, H, ledger: null, now: Date.parse('2027-01-29T15:00:00Z'), today: '2027-01-29' });
    if (Object.keys(a.ledger.open).join() !== 'new1' || a.ledger.open.new1.legs.length !== 19 * 6 || a.out.top.length !== 20 || a.out.players.p0_3 || a.out.players.gk || !a.out.players.p0_9.s2 || a.record.stage.state !== 'waiting') throw new Error('save ' + Object.keys(a.ledger.open) + ' ' + (a.ledger.open.new1 || { legs: [] }).legs.length);
    if (!(a.out.top[0].p >= a.out.top[19].p) || a.out.players.p0_9.s2[0] <= a.out.players.p1_0.s2[0]) throw new Error('order');
    const led = JSON.parse(JSON.stringify(a.ledger)), same = R.step({ B: B0, H: { season: 2027, games: [{ ...G, started: 1 }] }, ledger: led, now: Date.parse('2027-01-30T01:00:00Z'), today: '2027-01-29' }); if (JSON.stringify(same.ledger.open.new1.legs) !== JSON.stringify(a.ledger.open.new1.legs) || same.graded) throw new Error('a started game was changed');
    const p = []; for (const [ti, tm] of [[0, 0], [1, 1]]) for (let i = 0; i < 10; i++) if (!(tm === 1 && i === 2)) p.push([ti, 'p' + tm + '_' + i, i >= 7 ? 1 : 0, 900, i >= 8 ? 1 : 0, 0, i >= 5 ? 4 : 0, 0, 0, 0]); // B2 did not play
    const B1 = { games: { ...games, new1: { d: '2027-01-29', s: 2027, t: 2, tm: [['0', 'T0', 2, 1], ['1', 'T1', 1, 0]], ln: null, p, g: [] } } }, b = R.step({ B: B1, H: { season: 2027, games: [] }, ledger: same.ledger, now: Date.parse('2027-01-30T12:00:00Z'), today: '2027-01-30' }), d = b.ledger.days['2027-01-29'];
    if (b.graded !== 1 || Object.keys(b.ledger.open).length || !d || d.n !== 18 * 6 || d.voided !== 6 || d.topN !== 20 || b.record.days !== 1 || b.record.legs !== 108 || b.record.stage.state !== 'early' || d.picks.length !== 20) throw new Error('grade ' + JSON.stringify(d || {}).slice(0, 200));
    const hits = a.ledger.open ? d.picks.filter(x => x[5]).length : 0; if (d.mH !== hits) throw new Error('best picks count'); const sum = d.bands.reduce((x, y) => x + y[0], 0); if (sum !== 108) throw new Error('bands');
    const days = {}; for (let i = 0; i < 10; i++) days['d' + i] = { n: 100, eM: 15, eC: 17, topN: 20, mH: 16, cH: 14, bands: [] }; const r = R.recordOf(days); if (r.stage.state !== 'passed' || r.best !== 0.8 || r.bestCount !== 0.7) throw new Error('bar'); days.d0.mH = 0; days.d1.mH = 6; if (R.recordOf(days).stage.state !== 'behind') throw new Error('bar behind');
    if (R.BAR.days !== 10 || R.BAR.legs !== 150 || R.BAR.lead !== 0.03) throw new Error('the bar was changed'); });
  t('NHL chances: past-test file + robot file + wired', () => { const T = JSON.parse(fs.readFileSync('data/sports/nhl_prob_test.json', 'utf8')); if (!(T.blocks || []).length || T.blocks.length !== 6 || !(T.legs > 300000) || typeof T.passed !== 'boolean' || !(T.bands || []).length) throw new Error('past test file');
    const want = T.rule.errBlocks === 6 && T.rule.bestBlocks >= 5 && T.rule.bestOverall && !T.rule.bandsOff.length; if (T.passed !== want) throw new Error('verdict does not follow the rule'); for (const b of T.blocks) if (!(b.learnedFrom > 50000) || !(b.from > '2025-10')) throw new Error('block');
    const j = JSON.parse(fs.readFileSync('data/sports/nhl_prob.json', 'utf8')); if (j.mode !== 'shadow' || !j.record || !j.record.stage || !Array.isArray(j.top) || !j.players || !(j.learned.games > 4000)) throw new Error('robot file'); for (const l of j.top) if (!(l.p > 0 && l.p < 1) || !(l.c >= 0 && l.c <= 10)) throw new Error('top row');
    const sy = fs.readFileSync('.github/workflows/sports.yml', 'utf8'); if (!(sy.indexOf('node scripts/nhl_prob.mjs ||') > sy.indexOf('node scripts/nhl_h2h.mjs ||'))) throw new Error('not after the NHL head-to-head in the sports robot'); if (!fs.readFileSync('.github/workflows/learn.yml', 'utf8').includes('node research/nhl_prob/test.mjs')) throw new Error('past test not nightly');
    const app = fs.readFileSync('index.html', 'utf8'); if (!app.includes('function nhlProbHTML()') || !app.includes('function nhlProbChips(p)') || !app.includes("data/sports/nhl_prob.json?t=") || !app.includes('no pick, no bet, no price checked')) throw new Error('app box missing'); }); }
// v12.87: 15-minute board (simple UP / DOWN page): price read, same-side maths, group rule, live board with fake Kalshi answers, wiring
{ const K = await import('./kalshi15_board.mjs'), await0 = await import('./kalshi15_own.mjs'), fs = await import('node:fs'); const calls = []; let px = '0.30';
  const fake = async u => { calls.push(u); return { markets: u.match(/tickers=([^&]+)/)[1].split(',').filter(tk => !tk.startsWith('KXGOLD15M') && tk.endsWith(tk.startsWith('KXEURUSD15M') ? '-30' : '-15')).map(tk => ({ ticker: tk, floor_strike: 10, close_time: '2030-01-01T05:15:00Z', yes_bid_dollars: px, yes_ask_dollars: px, last_price_dollars: px })) }; };
  const flatPx = async k => Array.from({ length: 61 }, (_, i) => 10 * (1 + 0.001 * Math.sin(i)) + (i === 60 ? 0.05 : 0)); // price ends 0.5% above the target of 10
  const BD = K.createBoard({ get: fake, getPx: flatPx }), T0 = Date.parse('2030-01-01T05:05:00Z'); await BD.tick(T0); const n1 = calls.length, s1 = BD.state(); BD.clean(); px = '0.70'; await BD.tick(T0 + 10000); const n2 = calls.length, s2 = BD.state(), d2 = BD.dirty;
  BD.clean(); await BD.tick(T0 + 20000); const d3 = BD.dirty; await BD.tick(T0 + 11 * 60000); const s4 = BD.state();
  t('15-minute board: price read, same-side maths, group rule, live board, wired', () => {
    if (K.upPct({ yes_bid_dollars: '0.21', yes_ask_dollars: '0.23', last_price_dollars: '0.90' }) !== 22 || K.upPct({ yes_bid_dollars: '0.10', yes_ask_dollars: '0.60', last_price_dollars: '0.40' }) !== 40 || K.upPct({}) !== null || K.upPct({ yes_bid_dollars: '0.00', yes_ask_dollars: '0.10' }) !== null || K.upPct({ yes_bid_dollars: '0.00', yes_ask_dollars: '0.01' }) !== 1 || K.upPct({ yes_bid_dollars: '0.99', yes_ask_dollars: '1.00' }) !== 99) throw new Error('upPct: middle of bid and ask, else last trade, else nothing');
    const mk = (n, f) => Array.from({ length: n }, (_, i) => ({ c: new Date(1.9e12 + i * 9e5).toISOString(), r: f(i) ? 'yes' : 'no', k: 100, v: 100 + (i % 7) }));
    const btc = mk(1000, i => i % 2 === 0), st = K.sameStats(btc, mk(1000, i => i % 2 === 0 || i % 10 === 1)), op = K.sameStats(btc, mk(1000, i => i % 2 === 1)), own = K.sameStats(btc, mk(1000, i => i % 4 < 2));
    if (st.n !== 1000 || st.same !== 0.9 || K.groupOf(st) !== 'with' || op.same !== 0 || K.groupOf(op) !== 'opposite' || own.same !== 0.5 || K.groupOf(own) !== 'own') throw new Error('same-side share / groups');
    if (K.groupOf({ n: 100, half: [0.9, 0.9] }) !== 'unknown' || K.groupOf({ n: 1000, half: [0.9, 0.6] }) !== 'own' || K.groupOf({ n: 1000, half: [0.65, 0.65] }) !== 'with') throw new Error('group rule: both halves, enough windows');
    if (K.windowTag(Date.parse('2026-12-21T08:17:00Z')).tag !== '26DEC210330-30' || K.windowTag(Date.parse('2026-12-21T04:50:00Z')).tag !== '26DEC210000-00' || K.windowTag(Date.parse('2026-07-04T15:00:00Z')).tag !== '26JUL041115-15') throw new Error('market name of the open window (New York closing time)');
    if (n1 !== 1 || n2 !== 2 || calls[0].split(',').length !== K.LIST.length * 4 || !calls[0].includes('KXBTC15M-30JAN010015-15') || !calls[0].includes('KXEURUSD15M-30JAN010015-30') || calls[1].split(',').length !== K.LIST.length - 1) throw new Error('board: one request a tick; all four endings until found, then only the found names (a closed market is looked for again at most every 30 s)');
    if (s1.rows.length !== K.LIST.length - 1 || s1.rows.some(r => r.k === 'GOLD' || r.up !== 30) || !s2.rows.every(r => r.up === 70) || !d2 || d3) throw new Error('board: closed market left out, prices follow Kalshi, saved only on a change');
    if (s4.rows.length !== 0) throw new Error('board: a new window must start empty (no old prices carried over)');
    const O = await0; if (!(O.phi(0) > 0.499 && O.phi(0) < 0.501) || Math.abs(O.phi(1.96) - 0.975) > 0.001 || Math.abs(O.phi(-1) - 0.1587) > 0.001) throw new Error('bell curve');
    if (O.ownUp(100, 100, 0.001, 5) !== O.phi(0) || !(O.ownUp(100.5, 100, 0.001, 5) > 0.95) || !(O.ownUp(99.5, 100, 0.001, 5) < 0.05) || !(O.ownUp(100.1, 100, 0.001, 14) < O.ownUp(100.1, 100, 0.001, 1)) || O.ownUp(0, 100, 0.001, 5) !== null || O.volOf([1, 2, 3]) !== null) throw new Error('own read: at the target = 50%, further = surer, less time = surer, no data = no read');
    if (O.confidence(90, { kalshi: 1, main: 1 }) !== 'high' || O.confidence(90, { kalshi: 1, main: -1 }) !== 'medium' || O.confidence(90, { kalshi: -1, main: 1 }) !== 'low' || O.confidence(70, { kalshi: 1, main: null }) !== 'medium' || O.confidence(10, { kalshi: -1, main: -1 }) !== 'high' || O.confidence(60, { kalshi: 1, main: 1 }) !== 'low') throw new Error('confidence rule');
    const rc = O.addRec(O.newRec(), { 10: { o: 70, k: 40, c: 'low' }, 5: { o: 90, k: 80, c: 'high' }, 2: { o: null, k: 99 } }, 1); if (rc.h[10].n !== 1 || rc.h[10].o !== 1 || rc.h[10].k !== 0 || rc.h[5].o !== 1 || rc.h[5].k !== 1 || rc.h[2].n !== 0 || rc.conf.high.n !== 1 || rc.conf.high.r !== 1 || Math.abs(rc.h[10].ob - 0.09) > 1e-9) throw new Error('own-read record');
    const b1 = s1.rows.find(r => r.k === 'BTC'), g1 = s1.rows.find(r => r.k === 'SILVER'); if (!(b1.own >= 90) || !['high', 'medium', 'low'].includes(b1.conf) || g1.own != null || !s1.rec || !s1.rec.h) throw new Error('board: coins carry our own read + confidence, markets without a live price do not, record is published');
    if (new Set(K.LIST.map(x => x.k)).size !== K.LIST.length || ['crypto', 'commodities', 'fx', 'treasuries'].some(c => !K.LIST.some(x => x.cat === c))) throw new Error('list: unique keys, four categories');
    // v13.21: the "last minute" formula next to the first one: time that counts, side-by-side record, fixed live rule, takes over once and stays
    if (Math.abs(O.time2(10) - (10 - 2 / 3)) > 1e-12 || Math.abs(O.time2(1) - 1 / 3) > 1e-12 || Math.abs(O.time2(0.999999) - 1 / 3) > 1e-5 || Math.abs(O.time2(0) - 1 / 3) > 1e-12 || Math.abs(O.time2(0.5) - 1 / 12) > 1e-12 || !(O.ownUp2(100.1, 100, 0.001, 2) > O.ownUp(100.1, 100, 0.001, 2)) || !(O.ownUp2(99.9, 100, 0.001, 2) < O.ownUp(99.9, 100, 0.001, 2)) || O.ownUp2(100, 100, 0.001, 5) !== O.phi(0) || O.ownUp2(0, 100, 0.001, 5) !== null) throw new Error('last-minute formula: minutes - 2/3, joins at one minute, surer than the first formula on the same side, 50% at the target');
    const r2 = O.newRec(); O.addRec(r2, { 10: { o: 70, k: 40, c: 'low' } }, 1); if (r2.t2) throw new Error('side-by-side record must skip old snapshots that carry only one formula');
    O.addRec(r2, { 5: { o: 80, k: 85, c: 'high', a: 80, b: 90 }, 2: { o: 80, k: 85, c: 'high', a: 80, b: 90 } }, 1); if (r2.t2.h[5].n !== 1 || Math.abs(r2.t2.h[5].a - 0.04) > 1e-9 || Math.abs(r2.t2.h[5].b - 0.01) > 1e-9 || r2.t2.h[5].ar !== 1 || r2.t2.h[10].n !== 0 || O.t2Verdict(r2).state !== 'counting' || O.maybeSwitch(r2, '2030-01-01') || O.useOf(r2) !== 1) throw new Error('side-by-side record: both errors on the same rounds; no verdict and no switch before 2,000 rounds at every horizon');
    const full = (a10, b10, b5, b2) => ({ h: {}, conf: {}, t2: { h: { 10: { n: 2000, a: a10, b: b10 }, 5: { n: 2400, a: 260, b: b5 }, 2: { n: 2000, a: 150, b: b2 } } } });
    if (O.t2Verdict(full(386, 387, 255, 140)).state !== 'ahead' || O.t2Verdict(full(386, 389, 255, 140)).state !== 'not ahead' || O.t2Verdict(full(386, 380, 261, 140)).state !== 'not ahead' || O.t2Verdict(full(386, 380, 255, 151)).state !== 'not ahead' || O.T2_RULE.need !== 2000 || O.T2_RULE.tie10 !== 0.005) throw new Error('live rule: lower error at 5 and 2 minutes, at 10 at most 0.5% higher, 2,000 rounds (fixed Dec 24)');
    const sw = full(386, 387, 255, 140), lost = full(386, 389, 255, 140); if (!O.maybeSwitch(sw, '2030-01-02') || sw.use !== 2 || sw.sw.day !== '2030-01-02' || sw.sw.n !== 2000 || O.maybeSwitch(sw, '2030-01-03') || sw.sw.day !== '2030-01-02' || O.maybeSwitch(lost, '2030-01-02') || O.useOf(lost) !== 1) throw new Error('switch: once, on the day the rule is met, never on a loss');
    if (!b1.own || s1.rows.some(r => r.ownA != null || r.ownB != null)) throw new Error('board rows publish one read only');
    { const mod = { exports: {} }; new Function('module', fs.readFileSync('live15.js', 'utf8'))(mod); const X = mod.exports.t2Text; if (!X(r2).includes('1 of 2000') && !X(r2).includes('0 of 2000')) throw new Error('page: progress of the side-by-side run'); if (!X(sw).includes('in charge since 2030-01-02') || !X(lost).includes('did not win') || X(null) !== '' || !X(O.newRec()).includes('0 of 2000')) throw new Error('page: side-by-side run says counting / took over / did not win'); }
    { const R = JSON.parse(fs.readFileSync('research/kalshi15_own/avg_test_results.json', 'utf8')); if (!(R.left[2].rounds > 5000) || R.left[5].BvsA.partsAhead !== R.parts || R.left[2].BvsA.partsAhead !== R.parts || !(R.left[2].kalshi < R.left[2].Bsame) || typeof R.verdict.B !== 'boolean') throw new Error('last-minute past test file: honest shape (B ahead in every period at 5 and 2 minutes, Kalshi still more accurate)'); }
    const g = JSON.parse(fs.readFileSync('data/kalshi15_groups.json', 'utf8')); if (g.list.length !== K.LIST.length || g.rows.length !== K.LIST.length || g.rows.some(r => !r.stale && !r.main && r.lead.group !== K.groupOf(r.lead))) throw new Error('kalshi15_groups.json: a market sits in a group its numbers do not give');
    if (Object.values(K.MAIN).some(k => !g.rows.find(r => r.k === k && r.main)) || g.rows.filter(r => r.main).length !== 4 || g.rows.some(r => !r.main && r.lead.main !== K.MAIN[r.cat]) || g.rows.some(r => !(r.next && r.next.afterUp > 0.3 && r.next.afterUp < 0.7 && r.next.afterDown > 0.3 && r.next.afterDown < 0.7))) throw new Error('kalshi15_groups.json: one main per category, followers measured against it, next-round history present');
    const ns = K.nextStats(mk(400, i => i % 4 < 2)); if (ns.afterUp !== 0.5 || Math.abs(ns.afterDown - 0.5) > 0.01 || ns.n !== 399 || K.nextUp(100, { afterUp: 0.6, afterDown: 0.4 }) !== 60 || K.nextUp(0, { afterUp: 0.6, afterDown: 0.4 }) !== 40 || K.nextUp(null, { afterUp: 0.6, afterDown: 0.4 }) !== 50 || K.nextUp(50, null) !== null) throw new Error('next-round estimate');
    const js = fs.readFileSync('live15.js', 'utf8'); new Function(js); { const mod = { exports: {} }; new Function('module', js)(mod); if (mod.exports.nextUp(100, { afterUp: 0.6, afterDown: 0.4 }) !== K.nextUp(100, { afterUp: 0.6, afterDown: 0.4 }) || mod.exports.nextUp(30, { afterUp: 0.47, afterDown: 0.52 }) !== K.nextUp(30, { afterUp: 0.47, afterDown: 0.52 })) throw new Error('app and robot work out the next round differently'); }
    const srv = fs.readFileSync('server/run.mjs', 'utf8'), wf = fs.readFileSync('.github/workflows/learn.yml', 'utf8'), pg = fs.readFileSync('live15.html', 'utf8'), app = fs.readFileSync('index.html', 'utf8');
    if (!srv.includes('...BD.state(), brk: brkBoard()') || !wf.includes('node scripts/kalshi15_board.mjs') || !js.includes('data/kalshi15_groups.json') || !js.includes('f.board') || !pg.includes('data-k15-board') || !pg.includes('live15.js') || !app.includes('<div data-k15-board id="k15Top"></div>') || !app.includes('<script src="live15.js') || !js.includes('r.own') || !fs.existsSync('research/kalshi15_own/past_test_BTC.json')) throw new Error('15-minute board not wired (server / nightly step / page / app top box / own read / past test)'); });
}
// v12.90: server saves = ONE commit (scripts/gh_commit.mjs, fake GitHub), board keeps its snapshots across a restart, server wiring
{ const G = await import('./gh_commit.mjs'), K = await import('./kalshi15_board.mjs'), fs = await import('node:fs');
  // a small fake GitHub: blobs, trees, commits and one branch; `moves` = someone else saves that many times just before our branch update
  const mkHub = (start, moves = 0) => { const blobs = new Map(), trees = new Map(), commits = new Map(), calls = []; let id = 0, forced = 0; const put = (m, v) => { const k = 'x' + (++id); m.set(k, v); return k; };
    const t0 = put(trees, Object.fromEntries(Object.entries(start).map(([p, c]) => { const b = Buffer.from(c), s = G.blobSha(b); blobs.set(s, b); return [p, s]; }))); let head = put(commits, { tree: t0, parents: [], message: 'start' });
    const gh = async (p, opt = {}) => { const m = opt.method || 'GET', B = opt.body ? JSON.parse(opt.body) : null; calls.push(m + ' ' + p.split('?')[0]); let x;
      if (m === 'GET' && p === 'git/ref/heads/main') return { object: { sha: head } }; if (m === 'GET' && p === 'git/ref/heads/none') return null;
      if (m === 'GET' && (x = p.match(/^git\/commits\/(.+)$/))) return { sha: x[1], tree: { sha: commits.get(x[1]).tree } };
      if (m === 'GET' && (x = p.match(/^contents\/(.+)\?ref=(.+)$/))) { const s = trees.get(commits.get(x[2]).tree)[x[1]]; return s ? { sha: s, content: '' } : null; }
      if (m === 'POST' && p === 'git/blobs') { const b = Buffer.from(B.content, B.encoding), s = G.blobSha(b); blobs.set(s, b); return { sha: s }; }
      if (m === 'POST' && p === 'git/trees') { const base = { ...trees.get(B.base_tree) }; for (const e of B.tree) { if (!blobs.has(e.sha) || e.mode !== '100644' || e.type !== 'blob') throw new Error('bad tree entry'); base[e.path] = e.sha; } return { sha: put(trees, base) }; }
      if (m === 'POST' && p === 'git/commits') return { sha: put(commits, { tree: B.tree, parents: B.parents, message: B.message, author: B.author, committer: B.committer }) };
      if (m === 'PATCH' && p === 'git/refs/heads/main') { if (B.force) forced++; if (moves > 0) { moves--; const tr = { ...trees.get(commits.get(head).tree) }, ob = Buffer.from('other ' + moves); blobs.set(G.blobSha(ob), ob); tr['data/news.json'] = G.blobSha(ob); head = put(commits, { tree: put(trees, tr), parents: [head], message: 'someone else' }); }
        if (commits.get(B.sha).parents[0] !== head) throw new Error('GitHub 422: not a fast forward'); head = B.sha; return { object: { sha: head } }; }
      throw new Error('fake GitHub: unknown call ' + m + ' ' + p); };
    return { gh, calls, file: p => { const s = trees.get(commits.get(head).tree)[p]; return s ? blobs.get(s).toString() : null; }, head: () => commits.get(head), count: () => { let n = 0, c = commits.get(head); while (c) { n++; c = commits.get(c.parents[0]); } return n; }, forced: () => forced }; };
  const start = { 'data/robot.json': '{"a":1}', 'data/lab.json': '{"l":1}', 'data/scalper.json': '{"s":1}', 'data/open_scalps.json': '{"o":1}', 'data/news.json': 'n' };
  const F = o => Object.entries(o).map(([path, c]) => ({ path, body: Buffer.from(c) })), who = { name: 'edge-robot', email: 'e@x' };
  const H1 = mkHub(start), four = { 'data/robot.json': '{"a":2,"é":"ü"}', 'data/lab.json': '{"l":2}', 'data/scalper.json': '{"s":1}', 'data/open_scalps.json': '{"o":2}' };
  const r1 = await G.commitFiles({ gh: H1.gh, branch: 'main', files: F(four), who, message: ch => 'Robot update (server) ' + ch.length, wait: 1 }), n1 = H1.count(), r2 = await G.commitFiles({ gh: H1.gh, branch: 'main', files: F(four), who, message: 'again', wait: 1 });
  const H2 = mkHub(start, 1), r3 = await G.commitFiles({ gh: H2.gh, branch: 'main', files: F(four), who, message: 'm', wait: 1 });
  const H3 = mkHub(start, 9); let e3 = null; try { await G.commitFiles({ gh: H3.gh, branch: 'main', files: F(four), who, message: 'm', wait: 1 }); } catch (e) { e3 = e; }
  let e4 = null; try { await G.commitFiles({ gh: H1.gh, branch: 'none', files: F(four), message: 'm', tries: 1, wait: 1 }); } catch (e) { e4 = e; }
  t('server save: all changed files in ONE commit, unchanged = no commit, never forced', () => {
    if (G.blobSha(Buffer.from('hello\n')) !== 'ce013625030ba8dba906f756967f9e9ca394464a') throw new Error('file id is not git\'s own');
    if (r1.committed !== 3 || n1 !== 2 || H1.head().message !== 'Robot update (server) 3' || H1.head().committer.name !== 'edge-robot' || H1.file('data/robot.json') !== four['data/robot.json'] || H1.file('data/open_scalps.json') !== '{"o":2}' || H1.file('data/scalper.json') !== '{"s":1}' || H1.file('data/news.json') !== 'n') throw new Error('4 files, 3 changed: must be exactly one new commit with the 3 changed files, the rest untouched');
    if (r2.committed !== 0 || H1.count() !== 2 || H1.calls.filter(c => c.startsWith('PATCH')).length !== 1) throw new Error('nothing changed: no commit');
    if (r3.committed !== 3 || H2.count() !== 3 || H2.file('data/news.json') !== 'other 0' || H2.file('data/robot.json') !== four['data/robot.json'] || H2.forced()) throw new Error('branch moved in between: start again on the new top, keep the other save, never force');
    if (!e3 || H3.forced() || H3.file('data/robot.json') !== '{"a":1}' || !e4) throw new Error('a save that keeps failing must give up with an error (the server then saves file by file), never force');
    const srv = fs.readFileSync('server/run.mjs', 'utf8'), pushFn = srv.slice(srv.indexOf('async function push(why, list)'), srv.indexOf('const run = (script, extra)'));
    if (!pushFn.includes('commitFiles({ gh, branch: BRANCH, files') || !pushFn.includes('if (saved) await sleep(20e3)') || pushFn.indexOf('commitFiles(') > pushFn.indexOf("method: 'PUT'")) throw new Error('server push: one commit first; the file-by-file fallback waits 20 s between commits (a burst makes Railway redeploy)');
    if (!srv.includes('async function fetchFile(') || !srv.includes('git/blobs/') || !srv.includes("const REFRESH = ['data/zone_coins_test.json'") || !srv.includes('STALL GUARD') || !srv.includes('lastPass = Date.now();\n  await sleep(') || !srv.includes('BD.ready')) throw new Error('server: big-file read, 30-minute refresh of workflow files, stall guard, no empty board at a start'); });
  // board across a restart: snapshots at 10 and 5 minutes left are taken by one server, the round is graded by the next one
  let res = null, px = '0.70'; const fake = async u => ({ markets: u.match(/tickers=([^&]+)/)[1].split(',').filter(tk => tk.endsWith(tk.startsWith('KXEURUSD15M') ? '-30' : '-15')).map(tk => ({ ticker: tk, floor_strike: 10, close_time: '2030-01-01T05:15:00Z', yes_bid_dollars: px, yes_ask_dollars: px, last_price_dollars: px, ...(res ? { result: res } : {}) })) });
  const flatPx = async k => Array.from({ length: 61 }, (_, i) => 10 * (1 + 0.001 * Math.sin(i)) + (i === 60 ? 0.05 : 0)); const T0 = Date.parse('2030-01-01T05:00:00Z'); let clock = T0;
  const A = K.createBoard({ get: fake, getPx: flatPx, now: () => clock }); const rA0 = A.ready; clock = T0 + 5.5 * 60e3; await A.tick(clock); const sA = JSON.parse(JSON.stringify(A.state()));
  clock = T0 + 6 * 60e3; const B = K.createBoard({ get: fake, getPx: flatPx, now: () => clock, prev: sA }), sB0 = B.state(), rB0 = B.ready; await B.tick(clock); const rB1 = B.ready; clock = T0 + 10.5 * 60e3; await B.tick(clock); const sB = JSON.parse(JSON.stringify(B.state()));
  clock = T0 + 15.5 * 60e3; const C = K.createBoard({ get: fake, getPx: flatPx, now: () => clock, prev: sB }), sC0 = C.state(); res = 'yes'; await C.tick(clock); clock = T0 + 17 * 60e3; await C.tick(clock); const sC = C.state();
  clock = T0 + 17.5 * 60e3; const D = K.createBoard({ get: fake, getPx: flatPx, now: () => clock, prev: JSON.parse(JSON.stringify(sC)) }); await D.tick(clock); clock = T0 + 19 * 60e3; await D.tick(clock); const sD = D.state();
  const nCoin = K.OWN.length;
  t('15-minute board: snapshots and waiting grades survive a restart, no empty board at a start', () => {
    if (rA0 || !sA.sn || sA.sn.win !== T0 / 1000 + 900 || Object.keys(sA.sn.cur).length !== nCoin || !sA.sn.cur.BTC.snaps[10]) throw new Error('snapshots must ride in the saved board');
    if (rB0 || sB0.rows.length !== sA.rows.length || sB0.t !== sA.t || !rB1) throw new Error('after a start the last saved rows of the same round stay up until Kalshi answers');
    if (!sB.sn.cur.BTC.snaps[10] || !sB.sn.cur.BTC.snaps[5] || sB.sn.cur.BTC.snaps[10].o !== sA.sn.cur.BTC.snaps[10].o) throw new Error('the 10-minute snapshot of the server before must come back');
    if (sC0.rows.length !== 0) throw new Error('saved rows of an older round must never be shown');
    if (sC.rec.h[10].n !== nCoin || sC.rec.h[5].n !== nCoin || sC.rec.h[2].n !== 0 || sC.rec.h[10].o !== nCoin || sC.sn.pend.some(g => g.rows.length)) throw new Error('a round that ended across a restart must still be graded, once: ' + JSON.stringify(sC.rec.h));
    if (sD.rec.h[10].n !== nCoin || sD.rec.h[5].n !== nCoin) throw new Error('a graded round must not be counted again by the next server'); });
}
{ const Ba = await import('./book_anchor_lib.mjs'), Pb2 = await import('./price_blend_lib.mjs');
  t('book anchor: same-run pairs, slide to the book line, guide days never prove, frozen tests', () => {
    const T0 = Date.parse('2026-12-22T20:00Z'), iso = ms => new Date(ms).toISOString();
    const prob = { date: '2026-12-22', games: [{ id: 'g1', time: '2026-12-23T00:00Z', teams: [{ players: [{ name: 'Á B', st: { pts: { lines: { 10: 0.8, 15: 0.5, 20: 0.2 } }, reb: { lines: { 4: 0.6, 6: 0.3 } } } }, { name: 'No Book', st: { pts: { lines: { 10: 0.5 } } } }] }] }, { id: 'g2', time: '2026-12-22T19:00Z', teams: [{ players: [{ name: 'C D', st: { pts: { lines: { 10: 0.5, 15: 0.3 } } } }] }] }] };
    const kp = { date: '2026-12-22', updated: iso(T0 - 6e4), props: { 'A B': { pts: [[10, 0.82, 0.8], [15, 0.5, 0.48], [20, 0.2, 0], [30, 0.05, 0.04]], ast: [[2, 0.5, 0.4]] }, 'No Book': { pts: [[10, 0.5, 0.4]] }, 'C D': { pts: [[10, 0.5, 0.4]] } } };
    const book = { date: '2026-12-22', updated: iso(T0 - 3e4), games: { g1: { players: { 'Á B': { pts: [14.5, 0.4, 2.3, 1.6], reb: [5.5, 0.5, 1.9, 1.9] } } }, g2: { players: { 'C D': { pts: [12.5, 0.5, 1.9, 1.9] } } } } };
    const rows = Ba.snapshot(kp, book, prob, [], T0);
    // only A B points 10+ and 15+: 20+ has no bid, 30+ is outside the model's rows, assists have no book line, rebounds no Kalshi line, g2 has started
    if (rows.length !== 2 || rows.some(r => r[0] !== 'g1' || r[1] !== 'Á B' || r[2] !== 'pts') || rows[0][7] !== 14.5 || rows[0][8] !== 0.4 || rows[0][9] !== 0.5) throw new Error('pairs ' + JSON.stringify(rows));
    // the book says 40% where the model says 50% -> every line slides down by the same step on the odds scale
    const s10 = Ba.slid(0.8, 0.4, 0.5), s15 = Ba.slid(0.5, 0.4, 0.5); if (Math.abs(s15 - 0.4) > 1e-9 || !(s10 < 0.8 && s10 > 0.7) || Ba.slid(0.8, 0.4, null) !== null || Math.abs(Ba.slid(0.7, 0.5, 0.5) - 0.7) > 1e-9) throw new Error('slide ' + s10 + ' ' + s15);
    // stale price files (not from this run) or a started game: keep what was saved before
    const moved = { ...kp, props: { 'A B': { pts: [[10, 0.6, 0.58]] } } };
    if (JSON.stringify(Ba.snapshot(moved, book, prob, rows, Date.parse('2026-12-23T01:00Z'))) !== JSON.stringify(rows)) throw new Error('a started game must keep its pre-game rows');
    if (JSON.stringify(Ba.snapshot({ ...moved, updated: iso(T0 - 40 * 6e4) }, book, prob, rows, T0)) !== JSON.stringify(rows)) throw new Error('a stale Kalshi file must not be paired with a fresh book line');
    if (Ba.snapshot({ ...moved, updated: iso(T0 - 6e4) }, book, prob, rows, T0).length !== 1) throw new Error('a fresh run must replace the rows of a game not started');
    if (Ba.snapshot(kp, { ...book, date: '2026-12-21' }, prob, [], T0).length) throw new Error('files of different days must not be paired');
    const by = new Map([['g1', new Map([['Á B', { pts: 12, reb: 3, ast: 2 }]])]]), g = Ba.gradeRows(rows, by);
    if (g[0][10] !== 12 || g[0].length !== 11 || Ba.gradeRows(rows, new Map())[0][10] !== null || Ba.gradeRows(rows, new Map([['g1', new Map([['Á B', { dnp: 1 }]])]]))[0][10] !== null) throw new Error('grading / void');
    const br = Ba.blendRow(g[1]); if (br[0] !== 'Á B' || br[2] !== 15 || br[3] !== 0.4 || br[4] !== 0.5 || br[6] !== 12) throw new Error('blend row ' + JSON.stringify(br));
    const pp = Ba.pairPast([['A B', 'pts', 15, 0.5, 0.5, 0.48, 12], ['A B', 'ast', 2, 0.5, 0.5, 0.4, 2], ['X', 'pts', 10, 0.5, 0.5, 0.4, 9]], [['g1', 'Á B', 'pts', 14.5, 0.4, 2.3, 1.6, 0.5, 12], ['g1', 'X', 'pts', 9.5, 0.5, 1.9, 1.9, null, 9]]);
    if (pp.length !== 1 || JSON.stringify(pp[0]) !== JSON.stringify(['g1', 'A B', 'pts', 15, 0.5, 0.5, 0.48, 14.5, 0.4, 0.5, 12])) throw new Error('past pairs ' + JSON.stringify(pp));
    // made-up days: the truth is hidden; Kalshi's price sees it roughly, the book sees it well (or not at all); our model is noise
    let seed = 11; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648, cl = p => Math.min(0.97, Math.max(0.03, p)), lg = p => Math.log(p / (1 - p)), sg = x => 1 / (1 + Math.exp(-x));
    const mk = (date, n, bookKnows) => ({ date, rows: Array.from({ length: n }, (_, i) => { const tr = 0.1 + 0.8 * rnd(), pr = cl(tr + (rnd() - 0.5) * (bookKnows ? 0.3 : 0.04)), m = cl(0.1 + 0.8 * rnd()), mb = cl(0.3 + 0.4 * rnd()), want = bookKnows ? cl(tr + (rnd() - 0.5) * 0.04) : cl(0.1 + 0.8 * rnd()), bo = sg(lg(want) - lg(m) + lg(mb)), hit = rnd() < tr ? 1 : 0;
      return ['g', 'P' + (i % 60), 'pts', 10, +m.toFixed(4), +(pr + 0.005).toFixed(3), +(pr - 0.005).toFixed(3), 9.5, bo, mb, hit ? 12 : 8]; }) });
    const dd = (mo, k) => mo + String(k + 1).padStart(2, '0');
    seed = 11; const smart = Ba.buildAnchor(Array.from({ length: 14 }, (_, k) => mk(dd('2027-01-', k), 600, true)));
    if (smart.status !== 'proven' || !(smart.now.share > 0.6) || !(smart.fresh.mix < smart.fresh.price) || smart.slide.status !== 'proven' || !(smart.fwd.book < smart.fwd.own) || smart.tests[0].id !== 'B1') throw new Error('a book that knows more must read proven: ' + smart.status + ' ' + JSON.stringify(smart.slide));
    seed = 11; const dumb = Ba.buildAnchor(Array.from({ length: 14 }, (_, k) => mk(dd('2027-01-', k), 600, false)));
    if (dumb.status === 'proven' || dumb.now.share > 0.08 || dumb.slide.status === 'proven') throw new Error('a book that knows nothing must get no weight: ' + JSON.stringify(dumb.now));
    seed = 11; const seen = Ba.buildAnchor(Array.from({ length: 14 }, (_, k) => mk(dd('2026-12-', k), 600, true)));
    if (seen.status !== 'testing' || seen.freshDays !== 0 || seen.slide.status !== 'testing' || seen.tests.some(x => x.status !== 'testing') || !/guide only/.test(seen.verdict)) throw new Error('guide days (before ' + Ba.FRESH_FROM + ') must not prove anything');
    // once the same-run days hold enough lines the mix is learned from them alone: a guide day that lies must stop mattering
    seed = 11; const tail = Array.from({ length: 6 }, (_, k) => mk(dd('2027-01-', k), 600, true)); const lie = { date: '2026-12-20', rows: mk('x', 3000, true).rows.map(r => [...r.slice(0, 10), r[10] === 12 ? 8 : 12]) };
    const a1 = Ba.buildAnchor(tail).byDay.at(-1), a2 = Ba.buildAnchor([lie, ...tail]).byDay.at(-1); if (a1.date !== '2027-01-06' || a1.share !== a2.share || a1.mix !== a2.mix) throw new Error('guide days still steer the mix after enough same-run days');
    if (Pb2.buildBlend([lie, ...tail].map(d => ({ date: d.date, rows: d.rows.map(Ba.blendRow) }))).byDay.at(-1).mix === a2.mix) throw new Error('trainFrom had no effect');
    if (Ba.FRESH_FROM !== '2026-12-21' || Ba.TESTS.map(x => x.id + x.need).join() !== 'B10.01,B30.03' || Ba.MAX_AGE !== 25 * 60e3) throw new Error('the frozen rules must not move (a new rule = a new id)');
    const tn = Ba.tonight({ a: 0, b: 1, c: 0 }, rows); if (tn.length !== 2 || tn[0].edge > 0 || Ba.tonight(null, rows).length) throw new Error('tonight list');
    if (!fs.readFileSync('.github/workflows/sports.yml', 'utf8').includes('scripts/book_anchor.mjs')) throw new Error('not in the sports robot');
    const src = fs.readFileSync('scripts/book_anchor.mjs', 'utf8'); if (!src.includes('list: proven ?')) throw new Error("tonight's list must wait for a proven test");
    const j = JSON.parse(fs.readFileSync('data/sports/book_anchor.json', 'utf8')); if (j.status === 'proven' && !(j.freshDays >= 10 && j.fresh.mix < j.fresh.price && j.now.t >= 2)) throw new Error('mix proven too early');
    if (j.slide.status === 'proven' && !(j.slide.days >= 10 && j.fresh.book < j.fresh.own)) throw new Error('slide proven too early');
    for (const x of j.tests) if (x.status === 'proven' && !(x.fresh.n >= 300 && x.fresh.days >= 10 && x.fresh.roi > 0 && x.fresh.t >= 2)) throw new Error('proven too early: ' + x.id);
    const app = fs.readFileSync('index.html', 'utf8'); if (!app.includes('function bookAnchorHTML(P)') || !app.includes("try { return bookAnchorHTML(BAN); } catch (e) { return ''; }") || !app.includes("BAN = await getJSON('data/sports/book_anchor.json")) throw new Error('app box missing'); }); }
{ const Bv = await import('./book_value_lib.mjs');
  t('book value: same-run shared targets, bet side + price, guide days never prove, frozen tests, wired', () => {
    const T0 = Date.parse('2026-12-22T20:00Z'), iso = ms => new Date(ms).toISOString();
    const prob = { date: '2026-12-22', games: [{ id: 'g1', time: '2026-12-23T00:00Z' }, { id: 'g2', time: '2026-12-22T19:00Z' }] };
    const kp = { date: '2026-12-22', updated: iso(T0 - 6e4), props: { 'A B': { pts: [[10, 0.82, 0.8], [15, 0.5, 0.48]], reb: [[6, 0.4, 0.38], [8, 0.3, 0.1]], ast: [[3, 0.5, 0.48]] }, 'C D': { pts: [[13, 0.5, 0.48]] } } };
    const book = { date: '2026-12-22', updated: iso(T0 - 3e4), games: { g1: { players: { 'Á B': { pts: [14.5, 0.4, 2.3, 1.6], reb: [5.5, 0.5, 1.9, 1.9], ast: [3.5, 0.5, 1.9, 1.9] }, 'No Kalshi': { pts: [9.5, 0.5, 1.9, 1.9] } } }, g2: { players: { 'C D': { pts: [12.5, 0.5, 1.9, 1.9] } } } } };
    const rows = Bv.snapshot(kp, book, prob, [['g2', 'C D', 'pts', 12.5, 1.9, 1.9, 0.5, 0.6, 0.58]], T0);
    // g1: pts 14.5 = Kalshi 15 and reb 5.5 = Kalshi 6 are shared; ast 3.5 needs Kalshi 4 (only 3 exists) -> no row; g2 started -> keeps its saved row
    if (rows.length !== 3 || JSON.stringify(rows[0]) !== JSON.stringify(['g1', 'Á B', 'pts', 14.5, 2.3, 1.6, 0.4, 0.5, 0.48]) || rows[2][7] !== 0.6) throw new Error('snapshot ' + JSON.stringify(rows));
    if (Bv.snapshot({ ...kp, updated: iso(T0 - 40 * 60e3) }, book, prob, [], T0).length) throw new Error('a stale price file must not be paired');
    if (Bv.snapshot({ ...kp, props: { 'A B': { reb: [[6, 0.5, 0.3]] } } }, book, prob, [], T0).length) throw new Error('a wide Kalshi gap is no opinion');
    // Kalshi middle 0.49 x over odds 2.3 = +12.7% -> bet the OVER at 2.3
    const b1 = Bv.betFor(0.05, [...rows[0], 20]), b2 = Bv.betFor(0.05, [...rows[0], 9]);
    if (!b1 || b1.side !== 'over' || b1.win !== 1 || Math.abs(b1.pnl - 1.3) > 1e-9 || b1.ctl !== -1 || !b2 || b2.win !== 0 || b2.pnl !== -1 || Math.abs(b2.ctl - 0.6) > 1e-9) throw new Error('bet ' + JSON.stringify([b1, b2]));
    const b3 = Bv.betFor(0.02, [...rows[1], 7]); if (!b3 || b3.side !== 'under' || b3.win !== 0) throw new Error('under bet ' + JSON.stringify(b3)); // Kalshi middle 0.39 -> under 0.61 x 1.9 = +15.9%
    if (Bv.betFor(0.02, ['g', 'P', 'pts', 9.5, 1.9, 1.9, 0.5, 0.51, 0.49, 12]) || Bv.betFor(0.02, [...rows[0], null])) throw new Error('no bet without value or without a result');
    const g = Bv.gradeRows(rows, new Map([['g1', new Map([['Á B', { pts: 20, reb: 3, ast: 1 }]])]])); if (g[0][9] !== 20 || g[1][9] !== 3 || g[2][9] !== null) throw new Error('grading');
    const pp = Bv.pairPast([['A B', 'pts', 15, 0.5, 0.5, 0.48, 20], ['A B', 'pts', 10, 0.8, 0.82, 0.8, 20]], [['g1', 'Á B', 'pts', 14.5, 0.4, 2.3, 1.6, 0.5, 20], ['g1', 'Á B', 'reb', 5.5, 0.5, 1.9, 1.9, 0.5, 3]]);
    if (pp.length !== 1 || JSON.stringify(pp[0]) !== JSON.stringify(['g1', 'Á B', 'pts', 14.5, 2.3, 1.6, 0.4, 0.5, 0.48, 20])) throw new Error('pairPast ' + JSON.stringify(pp));
    // 12 winning guide days must not prove anything; the same rows as new days do
    const mk = from => [...Array(12)].map((_, i) => ({ date: new Date(Date.parse(from) + i * 864e5).toISOString().slice(0, 10), rows: [...Array(30)].map((_, k) => ['g' + i, 'P' + k, 'pts', 14.5, 2.3, 1.6, 0.4, 0.5, 0.48, k % 5 ? 20 : 9]) }));
    const G = Bv.buildValue(mk('2026-12-01T12:00Z')), F = Bv.buildValue(mk('2026-12-22T12:00Z'));
    if (G.status !== 'testing' || G.tests[0].fresh.n !== 0 || G.tests[0].guide.n !== 360) throw new Error('guide days must never prove');
    if (F.status !== 'proven' || F.tests[0].fresh.n !== 360 || !(F.tests[0].fresh.roi > 0.8) || F.err.fresh.n !== 360) throw new Error('new days ' + JSON.stringify(F.tests[0]));
    if (Bv.TESTS.map(x => x.id + x.need).join() !== 'V20.02,V50.05' || Bv.MAX_SPREAD !== 0.06 || Bv.FRESH_FROM !== '2026-12-21' || Bv.NEED.bets !== 300 || Bv.NEED.days !== 10) throw new Error('frozen test rules changed (a new number needs a new id)');
    if (!fs.readFileSync('.github/workflows/sports.yml', 'utf8').includes('scripts/book_value.mjs')) throw new Error('not in the sports robot');
    if (!fs.readFileSync('scripts/book_value.mjs', 'utf8').includes('list: proven ?')) throw new Error("tonight's list must wait for a proven test");
    const j = JSON.parse(fs.readFileSync('data/sports/book_value.json', 'utf8')); for (const x of j.tests) if (x.status === 'proven' && !(x.fresh.n >= 300 && x.fresh.days >= 10 && x.fresh.roi > 0 && x.fresh.t >= 2)) throw new Error('proven too early: ' + x.id);
    const app = fs.readFileSync('index.html', 'utf8'); if (!app.includes('function bookValueHTML(P)') || !app.includes("try { return bookValueHTML(BVL); } catch (e) { return ''; }") || !app.includes("BVL = await getJSON('data/sports/book_value.json")) throw new Error('app box missing'); }); }
// Hour lab (v13.00): the leader-gap test on Kalshi's 1-hour market. Ticker maths, one hour = one window, a full paper hour with fake Kalshi answers.
{ const N = await import('./cbb_h2h_lib.mjs'), X = await import('./cbb_box.mjs'), fs = await import('node:fs'); // College basketball head-to-head (v13.02): box-score rows, targets "in all but one", main job, game order, files + wiring
  t('College head-to-head: sums + file + wired', () => { const row = (ti, id, st, min, pts, reb, ast, tpm = 0) => [ti, id, st, min, pts, reb, ast, tpm, 0, 0, 0, 0, 0, 0];
    const B = { names: {}, games: { a: { d: '2026-11-10', s: 2027, t: 2, n: 0, tm: [['1', 'AAA', 80, 1], ['2', 'BBB', 70, 0]], sp: null, p: [row(0, 'f', 1, 30, 20, 5, 2, 3), row(1, 'd', 0, 12, 4, 8, 1)] },
      b: { d: '2026-12-02', s: 2027, t: 2, n: 1, tm: [['2', 'BBB', 61, 1], ['1', 'AAA', 66, 0]], sp: [-3.5, 140], p: [row(1, 'f', 0, 22, 9, 3, 6, 1), row(0, 'd', 1, 28, 11, 12, 0)] } } };
    const I = N.indexBox(B); if (I.games.length !== 2 || I.games[0].id !== 'b' || I.byP.get('f').length !== 2 || I.byT.get('1').length !== 2) throw new Error('index');
    const l = N.lineOf(I.byP.get('f')[1]), l2 = N.lineOf(I.byP.get('f')[0], new Map([['2', 'NEW']])); if (l.tm !== 'AAA' || l.opp !== 'BBB' || l.ha !== 'H' || l.res !== 'W 80-70' || l.st !== 1 || l.pts !== 20 || l.tpm !== 3 || l2.ha !== 'N' || l2.opp !== 'NEW' || l2.res !== 'W 66-61' || l2.st !== 0) throw new Error('player line');
    const av = N.avgOf([l, l2]); if (av.n !== 2 || av.st !== 1 || av.pts !== 14.5 || av.min !== 26 || N.avgOf([]) !== null) throw new Error('averages');
    const five = [14, 9, 16, 3, 22].map(v => ({ pts: v, reb: 2, ast: 0, tpm: 0 })), tg = N.targetsOf(five); if (tg.find(x => x.k === 'pts').t !== 8 || tg.find(x => x.k === 'pts').hit !== 4 || tg.find(x => x.k === 'reb').t !== 2 || tg.some(x => x.k === 'ast' || x.k === 'tpm')) throw new Error('targets: highest step reached in all but one');
    if (N.targetsOf(five.slice(0, 1)).length || N.targetsOf(five.slice(0, 3)).find(x => x.k === 'pts').t !== 8) throw new Error('targets: 3 or fewer games need all of them');
    if (N.roleOf({ pts: 17, reb: 3, ast: 2 }) !== 'PTS' || N.roleOf({ pts: 8, reb: 9, ast: 1 }) !== 'REB' || N.roleOf({ pts: 9, reb: 3, ast: 7 }) !== 'AST' || N.roleOf(null) !== null) throw new Error('main job');
    if (N.dayBefore('2027-01-01') !== '2026-12-31' || N.daysBetween('2026-12-20', '2026-12-23') !== 3) throw new Error('days');
    const tl = N.teamLine(I.games, '2', 2027), fa = N.fileAvg(I.games, 2027); if (tl.n !== 2 || tl.pa !== 73 || tl.pf !== 65.5 || tl.ra !== 4 || fa.n !== 4 || fa.pts !== 69.3) throw new Error('team line / file average');
    const og = N.orderGames([{ id: 1, time: '2', odds: false, rank: false }, { id: 2, time: '3', odds: true, rank: false }, { id: 3, time: '9', odds: false, rank: true }, { id: 4, time: '1', odds: true, rank: false }]).map(x => x.id).join(''); if (og !== '3421') throw new Error('game order ' + og);
    const pg = X.parseGame({ header: { season: { year: 2027, type: 2 }, competitions: [{ date: '2026-12-13T01:00Z', neutralSite: true, status: { type: { completed: true } }, competitors: [{ team: { id: '1', abbreviation: 'AAA' }, score: '84', homeAway: 'home' }, { team: { id: '2', abbreviation: 'BBB' }, score: '77', homeAway: 'away' }] }] }, pickcenter: [{ spread: -5.5, overUnder: 147.5 }],
      boxscore: { players: ['1', '2'].map(id => ({ team: { id }, statistics: [{ keys: ['minutes', 'points', 'fieldGoalsMade-fieldGoalsAttempted', 'threePointFieldGoalsMade-threePointFieldGoalsAttempted', 'rebounds', 'assists'], athletes: [...Array.from({ length: 5 }, (_, i) => ({ athlete: { id: id + i, displayName: 'P' + id + i }, starter: i < 2, stats: ['30', '12', '4-9', '2-5', '6', '3'] })), { athlete: { id: id + 'x' }, didNotPlay: true, stats: [] }] }] })) } }, {});
    if (!pg || pg.d !== '2026-12-12' || pg.n !== 1 || pg.p.length !== 10 || pg.p[0][X.P.st] !== 1 || pg.p[4][X.P.st] !== 0 || pg.p[0][X.P.tpm] !== 2 || pg.p[0][X.P.fga] !== 9 || pg.sp[0] !== -5.5 || pg.tm[0][2] !== 84 || X.parseGame({ header: { competitions: [{ status: { type: { completed: false } } }] } }) !== null) throw new Error('box score row');
    if (N.seasonOf([{}, { season: {} }, { season: { year: 2027, type: 2 } }, { season: { year: 2026 } }]) !== 2027 || N.seasonOf([]) !== null || N.seasonOf(null) !== null) throw new Error('season of the games');
    if (!fs.readFileSync('scripts/cbb_h2h.mjs', 'utf8').includes('season = season || seasonOf(evs.map(x => x.e));')) throw new Error('season fallback missing (a day without games leaves tomorrow empty)');
    const j = JSON.parse(fs.readFileSync('data/sports/cbb_h2h.json', 'utf8')); if (!Array.isArray(j.games) || !j.box || !j.cover || j.games.length > 60) throw new Error('file shape');
    for (const g of j.games) { if (g.teams.length !== 2) throw new Error('teams ' + g.short); for (const T of g.teams) { const O = g.teams.find(o => o !== T); if (T.players.length > 7) throw new Error('too many players ' + T.abbr); for (const p of T.players) if (p.h2h.length > 5 || p.recent.length > 5 || p.h2h.some(x => x.opp !== O.abbr) || (p.sum && p.sum.n !== p.h2h.length) || !p.season) throw new Error('player card ' + p.name); } }
    const sy = fs.readFileSync('.github/workflows/sports.yml', 'utf8'); if (!sy.includes('timeout 240 node scripts/cbb_h2h.mjs ||')) throw new Error('not in the sports robot');
    const app = fs.readFileSync('index.html', 'utf8'); if (!app.includes('<div id="cbbH2H"></div>') || !app.includes('function renderCbbH2H()') || !app.includes("typeof loadCbbH2H === 'function'")) throw new Error('app box missing'); }); }
{ const H = await import('./lead_hour.mjs'), LLm = await import('./lead_lab.mjs');
  t('hour lab: hour ticker, nearest rung, one hour counts once', () => { const close = Date.parse('2026-12-22T23:00:00Z') / 1000;
    if (H.hourClose(close - 3000) !== close || H.evTicker(close) !== 'KXBTCD-26DEC2218' || H.evTicker(Date.parse('2026-07-04T04:00:00Z') / 1000) !== 'KXBTCD-26JUL0400') throw new Error('hour ticker ' + H.evTicker(close));
    if (H.rungStrike(48541.73) !== 48499.99 || H.rungStrike(48560) !== 48599.99 || H.rungTicker(close, 48541.73) !== 'KXBTCD-26DEC2218-T48499.99') throw new Error('rung ' + H.rungTicker(close, 48541.73));
    if (H.HSIG.map(x => x.id + x.TH).join() !== 'HG33,HG55' || H.HSTREAMS.map(x => x.id).join() !== 'HMG,HMGx' || H.MINLEFT !== 120 || H.MAXLEFT !== 3480 || H.HTESTS !== 6) throw new Error('frozen tests changed: a new number needs a new id');
    // two bets of one signal on two rungs of the same hour, graded each with its own rung's result, are ONE window
    const S = { stats: {}, mstats: {}, follow: {} }, O = (v, tk, side, s, e) => ({ v, tk, side, p: 0.5, q0: 10, t: 5, done: 1, s, e });
    H.settleHour(S, '2026-12-22', [{ v: 'HG3', tk: 'a', t: 1, d: 1, p: 0.5, po: 0.51 }, { v: 'HG3', tk: 'b', t: 2, d: 1, p: 0.5, po: 0.51 }], [O('HMG', 'a', 'yes', 1, 1), O('HMG', 'b', 'yes', 1, 1), O('HMG', 'b', 'yes', 0, 1), O('HMGx', 'a', 'no', 0, 0)], { a: 'yes', b: 'no' }, () => 0);
    const r = S.stats.HG3['2026-12-22'], m = S.mstats.HMG['2026-12-22']; if (r.n !== 2 || r.wn !== 1 || r.w !== 1 || Math.abs(r.pnl - (0.48 - 0.52)) > 1e-9) throw new Error('taker hour ' + JSON.stringify(r));
    if (m.o !== 3 || m.n !== 2 || m.wn !== 1 || m.w !== 1 || m.ln !== 3 || S.mstats.HMGx['2026-12-22'].o !== 1 || S.mstats.HMGx['2026-12-22'].n !== 0) throw new Error('resting hour ' + JSON.stringify(m));
    const many = {}; for (let d = 1; d <= 8; d++) { const row = many['2026-12-0' + d] = { n: 0, w: 0, p: 0, pnl: 0, q: 0, c: 0, cn: 0, wn: 0, gs2: 0, gsn: 0, gn2: 0, o: 0, qs: 0, ln: 0, lw: 0, lp: 0, lpnl: 0 }; for (let i = 0; i < 20; i++) { const win = (i * 7 + d) % 10 < 7 ? 1 : 0; LLm.addWindow(row, [{ win, p: 0.5, pnl: win - 0.5 }]); row.o++; } }
    const v = H.hourRestVerdict({ HMG: many, HMGx: {} }); if (v[0].status !== 'proven' || v[0].wnd !== 160 || v[1].status !== 'testing') throw new Error('verdict ' + JSON.stringify(v[0]));
    const few = Object.fromEntries(Object.entries(many).slice(0, 6)); if (H.hourRestVerdict({ HMG: few, HMGx: {} })[0].status !== 'testing') throw new Error('proven with under 150 hours / 7 days'); });
  // a whole paper hour: the gap fires, the real book is read, two bets at the ask + two resting orders, trades fill them, the hour is graded
  let sim = null; { const realFetch = globalThis.fetch, realNow = Date.now; let clock = Date.parse('2026-12-22T22:10:00Z') / 1000, gap = 6, calls = [];
    try { Date.now = () => clock * 1000; const tk = 'KXBTCD-26DEC2218-T48499.99', js = o => ({ ok: true, status: 200, json: async () => o });
      globalThis.fetch = async u => { calls.push(u); if (u.includes('/series/KXBTCD')) return js({ series: { fee_type: 'quadratic' } });
        if (u.includes(tk + '/orderbook')) return js({ orderbook_fp: { yes_dollars: [['0.50', '80'], ['0.52', '100']], no_dollars: [['0.47', '50'], ['0.45', '70']] } });
        if (u.includes('/markets/trades?ticker=' + tk)) return js({ trades: [{ created_time: '2026-12-22T22:10:05Z', taker_side: 'no', yes_price_dollars: '0.51', count_fp: '5' }, { created_time: '2026-12-22T22:10:06Z', taker_side: 'yes', yes_price_dollars: '0.53', count_fp: '60' }] });
        if (u.endsWith('/markets/' + tk)) return js({ market: { result: clock > Date.parse('2026-12-22T23:00:00Z') / 1000 ? 'yes' : '' } }); return { ok: false, status: 404 }; };
      const L = H.createHour({ feed: () => ({ t: clock, gap, px: 48541.73, src: 'OKX' }) }); await L.tick(); const first = JSON.parse(JSON.stringify(L.state()));
      gap = 0; clock += 10; await L.tick(); gap = 6; clock += 20; await L.tick(); /* inside the 60-second cool-down: nothing new */ const mid = L.state().pending.length; gap = 0; clock += 40; await L.tick();
      clock = Date.parse('2026-12-22T23:00:40Z') / 1000; await L.tick(); sim = { first, mid, end: JSON.parse(JSON.stringify(L.state())), calls };
      // a restart keeps the record and never grades an order it could not watch
      const L2 = H.createHour({ prev: { ...first, fstate: {} }, feed: () => null }); sim.restart = L2.state();
    } catch (e) { sim = { err: e.message }; } finally { globalThis.fetch = realFetch; Date.now = realNow; } }
  t('hour lab: a full paper hour with fake Kalshi answers', () => { if (!sim || sim.err) throw new Error('simulation failed: ' + (sim && sim.err));
    const { first, mid, end } = sim; if (first.pending.length !== 2 || first.mpend.length !== 2 || mid !== 2) throw new Error('bets placed ' + first.pending.length + ' / ' + first.mpend.length + ' / ' + mid);
    const b = first.pending[0]; if (b.tk !== 'KXBTCD-26DEC2218-T48499.99' || b.d !== 1 || b.p !== 0.53 || b.po !== 0.48 || b.left !== 3000) throw new Error('bet ' + JSON.stringify(b));
    const o = first.mpend.find(x => x.v === 'HMG'), ox = first.mpend.find(x => x.v === 'HMGx'); if (o.side !== 'yes' || o.p !== 0.52 || o.q0 !== 100 || ox.side !== 'no' || ox.p !== 0.47 || ox.q0 !== 50) throw new Error('orders ' + JSON.stringify([o, ox]));
    if (end.pending.length || end.mpend.length || end.hours !== 1) throw new Error('hour not settled ' + JSON.stringify([end.pending.length, end.mpend.length, end.hours]));
    const g3 = end.signals.find(r => r.id === 'HG3'), mg = end.rest.rows[0], mgx = end.rest.rows[1]; if (g3.n !== 1 || g3.wnd !== 1 || g3.ev !== 0.45 || g3.ctl !== -0.5) throw new Error('taker grade ' + JSON.stringify(g3));
    if (mg.n !== 1 || mg.ev !== 0.48 || mg.posted !== 1 || mgx.n !== 1 || mgx.ev !== -0.47 || mg.ctl !== -0.47 || mg.status !== 'testing' || end.mode !== 'shadow' || end.rest.makerFee !== 'none') throw new Error('resting grade ' + JSON.stringify([mg, mgx]));
    if (sim.restart.pending.length !== 2 || sim.restart.mpend.length !== 0) throw new Error('restart must keep bets and drop unwatched orders');
    if (sim.calls.some(u => !u.startsWith('https://api.elections.kalshi.com/trade-api/v2/') || /orders|portfolio/.test(u))) throw new Error('the hour lab may only read public Kalshi data'); });
  t('hour lab is wired into the server, the lead lab and the app', () => { const srv = fs.readFileSync('server/run.mjs', 'utf8'), ll = fs.readFileSync('scripts/lead_lab.mjs', 'utf8'), app = fs.readFileSync('index.html', 'utf8');
    if (!srv.includes("createHour({ prev: prevH, feed: () => LL.feed() })") || !srv.includes("putLive('data/lead_hour.json', LH.state(), 'Hour lab (server)')")) throw new Error('server does not run / save the hour lab');
    if (!ll.includes('return { tick, state, feed, get dirty()')) throw new Error('lead lab does not share its price feed');
    if (!app.includes('contents/data/lead_hour.json?ref=live') || !app.includes('1-hour market · the same test on the hourly Bitcoin bet') || !app.includes('${newsHtml}${hourHtml}')) throw new Error('app box missing'); }); }
{ const TR = await import('./prob_trial_lib.mjs'), fs = await import('node:fs'); // new-days trial (v13.04): a past-test pass starts a trial, only a pass on new days switches an input on
  t('Input trial: start + grade + fixed rule + verdict + wired', () => {
    if (JSON.stringify(TR.RULE) !== '{"checkAt":[10,20,30,45,60],"minLines":20000,"dayShare":0.6,"t":2}') throw new Error('the trial rule was changed (a new number = a new rule, records from zero)');
    const INP = { passed: true, switchOn: ['last1'], ran: '2026-12-22', days: 229, rows: [{ name: 'last1', label: 'last game vs his level', betterPeriods: 6, of: 6 }] }, known = ['layoff', 'last1', 'run2'], T = { trials: {} };
    if (TR.startTrial({ trials: {} }, { ...INP, passed: false }, '2026-12-23', known) || TR.startTrial({ trials: {} }, { ...INP, switchOn: ['nope'] }, '2026-12-23', known)) throw new Error('started without a past-test pass / for an unknown input');
    const a = TR.startTrial(T, INP, '2026-12-23', known); if (!a || a.id !== 'last1' || a.status !== 'trial' || a.since !== '2026-12-23' || TR.onList(T).length) throw new Error('start ' + JSON.stringify(a));
    if (TR.startTrial(T, { ...INP, switchOn: ['layoff'] }, '2026-12-24', known)) throw new Error('second trial started while one runs');
    // days: [n, live squared, candidate squared]; log errors move the same way
    const mk = rows => Object.fromEntries(rows.map(([n, b, c], i) => [String(1000 + i), { n, sqB: b * n, sqC: c * n, lgB: 3 * b * n, lgC: 3 * c * n }]));
    const good = Array.from({ length: 10 }, (_, i) => [3000, 0.17, 0.17 - 0.001 - 0.0001 * (i % 3)]), same = Array.from({ length: 60 }, () => [3000, 0.17, 0.17]), noisy = Array.from({ length: 60 }, (_, i) => [3000, 0.17, 0.17 + (i % 2 ? 0.002 : -0.0021)]);
    const v1 = TR.verdict({ days: mk(good) }); if (v1.status !== 'on' || v1.at !== 10 || !v1.now.passed || v1.now.betterDays !== 10) throw new Error('clear gain must pass at 10 days ' + JSON.stringify(v1));
    if (TR.verdict({ days: mk(good.slice(0, 9)) }).status !== 'trial' || TR.verdict({ days: mk(good.slice(0, 9)) }).next !== 10) throw new Error('no verdict before the first checkpoint');
    if (TR.verdict({ days: mk(good.map(([n, b, c]) => [1500, b, c])) }).status !== 'trial') throw new Error('too few lines must not pass');
    const v2 = TR.verdict({ days: mk(same) }), v3 = TR.verdict({ days: mk(noisy) }); if (v2.status !== 'dropped' || v3.status !== 'dropped' || v3.now.checks.luck || !v3.now.checks.forecast) throw new Error('no gain / a gain inside the noise must be dropped at 60 days ' + JSON.stringify([v2.status, v3]));
    if (TR.verdict({ days: mk(noisy.slice(0, 30)) }).next !== 45) throw new Error('next checkpoint');
    // a late start of the gain: fails at 10, passes at the 20-day checkpoint (not on day 19), and the verdict stays the same when more days arrive
    const late = [...Array.from({ length: 6 }, () => [3000, 0.17, 0.1702]), ...Array.from({ length: 24 }, (_, i) => [3000, 0.17, 0.1685 - 0.0001 * (i % 2)])], v4 = TR.verdict({ days: mk(late.slice(0, 20)) }), v5 = TR.verdict({ days: mk(late) });
    if (TR.check(Object.values(mk(late.slice(0, 10)))).passed || TR.verdict({ days: mk(late.slice(0, 19)) }).status !== 'trial' || v4.status !== 'on' || v4.at !== 20 || v5.status !== 'on' || v5.at !== 20) throw new Error('checkpoints ' + JSON.stringify([v4, v5]));
    // grading: same lines for both, the candidate nearer to what happened has the lower error
    const K = { c: 4, e: 0 }, kk = { pts: K, reb: K, ast: K, tpm: K, pra: K }, cal = { pts: null, reb: null, ast: null, tpm: null, pra: null }, got = { A: { pts: 22, reb: 8, ast: 6, tpm: 3, pra: 36 }, B: null };
    const day = { base: { k: kk, cal }, cand: { k: kk, cal }, players: [{ p: 'A', b: { pts: 15, reb: 5, ast: 4, tpm: 2, pra: 24 }, c: { pts: 21, reb: 7.5, ast: 5.8, tpm: 2.8, pra: 34 } }, { p: 'B', b: { pts: 10, reb: 4, ast: 3, tpm: 1, pra: 17 }, c: { pts: 10, reb: 4, ast: 3, tpm: 1, pra: 17 } }] };
    const g = TR.gradeDay(day, (p, k) => got[p] ? got[p][k] : null); if (g.pl !== 1 || g.n !== 29 || !(g.sqC < g.sqB) || !(g.lgC < g.lgB)) throw new Error('grade ' + JSON.stringify(g));
    const g0 = TR.gradeDay({ ...day, players: [{ ...day.players[0], c: day.players[0].b }] }, (p, k) => got[p][k]); if (g0.sqB !== g0.sqC || g0.lgB !== g0.lgC) throw new Error('same numbers must grade the same');
    T.trials.last1.days = mk(good); T.trials.last1.status = 'on'; if (TR.onList(T).join() !== 'last1' || TR.summary(T)[0].status !== 'on' || TR.summary(T)[0].days !== 10) throw new Error('on list / summary');
    const eng = fs.readFileSync('scripts/prob_engine.mjs', 'utf8'), run = fs.readFileSync('scripts/prob_trial.mjs', 'utf8'), wf = fs.readFileSync('.github/workflows/sports.yml', 'utf8'), app = fs.readFileSync('index.html', 'utf8');
    if (!eng.includes('for (const n of onList(TRIAL)) if (XTRA.includes(n)) OPT.x[n] = true;') || /INP\.switchOn/.test(eng)) throw new Error('the engine must switch inputs on only from finished trials');
    if (wf.indexOf('node scripts/prob_trial.mjs') < wf.indexOf('node scripts/prob_engine.mjs') || wf.indexOf('node scripts/prob_trial.mjs') > wf.indexOf('node scripts/player_pages.mjs') || wf.split('node scripts/cbb_h2h.mjs').length !== 2) throw new Error('sports.yml: trial step must follow the engine; one college step');
    if (!run.includes("writeJSON('data/sports/prob_trial.json', T)") || /robot\.json|connect/.test(run)) throw new Error('trial runner output');
    if (!app.includes("'ON TRIAL'") || !app.includes('It changes no chance until it passes.') || !app.includes('J.inputs.trials || []')) throw new Error('app box missing'); }); }
{ const TL = await import('./tools.mjs'), fs = await import('node:fs'); // BRK on the Kalshi demo account (v13.05): 10% of the demo bankroll, only confirmed fills count, demo host only
  t('BRK demo: no second order on a market that already has one (v13.18)', () => {
    const k = 'KXBTC15M-X'; if (TL.priorOrder([], k, 'yes') !== null || TL.priorOrder(null, k, 'no') !== null) throw new Error('empty list must send');
    const a = TL.priorOrder([{ order_id: 'o1', ticker: k, side: 'bid', fill_count_fp: '6.00', remaining_count_fp: '0.00', initial_count_fp: '6.00', status: 'executed' }], k, 'yes');
    if (!a || !a.adopt || a.adopt.id !== 'o1' || a.adopt.n !== 6 || a.adopt.filled !== 6) throw new Error('same-side order must be kept ' + JSON.stringify(a));
    if (TL.priorOrder([{ order_id: 'o2', ticker: k, side: 'yes', action: 'buy', fill_count: 0, remaining_count: 0, initial_count: 5, status: 'canceled' }], k, 'yes') !== null) throw new Error('a cancelled, unfilled order does not block');
    const o = TL.priorOrder([{ order_id: 'o3', ticker: k, side: 'ask', fill_count: 2, remaining_count: 3, status: 'resting' }], k, 'yes'); if (!o || o.other !== 'no') throw new Error('other side must block, not adopt');
    if (TL.priorOrder([{ order_id: 'o4', ticker: 'OTHER', side: 'bid', fill_count: 2 }], k, 'yes') !== null) throw new Error('other markets do not count');
    const r = fs.readFileSync(new URL('./robot.mjs', import.meta.url), 'utf8'); if (!/TOOLS\.priorOrder\(/.test(r) || !/if \(bet\.demo && bet\.demo\.id\) try \{ writeJSON\(FILE, L\)/.test(r)) throw new Error('robot.mjs must check Kalshi first and save at once'); });
  t('BRK demo: orders take the price (+1c, 20 s) instead of waiting (v13.23)', () => {
    const r = fs.readFileSync(new URL('./robot.mjs', import.meta.url), 'utf8');
    if (!/demoFor: 'BRK', take: 0\.01, ttl: 20/.test(r) || !/b\.price \+ take/.test(r) || !/Date\.now\(\) \/ 1000\) \+ b\.ttl/.test(r)) throw new Error('BRK demo order must pay +1c and expire after 20 s');
    if (TL.priorOrder([{ order_id: 'o5', ticker: 'K', side: 'bid', fill_count: 0, remaining_count: 4, status: 'expired' }], 'K', 'yes') !== null) throw new Error('an expired, unfilled order does not block'); });
  t('BRK demo: size from the demo balance, real fills only, demo host only', () => {
    const D = { start: 100.62, since: 1000 }, bet = (o) => ({ rule: 'BRK', t: 2000, price: 0.55, n: 538, ...o });
    if (TL.brkDemoBal([], D) !== 100.62) throw new Error('start');
    const open = bet({ demo: { id: 'a', n: 18, fee: 0.32 } }); if (Math.abs(TL.brkDemoBal([open], D) - (100.62 - 18 * 0.55 - 0.32)) > 1e-9) throw new Error('open stake must be held back');
    // a full fill that won: 18 contracts pay $18, cost 18 x 0.55 + fee; the paper size (538) must not leak in
    const f = TL.demoFill({ id: 'a', n: 18 }, { fill_count: 18, status: 'executed' }, bet({}), true); if (f.filled !== 18 || f.pnl !== +(18 - 18 * 0.55 - Math.ceil(0.07 * 18 * 0.55 * 0.45 * 100) / 100).toFixed(2) || !/^full fill 18\/18/.test(f.status)) throw new Error('fill ' + JSON.stringify(f));
    const part = TL.demoFill({ id: 'a', n: 18 }, { fill_count: 500, status: 'executed' }, bet({}), false); if (part.filled !== 18 || part.pnl >= 0) throw new Error('fill is capped at the demo order size');
    if (TL.demoFill({ id: 'a' }, { fill_count: 3, status: 'executed' }, { n: 5, price: 0.5 }, true).status.indexOf('partial fill 3/5') !== 0) throw new Error('old bets (no own demo size) must grade as before');
    const won = bet({ pnl: 200, demo: { id: 'a', n: 18, fee: 0.32 }, demoFill: f }), unfilled = bet({ pnl: -300, demo: { id: 'b', n: 16, fee: 0.3 }, demoFill: { filled: 0, pnl: 0 } }), other = { rule: 'MAX', t: 2000, price: 0.7, n: 1, demo: { id: 'c', n: 1 }, demoFill: { pnl: 50 } }, before = bet({ t: 500, demo: { id: 'd', n: 9 }, demoFill: { pnl: 99 } });
    if (Math.abs(TL.brkDemoBal([won, unfilled, other, before], { ...D, gonePnl: -2 }) - (100.62 - 2 + f.pnl)) > 1e-9) throw new Error('only BRK demo fills since the start count; no fill = no change');
    const rb = fs.readFileSync('scripts/robot.mjs', 'utf8'), app = fs.readFileSync('index.html', 'utf8');
    if (!rb.includes("const DEMO = 'https://external-api.demo.kalshi.co'") || !rb.includes("if (b.demoFor !== 'BRK') return { status: 'not sent: demo account is kept for the BRK test' };")) throw new Error('demo orders must go to the demo host and only for BRK');
    if (!rb.includes('nd = Math.floor(0.1 * dbal / ask)') || !rb.includes("demoOrder({ ...bet, n: nd, demoFor: 'BRK', take: 0.01, ttl: 20 })") || rb.split('demoFor:').length !== 2) throw new Error('BRK demo size must be 10% of the demo bankroll; no other stream may claim the demo account');
    if (/api\.elections\.kalshi\.com[^'"`]*portfolio/.test(rb)) throw new Error('no order or account call may reach the real exchange');
    if (!app.includes('Same bets on the Kalshi demo account (fake money, real fills)')) throw new Error('app line missing'); }); }
{ const C = await import('./combo15_lib.mjs'), fs = await import('node:fs'); // 15-minute combos (v13.07): paper tickets across Kalshi's 15-minute markets, graded at a cheap and a dear price
  t('15-minute combos: legs, tickets, grading, two prices, paper only', () => {
    if (JSON.stringify(C.RULE) !== '{"minuteFrom":4,"minuteTo":7,"minAsk":0.55,"maxAsk":0.93,"maxSpread":0.06,"stake":0.05,"start":100,"fee":0.07}') throw new Error('combo rule changed (a change = a new style id, record from zero)');
    if (C.SERIES.length !== 28 || new Set(C.SERIES).size !== 28 || C.groupOf('KXSOL15M') !== 'crypto' || C.groupOf('KXUSDJPY15M') !== 'fx') throw new Error('markets');
    const mk = (ya, yb) => ({ ticker: 'T', yes_ask_dollars: String(ya), yes_bid_dollars: String(yb) });
    const up = C.legOf('KXBTC15M', mk(0.81, 0.8)), dn = C.legOf('KXETH15M', mk(0.2, 0.19)); if (up.side !== 'yes' || up.ask !== 0.81 || !up.ok || dn.side !== 'no' || dn.ask !== 0.81 || !dn.ok) throw new Error('favorite side / price ' + JSON.stringify([up, dn]));
    if (C.legOf('KXBTC15M', mk(0.97, 0.96)).ok || C.legOf('KXBTC15M', mk(0.54, 0.5)).ok || C.legOf('KXBTC15M', mk(0.8, 0.7)).ok || C.legOf('KXBTC15M', mk(0, 0)) !== null) throw new Error('too sure / coin flip / wide price / no price must not be a leg');
    // currencies are read as the dollar: EURUSD up = dollar down
    if (C.dirOf({ s: 'KXEURUSD15M', side: 'yes' }) !== -1 || C.dirOf({ s: 'KXUSDJPY15M', side: 'yes' }) !== 1 || C.dirOf({ s: 'KXGOLD15M', side: 'no' }) !== -1) throw new Error('directions');
    const L = (s, side, ask) => ({ s, t: s + '-X', side, ask, spread: 0.01, ok: ask >= 0.55 && ask <= 0.93 });
    const legs = [L('KXBTC15M', 'yes', 0.9), L('KXETH15M', 'yes', 0.88), L('KXSOL15M', 'yes', 0.86), L('KXXRP15M', 'yes', 0.84), L('KXDOGE15M', 'yes', 0.82), L('KXBNB15M', 'no', 0.7), L('KXZEC15M', 'yes', 0.97),
      L('KX10YRRATE15M', 'no', 0.8), L('KX2YRRATE15M', 'no', 0.78), L('KX5YRRATE15M', 'yes', 0.6), L('KXGOLD15M', 'yes', 0.96), L('KXSILVER15M', 'yes', 0.75), L('KXWTI15M', 'no', 0.9), L('KXEURUSD15M', 'yes', 0.7), L('KXUSDJPY15M', 'no', 0.72), L('KXUSDCAD15M', 'yes', 0.6)];
    const T = C.buildTickets(legs), by = Object.fromEntries(T.map(t => [t.style, t])); if (!by.FAV || by.FAV.n !== 12 || !by.CRYPTO || !by.MACRO || !by.MIX) throw new Error('tickets ' + JSON.stringify(T.map(t => [t.style, t.n])));
    const cs = by.CRYPTO.legs.map(l => l[0]).sort().join(); if (cs !== 'KXBTC15M,KXDOGE15M,KXETH15M,KXSOL15M,KXXRP15M') throw new Error('coins must be on Bitcoin\'s side, usable only: ' + cs); // BNB is against, ZEC too sure
    const ms = by.MACRO.legs.map(l => l[0]).sort().join(); if (ms !== 'KX10YRRATE15M,KX2YRRATE15M,KXEURUSD15M,KXSILVER15M,KXUSDJPY15M,KXWTI15M') throw new Error('macro legs must follow their leader: ' + ms); // 5-year against the 10-year, USDCAD against the dollar read; oil leads its own group
    if (Math.abs(by.CRYPTO.cheap - 0.9 * 0.88 * 0.86 * 0.84 * 0.82) > 1e-3 || by.CRYPTO.dear !== 0.82 || by.MIX.n !== 11 || T.some(t => t.n < 5 || t.n > 20 || !(t.cheap <= t.dear))) throw new Error('prices / sizes');
    if (C.buildTickets(legs.slice(0, 4)).length) throw new Error('under 5 legs = no ticket');
    // v13.11: three short styles (new ids, records from zero), added AFTER the first four so the demo bets (first 3 tickets) are unchanged
    if (T.slice(0, 4).map(t => t.style).join() !== 'FAV,CRYPTO,MACRO,MIX' || !by.TOP5 || by.TOP5.n !== 5 || !by.TOP8 || by.TOP8.n !== 8 || by.TOP5.legs.map(l => l[0]).join() !== by.FAV.legs.slice(0, 5).map(l => l[0]).join() || by.RATES) throw new Error('short styles ' + JSON.stringify(T.map(t => [t.style, t.n]))); // only 2 Treasuries follow the 10-year here: no RATES ticket
    { const R = C.buildTickets([L('KX10YRRATE15M', 'no', 0.8), L('KX2YRRATE15M', 'no', 0.78), L('KX5YRRATE15M', 'no', 0.6), L('KX30YRRATE15M', 'yes', 0.7)]); if (R.length !== 1 || R[0].style !== 'RATES' || R[0].n !== 3 || Math.abs(R[0].cheap - 0.8 * 0.78 * 0.6) > 1e-3 || R[0].dear !== 0.6) throw new Error('Treasuries-only ticket ' + JSON.stringify(R)); }
    if (Object.keys(C.STYLES).join() !== 'FAV,CRYPTO,MACRO,MIX,TOP5,TOP8,RATES') throw new Error('style list');
    { const pt = fs.readFileSync('research/kalshi_lab/combo15_past.mjs', 'utf8'), wf = fs.readFileSync('.github/workflows/learn.yml', 'utf8'), ap = fs.readFileSync('index.html', 'utf8');
      if (/KEY_ID|PRIVATE_KEY|method:|portfolio|demo\.kalshi/.test(pt) || !pt.includes("const BAR = { n: 300, room: 25, roomMin: 10 }") || !wf.includes('node research/kalshi_lab/combo15_past.mjs') || !ap.includes('Past test with real prices') || !ap.includes("getJSON('data/combo15_past.json?t='")) throw new Error('combo past test: public reads only, fixed bar, nightly step, app box');
      if (fs.existsSync('data/combo15_past.json')) { const P = JSON.parse(fs.readFileSync('data/combo15_past.json', 'utf8')); if (!(P.windows > 500) || P.rows.length !== 7) throw new Error('combo past test file is thin: ' + P.windows + ' windows');
        for (const r of P.rows) { if (!r.n) continue; if (!(r.cheap <= r.dear) || r.room < 0 || r.room > 100 || r.worth !== (r.n >= 300 && r.room >= 25 && r.roomMin != null && r.roomMin >= 10)) throw new Error('combo past test row ' + JSON.stringify(r).slice(0, 200)); }
        if (P.worth.join() !== P.rows.filter(r => r.worth).map(r => r.style).join() || (!P.worth.length && !/No ticket style/.test(P.verdict)) || (P.worth.length && !/not an edge yet/.test(P.verdict))) throw new Error('combo past test verdict does not match its rows'); } }
    const res = { KXBTC15M: 'yes', KXETH15M: 'yes', KXSOL15M: 'yes', KXXRP15M: 'yes', KXDOGE15M: 'no' }, g = C.gradeTicket(by.CRYPTO, res); if (g.won || g.miss !== 1 || C.gradeTicket(by.CRYPTO, { ...res, KXDOGE15M: 'yes' }).won !== true || C.gradeTicket(by.CRYPTO, { KXBTC15M: 'yes' }) !== null) throw new Error('grading: every leg must win; a missing result = not graded');
    // money: $5 at 50c buys 10 contracts; win pays $10 -> +$5 minus fee 0.07 x 10 x 0.5 x 0.5 = 0.175; loss = -$5 - fee
    if (C.payOf(5, 0.5, true) !== 4.825 || C.payOf(5, 0.5, false) !== -5.175) throw new Error('pay');
    const tot = {}; C.addResult(tot, by.CRYPTO, { won: true, miss: 0 }); C.addResult(tot, by.CRYPTO, { won: false, miss: 1 }); const S = tot.CRYPTO; if (S.n !== 2 || S.won !== 1 || S.miss1 !== 1 || !(S.balCheap > S.balDear) || S.balDear >= 100) throw new Error('record ' + JSON.stringify(S));
    const fol = C.addFollow({}, { KXBTC15M: 'yes', KXETH15M: 'yes', KXSOL15M: 'no', KXEURUSD15M: 'yes', KXUSDJPY15M: 'no', KXGBPUSD15M: 'no' }); if (fol.KXETH15M.join() !== '1,1' || fol.KXSOL15M.join() !== '1,0' || fol.KXUSDJPY15M.join() !== '1,1' || fol.KXGBPUSD15M.join() !== '1,0') throw new Error('follow table ' + JSON.stringify(fol));
    const run = fs.readFileSync('scripts/combo15.mjs', 'utf8'), srv = fs.readFileSync('server/run.mjs', 'utf8'), app = fs.readFileSync('index.html', 'utf8');
    if (/portfolio|orders|KEY_ID|PRIVATE_KEY|method:\s*'POST'/.test(run) || !run.includes("K = 'https://api.elections.kalshi.com/trade-api/v2'")) throw new Error('the combo runner must be paper only: public reads, no keys, no orders');
    // v13.09: the demo module only ASKS the demo exchange for a price; it must stay on the demo host and may not accept a quote or place an order
    const dm = fs.readFileSync('scripts/combo15_demo.mjs', 'utf8'); if (!dm.includes("const DEMO = 'https://external-api.demo.kalshi.co'") || /api\.elections\.kalshi\.com|external-api\.kalshi\.com|portfolio\/orders|KALSHI_KEY_ID|KALSHI_PRIVATE_KEY[^_]/.test(dm.replace(/KALSHI_DEMO_PRIVATE_KEY/g, '')) || !dm.includes("ASK_USD = '1.00', MIN_BAL_CENTS = 500, SIDE = 'no'") || !dm.includes("BUDGET_USD = 25, DEMO_STYLES = ['RATES', 'CRYPTO', 'TOP5']") || !dm.includes('left >= +ASK_USD) { left -= +ASK_USD;')) throw new Error('combo demo module: demo host only, no real keys, $1 a ticket, own $25 budget');
    if (!srv.includes("run('scripts/combo15.mjs')") || srv.split("'data/combo15.json'").length !== 4) throw new Error('server does not run / save the combo test');
    if (!app.includes('15-minute combos (paper test)') || !app.includes("getJSON('data/combo15.json?t='") || !app.includes('Why two prices?')) throw new Error('app card missing'); }); }
{ const fs = await import('node:fs'), DM = await import('./combo15_demo.mjs'), T = await import('./tools.mjs'); // v13.12: BRK and the combo bets share one demo account
  t('Demo books: combos have their own $25 budget and every demo dollar is accounted for', () => {
    if (DM.budgetLeft(null) !== 25 || DM.budgetLeft({ pnl: -19 }) !== 6 || DM.budgetLeft({ pnl: -19, openUsd: 0.96 }) !== 5.04 || DM.budgetLeft({ pnl: -25 }) !== 0 || DM.budgetLeft({ pnl: 3.5 }) !== 28.5) throw new Error('budget');
    const pick = DM.demoPick([{ style: 'FAV' }, { style: 'CRYPTO' }, { style: 'MACRO' }, { style: 'MIX' }, { style: 'TOP5' }, { style: 'TOP8' }, { style: 'RATES' }]).map(x => x.style).join(); if (pick !== 'RATES,CRYPTO,TOP5') throw new Error('demo styles ' + pick);
    if (DM.demoPick([{ style: 'FAV' }, { style: 'MACRO' }]).length !== 0 || DM.demoPick([{ style: 'FAV' }, { style: 'TOP5' }]).map(x => x.style).join() !== 'TOP5') throw new Error('demo pick must never fall back to the long tickets');
    const B = T.demoBooks({ start: 100.62, bal: 53.09, pnl: -41.55, kalshiBalance: 32.26 }, { pnl: -19, settled: 19, openUsd: 0, left: 6 });
    if (!B || B.brkOpen !== 5.98 || B.combos !== -19 || B.expect !== 34.09 || B.gap !== -1.83 || B.comboLeft !== 6) throw new Error('books ' + JSON.stringify(B));
    const B2 = T.demoBooks({ start: 100, bal: 90, pnl: -10, kalshiBalance: 88.04 }, { pnl: -1, openUsd: 0.96 }); if (B2.brkOpen !== 0 || B2.expect !== 88.04 || B2.gap !== 0) throw new Error('books 2 ' + JSON.stringify(B2));
    if (T.demoBooks({ start: null }, null) !== null || T.demoBooks({ start: 100, bal: 100, pnl: 0 }, null).gap !== null) throw new Error('books without numbers');
    const run = fs.readFileSync('scripts/combo15.mjs', 'utf8'), rb = fs.readFileSync('scripts/robot.mjs', 'utf8'), app = fs.readFileSync('index.html', 'utf8');
    if (!run.includes('askQuotes(tickets, tick, ev, budgetLeft(S.demoBets))') || !run.includes('await lateFill(t.demo.market)') || !run.includes('B.left = budgetLeft(B)')) throw new Error('combo runner does not use the budget / late-fill check');
    if (!rb.includes('L.brkNow.demo.books = TOOLS.demoBooks(')) throw new Error('robot does not write the demo books');
    // v13.15: Kalshi's own combo result decides the money; old bets are corrected once; the app shows how many differed
    if (typeof DM.demoResult !== 'function' || !run.includes('await demoResult(t.demo.market)') || !run.includes('await fixKres();') || !run.includes('betPnl(b.fill, kr ? kr === \'yes\' : !!t.won)')) throw new Error('combo demo bets are not settled by Kalshi\'s own result');
    if (T.demoBooks({ start: 100, bal: 90, pnl: -10, kalshiBalance: 90 }, { pnl: 0, differ: 2 }).comboDiffer !== 2 || !app.includes('B.comboDiffer')) throw new Error('combo differ count not shown');
    if (!app.includes('function demoBooksHTML(B)') || !app.includes('${demoBooksHTML(D.books)}') || !app.includes('Where the demo money is') || !app.includes('Own budget: the combos may lose at most')) throw new Error('app does not show the demo books'); }); }
{ const fs = await import('node:fs'), T = await import('./tools.mjs'); // v13.13: the same BRK bets, paper vs demo fills
  t('BRK demo check: same bets, win rate needed, missed fills, fixed rule, wired', () => {
    const bet = (o) => ({ rule: 'BRK', price: 0.6, n: 300, pnl: o.won ? 100 : -180, won: o.won, demo: { id: 'x', n: 10 }, demoFill: { filled: o.f, pnl: o.f ? +((o.won ? o.f : 0) - o.f * 0.6 - Math.ceil(0.07 * o.f * 0.24 * 100) / 100).toFixed(2) : 0 }, ...o.x });
    if (T.brkDemoRow({ rule: 'MAX', pnl: 1, demo: { id: 'a', n: 5 }, demoFill: {} }) !== null || T.brkDemoRow(bet({ won: true, f: 10, x: { pnl: null } })) !== null || T.brkDemoRow(bet({ won: true, f: 0, x: { demoFill: null } })) !== null) throw new Error('only settled BRK bets with a demo result count');
    if (T.brkDemoRow(bet({ won: true, f: 0, x: { demo: { n: 10 } } })).cat !== 'refused') throw new Error('refused order');
    const w = T.brkDemoRow(bet({ won: true, f: 10 })), l = T.brkDemoRow(bet({ won: false, f: 10 })), u = T.brkDemoRow(bet({ won: true, f: 0 })), h = T.brkDemoRow(bet({ won: true, f: 4 }));
    if (w.cat !== 'full' || l.cat !== 'full' || u.cat !== 'none' || h.cat !== 'part' || w.all !== 10 - 6 - 0.17 || l.all !== -6 - 0.17 || u.all !== w.all || u.demo !== 0 || Math.abs(w.need - 0.617) > 1e-9) throw new Error('row ' + JSON.stringify([w, l, u, h]));
    let C = null; for (let i = 0; i < 12; i++) C = T.brkDemoAdd(C, i < 5 ? w : l); C = T.brkDemoAdd(C, u); C = T.brkDemoAdd(C, T.brkDemoRow(bet({ won: true, f: 0, x: { demo: { n: 10 } } })));
    const e = T.brkDemoCheck(C); if (e.n !== 13 || e.won !== 6 || e.result !== 'early' || e.fills !== 'early' || e.refused !== 1 || e.full.n !== 12 || e.none.won !== 1 || Math.abs(e.missCost - 3.83) > 0.005) throw new Error('early ' + JSON.stringify(e));
    for (let i = 0; i < 17; i++) C = T.brkDemoAdd(C, i % 2 ? w : l); const f = T.brkDemoCheck(C); if (f.n !== 30 || f.result !== 'losing' || f.fills !== 'few') throw new Error('30 bets ' + JSON.stringify(f));
    for (let i = 0; i < 9; i++) C = T.brkDemoAdd(C, i < 8 ? u : T.brkDemoRow(bet({ won: false, f: 0 }))); const k = T.brkDemoCheck(C); if (k.miss.n !== 10 || k.fills !== 'picky') throw new Error('picky ' + JSON.stringify(k));
    let G = null; for (let i = 0; i < 40; i++) G = T.brkDemoAdd(G, i % 4 ? w : l); for (let i = 0; i < 10; i++) G = T.brkDemoAdd(G, i < 8 ? u : T.brkDemoRow(bet({ won: false, f: 0 }))); const g = T.brkDemoCheck(G); if (g.result !== 'winning' || g.fills !== 'fair') throw new Error('fair ' + JSON.stringify(g));
    if (T.brkDemoCheck(null) !== null || T.BRK_DEMO_BAR.n !== 30 || T.BRK_DEMO_BAR.miss !== 10 || T.BRK_DEMO_BAR.gap !== 0.15) throw new Error('the rule is fixed: 30 bets, 10 skipped orders, 15 points');
    const rb = fs.readFileSync('scripts/robot.mjs', 'utf8'), app = fs.readFileSync('index.html', 'utf8');
    if (!rb.includes('L.brkNow.demo.check = TOOLS.brkDemoCheck(C)') || !rb.includes('D.goneCheck = TOOLS.brkDemoAdd(D.goneCheck, TOOLS.brkDemoRow(b))')) throw new Error('robot does not write the demo check or loses trimmed bets');
    if (!app.includes('function brkDemoCheckHTML(K)') || !app.includes('brkDemoCheckHTML(D.check)') || !app.includes('paper vs demo')) throw new Error('app does not show the demo check'); }); }
{ const fs = await import('node:fs'), cr = await import('node:crypto'); // v13.08: the key readers are RUN here (v13.06 broke the robot's one with a comment that swallowed a line; node --check could not see it)
  t('Key readers really read a key (robot + connection check)', () => {
    const { privateKey } = cr.generateKeyPairSync('rsa', { modulusLength: 2048 }), k = privateKey.export({ type: 'pkcs1', format: 'pem' });
    for (const [file, name] of [['scripts/robot.mjs', 'pemFix'], ['scripts/connect.mjs', 'pem']]) { const src = fs.readFileSync(file, 'utf8'), i = src.indexOf('const ' + name + ' = s =>'), j = src.indexOf('return t; };', i); if (i < 0 || j < 0) throw new Error(file + ': key reader not found');
      const f = new Function('crypto', src.slice(i, j + 12) + '; return ' + name + ';')(cr);
      for (const [what, v] of [['clean', k], ['key id in front', 'a140d512-0000-0000-0000-000000000000\n\n' + k.replace('-----BEGIN', '----BEGIN')], ['text behind', k + '\nhere is my key'], ['one line', k.replace(/\n/g, ' ')], ['escaped newlines', k.replace(/\n/g, '\\n')]]) {
        let out; try { out = f(v); cr.createPrivateKey(out); } catch (e) { throw new Error(file + ' cannot read a key (' + what + '): ' + e.message); }
        const sig = cr.sign('sha256', Buffer.from('x'), { key: out, padding: cr.constants.RSA_PKCS1_PSS_PADDING, saltLength: cr.constants.RSA_PSS_SALTLEN_DIGEST }); if (!cr.verify('sha256', Buffer.from('x'), { key: cr.createPublicKey(privateKey), padding: cr.constants.RSA_PKCS1_PSS_PADDING, saltLength: cr.constants.RSA_PSS_SALTLEN_DIGEST }, sig)) throw new Error(file + ': signature wrong (' + what + ')'); } } }); }
{ const DM = await import('./combo15_demo.mjs'), cr = await import('node:crypto'); // v13.09: demo quote requests for the combo tickets
  t('Combo demo quotes: request body, signed text, best price, key reader', () => {
    const t1 = { legs: [['KXBTC15M', 'yes', 0.8], ['KXETH15M', 'no', 0.7]] }, b = DM.comboBody(t1, { KXBTC15M: 'A-1', KXETH15M: 'B-1' }, { KXBTC15M: 'A', KXETH15M: 'B' });
    if (JSON.stringify(b) !== '{"selected_markets":[{"market_ticker":"A-1","event_ticker":"A","side":"yes"},{"market_ticker":"B-1","event_ticker":"B","side":"no"}],"with_market_payload":true}') throw new Error('body ' + JSON.stringify(b));
    if (DM.signText('1', 'GET', '/trade-api/v2/communications/quotes?rfq_id=x&limit=2') !== '1GET/trade-api/v2/communications/quotes') throw new Error('the query string must not be signed');
    // buying the combo = taking a maker's NO bid: price = 1 - no_bid; the cheapest wins; a declined side ("0") is ignored
    if (DM.bestBuy([{ no_bid: '0.6000' }, { no_bid: '0.7000' }, { no_bid: '0' }]) !== 0.3 || DM.bestBuy([]) !== null || DM.bestBuy([{ no_bid: '0' }]) !== null) throw new Error('best price');
    // v13.10 taking a quote: highest NO bid among open quotes; the bet is graded ONLY from the fill record
    const pq = DM.pickQuote([{ id: 'a', no_bid: '0.5500', status: 'open' }, { id: 'b', no_bid: '0.6000', status: 'open' }, { id: 'c', no_bid: '0.9000', status: 'cancelled' }, { id: 'd', no_bid: '0', status: 'open' }]); if (!pq || pq.id !== 'b' || DM.pickQuote([{ id: 'd', no_bid: '0', status: 'open' }]) !== null) throw new Error('pick quote');
    const fy = DM.sumFills([{ side: 'yes', action: 'buy', count_fp: '2.22', yes_price_dollars: '0.4500', no_price_dollars: '0.5500', fee_cost: '0.0400' }]); if (fy.side !== 'yes' || fy.n !== 2.22 || fy.price !== 0.45 || fy.fee !== 0.04) throw new Error('fills ' + JSON.stringify(fy));
    if (DM.betPnl(fy, true) !== +(2.22 - 2.22 * 0.45 - 0.04).toFixed(2) || DM.betPnl(fy, false) !== +(-2.22 * 0.45 - 0.04).toFixed(2)) throw new Error('bet result (holding YES)');
    const fn = DM.sumFills([{ side: 'no', action: 'buy', count_fp: '2', yes_price_dollars: '0.4500', no_price_dollars: '0.5500', fee_cost: '0' }]); if (fn.side !== 'no' || DM.betPnl(fn, true) !== -1.1 || DM.betPnl(fn, false) !== 0.9) throw new Error('if the record says we hold NO, the grade follows the record');
    if (DM.sumFills([]).n !== 0 || DM.betPnl(DM.sumFills([]), true) !== 0) throw new Error('no fill = no result');
    const { privateKey } = cr.generateKeyPairSync('rsa', { modulusLength: 2048 }), k = privateKey.export({ type: 'pkcs1', format: 'pem' }); cr.createPrivateKey(DM.pem('some-id\n' + k.replace(/\n/g, ' ') + ' thanks'));
    const save = [process.env.KALSHI_DEMO_KEY_ID, process.env.KALSHI_DEMO_PRIVATE_KEY]; delete process.env.KALSHI_DEMO_KEY_ID; delete process.env.KALSHI_DEMO_PRIVATE_KEY; const none = DM.haveKeys(); if (save[0]) process.env.KALSHI_DEMO_KEY_ID = save[0]; if (save[1]) process.env.KALSHI_DEMO_PRIVATE_KEY = save[1]; if (none) throw new Error('no keys = do nothing'); }); }
{ const fs = await import('node:fs'), A = await import('./demo_audit_lib.mjs'), T = await import('./tools.mjs'); // v13.16: demo books vs Kalshi's own records
  t('Demo audit: Kalshi\'s own fills + settlements decide; hidden orders, wrong prices and missing bets are named', () => {
    const S = 1000, bet = (tk, o) => ({ rule: 'BRK', ticker: tk, side: 'yes', price: 0.6, t: 2000, demo: { id: 'o-' + tk, n: 10 }, demoFill: { filled: 10, pnl: 3.83 }, won: true, pnl: 1, ...o });
    const fill = (tk, o) => ({ order_id: 'o-' + tk, ticker: tk, outcome_side: 'yes', count_fp: '10.00', yes_price_dollars: '0.6000', no_price_dollars: '0.4000', fee_cost: '0.1700', created_time: new Date(3000).toISOString(), ...o }), set = (tk, rev) => ({ ticker: tk, market_result: rev > 0 ? 'yes' : 'no', revenue_dollars: rev.toFixed(4), settled_time: new Date(9000).toISOString() });
    if (A.fillRow({ side: 'yes', action: 'sell', count_fp: '2', yes_price_dollars: '0.31', no_price_dollars: '0.69', ticker: 'X' }).side !== 'no' || A.fillRow({ side: 'no', action: 'buy', count_fp: '2', yes_price_dollars: '0.31', no_price_dollars: '0.69', ticker: 'X' }).px !== 0.69 || A.fillRow({ outcome_side: 'no', side: 'yes', count_fp: '2', yes_price_dollars: '0.31', no_price_dollars: '0.69', ticker: 'X' }).side !== 'no' || A.fillRow({ count_fp: '0', ticker: 'X' }) !== null) throw new Error('fill side');
    if (A.settleRow({ ticker: 'X', revenue: 250 }).rev !== 2.5 || A.settleRow({ ticker: 'X', revenue: 250, revenue_dollars: '2.5600' }).rev !== 2.56) throw new Error('settlement money');
    const bets = [bet('A'), bet('B', { won: false, demoFill: { filled: 10, pnl: -6.17 } }), bet('R', { demo: { n: 4, status: 'demo order refused (400)' }, demoFill: { filled: 0, pnl: 0 } }), bet('G', { demoFill: { filled: 10, pnl: 3.83 } }), bet('OPEN', { pnl: null, demoFill: undefined, won: undefined }), bet('P'), bet('OLD', { t: 5 }), { rule: 'MAX', ticker: 'M', t: 2000, demo: { id: 'm', n: 1 }, demoFill: { pnl: 9 } }];
    const brk = A.booksBrk(bets, S); if (Object.keys(brk).sort().join() !== 'A,B,G,OPEN,P,R' || brk.OPEN.done !== 0 || brk.R.ids.length !== 0) throw new Error('books ' + Object.keys(brk));
    const combo = A.booksCombo([{ w: 5000, tickets: [{ style: 'TOP5', demo: { market: 'C1', bet: { quote: 'q', pnl: -1, fill: { n: 2.13, price: 0.45 } } } }, { demo: { market: 'C2', bet: { err: 'not bet' } } }, { demo: { market: 'C3', bet: { quote: 'q' } } }] }]); if (Object.keys(combo).join() !== 'C1,C3' || combo.C3.done !== 0) throw new Error('combo books');
    const fills = [fill('A'), fill('B'), fill('R', { order_id: 'hidden', count_fp: '4.00', fee_cost: '0' }), fill('OPEN'), fill('P', { yes_price_dollars: '0.5500', no_price_dollars: '0.4500' }), fill('STRAY', { count_fp: '3.00', fee_cost: '0.05' }), fill('C1', { side: 'yes', action: 'buy', outcome_side: undefined, count_fp: '2.13', yes_price_dollars: '0.4500', fee_cost: '0.0370' }), fill('BEFORE', { created_time: new Date(500).toISOString() })];
    const sets = [set('A', 10), set('B', 0), set('R', 4), set('P', 10), set('STRAY', 0), set('C1', 0), set('BEFORE', 10)];
    // Kalshi's own total: A +3.83, B -6.17, R +1.60, P +4.33, STRAY -1.85, C1 -1.00 (rounded), OPEN stake 6.17 out
    const money = 100 + 3.83 - 6.17 + 1.6 + 4.33 - 1.85 - (2.13 * 0.45 + 0.037) - 6.17, a = A.audit({ fills, settlements: sets, balance: money, start: 100, since: S, brk, combo, now: 1e12 });
    if (a.fills !== 7 || a.settled !== 6 || a.open.n !== 1 || a.open.usd !== 6.17 || a.ownGap !== 0) throw new Error('money by Kalshi\'s lists ' + JSON.stringify([a.fills, a.settled, a.open, a.ownGap]));
    if (a.counts.match !== 3 || a.counts.differ !== 1 || a.counts.price !== 1 || a.diff.price !== 0.5 || a.counts.unknown !== 1 || a.counts.missing !== 1 || a.verdict !== 'differ') throw new Error('counts ' + JSON.stringify(a.counts));
    const row = k => a.rows.find(r => r.ticker === k); if (row('R').diff !== 1.6 || !/refused/.test(row('R').why) || row('P') || row('STRAY').cls !== 'other' || row('STRAY').diff !== -1.85 || row('G').diff !== -3.83 || !/not on Kalshi/.test(row('G').why)) throw new Error('rows ' + JSON.stringify(a.rows));
    if (a.diff.total !== +(1.6 + 0.5 - 1.85 - 3.83).toFixed(2) || a.kalshi.brk !== +(3.83 - 6.17 + 1.6 + 4.33).toFixed(2)) throw new Error('sums ' + JSON.stringify([a.diff, a.kalshi]));
    const clean = A.audit({ fills: [fill('A'), fill('B')], settlements: [set('A', 10), set('B', 0)], balance: 100 + 3.83 - 6.17 + 20, start: 100, since: S, brk: A.booksBrk([bets[0], bets[1]], S), combo: {} }); if (clean.verdict !== 'unlisted' || clean.ownGap !== 20 || clean.counts.match !== 2) throw new Error('a top-up is not a bet ' + JSON.stringify(clean));
    if (A.audit({ fills: [], settlements: [], balance: 100, start: 100, since: S }).verdict !== 'empty') throw new Error('empty');
    const po = A.audit({ fills: [fill('P', { yes_price_dollars: '0.5500' })], settlements: [set('P', 10)], balance: 104.33, start: 100, since: S, brk: A.booksBrk([bet('P')], S), combo: {} }); if (po.verdict !== 'price' || po.counts.price !== 1 || po.rows.length !== 0 || po.diff.total !== 0.5) throw new Error('a cheaper fill alone is not an error ' + JSON.stringify(po));
    const mem = A.remember({ brk: { GONE: { pnl: 2, done: 1, t: 1500 }, EARLY: { pnl: 2, done: 1, t: 5 }, HALF: { pnl: 0, done: 0, t: 1500 } } }, brk, combo, S); if (!mem.brk.GONE || mem.brk.EARLY || mem.brk.HALF || !mem.brk.A || !mem.combo.C1) throw new Error('trimmed bets must be remembered');
    // books box: an order sent after the balance read is not counted as a gap
    const B0 = T.demoBooks({ start: 100, bal: 85.6, pnl: -10, kalshiBalance: 90 }, null), B1 = T.demoBooks({ start: 100, bal: 85.6, pnl: -10, kalshiBalance: 90 }, null, 4.4); if (B0.gap !== 4.4 || B1.gap !== 0 || B1.brkOpen !== 0) throw new Error('late order ' + JSON.stringify([B0, B1]));
    const rb = fs.readFileSync(new URL('./robot.mjs', import.meta.url), 'utf8'), sv = fs.readFileSync(new URL('../server/run.mjs', import.meta.url), 'utf8'), au = fs.readFileSync(new URL('./demo_audit.mjs', import.meta.url), 'utf8'), dm = fs.readFileSync(new URL('./combo15_demo.mjs', import.meta.url), 'utf8'), app = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    if (!rb.includes('|| null, late);')) throw new Error('robot does not pass the late order to the books');
    if (!sv.includes("run('scripts/demo_audit.mjs')") || (sv.match(/'data\/demo_audit\.json'/g) || []).length < 2) throw new Error('server does not run or save the audit');
    if (/demoReq\(|req\('(POST|PUT|DELETE)'|method: 'P/.test(au) || !au.includes("demoGet('/portfolio/balance')") || !dm.includes("export async function demoGet(path) { try { return await req('GET', path); }")) throw new Error('the audit must only READ the demo account');
    if (!app.includes('function demoAuditHTML(A)') || !app.includes("DAUDIT = await getJSON('data/demo_audit.json") || !app.includes('return demoAuditHTML(DAUDIT)') || !app.includes('Bet-by-bet check with Kalshi') || !app.includes('C.price')) throw new Error('app does not show the audit'); }); }
{ const fs = await import('node:fs'), A = await import('./demo_audit_lib.mjs'), T = await import('./tools.mjs'); // v13.20: Kalshi's own numbers into the demo books
  t('Demo books take Kalshi\'s own numbers: real price + fee, lost orders taken in, nothing guessed, wired', () => {
    const S = 1000, bet = (tk, o) => ({ rule: 'BRK', ticker: tk, side: 'yes', price: 0.6, t: 2000, demo: { id: 'o-' + tk.replace('KXBTC15M-', ''), n: 10 }, demoFill: { status: 'full fill 10/10 (executed, order lookup)', filled: 10, pnl: 3.83 }, won: true, pnl: 1, ...o });
    const fill = (tk, o) => ({ order_id: 'o-' + tk, ticker: 'KXBTC15M-' + tk, outcome_side: 'yes', count_fp: '10.00', yes_price_dollars: '0.6000', no_price_dollars: '0.4000', fee_cost: '0.1700', created_time: new Date(3000).toISOString(), ...o }), set = (tk, rev) => ({ ticker: 'KXBTC15M-' + tk, market_result: rev > 0 ? 'yes' : 'no', revenue_dollars: rev.toFixed(4), settled_time: new Date(9000).toISOString() });
    const K = k => 'KXBTC15M-' + k, mkBets = () => [bet(K('A')), bet(K('P')), bet(K('DBL'), { demo: { id: 'o-DBL', n: 4 }, demoFill: { status: 'full fill 4/4', filled: 4, pnl: 1.53 } }), bet(K('REF'), { demo: { n: 4, status: 'demo order refused (400)' }, demoFill: { status: 'not executed: demo order refused (400)', filled: 0, pnl: 0 } }), bet(K('SIDE')), bet(K('OPEN'), { pnl: null, demoFill: undefined, won: undefined }), bet(K('BOTH')), { rule: 'MAX', ticker: K('MAX'), t: 2000, demo: { id: 'm', n: 1 }, demoFill: { pnl: 9, filled: 1 }, pnl: 1 }];
    const fills = [fill('A'), fill('P', { yes_price_dollars: '0.5500', no_price_dollars: '0.4500', fee_cost: '0' }), fill('DBL', { count_fp: '4.00', fee_cost: '0.07' }), fill('DBL', { order_id: 'second', count_fp: '6.00', fee_cost: '0.11' }), fill('REF', { order_id: 'hidden', count_fp: '4.00', fee_cost: '0.07' }), fill('SIDE', { outcome_side: 'no' }), fill('OPEN'), fill('BOTH'), fill('BOTH', { order_id: 'x2', outcome_side: 'no', count_fp: '3.00' }), fill('STRAY', { order_id: 'lost', outcome_side: 'no', count_fp: '7.00', yes_price_dollars: '0.4300', no_price_dollars: '0.5700', fee_cost: '0' }), { ...fill('C1'), ticker: 'KXMVE-C1', count_fp: '2.00' }];
    const sets = [set('A', 10), set('P', 10), set('DBL', 10), set('REF', 4), set('SIDE', 0), set('BOTH', 10), set('STRAY', 7), { ...set('C1', 0), ticker: 'KXMVE-C1' }];
    const run = (bets, D) => A.audit({ fills, settlements: sets, balance: 100, start: 100, since: S, brk: A.booksAdopt(A.booksBrk(bets, S), D.adopt), combo: {}, now: 1e12 });
    const bets = mkBets(), D = { start: 100, since: S }, a0 = run(bets, D), mk = a0.mk;
    if (Object.keys(mk).sort().join() !== [K('A'), K('BOTH'), K('DBL'), K('P'), K('REF'), K('SIDE'), K('STRAY')].join() || mk[K('P')].k !== 4.5 || mk[K('DBL')].n !== 10 || mk[K('DBL')].orders.length !== 2 || !mk[K('BOTH')].both || mk[K('STRAY')].cls !== 'other' || mk[K('STRAY')].k !== 3.01) throw new Error('market list ' + JSON.stringify(mk));
    if (a0.fixed.n !== 0 || a0.counts.price !== 1 || a0.counts.unknown !== 2) throw new Error('before ' + JSON.stringify([a0.fixed, a0.counts]));
    const bal0 = T.brkDemoBal(bets, D), x = T.demoTrue(bets, mk, D), g = k => bets.find(b => b.ticker === K(k));
    if (x.fixed !== 3 || x.adopted !== 3) throw new Error('what it did ' + JSON.stringify(x));
    if (g('A').demoFill.k || g('A').demoFill.pnl !== 3.83) throw new Error('a bet that already agrees stays as it is');
    if (g('P').demoFill.pnl !== 4.5 || g('P').demoFill.shown !== 3.83 || g('P').demoFill.adopted || g('P').demoFill.fee !== 0) throw new Error('real price + fee ' + JSON.stringify(g('P').demoFill));
    if (g('DBL').demoFill.pnl !== 3.82 || g('DBL').demoFill.filled !== 10 || g('DBL').demoFill.adopted !== 1 || g('DBL').demoFill.shown !== 1.53) throw new Error('second order ' + JSON.stringify(g('DBL').demoFill));
    if (g('REF').demoFill.pnl !== 1.53 || g('REF').demo.id !== 'hidden' || !/^full fill 4\/4/.test(g('REF').demoFill.status) || T.brkDemoRow(g('REF')).cat !== 'full') throw new Error('an order the books called refused ' + JSON.stringify(g('REF')));
    if (g('SIDE').demoFill.k || g('BOTH').demoFill.k || g('OPEN').demoFill || bets[7].demoFill.k) throw new Error('other side / both sides / not graded / other streams are left alone');
    if (!D.adopt[K('STRAY')] || D.adopt[K('STRAY')].pnl !== 3.01 || D.adoptPnl !== 3.01 || D.adopt['KXMVE-C1']) throw new Error('a Bitcoin market with no bet goes to the adopt list ' + JSON.stringify(D));
    if (+(T.brkDemoBal(bets, D) - bal0).toFixed(2) !== +(0.67 + 2.29 + 1.53 + 3.01).toFixed(2) || x.usd !== +(0.67 + 2.29 + 1.53 + 3.01).toFixed(2)) throw new Error('bankroll moves by exactly the corrections ' + (T.brkDemoBal(bets, D) - bal0));
    const again = T.demoTrue(bets, mk, D); if (again.fixed || again.adopted || again.usd) throw new Error('a second pass changes nothing');
    const a1 = run(bets, D); if (a1.counts.price !== 0 || a1.counts.unknown !== 1 || a1.fixed.n !== 4 || a1.fixed.adopted !== 3 || a1.fixed.usd !== 7.5 || a1.fixed.adoptedUsd !== 6.83 || a1.rows.some(r => [K('P'), K('DBL'), K('REF'), K('STRAY')].includes(r.ticker)) || a1.diff.price !== 0) throw new Error('after: the audit agrees ' + JSON.stringify([a1.counts, a1.fixed, a1.rows]));
    if (T.demoTrue(bets, null, D).fixed !== 0 || T.demoTrue(bets, mk, {}).fixed !== 0 || T.demoTrue(mkBets(), { [K('P')]: { cls: 'brk', side: 'yes', n: 10, k: NaN } }, { start: 1, since: S }).fixed !== 0) throw new Error('no file / no test / bad number = nothing');
    const rb = fs.readFileSync(new URL('./robot.mjs', import.meta.url), 'utf8'), au = fs.readFileSync(new URL('./demo_audit.mjs', import.meta.url), 'utf8'), app = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    if (!/TOOLS\.demoTrue\(LB\.open\.concat\(LB\.closed\), DA\.mk, D\)/.test(rb) || rb.indexOf('TOOLS.demoTrue(') > rb.indexOf('LB.closed = LB.closed.slice(-600)') || !rb.includes('+ (D.gonePnl || 0) + (D.adoptPnl || 0)).toFixed(2), last:')) throw new Error('robot does not take Kalshi\'s numbers before trimming');
    if (!au.includes('booksAdopt(mem.brk, D.adopt)') || !app.includes('A.fixed.adoptedUsd') || !app.includes("now carry Kalshi's real price and fee")) throw new Error('audit / app not in step'); }); }
{ const fs = await import('node:fs'), L = await import('./injury_log_lib.mjs'); // v13.19: injury tag log (saved before tip-off, graded from the box score, counting only)
  t('Injury tag log: tags saved only when they change, graded from the box score, regulars only, wired', () => {
    const summ = { injuries: [{ team: { abbreviation: 'AAA' }, injuries: [{ status: 'Day-To-Day', date: '2026-12-20T10:00Z', athlete: { id: '1', displayName: 'Al One' }, details: { fantasyStatus: { abbreviation: 'GTD' }, type: 'Ankle', side: 'Left', detail: 'Sprain' } }, { status: 'Out', athlete: { id: '2', displayName: 'Bo Two Jr.' }, details: {} }, { status: 'Out', athlete: { id: '3', displayName: 'Cy Gone' }, details: {} }] }] };
    const l1 = L.readList(summ); if (l1.length !== 3 || l1[0].tag !== 'Day-To-Day' || l1[0].why !== 'Left Ankle Sprain' || l1[0].since !== '2026-12-20' || l1[0].tm !== 'AAA') throw new Error('list ' + JSON.stringify(l1));
    const meta = { name: 'AAA @ BBB', start: '2026-12-22T00:00Z', teams: ['AAA', 'BBB'] }; let g = L.mergeGame(null, l1, '2026-12-21T15:00:00.000Z', meta); g = L.mergeGame(g, l1, '2026-12-21T19:00:00.000Z', meta);
    if (g.reads !== 2 || g.players['1'].tags.length !== 1) throw new Error('an unchanged tag must not be written twice');
    g = L.mergeGame(g, [{ id: '1', n: 'Al One', tm: 'AAA', tag: 'Out', fs: 'OUT', why: '', since: '' }, { id: '3', n: 'Cy Gone', tm: 'AAA', tag: 'Out', fs: '', why: '', since: '' }], '2026-12-21T23:00:00.000Z', meta);
    if (g.players['1'].tags.length !== 2 || g.players['1'].tags[1][1] !== 'Out' || g.players['2'].tags[1][1] !== 'Off list' || g.players['1'].why !== 'Left Ankle Sprain' || g.last !== '2026-12-21T23:00:00.000Z') throw new Error('merge ' + JSON.stringify(g.players));
    const rows = [], mk = (p, d, min, pts, gid, tm) => rows.push({ g: gid || 'g' + d, d, p, tm: tm || 'AAA', min, pts, reb: 2, ast: 2 });
    for (let i = 10; i <= 19; i++) { mk('Al One', '2026-12-' + i, 30, 16); mk('Bo Two', '2026-12-' + i, 20, 6); mk('Dee Four', '2026-12-' + i, 32, 20); mk('Ed Five', '2026-12-' + i, 8, 2); }
    for (let i = 10; i <= 12; i++) mk('Cy Gone', '2026-10-' + i, 30, 16); // long out: not a regular any more
    mk('Bo Two', '2026-12-21', 10, 1, 'G1'); mk('Dee Four', '2026-12-21', 32, 20, 'G1'); mk('Zed Opp', '2026-12-21', 30, 10, 'G1', 'BBB');
    const idx = { byP: new Map(), byG: new Map() }; for (const r of rows) { const k = L.norm(r.p); if (!idx.byP.has(k)) idx.byP.set(k, []); idx.byP.get(k).push(r); if (!idx.byG.has(r.g)) idx.byG.set(r.g, []); idx.byG.get(r.g).push(r); }
    const gr = L.gradeGame('G1', g, '2026-12-21', idx), by = Object.fromEntries(gr.rows.map(r => [r.p, r]));
    if (by['Al One'].tag !== 'Out' || by['Al One'].first !== 'Day-To-Day' || by['Al One'].played !== 0 || by['Al One'].reg !== 1 || by['Al One'].hrs !== 1) throw new Error('graded out ' + JSON.stringify(by['Al One']));
    if (by['Bo Two Jr.'].tag !== 'Off list' || by['Bo Two Jr.'].played !== 1 || by['Bo Two Jr.'].min !== 10 || by['Bo Two Jr.'].uMin !== 20 || by['Bo Two Jr.'].pra !== 5 || by['Bo Two Jr.'].uPra !== 10) throw new Error('name with Jr. must match the box score ' + JSON.stringify(by['Bo Two Jr.']));
    if (by['Cy Gone'].reg !== 0) throw new Error('a player out for weeks is not a regular');
    if (gr.base.n !== 1 || gr.base.played !== 1 || gr.base.min !== 32) throw new Error('comparison group = regulars never on the list (not the 8-minute man, not the other team without history) ' + JSON.stringify(gr.base));
    if (!L.gradeGame('NOPE', g, '2026-12-21', idx).void) throw new Error('a game without a box score is void, never graded as "did not play"');
    const S = L.summarize([{ date: '2026-12-21', graded: 'x', rows: gr.rows, base: gr.base }, { date: '2026-12-22', games: {} }], null, 'now'), tg = Object.fromEntries(S.tags.map(x => [x.tag, x]));
    if (S.days !== 1 || S.cases !== 3 || S.regulars !== 2 || tg.Out.n !== 1 || tg.Out.playedPct !== 0 || tg['Off list'].minPct !== 50 || tg['Off list'].praPct !== 50 || tg.Out.ready || S.base.playedPct !== 100 || S.moves.length !== 2) throw new Error('summary ' + JSON.stringify(S));
    if (L.READY.days !== 30 || L.READY.n !== 100) throw new Error('the bar was fixed before any data: do not change it');
    const sc = fs.readFileSync(new URL('./injury_log.mjs', import.meta.url), 'utf8'), wf = fs.readFileSync(new URL('../.github/workflows/sports.yml', import.meta.url), 'utf8'), app = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    if (!wf.includes('node scripts/injury_log.mjs') || !sc.includes("c.status.type.state !== 'pre' || Date.parse(ev.date) <= now") || !sc.includes('if (day.graded) continue;')) throw new Error('not wired, or a started game could be overwritten');
    if (/prob\.json|NBA\.json|kalshi_combo/.test(sc)) throw new Error('the log must not touch the board, the model or the combos');
    if (!app.includes('function injTagsHTML(J)') || !app.includes("INJ = await getJSON('data/sports/injury_log.json") || !app.includes('<div id="nbaInj"></div>') || !app.includes('Injury tags · what happened next')) throw new Error('app does not show the log');
    const j = JSON.parse(fs.readFileSync('data/sports/injury_log.json', 'utf8')); if (!j.need || j.need.days !== 30 || !Array.isArray(j.tags) || !j.base || !/no pick or rule uses this yet/.test(j.note)) throw new Error('file shape'); }); }
// v13.22: a demo order that went out is saved to GitHub at once (scripts/demo_save.mjs + server loop)
{ const DS = await import('./demo_save.mjs');
  t('Demo order save: a new order saves at once, grading or trimming a bet does not, wired into the server', () => {
    const bet = (id, tt, extra) => ({ k: 'BRK:' + id, t: tt, demo: id ? { id, n: 3 } : { status: 'not sent', n: 0 }, ...(extra || {}) });
    const L = (open, closed) => ({ kalshi: { lab: { open, closed } } });
    if (DS.demoPrint(null) !== '' || DS.demoPrint({}) !== '' || DS.demoPrint(L([], [])) !== '' || DS.demoPrint(L([bet('', 5)], [])) !== '') throw new Error('no order = empty print');
    const a = L([], [bet('o1', 10), bet('o2', 20)]), pa = DS.demoPrint(a); if (pa !== 'o2') throw new Error('newest order id expected');
    if (DS.demoOrderNew(pa, a)) throw new Error('nothing new: no save');
    if (!DS.demoOrderNew(pa, L([bet('o3', 30)], a.kalshi.lab.closed))) throw new Error('a new order must save at once');
    if (DS.demoOrderNew(pa, L([bet('', 30)], a.kalshi.lab.closed))) throw new Error('a bet without a demo order must not save');
    if (DS.demoOrderNew('o3', L([], [bet('o1', 10), bet('o2', 20), bet('o3', 30, { won: true, pnl: 1 })]))) throw new Error('grading a bet must not save again');
    if (DS.demoOrderNew('o3', L([], [bet('o2', 20), bet('o3', 30)]))) throw new Error('trimming old bets must not save');
    if (DS.demoOrderNew('o3', L([], []))) throw new Error('an emptied list must not save');
    if (!DS.demoOrderNew('', L([bet('o1', 10)], []))) throw new Error('first order ever must save');
    const srv = fs.readFileSync('server/run.mjs', 'utf8'), iRobot = srv.indexOf("await run('scripts/robot.mjs')"), iSave = srv.indexOf("demoOrderNew(demoBefore, L)"), iLab = srv.indexOf("await run('scripts/lab.mjs')");
    if (!(iRobot > 0 && iSave > iRobot && iLab > iSave) || !srv.includes("demoBefore = demoPrint(L0)") || !srv.includes("await push('demo order')") || !srv.includes('20e3 - (Date.now() - earlySave)')) throw new Error('server must save right after the robot run, before the slower steps, and keep 20 s between two saves'); }); }
// v13.25 REST ON PLAYER LINES (research/kalshi_rest_props): fill rules, groups, bar, wiring.
{ const Rp = await import('./rest_props_lib.mjs');
  t('rest on player lines: sure fills only, both sides, fee on the control, bar, wired', () => {
    const base = { a0: 0.40, b0: 0.38, hiP: null, hiB: null, loP: null, loA: null, vol: 10, val: 0, d: '2026-11-01' }, O = r => Rp.ordersOf({ ...base, ...r });
    let [n, y] = O({}); if (n.s || y.s || n.e || y.e) throw new Error('no trade and no move must not fill');
    if (Math.abs(n.p - 0.60) > 1e-9 || Math.abs(y.p - 0.38) > 1e-9) throw new Error('NO waits at 1 - ask, YES at the bid');
    [n, y] = O({ hiP: 0.40 }); if (n.s || !n.e) throw new Error('a trade AT our price is an easy fill only');
    [n, y] = O({ hiP: 0.41 }); if (!n.s) throw new Error('a trade past our price fills NO'); if (y.s) throw new Error('an up move must not fill YES');
    [n, y] = O({ hiB: 0.40 }); if (!n.s) throw new Error('the YES bid reaching our level fills NO');
    [n, y] = O({ loA: 0.38 }); if (!y.s || n.s) throw new Error('the YES ask reaching the bid fills YES only');
    [n, y] = O({ loP: 0.38 }); if (y.s || !y.e) throw new Error('a trade AT the bid is an easy fill only');
    [n, y] = O({ loP: 0.37, val: 1 }); if (!y.s || Math.abs(y.pnl - 0.62) > 1e-9 || Math.abs(n.pnl + 0.60) > 1e-9) throw new Error('result per contract wrong');
    if (Math.abs(y.tk - (1 - 0.40 - Rp.fee(0.40))) > 1e-9 || Rp.fee(0.40) !== 0.02 || Rp.fee(0.5) !== 0.02 || Rp.fee(0.95) !== 0.01) throw new Error('paying the ask must include the fee, rounded up');
    [n, y] = O({ val: 0.3 }); if (Math.abs(n.pnl - 0.10) > 1e-9 || Math.abs(y.pnl + 0.08) > 1e-9) throw new Error('a fair-price settlement pays that price');
    if (Rp.usable({ ...base, a0: 0.50, b0: 0.38 }) || Rp.usable({ ...base, b0: 0 }) || Rp.usable({ ...base, a0: 1 }) || Rp.usable({ ...base, val: null }) || !Rp.usable(base)) throw new Error('usable lines: two-sided, gap at most 5c, settled');
    if (Rp.bandOf(0.05) !== '1-10c' || Rp.bandOf(0.10) !== '10-25c' || Rp.bandOf(0.899) !== '75-90c' || Rp.bandOf(0.99) !== '90-99c' || Rp.bandOf(0.995) !== null) throw new Error('price groups');
    const good = { n: 600, ev: 0.012, up: 5, t: 3.1, easy: { ev: 0.01 } };
    if (Rp.judge(good) !== 'LEAD' || Rp.judge({ ...good, n: 400 }) !== 'too few' || Rp.judge({ ...good, t: 2.9 }) !== 'no' || Rp.judge({ ...good, up: 4 }) !== 'no' || Rp.judge({ ...good, ev: 0.009 }) !== 'no' || Rp.judge({ ...good, easy: { ev: -0.001 } }) !== 'no') throw new Error('the bar must need all of: fills, size, periods, luck check, easy fills');
    const rows = []; for (let i = 0; i < 60; i++) rows.push({ ...base, d: '2026-11-' + String(1 + i % 12).padStart(2, '0'), hiP: i % 2 ? 0.45 : null, val: i % 2 ? 1 : 0 });
    const R = Rp.restCells(rows), cn = R.cells.find(c => c.side === 'no' && c.band === '50-75c'), an = R.cells.find(c => c.side === 'no' && c.band === 'all');
    if (R.days !== 12 || R.lines !== 60 || cn.orders !== 60 || cn.n !== 30 || Math.abs(cn.ev + 0.60) > 1e-9 || Math.abs(cn.missed - 0.40) > 1e-9 || cn.status !== 'too few' || an.status !== 'sum' || R.leads.length || !/No price group passed/.test(R.verdict)) throw new Error('cells: filled orders lose, missed ones would have won, no lead');
    const J = JSON.parse(fs.readFileSync('data/sports/rest_props_test.json', 'utf8')); if (!(J.days >= 40) || !(J.lines > 50000) || J.cells.length !== 14 || !J.verdict || !J.rule || J.rule.bar.t !== 3 || J.rule.leadHours !== 6) throw new Error('rest_props_test.json shape');
    for (const c of J.cells) if (c.status === 'LEAD' && Rp.judge(c) !== 'LEAD') throw new Error('a LEAD in the file must pass the bar'); if (J.leads.length !== J.cells.filter(c => c.status === 'LEAD').length) throw new Error('leads list out of step');
    const wf = fs.readFileSync('.github/workflows/learn.yml', 'utf8'), app = fs.readFileSync('index.html', 'utf8'), fe = fs.readFileSync('research/kalshi_rest_props/fetch.mjs', 'utf8');
    if (!wf.includes('node research/kalshi_rest_props/fetch.mjs') || !wf.includes('node research/kalshi_rest_props/test.mjs')) throw new Error('not in the nightly run');
    if (!app.includes('function restPropsHTML(R)') || !app.includes("try { return restPropsHTML(RPT); } catch (e) { return ''; }") || !app.includes("RPT = await getJSON('data/sports/rest_props_test.json")) throw new Error('app box not wired');
    if (!fe.includes("'data', 'sports', 'rest_props_days'") || !fe.includes('36 * 3600e3') || /method:|POST|Authorization|KALSHI_/.test(fe)) throw new Error('fetch: day files under data/, unfinished days left out, public reads only'); }); }
// v13.26 OUR CALL on the 15-minute board (scripts/brk_call.mjs -> board.brk -> live15.js callBox) + the candle-confluence model test.
{ const Bc = await import('./brk_call.mjs');
  t('our call: this round only, call / skip / looking / wait, honest record, wired to the board', () => {
    const R0 = 1798233300000, iso = ms => new Date(ms).toISOString(), bet = (t, side, price, won, grade = 'A') => ({ rule: 'BRK', grade, side, price, t, minute: 2, close: iso(Math.floor(t / 900e3) * 900e3 + 900e3), why: 'BRK: ' + (side === 'yes' ? 'UP' : 'DOWN') + ' | supply $49,145-$49,322 broken | 3/4: +pressure +continuation -trend +line | NY | minute 2', checks: { pressure: true, continuation: true, trend: false, line: true }, ...(won == null ? {} : { pnl: won ? 1 : -1, won, result: (side === 'yes') === won ? 'yes' : 'no' }) });
    const old = [bet(R0 - 3 * 900e3, 'yes', 0.60, true), bet(R0 - 2 * 900e3, 'no', 0.70, false, 'B'), bet(R0 - 900e3, 'yes', 0.50, true)];
    const L = { kalshi: { lab: { open: [bet(R0 + 150e3, 'yes', 0.65, null)], closed: old.concat([{ rule: 'KT', side: 'yes', price: 0.5, t: R0 - 900e3, pnl: 1, won: true, result: 'yes' }]) } }, brkLog: [], brkNow: { settledBets: 900, won: 600, since: R0 - 86400e3 * 10, demo: { pnl: -5.5, check: { n: 40, won: 22, result: 'losing' } } } };
    let c = Bc.brkCall(L, R0 + 200e3); if (c.state !== 'call' || c.side !== 'up' || c.grade !== 'A' || c.price !== 0.65 || !c.zone || c.zone.kind !== 'supply' || c.checks.trend !== false || c.close !== R0 / 1000 + 900) throw new Error('a bet of this round is the call');
    if (c.rec.n !== 900 || c.rec.won !== 600 || c.rec.file.n !== 3 || c.rec.file.won !== 2 || c.rec.last.length !== 3 || c.rec.grades.A.n !== 2 || c.rec.demo.n !== 40) throw new Error('record: the robot count + the bets on file, BRK only');
    const per = ((1 - 0.60 - Bc.fee1(0.60)) + (0 - 0.70 - Bc.fee1(0.70)) + (1 - 0.50 - Bc.fee1(0.50))) / 3; if (Math.abs(c.rec.file.per - per) > 1e-4 || Math.abs(c.rec.file.need - (0.6 + 0.7 + 0.5 + Bc.fee1(0.6) + Bc.fee1(0.7) + Bc.fee1(0.5)) / 3) > 1e-4) throw new Error('per contract result must include price and fee');
    if (Bc.brkCall(L, R0 + 60e3).state !== 'wait') throw new Error('before minute 2 (and before the bet) = waiting');
    if (Bc.brkCall(L, R0 + 900e3 + 60e3).state !== 'wait' || Bc.brkCall(L, R0 + 900e3 + 300e3).side) throw new Error('a call of the round before must not show in the next round');
    const Ls = { ...L, kalshi: { lab: { open: [], closed: old } }, brkLog: [{ t: R0 + 600e3, bet: null, skip: 'coin flip (2/4)', why: 'BRK: DOWN | no zone break | 2/4: +pressure -continuation -trend +line | NY | minute 10' }] };
    c = Bc.brkCall(Ls, R0 + 660e3); if (c.state !== 'skip' || c.lean !== 'down' || c.ok !== 2 || c.side) throw new Error('a skipped round says NO CALL with the lean');
    const Lk = { ...L, kalshi: { lab: { open: [], closed: old } }, brkNow: { ...L.brkNow, last: { t: R0 + 240e3, minute: 4, why: 'BRK: UP | no zone break | 2/4: +pressure +continuation -trend -line | NY | minute 4' } } };
    c = Bc.brkCall(Lk, R0 + 250e3); if (c.state !== 'looking' || c.lean !== 'up' || c.ok !== 2) throw new Error('minutes 2-10 without a call = looking, with the lean');
    if (Bc.brkCall({ ...Lk, brkNow: { ...Lk.brkNow, last: { ...Lk.brkNow.last, t: R0 - 1000 } } }, R0 + 250e3).lean) throw new Error('a lean of the round before must not show');
    if (Bc.brkCall(Lk, R0 + 700e3).state !== 'skip') throw new Error('after minute 10 without a call = no call');
    if (Bc.brkCall({}, R0).state !== 'wait' || Bc.brkCall({}, R0).rec.n !== 0) throw new Error('an empty robot file must not throw');
    const js = fs.readFileSync('live15.js', 'utf8'), mod = { exports: {} }; new Function('module', js)(mod); const now = Date.now(), cc = Bc.brkCall(L, R0 + 200e3); cc.t = Math.round(now / 1000); cc.close = cc.t + 300;
    mod.exports._set({ t: cc.t, rows: [], brk: cc }, { rows: [{ k: 'ETH', cat: 'crypto', lead: { group: 'with', same: 0.844 } }] }); let h = mod.exports.callBox();
    if (!h.includes('OUR CALL') || !h.includes('▲ UP') || !h.includes('600 of 900') || !h.includes('ETH 84') || !h.includes('sellers\' zone') || !h.includes('15-minute trend up') || !h.includes('-$5.50')) throw new Error('call box: side, reasons, record, followers');
    mod.exports._set({ t: cc.t, rows: [], brk: { ...cc, close: cc.t - 5 } }, { rows: [] }); if (mod.exports.callBox().includes('▲ UP')) throw new Error('a finished round must not show its call');
    mod.exports._set({ t: cc.t, rows: [] }, { rows: [] }); if (mod.exports.callBox() !== '') throw new Error('no call data = no box');
    if (!js.includes('This part is NOT a prediction')) throw new Error('the position part must say it is not the prediction');
    const srv = fs.readFileSync('server/run.mjs', 'utf8'), rb = fs.readFileSync('scripts/robot.mjs', 'utf8'), lib = fs.readFileSync('scripts/brk_call.mjs', 'utf8');
    if (!srv.includes("import('../scripts/brk_call.mjs')") || !srv.includes('brk: brkBoard()') || !rb.includes('ask, why, t: now }') || /fetch\(|writeFile|demoOrder/.test(lib)) throw new Error('server board carries the call; the reader only reads');
    if (!fs.readFileSync('index.html', 'utf8').includes('live15.js?v=1337') || !fs.readFileSync('live15.html', 'utf8').includes('live15.js?v=1337')) throw new Error('pages must load the new board script'); });
  t('next-round call on the board: early look all round, frozen call, pre-open call for the open round, news line, record', () => {
    const R0 = 1798233300000, w = R0 / 1000, nxe = (W, d, g, r) => ({ w: W, d, g, mv: 0.6, rsi: 44, st15: -1, st60: 1, str: 0, vp: -0.3, zone: 1, why: 'medium move', r });
    const L = { kalshi: { lab: { open: [], closed: [] } }, nxLog: [nxe(w, -1, 'A', null)], nxNow: { ...nxe(w + 900, 1, 'B', null), t: R0 + 200e3, final: 0 }, nextCallSum: { n: 1148, rate: 0.51, last50: 0.56, A: { n: 121, won: 58 }, B: { n: 723, won: 367 }, C: { n: 304, won: 160 } } };
    let c = Bc.brkCall(L, R0 + 210e3); if (!c.pre || c.pre.side !== 'down' || c.pre.grade !== 'A' || !c.next || c.next.side !== 'up' || c.next.final !== 0 || c.next.w !== w + 900 || c.nrec.n !== 1148) throw new Error('pre = the call frozen for this round, next = the early look');
    if (Bc.brkCall(L, R0 + 200e3 + 301e3).next) throw new Error('an early look older than 5 minutes must not show');
    if (Bc.brkCall({ ...L, nxNow: { ...L.nxNow, w: w } }, R0 + 210e3).next) throw new Error('an early look for another round must not show');
    c = Bc.brkCall({ ...L, nxNow: null, nxLog: L.nxLog.concat([nxe(w + 900, -1, 'C', null)]) }, R0 + 870e3); if (!c.next || c.next.final !== 1 || c.next.side !== 'down') throw new Error('the frozen call is final');
    const js = fs.readFileSync('live15.js', 'utf8'), mod = { exports: {} }; new Function('module', js)(mod); const now = Math.round(Date.now() / 1000), cc = Bc.brkCall(L, R0 + 210e3); cc.t = now; cc.close = now + 300; cc.next.w = cc.close; cc.news = { t: now + 1500, keys: ['CPI'], tier: 'big' };
    mod.exports._set({ t: now, rows: [], brk: cc }, { rows: [] }); let h = mod.exports.nextBox();
    if (!h.includes('OUR CALL · NEXT ROUND') || !h.includes('▲ UP') || !h.includes('early look') || !h.includes('1-hour trend up') || !h.includes('15-minute trend down') || !h.includes('inflation report (CPI) in 25 min') || !h.includes('51 of 100') || !h.includes('1148')) throw new Error('next box: side, early look, confluences, news, record');
    h = mod.exports.callBox(); if (!h.includes('▼ DOWN') || !h.includes('Called BEFORE this round opened')) throw new Error('an open round with no live call yet shows the pre-open call');
    mod.exports._set({ t: now, rows: [], brk: { ...cc, next: { ...cc.next, w: cc.close + 900 } } }, { rows: [] }); if (mod.exports.nextBox().includes('▲ UP')) throw new Error('a call for another round must not show as next');
    const rb = fs.readFileSync('scripts/robot.mjs', 'utf8'), srv = fs.readFileSync('server/run.mjs', 'utf8');
    if (!rb.includes('L.nxNow = { w: w0n + 900') || !rb.includes('L.nxNow = { ...fin, t: now, final: 1 }') || !srv.includes('news_cal.json')) throw new Error('robot early look + server news line wired');
    const i1 = rb.indexOf('L.nxLog = NXL.slice(-1500); }'), i2 = rb.indexOf('L.nxNow = { w: w0n + 900'); if (!(i1 > 0 && i2 > i1) || /NXL\.push\([^)]*nxNow/.test(rb)) throw new Error('the early look must never enter the graded record'); });
  t('candle-confluence call: past test file says what it found, model not on the board', () => {
    const J = JSON.parse(fs.readFileSync('research/kalshi15_own/call_test_results.json', 'utf8')); if (!(J.rounds > 5000) || J.parts !== 6 || !J.left[14] || !J.left[5]) throw new Error('call_test_results.json shape');
    for (const L of Object.keys(J.left)) { const m = J.left[L].money; if (m.pass && !(m.bets >= 200 && m.ev >= 0.01 && m.up >= 4 && m.t >= 2 && m.ev > m.ctl)) throw new Error('a passing horizon must meet the bar'); }
    if ((J.replace || J.pass.length) ? false : /call_lib|callUp/.test(fs.readFileSync('scripts/kalshi15_board.mjs', 'utf8') + fs.readFileSync('live15.js', 'utf8'))) throw new Error('a model that did not pass must not be on the board'); }); }
// v13.28 OUR CALL FOR EVERY COIN (scripts/next_all.mjs -> board.nx -> live15.js allBox): early look, frozen call, Kalshi grading, record.
{ const Nx = await import('./next_all.mjs'), W0 = 1798233300, base = gen(60 * 80, 60, 500, 0.4, W0 - 60 * 60 * 70); let clock = W0 + 300, err = null; const st = {};
  const aggT = g => { const o = []; let c = null; for (const b of base) { if (b.t > clock) break; const k = Math.floor(b.t / g) * g; if (!c || c.t !== k) { if (c) o.push(c); c = { ...b, t: k }; } else { c.h = Math.max(c.h, b.h); c.l = Math.min(c.l, b.l); c.c = b.c; c.v += b.v; } } if (c) o.push(c); return o.slice(-300); };
  const kal = []; const mk = opt => Nx.createNextAll({ now: () => clock * 1000, gap: 0, getC: async (k, g) => k === 'ZEC' ? aggT(g).filter(b => b.t < clock - 3000) : aggT(g), get: async u => { kal.push(u); return { markets: Nx.COINS.map(x => ({ ticker: x.s + '-26DEC25XXXX-00', close_time: new Date((W0 + 1800) * 1000).toISOString(), result: x.k === 'ETH' ? 'no' : 'yes' })) }; }, ...opt });
  try { const N = mk({}); await N.tick(); st.early = N.state();
    clock = W0 + 840; await N.tick(); st.frozen = N.state();
    clock = W0 + 930; await N.tick(); st.open = N.state();
    clock = W0 + 1850; await N.tick(); st.late = N.state(); st.kal0 = kal.length; // round W0+900 closed 50 s ago: too early to ask Kalshi; the look for round W0+1800 was never frozen
    clock = W0 + 1800 + 995; await N.tick(); st.graded = N.state(); st.kal1 = kal.length;
    const N2 = mk({ prev: st.graded }); st.again = N2.state(); } catch (e) { err = e; }
  t('every-coin call: early look, frozen at 1:00 left, this round = the frozen call, only frozen calls graded with Kalshi\'s result, restart keeps the record', () => {
    if (err) throw err; const ks = Nx.COINS.map(x => x.k); if (ks.length !== 9 || ks[0] !== 'BTC') throw new Error('nine coins');
    const e = st.early.coins.BTC; if (!e.next || e.next.f !== 0 || e.next.w !== W0 + 900 || e.pre || e.pend.length) throw new Error('early look: not final, nothing waiting for a grade');
    if (st.early.coins.ZEC.next) throw new Error('a coin with no trade for 10 minutes gets no call');
    const f = st.frozen.coins.BTC; if (!f.next || f.next.f !== 1 || f.next.w !== W0 + 900) throw new Error('frozen at 1:00 left');
    const o = st.open.coins.BTC; if (!o.pre || o.pre.w !== W0 + 900 || o.pre.d !== f.next.d || o.pend.length !== 1 || !o.next || o.next.w !== W0 + 1800 || o.next.f !== 0) throw new Error('the frozen call becomes this round\'s call and waits for its grade');
    const l = st.late.coins.BTC; if (l.pre || l.pend.length !== 1 || st.kal0 !== 0 || l.rec.n !== 0) throw new Error('an early look that was never frozen is not a call and is never graded; no grade before Kalshi can have a result');
    const g = st.graded.coins, b = g.BTC, et = g.ETH; if (b.rec.n !== 1 || b.pend.length || b.rec.w !== (f.next.d > 0 ? 1 : 0) || b.last !== (f.next.d > 0 ? 'w' : 'l') || b.rec[f.next.g][0] !== 1) throw new Error('graded once with Kalshi\'s result (yes = UP)');
    if (et.rec.n !== 1 || et.rec.w !== (st.frozen.coins.ETH.next.d < 0 ? 1 : 0) || g.ZEC.rec.n !== 0 || st.kal1 !== 1) throw new Error('each coin graded on its own market, one Kalshi request');
    if (st.again.coins.BTC.rec.n !== 1 || st.again.since !== st.graded.since) throw new Error('restart keeps the record');
    const c1 = base.filter(x => x.t <= W0 + 300), fut = base.filter(x => x.t <= W0 + 900), a15 = (clock = W0 + 300, aggT(900)), a60 = aggT(3600), A = Nx.callOf(a15, a60, c1, W0 + 300), B2 = Nx.callOf(a15, a60, fut, W0 + 300);
    if (!A || JSON.stringify(A) !== JSON.stringify(B2)) throw new Error('candles after the reading time must not change the call');
    const C = { rec: { n: 0, w: 0, A: [0, 0], B: [0, 0], C: [0, 0] }, last: '' }; Nx.addResult(C, { d: 1, g: 'A' }, true); Nx.addResult(C, { d: 1, g: 'B' }, false); if (C.rec.n !== 2 || C.rec.w !== 1 || C.rec.A[1] !== 1 || C.rec.B[1] !== 0 || C.last !== 'wl') throw new Error('record maths'); });
  t('every-coin call on the board: next-round count, this round, record, honest past test, wired, read only', () => {
    const js = fs.readFileSync('live15.js', 'utf8'), mod = { exports: {} }; new Function('module', js)(mod); const now = Math.round(Date.now() / 1000), end = Math.ceil(now / 900) * 900, T = JSON.parse(fs.readFileSync('data/next_all_test.json', 'utf8'));
    const c = (d, g, w, f) => ({ w, d, g, mv: d > 0 ? -1.4 : 0.7, rsi: 55, st15: 1, st60: 1, str: 0, vp: 0, zone: 0, f, t: now }), coins = {}; Nx.COINS.forEach((x, i) => { coins[x.k] = { rec: { n: 40, w: 22, A: [10, 6], B: [20, 11], C: [10, 5] }, last: 'wl', pre: c(1, 'B', end - 900, 1), next: c(i < 7 ? -1 : 1, i ? 'B' : 'A', end, 0), pend: [] }; });
    mod.exports._set({ t: now, rows: [], nx: { t: now, since: '2026-12-25', lost: 0, coins } }, { rows: [] }, T); let h = mod.exports.allBox();
    if (!h.includes('OUR CALL · EVERY COIN') || !h.includes('NEXT ROUND: 7 of 9 coins ▼ DOWN') || !h.includes('Dogecoin') || !h.includes('right 55 of 100 (40)') || !h.includes('198 of 360') || !h.includes('early look') || !h.includes('after a big move down') || !h.includes('lean, not a bet') || !h.includes('Past test')) throw new Error('box: count, coins, record, past test, lean');
    mod.exports._set({ t: now, rows: [], nx: { t: now - 400, since: '2026-12-25', coins } }, { rows: [] }, T); if (mod.exports.allBox().includes('▼ DOWN')) throw new Error('numbers older than 5 minutes must not show a call');
    mod.exports._set({ t: now, rows: [] }, { rows: [] }, T); if (mod.exports.allBox() !== '') throw new Error('no data = no box');
    // v13.36: a call for the running round says in red / green whether the live price is on its side; every call shows its grade's hit rate
    const lr = (k, px) => ({ k, up: 5, strike: 100, close: end, px }); mod.exports._set({ t: now, rows: Nx.COINS.map((x, i) => lr(x.k, i < 7 ? 99.5 : 100.4)), nx: { t: now, since: '2026-12-25', lost: 0, coins } }, { rows: [] }, T); h = mod.exports.allBox();
    if (!h.includes('LOSING now · price 0.5% below the target') || !h.includes('AHEAD now · price 0.4% above the target') || !h.includes('the market is going AGAINST our calls on 7 of 9 coins') || !h.includes('Do not read them as where the price is now') || !h.includes(' · right 55 of 100</span>')) throw new Error('this round: live side of the target + hit rate per grade');
    mod.exports._set({ t: now, rows: Nx.COINS.map(x => lr(x.k, 100.4)), nx: { t: now, since: '2026-12-25', lost: 0, coins } }, { rows: [] }, T); h = mod.exports.allBox(); if (!h.includes('our calls are ahead on 9 of 9 coins') || h.includes('LOSING now')) throw new Error('all ahead = green line');
    mod.exports._set({ t: now, rows: Nx.COINS.map(x => ({ ...lr(x.k, 99), close: end - 900 })), nx: { t: now, since: '2026-12-25', lost: 0, coins } }, { rows: [] }, T); if (/LOSING now|AHEAD now/.test(mod.exports.allBox())) throw new Error('a price from another round must not judge this round');
    if (!(T.rounds > 40000) || !T.all || !T.grades.A || Object.keys(T.coins).length !== 9 || T.bar.bets !== 500 || T.bar.per !== 0.01) throw new Error('past test file shape');
    for (const s of [T.all, ...Object.values(T.grades), ...Object.values(T.coins), ...Object.values(T.agree)]) if (s.pass && !(s.bets >= 500 && s.per >= 0.01 && s.perThirds.every(v => v > 0) && s.t >= 3)) throw new Error('a passing group must meet the bar');
    const srv = fs.readFileSync('server/run.mjs', 'utf8'), lib = fs.readFileSync('scripts/next_all.mjs', 'utf8');
    if (!srv.includes("import('../scripts/next_all.mjs')") || !srv.includes('nx: NX.state()') || !srv.includes('PREVNX = (prevB && prevB.nx)') || !js.includes('allBox() +') || !js.includes('data/next_all_test.json')) throw new Error('server + board wired');
    if (/method:\s*'POST'|writeFile|demoOrder|KALSHI_|process\.env/.test(lib)) throw new Error('the every-coin call only reads: no orders, no keys, no files');
    if (!T.pass.length && /next_all/.test(fs.readFileSync('scripts/robot.mjs', 'utf8'))) throw new Error('a lean that did not pass must not reach the robot\'s bets'); }); }
// v13.37 MARKET-WIDE RUN: run rule, live tag, Kalshi's real price read once, paper record, past price test file, board line.
{ const Nx = await import('./next_all.mjs'), W0 = 1798233300, w = W0 + 900; let clock = W0 + 930, err = null; const st = {}, asked = [];
  const coins = Object.fromEntries(Nx.COINS.map((x, i) => [x.k, { rec: { n: 0, w: 0, A: [0, 0], B: [0, 0], C: [0, 0] }, last: '', pre: null, pend: [], next: { w, d: 1, g: i === 8 ? 'B' : 'A', mv: i === 8 ? -0.7 : -1.4, rsi: 40, rd: i === 7 ? 0 : -1, f: 1, t: W0 + 840 } }]));
  const mk = prev => Nx.createNextAll({ now: () => clock * 1000, gap: 0, prev, getC: async () => null, get: async u => { asked.push(clock); return { markets: Nx.COINS.map(x => ({ ticker: x.s + '-26DEC25XXXX-00', close_time: new Date((w + 900) * 1000).toISOString(), yes_ask_dollars: '0.5500', yes_bid_dollars: '0.5300', result: clock > w + 900 ? 'yes' : '' })) }; } });
  try { const N = mk({ since: '2026-12-25', coins }); await N.tick(); st.open = N.state(); st.a0 = asked.length; clock = w + 70; await N.tick(); st.priced = N.state(); st.a1 = asked.length; clock = w + 100; await N.tick(); st.a2 = asked.length;
    clock = w + 900 + 995; await N.tick(); st.graded = N.state(); st.again = mk(st.graded).state();
    const c2 = JSON.parse(JSON.stringify(coins)); c2.BTC.next.rd = 0; c2.ETH.next.rd = 1; c2.SOL.next.rd = 0; clock = W0 + 930; const M = mk({ since: '2026-12-25', coins: c2 }); await M.tick(); st.none = M.state(); } catch (e) { err = e; }
  t('market-wide run: 3 rounds the same way on 7+ coins, grade A turn-back calls tagged, Kalshi\'s price read once, paper record after the result', () => {
    if (err) throw err; const up = { o: 1, c: 2 }, dn = { o: 2, c: 1 };
    if (Nx.runDir(-1.2, [dn, dn]) !== -1 || Nx.runDir(0.3, [up, up]) !== 1 || Nx.runDir(-1.2, [up, dn]) !== 0 || Nx.runDir(0, [dn, dn]) !== 0 || Nx.runDir(1, [up]) !== 0) throw new Error('a run = the round now ending and the two before it the same way');
    if (Nx.marketRun([-1, -1, -1, -1, -1, -1, -1, 0, 1]).d !== -1 || Nx.marketRun([-1, -1, -1, -1, -1, -1, 0, 0, 1]).d !== 0 || Nx.marketRun([1, 1, 1, 1, 1, 1, 1, 1, 1]).n !== 9 || Nx.RUN_COINS !== 7 || Nx.RUN_LEN !== 3) throw new Error('market run needs 7 of 9 coins');
    const o = st.open; if (!o.run || o.run.w !== w || o.run.d !== -1 || o.run.n !== 8) throw new Error('market run state of the running round');
    if (o.coins.BTC.pend[0].run !== 1 || o.coins.ZEC.pend[0].run || o.coins.NEAR.pend[0].run || st.a0 !== 0) throw new Error('only grade A calls on coins in the run are tagged; no price before 1:00 into the round');
    if (st.priced.coins.BTC.pend[0].price !== 0.55 || st.a1 !== 1 || st.a2 !== 1) throw new Error('Kalshi\'s ask for our side read once, 60-150 s into the round');
    const R = st.graded.runRec; if (R.n !== 7 || R.w !== 7 || R.bets !== 7 || R.rounds !== 1 || R.miss !== 0 || Math.abs(R.cents - 7 * 43) > 0.01) throw new Error('paper record: hit - price - fee per $1 contract ' + JSON.stringify(R));
    if (st.graded.coins.BTC.rec.n !== 1 || st.graded.coins.ZEC.rec.n !== 1 || st.again.runRec.n !== 7 || st.again.runRec.since !== R.since) throw new Error('normal record untouched; restart keeps the run record');
    if (st.none.run.d !== 0 || Object.values(st.none.coins).some(c => c.pend.some(p => p.run))) throw new Error('fewer than 7 coins in a run = no tag'); });
  t('market-wide run: past price test file, bar, board line, read only', () => {
    const T = JSON.parse(fs.readFileSync('data/next_run_test.json', 'utf8')), src = fs.readFileSync('research/next_all/run_test.mjs', 'utf8'), js = fs.readFileSync('live15.js', 'utf8'), lib = fs.readFileSync('scripts/next_all.mjs', 'utf8');
    if (T.bar.bets !== 500 || T.bar.per !== 0.01 || T.bar.t !== 3 || T.runCoins !== 7 || T.runLen !== 3 || !/BAR = \{ bets: 500, per: 0\.01, thirds: 3, t: 3 \}/.test(src)) throw new Error('the bar was fixed before the first result: do not change it');
    if (!(T.rounds > 4000) || !T.main || !T.follow || Object.keys(T.groups).length < 8 || !(T.marketRunRounds > 100)) throw new Error('test file shape');
    for (const g of Object.values(T.groups)) if (g.pass && !(g.bets >= 500 && g.per >= 0.01 && g.perThirds.every(v => v > 0) && g.t >= 3)) throw new Error('a passing group must meet the bar');
    if (!T.main.pass && /runRec|marketRun|next_run_test/.test(fs.readFileSync('scripts/robot.mjs', 'utf8'))) throw new Error('a run call that did not pass must not reach the robot\'s bets');
    if (/method:\s*'POST'|writeFile|demoOrder|KALSHI_|process\.env/.test(lib)) throw new Error('read only');
    const mod = { exports: {} }; new Function('module', js)(mod); const now = Math.round(Date.now() / 1000), end = Math.ceil(now / 900) * 900, cs = {}; Nx.COINS.forEach((x, i) => { cs[x.k] = { rec: { n: 0, w: 0 }, pre: null, next: { w: end, d: 1, g: 'A', mv: -1.4, rd: i < 8 ? -1 : 0, f: 0, t: now }, pend: [] }; });
    const nx = { t: now, since: '2026-12-26', coins: cs, runRec: { n: 5, w: 3, bets: 4, cents: 12.5, since: '2026-12-26' } }; mod.exports._set({ t: now, rows: [], nx }, { rows: [] }, null, null, T); let h = mod.exports.allBox();
    if (!h.includes('THE WHOLE MARKET IS RUNNING ▼ DOWN: 8 of 9 coins fell 3 rounds in a row') || !h.includes('do not chase the run') || !h.includes('right 3 of 5') || !h.includes('+3.1¢') || !h.includes(T.marketRunRounds + ' rounds like this')) throw new Error('run line on the board');
    Nx.COINS.forEach((x, i) => { cs[x.k].next.rd = i < 6 ? -1 : 0; }); if (mod.exports.allBox().includes('THE WHOLE MARKET')) throw new Error('6 coins is not a market run');
    nx.run = { w: end - 900, d: 1, n: 7 }; if (!mod.exports.allBox().includes('RUNNING ▲ UP: 7 of 9 coins rose 3 rounds in a row before this round')) throw new Error('run state of the running round');
    if (!js.includes('data/next_run_test.json') || !fs.readFileSync('index.html', 'utf8').includes('live15.js?v=1337')) throw new Error('board loads the test file; cache tag bumped'); }); }
// v13.29 OUR CALL FOR COMMODITIES, FX AND RATES + the follow / split rule (scripts/calls15.mjs -> board.calls -> live15.js otherBox, splitLine).
{ const Cl = await import('./calls15.mjs');
  t('every-market calls: follow rule, split only with a real reason, no price = no call, frozen call graded, wired', () => {
    const own = (s, g) => ({ s, g, why: 'w' }), D = Cl.decide;
    if (D(own('u', 'C'), null, 'main').s !== 'u' || D(own('u', 'C'), null, 'main').wk !== 1 || D({ x: 'market shut' }, null, 'main').s || D({ x: 'market shut' }, null, 'main').x !== 'market shut') throw new Error('a main market uses its own read; no price = no call');
    let r = D(own('d', 'C'), own('u', 'B'), 'with'); if (r.s !== 'u' || !r.f || r.sp) throw new Error('nothing strong of its own = goes with the main market');
    r = D(own('d', 'B'), own('u', 'B'), 'with'); if (r.s !== 'd' || !r.sp) throw new Error('a real reason against the main market = SPLIT');
    r = D(own('d', 'A'), own('u', 'C'), 'with'); if (r.s !== 'd' || !r.sp) throw new Error('grade A against the main = SPLIT');
    r = D(own('u', 'C'), own('u', 'B'), 'with'); if (r.s !== 'u' || r.sp || r.f) throw new Error('same side as the main = plain call');
    r = D({ x: 'no live price' }, own('d', 'B'), 'with'); if (r.s !== 'd' || !r.f) throw new Error('a follower without a price goes with the main');
    r = D(own('u', 'C'), own('u', 'B'), 'opposite'); if (r.s !== 'd' || !r.f) throw new Error('an opposite market with nothing strong takes the other side than the main');
    r = D(own('u', 'B'), own('u', 'B'), 'opposite'); if (r.s !== 'u' || !r.sp) throw new Error('an opposite market with a real reason to go WITH the main is a split');
    r = D(own('d', 'C'), own('u', 'A'), 'own'); if (r.s !== 'd' || r.sp || r.f || !r.wk) throw new Error('a market on its own always uses its own read');
    if (D({ x: 'market shut' }, { x: 'market shut' }, 'with').s || D(own('u', 'B'), { x: 'market shut' }, 'with').s !== 'u') throw new Error('no main call: own read or no call');
    const G = [{ k: 'GOLD', cat: 'commodities', main: 1 }, { k: 'SILVER', cat: 'commodities', lead: { group: 'with' } }, { k: 'COPPER', cat: 'commodities', lead: { group: 'with' } }, { k: 'WTI', cat: 'commodities', lead: { group: 'own' } }, { k: 'US10Y', cat: 'treasuries', main: 1 }, { k: 'US2Y', cat: 'treasuries', lead: { group: 'with' } }];
    const rows = Cl.buildCalls(G, { GOLD: own('u', 'B'), SILVER: own('d', 'C'), COPPER: own('d', 'B'), WTI: own('d', 'A'), US10Y: { x: 'market shut' }, US2Y: { x: 'no live price' } });
    if (rows.GOLD.s !== 'u' || rows.SILVER.s !== 'u' || !rows.SILVER.f || rows.COPPER.s !== 'd' || !rows.COPPER.sp || rows.WTI.s !== 'd' || rows.US10Y.s || rows.US2Y.s) throw new Error('buildCalls: mains first, followers by the rule, shut = no call');
    const rec = Cl.grade(Cl.newRec(), G, rows, { GOLD: 1, SILVER: -1, COPPER: -1, WTI: 0, US2Y: 1 });
    if (rec.cat.commodities.n !== 3 || rec.cat.commodities.r !== 2 || rec.split.n !== 1 || rec.split.r !== 1 || rec.follow.n !== 1 || rec.follow.r !== 0 || rec.k.WTI || rec.cat.treasuries) throw new Error('grade: flat rounds and no-calls are not counted; splits and follows kept apart');
    const E0 = { nextCall: (c15, c60, c1, px, open, nowS) => ({ d: px >= open ? -1 : 1, gr: 'B', why: 'medium move' }) }, mk = (T, n, step) => Array.from({ length: n }, (_, i) => ({ t: T - (n - i) * 60, o: 100 + i * step, h: 101 + i * step, l: 99 + i * step, c: 100 + (i + 1) * step, v: 1 }));
    const T0 = 1798240000; let o = Cl.ownRead(E0, 'yh', mk(T0 - 600, 200, 0.1), null, null, T0); if (o.s !== 'd' || o.late !== 10) throw new Error('a late feed still reads, and says how late');
    if (Cl.ownRead(E0, 'yh', mk(T0 - 30 * 60, 200, 0.1), null, null, T0).x !== 'no fresh price' || Cl.ownRead(E0, 'yh', mk(T0 - 8 * 3600, 200, 0.1), null, null, T0).x !== 'market shut' || Cl.ownRead(E0, 'cb', mk(T0 - 600, 200, 0.1), null, null, T0).x !== 'no fresh price' || Cl.ownRead(E0, 'yh', [], null, null, T0).x !== 'no live price') throw new Error('stale / shut / missing prices give no call');
    const thin = mk(T0, 200, 0.1).filter((b, i) => i < 150 || i === 199); if (Cl.ownRead(E0, 'yh', thin, null, null, T0).x !== 'too few trades right now') throw new Error('a thin feed gives no call');
    const srv = fs.readFileSync('server/run.mjs', 'utf8'), lib = fs.readFileSync('scripts/calls15.mjs', 'utf8'), js = fs.readFileSync('live15.js', 'utf8');
    if (!srv.includes("import('../scripts/calls15.mjs')") || !srv.includes('calls: CL.state()') || !srv.includes("x.cat !== 'crypto'") || !srv.includes('PREVCALLS = (prevB && prevB.calls)') || /method:|POST|KALSHI_|Authorization/.test(lib)) throw new Error('server wiring; public reads only');
    const mod = { exports: {} }; new Function('module', js)(mod); const now = Math.round(Date.now() / 1000), end = Math.ceil(now / 900) * 900, GR = [{ k: 'GOLD', name: 'Gold', cat: 'commodities', main: 1 }, { k: 'COPPER', name: 'Copper', cat: 'commodities', lead: { group: 'with' } }, { k: 'EURUSD', name: 'EUR/USD', cat: 'fx', main: 1 }];
    mod.exports._set({ t: now, rows: [], calls: { w: end, t: now, final: 0, rows: { GOLD: { s: 'u', g: 'B', why: 'bounce', late: 9 }, COPPER: { s: 'd', g: 'B', why: 'stretched', sp: 1 }, EURUSD: { x: 'market shut' } }, pre: { w: end - 900, rows: { GOLD: { s: 'd', g: 'A', why: 'big move' } } }, rec: { since: '2026-12-25', k: {}, cat: { commodities: { n: 31, r: 17 } }, split: { n: 4, r: 2 }, follow: { n: 0, r: 0 } } } }, { rows: GR });
    let h = mod.exports.otherBox(); if (!h.includes('COMMODITIES, FX, RATES') || !h.includes('▲ UP') || !h.includes('SPLIT</span>') || !h.includes('price 9 min late') || !h.includes('market shut') || !h.includes('right 17 of 31') || !h.includes('SPLIT calls right 2 of 4') || !h.includes('lean, not a bet')) throw new Error('other-market box: calls, split tag, late price, no call, record');
    mod.exports._set({ t: now, rows: [], calls: { w: end - 900, t: now - 2000, rows: { GOLD: { s: 'u', g: 'B' } }, rec: Cl.newRec() } }, { rows: GR }); if (mod.exports.otherBox().includes('▲ UP')) throw new Error('an old call must not show as the next round');
    const N = { coins: { BTC: { next: { w: end, d: 1, g: 'B', mv: 0.1, rsi: 60, zone: 1 } }, HYPE: { next: { w: end, d: -1, g: 'B', mv: 0.1, rsi: 77 } }, NEAR: { next: { w: end, d: -1, g: 'C', mv: 0.1, rsi: 55 } }, ETH: { next: { w: end, d: 1, g: 'B', mv: 0.1, rsi: 60 } } } };
    h = mod.exports.splitLine(N, end); if (!h.includes('possible SPLIT') || !h.includes('Hyperliquid ▼ DOWN') || h.includes('NEAR ▼') || !h.includes('1 coin leans the other way')) throw new Error('coin follow rule: split only with a real reason');
    N.coins.HYPE.next.d = 1; if (!mod.exports.splitLine(N, end).includes('No split this round')) throw new Error('no real reason = no split'); }); }
// v13.30 THE CALL GRADED AS A CALL (research/kalshi_lab/brk_kinds_lib.mjs -> data/brk_kinds.json -> live15.js kindLine / kindTable).
{ const Kn = await import('../research/kalshi_lab/brk_kinds_lib.mjs');
  t('BRK calls by kind: fixed kinds and bar, green needs live AND past replay, board line + table, wired', () => {
    const R = Kn.RULE; if (R.few !== 100 || R.n !== 300 || R.days !== 10 || R.cents !== 1 || R.t !== 2) throw new Error('the bar is fixed (a new number = a new record from zero)');
    if (Kn.band(0.399) !== 'under 40c' || Kn.band(0.4) !== '40-59c' || Kn.band(0.6) !== '60-74c' || Kn.band(0.75) !== '75c+' || Kn.minBand(3) !== 'minute 2-3' || Kn.minBand(8) !== 'minute 8-10' || Kn.kindId('B', 0.56) !== 'B|40-59c') throw new Error('kinds are the replay\'s cuts');
    // 400 grade A calls at 50c on 20 days, right 60% (clearly ahead); 120 grade B at 70c right 50% (clearly losing); 5 grade C; 1 not settled
    const T0 = Date.UTC(2026, 11, 1), L = []; for (let i = 0; i < 400; i++) L.push(['a' + i, 'yes', 0.5, T0 + i * 3600e3 * 1.2, 'A', 1, 2, i % 5 < 3 ? 'yes' : 'no']);
    for (let i = 0; i < 120; i++) L.push(['b' + i, 'no', 0.7, T0 + i * 3600e3, 'B', 0, 6, i % 2 ? 'no' : 'yes']); for (let i = 0; i < 5; i++) L.push(['c' + i, 'yes', 0.8, T0 + i * 3600e3, 'C', 0, 9, 'yes']); L.push(['w', 'yes', 0.5, T0, 'A', 1, 2, null]);
    const rp = (won) => Array.from({ length: 400 }, (_, i) => ['r' + i, 'yes', 2, 'A', 1, 0.5, i % 5 < won ? 1 : 0]);
    let K = Kn.kinds(L, rp(3)); const a = K.kind.find(x => x.k === 'A|40-59c'), b = K.kind.find(x => x.k === 'B|60-74c'), c = K.kind.find(x => x.k === 'C|75c+');
    if (K.calls !== 525 || K.waiting !== 1 || a.n !== 400 || a.win !== 60 || Math.abs(a.cents - 8) > 0.5 || Math.abs(a.need - 52) > 0.5 || a.status !== 'pays' || !K.pays.includes('grade A at 40-59c')) throw new Error('a kind ahead live AND in the past replay pays: ' + JSON.stringify(a));
    if (b.status !== 'loses' || b.win !== 50 || c.status !== 'few' || K.looked !== 25) throw new Error('a clear loser is LOSES, a handful of calls is too few');
    K = Kn.kinds(L, rp(2)); if (K.kind.find(x => x.k === 'A|40-59c').status !== 'lead' || K.pays.length || !/No kind of call passes/.test(K.plain)) throw new Error('ahead live but down in the past replay is only a lead, never green');
    const noRp = Kn.kinds(L, null); if (noRp.kind.find(x => x.k === 'A|40-59c').status !== 'lead') throw new Error('no past replay = no green');
    if (Kn.kinds(L, null, K.past).kind.find(x => x.k === 'A|40-59c').past.n !== 400) throw new Error('the hourly run keeps the nightly past-replay part');
    if (Kn.kinds(L.slice(0, 250), rp(3)).kind.find(x => x.k === 'A|40-59c').status !== 'lead') throw new Error('under 300 calls is never green');
    const js = fs.readFileSync('live15.js', 'utf8'), mod = { exports: {} }; new Function('module', js)(mod); const now = Math.round(Date.now() / 1000), KP = Kn.kinds(L, rp(3)); KP.from = '2026-12-01';
    mod.exports._set({ t: now, rows: [], brk: { t: now, round: now - 300, close: now + 600, state: 'call', side: 'up', grade: 'A', minute: 2, price: 0.5, checks: {}, rec: { n: 525, won: 305 } } }, { rows: [] }, null, KP);
    let h = mod.exports.callBox(); if (!h.includes('Calls like this one') || !h.includes('right <b>60 of 100</b> in 400 calls') || !h.includes('must be right 52 of 100') || !h.includes('PAYS (passed the full test).') || !h.includes('Which kinds of call were right?') || !h.includes('1 kind passed the full test') || !h.includes('Grade B · 60–74¢') || !h.includes('LOSES')) throw new Error('board: the line under a live call + the folded table');
    mod.exports._set({ t: now, rows: [], brk: { t: now, round: now - 300, close: now + 600, state: 'call', side: 'up', grade: 'A', minute: 2, price: 0.5, checks: {}, rec: { n: 525, won: 305 } } }, { rows: [] }, null, Kn.kinds(L, rp(2)));
    h = mod.exports.callBox(); if (h.includes('k15-up">+8') || !h.includes('Ahead, NOT proven.') || !h.includes('none has passed the full test yet')) throw new Error('an unproven kind is never shown green');
    mod.exports._set({ t: now, rows: [], brk: { t: now, round: now - 300, close: now + 600, state: 'call', side: 'up', grade: 'A', minute: 2, price: 0.5, checks: {}, rec: { n: 5, won: 3 } } }, { rows: [] }); if (mod.exports.callBox().includes('Calls like this one')) throw new Error('no file = no line (the box still shows)');
    const wf = fs.readFileSync('.github/workflows/learn.yml', 'utf8'), nw = fs.readFileSync('.github/workflows/news.yml', 'utf8'), sc = fs.readFileSync('research/kalshi_lab/brk_kinds.mjs', 'utf8');
    if (!wf.includes('brk_live_check.mjs && node research/kalshi_lab/brk_kinds.mjs') || !nw.includes('node research/kalshi_lab/brk_kinds.mjs') || !nw.includes('data/brk_kinds.json') || !js.includes("data/brk_kinds.json") || /fetch\(|robot\.json'\s*,\s*JSON|writeFileSync\(ROOT \+ 'data\/robot/.test(sc)) throw new Error('wiring: nightly + hourly, read only');
    const F = JSON.parse(fs.readFileSync('data/brk_kinds.json', 'utf8')); if (!(F.calls > 800) || F.kind.length !== 12 || !F.all || F.all.n !== F.calls || F.rule.n !== 300 || F.kind.some(x => x.status === 'pays' && !(x.past && x.past.cents > 0))) throw new Error('data/brk_kinds.json shape'); }); }
{ const St = await import('./prob_stage_lib.mjs'), fs = await import('node:fs'); // model test stages (v13.31): reads the engine's own record, same Dec 11 bar, luck check, never says money
  t('model test stages: same bar as the engine, first-passed day, fell-back state, luck check, wired', () => {
    const day = (i, m, b) => ['2026-01-' + String(i + 1).padStart(2, '0'), { model: [20, m], board: [20, b] }], mk = a => Object.fromEntries(a.map((x, i) => day(i, x[0], x[1])));
    const early = St.stageOf(mk(Array(9).fill([19, 12]))); if (early.state !== 'early' || early.passed || !/9 of 10/.test(early.words)) throw new Error('9 days is early: ' + early.state);
    const good = St.stageOf(mk(Array(12).fill([18, 15]))); if (good.state !== 'passed' || good.first !== '2026-01-10' || good.since !== 2 || good.off !== 0 || good.ahead !== 12 || !(good.luck < 0.001) || !/PASSED/.test(good.words) || !/less than 1 in 100/.test(good.words)) throw new Error('clear lead must pass on day 10: ' + JSON.stringify(good));
    const fell = St.stageOf(mk([...Array(10).fill([18, 15]), ...Array(10).fill([12, 18])])); if (fell.state !== 'fell' || fell.passed || fell.first !== '2026-01-10' || !/NOT passed right now/.test(fell.words)) throw new Error('a lost lead must say so: ' + fell.state);
    const half = St.stageOf(mk([...Array(6).fill([14, 16]), ...Array(6).fill([20, 12])])); if (half.passed || half.state !== 'behind') throw new Error('behind in the first half must not pass');
    const thin = St.stageOf(mk(Array(12).fill([16, 16]).map((x, i) => i % 2 ? [17, 16] : [16, 16]))); if (thin.passed) throw new Error('under 3 points ahead must not pass');
    const tie = St.luck([{ model: [20, 15], board: [20, 15] }]); if (tie.p !== 1) throw new Error('no difference = luck 1');
    const two = St.luck([{ model: [20, 16], board: [20, 15] }, { model: [20, 14], board: [20, 15] }]); if (two.p !== 0.75) throw new Error('+1 / -1 = 3 of 4 sign flips reach 0: ' + two.p);
    if (/profit|pays off|will win/i.test(good.words) || !/not money/.test(good.means)) throw new Error('a hit-rate pass must never read like money');
    const L = JSON.parse(fs.readFileSync('data/sports/prob_ledger.json', 'utf8')), real = St.stageOf(L.done), rows = Object.keys(L.done).sort().map(d => ({ d, model: L.done[d].model, board: L.done[d].board }));
    if (L.record && L.record.days === real.days && !!L.record.passed !== real.passed) throw new Error('stage and the engine disagree on the live record'); if (St.barOn(rows) !== real.passed) throw new Error('barOn');
    const eng = fs.readFileSync('scripts/prob_engine.mjs', 'utf8'), app = fs.readFileSync('index.html', 'utf8');
    if (!eng.includes('rec.stage = stageOf(L.done)') || !/rec\.passed = doneDays\.length >= 10 && rec\.model\[0\] >= 150 && .*>= 0\.03/.test(eng)) throw new Error('engine wiring / the Dec 11 bar changed');
    if (!app.includes('probStageHTML(R)') || !app.includes('probStageBadge(R)') || !app.includes('Until then Claude\\\'s chance stays in charge') && !app.includes("Until then Claude's chance stays in charge")) throw new Error('app wiring'); }); }
{ const X = await import('./xs_mom_lib.mjs'), fs = await import('node:fs'); // coin strength (v13.33): weekly strongest vs weakest coins, fixed rule, honest verdict, paper only
  t('coin strength: Monday prices, picks, cost, fixed bar, forward weeks only after the rule was written, wired', () => {
    const mon = Date.UTC(2026, 0, 5) / 1000, D = {}, names = ['A', 'B', 'C', 'D', 'E', 'F'];   // 6 fake coins, 8 Mondays; coin A always +10% a week, F always -10%
    names.forEach((c, i) => { D[c] = []; for (let d = 0; d < 8 * 7; d++) { const w = d / 7, g = [0.10, 0.02, 0.01, 0, -0.01, -0.10][i]; D[c].push({ t: mon + d * 86400, o: 100 * (1 + g) ** w, c: 1 }); } });
    if (!X.isMonday(mon) || X.isMonday(mon + 86400) || X.isMonday(mon + 3600)) throw new Error('Monday 00:00 UTC only');
    const P = X.mondays(D, names), W = X.weeksOf(P); if (W.length !== 3 || W[0].t !== mon + 4 * 7 * 86400 || W[0].coins.length !== 6) throw new Error('weeks need 4 Mondays before and one after: ' + W.length);
    const open = X.weeksOf(P, true); if (open.length !== 4 || !open.at(-1).open || open.at(-1).coins[0].next !== null) throw new Error('the newest Monday is an open week without a result');
    const sel = X.pick(W[0], 3); if (sel.q !== 1 || sel.long[0] !== 'A' || sel.short[0] !== 'F') throw new Error('strongest long, weakest short');
    const r = X.weekResult(W[0], sel, {}); if (Math.abs(r.gross - 0.10) > 1e-9 || Math.abs(r.cost - X.COST * 1) > 1e-12 || Math.abs(r.net - (0.10 - 0.001)) > 1e-9) throw new Error('week result: half long +10%, half short -10% = +10%, cost on $1 traded');
    const r2 = X.weekResult(W[1], sel, r.wt); if (r2.cost !== 0) throw new Error('same coins next week = nothing traded = no cost');
    if (X.qOf(10) !== 2 || X.qOf(6) !== 1 || X.qOf(4) !== 1) throw new Error('a fifth of the coins, at least 1');
    const mk = a => a.map((net, i) => ({ t: mon + i * 7 * 86400, net, gross: net }));
    const good = X.judge(mk(Array.from({ length: 300 }, (_, i) => i % 3 ? 0.02 : -0.01)), 99); if (!good.pass) throw new Error('steady profit + ahead of random passes');
    if (X.judge(mk(Array.from({ length: 300 }, (_, i) => i < 200 ? 0.03 : -0.01)), 99).pass) throw new Error('a losing latest third must fail');
    if (X.judge(mk(Array.from({ length: 300 }, (_, i) => i % 3 ? 0.02 : -0.01)), 94).pass) throw new Error('under 95% of random must fail');
    if (X.judge(mk(Array.from({ length: 300 }, (_, i) => i % 2 ? 0.201 : -0.2)), 99).pass) throw new Error('t under 2 must fail');
    const fw = X.forward([{ t: Date.UTC(2026, 11, 21) / 1000, net: 0.5, long: [], short: [] }, { t: Date.UTC(2026, 11, 28) / 1000, net: 0.01, long: ['A'], short: ['F'] }]); if (fw.n !== 1 || fw.total !== 1 || fw.from !== '2026-12-28') throw new Error('forward record = weeks from Dec 28 only');
    if (X.VERDICT_K !== 3 || X.COST !== 0.001 || X.BAR.random !== 95 || X.BAR.t !== 2 || X.BAR.lastWeeks !== 104 || X.COINS.length !== 10 || X.FORWARD_FROM !== '2026-12-28') throw new Error('the fixed rule or bar was changed');
    const F = JSON.parse(fs.readFileSync('data/xs_mom.json', 'utf8')), V = F.versions.find(v => v.verdict);
    if (F.mode !== 'paper' || F.versions.length !== 4 || !V || V.k !== 3 || !(F.weeks > 300) || V.all.n !== F.weeks || V.thirds.length !== 3) throw new Error('xs_mom.json shape');
    const ok = V.thirds.every(x => x.total > 0) && V.last.total > 0 && V.all.t >= 2 && V.beatsRandom >= 95; if (F.pass !== ok || V.pass !== ok || /^NO EDGE/.test(F.verdict) === ok) throw new Error('verdict does not follow the fixed bar');
    if (F.forward.from !== '2026-12-28' || F.forward.weeks.some(w => w.week < '2026-12-28')) throw new Error('forward record holds an old week');
    const wf = fs.readFileSync('.github/workflows/learn.yml', 'utf8'), app = fs.readFileSync('index.html', 'utf8'), fe = fs.readFileSync('research/xs_momentum/fetch.mjs', 'utf8'), te = fs.readFileSync('research/xs_momentum/test.mjs', 'utf8');
    if (!wf.includes('node research/xs_momentum/fetch.mjs && node research/xs_momentum/test.mjs') || !app.includes('function xsHTML()') || !app.includes("data/xs_mom.json?t=") || !app.includes('return xsHTML()')) throw new Error('coin strength not wired (nightly step / app box)');
    if (!app.includes('No picks are shown while the rule has not passed') || !/S\.pass && S\.thisWeek/.test(app)) throw new Error('picks must stay hidden until the rule passes');
    if (/order|api[_-]?key|secret|robot\.json/i.test(fe + te) || !fe.includes('end = start + DAY')) throw new Error('fetch / test: read only, pages overlap a day'); }); }
{ const TL3 = await import('./prob_third_lib.mjs'), TR = await import('./prob_trial_lib.mjs'), TT = await import('../research/nba_prob/third_season_test.mjs'), P = await import('./prob_model.mjs'), fs = await import('node:fs'); // third season for the player model (v13.38)
  t('third season: past-test pass only starts a trial, started once, live only when the trial ended on, same fixed rule, wired', () => {
    const Pp = { passedA: true, ran: '2026-12-27', days: 232, A: { betterPeriods: 6, of: 6, errBase: 0.1707, err: 0.17034, best20Base: 0.829, best20: 0.831 } };
    if (TL3.startOlder({ trial: null }, { ...Pp, passedA: false }, '2026-12-27', 35000) || TL3.startOlder({ trial: null }, Pp, '2026-12-27', 100) || TL3.startOlder({ trial: null }, null, '2026-12-27', 35000)) throw new Error('started without a past-test pass / without the season file');
    const T = { trial: null }, a = TL3.startOlder(T, Pp, '2026-12-27', 35000); if (!a || a.id !== 'older' || a.status !== 'trial' || TL3.olderOn(T)) throw new Error('start ' + JSON.stringify(a));
    if (TL3.startOlder(T, Pp, '2026-12-28', 35000)) throw new Error('started twice');
    T.trial.status = 'dropped'; if (TL3.olderOn(T) || TL3.startOlder(T, Pp, '2027-03-01', 35000)) throw new Error('a dropped trial must stay dropped');
    T.trial.status = 'on'; if (!TL3.olderOn(T) || !TL3.thirdSummary(T, Pp).live || TL3.thirdSummary(null, null).live) throw new Error('on / summary');
    // the comparison used by the past test: lower error in every period = kept, one worse period = not kept
    const days = Array.from({ length: 12 }, (_, i) => '2026-01-' + String(i + 1).padStart(2, '0')), mk = f => { const G = {}, B = {}; days.forEach((d, i) => { for (let j = 0; j < 20; j++) { const y = j % 4 ? 1 : 0; G[`${d}|p${j}|pts|10`] = [f(i, y), y, 0, 0]; B[`${d}|p${j}|pts|8`] = [f(i, y), y, 0.7]; } }); return { G, B }; };
    const base = mk((i, y) => y ? 0.7 : 0.3), good = mk((i, y) => y ? 0.75 : 0.25), mixed = mk((i, y) => i < 2 ? (y ? 0.6 : 0.4) : (y ? 0.8 : 0.2));
    const c1 = TT.compare(base, good, days), c2 = TT.compare(base, mixed, days); if (!c1.kept || c1.pass.errLower !== 6 || c2.kept || c2.pass.errLower !== 5 || !(c2.periods[6].err < c2.periods[6].errBase)) throw new Error('compare ' + JSON.stringify([c1.pass, c2.pass]));
    // the two inputs: one column each, zero outside their spot
    if (P.XTRA.slice(16).join() !== 'po,ss' || !P.XNAME.po || !P.XNAME.ss) throw new Error('po / ss must be appended last');
    const rows = fs.readFileSync('scripts/prob_rows.mjs', 'utf8'), eng = fs.readFileSync('scripts/prob_engine.mjs', 'utf8'), run = fs.readFileSync('scripts/prob_third.mjs', 'utf8'), tr = fs.readFileSync('scripts/prob_trial.mjs', 'utf8'), wf = fs.readFileSync('.github/workflows/sports.yml', 'utf8'), lw = fs.readFileSync('.github/workflows/learn.yml', 'utf8'), app = fs.readFileSync('index.html', 'utf8'), it = fs.readFileSync('research/nba_prob/inputs_test.mjs', 'utf8');
    if (!rows.includes("t.trial.status === 'on' ? allRows3() : allRows()") || !eng.includes('const rows = modelRows()') || /allRows3/.test(eng) || !tr.includes('const rows = modelRows()')) throw new Error('the live model may read the older season only through modelRows (trial ended on)');
    if (!run.includes('early &&') || !run.includes('rows.filter(r => r.d < today)') || !run.includes("writeJSON('data/sports/prob_third_trial.json', T)") || /robot\.json|connect/.test(run)) throw new Error('trial runner: before the first game only, earlier games only');
    if (wf.indexOf('node scripts/prob_third.mjs') < wf.indexOf('node scripts/prob_trial.mjs') || !lw.includes('node research/nba_prob/third_season_test.mjs') || !it.includes("const ELSEWHERE = ['po', 'ss']")) throw new Error('not wired (sports step after the engine / weekly past test / po + ss tested in one place only)');
    if (!app.includes('function probThirdHTML(T)') || !app.includes('${probThirdHTML(J.third)}') || !app.includes('A small gain, not a new edge.')) throw new Error('app box missing');
    const F = JSON.parse(fs.readFileSync('data/sports/prob_third.json', 'utf8')); if (F.live !== false || typeof F.passedA !== 'boolean' || !F.A || F.A.of !== 6 || (F.passedA && F.A.betterPeriods !== 6) || !Array.isArray(F.inputs) || F.inputs.some(i => i.kept && i.betterPeriods !== 6)) throw new Error('prob_third.json: a pass needs 6 of 6 periods'); }); }
console.log('PASS', ok.length, ok.join(' | ')); if (fail.length) { console.log('FAIL', fail.join(' | ')); process.exit(1); }
