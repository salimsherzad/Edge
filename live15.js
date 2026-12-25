// v13.26 (Dec 25, Salim: "predict it, don't tell me where the market is"): OUR CALL box on top (the robot's BRK call for this Bitcoin round,
// from broken zones, pressure, the last candles, the trend; with its record). The percentages below are labelled as what they are: position.
// 15-MINUTE BOARD (v12.88, Dec 21, Salim): four boxes (Crypto, Commodities, FX, Treasuries), each with its MAIN market on top, the markets
// that FOLLOW it under it and the ones that do not next to them, every one with UP or DOWN and a percentage. Two big boxes:
// THIS 15 minutes and the NEXT 15 minutes. The number is OUR OWN READ where we have a real live price (the coins: real price vs the target,
// time left, normal move size; confidence from the confluences that agree) with Kalshi's price shown small next to it as one confluence;
// the other markets show Kalshi's price until they get a live price feed. NEXT = our estimate from two months of results.
// Used by the app (index.html, top of the first screen) and the simple page live15.html. Data: data/kalshi15_groups.json (nightly,
// scripts/kalshi15_board.mjs) + 'board' inside data/kalshi_flow.json on the 'live' branch (robot server, about every 45 s).
(function () {
  var CSS = '.k15{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#eef2f7;text-align:left}.k15 *{box-sizing:border-box}' +
    '.k15-mb{display:block;border:2px solid #2b3748;border-radius:16px;padding:10px;margin:0 0 12px;background:#0f151d}.k15-now{border-color:#3d7bff}.k15-nx{border-color:#8a63ff}' +
    '.k15-mh{display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap;margin-bottom:2px}.k15-mt{font-size:17px;font-weight:800}.k15-ck{font-size:18px;font-weight:800;font-variant-numeric:tabular-nums}' +
    '.k15-dim{color:#93a1b3;font-size:12px;line-height:1.35;font-weight:400}.k15-cat{display:block;border:1px solid #232d3b;border-radius:12px;padding:8px;margin-top:8px;background:#121923}' +
    '.k15-ct{font-size:12px;font-weight:800;letter-spacing:.06em;color:#93a1b3;text-transform:uppercase}' +
    '.k15-main{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:17px;font-weight:800;margin:4px 0 6px;padding-bottom:6px;border-bottom:1px solid #232d3b}' +
    '.k15-cols{display:grid;grid-template-columns:1fr 1fr;gap:12px}.k15-one{display:block}.k15-ch{font-size:11px;font-weight:700;color:#93a1b3;margin:2px 0 3px}' +
    '.k15-r{display:flex;justify-content:space-between;align-items:flex-start;gap:6px;padding:3px 0;font-size:13px;line-height:1.25}.k15-n{min-width:0;overflow-wrap:break-word}' +
    '.k15-v{text-align:right;white-space:nowrap}.k15-p{font-weight:800;font-variant-numeric:tabular-nums}.k15-up{color:#1fd18b}.k15-dn{color:#ff4d5e}.k15-cl{color:#93a1b3;font-weight:600}' +
    '.k15-tg{font-size:10px;color:#ffb648;font-weight:700}.k15-cf{display:inline-block;font-size:9px;font-weight:800;border-radius:5px;padding:1px 4px;margin-left:4px;vertical-align:middle}' +
    '.k15-call{border-color:#ffd23f}.k15-big{font-size:34px;font-weight:900;line-height:1.1;margin:6px 0 2px}.k15-ok{color:#1fd18b;font-weight:700}.k15-x{color:#ff4d5e;font-weight:700}.k15-why{font-size:13px;line-height:1.5;margin-top:4px}.k15-rec{font-size:12px;line-height:1.45;color:#c6d0dc;margin-top:6px;padding-top:6px;border-top:1px solid #232d3b}' +
    '.k15-high{background:#1fd18b;color:#06110c}.k15-medium{background:#ffb648;color:#1a1204}.k15-low{background:#2b3748;color:#c6d0dc}.k15-s{display:block;font-size:10px;color:#93a1b3;font-weight:500}';
  var SHORT = { EURUSD: 'Euro / US dollar', GBPUSD: 'Pound / US dollar', USDJPY: 'US dollar / Yen', AUDUSD: 'Australian dollar', USDCAD: 'US dollar / Canadian', USDMXN: 'US dollar / Peso', US2Y: '2-year rate', US5Y: '5-year rate', US10Y: '10-year rate', US30Y: '30-year rate', WTI: 'WTI oil', NATGAS: 'Natural gas' };
  var CATS = [['crypto', 'Crypto'], ['commodities', 'Commodities'], ['fx', 'FX (currencies)'], ['treasuries', 'Treasuries (US rates)']];
  var G = null, B = null, got = 0, state = 'load', els = [];
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function getJ(u, ms) { var c = new AbortController(), t = setTimeout(function () { c.abort(); }, ms || 8000); return fetch(u, { signal: c.signal, cache: 'no-store' }).then(function (r) { clearTimeout(t); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }, function (e) { clearTimeout(t); throw e; }); }
  // our estimate of UP for the next round (same formula as scripts/kalshi15_board.mjs nextUp)
  function nextUp(upNow, nx) { if (!nx || nx.afterUp == null || nx.afterDown == null) return null; var p = upNow == null ? 0.5 : upNow / 100; return Math.round((p * nx.afterUp + (1 - p) * nx.afterDown) * 100); }
  function side(up) { return up >= 50 ? '<span class="k15-p k15-up">▲ UP ' + up + '%</span>' : '<span class="k15-p k15-dn">▼ DOWN ' + (100 - up) + '%</span>'; }
  function small(up) { return up >= 50 ? 'UP ' + up + '%' : 'DOWN ' + (100 - up) + '%'; }
  function appBoard() { try { if (typeof KF !== 'undefined' && KF && KF.board && KF.board.t) return KF.board; } catch (e) { } return null; }
  function row(k) { var now = Date.now() / 1000, r = B && (B.rows || []).filter(function (y) { return y.k === k; })[0]; return r && now < r.close ? r : null; }
  // what one line shows: now = our read (+ confidence, Kalshi small) or Kalshi's price; next = our estimate
  function val(x, kind) { var r = row(x.k), read = r ? (r.own != null ? r.own : r.up) : null;
    if (kind === 'next') { if (!B) return '<span class="k15-p k15-cl">…</span>'; var n = nextUp(read, x.next); return n == null ? '<span class="k15-p k15-cl">—</span>' : side(n); }
    if (!r || read == null) return '<span class="k15-p k15-cl">' + (B ? 'closed' : '…') + '</span>';
    if (r.own != null) return side(r.own) + '<span class="k15-cf k15-' + esc(r.conf || 'low') + '">' + (r.conf === 'high' ? 'HIGH' : r.conf === 'medium' ? 'MED' : 'LOW') + '</span>' + (r.up != null ? '<span class="k15-s">Kalshi ' + small(r.up) + '</span>' : '');
    return side(r.up) + '<span class="k15-s">Kalshi price</span>'; }
  function box(kind) { var rows = (G && G.rows) || [], h = '';
    CATS.forEach(function (c) { var L = rows.filter(function (x) { return x.cat === c[0]; }), m = L.filter(function (x) { return x.main; })[0]; if (!m) return;
      var by = function (g) { return L.filter(function (x) { return !x.main && x.lead && x.lead.group === g; }).sort(function (a, b) { return b.lead.same - a.lead.same; }); };
      var F = by('with'), O = by('opposite').concat(by('own')).concat(by('unknown')), mn = SHORT[m.k] || m.name;
      var line = function (x) { return '<div class="k15-r"><span class="k15-n">' + esc(SHORT[x.k] || x.name) + (x.lead.group === 'opposite' ? ' <span class="k15-tg">opposite</span>' : '') + '</span><span class="k15-v">' + val(x, kind) + '</span></div>'; };
      var colF = '<div><div class="k15-ch">Follow ' + esc(mn) + ' (' + F.length + ')</div>' + (F.map(line).join('') || '<div class="k15-dim">none</div>') + '</div>', colO = '<div><div class="k15-ch">Do not follow ' + esc(mn) + ' (' + O.length + ')</div>' + (O.map(line).join('') || '<div class="k15-dim">none</div>') + '</div>';
      h += '<div class="k15-cat"><div class="k15-ct">' + c[1] + '</div><div class="k15-main"><span>' + esc(mn) + ' <span class="k15-dim">main</span></span><span class="k15-v">' + val(m, kind) + '</span></div>' +
        (F.length && O.length ? '<div class="k15-cols">' + colF + colO + '</div>' : '<div class="k15-one">' + (F.length ? colF + '<div class="k15-ch" style="margin-top:6px">Do not follow ' + esc(mn) + ': none</div>' : '<div class="k15-ch">Follow ' + esc(mn) + ': none</div>' + colO) + '</div>') + '</div>'; });
    return h; }
  function record() { var R = B && B.rec, h = ''; if (R && R.h) { var parts = []; [10, 5, 2].forEach(function (L) { var x = R.h[L]; if (x && x.n >= 20) parts.push(L + ' min left: ours right ' + Math.round(x.o / x.n * 100) + ' of 100, Kalshi ' + Math.round(x.k / x.n * 100) + ' of 100 (' + x.n + ' rounds)'); });
      var c = R.conf || {}, cf = ['high', 'medium', 'low'].filter(function (k) { return c[k] && c[k].n >= 10; }).map(function (k) { return k.toUpperCase() + ' right ' + Math.round(c[k].r / c[k].n * 100) + ' of 100 (' + c[k].n + ')'; });
      h = parts.length ? '<b>Our read, checked live since ' + esc(R.since) + ':</b> ' + parts.join(' · ') + (cf.length ? '. By confidence (5 min left): ' + cf.join(', ') : '') + '. ' : '<b>Our read is being checked live</b> against every result since ' + esc(R.since) + ' (numbers appear after 20 rounds). '; }
    return h + t2Text(R); }
  // v13.21: the "last minute" formula runs next to the one on screen; same rule as scripts/kalshi15_own.mjs t2Verdict (2,000 new rounds)
  function t2Text(R) { if (!R) return ''; var why = 'it counts that Kalshi pays on the average price of the last minute, so it is surer late in a round';
    if (R.use === 2) return '<b>Sharper read in charge since ' + esc((R.sw && R.sw.day) || '') + ':</b> ' + why + '. It won on ' + ((R.sw && R.sw.n) || 0) + ' new rounds next to the old one. ';
    var T = R.t2, n = 0, need = 2000, sofar = ''; if (T && T.h) { n = Math.min.apply(null, [10, 5, 2].map(function (L) { return (T.h[L] && T.h[L].n) || 0; }));
      if (n >= 200) { var w = function (L) { var x = T.h[L]; return x.b < x.a ? '<span class="k15-up">ahead</span>' : '<span class="k15-dn">behind</span>'; }; sofar = ' So far it is ' + w(2) + ' with 2 minutes left, ' + w(5) + ' with 5 and ' + w(10) + ' with 10.'; } }
    if (n >= need) { var ok = T.h[5].b < T.h[5].a && T.h[2].b < T.h[2].a && T.h[10].b <= T.h[10].a * 1.005; if (!ok) return '<b>Sharper version tested on ' + n + ' new rounds: it did not win</b>, so the read stays as it is.' + sofar + ' '; }
    return '<b>Sharper version in test:</b> ' + why + '. Past test (6,421 Bitcoin rounds): fewer misses with 5 and 2 minutes left in 6 of 6 periods, a tie with 10 left. With 2 minutes left the read on screen said 75% where 86% happened; the sharper one said 75% where 78% happened. Now both run on every round: ' + n + ' of ' + need + ' new rounds checked.' + sofar + ' It takes over by itself only if it wins on those new rounds. Kalshi\'s own price was still the most accurate of the three. '; }
  // v13.26 OUR CALL (Salim Dec 25: "predict the close from our own confluences; I can see Kalshi's price in Kalshi"): the robot's BRK call for
  // THIS Bitcoin round (scripts/brk_call.mjs -> board.brk): UP / DOWN / no call, the confluences behind it, and its honest record.
  var CK = { pressure: ['buyers pressing', 'sellers pressing'], continuation: ['last candles going up', 'last candles going down'], trend: ['15-minute trend up', '15-minute trend down'], line: ['already above the target', 'already below the target'] };
  function callBox() { var c = B && B.brk, now = Date.now() / 1000; if (!c || !c.rec) return '';
    var live = c.close > now && now - c.t < 240, st = live ? c.state : 'wait', up = (c.side || c.lean) === 'up', big, sub = '', why = '';
    var ticks = function () { var o = []; if (c.zone) o.push('<span class="k15-ok">✓</span> ' + (c.zone.kind === 'supply' ? 'sellers\' zone $' + esc(c.zone.lo) + '–$' + esc(c.zone.hi) + ' broken upward' : 'buyers\' zone $' + esc(c.zone.lo) + '–$' + esc(c.zone.hi) + ' broken downward'));
      Object.keys(CK).forEach(function (k) { if (c.checks && k in c.checks) o.push((c.checks[k] ? '<span class="k15-ok">✓</span> ' : '<span class="k15-x">✗</span> ') + CK[k][up ? 0 : 1]); }); return o.join('<br>'); };
    if (st === 'call') { big = '<div class="k15-big ' + (up ? 'k15-up">▲ UP' : 'k15-dn">▼ DOWN') + '</div>'; sub = 'Grade ' + esc(c.grade || '') + ' · called in minute ' + esc(c.minute) + ' · Kalshi asked ' + Math.round(c.price * 100) + '¢ then'; why = ticks(); }
    else if (st === 'skip') { big = '<div class="k15-big k15-cl">NO CALL</div>'; sub = (c.ok != null ? 'Only ' + c.ok + ' of 4 agree' + (c.zone ? ' after the zone break' : '') + ': too close to a coin flip. ' : /stale/.test(c.skip || '') ? 'The break already bounced back. ' : '') + 'Skip this round.'; why = c.checks && c.lean ? ticks() : ''; }
    else if (st === 'looking') { big = '<div class="k15-big k15-cl">Looking…</div>'; sub = (c.lean ? 'Leaning ' + (up ? '<span class="k15-up">UP</span>' : '<span class="k15-dn">DOWN</span>') + (c.ok != null ? ', ' + c.ok + ' of 4 agree' : '') + ': not enough yet. ' : '') + 'A call is made between minute 2 and 10, or not at all.'; why = c.checks && c.lean ? ticks() : ''; }
    else { big = '<div class="k15-big k15-cl">Waiting</div>'; sub = !live && now - c.t >= 240 ? 'The robot has not sent this round yet (the page is about 1-2 minutes behind).' : 'The call comes between minute 2 and 10 of the round.'; }
    var R = c.rec, F = R.file, pct = function (a, b) { return b ? Math.round(a / b * 100) : 0; }, c1 = function (v) { return (v >= 0 ? '+' : '') + (v * 100).toFixed(1) + '¢'; };
    var rec = '<b>Honest record:</b> right <b>' + R.won + ' of ' + R.n + '</b> calls (' + pct(R.won, R.n) + ' of 100)' + (R.since ? ' since ' + esc(R.since) : '') + '.';
    if (F && F.n >= 30) rec += ' Last ' + F.n + ' calls: right ' + pct(F.won, F.n) + ' of 100, but Kalshi charged ' + Math.round(F.price * 100) + '¢ on average for our side, and with the fee that needs ' + Math.round(F.need * 100) + ' of 100 to break even: <b class="' + (F.per >= 0.005 ? 'k15-up' : F.per <= -0.005 ? 'k15-dn' : '') + '">' + c1(F.per) + ' per $1 contract</b> on paper.';
    if (R.grades) { var g = ['A', 'B', 'C'].filter(function (k) { return R.grades[k] && R.grades[k].n >= 10; }).map(function (k) { return k + ' ' + pct(R.grades[k].won, R.grades[k].n) + ' of 100 (' + R.grades[k].n + ')'; }); if (g.length) rec += ' By grade: ' + g.join(', ') + '.'; }
    if (R.last && R.last.length) rec += '<br>Last ' + R.last.length + ' calls: ' + R.last.map(function (x) { return '<span class="' + (x.w ? 'k15-ok">✓' : 'k15-x">✗') + '</span>'; }).join(' ');
    if (R.demo) rec += '<br>Real orders on the Kalshi DEMO account: ' + R.demo.won + ' of ' + R.demo.n + ' right' + (R.demo.pnl != null ? ', ' + (R.demo.pnl < 0 ? '-' : '+') + '$' + Math.abs(R.demo.pnl).toFixed(2) + ' (fake money)' : '') + '. Not ahead yet.';
    var fol = ((G && G.rows) || []).filter(function (x) { return x.cat === 'crypto' && !x.main && x.lead && x.lead.group === 'with'; }).sort(function (a, b) { return b.lead.same - a.lead.same; }).map(function (x) { return esc(x.k) + ' ' + Math.round(x.lead.same <= 1 ? x.lead.same * 100 : x.lead.same); });
    return '<div class="k15-mb k15-call"><div class="k15-mh"><span class="k15-mt">OUR CALL · Bitcoin</span><span class="k15-ck">ends in <span data-k15="mm">' + head().mm + '</span></span></div><div class="k15-dim">Where we think THIS round closes. From our own confluences, not from Kalshi\'s price.</div>' + big + '<div class="k15-dim">' + sub + '</div>' + (why ? '<div class="k15-why">' + why + '</div>' : '') +
      (fol.length ? '<div class="k15-dim" style="margin-top:6px">Coins that usually close the same way as Bitcoin (rounds out of 100): ' + fol.join(', ') + '.</div>' : '') + '<div class="k15-rec">' + rec + '</div></div>'; }
  function head() { var now = Date.now() / 1000, end = Math.ceil(now / 900) * 900, s = Math.max(0, Math.round(end - now)), mm = Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2), age = B && B.t ? Math.round(now - B.t) : null;
    var st = state === 'wait' ? 'Waiting for the robot server to send the numbers…' : !B ? (state === 'net' ? 'Cannot reach the numbers right now. Trying again…' : 'Loading…') : age > 300 ? '<span style="color:#ff4d5e">Numbers are ' + Math.round(age / 60) + ' min old</span>' : 'Updated ' + (age < 60 ? age + ' s' : Math.round(age / 60) + ' min') + ' ago';
    return { mm: mm, st: st }; }
  function draw() { if (!els.length) return; var H = head(), html;
    if (!G || !(G.rows || []).length) html = '<div class="k15"><div class="k15-mb"><div class="k15-mt">15-minute markets</div><div class="k15-dim">Loading…</div></div></div>';
    else html = '<div class="k15">' + callBox() + '<div class="k15-mb k15-now"><div class="k15-mh"><span class="k15-mt">WHERE PRICES STAND NOW</span><span class="k15-ck">ends in <span data-k15="mm">' + H.mm + '</span></span></div><div class="k15-dim"><span data-k15="st">' + H.st + '</span> · This part is NOT a prediction: it only shows which side of its target each market is on right now (Kalshi shows the same). The prediction is the call above.</div>' + box('now') + '</div>' +
      '<div class="k15-mb k15-nx"><div class="k15-mh"><span class="k15-mt">NEXT 15 MINUTES</span><span class="k15-ck">starts in <span data-k15="mm">' + H.mm + '</span></span></div><div class="k15-dim">Our estimate from the last 2 months of results. It stays close to 50%: the next round has no target yet and nobody knows it, so this is not a tip.</div>' + box('next') + '</div>' +
      '<div class="k15-dim" style="margin:-4px 2px 12px">' + record() + 'Our read = how far the real price is from the target, against the normal move for the time left. Past test on 6,067 Bitcoin rounds: right 70 of 100 with 10 minutes left, 81 with 5, 90 with 2; when it said 80%+ it was right 87 to 98 of 100. Confidence: HIGH = our chance 80%+ and Kalshi and Bitcoin agree; MED = 65%+ and Kalshi agrees. Tested against Kalshi\'s own price (v12.91): Kalshi is a little more accurate, and betting where we differ did not pay, so this is a second look, not a tip. "Follow" = same side as the main market in 65+ of 100 rounds.</div></div>';
    els.forEach(function (e) { e.innerHTML = html; }); }
  function tick() { var H = head(); els.forEach(function (e) { e.querySelectorAll('[data-k15="mm"]').forEach(function (n) { n.textContent = H.mm; }); var s = e.querySelector('[data-k15="st"]'); if (s) s.innerHTML = H.st; });
    var a = appBoard(); if (a && (!B || a.t > B.t)) { B = a; state = 'ok'; draw(); } }
  function loadGroups() { getJ('data/kalshi15_groups.json?t=' + Date.now()).then(function (j) { G = j; draw(); }, function () { }); }
  function loadLive() { if (document.hidden) return; var a = appBoard(); if (a && Date.now() / 1000 - a.t < 100) { B = a; state = 'ok'; got = Date.now(); draw(); return; }
    var use = function (f) { B = f.board || B; state = f.board ? 'ok' : 'wait'; got = Date.now(); draw(); };
    getJ('https://api.github.com/repos/salimsherzad/edge/contents/data/kalshi_flow.json?ref=live').then(function (j) { use(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(j.content.replace(/\n/g, '')), function (c) { return c.charCodeAt(0); })))); },
      function () { return getJ('https://raw.githubusercontent.com/salimsherzad/edge/live/data/kalshi_flow.json?t=' + Math.floor(Date.now() / 60000)).then(use, function () { state = B ? state : 'net'; draw(); }); }); }
  function mount() { els = [].slice.call(document.querySelectorAll('[data-k15-board]')); if (!els.length) return;
    if (!document.getElementById('k15css')) { var st = document.createElement('style'); st.id = 'k15css'; st.textContent = CSS; document.head.appendChild(st); }
    draw(); loadGroups(); setTimeout(loadLive, 1500); setInterval(tick, 1000); setInterval(loadLive, 75000); setInterval(loadGroups, 6 * 3600e3);
    document.addEventListener('visibilitychange', function () { if (!document.hidden && Date.now() - got > 30000) loadLive(); }); }
  if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount(); }
  if (typeof module !== 'undefined') module.exports = { nextUp: nextUp, t2Text: t2Text, callBox: callBox, _set: function (b, g) { B = b; G = g; } };
})();
