# Fable builder: target progress (Ultron (Fable) keeps this short list; each run continues from here)

## T6 Salim's Dec 14 requests (live message; do these before T1-T3, one per run)
- STOCK + COIN WATCH (new daily duty, also in data/team.md Mission): build scripts/watch.mjs in a daily workflow -> data/watch.json + a highlighted
  card in the app ("Worth a look · buy and hold"): (1) IPO calendar this week / next (free: api.nasdaq.com/api/ipo/calendar), (2) big, profitable
  companies far below their high (free prices; state the drop and why), (3) new coin listings on Coinbase (public products list, diff vs yesterday),
  (4) tokenized stocks news. Facts + source + the risk in one plain line each; "nothing good today" is valid; never a guaranteed tip. Keep a
  record of every idea shown and its price since (self-grading).
  DONE Dec 15 (v12.41, PR #31 + #32): scripts/watch.mjs + watch_lib.mjs as a step in news.yml AND sports.yml (GitHub starts the News robot only
  1-2 times a day; the server starts the Sports robot every 2 h); works only when watch.json is 5+ h old -> data/watch.json +
  data/watch_ledger.json (every idea, price first day vs now, vs SPY / BTC same day) + data/watch_state.json (Coinbase list).
  App: gold card "Worth a look · buy and hold" on the first screen. Stocks: 75 fixed big names (UNIVERSE), shown = profit last 12 months (Yahoo
  trailingNetIncome) and 25%+ below the 1-year high, 6 biggest drops, latest Yahoo headline. IPOs: Nasdaq calendar, SPAC shells left out.
  Coins: Coinbase product diff + 9 big coins vs 250-day high. Tokenized-share headlines (Google News RSS + crypto feeds). First run: 6 stocks
  (ORCL LRCX AMAT INTU LULU NOW), 0 real IPOs, coin list saved (395).
  NEXT check: watch.json 'updated' moves about every 6 h FROM GITHUB (first GitHub run not seen yet; Nasdaq / Yahoo may refuse GitHub's servers:
  then stocks.stale / ipos.stale = true -> move watch.mjs to the server loop); record shows from Dec 16 (watch.json record.stock); a new
  Coinbase listing appears in coins.rows. Ideas: wider stock list (Nasdaq screener, market cap), revenue growth next to profit, "why it
  fell" from more than one headline, new coins' age, a record chart.
  FIXED Dec 15 (v12.42, PR #33): scripts/news_timer.mjs in the server loop starts news.yml when its newest run is 60+ min old and the
  shared 'edge-data' queue is free (no Sports / Learning run going or queued). News box shows "Checked X ago" (red when 3+ h old).
- MORE TRADES (4-5 a day, 1h / 4h set-ups): the robot already makes 5.5 a day; the trading signals are about break-even without one Crowd trade.
  Work: find a SECOND signal that earns on 4-6 months (1h / 4h set-ups in research/trade_search.mjs + strategy library), test per the team rule,
  run it as its own practice stream. Do NOT raise the count with untested scalps (5-min scalper -$323, lab -$375, open scalps no edge).
  TRIED Dec 16 (v12.60, PR #48): THE ZONE RULE ON OTHER COINS (ETH / SOL / XRP, nothing tuned) as a second stream -> NO COIN PASSED, and the
  test exposed a counting error in EVERY Zone past test and in the robot's books: the exit check starts on the candle that filled the order,
  so a target touched BEFORE the fill counted as a win. research/zone_coins/test.mjs + scripts/zone_coins_lib.mjs (zoneTrades same: 'robot' /
  'm1' / 'close'; fetch.mjs + fetch_m1.mjs, nightly in learn.yml) -> data/zone_coins_test.json. A year, 6 periods: Bitcoin old count 74% won,
  +$50 a trade -> honest (1-minute replay of the fill candle) 61%, -$15 after $30 cost (+$15 before); ETH 0.0 bp, SOL -1.6, XRP -0.1 (cost 4 bp);
  501 of 765 same-candle "targets" were not real. ZONE HAS NO TESTED EDGE. Shipped: honest counting (zone_exit.mjs fillBarTarget with 1-minute
  candles, robot rebuilt list, app zoneCalc), red box on the Zone card, ready-meter row 'zonetest' (meter now x of 10).
  NEXT check: zone_coins_test.json 'updated' = today after the nightly learn run (step takes ~4 min; the 1-minute cache in
  research/zone_coins/data/*_m1.json.gz is committed once, new fill candles are fetched each night but not saved: if the step gets slow,
  save the cache from the workflow); robot.json summary.ready.rows has 'zonetest' after the server redeploys; live Zone trades no longer close
  "target" 15 min after a fill unless the candle closed past it.
  DONE Dec 17 (v12.61, PR #49): NEXT work (1). research/zone_coins/studies.mjs -> data/zone_studies.json (nightly step in learn.yml right
  after the honest test; app Zone card box "Where Zone made or lost money"; selftest). Honest count, BTC, a year, 6 periods, $30: Friday
  08-16 UTC 55 trades, 75% won, +$63 (old count 86%, +$129), periods -15 / -6 / +45 / +30 / +127 / +189, ahead of 99% of random picks ->
  passes the rule fixed before the run (profit overall, 4+ of 6 periods up, above 90% of random) -> 1.5x STAYS (found on the same year: past
  result only; live xp trades 0 so far). All other times -$20; London -$44 (0 of 6 up), weekend -$24 (0 of 6), Asia -$26, New York +$8
  (4 of 6), late -$11; heavy volume -$22, light -$3; trend A -$11 / B -$18. Gate: robot -$13,276 total vs spacing only -$14,527 vs every
  fill -$28,347 (gate stays). No group is up in every period. No robot rule changed.
  NEXT check: zone_studies.json 'updated' = today after the nightly learn run; expiry.live.n grows after a Friday 08-16 UTC Zone fill
  (first chance Dec 18); if expiry.keep ever turns false the selftest fails until EXPIRY_SIZE is set to 1 in engine.js (do that then).
  Ideas from the table (each needs its own test, fixed rule first, out-of-sample = data before Dec 2025 via research/fetch_old.mjs):
  Zone ONLY in the Friday window or only in New York hours as a smaller stream; skip London + weekends (both 0 of 6 periods up).
  NEXT work (in order; (1) is done, see above): (1) re-run the Zone studies that changed the robot with honest counting (zoneTrades same 'm1'): the Friday-expiry
  1.5x window (E.expiryWin), US-open, one-at-a-time, heavy-volume approach; undo the 1.5x size if the window fails; (2) look for what is
  still real: before cost Zone makes +$15 a trade vs about +$1 at random times, so a cheaper way in and out (maker orders both sides, a
  resting target order is already a maker fill) could leave a small edge: test with real Coinbase maker fees, never assume; (3) audit the
  other streams for the same error (any test whose exit loop starts on the entry candle: open_scalps_lib tradeAt, strategy_lib, scalper
  replay, lab); (4) the Kalshi bet on a Zone fill (kalshi_zone_bet.mjs) settles on Kalshi's result so it is not hit by this, but re-check.
  The second signal for "more trades" is still open: nothing tested so far earns after costs.
  DONE Dec 19 (v12.75, PR #60): NEXT work (3), the audit. Exit loops read: open_scalps_lib sim / tradeAt, strategy_library_test walk / fill,
  lab.mjs walk + ZL fills, rules_session_test = FINE (start on the next candle, or the entry candle only counts a stop). trade_search.mjs
  (Dec 4, source of lab streams zl15a / b / c) = SAME ERROR. research/zone_coins/variants.mjs re-runs it (old / sure = candle closes past
  the target / exact = 1-minute replay for strong zones + pen 0.05; exitOf got a longest-hold argument) -> data/zone_variants.json, nightly
  step in learn.yml after the studies (8 s), app Strategy lab box (zvHTML), selftest. A year, 6 periods, $30: all-periods-up 640 of 4,320 ->
  0 (minute-by-minute subset 207 of 720 -> 0); zl15a -$20, zl15b -$4 (70% won, was 82%), zl15c -$21; random times -$20 to -$70.
  Closest: far target (1.5 hourly moves) with the trend, up 5 of 6 (luck possible). Not re-done: crowd_variants limit rows, 'crowd' filter.
  NEXT check: zone_variants.json 'updated' = today after the nightly learn run (if missing: BTC.json.gz was not fetched by the step before).
  Still open here: (2) maker-fee test (zl15b is about +$26 a trade before cost: real Coinbase maker fees, resting target), (4) Kalshi Zone bet re-check.
  DONE Dec 21 (v12.86, PR #69): NEXT work (2), the maker-fee test. research/zone_coins/maker.mjs -> data/zone_maker.json (nightly step in
  learn.yml after the version search; maker_prev_year.json = the year before, computed once; app Strategy lab box zmHTML; selftest 203).
  The 4 shown versions only, strict resting fills (target only when price trades $5 through it, stop / 24 h exit $10 slippage), fee cases
  0.02% a side (reported US perp-style rate = verdict) / 0.01-0.02% / 0%-0.03% (non-US). NO VERSION PASSES. Before any fee: robot +$4,
  zl15a +$1, zl15b +$12, zl15c +$3 a trade this year (each up 3 of 6), and -$15 / -$9 / -$23 / -$36 the year before. At 0.02% a side
  (about $29 a round trip at this year's prices, so the flat $30 was fair): -$25 / -$28 / -$18 / -$26, year before -$56 / -$50 / -$64 / -$77.
  0% maker: only zl15b above zero (+$5, t 0.3), -$35 the year before. So the cost was NOT the whole loss ("+$26 before cost" was with
  touch targets and no slippage). Coinbase publishes no single maker rate for US futures (help pages: per-account fee schedule): cases
  are examples. Zone work (2) closed: no cheaper-order path. NEXT check: zone_maker.json 'updated' = today after the nightly learn run.
  Still open here: (4) Kalshi Zone bet re-check. The second signal for "more trades" is still open: nothing tested earns after costs.
  (4) CLOSED (seen Dec 26): the other Ultron re-checked it on Dec 21 (v12.89, research/kalshi_zone_bet.mjs honest price modes,
  kalshi_zone_parity.mjs): the Kalshi bet on a Zone fill is WATCH ONLY since then (robot.mjs KZONE_WATCH). Nothing left to do here.
  TRIED Dec 26 (v13.33, PR #108): SECOND SIGNAL, new family = coins against each other (weekly coin strength, Liu / Tsyvinski / Wu). scripts/xs_mom_lib.mjs
  + research/xs_momentum/test.mjs (+ fetch.mjs) -> data/xs_mom.json, nightly step in learn.yml, app Strategy lab box xsHTML, selftest 293. Rule fixed first:
  10 large Coinbase coins, Monday 00:00 UTC, long strongest fifth / short weakest fifth by the last 3 weeks, one week, 0.10% cost. 386 weeks Jul 2019 -
  Dec 2026: +118.3% of the weekly stake, t 0.92, thirds +95.3 / +24.4 / -1.3, last 104 weeks -32.0%, random 93.6% -> FAILS all four checks. NO EDGE.
  1 week +207.2% (t 1.88, last 104 -46.5%), 2 weeks +22.1%, 4 weeks +96.4% (last 104 -90.2%). Every version loses 41-62% in 2026 (the reverse works in
  2026 only: seen after the fact, NOT a rule). Forward count of the fixed rule from weeks starting Dec 28 (xs_mom.json forward). Also fixed: daily candle
  download had a one-day hole every 300 days and cut a coin short on a failed request (research/xs_momentum/fetch.mjs; daily_crypto.json has no holes now).
  NEXT check: xs_mom.json 'updated' = today after the nightly learn run (~16:40 UTC); forward.n = 1 after Jan 4. Families NOT tried yet for a second
  signal: Bitcoin vs stock-index futures at the US open (needs a free minute feed), funding-rate extremes on a multi-year file (fetch_oi_years.mjs has
  the data), weekly reversal among coins would need unseen data first (2027 weeks) before any test counts.
  TRIED Dec 27 (v13.42, PR #116): SECOND SIGNAL, family "funding-rate extremes" = bet AGAINST the crowd's fee. scripts/funding_ext_lib.mjs +
  research/funding_ext/fetch.mjs (Binance public monthly funding files data.binance.vision + OKX public history for the newest weeks ->
  data/funding_ext_cache.json.gz; fapi.binance.com answers 451 from US servers) + test.mjs -> data/funding_ext.json, nightly step in learn.yml after
  the daily candles (~1 min), app Strategy lab box fxHTML, selftest 328. Rule fixed first: 10 large coins, 00:00 UTC, fee per day over the 3 days
  before vs the coin's own 90 days before; SHORT under 10% as high or higher, LONG under 10% as low or lower; Coinbase open to next open, 0.10% a
  trade; pass = 3 thirds up, last 365 days up, t >= 2 by day, ahead of 95% of random days. Mar 2020 - Dec 2026, 5,637 trades: -1052.4% (before cost
  -488.7%), t -1.51, thirds -182.1 / -677.7 / -192.5, last year -94.1%, random 7.5% -> FAILS all four. NO EDGE. Bets UP +510.4%, bets DOWN -1562.7%
  (a high fee = a strong market, the crowd was right). 5% cut -994.7%, 20% -1897.6%, 3-day hold -2522.2%. With the crowd, same cost: -75.0% (after the
  fact, NOT a rule). Forward ledger (funding_ext.json ledger: a day is looked at once, signals never rewritten) from Dec 28.
  NEXT check: funding_ext.json 'updated' = today after the nightly learn run, ledger.days grows by 1 a night, first graded trades Dec 29-30; the
  Binance December file appears in early January (cache months +1; OKX payments in the cache fall from ~810). Do NOT try other cuts / holds / "longs
  only" on this data (fitting the past). Families still NOT tried: Bitcoin vs stock-index futures at the US open (needs a free minute feed).
  TRIED Dec 28 (v13.47, PR #120): SECOND SIGNAL, family "who is buying" = COINBASE PREMIUM (Bitcoin on Coinbase vs Binance, the gap traders follow).
  scripts/cb_premium_lib.mjs (premAt / series / read / trades / judge / luck / ledgerAdd) + research/cb_premium/fetch.mjs (free hourly candles:
  Coinbase BTC-USD + USDT-USD 300 a request, Binance BTCUSDT via data-api.binance.vision 1,000 a request, from Jul 1 2021 -> data/cb_premium_cache.json.gz
  590 KB; nightly re-reads only the last 3 days, ~3 s; first full download 90 s) + test.mjs -> data/cb_premium.json, nightly step in learn.yml after
  the funding step, app Strategy lab box cbpHTML (gap now + last 60 days + 4 versions + paper count), selftest 351. Rule fixed first: 00:00 UTC, average
  premium of the 24 h before vs the 90 days before; top 20% = UP one day, bottom 20% = DOWN; $30 per Bitcoin; pass = 3 thirds up, last 365 days up,
  t >= 2, ahead of 95% of random days. Sep 2021 - Dec 2026, 771 trades: -34.7% (before cost +17.3%), won 46%, t -0.46, thirds -64.1 / -15.0 / +44.4,
  last year +29.1, random 59% -> FAIL (thirds, t, random). NO EDGE. 10% cut -11.9%; sign only +50.7% (t 0.41, random 91%); every 4 h held 4 h -200.7%
  after cost but +129.5% before (0.03% a trade vs 0.06% cost, random 94.9%): the gap carries a tiny short-horizon push, far under a taker's cost.
  Opposite bets -69.4%. Forward ledger from Dec 29 (cb_premium.json ledger: a day is looked at once, never rewritten).
  NEXT check: cb_premium.json 'updated' = today after the nightly learn run (~16:30 UTC), ledger.days has 2026-12-29 on the Dec 29 night run, first
  graded trade Dec 30-31 (only on an unusual day: ~40% of days); cache file grows by 24 hours a night; if Binance or Coinbase refuse GitHub's servers
  the step prints STALE and the test runs on the saved hours ('to' stops moving: then move the fetch to the server). NOT in the robot check yet
  (health_lib PARTS): add L('data/cb_premium.json') once it has run a week of nights (the replay test reads the run history). Do NOT try other
  cuts / windows / "2024 + 2026 only" on this data (fitting the past). The 4-hour before-cost push is only worth a look with RESTING orders (no
  taker cost) and would need its own fixed rule + fill-honest test (see zone_maker / rest_lab: fills are the bad ones). Families still NOT tried:
  Bitcoin vs stock-index futures at the US open (needs a free minute feed); stablecoin supply / ETF flow days (needs a free daily source).
- SIZE GROWS WITH THE BALANCE + READY METER: DONE Dec 15 (v12.43, PR #34). scripts/ready_lib.mjs (readyMeter: go-live list + stricter checks:
  profit without the best trade, live signals together, each live signal 20+ trades and in profit without its best) -> robot.mjs writes
  summary.ready every run (try/catch); app Trade tab > Coinbase robot box: "Ready for real money?" bar + rows + "Trade size grows with the
  balance" (risk is 2% since Dec 12, not 1%; app note fixed). First read: NOT READY, 6 of 9 (59 clean trades, +$109.58; without the best
  trade -$1.48; Zone -$64.11; Crowd 11 trades, 9 more needed).
  NEXT check: robot.json summary.ready.at moves every run (if missing the server did not pick up the new robot.mjs; the app then works it out
  itself, so the box still shows). Open: test 1% vs 2% vs "whole balance, no leverage" on the 6-month sim (research/, numbers on the box);
  the meter's "no trade lost track of" row only sees robot.json 'dropped' (robot errors / Vision objections stay in the nightly summary).
- KALSHI ("coffee" in Salim's voice message, to be confirmed): losing in every form, no tested edge. If Salim confirms: fold the Kalshi boxes
  away behind one "Kalshi (paused, no edge found)" line, stop the paper bet streams, keep the cheap nightly tests. Never delete.

## SALIM'S COMBO RULES (Dec 16, live messages; every run that touches the combos follows these)
- Combos: 25 to 50 legs per pair of games, whatever number fits the games; safest legs; updated in place (never rebuilt), only what changed.
- Stats: points, rebounds, assists, PRA; threes only when confident; blocks / steals only when very sure. Many targets per player, YES and NO.
- Pattern first: what he does on a normal day (his daily level on the graph, NOT an average carried by a few big nights), how many times he
  reached the target this season, when he last went the other way, is he due low or high, his role / position tonight.
- Skip boom-or-bust players (bad 2-3 days, then one huge night) unless his position / role really changed. Up-down-up-down is a pattern, fine.
- Sportsbook odds 2-3 hours before the game carry information (which side leans); Salim will also send screenshots of odds and of his combos:
  check every leg, say which to drop and why.
- Do not go too low on players who reliably perform; go low on the ones that need the room. Keep the leg count up.
- Dec 16 (v12.52): NO WEAKER LEGS (Salim: "if you are not sure, skip it"). Combos = tier-1 legs only, shorter than 25 when the games do not
  have 25. Past test: 16.3 legs, all hit 37.1% (said 34.4%), legs 94.0%; padded to 25 it was 16.3%. Far lines (Kalshi ask <= 2c / >= 99c) were
  dropped by value.mjs: now saved as kalshi_props.far and used. DISTANCE TABLE (research/nba_prob/far_line_test.mjs -> FAR in
  kalshi_combo_lib.mjs): half his number = 93% (pts); 99% needs NO at 2.5x (pts, pra) / 3x (reb) / 4x (ast) or YES at 0.25x. Kalshi's usual
  lines stop near 1.6x (pts), 1.3x (pra), 2x (reb), 2.2x (ast), so most listed legs top out at 92-96%: say this when he asks for 50 legs.
  NEXT: check kalshi_props.farLines > 0 near tip and legs carry far:1; use the SPORTSBOOK line (not the model's exp) as the ratio base when
  book_props has it; he sends FanDuel screenshots: answer with the table (YES <= 0.33-0.4x the line, NO >= 2-2.5x).
- Dec 16 (v12.53): TEAMS (Salim: "if a team is shaky, ignore it or take only players you are sure about"). teamFlags: short (2+ usual
  players out), blowout (spread 10+), b2b. Legs from short / blowout teams need 95%+ (SHAKY_BAR). Past test: t1 legs steady teams 94.5% vs
  shaky 93.4%; b2b 94.1% (no effect, not used); with the bar: legs 94.6% (was 94.0%), combos 10.7 legs all hit 56.2% (was 16.3 legs 37.1%),
  up in all 6 periods. Pairs now average ~11 legs, so a DAY group ("All games tonight", group.day = 1, top 25 / 37 / 50 of every open game,
  one per day, frozen at the first tip) gives him 25-50 sure legs. Star = the 25 surest. NEXT: grade the first day group; past test of the
  day combo (top 25 of a whole night: expected ~40%); Salim asks single legs by chat: answer from prob.json + the distance table, short.
- Dec 16 (v12.59, PR #47): DAY COMBO PAST TEST (was the NEXT above). research/nba_prob/combo_test.mjs now also tests "All games tonight"
  (10 / 15 / 25 / 37 / 50 surest normal legs of a night with 3+ games, walk-forward, nightly in learn.yml) -> kalshi_combo_test.json 'day' ->
  kalshi_combo.json past.day -> box inside the open day combo. 180 nights: 10 legs all hit 62.7% (said 66.0%), 15 legs 46.2%, 25 legs 31.3%
  (said 28.7%; season-record control 24.5%, control ahead in 1 of 5 periods), 37 legs 19.1%, 50 legs 5.8%; legs 95.2%; 25 legs missed by
  exactly one on 32% of nights. So ~1 night in 3 for 25 legs, NOT 40%. Day combo has its own live record (record.day); YES / NO leg count fixed.
  NEXT: after the next sports run kalshi_combo.json has past.day (5 rows) and record.day; first graded day group (Dec 16 night) shows as
  "All games, 25 legs: won x of 1". Ideas: the far lines (2c / 99c) are not in the past test (needs a wider GRID + the distance table);
  a "10 surest of the night" size in the app if Salim wants a combo that wins most nights (62.7%).
- TESTED so far (be honest with him): safety flags (boom, recent miss, small target, jumpy stat / minutes, seen before) are real at the leg level
  (no flag 93.6% vs flagged 90.9%, 24,538 legs) but ranking on them did not lift the 25-leg combo (16.3% -> 16.4%): shown as warnings only.
  "Due low after a big game" is not in the data (model input last1 +0.04 to +0.06, Dec 13 test). Past season: 25 legs all hit 16%, 37 legs 5%,
  50 legs 3%; single legs 92%. NEXT ideas to test: his median instead of mean as a model input; target distance from his 10th-percentile game;
  a pre-tip run (about 45 min before) for confirmed lineups and final sportsbook odds; pr / pa / ra lines; closer targets for steady players
  (better payout at the same chance).

## T7 Kalshi safest combos (Salim, Dec 15 live message)
- DONE Dec 15 (v12.44, PR #35): scripts/kalshi_combo.mjs + kalshi_combo_lib.mjs in the sports robot (before the Kalshi ticket lab) ->
  data/sports/kalshi_combo.json + kalshi_combo_ledger.json; app Sports > NBA > "Kalshi safest combos" (game > team > player > YES / NO targets).
  Legs: model 93%+ AND season log agrees AND not on injury report AND Kalshi price within 10 pts. Pairs of games, sizes Safest 8 / 16 / Max 36,
  frozen inside 2.5 h of the first tip, graded from the tracker (DNP = void). PAPER. 2 priced days: 95%+ legs hit 98% (225), 90-95% 91%.
- DONE Dec 15 (v12.45, PR #36): PAST-SEASON TEST (was NEXT 2 + 4). research/nba_prob/combo_test.mjs (walk-forward, robot's own combo code, price
  check neutral) -> data/sports/kalshi_combo_test.json, nightly in learn.yml; kalshi_combo.mjs carries it into kalshi_combo.json 'past'; app shows
  "Tested on the past season" + a "Price check" line per combo (said / cost). 222 days: Safest 8 all-hit 69.7% (said 70.8%, independent 71.2%:
  legs moving together costs ~1.5 pts, no correction needed), 16 legs 53.9% (said 54.1%), control from season records 59.8% / 33.9% (model ahead
  5 of 6 periods). Legs 5,779, all NO, 95.0%. Break-even leg price 94.8c, live legs 95-96c -> $1 brings back $0.94-0.96: SAFE, NO EDGE.
- DONE Dec 16 (v12.46, PR #37): SPORTSBOOK third opinion (Salim: "the side the odds lean to"). scripts/book_props.mjs (DraftKings over/under
  lines + both prices, free via ESPN core odds/100/propBets, on game day only) -> data/sports/book_props.json; combo legs need the book-slid
  chance >= 90%, chance shown = lower of model / book; app shows the book line per leg. Forward record only (no saved book history).
  NEXT for it: check book_props.json count > 0 on a game day and legs carry 'book'; save graded book lines daily (like prob_prices) so a
  test can say whether the book check improves hit rate; try the book line as a model input (T1).
- DONE Dec 16 (v12.47, PR #38, Salim: "25 to 50 legs, not less; update every 2 hours; sportsbook under -> best NO"): sizes c25 / c37 / c50;
  tier 1 legs 90%+ (strict log check), tier 2 fill-ins 85-90% only after tier 1 runs out (marked 'weaker', counted as combo.weak); threes added;
  6 legs a player; rebuilt every run until the first tip (no early freeze); leg.book.agrees + lean shown. Dec 15 data: 34 tier-1 + 39 tier-2 legs
  from 2 games -> 25 legs 21% all-hit, 37 legs 7%, 50 legs 1.6%. The Dec 15 combo (old sizes s8 / m16) is graded but not in the new size record.
  NEXT for it: first graded day under new sizes; hit rate of tier 2 vs tier 1 legs in the ledger (if tier 2 is under ~88%, tell Salim the number);
  a sports-robot run ~45 min before the first tip (server timer) so the final combo has confirmed lineups.
- NEXT: (1) check the first graded day (ledger record.sizes; Dec 15 pair froze at the 03:25Z run) and that kalshi_combo.json has 'past' after the
  next sports run and kalshi_combo_test.json 'updated' = today after the nightly learn run (09:23 UTC); (2) the only way these combos earn is
  CHEAPER legs: rank legs by chance / cost and build a "best value" size from legs priced under their fair price (test on data/sports/prob_prices
  once 5+ days exist), and watch prices earlier in the day (are legs cheaper in the morning?); (3) add tpm and pr / pa / ra lines; (4) the
  listed-line range in the test is from one day (Dec 15): re-measure from kalshi_props after a week; (5) read Kalshi's real combo price if the
  API exposes it; (6) Salim wants "100%": never claim it, show the record.

## T9 Salim's Dec 23 plan (live messages; real money from Friday Dec 25 is HIS call - nothing real is built yet)
- ACCOUNTS: Kalshi real connected on GitHub ($0, check 14:23 UTC; key reader fixed v13.06, PR #85), Coinbase connected ($0.01), demo $100.62.
  He is adding the real keys on Railway (KALSHI_KEY_ID / KALSHI_PRIVATE_KEY new; COINBASE_* update): check data/connect_server.json
  kalshi.status = 'connected'. He pasted both real keys into the chat: never use, print or store them.
- HIS PLAN: BRK stays (10% of balance, improve only with changes proven on past prices, never swap it out); BRK on demo with real orders
  (built, see T5 below); 15-MINUTE COMBOS as the main focus (5-20 legs, 3-5 tickets every window, crypto / Treasuries / FX / commodities,
  5-20% of the balance); 3-5 Coinbase trades a day or scalps; $100 on each real account from Friday. His plan text was cut off at item 2.
- COMBOS, PAPER: DONE Dec 23 (v13.07, PR #86). scripts/combo15_lib.mjs (GROUPS crypto / rates / metals / energy / fx / index = 28 series; RULE
  minutes 4-7, favored side 55-93c, spread <= 6c, 5% stake; styles FAV / CRYPTO / MACRO / MIX; cheap price = product of leg asks, dear = min
  leg ask) + scripts/combo15.mjs on the server loop -> data/combo15.json (windows[], tot per style, follow table, summary). App: purple box
  "15-minute combos (paper test)". Kalshi lists these series as combo legs (collections KXMVECROSSCATEGORY-R: every leg must win;
  KXMVECROSSCATEGORY-1MISS-R: 3-20 legs, one may miss). Combos are RFQ: NO public price.
  Past link check research/kalshi_lab/combo15_follow.mjs (results only, ~2,000 windows each): all 4 Treasuries same way 73.8%, 5 metals 51.8%,
  3 energy 48.4%, 6 currencies 22.7%, 9 coins 36.0%; oil / gas vs gold ~51% (own group).
  Dec 23 later: BRK DEMO LIVE (first order 15:17 UTC, 13 @ 72c filled; by 15:55: 3 sent, 3 filled, 1 won 1 lost, demo $85.79; tracked
  bal 85.49 = books agree). v13.06 key-reader fix BROKE robot demo signing 14:22-15:20 UTC (comment swallowed a line; fixed v13.08, PR #87;
  selftest now RUNS both key readers). Real Kalshi connected on server too after Salim made a new key (the old ID was pasted 2 chars short).
  SALIM (live, Dec 23): NO real-money betting until he says start; keep demo + paper; wants combos tried on the demo; wants 4+ Coinbase
  trades a day (scalps OK). Coinbase practice now: 71 trades in 19 days (3.7 a day), only 9 in the last 7 days since Zone was retired.
  DEMO QUOTES: DONE (v13.09, PR #88): scripts/combo15_demo.mjs asks the DEMO exchange for a quote on up to 3 tickets a window (create MVE
  market in KXMVECROSSCATEGORY-R, POST /communications/rfqs $3, GET quotes after 7 s, DELETE rfq); NO accept yet. ticket.demo = { market,
  book, rfq, quotes, price = 1 - best no_bid, err }, summary.demoQ { asked, answered, refused, lastErr }.
  FIRST THING NEXT RUN: read data/combo15.json summary.demoQ + a ticket's demo: (a) refused -> read demo.err, fix the call (selected_markets
  shape, signing path, collection ticker); (b) asked but never answered after a day -> demo has no makers: tell Salim plainly, the only
  real price source is the real exchange (an RFQ there commits no money but is activity on his real account: ASK FIRST); (c) answered ->
  build accept (PUT /communications/rfqs/{rfq}/quotes/{id}/accept { accepted_side }; verify the side from GET /portfolio/fills on demo
  before trusting it), size 5% of demo balance a ticket, max 3 tickets a window, own demo ledger separate from BRK's.
  DEMO COMBO BETS LIVE (v13.10, PR #89): demo answered (fixed 45 / 55 on every ticket = a practice price). accepted_side 'no' leaves us
  holding YES: CONFIRMED by the fill record 16:35 UTC (2 bets, side yes, 2.13 contracts at 45c each). $1 a ticket, max 3 a window, pause
  under $40 demo balance. data/combo15.json demoBets { sent, filled, settled, won, pnl }. BRK demo at 16:36 UTC: 6 sent, 3 filled (2 won,
  1 lost, -$1.97), 2 CANCELLED UNFILLED (the paper version counted them as filled: first fill-honesty evidence, but demo books are thin).
  SALIM (live, later): free hand on demo + paper: any number of combo styles and legs, any Kalshi category with a short wait (minutes /
  hours, not days), sports tickets on demo if possible, more Coinbase trades; "just make money"; work with Vision. Real money stays OFF.
  PAST TEST WITH PRICES + SHORT STYLES: DONE Dec 23 (v13.11, PR #90) = NEXT BUILDS (a) + (c). research/kalshi_lab/combo15_past.mjs (nightly
  step in learn.yml, 25 min limit; cache data/combo15_past_cache.json.gz is in data/ so the workflow keeps it and fetches only new windows;
  Kalshi counts candles as markets x minutes per request, max 10,000) -> data/combo15_past.json; app combo box "Past test with real prices".
  Same buildTickets on Kalshi's bid / ask at minute 5, real results, 4,455 windows Oct 22 - Dec 23, 6 periods, fee in:
  FAV 10.1 legs won 19.1% (cheap 8.3c, break-even 18.1c, dear 64.5c, room 14.5%); CRYPTO 7 legs 44.4% (14.1 / 42.7 / 62.7c, room 58.1%, worst
  period 53.8%); MACRO 25.2% (room 23.7%); MIX 13.3 legs 16.3% (room 17.8%); TOP5 48.5% (37.4 / 46.8 / 75.6c, room 22.3%); TOP8 31.2%
  (room 19.8%); RATES 3.6 legs 62.9% (36.6 / 61.2 / 68.1c, room 79.1%, worst 58.9%). SINGLE LEGS at the ask: 54,213, 72.5c, won 71.9% =
  -2.8c per $1, negative in all 6 periods = legs priced right. Bar fixed before the run (300+ tickets, room >= 25%, >= 10% every period):
  CRYPTO + RATES "worth a real quote". NOT AN EDGE: room = how much the legs move together; a maker who prices that in leaves nothing.
  New paper styles TOP5 / TOP8 / RATES (ids appended, records from zero; demo bets still take the first 3 tickets = FAV, CRYPTO, MACRO).
  NEXT check: combo15.json summary.rows has 7 styles after the server redeploys (RATES only in Treasury hours); combo15_past.json 'updated'
  = today after the nightly learn run and the cache grows by ~96 windows. NEXT work: (1) ASK SALIM for one real-exchange quote on a CRYPTO
  and a RATES ticket (commits no money; the only number that settles it: under 42.7c / 61.2c = worth a paper record at real quotes);
  (2) point the demo bets at CRYPTO / RATES / TOP5 instead of FAV / MACRO (practice only, demo price is a fixed 45c); (3) one-leg-miss
  price fence (miss1 rates are in the file: CRYPTO 15.6%, RATES 9.7%).
  DEMO BOOKS: DONE Dec 23 (v13.12, PR #91). Combos have their OWN BUDGET: at most $25 of the demo money lost in total (combo15_demo.mjs
  BUDGET_USD, budgetLeft = 25 + demoBets.pnl - openUsd; account floor $5), so they no longer restart whenever BRK wins the balance back
  over $40. Demo bets only on DEMO_STYLES RATES / CRYPTO / TOP5 (= NEXT work (2) done). LATE FILLS: a bet with no fill at the first look is
  re-read once 2+ min later (lateFill, bet.re / bet.late). tools.mjs demoBooks -> robot.json brkNow.demo.books { start, brk, brkOpen,
  combos, combosOpen, expect, kalshi, gap }; app box "Where the demo money is" + budget line in the combo box. At ship: gap -$1.83
  (theory: 2 unseen combo fills of the 20:15 UTC window). NEXT check: brkNow.demo.books exists and |gap| < 0.5 after the server redeploys;
  if the gap stays, read BRK fees (demoFill.pnl fee = formula, not Kalshi's fee_cost) and BRK bets settled on paper but without demoFill
  (neither reserved nor counted in brkDemoBal). demoBets.left falls by $1 a lost bet and combos stop at 0 for good unless they win.
  BRK DEMO CHECK: DONE Dec 23 (v13.13, PR #92). tools.mjs brkDemoRow / brkDemoAdd / brkDemoCheck -> robot.json brkNow.demo.check { n, won,
  wonPct, need, full / part / none / miss { n, won }, refused, demoPnl, allPnl, missCost, result early / losing / winning, fills early /
  few / picky / fair }; trimmed bets kept in brkDemo.goneCheck; app box "Same bets: paper vs demo" (brkDemoCheckHTML); selftest 258.
  RULE FIXED (BRK_DEMO_BAR, do NOT change): 30 orders; fills judged at 10+ not-full orders; picky = +15 points vs full fills.
  First read: 32 bets, 16 won (50%), need 65.9%; full 12 of 28, not full 4 of 4 won; all-filled -$51.33 vs demo -$66.13 (missed $14.80).
  NEXT check: brkNow.demo.check exists after the server redeploys and n grows with every settled BRK demo bet; fills verdict at miss.n = 10.
  Demo account is nearly empty (Kalshi $7.20; BRK share $31.11 because combos spent $24.74 of the same account): BRK demo orders (~$3)
  will be refused or shrunk soon -> 'refused' count rises; Salim must add demo funds for the test to go on (tell him; his call).
  Books gap now +$0.83 (still over 0.5): not explained; fee formula vs Kalshi's fee_cost is the next thing to read.
  DEMO AUDIT: DONE Dec 24 (v13.16, PR #94). scripts/demo_audit_lib.mjs (fillRow / settleRow / booksBrk / booksCombo / remember / audit) +
  scripts/demo_audit.mjs as a server-loop step (once per 15-min window, minutes 8-14; GET fills + settlements + balance on the DEMO host via
  combo15_demo.mjs demoGet; nothing sent) -> data/demo_audit.json { balance, expect, ownGap, kalshi / books / diff per brk / combo / other,
  counts match / differ / unknown / missing / waiting, rows (15 newest differing bets with 'why'), mem (books of trimmed bets), err }.
  App: "Where the demo money is" > "Bet-by-bet check with Kalshi's own record". tools.demoBooks got a 3rd argument (late = stake of an order
  sent after the balance read): the old box showed that order as a gap. Found from 76 saved robot.json copies: books matched to 3c at
  21:42 UTC Dec 23, then -$3.12 (01:05) and +$5.48 (07:13) at quiet moments; real gap at 11:05 UTC = +$5.88 (shown +$10.32). Combo theory
  of v13.15 NOT confirmed (29 of 29 have kres, differ 0). SUSPECT (not proven): BRK order 02:19 UTC Dec 24 (4 NO at 69c) is "refused" in the
  books but the balance fell exactly $2.76 and rose exactly $4.00 after the close = +$1.24.
  FIRST LIVE AUDIT 11:38 UTC Dec 24 (the read WORKS; v13.17, PR #95 counts price / fee-only bets apart as counts.price / diff.price): 96 fills,
  81 markets, 80 settled; Kalshi's lists explain the balance to 1c (expect $22.51, balance $22.52, ownGap 0.01). Books $5.91 LOW: BRK by
  Kalshi -$51.12 vs books -$56.00 (+$4.88: fills below the shown ask, maker fills with no fee; fees paid $4.22 in all), combos equal
  (-$24.74), 3 MARKETS WITH FILLS NOT IN THE BOOKS (+$1.03; e.g. KXBTC15M-26DEC240145-45, 7 NO, +$3.03) and one market filled 10 where the
  books have an order of 4 (KXBTC15M-26DEC232330-30). = the robot sent orders it has no note of.
  NEXT WORK HERE (do before anything with real money; it is robot.mjs order code, demo host only, so test it with fake Kalshi answers in
  the selftest): (1) find how an order leaves no note: server restart between demoOrder and the save (compare the missing markets' times
  with the Railway deployments list, as in T4 Dec 21), or two BRK passes in one window; (2) ADOPT: when the audit lists a fill in a BTC
  15-minute market the books do not have, write it into the BRK demo record (flag adopted: 1) so the bankroll and the paper-vs-demo check
  count it; (3) demoFill takes Kalshi's real average fill price and fee (order lookup: taker_fill_cost / maker_fill_cost / fees, or the
  audit's per-market cost) instead of the shown ask + formula fee; (4) the 02:19 UTC "refused" order: see whether it is one of the 3.
  BOOKS = KALSHI'S NUMBERS: DONE Dec 24 (v13.20, PR #97) = NEXT WORK (2) + (3) ((1) was found + fixed by Ultron in v13.18; (4) the 02:19 UTC
  "refused" order is the Dec 23 21:30 market row, taken in by this). Audit writes 'mk' (per settled KXBTC15M market: cls, side, n, both,
  cost, fee, k = dollars by Kalshi, orders, t; newest 400) + 'fixed' { n, usd, adopted, adoptedUsd }. robot.mjs (before the 600-bet trim)
  calls TOOLS.demoTrue(bets, mk, brkDemo): settled BRK demo bet -> demoFill.pnl / filled = Kalshi's, old number in demoFill.shown, k: 1;
  an order the books lack -> adopted: 1 (a "refused" bet gets the found order id); a Bitcoin market with no bet -> brkDemo.adopt[ticker] +
  adoptPnl (in brkDemoBal and brkNow.demo.pnl). Left alone: both sides held, other side, not graded, other streams, combo markets (the 2
  unknown MVE combo fills, -$1 each, stay on the audit list: combo books are combo15_demo's). Dry run on today's robot.json with the 8
  listed Bitcoin rows: 7 set, 1 taken in, bankroll $27.00 -> $26.59. Selftest 269.
  NEXT check (first run after the server redeploys): demo_audit.json has 'mk' and, one robot run later, fixed.n ~70 with counts.price ~0,
  counts.differ 0, counts.unknown 2 (the combo fills); brkNow.demo.books.gap near -$2 (those 2 combos); robot.json brkDemo.adopt has
  KXBTC15M-26DEC240145-45. If fixed.n stays 0: server log line 'BRK demo books' / 'demo books error'. If a NEW adopted bet appears after
  Dec 24 15:20 UTC the double-order fix (v13.18) has a hole: read that market's orders. Open: combo15_demo books for the 2 unknown fills.
  ORDERS FORGOTTEN AT A RESTART: DONE Dec 25 (v13.22, PR #99). Read the 2 markets adopted after v13.18 (17:30 ET Dec 24 = 22:15 UTC window,
  +$0.42; 23:30 ET = 04:15 UTC Dec 25 window, -$3.13): ONE order each (no double; v13.18 holds), the bet was missing from the books. Cause:
  robot.mjs writes robot.json on the server disk after an order, but the server pushed it to GitHub only on a trade change / every 15 min,
  and a restart reloads GitHub's copy. Restart 1 = PR #97 merged 22:20:08 UTC (code merge = redeploy); restart 2 ~04:20 UTC had NO code
  commit (server saves 04:09 -> 04:35): cause unknown (Railway itself? stall guard? no server log in the repo). Fix: scripts/demo_save.mjs
  (demoPrint = newest bet with a demo order id; demoOrderNew) + server/run.mjs pushes right after the robot run when a new order went out
  (commit message "Robot update (server: demo order)"), 20 s apart from a trade save. Selftest 271.
  NEXT check: commits "Robot update (server: demo order)" appear (one per demo order, ~40 a day; watch GitHub Pages builds stay under ~10
  an hour: if builds fail, save only data/robot.json in that push or batch); demo_audit fixed.adopted stays 10 and brkDemo.adopt 3 markets
  across the next redeploys. BUILDERS: merge code PRs in minutes 11-14 of a 15-minute round (bets go out in minutes 2-10). Open: why the
  server restarted at ~04:20 UTC Dec 25 with no code change (count gaps > 20 min between "Robot update (server)" commits each run).
  IF THE AUDIT FILE LOOKS WRONG, read data/demo_audit.json: (a) missing -> server did not
  redeploy or has no demo keys (server log line 'demo audit'); (b) err 'fills not read' -> read the status in err, fix the path / query
  (min_ts is sent in seconds; limit 500; cursor); (c) fills = 0 but bets exist -> min_ts unit or the side fields: check fillRow against one
  raw fill; (d) rows listed -> fix the CAUSE in robot.mjs (demoOrder answer read as refused although the order went in? demoFill using the
  shown ask instead of the real fill price / fee?) and let demoFill take Kalshi's numbers; (e) ownGap not ~0 with no rows -> money moved
  that is no bet (shard transfer, top-up) or settlement fee: read one raw settlement. The same audit can read the REAL account later
  (read only) once Salim starts real bets: needs his OK and a host switch, do not build before he says so.
  NEXT BUILDS (one per run): (a) more paper styles side by side: 5 / 8 / 12 / 20 legs, Treasuries-only, one-leg-miss; (b) sports tickets on
  demo through the same RFQ steps (kalshi_combo.mjs legs -> KXMVESPORTSMULTIGAMEEXTENDED-R); (c) past test WITH prices for the combo styles
  (Kalshi 1-min candles at minute 5); (d) Coinbase second signal, tested; (e) real-exchange quote only with Salim's OK.
  COINBASE MORE TRADES (his ask today, see T6 "MORE TRADES"): scalpers tested so far all lost; next real piece = a second tested
  signal on 1h / 15m with its own practice stream; do NOT raise the count with untested trades.
  NEXT (in order): (1) check data/combo15.json grows by ~96 windows a day, tickets graded, summary.rows filled; the server's Kalshi reads
  are paced 220 ms: if "too many requests" shows in other labs, slow it. (2) REAL QUOTES: ask the demo exchange for a combo quote (RFQ on
  demo-api, demo keys on the server only) for each paper ticket and save it next to cheap / dear: that is the number that decides everything.
  If demo has no market makers quoting, say so and ask Salim before any RFQ on the real account. (3) Past test WITH prices: Kalshi 1-min
  candles at minute 5 for the 28 series (history), walk-forward joint hit rate per style vs the cheap / dear prices. (4) One-leg-miss
  tickets as their own styles (summary already counts miss1). (5) BRK-led coin ticket (BRK side + coins that follow). (6) Only after (2)
  shows a quote below the measured hit rate on new days: demo combo orders; real money stays Salim's switch, small, with a daily loss stop.
## T5 Salim's Dec 12 requests (added by Ultron; do these first)
- BRK ON THE KALSHI DEMO ACCOUNT: DONE Dec 23 (v13.05, PR #84; Salim live Dec 23: "$100 in the demo, same rules and sizing as BRK paper, 10% of
  the demo balance per bet, real orders in the demo Portfolio within 4 hours; keep BRK, improve it only with changes proven on past prices,
  never swap it for another strategy"). scripts/robot.mjs BRK block: bet.demo = demoOrder({ ...bet, n: nd, demoFor: 'BRK' }), nd = 10% of
  the demo bankroll / ask; bankroll = L.brkDemo.start (balance at first bet, $100.62) + confirmed demoFill.pnl - open demo stakes
  (TOOLS.brkDemoBal); demoOrder sends ONLY for demoFor 'BRK' (other streams paper only); demoFill grades against demo.n; L.brkNow.demo ->
  summary.kalshiBrk.demo -> BRK card line "Same bets on the Kalshi demo account". Connection check 12:58 UTC: demo connected, $100.62.
  NEXT check (first thing next run): data/robot.json brkNow.demo.sent > 0 and the newest BRK bet's demo.status = 'placed on Kalshi demo'
  (if 'demo order refused': read demo.why; 'insufficient_shard_balance' -> demoFund moves the money to shard 2 and retries once, see
  kalshi.demoFund.status; if the order API changed, fix the body in demoOrder). After a settled bet: demoFill 'full fill N/N' and
  brkNow.demo.bal moves; compare demo.bal with demo.kalshiBalance (Kalshi's own number): a gap that grows = bookkeeping wrong.
  Then: paper vs demo side by side per bet (fill rate, price) = the fill-honesty answer for BRK (past test: -1.32c a contract on 83 days;
  live paper +4.09c on 639 bets). Salim's plan item 2 ("15-minute combo bettor", crypto BTC / ETH / XRP / SOL / DOGE ...) arrived cut off: ask.
- BRK (v12.16, live paper stream in scripts/robot.mjs, $100, 10% a bet, minutes 2-10 of each 15-min window): bet the side of a supply (UP) /
  demand (DOWN) zone break when pressure, continuation, 15m trend and the line agree; skip coin flips. Salim wants 50-90 bets in 24 h and
  will read the result. NOT backtested: replay it on 120 days of Kalshi 15-min prices (research/kalshi_timing data, fee rounded up, thirds,
  random-side control) and report count/day, win rate, P&L by grade. Do not tune it on the same 24 h.
  DONE Dec 12 (v12.18, PR #17): research/kalshi_lab/brk_replay.mjs -> data/brk_replay.json, re-run nightly in learn.yml, shown on the BRK box.
  73 days (Kalshi history starts Sep 27, 120 days don't exist yet), 6,166 bets (84.5/day): won 64.2% at 64.5c = -1.77c a contract, all 3 thirds
  negative, random side -2.03c, $100 at 10% -> $0.96. Real breaks -2.71c, no break -0.53c, grade C +0.92c (t 0.6, unproven). NO EDGE.
  NEXT: check the nightly step ran (data/brk_replay.json 'updated' = today after 09:23 UTC); compare the live 24 h record with the replay's
  same-day calls; the only lead worth a forward look is grade C (no break, 3 of 4, minute 6+, ~72c) - watch it, don't tune it.
  DONE Dec 16 (v12.57, PR #46): LIVE vs REPLAY CHECK (was the NEXT above + Ultron's open item "live +$232 vs replay loss").
  research/kalshi_lab/brk_live_check.mjs + brk_live_lib.mjs, nightly in learn.yml after brk_replay (which now writes its per-window bets to
  research/kalshi_lab/data/brk_replay_bets.json, not committed) -> data/brk_live_check.json + data/brk_live_ledger.json (every live BRK bet).
  App: BRK box "Why is the paper balance up when the past test says no edge?". First run (220 bets, Dec 13-16): prices real (paid 64.1c,
  Kalshi record 64.8c the minute before), 220 of 220 results match, replay in the same 304 windows +2.3c (live +5.7c; both-made 182 bets:
  live +8.4c / replay +5.7c; live-only 21 bets -7.8c), about 8% of past stretches as good, next stretch after them -0.85c. GOOD STRETCH.
  Verdicts: EARLY / PAPER PRICE TOO KIND / GRADING MISMATCH / LOSING LIKE THE TEST / GOOD STRETCH / LIVE AHEAD OF THE TEST.
  NEXT check: brk_live_check.json 'updated' = today after the nightly learn run, live.bets grows ~85 a day, ledger rows grow. If the verdict
  turns LIVE AHEAD OF THE TEST with 500+ shared bets, find what live sees that the replay does not (live tape 'pressure'): only then a lead.
  31 of 220 bets "paid" less than anything in Kalshi's 1-minute record (quote timing, 0.7c on average): if it grows, price the paper bet
  at the ask of the next robot run instead. Same check for MAX / KTH / A+ lab streams would be one more rule filter in the lib.
- 5-minute series: CHECKED Dec 12, Kalshi lists no 5-min BTC market (only KXBTC15M + hourly KXBTCD / KXBTC).
- BRK on the 1-hour ladder: DONE Dec 13 (v12.22, PR #20): research/kalshi_lab/fetch_hour.mjs (rung nearest the hour's start price, 1-min ask/bid,
  snapshot in research/kalshi_lab/data/h*.json.gz) + brk_hour_replay.mjs -> data/brk_hour_replay.json, nightly in learn.yml, shown on the BRK box.
  70 days, 1,598 hours: same reads -3.43c a contract (random -2.05c, thirds -4.4/-2.5/-3.5, t -3.1); reads stretched x4 -3.15c. Zone breaks are
  the worst part (-3.8c / -5.1c). NO EDGE -> no 1-hour paper stream. Only lead: grade C (+1.9c / +1.7c, t 0.5), unproven, same as on 15-min.
  Also fixed: BRK snapshot every run (card was one bet behind); MAX/BRK running total for bets trimmed off the 600-bet lab list.
  NEXT: check data/brk_hour_replay.json 'updated' = today after the nightly learn run; check robot.json summary.kalshiBrk has settled/reserved/won
  (server picked up the new robot.mjs). T5 is now finished except watching the live streams; go back to T1-T3.
- Other time frames (Salim: "5 minutes, 15 minutes, 1 hour, mix them, keep betting"): check whether Kalshi lists a 5-minute BTC series (look it
  up, don't assume); if yes, run BRK on it as a separate paper stream after a replay; same for the 1-hour KXBTCD ladder.
- Coinbase session-open scalps (Salim: "trade the Asia, London and New York opens, at least 4 trades a day, weekdays focus"; separate $500).
  DONE Dec 12 (v12.20, PR #18): scripts/open_scalps_lib.mjs (rules) + scripts/open_scalps.mjs (stream in the server loop -> data/open_scalps.json)
  + research/sessions/open_scalps_test.mjs (walk-forward, nightly in learn.yml -> data/open_scalps_test.json, re-picks every 30 days).
  Test (200 days, judged 80 unseen weekdays): 237 trades (3.0/day), won 41%, -$32/BTC a trade, $500 -> $453; random times -$33. NO EDGE.
  NEXT: after Monday check data/open_scalps.json has trades from the Asia/London/NY opens (server log "open scalps: opened/closed"; if the file
  is missing on main the server did not redeploy or the save failed); check the nightly step wrote open_scalps_test.json (updated = today after
  09:23 UTC); compare live trades with the test code on the same candles. Only lead: London 15-min range break against the 4-hour direction
  (+$62/BTC in-sample, t 2.3, best of 376) - watch forward, don't tune. Ideas that could add a real edge: 1-min candles for fills, a lower-cost
  venue (cost is the whole loss), news-day filter.

## T0 Head-to-head for every game
- DONE: built and merged (scripts/h2h.mjs -> data/sports/h2h.json; weak spots, good/max lines, matchup leans). Dec 11 check: file is for today, 1 game.
- DONE Dec 18 (v12.69, PR #55): REASONS TEST (was the NEXT here). research/nba_h2h/factors_test.mjs -> data/sports/h2h_factors.json (nightly step
  in learn.yml, 8 s): every reason the model reads (FEATS 2-13) x 5 stats, 30,739 player-games, 6 periods; PROVEN = better forecast with it in
  all 5 later periods (fit on earlier only) + same sign in all 6; LEANS = 4+ of 5 and 5+ of 6. PROVEN: defense vs his position (-4% / +4%),
  teammates out (-8% / +9%), his games vs this team (reb, ast, pra), minutes trend (pra). LEANS: home (pts, ast), out at his position, pace
  (rebounds only). NOT SHOWN on any stat: back-to-back (pts +1.7%), blowout risk, long rest. scripts/h2h_factors_lib.mjs: movesOf -> prob.json
  players[].moves ([label, {stat: pct}, proven 1/0], top 4, display only, chances unchanged) + unproven -> h2h.mjs b2b / blowout notes grey
  "no drop found (tested)". App: blue "Measured for tonight" on each H2H card, folded table "What really moves a player's number (tested)",
  "no clear matchup edge" notes folded. Selftest "H2H measured reasons".
  NEXT check: h2h_factors.json 'ran' = today after the nightly learn run; prob.json players have 'moves' after the next sports run (if not:
  the file was missing when the engine ran); h2h.json b2b notes read "(tested)". Only players who PLAYED are counted: a "star rested on a
  back-to-back" test needs DNP rows (how often 30+ min players sit on a b2b, and who gets the minutes) -> that is the next real T0 reason.
- DONE Dec 18 (v12.72, PR #58): BACK-TO-BACK REST (was NEXT 1). research/nba_h2h/rest_test.mjs -> data/sports/h2h_rest.json (nightly step in
  learn.yml after the reasons test, 2 s). Box scores have no DNP rows, so a sit = regular (played the team's last game, 28+ min average over his
  last 5-10) with no row tonight; trades left out. 10,319 cases, 6 periods: sat 13.4% of back-to-backs (228 / 1,700) vs 5.9% other nights
  (511 / 8,619), higher 6 of 6 -> REAL. Habit (own earlier b2bs, 3+ on file, sat 1/3+): 28.9% (135) vs 11.4% (942), both halves -> real.
  Minutes when he plays: -0.6 vs -0.3, 3 of 6 -> not proven. restNote() -> h2h.mjs: each regular's b2b note = own record (red d:-1 when he
  sat 1/3+ of 3+), team context line = league rate. App: folded box "Back-to-back: who really sits (tested)" (h2hRestHTML). Selftest 177.
  NEXT check: h2h_rest.json 'ran' = today after the nightly learn run; on the next back-to-back night h2h.json players' changes start
  "Back-to-back tonight: he sat ..." (Dec 18 had no b2b team; checked with a simulated night: 82 notes, 8 red).
  Ideas: "likely to sit" as a combo filter (test: how many combo legs died from a late scratch); who gets the minutes when a regular sits
  (already inside the proven "teammates out" reason); age / minutes load as a better sitter read than the 1/3 rule (135 cases is small).
- DONE Dec 20 (v12.82, PR #65): NFL HEAD-TO-HEAD (was NEXT 3, first league). scripts/nfl_box.mjs (ESPN box scores 2021-2026, 1,635 games ->
  data/sports/nfl/box.json.gz, 369 KB; first fill `node scripts/nfl_box.mjs 2021`, ~25 s; the robot adds only missing games of this + last week)
  + scripts/nfl_h2h.mjs + nfl_h2h_lib.mjs (sports.yml step before the player model, timeout 240) -> data/sports/nfl_h2h.json (300 KB, one line).
  Per game not started: QB this week, top 3 runners, top 7 catchers a team (roster positions + injury status from ESPN team roster): last 5 vs
  this opponent (any team), last 5, season, targets reached in all but one (all when 3 or fewer games), changes (injury, different team /
  quarterback, usual QB out, teammates out, usage last 3 vs before, defense rank of 32, line). A started game keeps its old card ('started').
  MEASURED (measure(), rule fixed first, 1,570 regular games, yards vs own average before the game, HOLDS = 3+ seasons same direction, 2%+):
  runners vs 8 easiest / toughest run defenses +9.5% / -10.8% (6 of 6); QB +5.7% (5 of 6) / -5.6% (6 of 6); catchers +4.6% / -4.3%;
  high total QB +2.6%, catchers +2.3%, runners -6.0% (3 of 4); big favorite runners +4.1% (3 of 4), QB not clear. Lines saved only for 2021,
  2022, part of 2025, 2026. A measured line is written on a card only at 3%+ (SHOW). App: Sports > NFL > "Head-to-head · this week"
  (renderNflH2H, loaded only on the NFL chip) + folded table "What really moved a player's yards". Selftest 197. Display only.
  NEXT check: nfl_h2h.json 'updated' moves every sports run; on Tuesday / Wednesday 'week' moves to 16 and box.added > 0 (new finished games);
  during Sunday games the started ones carry 'started: 1'; in the playoffs weekName = "Playoffs, round N"; after the Super Bowl games = []
  and the app says "No NFL game is waiting to start". If ESPN changes the roster page: context line "Roster not read this run".
  Ideas: NHL the same way (skaters: goals, assists, shots, ice time; goalies: saves; ESPN hockey/nhl summary has the same shape, daily games
  through June: the next league); touchdowns as a measured stat; snap share is not in the ESPN box score; names open no player page yet;
  Kalshi / sportsbook NFL player lines next to the targets (only then is it a value check).
- DONE Dec 20 (v12.83, PR #66): NHL HEAD-TO-HEAD (second league). scripts/nhl_box.mjs (ESPN box scores 2023-24 -> now, 4,768 games, month
  files data/sports/nhl/box/YYYY-MM.json.gz, 1.8 MB in all; first fill `node scripts/nhl_box.mjs 2024`, ~70 s, game ids from every team's
  schedule page because ESPN refuses date ranges for the NHL; the robot adds only the last 3 days' missing games and rewrites only this
  month's file) + scripts/nhl_h2h.mjs + nhl_h2h_lib.mjs (sports.yml step after the NFL one, timeout 240) -> data/sports/nhl_h2h.json (366 KB
  for 7 games, one line). Per game not started (tomorrow's games once today's are under way): top 9 forwards + top 4 defensemen by ice time
  in their last 5 (must have played in the team's last 3 games, not out) + up to 2 goalies (ESPN's expected starter first): last 5 vs this
  opponent (any team), last 5, season, targets reached in all but one, changes (injury, different team, ice time / power-play time last 3 vs
  before, regulars out, back-to-back for either team, opponent shots allowed rank of 32, big favorite / underdog from the money line).
  MEASURED (measure(), NFL rule unchanged, 4,512 regular games, vs own average before the game): forwards vs 8 teams allowing most / fewest
  shots +6.5% / -6.7% shots, +10.1% / -9.1% points (4 of 4 seasons); defensemen +6.3% / -7.0% shots; goalies vs 8 teams shooting most /
  least +7.7% / -7.4% saves; own back-to-back: forwards points -6.0% (holds), shots -2.4% (3 of 4), goalies saves +2.6%; opponent
  back-to-back +2.5% shots; big favorite forwards points +5.7%, underdog -5.5%; goalie on a big favorite -4.0% saves; game total: nothing
  clear. Lines saved only for 2023-24, part of 2025-26, this season. A measured line is written on a card only at 3%+. App: Sports > NHL >
  "Head-to-head · tonight" (renderNhlH2H, loaded only on the NHL chip) + folded table. Selftest 202. Display only.
  Also fixed: selftest "model tickets full-season past test" failed on main since the Dec 20 nightly file (1 / win checked against a win
  rounded to 3 places with a flat 0.01 allowance; 6-strong at 24.7% was 0.011 off). Allowance now 0.006 + 0.0006 / win^2.
  NEXT check: nhl_h2h.json 'updated' moves every sports run and 'date' = today (tomorrow late at night); box.added > 0 on the first run after
  games finish and only data/sports/nhl/box/<this month>.json.gz changes in that commit; started games carry 'started: 1'; goalie cards say
  "Confirmed to start" close to the game. If ESPN changes the roster page: context line "Roster not read this run". On days without NHL
  games (Dec 24-26, All-Star break) games = [] and the app says so.
  Ideas: a shots-on-goal chance model for the NHL like the NBA engine (the box file has everything: walk-forward on 4,768 games, compare
  with Kalshi / sportsbook shot lines before calling anything value); line-mates (who he skates with) are not in the ESPN box score; names
  open no player page yet; WNBA (season starts in May) and college basketball the same way.
- DONE Dec 21 (v12.94, PR #75): NOTES TEST (was NEXT 2). research/nba_h2h/notes_test.mjs -> data/sports/h2h_notes.json (nightly step in
  learn.yml after the rest test, 8 s). Every rule-of-thumb note of h2h.mjs replayed on all box scores with the card's conditions (absent =
  18+ min regular with no row, missed <= 20 games; FRESH = missed 0-2 before tonight, LONG = 3+). 32,303 player-games, 6 periods, 300 random
  draws, stat / own last-10 average vs the same kind of player without the note. REAL (6 of 6): main passer out +11.1% ast (fresh +15.3%,
  long +4.5%), main rebounder out +5.1% reb (+7.8% / +1.1%), 14+ pt teammate out +10.4% pts (+14.0% / +5.3%), opponent missing rebounder
  +3.1% reb, bench + teammate out at his position +30.7% min / +36.5% pts, back after 3+ missed -13.9% min (pts -8.9%, 5 of 6 = leans),
  minutes up / down lately +16.9% / -16.5%, cold run -9.8% pts. NOT FOUND: opponent missing a 16+ pt player at his position (+0.8%, 4 of 6),
  hot run (-0.1%, 3 of 6). noteOf(NJ, id, missed) -> h2h.mjs meas(): note ends "+14% points in past games like this (tested)"; not found /
  long absence under 2% = grey. outs() now carries 'missed'. App: folded box h2hNotesHTML under the rest box. Selftest 217.
  NEXT check: h2h_notes.json 'ran' = today after the nightly learn run; after the next sports run h2h.json changes contain "(tested)" endings
  (Dec 21 dry run: 345 notes; green 559 -> 501, grey 690 -> 701, red 404 -> 451 because "missed the team's last N games" is now red).
  Ideas: the same sizes as INPUTS to the engine are already there ("teammates out" is proven in factors_test), but fresh vs long absence is
  NOT in the model: test "teammate out, first 3 games" as its own input in research/nba_prob/inputs_test.mjs (the gap +14% vs +5% is big);
  (Dec 21, 5th run, CHECKED: no new input needed. prob_model's "teammates out" column is minutes missing tonight MINUS the average missing
  over his last 5 games, so a fresh absence scores high and a long one ~0 already.)
  cold run -9.8% vs the Dec 17 pattern test "none passed": check whether cold is just falling minutes (control for minDn) before using it;
  the h2h-branch notes (last 5 vs his games against this team) and the weak-spot "why" lines are still untested wording.
- DONE Dec 23 (v13.02, PR #82): COLLEGE BASKETBALL HEAD-TO-HEAD (third league, men's). scripts/cbb_box.mjs (ESPN box scores, month files
  data/sports/cbb/box/YYYY-MM.json.gz; NOT pre-filled, ~360 teams: each run fetches only what is missing for the teams that play today =
  their season so far + earlier meetings with today's opponent 3 seasons back, at most 600 a run (CBB_BUDGET), 140 s planning limit; past
  seasons' schedules read once -> data/sports/cbb/sched.json; games without player lines -> data/sports/cbb/skip.json) + scripts/cbb_h2h.mjs
  + cbb_h2h_lib.mjs (sports.yml step after the NHL one, timeout 240) -> data/sports/cbb_h2h.json (169 KB for 10 games, one line). Per game
  not started (max 30 cards; top-25 teams first, then games with a line, then start time; the rest in later runs = cover.later; started
  games and games without room keep their old card): 7 players a team by minutes in their last 5 (played in the team's last 3): last 5 vs
  this opponent (any team on file), last 5, season, starts, main job (PTS / REB / AST), targets in all but one, changes (starting now /
  bench now, minutes +-4 last 3 vs before, missed the last game(s), just back after 2+ missed, played for another school); team context
  (18+ min regular not playing: 2-4 games = green "minutes go to teammates", 5+ = grey; opponent points / rebounds allowed vs the average
  of the teams on file, +-6 = colored; 15+ spread; back-to-back / 8+ days off; neutral court). App: Sports > NCAAB > "Head-to-head · today"
  (renderCbbH2H, loaded only on the NCAAB chip). Selftest 243. Display only. First run: 10 games, 140 players (32 with earlier games vs
  the opponent), 272 box scores in 9 s; second run 0 new, 2 s.
  NEXT check: cbb_h2h.json 'updated' moves every sports run, 'date' = today, box.games grows on days with new teams; on a busy Saturday
  (100+ games) cover.later > 0 at first and shrinks run by run, and the step stays under 240 s (log line ends with the seconds); only this
  season's month files change in a normal commit; Dec 24-25 no games -> games = [] and the app says so; in March 'types' adds tournaments.
  NOT DONE (honest limits): no college note is measured (needs a few thousand games on file first: then copy the NHL measure() rule for
  "regular out", "starting now", "soft / tough defense", big spread); the opponent line is not adjusted for schedule strength; ESPN's
  college roster has almost no injury status; a transfer's games with his old school show only if that school's games are on file;
  women's college and the WNBA (May) not built; player names open no page.
  FIXED Dec 26 (v13.34, PR #109): the college box was EMPTY for Dec 27's games all of Dec 26 (cover: 4 waiting, 0 shown, box.added 0).
  Cause: on a day with no college games (Dec 24-26) ESPN's scoreboard has no 'season', tomorrow's has it only on each game -> season
  null -> every game 'left for a later run'. cbb_h2h_lib seasonOf(events) + fallback line in cbb_h2h.mjs; app empty box now says 'N games
  waiting, cards after the next run' when cover.waitingToStart > 0. Run here: 4 games, 56 players, 57 box scores, 4 s. NHL has its own
  fallback, NFL reads season from the scoreboard root (fine). NEXT check: cbb_h2h.json after the next sports run has season 2027 and
  cover.shown = cover.waitingToStart (4) for Dec 27.
- DONE Dec 27 (v13.39, PR #114): NHL PLAYER CHANCES (was the idea "a shots-on-goal chance model for the NHL like the NBA engine"). SHADOW.
  scripts/nhl_prob_lib.mjs (one Poisson model per stat s / pts / g / a; inputs before the game: last 40 / 10 / 5, ice-time + power-play trend,
  defenseman, opponent shots / goals allowed so far, home, back-to-backs, money line, total, 10+ day break; 2-number straightening per target;
  targets LINES s 2 / 3 / 4, pts 1, g 1, a 1) + scripts/nhl_prob.mjs (sports.yml right after nhl_h2h, timeout 180, ~3 s) -> data/sports/nhl_prob.json
  (top 20 tonight, players{id: {s2: [chance, hits of last 10]}}, record, test) + nhl_prob_ledger.json (open{game id}: the LAST look before the
  start, overwritten every run until the game starts; a day is graded when all its games are in the box files, or after 3 days; days{} keeps sums only).
  Past test research/nhl_prob/test.mjs (nightly in learn.yml, 6 s) -> nhl_prob_test.json: rule fixed first, first run PASSED: 295 game days, 6 blocks,
  421,176 chances; error 0.15692 vs count-10 0.16978 / count-40 0.15914 (6 of 6); best 20 a day 75.6% vs 69.8% (6 of 6); bands honest (84 -> 83).
  HIT RATE ONLY, no price. App: Sports > NHL > "Model chances · tonight" + "Model chance" row on each skater card. Selftest 313.
  BAR for new days (nhl_prob.mjs BAR, fixed Dec 27, do NOT change): 10 game days, 150 best picks, +3 points over counting and lower error.
  NEXT check: after the first sports run nhl_prob.json 'updated' moves and ledger.open holds Dec 27's 7 games; on Dec 28 record.days = 1
  (ledger.days['2026-12-27'] with n ~1,000, topN 20) and the box shows "Last graded day"; nhl_prob_test.json 'updated' = today after the nightly learn run.
  If days stay 0: the games' ids are not in the box files (nhl_h2h tops up 3 days back) or 'day' on the card differs from the box day.
  Ideas (each needs its own fixed rule + past test): goalie saves model (box has shots against); Kalshi / sportsbook NHL player lines next to the
  chance (only then is it a value check: first find a free source of shot lines); injuries / line-mates out as an input (needs DNP rows like the NBA
  "teammates out"); NHL player page on tap; best-picks list without two legs of one player.
- DONE Dec 28 (v13.50, PR #122): NHL PRICE CHECK (was the idea "Kalshi / sportsbook NHL player lines next to the chance"). PAPER, forward only.
  Kalshi lists per skater 1+ / 2+ / 3+ points (KXNHLPTS), 1+ / 2+ goals (KXNHLGOAL), 1+ / 2+ assists (KXNHLAST), real bid + ask, spreads 1-2c;
  NO shots / saves lines open (KXNHLSAVES / KXNHLSAVE empty), so only pts1 / g1 / a1 can be priced. scripts/nhl_price_lib.mjs (marketMap: strike
  0.5 only, bid > 0, key = Kalshi date code + name without accents, same name twice dropped; rowsFor; sides / betOf; gradeDay; recordOf; step)
  + scripts/nhl_price.mjs (sports.yml right after nhl_prob, timeout 150, ~1 s; reads nhl_prob_ledger.json open legs) -> data/sports/nhl_price.json
  (tonight.list = 12 biggest gaps, record, last) + nhl_price_ledger.json (open{game id}.rows = [id, name, team, stat, model, ask, bid, ticker],
  the LAST look before the start; graded when Kalshi settled every market of the day (asked per event ticker), or after 4 days with what is
  settled; result not yes / no = void). RULES + BAR fixed Dec 28, do NOT change (new number = new id): V5 side 5+ points above full cost
  (ask or 1 - bid, fee 0.07p(1-p)), V10 10+, ALL = every YES; bar 10 game days + 300 V5 bets, per-bet profit > 0, t >= 2 by day, both halves up;
  states waiting / early / passed / noedge / notproven. First run: 380 of 468 lines matched, 54 gaps of 5+ points, nearly all NO side
  (model below price). Health check watches nhl_price.json. App: Sports > NHL > "Model vs Kalshi price · NHL". Selftest 365.
  NEXT check: Dec 29 morning nhl_price.json record.days = 1 (ledger.days['2026-12-28'], ~380 markets, voids small); if days stay 0 look at
  waitingForResults (Kalshi results not read: status names other than finalized / settled / determined) and kalshiOk. If the model is
  far below the price on most markets after 3+ days, check errModel vs errKalshi per stat (record.byStat) BEFORE any idea of a fix.
  Ideas (each its own fixed rule): the 2+ / 3+ point lines (needs the model's count curve checked on those targets in the past test first);
  the same check for the NFL (Kalshi lists KXNFLPASSYDS / RSHYDS / RECYDS / REC / ANYTD: see which lines match nfl_prob LINES);
  NHL model moved toward the price (as the NBA anchor) only if the price proves closer.
- DONE Dec 27 (v13.41, PR #115): NHL GOALIE SAVES (was the idea "goalie saves model (box has shots against)"). SHADOW.
  scripts/nhl_goalie_lib.mjs (start = the goalie longest in net for his team; one Poisson model for expected saves = this season's league saves
  per team-game x inputs: his last 30 / 5 starts, save rate (last 40, pulled to the league), opponent shots + goals for, own team shots allowed,
  home, back-to-backs, money line, total; 2-number straightening per target; LINES 20 / 23 / 25 / 27 / 30 saves; MINPRIOR 5 starts) +
  scripts/nhl_goalie.mjs (sports.yml right after nhl_prob, timeout 120, under 1 s) -> data/sports/nhl_goalie.json (goalies{id: {st 1 = ESPN
  expected / confirmed starter, x expected saves, c{line: [chance, hits of last 10 starts]}}}, record, test) + nhl_goalie_ledger.json (open{game id}:
  last look before the start, BOTH goalies of a team; graded the next morning, only the one who really started counts, the other is voided).
  Past test research/nhl_goalie/test.mjs (nightly in learn.yml, 1 s) -> nhl_goalie_test.json; rule fixed first (the skater rule, best 10 a day).
  VERSION 1 FAILED part 3: error 0.2064 vs count-10 0.2300 / count-40 0.2172 (6 of 6), best 10 a day 79.2% vs 72.0% (6 of 6), but 5 bands said
  4-5 points too much. Measured cause: saves per start fall every season (26.7 -> 24.9 -> 24.4 -> 23.9) and v1 learned an absolute level.
  VERSION 2 (league level of the season as a fixed offset, first days of a season use last season's; nothing else changed) PASSED: 295 game
  days, 3,927 starts, 19,635 chances; error 0.2040 (6 of 6); best 10 a day 79.3% vs 72.0% (6 of 6); bands within 2.3 points; saves guess off
  by 5.1 a game. SECOND TRY, written after seeing v1 (firstTry stays in the test file + app note): only the new-days record is proof. NO THIRD
  VERSION on this data. HIT RATE ONLY, no price. App: Sports > NHL > "Goalie saves · tonight" (nhlGoalieHTML) + chances on goalie cards
  (nhlGoalieChips). Selftest 325.
  BAR for new days (nhl_goalie.mjs BAR, fixed Dec 27, do NOT change): 10 game days, 100 best picks (best 10 a day; a day needs 20+ graded
  chances = 4 starters), +3 points over counting and lower error.
  NEXT check: after the first sports run nhl_goalie.json 'updated' moves, ledger.open holds Dec 27's 7 games; on Dec 28 record.days = 1
  (ledger.days['2026-12-27'] n ~70 = 14 starters x 5, voided ~60) and "Last graded day" shows; nhl_goalie_test.json 'updated' = today after
  the nightly learn run. Known limits: a starter pulled in the first minutes is not seen as the starter (565 of 9,606 team-games had 2 goalies,
  6 with the longest under 30 min); 2 of 14 teams had no expected starter with 5+ starts on Dec 27 (shown under "If the other goalie starts").
  Ideas (each its own fixed rule): a free source of goalie saves lines (then a value check); starter known earlier (Daily Faceoff-style feed).
- DONE Dec 27 (v13.43, PR #117): NFL PLAYER CHANCES (T0 "other leagues" + T1; the NHL engine's shape). SHADOW.
  scripts/nfl_prob_lib.mjs (job from his last 5 games: QB 15+ passes, runner 5+ carries and more carries than targets, catcher 3+ targets;
  one expected-number model per job + stat; inputs before the game: last 16 / 6 / 3, usage lately, opponent yards / points allowed so far,
  home, spread + total when on file (0 = unknown: lines saved only 2021, 2022, part of 2025, 2026), week off, short week; chance = count
  curve for counts, "expected vs target" for yards, then a 2-number straightening per target; targets LINES: QB pyd 200 / 225 / 250, cmp 18 /
  20 / 22, ptd 1 / 2; RB ryd 40 / 50 / 60 / 75, car 10 / 12 / 15, td 1; catcher rec 3 / 4 / 5, cyd 30 / 40 / 50 / 60, td 1)
  + scripts/nfl_prob.mjs (sports.yml right after nfl_h2h, timeout 120, ~1 s) -> data/sports/nfl_prob.json (top 20, players{id: {role, x: expected,
  rec5: [chance, hits of last 10]}}, record, test) + nfl_prob_ledger.json (open{game id} = the LAST look before kick-off; a game day is graded
  when all its games are in the box file, or after 4 days; a player not in the box score is left out).
  Past test research/nfl_prob/test.mjs (nightly in learn.yml, 1 s) -> nfl_prob_test.json: rule fixed first (the NHL rule), first run PASSED:
  245 game days (2023 season on), 6 blocks, 107,560 chances; error 0.19431 vs count-10 0.20864 / count-16 0.20561 (6 of 6); best 20 a day
  82.8% vs 80.0% (6 of 6); bands within 3 points (93 -> 91, 6.5 -> 8.2). HIT RATE ONLY, no price.
  App: Sports > NFL > "Model chances · this week" + "Model chance" chips and "Model expects about ..." on each card. Selftest 338.
  BAR for new days (nfl_prob.mjs BAR, fixed Dec 27, do NOT change): 10 game days, 150 best picks, +3 points over counting and lower error
  (about 10 NFL game days are left this season: verdict around the Super Bowl or next September).
  NEXT check: after the first sports run nfl_prob.json 'updated' moves; ledger.open held JAX @ DAL (Dec 27) + NYG @ DET (Dec 28) at the
  first run; record.days = 1 once Dec 27's game is in the box file (nfl_h2h tops up this + last week); on Tuesday / Wednesday the new
  week's 16 games fill 'games' (~1,600 chances). If a card quarterback has no chances: he threw under 15 passes a game in his last 5 (new starter).
  Ideas (each needs its own fixed rule + past test): Kalshi NFL player lines next to the chance (first check Kalshi lists them: only then
  is it a value check); "usual quarterback out" for catchers and teammates out as inputs (nfl_h2h already reads them live; history needs
  DNP rows); snap share is not in the ESPN box score; backfill the missing 2023-2025 sportsbook lines.
- DONE Dec 29 (v13.56, PR #127): HIS OWN GAMES WITH / WITHOUT THE TEAMMATE WHO IS OUT (T1 2b's idea "note 'with X out he averages ...'"; built from
  the box scores, not from the model's shrunk 'wo' input, so it does not wait for that trial). scripts/h2h_wo_lib.mjs (woIndex / woSplit: same team,
  same season, from the teammate's first team game, last 40, 5+ with, 3+ without, earlier games only; woNote) -> h2h.mjs: up to 2 notes a player
  (mins 12+, biggest-minutes absences first) in p.changes + p.wo [{name, missed, w, wo, gap, side}]. RULE FIXED BEFORE THE FIRST RUN (MINW 5,
  MINWO 3, CUT 15%, FRESH 0-2 games, size 3%+; selftest fails if changed: a new number = a new test).
  research/nba_h2h/wo_note_test.mjs -> data/sports/h2h_wo.json (nightly in learn.yml after the notes test, 1 s; app box h2hWoHTML). 29,645 cases
  Nov 5 2025 - Dec 28; fresh 13,320: MORE (15%+ more PRA without him before) +13.3% vs own last-10 that night, SAME +3.4%, LESS +5.9%; MORE vs
  LESS +7.0%, periods +5.7 / +7.3 / +5.7 / +8.2 / +4.5 / +8.8 (6 of 6), luck 100 -> REAL. Long absences (3+ games) -1.8% (16,325) -> nothing left.
  Display: MORE + fresh = green; LESS never red (they still beat their usual) = grey; long = grey "recent games already show it". First night:
  170 notes on 9 games, 17 green. Display only, no price test. Selftest 385.
  NEXT check: h2h_wo.json 'ran' = today after the nightly learn run; h2h.json players have 'wo' + a "Without X this season" note on nights a
  regular is Out / Doubtful (none out = no notes, that is fine). Ideas: the same split on the player page (p.wo is in h2h.json already);
  "teammate BACK tonight" (the other direction: he did more without him, now he returns) needs its own test; per-stat gap (points only /
  assists only) instead of PRA; Questionable teammates are not counted (live risk: a late scratch).
- DONE Dec 30 (v13.58, PR #129): TEAMMATE BACK TONIGHT (the v13.56 idea "the other direction needs its own test"). research/nba_h2h/wo_note_test.mjs
  PART 2 (backCasesOf / runBack / backVerdictOf; rule in the file header, written before the first run) -> data/sports/h2h_wo.json 'back' (same
  nightly learn step, no new workflow step). scripts/h2h_wo_lib.mjs woBackNote + BACKLONG 3; scripts/h2h.mjs backs(side) = regular (18+ min last 5),
  last game for this team, missed the team's last 3-20 games, not Out / Doubtful -> up to 2 notes a player in p.changes + p.wback. App: second part
  of the box h2hWoHTML. RESULT, 9,133 cases Nov 2025 - Dec 28: long returns (3+ missed) 2,717: MORE (15%+ more without him) -6.8% vs own last 10
  (1,152), SAME -3.4%, LESS +2.9% (312); size -9.5%, periods -2.2 / -18.1 / -4.4 / -3.0 / -15.8 / -9.6 (6 of 6), luck 100 -> REAL -> note is RED
  for MORE + 3+ missed, else grey. Short returns (1-2 games, not in the rule): MORE -4.9% / LESS +0.6%: left off the card (24 always-grey notes
  on 6 games was clutter). Display only. FIXED NUMBERS (selftest fails if changed): BACKLONG 3 + the v13.56 ones. Selftest 387.
  NEXT check: h2h_wo.json has 'back' after the nightly learn run (back.verdict real); on a night a regular returns after 3+ games the card shows
  "X is back tonight after missing N games (if he plays)" (Dec 30 at 06:30 UTC: 0 notes, nobody cleared yet; checked on real Dec 21-27 returns).
  Risk to watch live: a player who fell OUT of the rotation (healthy, not on the report) reads as "back" every night: if such notes repeat for the
  same name for days, add "listed on the report in the last N days" from injury_log. Ideas: this is a candidate MODEL input ("last-10 inflated by
  an absence that ends tonight"): the model's 'wo' input already counts a teammate back the other way, so wait for its trial before any new input.
- DONE Dec 30 (v13.63, PR #133): COLLEGE NOTES TESTED (was "NOT DONE: no college note is measured" / "next real step"). scripts/cbb_notes_lib.mjs:
  the card's conditions as shared functions (startFlag / minFlag / missFlag / goneFresh / defFlag / spreadFlag / restFlag; cbb_h2h.mjs calls them),
  replay() over every game on file (earlier games only; subject = a player who would have had a card: team 5+ games, played in its last 3, top 7
  minutes, 5+ own games), judgeNotes() (points + minutes vs own last-10 average, set against players without the note; 4 date periods; 300
  random draws, fixed seed; REAL = 4 of 4, 2%+, beyond 95%; LEANS = 3 of 4, 2%+, beyond 90%; FEW = under 25 in a period), tested() = the words
  + color on the card (color only when points are REAL / LEANS; else grey). cbb_h2h.mjs runs it EVERY sports run (2 s) -> cbb_h2h.json
  'measured' (28 rows); app cbbMeasuredHTML "What the notes are worth"; research/cbb_h2h/notes_test.mjs prints it; selftest 397.
  First run (2,736 games, 16,560 player-games; points / minutes): softDef +10.0 REAL / +0.4 no; toughDef -8.9 REAL / +3.1 REAL; bigDog -13.9
  REAL / -2.2 REAL; bigFav +6.2 REAL / -5.5 REAL; missed -9.8 REAL / -9.1 REAL; minUp +3.2 LEANS / +7.1 REAL; minDown -3.6 LEANS / -7.1
  REAL; mateOut (regular gone 2-4 games) +3.8 LEANS / +3.4 REAL; startNow +3.3 no / +7.1 REAL; benchNow -2.0 no / -7.0 REAL; b2b no; rest8
  no; back FEW (165); home +9.6 REAL / -4.0 REAL (table only; confounded with weak visitors in Nov-Dec, the app says so).
  NEXT check: cbb_h2h.json has 'measured' after the next sports run (rows 28, subjects grows with the files); colored notes on fresh cards
  end with "tested on N past cases". Do NOT change NP / MINN / DRAWS / TEAMMIN / OWNMIN / MIN_PCT or the cut-offs after seeing results.
  Ideas: 'back' gets a verdict by itself once each period has 25 cases; split favorite / soft defense by conference play (January) to see
  what is left without the weak-opponent overlap; rebounds / assists rows; opponent points allowed adjusted for schedule.
- DONE Jan 1 (v13.75, PR #142): SHOT NOTE "his shots fell more than usual lately" (was the idea in T1 2d / T2 NEXT 5: "needs a wo_note-style test
  before any color"). scripts/h2h_shot_lib.mjs shotGap (try = field-goal try or 0.44 of a free throw; last 5 games all inside 60 days with shot
  numbers, 40+ tries; usual = up to 30 games before, 10+ games, 100+ tries; HOT / COLD = 15%+ more / fewer points per try) + shotNote.
  research/nba_h2h/shot_note_test.mjs -> data/sports/h2h_shot.json (new nightly step in learn.yml after the with / without test, under 1 s).
  scripts/h2h.mjs: note + p.shot for players with 12+ min and 5+ recent games; no clear gap = no note. App: blue box h2hShotHTML under the cards.
  RESULT, 15,004 cases Nov 18 2025 - Dec 31 (points that night vs own last 10): HOT 2,117 -5.5% (vs season +4.4%, minutes +1.4%), SAME 11,015
  -1.9%, COLD 1,872 +5.3%; size -10.2%, periods -4.7 / -14.4 / -10.0 / -12.5 / -10.0 / -11.3 (6 of 6), luck 100 -> REAL -> hot note RED, cold
  note GREEN (each only while its own group stays under / above its last 10). First slate: 10 hot + 8 cold notes on 6 games. Display only.
  FIXED NUMBERS (selftest fails if changed): L5 5, USUALN 30, MINU 10, MINTRY5 40, MINTRYU 100, CUT 0.15, GAPDAYS 60, FT 0.44. Selftest 425.
  NEXT check: after the next sports run h2h.json has players with 'shot' and a "His shots fell ..." note; h2h_shot.json 'ran' = today after the
  nightly learn run. Ideas (each its own test first): the same line on the player page (p.shot is in h2h.json); a PRICE test = do Kalshi's point
  lines for HOT players sit too high (join h2h 'shot' with prob_prices: NO on points for hot / YES for cold, frozen rule, new days only): the
  only way this becomes money, and Kalshi's price may already know it; threes alone (threes made per three tried) for the 3PM lines.
- NEXT: (1) DONE, see above; (2) DONE Dec 21, see above (was: the per-stat sizes could replace the rules of thumb in h2h.mjs up / dn notes
  ("X out -> more shots") with the measured size; (3) other leagues with ESPN box scores: NFL, NHL, college basketball DONE; WNBA in May; next real step = measure the college notes once the files are big enough.

## T1 Player-probability engine (main)
- DONE Dec 11 (v12.02, PR #11): scripts/prob_model.mjs + scripts/prob_engine.mjs in the sports robot (after head-to-head), SHADOW mode.
  Output data/sports/prob.json (every player, every line, tonight) + data/sports/prob_ledger.json (self-grading; record.passed = ahead of
  the board rule on 10+ fresh days, both halves). Test: research/nba_prob/walkforward.mjs (80-90% legs hit 84.6%; best 20% of board legs
  81.2% vs 74.9% board rule, all thirds). App: Sports > NBA > "Model chances · tonight" (IN TEST).
- DONE Dec 12 (v12.14, PR #16): last season's box scores (scripts/history_backfill.mjs -> data/sports/tracker/history_2025.json.gz, 1,316 games,
  ESPN) and the engine learns from both seasons (scripts/prob_rows.mjs allRows; new-season handling in prob_model; "vs this team" = last 5
  meetings across seasons). Test research/nba_prob/history_test.mjs: same legs, more accurate in every third (error 0.1722 -> 0.1709); full
  walk-forward Dec 2025 -> Dec 2026 (219 days, 6 periods): best 20% of board legs 83.0% vs 73.9% board rule, ahead in all 6; said 80-90% hit 84.6%.
  First graded day checked (Dec 11): grading ran after the tracker; model best 20: 11 of 16, board rule 12 of 16; 80-90% lines hit 87%.
- DONE Dec 12 (v12.21, PR #19): top-end correction. Step-by-step final correction in prob_model (OPT.iso), fitted on earlier games every run.
  Test research/nba_prob/short_test.mjs (219 days, 546,872 lines, 6 periods): 90%+ lines said 95.0 / hit 93.4 -> said 94.4 / hit 94.2, closer in
  6 of 6; log error lower in 6 of 6; squared error lower in 4, equal 1, 0.0001 worse in 1 (strict every-period check NOT passed); best 20% of
  board legs 82.9% vs 73.9% board rule. Minutes mix (cut-short / full) built, tested, left OFF (adds nothing with the step on).
  history_results.json + tickets_results.json re-run (3-leg Safest now says 85%, won 84%).
- DONE Dec 13 (v12.29, PR #23): six more inputs built in prob_model (OPT.x / XTRA: layoff, oppOut, blowSt, fav, last1, early), all OFF.
  Test research/nba_prob/inputs_test.mjs (220 days, 550,256 lines, 6 periods, each alone vs the running model; kept only if both errors lower
  in every period): NONE passed. layoff 5 of 6 (lost only period 0, Dec 2025; error 0.17041 -> 0.17026), last1 5 of 6 (0.17032), fav 3,
  oppOut / blowSt / early 1. Runs every night in learn.yml -> data/sports/prob_inputs.json; prob_engine switches an input on by itself only
  when that file says passed. Shipped as a display: red "missed last N games - usually X% less" tag (prob.json back / player.back; 1 game -6%,
  2 -8%, 3-5 -13%, 6+ -17%, minutes 93/89/84/79%), tagged players listed after the others. Due-down after one big game is NOT in the data
  (last1 weight +0.04 to +0.06).
- DONE Dec 14 (v12.36, PR #27): REAL GAME LINES. scripts/game_odds.mjs (sports robot, after the tracker) -> data/sports/tracker/odds.json
  ({ gameId: [home spread, total] }, ESPN closing lines, 1,433 of 1,686 games; Oct-Nov 2025 have none). Three inputs in prob_model (tot = team's
  expected points, spr = real spread, sprSt = real spread x starter), OFF; live engine passes tonight's line from h2h.json odds. Test (inputs_test,
  221 days, 552,627 lines, 6 periods): tot 1-2 of 6, spr 1 of 6, sprSt 2 of 6, error 0.17041 -> 0.17041-0.17043. NONE passed. The stand-in already
  carries it. Nightly test now runs 9 inputs (~6 min on 2 cores). So 'real total and spread' in NEXT 0b / 3 is DONE (no gain).
  NEXT check: odds.json 'count' grows by last night's games after each sports run (step 'Real game lines'); prob_inputs.json rows = 10 nightly.
- DONE Dec 16 (v12.49, PR #40): SPORTSBOOK LINE RECORD (also T2 / T7). scripts/book_record.mjs + book_record_lib.mjs in the sports robot right after
  book_props.mjs: saves the day's DraftKings player lines + the model's chance at the same line (data/sports/book_lines/DATE.json, started games
  keep pre-game rows), grades finished days from the tracker (DATE.json.gz, row = [game, player, stat, line, book over chance, over price, under
  price, model over chance, got]), rebuilds data/sports/book_record.json: lean-side hit rate by strength, $1 back at the book's prices, model vs
  book error, who is right when they differ, frozen paper tests LEAN55 / E5 / E10 (PROVEN = 300+ bets, 10+ days, both halves, ahead of the other
  side, t >= 2 by player-game). App: box "Sportsbook lines: are they right?" under the Kalshi combos. First day Dec 16: 173 lines, 44 players,
  3 games at 06:17 UTC (model 5+ pts from the book on 77 lines, 10+ on 28). No results yet. Dec 15 lines in git were fetched after tip: not used.
  NEXT for it: (a) after tonight's games check book_lines/2026-12-16.json.gz exists, book_record.json days = 1 and the box shows numbers;
  lines count should grow through the day (13 games); (b) after 5+ days: test the book line as a model input (walk-forward on the gz rows;
  expected to be the strongest single input) and whether the combos' "book-slid chance" helps hit rate; (c) if E5 / E10 lose (likely: the
  book knows late news), that is the honest answer for Salim: the model cannot beat the sportsbook's price, only cheap Kalshi legs can pay.
- DONE Dec 17 (v12.65, PR #52): SALIM'S DEC 16 PATTERN RULES AS MODEL INPUTS (was a NEXT idea under the combo rules). Five inputs in prob_model
  XTRA, all OFF: med (middle game of last 10 vs his level), floor (2nd-lowest of last 10), run2 (last two games both below / above his level),
  jumpy (minutes sd), boom (FIRST SPREAD INPUT, SPREADX: his own last-10 variance vs the usual curve at his level -> k x exp(-g z), g fitted
  on earlier games; feature 'dv' on every sample; engine saves dv in the day's ledger only when boom is on; prob_engine grading / prob_tickets /
  price_moves pass it to kOf; old days read the same). Test (inputs_test, 224 days, 563,215 lines, 6 periods): NONE passed. run2 5 of 6
  (0.17031 -> 0.17024, weight +0.07 to +0.14: two low games -> stays a bit lower, no bounce-back), boom 4 of 6 (0.17027; g 0.2 pts / pra,
  0.7 reb / ast; best 20% 82.6% vs 82.8%), med / floor / jumpy 2 of 6. All 14 together 0.17005 (5 of 6). Live chances unchanged (max diff 0).
  Nightly test is now 16 runs (~11 min on 2 cores; step limit 20 min).
  NEXT check: prob_inputs.json rows = 15 after the nightly learn run and 'updated' = today (if the step times out at 20 min: raise the limit
  to 30 in learn.yml). Three inputs sit at 5 of 6 (layoff, last1, run2) and each loses a different period (Dec 2025 / Jan-Feb 2026): try them
  as ONE combined "recent form" input (new id, same rule) before anything else; boom lost Jan-Mar 2026: try it only for reb / ast (g 0.7 there).
- DONE Dec 18 (v12.67, PR #54): RECENT-FORM BUNDLE (was "try them as ONE combined input"). research/nba_prob/inputs_test.mjs BUNDLE { form3:
  layoff + last1 + run2 } = one candidate, own id, same rule; if it passes, prob_inputs.json switchOn lists the three members (engine unchanged).
  Test (225 days, 564,397 lines, 6 periods): squared error lower 6 of 6, log error 5 of 6 (period 0, Dec 1 2025 - Jan 8 2026: 0.51132 ->
  0.51133), all 0.17031 -> 0.17005, best 20% 83.0% vs 82.9%. NOT KEPT, nothing on. Singles today: layoff 0.17015, last1 0.17020, run2 0.17024
  (5 of 6 each). learn.yml: inputs step limit 30 min, job 45 min (17 model runs; ~14 min on 2 cores here).
  NEXT check: prob_inputs.json rows = 16 and 'updated' = today after the nightly learn run; the form3 row shows in the app list after the
  next sports run (prob.json inputs.tested.rows). Do NOT loosen the rule or try more bundles until one wins (each extra try = more luck).
  If form3 passes one night: prob.json inputs.on = [layoff, last1, run2]; check the "why" notes and the ledger grade the next day.
  Period 0 is the weak spot for every input (first weeks, only one season of history then): that is T1 NEXT 2 (early-season handling).
- DONE Dec 19 (v12.79, PR #63): SWITCH-OVER HOOK ON THE REAL BOARD (was T2 NEXT 6 / the mission's "switch over automatically"). The board
  (NBA.json, "Best overs") is picked by Claude with Claude's own chance (hit_prob); the engine's old fresh record compares against a stand-in
  rule (7 of last 10), not against that. scripts/board_check.mjs + board_check_lib.mjs (sports.yml, right after the board, before the
  tickets): model chance for every board pick (same player / stat / target, from prob_ledger days[today]: mu + k + cal), saved only until
  its own game starts -> data/sports/board_check_ledger.json; graded next day from results.json -> data/sports/board_check.json {on, fresh,
  past, today.picks}. RULE (fixed, selftest guards the numbers): 10+ days, 300+ picks, model squared AND log error lower overall + both
  halves, top third of each day >= Claude's top third overall + both halves, 2+ luck units by day. on = true -> app Best overs (pr), my_tickets.mjs
  (leg prob) and parlays.mjs perGame (3 legs a game) use rankChance = the model's chance; Claude still picks players / targets; falls back
  by itself. research/nba_prob/board_test.mjs (nightly learn.yml, newest 60 days, ~3 s a day) -> board_check_past.json. REPLAY Dec 2-18,
  639 of 666 picks (27 two-stat combos not rated): hit 77.9%; Claude said 80.2 / model 76.1; squared error 0.1630 vs 0.1500, log 0.5075 vs
  0.4650, both halves; top third 86.5% vs 89.9%; said 90%+: Claude 218 picks hit 86.2%, model 93 picks hit 97.9%; luck 2.97 units, random
  third as good 0 of 2,000. Replay knows who really sat out (live does not): guide only. App: both numbers on each Best overs row + folded
  box "Claude's chance or the model's chance: who is more right?". Selftest 191.
  NEXT check: after the next sports run with games not started, board_check.json today.n > 0 (if 0 with open games: prob_ledger had no day
  for today or names did not match -> look at today.seen vs rated); the morning after, fresh.days = 1 and the box shows the live table;
  board_check_past.json 'updated' = today after the nightly learn run. Earliest possible switch: ~Dec 30 (10 days; 300 picks at ~40 a day).
  Do NOT change RULE after seeing live days. Ideas (each its own test): a mix of both chances (Claude knows late news, the model knows
  the numbers) scored walk-forward; model chance for two-stat combos (pts+reb etc.); kalshi_tickets.mjs pool still ranks by Claude's chance;
  tell the board prompt its 90%+ picks hit 86% (sports.mjs already feeds back tier hit rates: check it covers this).
- DONE Dec 20 (v12.84, PR #67): MIX OF BOTH CHANCES (was the idea "a mix of both chances scored walk-forward" under the Dec 19 switch-over hook).
  scripts/board_check_lib.mjs MIXW 0.5 / mixChance (half Claude, half model, log-odds) / scoreMix (same RULE, once vs Claude, once vs the
  model); board_check.mjs -> board_check.json mix + mixOn (mode 'mix'); rankChance + app use the mix only when mixOn; board_test.mjs (nightly)
  -> board_check_past.json mix. REPLAY Dec 2-19, 657 picks: squared error Claude 0.1606 / model 0.1475 / mix 0.1515, log 0.5016 / 0.4590 /
  0.4703, top third 86.9 / 90.2 / 89.3%; mix vs model -2.4 luck units. One-off: 75% model 0.1485, 25% 0.1556; walk-forward fitted weight
  (11 days) Claude -0.04, model 1.11, 0.1461 vs model 0.1430. NO GAIN in the replay (replay knows who sat out: live record decides).
  NEXT check: after the next sports run board_check.json has 'mix' and past.mix (app box shows the three-column table); after the first
  graded day (Dec 21 morning) mix.n = fresh.all.n. Do NOT change MIXW or try more weights (a new weight = a new id, record from zero).
  Still open from that list: model chance for two-stat combos (27 of 684 picks not rated), kalshi_tickets.mjs pool still ranks by Claude's chance.
- DONE Dec 21 (v12.92, PR #74): SPORTSBOOK ANCHOR (was the line record's NEXT (b): "test the book line as a model input"). scripts/book_anchor.mjs
  + book_anchor_lib.mjs in sports.yml right after book_record: pairs every Kalshi player line with DraftKings' line for the same player / stat,
  BOTH READ IN THE SAME RUN (files under 25 min old, same date; started games keep pre-game rows) -> data/sports/book_anchor/DATE.json ->
  graded DATE.json.gz -> data/sports/book_anchor.json. slid = model curve moved to agree with the book at the book's line (same as the combos'
  bookChance); price_blend_lib.buildBlend(days, freshFrom, { trainFrom }) does the walk-forward mix of Kalshi price + slid; frozen tests B1 / B3
  (mix 1 / 3+ points above full cost); second verdict 'slide' (model + book vs model alone, 10 new days, both halves, 7 of 10 days).
  GUIDE (Dec 16-20 paired afterwards from prob_prices + book_lines; book read up to hours AFTER the price = flatters the book; never counts):
  4 scored days, 6,141 lines: Kalshi price 0.1596, own model 0.1674, model + book 0.1606 (4 of 4 days: the strongest input so far by far),
  price + book mix 0.1598 (1 of 4), book weight 0% (t -0.11); B1 64 bets $1.006, B3 0. So: no value vs Kalshi's price so far.
  App: Sports > NBA > Kalshi safest combos > "Does the sportsbook know more than Kalshi's price?". Selftest 215.
  NEXT check: after the next sports run with games not started, book_anchor.json today.lines ~1,700 and data/sports/book_anchor/2026-12-21.json
  exists (if 'no new pairs' with open games: kalshi_props / book_props 'updated' older than 25 min at that step, or dates differ); the morning
  after: 2026-12-21.json.gz, freshDays = 1 once 1,500 earlier lines exist (they do). Do NOT change B1 / B3, MAX_AGE or FRESH_FROM.
  NEXT work (only when slide.status = 'proven', ~Dec 31): model tickets (prob_tickets.mjs) and player pages rank / show the model + book chance
  for players the book prices (hook on book_anchor.json slide.status, falls back by itself). If the mix is 'dropped': say on the player page
  price card that Kalshi's price already holds the sportsbook's view.
- DONE Dec 22 (v12.99, PR #79): TWO-STAT TARGETS (was the open idea "model chance for two-stat combos"). scripts/prob_pairs_lib.mjs: pr / pa / ra
  (pts+reb, pts+ast, reb+ast): expected number = sum of the two single mu; spread (fitK) + correction (platt + iso) fitted on the pair's own
  results in earlier games (fitPairs(M, samples)); pairChance(P, key, mu, line). prob_engine: PM = fitPairs, ledger day k / cal now also hold
  pr / pa / ra (players' mu unchanged: the sum is taken from mu.pts / reb / ast), grading -> L.done[d].pcal + record.pairs (fresh said vs hit).
  board_check: parseTarget knows 'N+ pts+reb' etc., isPair(); pair picks rated before their game, OWN record (board_check.json pairs,
  today.pairs), never in today.picks / the fixed RULE / rankChance; board_test.mjs (replay) still leaves them out.
  Test research/nba_prob/pairs_test.mjs (nightly learn.yml, ~3 min -> data/sports/prob_pairs_test.json): 229 days, 559,279 lines, refit every
  7 days, 6 periods: 80-90% said 85.3 / hit 85.2, 90%+ 94.5 / 94.4, squared error 0.1579 vs last-10 0.1706 (6 of 6), best 20% of 7-of-10 legs
  80.1% vs 68.3% (6 of 6). PASSED its bar (fixed before the run). Weak: May 18 - Nov 11 period, 80-90% hit 82.4% (same weak spot as NEXT 2).
  App: Best overs two-stat rows show "model X%" (only while prob_pairs_test.json passed) + table in the folded box. Selftest 233.
  NEXT check: after the next sports run prob_ledger.json days[today].k has pr / pa / ra and board_check.json has 'pairs' + today.pairs; on a day
  the board has a two-stat pick its row shows both numbers; the morning after, prob_ledger record.pairs.days = 1 with said ~ hit;
  prob_pairs_test.json 'updated' = today after the nightly learn run. Ideas: pair lines on the player pages and in "Model chances tonight"
  (FanDuel / DraftKings price these; book_props may carry them -> book record for pairs); pairs with threes or steals / blocks need new stats.
- DONE Dec 23 (v13.04, PR #83): NEW-DAYS TRIAL FOR INPUTS. Found: 'last1' was 5 of 6 periods for 8 nights, 6 of 6 on Dec 22 (period borders
  move a day every night; 16 inputs x every night = many looks) and the engine had switched it on at once. Now a past-test pass only STARTS A
  TRIAL: scripts/prob_trial.mjs + prob_trial_lib.mjs (sports.yml step right after the engine) -> data/sports/prob_trial.json { trials{id:
  status trial / on / dropped, days{d: n, sqB, sqC, lgB, lgC}}, open{today: live numbers copied from the engine's frozen ledger day + the
  candidate's}, on, summary }. FIXED RULE (selftest guards it): verdict only at 10 / 20 / 30 / 45 / 60 graded days; 20,000+ lines; squared AND
  log error lower overall + both halves; better on 60%+ of days; day-level t >= 2. First passing checkpoint = on; none by 60 = dropped for good.
  One trial at a time; the id is frozen; later past tests neither stop nor restart it. prob_engine uses onList(prob_trial.json) only.
  last1 on trial since Dec 23 (live model back to no extra input; last1 had moved expected PRA 2.2% on average, max 11.5%).
  Replay research/nba_prob/trial_test.mjs -> trial_results.json (rule NOT tuned on it; 230 days, 171 overlapping starts per input): useless
  inputs (0-2 of 6 periods, 9 of them) get through the new-days check alone in 9.4% (jumpy 25%, tot 23%), layoff / last1 / run2 in 42.5%.
  So: new days alone are no proof; past pass + new days together are much stricter than before; a small real gain is often dropped (accepted).
  App: Model chances > "New inputs being tested" shows ON TRIAL / SWITCHED ON / DROPPED + both errors. Selftest 247. Also removed the doubled
  college head-to-head step in sports.yml.
  NEXT check: after the next sports run prob.json inputs.on = [] and inputs.trials[0] = last1 'trial'; prob_trial.json open has today (342-ish
  players); the morning after: trials.last1.days has Dec 23 with n ~2,500-3,000 (if n is 0: names did not match the box scores). First
  verdict ~Jan 2 (10 graded days; needs 20,000 lines, else waits for day 20). Do NOT change RULE or restart last1. When an input ends 'on':
  run the nightly inputs test with BASE=<on list> (learn.yml env) so the others are tested on top of it. Idea, own id: the same trial for
  the form3 bundle only if it passes the past test by itself.
- DONE Dec 31 (v13.66, PR #135): WHERE THE PRICE KNOWS MORE + LEVEL ALARM. scripts/prob_gap.mjs + prob_gap_lib.mjs (sports.yml after the price mix,
  0.4 s) -> data/sports/prob_gap.json; app: Kalshi safest combos > "Where does the price know more than our model?". Every graded Kalshi line
  (prob_prices day files) in 9 group families, rules fixed first (id G1, do NOT tune): gap = model miss - price miss; FOUND t 3+ / LIKELY t 2+ per
  player-night AND both halves. First run (Dec 13-30, 29,823 lines): price 0.1594, model 0.1648 (t 6.67). Player groups known before the game: NO
  difference (starter / bench, usual minutes, teammates out old / fresh, back, second night); PRA lines likely (t 2.59); AFTER the game: nights with
  125%+ of usual minutes = 9% of lines, 35% of the gap (t 4.82). So "who sat" news is NOT the price's lead; "who will play MORE than usual" is a part.
  LEVEL ALARM (added after the first run; alarm, not a test: 5 graded days in a row model avg 2+ points under / over the price avg): RINGING, 'low' since
  Dec 25: model 39.0%, price 42.4%, hit 41.9% (Dec 13-21: 41.9 / 42.1 / 42.6). Engine ledger (all players) said - hit negative on the same 6 days (avg -0.021).
  Cause search (research/nba_prob/level_probe.mjs, ~90 s, writes nothing): model re-fitted with TRUE line-ups = live model on every day (no feed bug);
  league scoring flat; not a return to season average; no holiday effect last season; 'teammates out' part (FEATS 7 + 8) went from +0.01..+0.04 to
  -0.018 / -0.030 / -0.038 on Dec 25 / 28 / 29 (teammates back) and those players did their level anyway; on Dec 26 / 27 / 30 forecast = his level and the
  price still sat 3 points higher. REST NOT EXPLAINED. This also explains test 2 (board check ended Dec 30 at 10 days / 316 picks: model said 81.5%, hit
  88.9%, Claude's chance stays in charge) - the model's level, not its ranking, lost it.
  NEXT WORK (first T1 item next run; each its own fixed rule + walk-forward before anything is switched): (a) is 'teammates BACK' worth what the model
  takes? split FEATS 7 into out / back (two columns) or wait for the 'wo' trial (day 1: 0.16714 vs 0.17026, first check ~Jan 9) - wo counts a returning
  teammate per player; (b) does Kalshi list lines AROUND its own projection (selection)? compare the model's level on Kalshi-listed vs unlisted players
  per day (engine ledger has all players: avg -0.021 vs -0.034 on listed); (c) a 'recent league level' correction: last-7-days got / forecast over all
  players as one multiplier, tested walk-forward on the 236 days (must pass 6 of 6 like every input; do NOT hand-fit it to this week);
  (d) minutes: who plays 125%+ of usual? inputs to try: the starter he replaces is freshly out AND he started the last game (rc x fresh out).
  NEXT check: prob_gap.json 'updated' moves with every sports run; level.byDay grows by 1 a game day; the alarm clears by itself after a day under 2 points.
- DONE Dec 31 (v13.68, PR #136): LEVEL ALARM items (b) + (c). research/nba_prob/level_test.mjs + scripts/prob_level_lib.mjs (id LV1, fixed before the
  first run) -> data/sports/prob_level_test.json, nightly step in learn.yml after the inputs test (~100 s), app part probLevelHTML inside the
  "Where does the price know more" box, selftest 409. (c) "recent league level" (got / forecast of all players over the 7 or 14 days before, 300+
  player-games, cap 0.90-1.10): 237 days, 602,831 lines, base 0.17022 -> L7 0.17028 (1 of 6), L14 0.17026 (2 of 6), L7h half 0.17018 (4 of 6). NONE
  PASSED. Carry-over is real but weak (slope 0.64, corr 0.39, 172 days); on Dec 25-30 the prior-week level was 0.993-1.008, so it would have moved
  nothing. CLOSED: do NOT add versions. (b) selection: said - hit before Dec 25 -> Dec 25-30: Kalshi-listed line -0.002 -> -0.027; listed player,
  other line +0.001 -> -0.021; player not listed +0.046 -> +0.028. Same ~2-point shift in all three: NOT Kalshi choosing lines. CLOSED.
  NEW LEAD from (b): players Kalshi does NOT list: model said 40.0%, hit 36.0% (10,474 lines, too high on 16 of 17 days). Not checked yet whether this
  is only "bench / low-minute players" (compare with same-minutes players Kalshi does list) -> NEXT T1 work: that check; if it survives, "Kalshi lists
  him tonight" as a model input needs more price days (17 now) and a new-days trial; meanwhile tickets / top lists could show a small warning.
  Alarm cause still open: (a) wait for the 'wo' trial (~Jan 9), (d) minutes (who plays 125%+), and Ultron's calibration refit test (queued 4:43 AM).
  NEXT check: prob_level_test.json 'updated' = today after the nightly learn run; listed.after.days grows from Jan 1 (days after the alarm block).
- DONE Dec 31 (v13.69, PR #137): KALSHI'S EARLY LIST (id KL1; the "when is the list complete" question from Ultron's UL1). research/nba_prob/kalshi_list.mjs
  + scripts/kalshi_list_lib.mjs -> data/sports/kalshi_list.json (nightly step in learn.yml after the level test, ~15 s; counted days are kept in the
  file = a ledger), app part kalshiListHTML inside the "Where does the price know more" box, selftest 412. Source: data/sports/price_moves/DATE.json.gz
  (first time each line was seen, hours before his tip). TIMING: 91.9% of listed players are there 3+ h before tip (86.6% 6+ h, worst day 86.9%), so the
  list IS known in time. SPLIT (said - hit; early / not-early / never): 15-22 min -3.0 / +3.4 / +5.3; 22-28 +0.1 / +2.2 / +10.3; 28+ -0.3 / +4.9 / +16.9.
  Late-added players (last 3 h) look like listed ones (-2.9 / -3.5): the 3-hour list is weaker than the tip-off list. FORWARD CHECK (chance x earlier
  days' hit / said per bucket): 12 days, miss 0.19363 -> 0.19407, better 5 of 12, t 0.12 = NO GAIN; upper bound (never-listed only, added after the
  first run) 0.19635 -> 0.19572, t 0.43. Stage 'testing' until 10 days from Dec 31. Do NOT move the 3 hours / buckets / caps (a new number = a new id).
  NEXT check: kalshi_list.json 'days' grows by one each night after the learn run (Dec 31 is day 18); forward.fresh.days counts up to 10 (~Jan 11),
  then stage = passed / failed by itself. If 'failed': close the list lead. If 'passed': test "on the early list" as a model input in inputs_test.mjs
  (needs a saved history of the list: only price days since Dec 13 exist, so a 6-period test is not possible before ~spring; a new-days trial instead).
- NEXT (in order):
  0. Check the nightly step ran: data/sports/prob_inputs.json 'updated' = today (learn robot runs ~17:00 UTC; takes ~14 min on 2 cores; 30-min limit);
     prob.json has 'back' (4 rows) and 'inputs.tested'. A pass there now only starts a trial (see Dec 23): check prob_trial.json, not inputs.on.
  0b. DONE Dec 24 (v13.14, PR #93): layoff as a step + the games after it. prob_model.mjs XTRA + 'lay3' (yes / no: missed 3+ team games) +
     'back' (2nd game back 1, 3rd 0.5; row._lay set in ingest = team games missed before each past game); inputs_test BUNDLE ret = layoff +
     back. Raw: first game after 3+ missed (702) 83% minutes / 85% PRA; 2nd 95 / 94; 3rd 99 / 96. Test (230 days, 579,564 lines, base 0.17022):
     lay3 0.17012 5 of 6 (-14% PRA), back 0.17024 1 of 6, ret 0.17009 5 of 6, layoff 0.17006 5 of 6. NONE PASSED; all lose period 1
     (Dec 1 2025 - Jan 9 2026). Layoff family is closed unless a new data source comes. Do NOT add more layoff shapes (luck hunting).
     Still open: the injury-report tag ("questionable" / "probable") needs a HISTORY of reports first: report.json is today's only, so
     start saving a dated copy every sports run (data/sports/tracker/report_log) and test after 30+ days. Real game total and spread
     (ESPN pickcenter): odds.json already feeds tot / spr / sprSt (1-2 of 6 periods), so that lead is weak too.
     NEXT check: prob_inputs.json after the nightly learn run has 18 rows (lay3, back, ret among them); the step stays under 30 min
     (20 variants; ~25 min on 2 cores here, GitHub was 14 min for 17).
  0c. DONE Dec 24 (v13.19, PR #96): INJURY TAG LOG (was "start saving a dated copy every sports run" in 0b). scripts/injury_log.mjs +
     injury_log_lib.mjs, sports.yml step after the game lines: today's + tomorrow's games NOT started -> ESPN summary injury list ->
     data/sports/injury_log/DATE.json (per game: players { tags [[time, tag, fantasy tag]] written only on change, 'Off list' when no longer
     listed, why, since }, first / last look, reads); a started game is never touched. Next day graded from tracker box scores (rows: tag at
     last look, first tag, hrs = last look before tip, reg = 15+ usual min and played in last 3 weeks, played, min / PRA vs usual of last
     10; base = same teams' regulars never listed; no box score = void) -> data/sports/injury_log.json (tags, moves, recent, today, base).
     App: Sports > NBA box "Injury tags · what happened next" (injTagsHTML, slot nbaInj). COUNTING ONLY. BAR FIXED (READY, do NOT change):
     a tag is tested as a model input after 30 game days AND 100 cases of that tag. ESPN shows only Out / Day-To-Day so far (Doubtful /
     Questionable / Probable are mapped if they appear). First file: Dec 25, 5 games, 26 listed (24 Out, 2 Day-To-Day).
     NEXT check: injury_log.json days = 1 on Dec 26 after the first run with Dec 25 box scores; 'reads' per game grows through the day
     (about every 2 h + the pre-tip run); lateLook (last look 3+ h before tip) stays small, else add the log to the pre-tip timer path.
     THEN (about Jan 25): research/nba_prob test of 'dtd' as an input (minutes / PRA factor for Day-To-Day regulars who play) on these
     days, walk-forward, same rule as the other inputs; also "Day-To-Day teammate" as a usage input for the others.
- DONE Dec 26 (v13.31, PR #107): TEST 1 PASSED + TEST STAGES. prob_ledger record.passed turned true with the Dec 22 games (bar of Dec 11,
  unchanged) and nothing showed it. scripts/prob_stage_lib.mjs (stageOf / barOn / luck) reads the same record -> prob.json record.stage
  every run {state passed / fell / early / behind, first, since, off, luck, words}; app: badge TEST 1 PASSED (red TEST 1 LOST if it falls
  back) + box "Where the model stands" (test 1, test 2 = board check, money line). 13 fresh days: model best 20 a day 213 / 251 (84.9%),
  counting rule 192 / 251 (76.5%); days better 7 / worse 3 / same 3; first 6 days only 91 vs 90 (1 leg), last 7 days 122 vs 102; exact
  sign-flip luck check 2.5%. HIT RATE ONLY, no price test passed. Nothing switched: the ranking switch stays with the board check
  (test 2: day 4 of 10, 138 of 300 picks, earliest ~Dec 30). Selftest 290.
  NEXT check: prob.json record.stage exists after the next sports run with games; state stays 'passed' as Dec 25+ days are graded (the
  first half is thin: if it turns 'fell' the box goes red by itself, do NOT touch the bar); when board_check.json on = true the box's
  test 2 row turns green by itself (check the wording then).
  1. Check the first ledger day frozen with the new correction (prob_ledger.json days[...].cal.pts has 4 parts, from Dec 13) grades fine.
  2. DONE Dec 27 (v13.38, PR #113): WEAK SPOT + A THIRD SEASON. Measured first: lines called 80-90% hit 84.4% in the playoffs (bench players
     79.7%, their PRA 83% of expected, minutes 89%), 82.4% in a team's first 10 games of a season (first 5: 81.3%, all bands low, PRA 96%), 85.5% elsewhere.
     With 2 seasons the model had never seen a playoff run or a season start before predicting one -> NEW DATA: every 2024-25 game
     (data/sports/tracker/history_2024.json.gz, 1,315 games; history_backfill.mjs takes FILE / FROM / TO / SEASON; prob_rows.mjs olderRows / allRows3).
     research/nba_prob/third_season_test.mjs (rules fixed first; weekly in learn.yml when prob_third.json is 6+ days old; ~8 min) -> data/sports/prob_third.json:
     PART A 2 vs 3 seasons, 232 days, 584,165 lines, 6 periods: PASSED 6 of 6 (error 0.17070 -> 0.17034, log 6 of 6, best 20% 82.9 -> 83.1, board rule 73.9).
     Weak spots NOT fixed by it (playoffs 83.8%, bench 80.5%, season start 82.1%). PART B inputs on 3 seasons (prob_model.mjs XTRA 'po' = playoff game x
     bench share, 'ss' = season start level; left out of inputs_test.mjs via ELSEWHERE): po 4 of 6 (size -20% PRA; playoff bench 80-90% lines 80.5 -> 86.1,
     230 lines; May 20 - Nov 14 worse), ss 1 of 6 (-3%), both 3 of 6 -> NOT KEPT. Season-start level idea is closed.
     A pass only starts a NEW-DAYS TRIAL: scripts/prob_third.mjs + prob_third_lib.mjs (sports.yml after the input trial) -> data/sports/prob_third_trial.json
     (id 'older', started Dec 26, same RULE as input trials, checks at 10 / 20 / 30 / 45 / 60 game days; saves only BEFORE the first tip, 3-season model
     learns from games before today only; a late look differs a lot (statuses change): never drop the 'early' guard). Live model reads 3 seasons only
     when it ends 'on' (prob_rows.mjs modelRows, used by prob_engine + prob_trial). prob.json 'third' -> app box "A third season of games to learn from".
     NEXT check: prob_third_trial.json open has Dec 27 after the first pre-tip sports run (learned ~56,400 player-games, ~20 s more), days = 1 on Dec 28;
     prob.json has 'third'; first check after 10 game days (~Jan 6). When it ends 'on': re-run the nightly research tests on allRows3 too (they
     still use allRows) and say so on the board. 'po' is a LEAD for the April 2027 playoffs: before them, (a) the live engine must pass tonight's
     playoff flag to state.features (10th argument; h2h.json game needs season type) and the tracker must save row.po for this season's games,
     (b) start it as its own new-days trial on playoff days (new id, rule fixed first). Do NOT switch it on from the past test.
     Not tried (each needs its own fixed rule): wider curve (spread input) in a team's first 5 games; "role just changed" (started 1-4 of his last 5:
     PRA 83-92% of expected in the weak spots, 100% in 2025-26 regular season, 92% this season).
  2b. DONE Dec 29 (v13.54, PR #125): WITH / WITHOUT TEAMMATES INPUT 'wo' (new idea; "role just changed" still not tried) + TRIALS SIDE BY SIDE.
     prob_model.mjs XTRA[18] 'wo' (State.pl = who played each game, State.woOf): for every regular teammate q, [q out tonight - share of his last 5
     team games q missed] x log((avg without q + 1) / (avg with q + 1)) x n / (n + 5); last 40 games for this team since q joined; 5+ with, 2+ without;
     held to -1..+1. RULE FIXED BEFORE THE FIRST RUN, do NOT tune (a new number = a new id). inputs_test (235 days, 596,941 lines, 6 periods): 6 of 6,
     error 0.17024 -> 0.16962 (log 0.51144 -> 0.50986), best 20% 82.9 -> 83.2 (board rule 74.0), weight +0.27 to +0.41; FIRST input to pass alone on
     its first run. last1 also 6 of 6 again (0.17015); all 17 together 0.16947 (5 of 6). Hit rate only, small step, no price test.
     prob_trial_lib.mjs: MAXRUN 3 trials side by side (runningAll, dayList; T.open[day] is now a LIST, one entry per trial; old one-entry days read),
     one trial per row kept alone AND ahead of the board rule (prob_inputs.json rows carry 'ahead' + 'inputs'), same id never twice; RULE unchanged.
     prob_trial.mjs: a trial's first day = the day AFTER it started; a day is saved only in the engine's own run (LD.at under 20 min old) so the
     candidate never sees a later injury list. inputs_test.mjs ONLY=a,b = quick look at some inputs (never saves). sports.yml trial step 300 s
     (2 trials = 27 s here). Selftest 379.
     NEXT check: prob_trial.json trials.wo exists (since Dec 29) after the first sports run with the new code; on Dec 30 open['2026-12-30'] is a list
     with last1 + wo (213-ish players each) saved by the last run before the first tip; Dec 31 wo days = 1. First check after 10 game days (~Jan 9).
     If wo days stay 0: the 20-minute same-run guard never matched (look at prob_ledger days[today].at vs the trial step's time in the run log).
     When it ends 'on': player page / head-to-head note "with X out he averages ..." can use State.woOf (T0 'what changed' idea). Live risk to watch:
     past games know who really sat, live only the injury report (Questionable players who sit are missed).
  2c. DONE Dec 30 (v13.57, PR #128): ROLE + SCHEDULE INPUTS (was "role just changed", not tried). prob_model.mjs XTRA[19..21], all three fixed
     before the first run, do NOT tune (a new number = a new id): mix = 1 - |2 x share of last 5 started - 1| (in-between role) | rc = started his
     last game (1 / 0) - share started of the up to 9 games before it (fresh change) | g4 = team games in the 3 days before tonight / 2, max 1.
     ONLY=mix,rc,g4 inputs_test (235 days, 596,941 lines, 6 periods, base 0.17024): rc 0.17015, 5 of 6 (lost the NEWEST period; PRA +0.059,
     ast +0.089), mix 0.17022, 3 of 6 (-0.038), g4 0.17023, 2 of 6 (+0.018), all three 0.17013, 5 of 6. NONE PASSED, nothing on. They are in
     the nightly test now (step ~14 min, limit 30); a pass there starts a trial by itself (one slot free: last1 + wo run). Role family is
     closed: no more role shapes. Schedule density adds nothing over back-to-back + long rest. Selftest 386.
     NEXT check: prob_inputs.json after the nightly learn run has rows mix / rc / g4 (kept false unless 6 of 6) and the step stays under 30 min.
  2d. DONE Dec 30 (v13.61, PR #131): SHOT ATTEMPTS = NEW DATA + 2 INPUTS. scripts/shots_lib.mjs (shotsOf / shotOk / fillShots) adds fg / fga / tpa /
     fta to every played row (ftm = pts - 2 fg - tpm); tracker.mjs: new games at once + 200 older games a run (db.shots = filled games, db.shotsTry =
     failed tries, 3 max); scripts/shots_backfill.mjs filled history_2025 + history_2024 (2,631 games, 100% of rows). prob_model.mjs XTRA[22..23],
     fixed before the first run, do NOT tune: shot = log((last-10 pts + 1) / (pts his shots give at his own accuracy + 1)) (own accuracy = all earlier
     games, pulled to the league's with 100 / 200 / 50 tries; threes +0.5; PRA with points swapped; reb / ast 0; needs 5 of 10 games with data) |
     vol = log((tries a minute last 5 x expected minutes + 1) / (usual tries a minute x minutes + 1)) (usual = 0.93 decay + 60 league minutes;
     threes from three-point tries). ONLY=shot,vol (236 days, 600,656 lines, base 0.17023): shot 0.17014, 5 of 6 (lost period 5), size pts -0.376 /
     tpm -0.608 / PRA -0.342; vol 0.17026, 2 of 6, size pts +0.193 / tpm +0.455; both 0.17015, 6 of 6, best 20% 82.9 -> 82.6. NOTHING ON.
     Bundle 'shots' = shot + vol in inputs_test BUNDLE, named AFTER the run (a lead only). Selftest 394.
     NEXT check: games.json rows all have fga after 3 sports runs (log line "tracker: shot attempts filled for N older games, 0 left"; db.shotsTry
     empty); prob_inputs.json after the nightly learn run has rows shot / vol / shots and the step stays under 30 min (now 27 variants, ~16 min);
     if 'shots' is kept there a trial starts by itself (third slot). Do NOT add more shot shapes to make it pass. Ideas the new data opens (each its
     own test): the error is all in pts / tpm / PRA, so score those stats alone; player page + head-to-head "shots tried" row (display); a grey
     head-to-head note "more shots fell than usual lately" needs wo_note-style test before any color; free-throw tries as a foul-drawing read.
  3. More inputs, keep only what improves history_test: real game total and spread (ESPN pickcenter) instead of the team-strength stand-in,
     confirmed starters, due-down / bounce-back after a big or bad game, reasons from data/sports/why.json, injury exits as a separate risk.
  4. DONE (seen Dec 29): the ticket test has run on the full season with allRows since v12.73 (Dec 19); this line was stale.
  5. Keep checking prob_ledger.json fresh days (needs 10 days, both halves, before any switch-over).

## T2 Automatic best tickets from the engine
- DONE Dec 11 (v12.03, PR #12): scripts/prob_tickets.mjs + prob_tickets_lib.mjs in the sports robot (after the Kalshi value step), SHADOW mode.
  15 styles (1/2/3/4/6 legs x Safest 90%+ / Safe 80-90% / Strong 70-80%), frozen at first tip, graded next day from the tracker.
  Output data/sports/prob_tickets.json + prob_tickets_ledger.json (record per style; LEADING only with 15+ priced tickets on 7+ days and
  paper profit in both halves). Test: research/nba_prob/tickets_test.mjs (2 legs safest 91% vs 73% board way; 4 legs 81% vs 54%; 6 legs 71% vs 40%).
  Real Kalshi prices (394 legs): NO value edge; model 10+ pts above the price hit 39% (price 54%) -> price check leaves those legs out.
  App: Sports > NBA > "Model tickets · tonight" (IN TEST).
- DONE Dec 13 (v12.25, PR #21): every Kalshi NBA player line saved by scripts/value.mjs -> data/sports/kalshi_props.json; prob_tickets.mjs prices
  from it (80 -> 1,277 priced lines, 2 -> 69 of 138 ticket legs with a price on Dec 13); graded priced lines archived in
  data/sports/prob_prices/DATE.json.gz. Dec 11 + Dec 12 graded fine (voids handled). Price check now leaves out ~50 legs a day (was 14).
- DONE Dec 17 (v12.63, PR #50): KALSHI PRICE STUDY (was NEXT 2 here and T7 NEXT 2). scripts/price_study.mjs + price_study_lib.mjs in the sports
  robot right after prob_tickets.mjs: reads every data/sports/prob_prices/DATE.json.gz -> data/sports/price_study.json (who: model vs Kalshi mid
  price error by day / stat; bands: by YES price, really hit, $1 on YES / NO after fee; tests: frozen Y5 / Y10 / N5 / N10 = buy the side the
  model gives 5 / 10+ points more than its full cost, control = other side of the same line; 'all' days and 'fresh' days). PROVEN only on days
  from Dec 17 (FRESH_FROM; Dec 13-16 were seen first): 300+ bets, 10+ days, both halves up, ahead of control, t >= 2 by player-day.
  App: Sports > NBA > Kalshi safest combos > "Is Kalshi's price right?". DNP = void (Kalshi's market text: inactive player settles at a fair price).
  First run (Dec 13-16, 7,047 lines): price closer than model on 4 of 4 days and all 5 stats (error 0.1601 vs 0.1631); 10+ apart: model right
  378 of 814; price fair at every level; YES back $0.59 (under 10c) .. $1.00 (90c+), NO back $0.79 .. $1.00; Y5 $1.02 (t 0.2), Y10 $1.06
  (t 0.5), N5 $0.99, N10 $1.24 (228 bets, t 1.5, both halves up: the one lead, unproven). NO EDGE SHOWN YET.
  NEXT check: price_study.json 'updated' moves every sports run, freshDays grows by 1 a game day (Dec 17 graded on Dec 18), tests[].fresh.n > 0.
  Dec 15 file has 249 voids of 455 (lines for players who did not play that day): harmless, but look at why. Ideas: the Kalshi price as a
  model input (T2 NEXT 4) now has a ready data reader; a "today" list of lines where N10 fires only AFTER it is proven; same study at the
  pre-tip run's prices (are legs cheaper in the morning?): needs a second saved snapshot per day.
- DONE Dec 17 (v12.64, PR #51): KALSHI PRICE MOVES, "buy early or late?" (was the idea "are legs cheaper in the morning?" here and in T7 NEXT 2).
  scripts/price_moves.mjs + price_moves_lib.mjs in the sports robot right before price_study.mjs: every run adds that run's kalshi_props prices
  to data/sports/price_moves/DATE.json.gz (per line: first price of the day + last price before HIS tip-off, each with the model chance then)
  and rebuilds data/sports/price_moves.json (drift: early vs late price error; cost: same legs early vs late; tests: frozen OY10 / ON10 = buy
  at the open where the model is 10+ points past the full cost, MU5 / MD5 = follow a 5+ point move at the close; control = other side).
  Early = 4+ h before his game, late = inside 3 h, 3+ h apart. Dec 13-17 rebuilt from the 85 saved commits of kalshi_props.json
  (research/nba_prob/price_moves_backfill.mjs; needs git fetch --shallow-since=2026-12-12). FRESH_FROM Dec 18. App: Kalshi safest combos >
  "Buy early or late?". First read (Dec 13-16, 6,521 lines with both prices): late price closer on 4 of 4 days (0.1588 vs 0.1619); buy / sell
  gap 2.9c -> 1.9c; safe YES legs 93.8c early vs 92.8c late ($0.985 vs $0.996 back, t -10), safe NO 96.5c vs 95.9c ($0.993 vs $1.000):
  COMBOS ARE CHEAPER CLOSE TO THE GAME. Tests: OY10 $0.91 (195 bets), ON10 $1.31 (296 bets, t 2.1, both halves; same days and mostly the
  same lines as the price study's N10: ONE lead, not two), MU5 $1.05, MD5 $1.05 (t under 1). NOTHING PROVEN.
  NEXT check: price_moves.json 'updated' moves every sports run; data/sports/price_moves/TODAY.json.gz 'snaps' grows by 1 a run until the
  last tip; 'waiting' drops to 0 and gradedDays grows the morning after; freshDays counts from Dec 18. Ideas: tell Salim "place combos in the
  last 1-2 hours" inside the combo box once 10 days agree; freeze the combos' price check at the late price; a middle snapshot (which hour
  does the gap close?); ON10 as an alert list only AFTER it is proven; resting buy orders at the morning bid (would the safe legs fill
  cheaper than the late ask?) needs Kalshi trade prints.
- DONE Dec 18 (v12.70, PR #56): PRICE + MODEL MIX (was NEXT 4 "use the Kalshi price as a model input"). scripts/price_blend.mjs +
  price_blend_lib.mjs in the sports robot right after price_study.mjs -> data/sports/price_blend.json. Per day: logistic mix a + b logit(price
  mid) + c logit(model), fitted on EARLIER days only (needs 1,500 lines), scored on that day (error price / model / mix), model share =
  c / (b + c), luck check on c by player-day. Frozen tests M1 / M3 = buy the side the mix puts 1 / 3+ points above its full cost (fee in),
  control = other side. FRESH_FROM Dec 18; mix PROVEN = 10+ fresh days, error under the price overall + both halves + 7 of 10 days + t >= 2;
  DROPPED = no better and 3 or fewer of 10 days. App: Kalshi safest combos > "Does our model know more than the price?". Selftest 174.
  First run (Dec 13-17, 7,756 lines): share 15% (b 0.88, c 0.16, t 1.01); forward 3 days price 0.1544 / model 0.1574 / mix 0.1546, mix
  ahead 1 of 3 days; M1 137 bets $1.06 (t 0.4), M3 12 bets $1.17 (t 0.6), seen days. THE MODEL ADDS NOTHING PROVEN ON TOP OF THE PRICE.
  tonight.list (lines passing a rule) stays empty until a test is PROVEN, then fills by itself (36 of 2,656 lines would pass M1 on Dec 18).
  NEXT check: price_blend.json 'updated' moves every sports run; freshDays = 1 on Dec 19 (after Dec 18 is graded), tests[].fresh.n ~45 a
  day for M1. If the mix is DROPPED after 10 days: show Kalshi's price as the leg chance wherever a price exists (combos / player pages)
  and stop calling model-vs-price gaps "value". If PROVEN: use the mix chance for combo legs (a logic change: needs the combo past test
  re-run with it). Ideas: a third input (sportsbook line from book_lines, 2 days saved so far); the mix per stat (pts looked best);
  the late price (price_moves) instead of the run's price; does the model matter more on lines whose price moved (late news)?
- DONE Dec 19 (v12.73, PR #59): FULL-SEASON TICKET TEST (was T1 NEXT 4). research/nba_prob/tickets_test.mjs on allRows (Dec 1 2025 -> now,
  226 days, 6 periods, fit every 7 days before Nov 12 2026 then daily; ~3 min) -> data/sports/prob_tickets_test.json, nightly step in learn.yml;
  prob_tickets.mjs reads it (old research/nba_prob/tickets_results.json = fallback) -> record.styles[].test {ahead, of, worst, needsPayWorst},
  test {periods, allAhead}; app: Honest record + folded table "All 15 ticket types"; selftest 179. Model vs board-ranking, same builder:
  ahead in every period in 14 of 15 styles (single safe 5 of 6); safest 2 / 3 / 4 / 6 legs won 90.3 / 84.7 / 79.8 / 69.7% (board 74.7 / 64.2 /
  54.0 / 39.5); said vs won within 1 pt for safest and strong, safe band wins 1-3.5 pts under said (single safe said 89.5, won 86.0).
  Prices (768 legs, 16 days): 5+ above the price -4.2% per $1, luck 69%: no value edge. Win rate, not profit.
  NEXT check: prob_tickets_test.json 'updated' = today after the nightly learn run (if the step times out at 12 min: fit every 14 days);
  prob_tickets.json test.periods = 6 after the next sports run (if missing: the robot still reads the old file). Open: the "safe" band
  (80-90%) wins less than said in 5 of 6 periods for singles: its legs sit just above the 80% cut (picked because they look high), a
  selection effect; a shrink for picked legs needs its own walk-forward test. Sportsbook parlay prices are still missing: book_props
  only has single lines; without real ticket payouts no style can be called profitable.
- DONE Dec 19 (v12.78, PR #62): PICKED-LEG CHECK (was the open point "safe band wins less than said: a shrink for picked legs needs its own
  walk-forward test"). research/nba_prob/tickets_test.mjs part 3 (same nightly run, +0 s) + pickedStudy / fitSlide / slideP in
  scripts/prob_tickets_lib.mjs -> prob_tickets_test.json 'picked'; prob_tickets.mjs passes it on (test.picked) and applies a KEPT slide by
  itself (ticket.honest; SL = T.picked.slides); app: Honest record > "Do picked legs hit as often as the model says?" (ptixPicked); selftest 185.
  Rule (fixed before the run): one slide per band, fitted on earlier days' picked legs (300+), kept only if log AND squared error are lower in
  all 6 periods. Result: NOT KEPT (0 / 0 / 1 of 6). Picked legs said vs hit: safest 94.3 / 94.3, safe 88.5 / 88.5, strong 79.3 / 79.7
  (10,335 legs): the bands are honest as a whole. The gap is only in the FIRST picks of the safe band (3 highest chances a day): said 89.5,
  hit 86.0 (678 legs, z -3.0); safest first picks 95.5 / 94.5 (z -1.2); strong 79.8 / 80.4. A band slide cannot fix a top-of-band effect.
  NEXT check: prob_tickets_test.json has 'picked' after the nightly learn run; prob_tickets.json test.picked after the next sports run.
  ONE allowed follow-up (second try, say so): a within-band slope (chance pulled toward the band's middle, a + b logit, fitted on earlier
  days) scored the same way; if it also fails, stop: the per-style past win rate already shown is the honest number for singles.
- DONE Dec 21 (v12.95, PR #76): SAME TARGET, TWO PRICES (the other direction of the sportsbook anchor: is the SPORTSBOOK bet a bargain when
  Kalshi's price disagrees?). scripts/book_value.mjs + book_value_lib.mjs in sports.yml right after book_anchor: every target priced by both
  DraftKings (over X.5, real odds) and Kalshi ("reaches X+1", ask - bid <= 6c), both files under 25 min old, started games keep pre-game rows
  -> data/sports/book_value/DATE.json -> graded DATE.json.gz -> data/sports/book_value.json. Frozen tests V2 / V5 ($1 at the book's odds on the
  side Kalshi's middle says pays 2%+ / 5%+ too much); PROVEN = 300+ bets, 10+ days from Dec 21, both halves, ahead of the other side, t >= 2.
  GUIDE (Dec 16-20, paired afterwards, never counts): 1,065 shared targets, miss Kalshi 0.2469 vs book 0.2459 (Kalshi closer 2 of 5 days);
  V2 74 bets -11.9% (other side -1.0%), V5 26 bets -1.6%: no bargain so far. Seen in the pairs: Kalshi's middle sits ~2-3 points BELOW the
  book's no-cut chance on most targets (fits "YES at the ask loses 9%"). App: Kalshi safest combos > "Same target, two prices". Selftest 221.
  NEXT check: after a sports run with games not started, book_value.json today.lines ~50 per 2 open games (Dec 21 dry run at 01:29Z: 57
  targets, 2 games, V2 fires on 1) and data/sports/book_value/DATE.json exists; the morning after: DATE.json.gz and tests[].fresh.n > 0
  (~15 V2 bets a full day -> 300 bets takes ~3 weeks). Do NOT change V2 / V5, MAX_SPREAD, MAX_AGE or FRESH_FROM. The reverse direction (buy on Kalshi where the
  book disagrees) is the book anchor's B1 / B3: do not duplicate it. Real open idea: FanDuel lines (Salim bets there) next to DraftKings if a free feed exists.
- DONE Dec 22 (v13.01, PR #81): PICKED-LEG CHECK, SECOND AND LAST TRY (the "ONE allowed follow-up" above). fitTilt / tiltP / tiltStudy in
  scripts/prob_tickets_lib.mjs (level + slope per band, chance' = sigmoid(a + b logit(chance)), b held 0..2, earlier days' picked legs only,
  300+); research/nba_prob/tickets_test.mjs part 3b -> prob_tickets_test.json picked.tilt (same nightly step, test now ~5 min here);
  prob_tickets.mjs passes it on (test.picked.tilt) and applies a KEPT tilt by itself (honestP: tilt first, else slide); app ptixPicked
  "Second try" part; selftest 238. Result, 229 days, 6 periods, 10,497 legs: NOT KEPT, better in 2 / 1 / 2 of 6 (safest / safe / strong);
  top Safe picks said 89.5 -> tilted 88.8, hit 86.6 (z -2.36 -> -1.72); slopes now 0.42 / 0.39 / 1.55. STOP: no third version (do not
  try per-rank, per-stat or first-pick-only corrections: that is fitting the past). Honest reading for Salim: a top Safe single = ~86-87%.
  NEXT check: prob_tickets.json test.picked.tilt appears after the next sports run; prob_tickets_test.json picked.tilt stays after the nightly run.
- DONE Dec 25 (v13.24, PR #100): LEGS MOVING TOGETHER (was NEXT 4 "correct 'model said' for legs moving together"). togetherStudy / togetherP /
  kindOf in scripts/prob_tickets_lib.mjs; research/nba_prob/tickets_test.mjs part 4 -> prob_tickets_test.json 'together' (same nightly step,
  +0 s); prob_tickets.mjs passes it on (test.together) and applies a KEPT correction by itself (ticket.together); app: Honest record >
  "Do legs of one night win and lose together?" (ptixTogether); selftest 273. Link per kind of pair (rho: 0 = on their own), fitted on
  earlier days' picked legs only (1,000+ pairs per kind); corrected ticket chance = said x pair factors. Rule fixed before the run: kept
  only if the better forecast of ticket results in all 6 periods on both scores. Result, 231 days, 6 periods: NOT KEPT (3 of 6). Pairs
  both hit vs on their own: teammates 73.3 / 73.5 (8,144, link 0.036, periods -0.01 .. 0.10), same game other team 73.9 / 74.0 (9,910,
  0.007), different games 76.7 / 76.5 (75,539, 0.007). Tickets of 2+ legs (6,995): won 63.0, said 63.6, corrected 64.2 (the small
  positive links push the wrong way: tickets win slightly LESS than said, a level effect not a link). By size won / said: 2 legs
  77.0 / 77.7, 3 legs 67.7 / 68.3, 4 legs 59.7 / 60.1, 6 legs 46.0 / 46.7. So "said" on a ticket can be read as it stands (about
  half a point high). STOP here: no per-stat / per-band link versions (that is fitting the past). NEXT 4 is closed.
  NEXT check: prob_tickets_test.json 'together' stays after the nightly learn run; prob_tickets.json test.together after the next sports run.
- DONE Dec 25 (v13.25, PR #101): WAITING ORDERS ON PLAYER LINES (was the open idea "resting buy orders at the bid: would the legs fill cheaper
  than the ask? needs Kalshi trade prints" here and T7 NEXT 2 "the only way these combos earn is CHEAPER legs"). research/kalshi_rest_props/
  fetch.mjs (public Kalshi: /events?series_ticker=..&status=settled&with_nested_markets=true -> /markets/candlesticks, 100 tickers a call,
  hourly; tip-off = expected_expiration_time - 3 h; one file per game day data/sports/rest_props_days/DATE.json.gz, written once, days not
  finished 36 h ago are left; nightly run stops 2 pages into days on file, 'all' reads everything) + scripts/rest_props_lib.mjs
  (usable / ordersOf / bandOf / judge / restCells) + test.mjs -> data/sports/rest_props_test.json; nightly step in learn.yml; app: Kalshi
  safest combos > "Wait for a better price?" (restPropsHTML, RPT); selftest 276. RULES FIXED BEFORE THE RUN (do NOT change; a new number =
  a new test): order at the full hour <= tip - 6 h, NO at 1 - ask / YES at the bid, gap <= 5c, cancelled at the last full hour before tip,
  STRICT fill = market went through our price, no maker fee (fee type quadratic), 12 groups (side x price paid), LEAD = 500+ fills, +1.0c,
  5 of 6 periods, t >= 3 by game day, easy fills > 0. RESULT, Nov 1 - Dec 23, 50 days, 71,343 lines: NO -1.53c a filled contract (50%
  filled, 1 of 6 periods, t -3.4), YES -0.26c (59%, 4 of 6, t -1.1); paying the ask -2.70 / -2.62c; UNFILLED orders would have made
  +3.51 / +3.00c = the fills are the bad ones. 0 of 12 groups pass; closest YES at 90-99c +1.18c (1,219 fills, 5 of 6, t 1.8). NO
  FORWARD STREAM (no LEAD). Kalshi keeps nested markets only for ~2 months of settled events (older = 0 markets), so the test window
  slides; old day files stay, so the sample grows by a day a night.
  NEXT check: rest_props_test.json 'updated' = today after the nightly learn run and 'days' grows by 1 per game day (Dec 25 is added on
  the Dec 27 night run); step under 2 min on GitHub. From this sandbox Kalshi answers 429 in bursts (the fetch waits and retries; a
  failed day is asked again next night). If a group ever turns LEAD by itself: build the frozen forward paper stream then (orders from
  kalshi_props at the first run 6+ h before tip, fills from /markets/trades the next morning), not before. Do NOT try other order times
  (3 h / 1 h), tighter gaps or per-stat cuts on this data: that is fitting the past.
- DONE Dec 28 (v13.49, PR #121): SPORTSBOOK-COUNTED PICKS, id BP1 (the ticket side of the anchor's "NEXT work: tickets rank by model + book").
  scripts/book_pick.mjs + book_pick_lib.mjs (sports.yml right after book_anchor; reads only data/sports/book_anchor/DATE.json(.gz), no requests)
  -> data/sports/book_pick.json. Each day, from the same paired rows: the 10 safest legs per band (90%+ / 80-90% / 70-80%, one leg per player,
  highest Kalshi line still in the band) picked by the model alone ('m') and by the model slid to the sportsbook's line ('b'); graded next day
  (did not play = no bet); paper $ at Kalshi's ask + fee shown, not in the verdict. RULE FIXED BEFORE THE FIRST RESULT (selftest guards it):
  new days from Dec 28; verdict only at 10 / 20 / 30 new game days; ON = 300+ picks each way, hit rate higher overall + both halves, ahead on
  60%+ of differing days, daily gap t >= 2, AND book_anchor slide 'proven'; not ON at day 30 = dropped for good.
  GUIDE (Dec 21-27, 6 days, never counts): model alone 90.6% of 180 (safest 96.7 / safe 96.7 / strong 78.3), with sportsbook 88.9% (93.3 / 96.7 /
  76.7); days better 1, worse 3, same 2 (t -0.81); where the lists differ (145 each) 88.3% vs 86.2%; $1 back 1.004 vs 0.978. So a better forecast
  over ALL lines (anchor: 0.1606 vs 0.1674) did NOT give better top picks so far (big slides at far lines, e.g. a 76% model leg read as 97%).
  App: Sports > NBA > Kalshi safest combos > folded box "Picking the safest legs: model alone or with the sportsbook?" (bookPickHTML, BPK). Selftest 355.
  NEXT check: book_pick.json 'updated' moves with every sports run; fresh.days = 1 after Dec 28's games are graded (Dec 29 morning; needs
  book_anchor/2026-12-28.json.gz); 'tonight' has 30 picks on a game day with book lines. First verdict ~Jan 7-8 (10 game days).
  THE HOOK IS NOT BUILT: nothing reads status yet. If it ever turns 'on' the selftest FAILS on purpose until scripts/prob_tickets.mjs reads
  data/sports/book_pick.json (then: for players the book prices, ticket legs use slid(model, book over, model at book line) from
  book_anchor_lib; keep the 'priced' archive on the raw model chance so price_study / price_blend stay comparable). If the day-10 check
  shows it clearly behind, do nothing: it drops itself at day 30. Do NOT change TOP / BANDS / RULE / FRESH_FROM (a new number = a new id).
  Add L('data/sports/book_pick.json') to the robot check (health_lib PARTS) once it has run a week.
- DONE Dec 29 (v13.52, PR #124): NFL PRICE CHECK (was the NHL price check's idea "the same check for the NFL") + NFL WEEK ROLL-OVER (T4). PAPER / SHADOW.
  scripts/nfl_price_lib.mjs + nfl_price.mjs (sports.yml right after nfl_prob, timeout 150, ~3 s; reads data/sports/nfl_prob_ledger.json open = the
  model's last look) -> data/sports/nfl_price.json (week{games, markets, byStat, value, list}, record, last) + nfl_price_ledger.json (open{game}: rows
  [id, name, team, stat, model chance, ask, bid, ticker, target]; days). Kalshi series: KXNFLPASSYDS / PASSTDS / PASSCOMP / RSHYDS / RSHATT / REC /
  RECYDS ("N+" = floor_strike N - 0.5, strike_type greater, title must say the same N). Only targets the model scores (nfl_prob_lib LINES) are paired.
  RULES = the NHL check's, IMPORTED from nhl_price_lib (V5 / V10 / ALL, bar 10 game days + 300 V5 bets, per-bet > 0, t >= 2 by day, both halves),
  fixed Dec 29 before the first graded day; graded by Kalshi's own result, void = fair-price settlement. resultsFor is imported from nhl_price.mjs.
  First run: 3 of 16 games listed on Kalshi (Thursday + Saturday), 136 markets (cyd 64, ryd 26, pyd 18, rec 14, ptd 12, car 2), model minus
  mid -1.1 points on average, 15 gaps of 5+ (runners YES, Daniels / Burrow / McConkey NO). NOT paired: touchdown (KXNFLANYTD had no open market on
  Dec 29: format unverified, do not guess it), completions mostly (Kalshi lists 16 / 21 / 26 / 31, the model 18 / 20 / 22), carries partly.
  WEEK ROLL-OVER: nfl_h2h.mjs read ESPN's plain scoreboard, which stays on the finished week until Tue / Wed (NFL tab + model empty after Monday
  night). Now: no game pre / in -> reads nfl_h2h_lib nextWeek(stype, week) (2:1-17 -> +1, 2:18 -> 3:1, 3:1-2 -> +1, 3:3 -> 3:5); cards use
  showType / showWeek, box top-up keeps the finished week. Seen: week 17, 16 games, 208 players with chances.
  App: Sports > NFL > "Model vs Kalshi price · NFL" (nflPriceHTML, NFLK). Robot check watches nfl_price.json. Selftest 377.
  NEXT check: nfl_price.json 'updated' moves with every sports run; week.games grows to ~16 as Kalshi lists Sunday's games (week.modelGames = 16);
  first graded day = Dec 31 (BAL @ CIN), on Jan 1 morning: record.days = 1, ~50 markets; if days stay 0 look at waitingForResults. A Sunday is ONE
  day with ~13 games. About 9 game days are left this season incl. playoffs: the bar (10 days) may only be reached next September; say so, do not
  lower it. Ideas (each its own fixed rule): model chance at EVERY Kalshi target (needs the count / yard curve checked at those targets in
  research/nfl_prob/test.mjs first); touchdown markets once one is open and its format is read; do NOT change RULES / BAR / SERIES matching.
- NEXT (in order):
  1. Check Dec 13 graded: data/sports/prob_prices/2026-12-13.json.gz exists (~1,000+ rows with "got"), record.priced buckets jumped by
     hundreds of legs, record.veto n up; today.priceSrc = "all Kalshi lines" (if "value legs only": kalshi_props.json was stale or missing).
  2. After 5+ days of full prices: research test on data/sports/prob_prices (model vs ask vs result, by bucket, by stat, split days):
     is there any value side at all, and is the 10-point price check right or too wide now that it fires on ~50 legs?
  3. Watch the "model 0-5 pts above the price" bucket live (+10.4% in the test, found after the fact, 8 days): only a theory until fresh days agree.
  4. DONE (price as an input Dec 18; legs moving together Dec 25: no correction needed, see above).
  5. DONE Dec 13 (v12.31, PR #24): player pages. scripts/player_pages.mjs (+ player_pages_lib.mjs) in the sports robot after the engine ->
     data/sports/player_pages.json (135 players, ~150 KB, loaded on tap). App: tap an underlined name (Best overs, Model chances, Model tickets)
     -> full-screen page: stat + line picker, model chance, last 10 games as bars, hit rate L5/L10/L20/season/vs opponent/home-away/teammates
     out, minutes, opponent defense vs his position (G/F/C, rank of 30), game line, last meetings. Display only. Selftest checks the counts.
     DONE Dec 14 (v12.37, PR #28): Kalshi's real price for the chosen line on the page (app reads data/sports/kalshi_props.json; ask, break-even
     with fee, gap to the model, live record of that gap bucket from prob_tickets.json record.priced; priceRead in player_pages_lib.mjs + selftest
     keep app / lib / ticket robot cut-offs in step); "Find a player" search (name or team); names in the Head-to-head box open the page.
     NEXT for the pages: check the price card shows on a game day (kalshi_props.json date = prob.json date; if not the card hides itself);
     players not playing tonight have no page (search covers tonight only): a season-wide page would need its own file; price history per line
     (open vs now) from data/sports/prob_prices once 5+ days exist.
     DONE Dec 26 (v13.35, PR #110): PRICE TODAY per line on the page (was 'price history per line (open vs now)'). price_moves.mjs part (c)
     writes data/sports/price_today.json every sports run from today's day file (price_moves_lib todayOpen / moveOf / moveRecord): per player
     { tip, s: { stat: [[line, first price, last price, change in cents, hours before tip at first look, at last look, 1 = rough first price]] } };
     price = middle of bid and ask (as in the study); no move from one look / a missing bid / looks under 1 h apart; rough = 10c+ between
     bid and ask at the first look. App: ppMoveHTML under the Kalshi price card (loaded in loadKP): this line's move, green / red line
     when half or more of his non-rough lines moved 5c+ one way and the average is 5c+, his other lines that moved, and the paper record
     of MU5 / MD5 (Dec 26: -2% on 1,453 bets / -3% on 1,224: 'following a move has not paid'; wording switches to 'not proven' if a
     record turns positive). First file: 1,691 lines with two looks, 161 moved 5c+ (Alex Sarr 15 of 18 lines up, ~13c). Selftest 295.
     Display only; frozen tests untouched. NEXT check: price_today.json 'updated' moves with every sports run and date = prob.json date
     on a game day (else the box hides itself); on a no-game day players = {}. Ideas: the same move mark next to names in 'Best overs' /
     Model chances (a player whose lines all fell = check the news first); multi-day history per player needs the day files in the app.
     DONE Dec 30 (v13.62, PR #132): SHOTS HE TOOK on the page (was T1 2d's idea 'player page "shots tried" row'). player_pages_lib.mjs: the
     last SHOTN = 20 games of p.g carry places 10-13 [shots tried, threes tried, free throws tried, shots made] (packS; a game without
     clean numbers stays 10 long), p.sh = season totals [games, fga, fg, tpa, tpm, fta, ftm]; shotRead / shotTotals = the card's sums
     (selftest keeps app + lib in step). App: card under the last-10 bars on PTS / PRA ('Shots he took') and 3PM ('Threes he tried'):
     made / tried per game, tries a game last 5 vs season (green up / red down at 10%+, needs 3 recent + 5 season games), share made, free
     throws; REB / AST show no card. Display only; the card says the two reads did not pass the model test. File 150 -> 200 KB. Selftest 395.
     NEXT check: after the next sports run player_pages.json players have 'sh' and 14-long games (else the card hides itself). Ideas: the
     same row in the head-to-head box; shots vs tonight's opponent; do NOT color 'share made' until a wo_note-style test passes.
  6. Switch-over hook: only when prob_ledger record.passed AND a ticket style is proven.
  7. DONE Jan 1 22:3x UTC (v13.76, PR #143): SHOT NOTE AT KALSHI'S PRICE (was the T0 idea "a PRICE test"). scripts/shot_price_lib.mjs + shot_price.mjs
     (sports.yml after "Same target, two prices", under 2 s) -> data/sports/shot_price.json. RULE SP1 FIXED BEFORE THE FIRST RUN, do NOT tune (a new
     number = a new id; selftest fails if changed): one POINTS line per player per day = middle price nearest 50c (25-75c, ask - bid <= 10c, tie =
     lower line); read = card's shotGap + card gating, games before the day only; HN = hot -> NO at 1 - bid + fee, CY = cold -> YES at ask + fee;
     control = same bet on players with no gap; FRESH_FROM 2027-01-01; bar 150 bets + 10 days + both halves + above control + t 2; dropped = full
     bar and t <= -2, or 450 bets without proof. GUIDE (Dec 13-31, 18 days, cannot prove): HN 212 bets, won 46.7% at 52.2c, $0.92 back (control
     $0.96, t -1.22); CY 160 bets, won 51.2% at 50.0c, $1.03 back (control $0.94, t +0.34). NO EDGE SO FAR: the price seems to know the hot side.
     Join checked: 345 of 345 results = box score. App: blue shot box "Is it money?" (h2hShotPriceHTML); tests board family 'shotprice'. Selftest 429.
     NEXT check: shot_price.json 'updated' moves with every sports run; on Jan 2 morning fresh HN / CY n > 0 (about 7 + 9 bets from Jan 1, fewer if
     players sat); tests.json has rows HN / CY. About 10-15 bets a side a day -> the bar fills ~Jan 12-15. Do NOT add lines / cut-offs to make it
     pass. Ideas (each its own id): threes lines with a threes-only read; the sportsbook's price for the same bet (book_lines).

## T3 Self-improving Kalshi + trading robot
- DONE Dec 11 (v12.04, PR #13): scripts/lead_lab.mjs on the always-on server (1 s loop in server/run.mjs), SHADOW mode. Frozen signals
  (4 jumps on the leader exchange + 2 "leader ahead of Coinbase") paper-buy at Kalshi's real ask, graded from Kalshi's result; a signal is
  PROVEN only with 150+ bets on 7+ days, +1c after fees, both halves, ahead of the opposite side, t >= 2; losers DROPPED; else NO BET.
  Output data/lead_lab.json on the 'live' branch. App: box "Lead test" under the Kalshi price check · 15 MIN.
  Past-data test research/kalshi_lead (593 windows, 12 days): NO EDGE, 0 of 12 jump signals above zero (-0.0c to -2.5c a bet); Kalshi had
  already moved 6-12c one second after the jump. Known before: 4:00-left crowd-cheap +1.0c; time-above-line -3c.
- DONE Dec 11 (v12.05, PR #14, answering Vision): the lab counts WINDOWS, not bets (bets in one 15-min window share one result). PROVEN =
  150+ different windows on 7+ days, +1c, both halves, ahead of the opposite side, window luck t >= 2. Each signal also keeps a "first bet of
  the window" record (same bar). Old days = 1 window each. Past data (research/kalshi_lead/first_only.mjs, 568 windows): first-only is NOT
  better (2 of 12 above zero, best +1.0c, t 0.4). Live check Dec 11 9:13 PM ET: server alive, leader OKX, 142 bets graded, G3/G5 firing.
- DONE Dec 13 (v12.26, PR #22): RESTING ORDERS (was NEXT 3). scripts/rest_lab.mjs (fill rules) + streams in scripts/lead_lab.mjs: MC (every
  minute, both sides), MJ / MJx (with / against a jump), MG / MGx (with / against the leader gap); 60-second paper order at the real best bid,
  queue ahead from the book, fills from Kalshi's trade list every ~5 s, graded from the result, no maker fee (series fee type re-read every 6 h).
  Output: "rest" (+ mstats / mpend) in data/lead_lab.json on 'live'. App: Lead test box > "Waiting at the bid instead of paying the ask".
  Past data (research/kalshi_lead/maker_test.mjs, 190 windows, 3,128 orders): -0.57c (any touch) to -1.14c (trade through) a fill, all 3 blocks
  negative; paying the ask -2.76c; "every order filled" +0.95c. NO EDGE (saves ~2c, fill selection takes back 1.5-2c).
  Lead, unproven: rest only on the side Kalshi's price moved toward in the last minute (+0.67c strict / +1.36c kind, one block negative).
  Live lead lab at this run: 1,204 taker bets in 144 windows, -4.4c a bet; J20-5 t -2.3, J10-5 t -3.0 (heading to DROPPED at 150 windows / 7 days).
- DONE Dec 14 (v12.35, PR #26): ORDER-BOOK signals (first part of NEXT 2). scripts/lead_lab.mjs bookImb: once a minute (2:00+ left) the lab reads
  Kalshi's book 10 price steps deep; B1-60 / B3-33 / B10-15 = buyers waiting within the top 1 / 3 / 10 prices are 60 / 33 / 15%+ heavier on one
  side -> paper-buy the heavier side at the real ask (lighter side = control); resting streams MB / MBx follow B3-33. NO past test possible
  (Kalshi keeps no old books); thresholds set from frequency only (31 live looks). Live record at this run: 1,781 taker bets, J20-5 t -2.3,
  J10-5 t -2.6; resting MC 930 fills -0.75c (like the past test).
- DONE Dec 14 (v12.38, PR #29): FUTURES SIGNALS (rest of NEXT 2). scripts/perp_lab.mjs (14 frozen signals: premium PZ / DP, volume V1 / V5, open
  interest OU / OD, takers TK) + research/kalshi_lead/fetch_perp.mjs (OKX perp + index 1-min) + fetch_oi.mjs (Binance 5-min OI files) +
  perp_test.mjs -> data/perp_test.json, nightly in learn.yml, shown in the Lead test box ("Futures signals"). 79 days, 7,409 windows: NO EDGE
  (with -1.0c to -4.5c, against -0.9c to -7.4c; OU-30 with +2.8c on 158 bets, t 0.8, last third negative). Binance rows are stamped with the
  START of their 5 minutes (fake +21c if read at the stamp): test uses the row 5 minutes before. Fresh-day record from Dec 16 inside the file
  (PROVEN = 150+ windows, 7+ days, +1c, both halves, ahead of opposite, t >= 2). NOT added to the live lab (past data is clear, no server load).
  Live lab at this run: book signals B1-60 -8.1c / B3-33 -10.8c (t -3.4), their lighter side +3.4c / +6.1c, 55 windows, 2 days: a lead
  (bet AGAINST the heavier book side), already recorded as the control and as MBx (+6.9c a fill); do not touch thresholds, wait for 150 windows.
- DONE Dec 17 (v12.66, PR #53): FOLLOW STAGE (was NEXT 4, the switch-over hook). scripts/lead_lab.mjs followStart / followAdd / followVerdict:
  the moment any of the 25 tests is PROVEN the lab opens a second record from zero (only bets / orders made after that moment, $5 paper bets,
  wallet + worst dip); CONFIRMED = the same bar again on the new record alone; FAILED = never called again; never restarted. Saved as
  'follow' (rows) + 'fstate' in data/lead_lab.json on 'live'. The call can come from a followed resting stream ("WAIT TO BUY UP at 52c").
  App: Lead test box > "Second check - does a winner keep winning?" (shows the closest candidate until something passes). Selftest 167.
  Live at this run: resting MG (bid on the side the leader points to) 580 fills, 278 windows, 6 days, 56% at 52c, +4.4c a fill, halves
  +4.6 / +4.2, t 2.57, MGx -5.0c, up 5 of 6 days; taker G3 +1.25c (t 0.9), G5 +0.5c. MG has everything but the 7th day (Dec 19 UTC).
  Book signals B1-60 / B3-33 / B10-15 now -4.3 / -3.7 / -3.8c (300+ windows, 5 days); their fade (MBx) +0.5c, t 0.3: the Dec 14 lead faded.
  NEXT check: git show origin/live:data/lead_lab.json -> has 'follow' {rows, tests 25} and 'fstate' (if missing: the server did not
  redeploy); after the first MG window graded on Dec 19 UTC: rest.rows MG status 'proven' and follow.rows has MG with 'since' = that
  moment, n growing ~100 fills a day. Do NOT touch MG's numbers or the bar. If MG stays under the bar (t < 2 on day 7) nothing starts: fine.
  Then (only while MG is in its second check): measure what paper cannot: how fast the bid moves after a gap fires (book 1 s and 3 s
  later, is our price still the best bid?) as extra columns on the MG orders, to say how much of the +4.4c survives a real queue race.
- DONE Dec 18 (v12.71, PR #57): SPEED CHECK (was the "then" under the follow stage; built before MG passes so the data is there when it does).
  scripts/rest_lab.mjs RACE / raceId / addRace / raceVerdict + scripts/lead_lab.mjs raceQ / raceDue: at every leader-gap moment (MG / MGx
  posted) three more paper orders: '+0' (copy, same moments), '+1' and '+3' (book read AGAIN about 1 s / 3 s later, order at the best bid of
  then, behind the queue of then; a read 2.5 s+ late is dropped). Day rows live in mstats under 'MG+0' ... 'MGx+3' with extra lt / mv / up / dn;
  NOT in STREAMS (never PROVEN / followed / called). Saved as 'race' {rows, ready, verdict, need 100} + 'rstarted' in data/lead_lab.json
  on 'live'. App: Lead test box > "Speed check · what if our order arrives late?". Selftest 175. Simulated end to end (fake APIs) OK.
  Live at this run: MG 689 fills, 336 windows, 6 days, +3.2c a fill (halves +4.6 / +2.3), t 2.03, MGx -3.9c: still over the bar, day 7 = Dec 19 UTC.
  NEXT check: git show origin/live:data/lead_lab.json -> 'race'.rows MG+0 / MG+1 / MG+3 posted grows ~130 a day each (if 'race' is missing:
  the server did not redeploy; if +1 / +3 posted is far under +0: reads come late, look at lateS and the 2.5 s cut). MG+0 must match MG's
  new fills. When ready (100 fills each, ~1-2 days): tell Salim the three numbers in plain words. If 1 s late keeps it: next = real round-trip
  time from the server to Kalshi (time a harmless public read) on the box. If 1 s late kills it: say MG is "paper only, needs speed we do not
  have" on the follow row, even if it gets CONFIRMED. Do NOT change RACE / thresholds after seeing results.
- Dec 19 (1st run) CHECK: MG (resting bid on the side the leader points to) turned PROVEN by itself on Dec 19 00:45 UTC (698 fills, 342
  windows, 7 days, +3.2c a fill, t 2.01; MGx -4.2c). Second check started from zero the same moment: 27 fills, 14 windows, +14.0c (far
  too few). Speed check: 33 / 34 / 31 fills (on time / 1 s / 3 s late), nothing to say before 100 each; the "1 s" read really lands
  1.9 s late and the "3 s" read 3.95 s late (lateS), so the rows are "about 2 s" and "about 4 s": say so when reporting. Touch nothing.
- DONE Dec 20 (v12.80, PR #64): SPEED CHECK READY + TIME TO KALSHI. Speed check (Dec 18-20, same moments, 101 / 104 / 100 fills): on time
  +5.8c (t 1.3), about 2 s late +4.9c (t 1.08), about 4 s late +6.1c (t 1.3); other side -3.7 / -4.0 / -8.8c. Holds when late, but 3 days /
  ~60 windows: rows are within luck of each other, NOT proof. raceVerdict words + app rows now use the measured delay (lateS), not "1 s / 3 s".
  New: rest_lab.mjs addLink / linkVerdict (LINKB bands 0.1-4 s, LINKMIN 500 reads, 30 days); lead_lab.mjs bookRead times every order-book
  read (fail or over 4 s = failed) -> data/lead_lab.json 'link' (n, med, p90, p99, failShare, fits, verdict) + 'lstate' (raw, restored).
  fits = true when the first tested delay >= our p90 (and every shorter tested delay) kept +1c or more; false when not or when p90 is longer
  than every tested delay. App: Lead test > Speed check > "How fast do we reach Kalshi?" (TIMING / FAST ENOUGH / TOO SLOW). Selftest 192.
  NEXT check: git show origin/live:data/lead_lab.json -> link.n grows ~1,400 a day (one read a minute + signal reads); ready after ~9 h;
  tell Salim med / p90 / fits in plain words. If 'link' is missing the server did not redeploy. It times a READ only: a true order time
  needs Kalshi DEMO (Salim's OK, after CONFIRMED). Do NOT change LINKMIN / bands / the fits rule after seeing results. MG second check at
  this run: 95 fills, 57 of 150 windows, day 2 of 7, +6.6c (halves +8.9 / -8.1, t 1.45): confirming, touch nothing.
- DONE Dec 22 (v12.96, PR #77): NEWS MINUTES (was NEXT 2 "minutes around scheduled news"). scripts/news_cal.mjs -> data/news_cal.json (release
  minute = close time of Kalshi's own report markets rounded up to the quarter hour: KXCPI, KXPAYROLLS / KXU3, KXFEDDECISION, KXPCECORE,
  KXJOBLESSCLAIMS, KXUSRETAIL, old ones from /historical/markets; + BEA release file for GDP / PCE; only 8:30 / 10:00 / 14:00 New York slots;
  past events never dropped; 30 past since Sep 3, 6 coming). research/kalshi_lead/news_test.mjs -> data/news_test.json: rules fixed before the
  run, N1 / N3 (side in front 1 / 3 min after the report, x = side behind), ND (next window, 1 min in, the side the report window ended on,
  x = other). Nightly step in learn.yml after the futures step; app Lead test > "News minutes"; selftest 227.
  Sep 27 - Dec 22, 22 reports (11 big): N1 +12.1c (21 bets, t 1.51, halves -2.6 / +25.4, big +1.8, small +21.4), N1x -16.7c, N3 +1.3c,
  N3x -6.0c, ND +1.4c, NDx -6.4c; ordinary windows -2.0 to -2.9c. TOO FEW (bar 40 reports, 15+ after Dec 22, t >= 2 ...). Move, median: big
  report 0.87%, small 0.13%, ordinary 0.11%. Did NOT add a live 1-second stream on the server (8 reports a month; the nightly test with
  Kalshi's 1-minute ask grades each new report). Kalshi answers 429 often from the cloud workspace; the script retries (8 tries).
  NEXT check: after the nightly learn run news_test.json 'updated' = today, news_cal.json 'failed' empty; Dec 23 8:30 AM ET (PCE + GDP +
  claims) is the first new report -> freshReports 1 on Dec 24. Do NOT change RULES / NEED / FRESH_FROM after seeing results. If the brief's
  event list and the calendar disagree on a date (brief said claims Dec 24, Kalshi's market closes Dec 23), the calendar is rebuilt each night.
  Ideas (each its own frozen id, past test first): the same on the 1-hour KXBTCD rungs (still open from NEXT 2); the pause could skip
  small reports (move 0.13% = ordinary), a robot-rule change that needs the team test.
- DONE Dec 22 (v13.00, PR #80): HOUR LAB (was NEXT 2 "1-hour KXBTCD rungs"). scripts/lead_hour.mjs on the server (own 1 s loop in server/run.mjs,
  started after the lead lab; reads LL.feed() = the lead lab's newest leader-vs-Coinbase gap + Coinbase price, so no extra exchange requests).
  Frozen before the first result, copied from the 15-min lab: HG3 / HG5 (gap 3 / 5, pay the real ask of the $100 rung nearest the Coinbase
  price, fee rounded up, other side = control), HMG / HMGx (60-second paper order at the best bid with / against the gap, real queue, real
  trade list, rest_lab fill rules), 2:00-58:00 left, 10-90c, once a minute. One HOUR = one window (also across rungs; settleHour grades each
  bet with its own rung's result). PROVEN = 150+ hours, 7+ days, +1c, both halves, ahead of other side, t >= 2 -> second record from zero
  (followStart / followAdd, 6 tests) -> CONFIRMED. No call, no robot rule. Output data/lead_hour.json on 'live' (at most every 3 min).
  App: Lead test box > "1-hour market · the same test on the hourly Bitcoin bet". Selftest 237 (ticker maths, one hour = one window, a full
  paper hour against fake Kalshi answers + restart, wiring). No past test possible (no stored 1-second OKX-vs-Coinbase history).
  Live dry run 9 min on KXBTCD-26DEC2218 (fast market): 13 gap moments, 0 failed book reads, fee type "quadratic" (no maker fee), bets at
  50-61c on real rungs, orders filled / unfilled from real trades. Seen: the gap can flip sign within 2 s (HG3 up, HG5 down on the same
  rung): the 1-second REST prices are noisy; it is the same signal as the 15-min lab, left as is.
  NEXT check: git show origin/live:data/lead_hour.json exists a few minutes after the server redeploy (leader OKX, rest.feeType
  "quadratic"); an hour later signals[].wnd = 1+ and rest.rows[].posted > 0; health.noBook small next to health.fires (it grows at the
  4-5 PM New York hour, whose ladder is $250 apart: half the $100 guesses do not exist there; fine). If the file never appears: server log
  "hour lab failed to start". If Kalshi starts refusing reads (lead_lab.json link.failShare jumps): raise the hour lab's trade-watch gap from
  5 s. Do NOT change HSIG / HSTREAMS / MINLEFT / MAXLEFT after seeing results (a new number = a new id). ~24 hours a day -> 150 hours in
  about 7 days (first verdict possible Dec 29-30). Ideas (each a new frozen id): the rung one step in the gap's direction (cheaper side),
  the news-minute bets (N1) on the hourly rung, a speed check for HMG only if it passes once.
- NEXT (in order):
  000. Check the nightly futures step ran: data/perp_test.json 'updated' = today after 09:23 UTC, 'to' = yesterday, oiDays[1] within 2 days;
     from Dec 17 fresh.days grows by 1 a night. If OKX is unreachable from GitHub the file still updates from the snapshot (then 'to' stops moving:
     move the fetch to the server). If the book-fade lead holds at 150 windows: add frozen signals BX* (bet the lighter side) as their own ids.
  00. Check the book signals after the server redeploy: git show origin/live:data/lead_lab.json -> signals has B1-60 / B3-33 / B10-15 with
     n growing (~3-4 bets a window each), rest.rows has MB / MBx with posted > 0. If missing: the server did not redeploy. Do NOT change the
     thresholds after seeing results (a new number = a new id).
  0. Check the resting streams after the server redeploy: git show origin/live:data/lead_lab.json -> rest.rows[0] (MC) posted grows ~20 a window,
     fill 85-100%, rest.dropped small, rest.feeType "quadratic". If "rest" is missing the server did not redeploy. If dropped is large, the
     trade list is too slow to read (raise the 6-page cap or poll faster).
  0b. If the live MC stream agrees with the past test (about -1c a fill) after 150+ windows, try the only things that can change a maker's
     result: rest on the momentum side only (a frozen "MM" stream: Kalshi mid moved 3c+ in the last minute), shorter life (10-20 s), and
     cancel when the leader jumps against the order. Each as a new frozen stream, past test first (fetch_ticks data).
  1. Check the live record (git show origin/live:data/lead_lab.json) — after the redeploy rows must show "wnd" and "first" (new day rows carry wn/gs2/fn): server loop alive after the redeploy, bets graded, leader = OKX
     (not the Kraken fallback), gap signals G3/G5 firing at a sane rate. Fix anything off.
  2. Add the next "price may not know yet" signals to SIGNALS (each is one entry + one read): (book imbalance DONE Dec 14; futures premium / volume / open interest DONE Dec 14, no edge) minutes around scheduled news DONE Dec 22 (too few reports), 1-hour KXBTCD rungs DONE Dec 22 (hour lab, forward record running).
  3. (done Dec 13, see above)
  4. (paper part done Dec 17, see above) Kalshi DEMO orders for a CONFIRMED signal: only after CONFIRMED and with Salim's OK (never real money).
  5. DONE Dec 29 (v13.55, PR #126): CROWD CONDITIONS SCOREBOARD (Zone is retired, so Crowd only). scripts/crowd_conf_lib.mjs (replay of the
     live Crowd rule as in research/crowd_confirm_test.mjs + 12 conditions known at entry: t4 / t1 / d30 trend, vol, calm, ny, asia, wknd, fext,
     age, long, edge; each true / not = 24 filters) + research/crowd_conf/fetch.mjs (Coinbase 15m + 1h, Hyperliquid funding, from 2026-04-01
     nightly) + test.mjs -> data/crowd_conf.json (learn.yml step after the Coinbase-premium step, ~20 s; app: Strategy lab box "Crowd signal:
     when does it win?"; selftest). Bar fixed before the run (lib header): 100+ trades, $/trade > 0, > 0 in 4+ of 6 periods, above the rest in
     4+ of 6, beats 95% of random picks. PAST (2023-06-20 -> 2026-06-02, 1,213 trades, -$39 a trade): 0 of 24 PASS. Closest: weekend +$21
     (4 / 5 of 6, random 89.9), calm -$2 (6 of 6 better, random 92.1), t1 -$1; worst: t4 -$70, ny -$74, busy market -$88. Seen Jun-Dec 2026:
     248 trades +$60. NEW TRADES from 2026-12-30 are added to every row each night (status dropped / testing / confirmed / failed, 30 new
     trades needed after a past pass). Shadow only: scripts/robot.mjs does not read the file (selftest checks that).
     NEXT check: crowd_conf.json 'updated' = today after the nightly learn run, dataTo = today, fresh.all.n grows ~1.3 a day from Dec 30,
     pastRun stays 2026-12-29 (the past block is frozen; PAST=1 refuses to rewrite it without FORCE=1). Do NOT change CONDS / BAR / dates after
     seeing results (a new number = a new id). Ideas (each a new frozen id, past test first): pairs only if a single one ever passes;
     the same scoreboard for the 'rules' stream; if a filter is ever 'confirmed' -> full team test, then a hook in robot.mjs.
  6. DONE Dec 30 (v13.60, PR #130): SPOT FLOW TEST = the "order flow" confluence (the last untested family on Salim's T3 list). scripts/spot_flow_lib.mjs
     (six frozen signals F10-50 / F10-70 / F30-50 / F30-70 / F60-40 / F60-60 = buyers who paid the ask minus sellers who hit the bid over W seconds is
     TH%+ of the volume, in a stretch at least as busy as the 15 min before; T = pay the ask on the heavier side, M = order at the bid 60 s behind
     7,000 contracts, strict fill; control = the other side) + research/spot_flow/fetch.mjs + test.mjs -> data/spot_flow.json + spot_flow_ledger.json
     (learn.yml step before the commodity-calls step, timeout 20; app: Strategy lab box "Kalshi 15-min: does the price already know who is buying
     harder?" sfHTML / SFJ; selftest). Data: Binance BTCUSDT 1-second candles (data.binance.vision daily zips, taker-buy volume = column 10) + every
     public Kalshi trade of every 4th window (pickWindows: the quarter-hour rotates by day). Bar fixed before the run (lib header).
     PAST (Dec 13-16 / 19-22 / 25-28, 288 windows, one run): 0 of 12 PASS. Paying the ask -2.7c .. -4.3c a bet (all 3 blocks negative for all six;
     the other side -1.4c .. -3.1c); waiting at the bid -2.1c .. +0.7c a fill (best F60-40 +0.7c, t 0.36; F30-70 +0.6c, t 0.26). Kalshi's price
     already knows the flow. First new day Dec 29 (24 windows) is in the ledger. A row that failed the past test stays 'dropped' whatever new days say.
     NEXT check: after the nightly learn run spot_flow.json 'updated' = today and fresh.days grows by 1 a night (max 2 days a run; a day whose
     Binance file or Kalshi trades were not all there is tried again the next night). NOT VERIFIED YET: that GitHub's servers can download
     data.binance.vision zips and that 24 windows of Kalshi trades fit in the 20-minute step (here: ~3 min). If fresh.days stays at 1 after two
     nights, read the learn run's log for that step (Binance answer code) and move the fetch to the server loop or use OKX history instead.
     Do NOT change SIGS / BAR / QUEUE / PAST_DAYS / FRESH_FROM (a new number = a new id). With this, every family on the T3 list has a tested
     answer; the only live lead is still MG (order waiting at the bid with the leader gap: follow stage +1.9c, t 1.37, confirming).
     Ideas (each a new frozen id, past test first with this same data: research/kalshi_lead/data ticks + bn are NOT committed, re-fetch ~35 min):
     MG variants from NEXT 0b (cancel when the leader jumps against the order; 10-20 s life); flow + leader gap together only if MG confirms.
  7. DONE Dec 31 (v13.64, PR #134): MG VARIANTS, PAST TEST + LIVE CANCEL CHECK (was the idea above / NEXT 0b). scripts/mg_var_lib.mjs + research/mg_var
     (fetch.mjs: OKX 1-second candles history-candles bar=1s 300 a page; Coinbase api.coinbase.com/api/v3/brokerage/market/products/BTC-USD/ticker
     ?start&end&limit=1000 in 60 s pieces, ~1,700 pages a day at ~4.5 a second sustained (api.exchange.coinbase.com trades by id: ~3.5 a second); Kalshi
     trades only 3 s before to 61 s after each gap moment; load.mjs; test.mjs) -> data/mg_var.json, app Strategy lab box mgvHTML / MGVJ, selftest.
     Rows + bar fixed first: MG (live rule replayed), L20 (20 s life), C3 (cancel when the leader moved 3/10000 against, 1 s to cancel), G5 (gap 5+).
     PAST Dec 19-30, 1,144 windows, 666 gap moments, one run, frozen: 0 of 4 PASS. MG 323 orders / 252 fills -3.0c (other side +0.9c, t -1.1);
     L20 -3.9c (vs MG per order -0.2c, t -0.22); C3 -1.8c (vs MG per order +1.2c, t 1.47); G5 42 fills +2.1c (t 0.28).
     THE REPLAY IS NOT THE LIVE STREAM: live MG on the same days 1,242 orders, 1,142 fills, +1.5c (MGx -2.6c). Measured (40 reads): the Coinbase REST
     ticker the live lab reads is cached (every read HIT), last trade 1.25 s old at the median (max 2.3 s), OKX 0.8 s -> the live "gap" is partly OKX's
     last-second move that the cached Coinbase read has not shown. NOT in the nightly job (8 min a day; learn job is already 33 of 45 min).
     LIVE: scripts/rest_lab.mjs CANCEL CHECK (CXL 3, CXLLAT 1 s, cxlId 'MG~C' / 'MGx~C', cancelDue, cancelVerdict) + scripts/lead_lab.mjs (copy pushed
     with the MG order: ref = leader price, rsrc = leader source; each tick: cancelled copy stops taking fills 1 s later; day row counts cx) ->
     lead_lab.json 'cancel' {rows MG / MGx: cancel vs plain (MG+0) on whole days after cstarted, ready, helps, verdict} + 'cstarted'. App: Kalshi
     15-min > Lead test > "Cancel check". Rule fixed first: 7+ whole days, 300+ fills each, more per order left overall AND on 70%+ of days = HELPS.
     Measurement only (not in STREAMS). Dry run here (node scripts/lead_lab.mjs 900): one gap moment -> MG~C copy made, graded, day row written.
     NEXT check: git show origin/live:data/lead_lab.json -> has 'cancel' and 'cstarted' (Dec 31, after the server redeploys; if missing the server did
     not pick up the new code), mstats has 'MG~C' day rows with o close to MG+0's o on whole days, cx > 0 on some days (if cx stays 0 for days the
     cancel never triggers: look at o.ref / rsrc); first whole day Jan 1, verdict possible ~Jan 8. If HELPS: a new frozen stream 'MGC' in STREAMS
     (own PROVEN bar + follow stage), never a change to MG. Do NOT change CXL / CXLLAT / CXLMIN / CXLDAYS / CXLSHARE or mg_var VARS / BAR.
     Ideas (each its own fixed rule first): read Coinbase without the cache (websocket or the trades list) as a SECOND gap signal 'GT' next to the
     old one, to see which part of MG is a true gap and which is OKX's own last-second move (the J jump signals lost as takers; resting with the
     jump MJ lost too, so the cached-gap part may be what carries MG: worth measuring before trusting MG).
  8. DONE Jan 1 02:35 UTC (v13.70, PR #138): TRUE GAP CHECK (was the idea above). scripts/cb_ws.mjs = Coinbase's public live trade stream
     (wss://ws-feed.exchange.coinbase.com, channels ticker + heartbeat, built-in WebSocket, opens on the first read, reconnects 2-60 s, read(maxQuiet)
     -> { p, age, heard } or null). scripts/rest_lab.mjs GT 3 / GTALIVE 3 / GTMIN 150 / GTDAYS 7, gtTag(d, g, cached, fresh), addGt, gapVerdict.
     scripts/lead_lab.mjs: createLead(prev, opts) (opts.fresh = a fake feed for tests); each tick fr = cbF.read(GTALIVE); at a gap moment one more copy
     of the MG / MGx order as 'MG=T' / 'MGx=T' (gap still 3+ on the signal's side with the live price) or 'MG=S' / 'MGx=S' (Coinbase had already moved),
     with lg (page vs live, 1/10000s) and ag (age of the newest trade); gradeMaker adds lg / ag to the day row; state: gap { rows T / S, share, ready,
     result true / late / both / neither, feed { ok, node, live, opens, msgs, err } } + gstarted. App: Kalshi 15-min > Lead test > "True gap check".
     Rule fixed first: whole days after gstarted's day, 7+ days and 150+ fills in EACH pile; a pile pays = +1c a fill and above its x side.
     Not in STREAMS (measurement only). Dry run here: page showed the live price in 62% of 24 reads, max 1.6/10000 away; lead_lab.mjs 780 s: one gap
     moment -> MG=S / MGx=S made and graded (page 10.2/10000 from live). Selftest 414.
     FIXED same run (v13.71, PR #139): the server runs Node v20.20.2 (no built-in WebSocket; seen on 'live' as gap.feed ok false). cb_ws.mjs now has
     MiniWS (own small read-only client on node:tls: handshake, text frames incl. split ones, ping -> pong, close, 1 MB cap; wsFrame / wsFrames are
     pure + in the selftest) and uses it when globalThis.WebSocket is missing (gap.feed.kind 'own' / 'built-in'). Tested with npx node@20.
     VERIFIED on 'live' 02:49 UTC Jan 1: gap.feed { ok true, kind own, node v20.20.2, live true, 1,800 msgs, opens 1 }, gstarted 02:47 UTC Jan 1,
     first 2 copies waiting. So the first whole UTC day is Jan 2; verdict possible ~Jan 9 if both piles reach 150 fills (MG makes ~100 fills a day).
     NEXT check: lead_lab.json on 'live': mstats has 'MG=T' / 'MG=S' day rows; gap.share (how many gap moments are true gaps: the first real
     finding, report it on the board after 2-3 whole days); T + S orders per day close to MG+0's o (if far fewer: the line drops often, read
     gap.feed.opens / err; opens should grow by only a few a day).
     If TRUE GAP: new frozen stream 'MT' (gap computed from the live price only, own PROVEN bar + follow stage). If SEEN LATE / NEITHER: MG is not a
     lead; say so on the board and keep MG's follow record running to its own end. Do NOT change GT / GTALIVE / GTMIN / GTDAYS.
     Ideas: OKX live stream too (wss://ws.okx.com:8443/ws/v5/public trades) so both sides of the gap are live; the same tag on the hour lab's HMG.

## T8 Simple 15-minute page (Salim, Dec 21 live message)
- Salim: which coins follow Bitcoin / are opposite / individual; add gold, silver, USD-euro, Brent, WTI; a SEPARATE, VERY SIMPLE place: only UP or
  DOWN with the percentage, in categories (he sent Kalshi's Crypto / Commodities / FX / Treasuries screens).
  DONE Dec 21 (v12.87, PR #70): live15.html (button on the Trade screen before the Kalshi boxes) + scripts/kalshi15_board.mjs: createBoard on
  the server (25 Kalshi 15-min series, found once per window, all prices in one 'tickers=' request every 10 s) -> 'board' inside
  data/kalshi_flow.json on 'live' (the page reads it every 70 s through the GitHub API, raw.githubusercontent as fallback: 60 reads an hour
  per phone is GitHub's limit, so ~1-2 min behind Kalshi); run as a script nightly in learn.yml -> data/kalshi15_groups.json.
  Groups (Kalshi settled results, ~64 days, rule fixed first: WITH = same side as BTC 65%+ in both halves, OPPOSITE = 35% or less): WITH ETH 84,
  BNB 81, SOL 80, DOGE 79, XRP 77, HYPE 73, ZEC 73; OPPOSITE none; OWN silver 63, copper 62, platinum 61, gold 60, palladium 60, AUD 59,
  Treasuries 55, GBP 54, JPY 53, EUR 53, WTI 51, Brent 50, natgas 50, CAD 48. On big Bitcoin moves the coins agree 87-98%.
  NEXT check: git show origin/live:data/kalshi_flow.json has 'board' {t, rows 20+} (if missing: the server did not redeploy);
  kalshi15_groups.json 'updated' = today after the nightly learn run (Kalshi may answer 429 from GitHub: rows then keep 'stale').
  Ideas if he asks for more: stock indexes (KXINX15M / KXNDQ15M / KXDJIA15M exist), more coins (BCH, ADA, NEAR, TON), the distance to the
  target (needs each market's live price feed), a faster feed (a tiny public endpoint on the server would allow 5-10 s).

- DONE Dec 21 (v12.88, PR #72, Salim live: "4 boxes in the app on top; under the main the ones that follow, the others on the other side;
  this round + next round; OUR OWN reading from real prices and confluences, Kalshi only one confluence, confidence low / high"):
  live15.js (shared by index.html #k15Top at the top of the Chart screen and live15.html). Groups vs each category's MAIN (BTC / GOLD /
  EURUSD / US10Y), 27 markets (NEAR, USDMXN added), next-round history (after UP / after DOWN: 46-54%, a coin flip, said on screen).
  OWN READ (scripts/kalshi15_own.mjs, coins only: Coinbase 1-min candles): phi(ln(px / target) / (vol1m x sqrt(min left + 0.5))); confidence
  = Kalshi side + Bitcoin side agree (HIGH 80%+, MED 65%+ with Kalshi). Past test research/kalshi15_own/past_test.mjs BTC 6,067 rounds:
  right 70.1 / 80.6 / 90.0% at 10 / 5 / 2 min left, calibrated at 10 min, too careful at 2 min; momentum 52-55% (left out).
  Self-grading: board.rec in data/kalshi_flow.json on 'live' (own vs Kalshi right + Brier sums at 10 / 5 / 2 min, confidence buckets at 5 min).
  NEXT (in order): (1) check board.rec.h[10].n grows ~36 an hour (9 coins x 4 rounds) and compare own vs Kalshi after 300+: if ours is not
  better on Brier, SAY SO on the screen; (2) live price feed for commodities / FX / Treasuries so they get an own read too (find what index
  Kalshi settles each on; Yahoo futures are 10 min late: not usable; try free FX feeds first); (3) run past_test for the other 8 coins nightly
  and show per-coin accuracy; (4) the last minute: Kalshi settles on the 60-second average, the formula treats it as spot (too careful at
  2 min: said 75 -> was 87): model the average; (5) more confluences only when a past test shows they add (BTC lead for followers when
  the follower is near its target, order flow, news minutes from market_brief.json). BNB often has no fresh Coinbase candle: then Kalshi only.
- DONE Dec 24 (v13.21, PR #98): THE LAST MINUTE (was NEXT (4)). scripts/kalshi15_own.mjs time2 / ownUp2 (minutes left - 2/3; inside the
  last minute ((1 - left)^3 + left^3) / 3; no fitted number) + newT2 / t2Verdict / maybeSwitch / useOf; board works out BOTH formulas, snaps
  carry a (first) + b (second), graded into board.rec.t2 { since, h[10|5|2] { n, a, b, k = error sums, ar, br = right } }.
  Past test research/kalshi15_own/avg_test.mjs -> avg_test_results.json (6,421 BTC rounds Sep 28 - Dec 24, 6 periods, rule fixed first):
  error A / B / Kalshi at 10 min 0.1929 / 0.1929 / 0.1913 (B ahead 2 of 6, t +0.24), 5 min 0.1330 / 0.1323 / 0.1293 (6 of 6, t -3.8), 2 min
  0.0788 / 0.0758 / 0.0729 (6 of 6, t -8.6); said -> was at 2 min A 75 -> 86, B 75 -> 78. Fitted move size (C) not ahead. BY THE RULE B DID
  NOT PASS (10 min: higher by 0.00002) -> SHADOW. LIVE RULE (T2_RULE, do NOT change): 2,000+ new rounds at every horizon, B lower at 5 AND 2,
  at 10 at most 0.5% higher -> rec.use = 2, rec.sw { day, n } (once, stays). Page text under the board: count / ahead-behind / verdict.
  Live record before this (3,095 rounds): 2 min ours 0.0717 vs Kalshi 0.0620, 5 min 0.1202 vs 0.1168, 10 min 0.1938 vs 0.1941.
  NEXT check: after the server redeploys, git show origin/live:data/kalshi_flow.json board.rec.t2.h[2].n grows ~36 an hour (2,000 in ~2.5
  days, about Dec 27); then rec.use = 2 or the page says "did not win". If t2 never appears: the server did not redeploy. After a switch
  rec.h mixes both formulas (shown read): fine, t2 keeps the clean side-by-side. Ideas (each a new letter + own test): the realised part of
  the average inside the last minute (needs second-by-second prices), move size from 5-second prices, per-coin test (fetch_coin.mjs).

- SALIM, LIVE, Dec 25 (angry, and right): "I told you to PREDICT where the 15-minute round closes, up or down, from our own read of all the
  confluences. The board just tells me where the market is / Kalshi's percentage. I can see that in Kalshi. We need something we can win."
  DONE Dec 25 (v13.26, PR #102): (1) OUR CALL box on top of the board (live15.js callBox; app + live15.html): the robot's BRK call for THIS
  Bitcoin round = UP / DOWN / NO CALL / Looking, each confluence with a tick (zone broken, pressure, last candles, 15-min trend, side of the
  target), grade, minute, price then, followers (ETH 84 .. of 100), honest record. scripts/brk_call.mjs (brkCall(L, now): pure reader of
  robot.json: BRK bet of this round -> 'call'; brkLog skip -> 'skip'; brkNow.last (new field t) -> 'looking'; else 'wait') -> board.brk in
  kalshi_flow.json on 'live' (server/run.mjs brkBoard at every board save, ~45 s). Old percentages relabelled "WHERE PRICES STAND NOW ·
  NOT a prediction". Selftest 279. Verified on 'live' 21:33 UTC: call UP, grade A, minute 2.
  (2) TESTED his literal ask as a new model: research/kalshi15_own/call_test.mjs + call_lib.mjs (logistic on candles only: position, momentum
  1 / 3 / 5 / 15 min, hour + 4-hour trend, last two rounds, volume burst, range place; 6,421 BTC rounds, 6 parts, earlier parts teach).
  ADDS NOTHING: miss call / old / Kalshi 14 min 0.2344 / 0.2344 / 0.2330, 5 min 0.1330 / 0.1319 / 0.1291; where it leans the other way
  than Kalshi it is right 40-50%; paper bets -0.5 to -3.7c; weights besides position ~0. NOT on the board (selftest enforces). Do not
  re-try candle-only confluences.
  HONEST STATE TOLD TO SALIM: BRK is right 623 of 921 (68%) but our side costs ~64c: last 226 calls -0.1c a contract on paper, demo
  -$64. A call is not yet a proven win. Commodities / FX / Treasuries have NO own call (no live price feed, no tested signal).
  DONE Dec 25 (v13.27, PR #103; Salim live again: "the app must PREDICT the NEXT 15 minutes and the open round from all confluences: chart,
  movement, patterns, structure, pressure, trend, news. Most important thing. Immediately."): purple box "OUR CALL · NEXT ROUND" (live15.js
  nextBox) = the robot's next-round rule (engine.js nextCall) with every confluence ticked (15m / 1h trend, structure, volume pressure,
  zone, RSI); robot.mjs writes an EARLY LOOK every run (L.nxNow, final 0; never graded; the graded call is still frozen at 1:00 left in
  nxLog); brk_call.mjs adds pre (call frozen for THIS round: shown in the yellow box until the live BRK call comes) / next / nrec;
  server adds news (scheduled US report inside 3 h, data/news_cal.json). Selftest 280. On 'live' 21:44 UTC: pre DOWN A, next DOWN B final.
  HONEST: before-the-round call right 51 of 100 live (1,148), grade A 53.4% on 1,564 past rounds: a lean, said in the box.
  HE THEN ASKED IN CHAT for the next round's calls for Bitcoin + followers + "3 kinds of oil" (WTI, Brent, natural gas). One-off run of
  nextCall per coin on Coinbase candles: all 9 coins DOWN for 21:45-22:00 UTC (after a big up-round). Oil / gas: NO CALL, Yahoo futures
  feed (query1.finance.yahoo.com/v8/finance/chart/CL=F | BZ=F | NG=F, 1m, reachable, free) last traded 28 h before (holiday).
  NEXT FIRST (asked him, no answer yet; it is clearly what he wants): next-round + pre-open call for EVERY follower coin and for WTI /
  Brent / natural gas / gold etc. on the board (server: per-market nextCall from Coinbase / Yahoo 1-min candles, "no call: market shut"
  when the feed is 10+ min old), each graded against Kalshi's result with its own record; check what price Kalshi's oil markets settle on.
  DONE Dec 25 (v13.28, PR #104): THE COINS HALF OF "NEXT FIRST". scripts/next_all.mjs (createNextAll, on the server; callOf = engine.js
  nextCall on each coin's own Coinbase 15m / 1h / 1m candles, all 9 coins): early look about once a minute, frozen between 1:15 and 0:05
  left (f = 1), frozen call = 'pre' of the round while it runs, graded against KALSHI'S result (one request, 4 ticker endings per coin,
  from 90 s after the close, dropped + counted 'lost' after 45 min), record per coin / grade in board.nx (kalshi_flow.json on 'live';
  restart keeps record + waiting calls). live15.js allBox "OUR CALL · EVERY COIN" (count line "NEXT ROUND: 7 of 9 coins DOWN", row per
  coin, record, past test from data/next_all_test.json). Past test research/next_all/test.mjs (data: fetch_coin.mjs per coin, 62 days asked,
  53 came; bar fixed first: 500 bets, +1.0c, 3 of 3 thirds, t 3): 44,597 rounds, right 51.4% (52.4 / 51.0 / 51.0), grade A 53.6% (54.1 /
  52.9 / 53.8), money at Kalshi's price after minute 1 + fee: all -1.66c, A +0.04c, B -1.75c, C -2.10c, control -2.61c; 9 of 9 agree
  52.4%, -0.98c; per coin 50.0% (BNB) - 52.5% (ETH); NEAR A +2.47c on 522 (t 1.2, luck level). NOTHING PASSES: a lean, said in the box.
  Selftest 284. NOT nightly: the past test is one-off (9 coins x 3 min of fetching); the live record grades itself.
  NEXT check: board.nx on 'live' has t fresh, coins.*.next every minute, f = 1 in the last minute, rec.n grows by 9 a round (about 860 a
  day); if rec.n stays 0 after 2 rounds read the server log line "every-coin call" (Coinbase refusing 9-27 reads a minute, or the
  Kalshi ticker endings). HYPE / ZEC trade thinly on Coinbase (minutes without a candle): no call when 10+ min quiet.
  STILL OPEN from "NEXT FIRST": WTI / Brent / natural gas / gold etc. Need (1) what Kalshi's commodity 15-minute markets settle on,
  (2) a live feed: Yahoo futures (CL=F ...) reachable but check meta 'exchangeDataDelayedBy' (a 10-minute delay makes a 1:00-left call
  impossible; then no call is the honest answer), markets were shut Dec 25 so nothing could be checked live. createNextAll takes any
  candle reader (opt.getC), so a second list with its own reader is a small step once the feed is real.
  DONE Dec 25 (v13.29, PR #105; Salim live: "add commodities, FX, Treasuries with OUR OWN reading, same way as crypto; tell me when a
  coin has a real reason to close the other way than Bitcoin, else it goes with Bitcoin, don't mix for nothing; natural gas is often the
  opposite of oil"): scripts/calls15.mjs (ownRead on Yahoo 1-min candles: GC=F SI=F HG=F PL=F PA=F CL=F BZ=F NG=F, EURUSD=X GBPUSD=X JPY=X
  AUDUSD=X CAD=X MXN=X, ^TNX; decide = FOLLOW RULE: 'with' follower takes the main's side unless its own grade A / B read is against it =
  SPLIT (sp), 'opposite' flips, 'own' = own read, grade C own = weak (wk), no feed = follows (f); stale > 20 min / shut / under 10 bars in
  30 min = NO CALL; frozen at 1:15 left; graded on the market's own candle close vs open; rec per market / cat / split / follow) on the
  server loop (CL, once a minute, Yahoo every 3rd tick + near the freeze) -> board.calls on 'live'. live15.js otherBox ("OUR CALL ·
  COMMODITIES, FX, RATES": this round / next round per market) + splitLine on the coin box (display-only follow rule over board.nx; the
  coin record in next_all.mjs stays the raw call). Selftest 286. On 'live' 23:46 UTC: server reaches Yahoo; all "market shut" / "no fresh
  price" (holiday) except AUDUSD. The coin part itself (board.nx, scripts/next_all.mjs, v13.28, PR #104) came from another builder run.
  NEXT CHECK (first trading hours, Sunday 23:00 UTC / Monday): board.calls rows fill, 'late' minutes for futures (Yahoo delays CME ~10
  min: if so the read is of the PREVIOUS 15 minutes: say it or find a faster free feed), rec.cat grows, Kalshi's target vs the feed price
  (WTI 81.03 vs CL=F 80.93 on Dec 25: different contract month?). THEN: past test of the rule on these markets (Yahoo 7 days of 1-min +
  Kalshi results per series) like research/next_all/test.mjs; natural gas vs oil "opposite" check (groups file says own / 50%); grade the
  SPLIT calls on coins against Kalshi (splitLine is display only now: add sp to next_all's record).
  DONE Dec 28 (v13.51, PR #123): the NEXT CHECK + "THEN: past test" above. Seen live Monday: every futures row carries late 10-11 (Yahoo serves CME /
  NYMEX 10 min late; currencies late 0; 2 / 5 / 30-year no feed; live record commodities 394 of 750, FX 319 of 585, graded on Yahoo's candle only).
  research/calls15/test.mjs (exports BAR / DELAY / JUDGED / visible / callsFor / pack / stat / verdictOf) -> data/calls15_test.json + cache
  data/calls15_cache.json.gz (C.R[round][live|fast][market] = 'uA' / 'dBs' / 'uFf', C.K[market][round] = [result, yes ask, yes bid after minute 1];
  a round is computed once and kept, so the sample grows past Yahoo's 30 days), nightly step in learn.yml after the Coinbase-premium step (~30 s;
  first run 5 min), live15.js priceLine (red / green box in otherBox, cache tag v=1351, also live15.html), selftest 367. FIXED FIRST, do NOT change:
  the server's own ownRead + buildCalls frozen 1:15 before the round on only the candles seen then ('live' = futures 600 s old, 'fast' = to the
  minute), bet at Kalshi's price after the round's first minute + fee, Kalshi's result, bar 500+ bets / +1.0c / 3 thirds / t >= 3 per round, judged =
  every call / commodities / currencies / grade A. Dec 6 - Dec 29, 1,405 rounds, 18,856 bets: every call -2.8c (right 51.0, needed 54, t -5.4),
  commodities -3.2c (49.6%), currencies -2.3c (52.6%), rates -0.5c (358), grade A -1.0c (thirds -0.0 / -4.8 / +1.8), follows -4.9c, SPLIT -3.4c,
  other side -4.5c; FAST feed commodities -2.9c (50.3%) -> NO EDGE, and a faster feed would NOT fix it (so (d) "find a live feed for gold / oil"
  is closed as a money idea; Pyth's free price API now answers 401, not usable anyway). Shown, not judged: currencies after a big move +1.9c
  (904 bets, 57.4%, t 0.5, middle third -3.6c) = noise so far; do NOT promote it from this data. Yahoo's candle closes on Kalshi's side in 90-98% of
  rounds per market (markets.*.same). Soft spot: follow groups come from the same weeks.
  NEXT check: calls15_test.json 'updated' = today after the nightly learn run, 'to' moves, rounds grow ~70-96 a trading day; if Yahoo refuses
  GitHub's servers 'stale' is true and fetch.stale lists the markets (then run the fetch on the server). Not in health_lib PARTS yet (add after a
  week of nights). If a judged group ever passes by itself the box turns green: only then build a paper stream (new id) and tell Salim.
  NEXT (his priority now, in order): (a) check board.brk on 'live' changes state through a round (wait -> looking -> call / skip) and the
  box shows on his phone; (b) GRADE THE CALL AS A CALL: per grade / per confluence set / per price paid on the full 921 (robot.json keeps
  only ~226: add a compact permanent ledger of every BRK call { t, side, grade, checks, brk, price, result } so the box can say "this exact
  kind of call: right X of 100 at Y cents"), then show a "worth it only under Zc" line ONLY if a past test on prices shows the cheap
  calls really win (never assume: Kalshi's price knows a lot); (c) calls for the FOLLOWER coins (ETH / SOL ... at their own Kalshi price
  when BTC's call fires: is the follower's side cheaper than Bitcoin's? past test with fetch_coin.mjs); (d) own call for gold / oil / FX /
  rates needs a real live price source first (find what index Kalshi settles on); (e) the only signals with a positive record are speed
  ones (leader gap MG, +1.7c confirming): if MG is CONFIRMED, show it as a second call line.
  DONE Dec 26 (v13.30, PR #106): NEXT (b), THE CALL GRADED AS A CALL. research/kalshi_lab/brk_kinds_lib.mjs (kinds / stat / status, RULE) +
  brk_kinds.mjs -> data/brk_kinds.json: brk_live_ledger.json (kept by brk_live_check.mjs, was already the permanent ledger) + newest
  closed BRK bets from robot.json (read only), cut by grade / price level (under 40c, 40-59c, 60-74c, 75c+) / minute / zone break / grade x
  price (12 kinds; 25 groups looked at); per group n, right %, need % at the price paid, cents per contract ($10 a bet, fee, like the
  replay), halves, t, days, 'past' = same group in the replay's bets (brk_replay_bets.json, only on the nightly run; the hourly run keeps
  the last 'past'). Nightly in learn.yml after brk_live_check, hourly in news.yml (writes only on a change). live15.js kindLine (under a
  live call: "Calls like this one ... right X of 100 in N, must be right Y") + kindTable (fold, stays open across redraws) in callBox;
  loadKinds every 30 min. BAR FIXED BEFORE THE FIRST LOOK (selftest guards; do NOT change): few < 100; PAYS = 300+ calls, 10+ days, +1c,
  both halves up, t >= 2 AND past replay of the kind up on 300+; ahead live only = 'lead' (yellow). First read, 864 calls Dec 13-26:
  right 68, need 65, +2.8c paper (past -1.5c on 5,317, cache to Dec 4 here; nightly run uses the full replay). NO KIND PASSES. Leads:
  grade A at 40-59c (113 calls, 66 vs 55 needed, +10.5c, t 2.3; past -2.9c on 552), 40-59c level (322, +5.7c, t 2.1; past -1.6c).
  60-74c -0.4c (345). The "worth it only under Zc" line was NOT added: no price level passes (40-59c is a lead whose past replay loses).
  NEXT check: brk_kinds.json 'updated' moves within ~1 h of new settled calls (News robot step "BRK calls graded by kind") and
  past.span.to = yesterday after the nightly learn run (past.n ~7,000); the line shows under a live call on the board. If a kind ever
  turns 'pays' by itself: only then add "worth it only at this price" to the call line and tell Salim. Open from the list: (a) phone
  check of board.brk states, (c) follower coins at their own Kalshi price, (d) live feed for gold / oil, (e) MG as a second call line
  only if CONFIRMED (follow record Dec 26: 743 fills, +1.3c, t 0.77: confirming, not there).

  DONE Dec 26 (v13.37, PR #112): PRICE TEST OF THE TURN-BACK CALL IN A MARKET-WIDE RUN (the NEXT from Salim's live session). research/next_all/run_test.mjs
  (needs fetch_coin.mjs data for 9 coins, ~25 min, not committed) -> data/next_run_test.json. Run rule lives in scripts/next_all.mjs (runDir: round now
  ending + 2 before the same way; marketRun: 7+ of 9; RUN_LEN / RUN_COINS / runFee) so test and server share it. BAR FIXED FIRST (selftest guards; do NOT
  change): 500+ bets, +1.0c, 3 thirds up, t >= 3 PER ROUND. 4,774 rounds Nov 6 - Dec 26, 296 run rounds. Main (run 7+, grade A, reverse): 540 bets, 56.9%,
  paid 52.8c, +2.0c pooled, thirds -4.7 / +9.7 / +2.8, per round -2.2c, t -0.6 -> FAILS. Run 8+: +4.5c (374, t 0.4); run 9: 63.3%, +6.9c, all thirds up,
  210 bets / 48 rounds (t 0.3) = lead. WITH the run: 44.2%, -5.9c, t -2.7 (2,297). Grade A outside a run +0.4c. LIVE: next_all.mjs tags p.run = 1 at the
  roll (all 9 coins frozen, grade A, coin in the run, call = reverse), priceRun reads Kalshi yes_ask / 1 - yes_bid once 60-150 s into the round, addRun
  on the result -> board.nx.run ({ w, d, n }) + board.nx.runRec ({ n, w, bets, cents, rounds, miss, since }); calls carry rd. live15.js runLine (box in
  allBox; loads data/next_run_test.json; cache tag v=1337).
  NEXT check: board.nx.runRec exists on 'live' after the server redeploy; first tagged calls show n > 0 with bets (miss = price not read in time: if miss
  is large, widen nothing, fix the timing); the box shows on a run. Then: when runRec has 500+ bets judge it with the same bar (add a 'by run size'
  split 7 / 8 / 9 to runRec if the 9-coin lead matters); do NOT re-run the past test to tune the rule.
## T4 Reliability
- DONE Jan 1 (v13.74, PR #141): EVERY TEST IN ONE PLACE. scripts/tests_board_lib.mjs (pure: stateOf maps each file's own status word to
  proven / testing / failed; FAMILIES = 20 adapters over FILES = 27 files, each { id, area, kind 'money' | 'accuracy', rows(J) }; build(J, now,
  prev) counts money and forecast tests apart, 'next' = running tests with an unfilled bar, largest share first; logUpdate = every change of
  state with its day, newest 60) + scripts/tests_board.mjs (reads the files, lead_lab.json from the 'live' branch; a family it cannot read keeps
  its last list 3 days, marked old) -> data/tests.json + data/tests_log.json. Step 'Every test in one place' in sports.yml + news.yml before
  the robot check (news.yml saves both files). App: testsCard under healthCard (testsView / renderTests, 'toggle' listener keeps boxes open;
  this also fixed the robot check box closing itself at every refresh). It NEVER judges: it repeats each test's own verdict. Selftest 422.
  First run: money 0 of 133 proven, 49 running, 84 failed; forecast 2 passed (prob stage, book_anchor slide), 8 running, 1 failed.
  NEXT check: tests.json 'updated' moves with every News / Sports run; tests_log.json 'changes' gets its first row when a test ends (B1 at 286
  of 300, NHL V5 273 of 300, last1 trial day 8 of 10 are next). WHEN YOU ADD A TEST: add its file to FILES and a rows() adapter (or reuse
  betFam / stageRow / priceRules / labRows / passRow). Not on the list yet (add one per visit if useful): combo15 styles, kalshi_combo_test,
  sports_value, watch record, lab.json practice streams, zone studies, lead_lab cancel / gap checks, prob_level_test LV1, kalshi_list KL1,
  parlay_lab. Ideas: robot check row when tests.json is old; a push to Salim the day a MONEY test turns proven (needs a sender on the server).
- DONE Jan 1 (v13.72, PR #140): FULL INJURY LIST (found while checking the T0 "back tonight" risk). ESPN's GAME SUMMARY shows only the 5 NEWEST
  injury entries per team; a player out for a while falls off and every reader saw "no tag" = healthy. scripts/espn_inj.mjs (fullInjuries /
  mergeInjuries / lastPlayedFrom / idOf) adds the cut-off entries from ESPN's league page (site.api.espn.com/.../nba/injuries, free; the athlete id
  is only in the player-card link). Summary wins on doubles; an added entry is dropped when the box scores show he played on a later day; league
  page not read = old behaviour + h2h.json injFull.league false (app line turns red). Wired: h2h.mjs (-> model, tickets, combos), injury_log.mjs
  (day.full = first look with the full list), nba.mjs, nba_players.mjs, winners.mjs (NBA only). App: one line on the Head-to-head box (h2hInjLine).
  Jan 1 slate before / after: 10 statuses corrected (regulars Kyshawn George, P.J. Washington, Darryn Peterson), false "back tonight" notes
  23 -> 0, model players 136 -> 129 (7 players who are OUT had chances), 1 of the top 30 lines changed. Injury log so far: 43 of 138 team-games
  had 5+ listed at the last look (= maybe cut). Selftest 416. VERIFIED on main 06:24 UTC after a started sports run: injFull { league true, added 10 }.
  NEXT check: h2h.json injFull.league = true every run (false for several runs = ESPN changed the league page: look at idOf / the team ids);
  injury_log.json 'Off list' n was 65 with 95% played: cases from Jan 1 on are clean, the earlier ones mix in cut-off players (say so when the
  tag test comes up; day files before Jan 1 have no 'full'). Ideas: the league page's shortComment often says "doubtful" / "questionable" where
  the status says only Day-To-Day (Flagg, Gafford, Martin today): a finer tag for the injury log (new tag = new count, do not mix into the old);
  the same 5-cap may exist on the NHL / NFL / college lists (those read the ROSTER page, not the summary: checked in code only, not live).
- DONE Dec 28 (v13.45, PR #119): IPO LIST BACK. scripts/watch.mjs loadIpos(): IPO_SOURCES in order nasdaq -> iposcoop (ipo-calendar +
  last-100-ipos pages) -> stockanalysis (/ipos/calendar/ + /ipos/), first that answers wins; watch.json ipos.src / via / tried. Parsers in
  watch_lib.mjs (htmlTables, scoopRows, saRows, anyDate) give Nasdaq-shaped rows so ipoRows() and the rules are unchanged; a page that looks
  wrong throws (under 30 listed rows / table missing) -> next source -> else keep('ipos') stale. IPO_ONLY: report fresh (< 5 h) but ipos stale
  -> only the list is retried each run (2 s, runs before the slow parts; --ipo-only forces it). Nasdaq: 1 try, 8 s. StockAnalysis has no shell
  label: $10.00 listing = maybeShell (kept out of the ideas record). Selftest 348.
  VERIFIED on a real GitHub run (News robot 06:20 UTC, run 52238549778): nasdaq timeout -> iposcoop ok, 2 rows (FFM, LARSU, both shells), stale
  gone; health.json 1 of 7 (only Vision), health_log closed watch:ipos after 240 min.
  NEXT check: watch.json ipos.via (if 'stockanalysis' or stale: IPOScoop changed its page -> read ipos.tried); first REAL company after the
  holidays shows under "New stocks coming" with date / price / raise (upcoming-row parsing was only tested on sample pages: IPOScoop's and
  StockAnalysis's calendars were empty on Dec 28; compare the first real row with the page by hand). Open: no exchange name from IPOScoop;
  IPO list still not read on the server (not needed while a source answers GitHub).
- DONE Dec 27 (v13.44, PR #118): ROBOT CHECK. scripts/health.mjs + health_lib.mjs (PARTS = watched files + limits, judge, headline, logUpdate, replay)
  as the last step before the save in news.yml (about hourly) and sports.yml -> data/health.json (app) + data/health_log.json (problems with
  start / end, 80 kept). Reads 'updated' only: server files fresh from raw.githubusercontent (main: robot.json; live: kalshi_flow, lead_lab,
  lead_hour; unreachable = 'not read', never 'running'), the rest from the checkout. Limits from the run list (research/health/runs.json +
  replay.mjs + README): sports 3.5 h (17-04 UTC) / 6 h, news 3 h, learn 34 h, watch 9 h + any part stale 36 h, server 20-25 min, connect 3 h +
  status words, Vision 2 days without a Team-board entry; NBA files on today's date from 15:30 UTC; an open prob_ledger day graded by the next
  15:30 UTC. Replay on 300 sports runs: 2 rings = the 2 real stuck days (Dec 22, Dec 27); news 0 / learn 0 (limits set on the same history).
  App: healthCard under the 15-minute board (healthView / renderHealth): green line or red box, list on tap, last 7 days; the phone itself
  turns it red when robot.json is 25+ min old and warns when health.json is 3+ h old. Selftest 347.
  FOUND by the first run (both red on the card): (1) watch.json ipos stale since Dec 17: api.nasdaq.com times out from GitHub's servers
  (works from other networks) -> NEXT FIRST: read the IPO calendar on the always-on server (small file the watch reads) or add a second free
  source, verify on a real GitHub run; (2) Vision silent since Dec 13: OpenAI 429 'credit_balance_exhausted' (Salim's call, nothing to code).
  NEXT check EVERY RUN (replaces most of the hand checks): read data/health.json: 'updated' under ~90 min old, rows, open; data/health_log.json
  closed = what broke since the last run. ADD every new engine's output file to PARTS when it ships. Ideas: learn.yml step too; a push to
  Salim's phone when a problem opens (needs a notifier the robots can call; none yet); per-file 'err' fields (news_cal failed, feed guard).
- DONE Dec 21 (v12.90, PR #73): SERVER RESTART LOOP ENDED. The server saved its 4-5 files as 4-5 commits within ~6 s; Railway skips a lone
  data commit (watchPatterns) but really deploys commits that arrive inside its ~10 s check. Deployments API, 300 commits, 11.4 h: alone
  6 of 117 deployed (code merges), bursts of 4-5: 41 of 41 (94 deployments) -> a restart about every 16 min since at least Dec 17 (the
  "hourly" Kalshi lab report ran every 16 min; board 10-min record n = 0; 41 empty boards on 'live' since 08:00 UTC; labs' memory reset).
  scripts/gh_commit.mjs commitFiles (blobs -> tree -> commit -> non-forced ref update, retry on a moved branch); server/run.mjs push() uses
  it, fallback = old Contents API file by file 20 s apart (off after 3 fails in a row until the next start); fetchFile (files over 1 MB by
  blob id: robot.json is 0.9 MB); REFRESH list every 30 min (zone_coins_test, crowd_years, strategy_library, lesson_streams,
  open_scalps_test: they were fresh only because of the restarts; ADD any new workflow-made file a server script reads from disk);
  stall guard (no finished robot pass in 20 min -> exit, Railway restarts); gh() 60 s timeout. Board: snapshots + waiting grades in
  board.sn, last rows of the same round shown until the first answer, BD.ready. Selftest 211.
  VERIFIED LIVE 11:44 UTC: "Robot update (server)" = ONE commit with 4 files, its Railway deployment went 'inactive' in 10 s, server stayed
  up (single saves 11:39 / 11:40 also through the new path: commit dates end +00:00, the old path wrote -05:00).
  NEXT check each run: gh api '.../deployments?environment=ingenious-energy%20%2F%20production' -> data commits 'inactive', 'success' only
  after code merges; Kalshi lab commits ~60 min apart; board.rec.h[10].n grows ~36 an hour. If saves show as 4 commits 20 s apart the
  one-commit way failed on the server (fallback): read why (token permission?). Now that the server lives for days, watch for slow leaks:
  if restarts appear with no commit near them, it is the stall guard or memory. Idea: write the server's start time + restart reason into
  robot.json (summary.server) so the app can show "server up since".
- DONE Dec 19 (v12.76, PR #61): STALE-FEED GUARD. Coinbase halted BTC-USD 16:04-18:13 UTC; candles kept coming flat with zero volume, so the
  old "candle older than 30 min" check never fired. scripts/feed_guard.mjs (feedState: last trade > 180 s = halt; newest closed 15-min candle
  > 30 min old = gap; zero-volume candle in the last 3 closed = reopen) -> robot.mjs 'stale' (all entries + Kalshi bets), lab.mjs waits while
  frozen; robot.json feed / feedLog; app Coinbase robot box "Price feed: LIVE" / red box. research/feed_guard/halts.mjs: a year, 2 stops
  (May 8, Dec 19), guard blocks 0.1% of steps, none outside them. Today's halt: 0 trades / bets opened (manual pause covered it).
  NEXT check: robot.json has 'feed' with ok true after the server redeploys (if missing after a day: the server did not restart with the new
  robot.mjs); feedLog gets a row at the next Coinbase stop. Open: scalper.mjs (paused), open_scalps.mjs (closed 5-min candles) and
  lead_lab.mjs (shadow) do not use the guard yet; second-venue check (Kraken vs Coinbase differ > 0.5%) not built: count normal
  differences first; the app's own live calls only show "PRICE PAUSED" after 20 s.
- DONE Dec 16 (v12.55, PR #45): PRE-TIP CHECK (was a NEXT under the combo rules and T7). scripts/sports_timer.mjs: the server reads tonight's
  start times from data/sports/prob.json (GitHub contents API, raw, every 30 min) and starts sports.yml 35 to 8 minutes before EVERY different
  start time (once each; a run anyone started inside the window counts; waits when a run is going). The 2-hourly slots are unchanged and wait
  100 min after a pre-tip start. Before: last check for 7:00 PM games was the 5:17 PM slot. Simulated on Dec 16 start times: 23:25 23:55 00:25
  00:55 01:55 UTC, then 03:37 05:17 08:17. Selftest 147.
  NEXT check: sports.yml run list shows workflow_dispatch runs about 30 min before each start time (server log "started the Sports robot:
  last check before the HH:MM UTC games"; if none on a game night: the server did not redeploy, or "could not read the start times");
  kalshi_combo.json frozen groups have frozenAt within ~35 min of 'first'; the 08:17 UTC grading run still happens. If the queue is busy
  (News run) the pre-tip run waits in line: fine unless it lands after the tip (then open the window at 45 min).
- DONE Dec 15 (v12.42, PR #33): news timer (see T6 note). data/news.json was 7 h old at 18:13 UTC; started one News run by hand after the merge.
  NEXT check: news.yml run list shows a workflow_dispatch run about every hour (server log "news timer on"; if none 2 h after the merge the
  server did not redeploy or logs "NEWS TIMER OFF"); no Sports run shows 'cancelled' because of a queued News run; watch.json 'updated' moves
  about every 5-6 h. Then T6: Ready meter / size line on the Trade tab, second trade signal search.
- DONE Dec 15 (v12.39, PR #30): open Zone trade past its stop was never closed once its zone left the rebuild (market watch). scripts/zone_exit.mjs
  settleOpen now judges every open Zone trade on its own stop/target/24h; drops are logged in robot.json 'dropped'; selftest case added.
  Dry run: zone:1:1797307200 -> stop, -$12.53, balance 613.86. 4 early Zone trades (Dec 6-8) have no result and cannot be re-graded.
  NEXT check: robot.json closed has zone:1:1797307200 (how stop, gone 1) and balance ~613.86 (if still open: the server did not pick up the new
  robot.mjs); 'dropped' stays empty. Open: give Crowd trades the same own-level check (read how its stop is judged first).
  Then back to T6 (stock + coin watch DONE Dec 15; next T6 items: Ready meter / size line on the Trade tab, second trade signal search).
- Dec 18 (1st run): all alive (kalshi_flow 06:13 UTC, robot.json 06:05 UTC, lead lab 06:13 UTC, sports robot 05:57 UTC OK, h2h + prob + combos + price study / moves for Dec 18, watch 05:57 UTC; nightly learn Dec 17 OK, 15 min). MG follow record not started yet (7th day comes Dec 19 UTC). Did T1 recent-form bundle.
- Dec 17 (5th run): all alive (kalshi_flow 02:13 UTC Dec 18, robot.json 02:07 UTC, lead lab 02:10 UTC leader OKX, sports robot 01:25 UTC OK, h2h + prob + combos + price study / moves for Dec 17, watch 00:24 UTC). Vision bridge still fails (OpenAI credits, Salim's call). Did T3 follow stage.
- Dec 11 check: server alive (live branch kalshi_flow committed every minute; robot.json 10:47 UTC), sports robot last run OK, h2h for today.
- Dec 11 (2nd run): all alive (kalshi_flow 18:12 UTC, robot.json 18:04 UTC, h2h + prob.json for today).
- Dec 11 (3rd run): all alive (kalshi_flow 22:13 UTC, robot.json 21:58 UTC, sports robot 21:25 UTC OK, h2h + prob.json + tickets for today).
- Dec 11 (4th run): all alive (kalshi_flow 02:13 UTC, robot.json 02:01 UTC, sports robot 01:26 UTC OK, h2h + prob.json + tickets for Dec 11, lead lab 02:12 UTC).
- Dec 12 (1st run): all alive (kalshi_flow 06:13 UTC, robot.json 06:02 UTC, lead lab 06:12 UTC, sports robot 01:26 UTC OK, h2h + prob + tickets for Dec 11).
  FOUND: GitHub's timer delivers only 1-2 of the Sports robot's 14 planned runs a day, so nightly grading had no guaranteed run.
  DONE (v12.06, PR #15): scripts/sports_timer.mjs; the server starts sports.yml at 3:17 AM ET and every 2 h 9:17 AM - 11:17 PM ET
  (skips when a run started in the last 100 min or one is running).
  NEXT: confirm a workflow_dispatch run near 08:17 UTC Dec 12 and that prob_ledger.json / prob_tickets_ledger.json show Dec 11 graded
  (then do T1 NEXT 1 / T2 NEXT 1). If no run appears: read the server log line "SPORTS TIMER OFF" case (token permission) and fall back.
  Same weak timer likely hits learn.yml / news.yml: check their run lists and add them to the server timer if they miss runs.
- Open PRs #2, #6, #7 (Dec 7, v11.16-11.21) are old and far behind main (now v12.02); left for Ultron's nightly review / Salim.
- Dec 12 (2nd run): all alive (kalshi_flow 11:13 UTC, robot.json 11:07 UTC, lead lab 11:11 UTC leader OKX, h2h + prob + tickets for Dec 12, 8 games).
  Server sports timer CONFIRMED: workflow_dispatch run 08:51 UTC Dec 12 OK; prob_ledger + prob_tickets_ledger graded Dec 11. learn.yml / news.yml run daily (1 and 1-2 runs a day), no misses seen.
- Dec 12 (3rd run): all alive (kalshi_flow 18:13 UTC, robot.json 17:58 UTC, sports robot 17:25 UTC OK, h2h for Dec 12). Did T5 item 1 (BRK replay).
- Dec 12 (4th run): all alive (kalshi_flow 22:13 UTC, lead lab 22:12 UTC, robot.json 22:00 UTC, sports robot 21:25 UTC OK, h2h + prob + tickets for Dec 12, brk_replay Dec 12). Did T5 session-open scalps.
- Dec 12 (5th run): all alive (kalshi_flow 02:13 UTC Dec 13, robot.json 02:03 UTC, lead lab 02:06 UTC leader OKX, open_scalps 02:03 UTC, brk_replay + open_scalps_test nightly step ran 01:19 UTC, h2h + prob + tickets for Dec 12, 8 games). Did T1 top-end correction.
- Dec 13 (1st run): all alive (kalshi_flow 06:13 UTC, robot.json 06:06 UTC, sports robot 05:36 UTC OK, h2h + prob + tickets for Dec 13, brk_replay + open_scalps_test nightly 01:19 UTC). Did T5 1-hour BRK replay + BRK/MAX balance fixes.
- Dec 13 (2nd run): all alive (kalshi_flow 11:13 UTC, robot.json 11:00 UTC, sports robot 10:11 UTC OK, h2h + prob + tickets for Dec 13, 6 games; brk_replay + open_scalps_test nightly 01:19 UTC). Did T2 every-Kalshi-price step.
- Dec 13 (3rd run): all alive (kalshi_flow 18:13 UTC, robot.json 18:00 UTC, lead lab 18:11 UTC leader OKX, sports robot 17:25 UTC OK, h2h + prob + tickets for Dec 13, 6 games). Did T3 resting-order test.
- Dec 13 (4th run): all alive (kalshi_flow 22:12 UTC, robot.json 22:11 UTC, h2h + prob for Dec 13 21:26 UTC, 6 games; brk_replay / brk_hour_replay / open_scalps_test Dec 13; open_scalps 21:56 UTC). Did T1 more-inputs test + back-from-missed-games tag.
- Dec 13 (5th run): all alive (kalshi_flow 02:13 UTC Dec 14, robot.json 01:58 UTC, sports robot 01:25 UTC OK, h2h + prob + tickets for Dec 13, 6 games). prob_prices/ archive not there yet (first one appears when Dec 13 is graded: check next run). FOUND: VERSION const stayed 12.29 after the v12.30 changelog entry; fixed with v12.31. Did T2 player pages.
- Dec 14 (1st run): kalshi_flow 06:13 UTC, lead lab 06:11 UTC (resting streams alive: MC 732 orders, fill 90%, -0.8c a fill, like the past test),
  robot.json 06:07 UTC, sports robot 05:00 UTC OK, h2h + prob + tickets + player pages for Dec 14 (11 games), Dec 13 graded (prob_prices 1,336 legs).
  BROKEN + FIXED (v12.32, PR #25): the nightly Learning robot (Dec 14 01:06 UTC) could not save ("cannot pull with rebase: unstaged changes":
  PR #20 / #23 steps rewrite tracked files in research/). All 6 workflows now run `git reset -q --hard` before the pull (selftest guards it).
  New scripts/learn_timer.mjs in the server: no good learn.yml run in 26 h -> the server starts it (30-min check, 3 h between tries).
  Re-ran learn.yml by hand at 06:17 UTC on the fixed code.
  STILL BROKEN (Salim's call): Vision bridge fails every run since Dec 13 17:30 UTC - OpenAI says "no credits remaining".
  NEXT: confirm the server log shows "learn watchdog on" and that it does NOT start extra runs on a good day (learn.yml run list: one
  schedule run + nothing else); brk_replay / brk_hour_replay / open_scalps_test / prob_inputs 'updated' = Dec 14.
  Live note for T2 NEXT 3: "model 0-5 pts above the price" is -21.4% on 326 live legs (the +10.4% from the test did not hold so far).
- Dec 14 (2nd run): all alive (kalshi_flow 11:13 UTC, lead lab 11:13 UTC leader OKX, robot.json 11:03 UTC, sports robot 09:57 UTC OK, h2h + prob +
  tickets + player pages for Dec 14, 11 games; learn re-run 06:17 UTC OK: brk_replay / brk_hour_replay / open_scalps_test / prob_inputs /
  next_call_check all Dec 14). prob_ledger: 3 of 10 fresh days (model 56 of 99, board 56 of 100). Did T3 order-book signals.
- Dec 14 (3rd run): all alive (kalshi_flow 18:13 UTC, lead lab 18:13 UTC leader OKX, book signals B1-60 / B3-33 / B10-15 firing (77-111 bets, 1 day), MB / MBx posting; robot.json 18:04 UTC, sports robot 17:25 UTC OK, h2h + prob + pages for Dec 14, 11 games). Did T1 real game lines.
- Dec 14 (4th run): all alive (kalshi_flow 22:12 UTC, robot.json 22:04 UTC, sports robot 21:25 UTC OK, h2h + prob + tickets + pages + kalshi_props for Dec 14, 11 games; open_scalps 21:59 UTC). Did T2 player-page prices + search.
- Dec 15 (2nd run): all alive (kalshi_flow 11:13 UTC, robot.json 11:01 UTC, h2h + prob for Dec 15 10:09 UTC, learn nightly 06:49 UTC OK: brk_replay / perp_test / open_scalps_test / prob_inputs Dec 15; Vision bridge still failing, Salim's call). Did T6 stock + coin watch.
- Dec 14 (5th run): all alive (kalshi_flow 02:12 UTC Dec 15, robot.json 02:13 UTC, lead lab 02:13 UTC leader OKX, sports robot 01:25 UTC OK, h2h for Dec 14, 11 games). Did T3 futures signals test.
- Dec 15 (3rd run): all alive (kalshi_flow 18:13 UTC, robot.json 18:08 UTC, sports robot 17:25 UTC OK, h2h + prob + tickets + pages for Dec 15, watch.json 17:16 UTC from GitHub, no stale flags; learn 06:49 UTC OK). STALE: news.json 11:22 UTC (7 h). Did T4 news timer.
- Dec 15 (4th run): all alive (kalshi_flow 22:13 UTC, robot.json 21:59 UTC, sports robot 21:25 UTC OK, h2h + prob + tickets for Dec 15; news timer CONFIRMED: news.yml workflow_dispatch runs 18:15 / 19:27 / 20:31 / 21:35 UTC; Vision bridge still failing, Salim's call). Did T6 Ready meter + size box.
- Dec 16 (1st run): all alive (kalshi_flow 06:13 UTC, lead lab 06:12 UTC leader OKX, robot.json 06:00 UTC, sports robot 05:02 UTC OK, h2h + prob + tickets + pages + combos + book_props for Dec 16; learn nightly 04:25-04:35 UTC OK: brk_replay / brk_hour_replay / open_scalps_test / prob_inputs / combo test Dec 16; watch.json 04:42 UTC). Lead lab: book-fade lead did NOT hold at 150 windows (B3-33 lighter side +1.8c, B1-60 -0.9c, B10-15 +0.3c): no BX signals. Only live leads: MG resting with the leader gap +4.0c a fill (159 windows, 4 days, both halves +, t 1.78) and G3 +1.9c (t 1.06): wait for 7 days, touch nothing. Open PRs #2 / #6 / #7 still old (Dec 7), left. Did T1/T2 sportsbook line record.
- Dec 16 (2nd run): all alive (kalshi_flow 11:13 UTC, robot.json 11:03 UTC + summary.ready, sports robot 09:02 UTC OK, h2h + prob + tickets + pages + combos + book_props + kalshi_props for Dec 16, 13 games; learn 04:24 UTC OK; news hourly; watch.json 10:40 UTC). Open PRs #2 / #6 / #7 still old, left. Did T4 pre-tip check.
- Dec 16 (3rd run): all alive (kalshi_flow 18:13 UTC, robot.json 18:10 UTC + summary.ready, sports robot 17:25 UTC OK (pre-tip timer not due yet: first start ~23:25 UTC), h2h + prob + tickets + pages + combos + book_props + kalshi_props for Dec 16; learn 04:24 UTC OK; news 17:30 UTC; watch.json 16:17 UTC). Open PRs #2 / #6 / #7 still old, left. Did T3/T5 BRK live-vs-replay check.
- Dec 16 (4th run): all alive (kalshi_flow 22:13 UTC, robot.json 22:02 UTC, sports robot 21:25 UTC OK + one running 22:10 UTC, h2h + prob + combos + book_props (171 players' lines) + kalshi_props (16 far lines) for Dec 16; learn 19:30 UTC OK: brk_replay / brk_live_check / open_scalps_test / combo test Dec 16; news 22:09 UTC; watch.json 21:28 UTC; prob ledger 5 of 10 fresh days). Pre-tip timer first start due ~23:25 UTC: not checked yet. Open PRs #2 / #6 / #7 still old, left. Did T7 day-combo past test.
- Dec 17 (2nd run): all alive (kalshi_flow 11:13 UTC, robot.json 11:02 UTC, sports robot 10:16 UTC OK, h2h + book_record + kalshi_props for Dec 17 (3 games); news 10:28 UTC; watch.json 08:03 UTC; zone_studies 06:18 UTC; learn.yml last run Dec 16 19:30 UTC (today's nightly not seen yet at 11:14 UTC: check next run; the server watchdog starts it after 26 h)). Day combo Dec 16: 25 legs won 1 of 1, 37 legs 36 of 37, 50 legs 49 of 50. Open PRs #2 / #6 / #7 still old, left. Did T2 / T7 Kalshi price study.
- Dec 17 (3rd run): all alive (kalshi_flow 18:13 UTC, robot.json 18:12 UTC, sports robot 17:25 UTC OK, h2h + prob + pages + combos + book_props + kalshi_props + price_study for Dec 17 (3 games); learn nightly 15:52 UTC OK: zone_studies / brk_live_check / prob_inputs / combo test Dec 17; news 18:03 UTC; watch.json 14:09 UTC; Vision bridge still failing, Salim's call). Open PRs #2 / #6 / #7 still old, left. Did T2 / T7 Kalshi price moves (early vs late).
- Dec 17 (4th run): all alive (kalshi_flow 22:13 UTC, robot.json 22:07 UTC, sports robot 21:25 UTC OK, h2h + prob + combos + price_moves for Dec 17 (3 games); learn 15:52 UTC OK; news 21:09 UTC; Vision bridge still failing (OpenAI credits), Salim's call). Open PRs #2 / #6 / #7 still old, left. Did T1 pattern inputs (none passed).
- Dec 18 (4th run): all alive (kalshi_flow 22:13 UTC, robot.json 21:58 UTC, sports robot 21:25 UTC OK, h2h + prob + combos + book_props for Dec 18; learn 15:50 UTC OK: zone_studies / combo test Dec 18; news 21:33 UTC; watch.json 17:23 UTC). Open PRs #2 / #6 / #7 still old, left. Did T3 speed check.
- Dec 18 (5th run): all alive (kalshi_flow 02:13 UTC Dec 19, robot.json 02:06 UTC, lead lab 02:00 UTC, sports robot 02:04 UTC OK, h2h + prob + combos for Dec 18 (12 games), price_blend / price_study / price_moves 02:07 UTC; learn 16:02 UTC OK: h2h_factors / prob_inputs Dec 18; Vision bridge still failing, Salim's call). Open PRs #2 / #6 / #7 still old, left. Did T0 back-to-back rest test.
- Dec 19 (1st run): all alive (kalshi_flow 06:13 UTC, robot.json 06:07 UTC, lead lab 06:12 UTC leader OKX, sports robot 05:46 UTC OK, h2h + prob + tickets + pages for Dec 19 (4 games), price_blend 05:48 UTC; learn Dec 18 15:50 UTC OK; news 05:59 UTC). Vision bridge still fails (OpenAI credits, Salim's call). Open PRs #2 / #6 / #7 still old, left. Did T1 NEXT 4 / T2 full-season ticket test.
- Dec 19 (2nd run): all alive (kalshi_flow 11:14 UTC, robot.json 11:04 UTC, lead lab 11:12 UTC, sports robot 09:59 UTC OK, h2h + prob + combos for Dec 19 (4 games), watch 08:57 UTC, news 11:11 UTC; learn Dec 18 15:50 UTC OK, today's not due yet). Lead lab: MG second check 38 fills / 23 windows (+10.0c, far too few); speed check 44 / 46 / 43 of 100: touch nothing. Open PRs #2 / #6 / #7 still old, left. Did T6 Zone work (3): exit-count audit + honest version search.
- Dec 19 (3rd run): alive (kalshi_flow 18:13 UTC, robot.json 18:11 UTC, sports robot 17:25 UTC OK, h2h Dec 19, learn 15:03 UTC OK: zone_variants / studies today, news 18:03 UTC, watch 14:03 UTC). BROKEN: robot read a frozen Coinbase price during the 16:04-18:13 UTC halt (Ultron's open report). Did T4 stale-feed guard. Open PRs #2 / #6 / #7 old, left.
- Dec 19 (5th run): all alive (kalshi_flow 02:13 UTC Dec 20, robot.json 02:05 UTC, lead lab 02:08 UTC leader OKX, sports robot 01:25 UTC OK, h2h + prob + combos for Dec 19 (4 games), watch 00:51 UTC, learn 15:03 UTC OK, news 01:53 UTC). Lead lab: MG second check 84 fills / 48 windows, +8.4c (t 1.8, needs 150 windows / 7 days); speed check 90 / 93 / 89 of 100 (on time +7.4c, ~2 s late +6.3c, ~4 s late +8.0c so far): touch nothing, report when 100 each. Engine fresh record 8 of 10 days (model 126 / 151, stand-in rule 121 / 151). Open PRs #2 / #6 / #7 old, left. Did T1 switch-over hook on the real board.
- Dec 20 (1st run): all alive (kalshi_flow 06:13 UTC, robot.json 06:00 UTC, lead lab 06:10 UTC leader OKX, sports robot 05:43 UTC OK, h2h + prob + combos + board_check for Dec 20, learn Dec 19 15:03 UTC OK, news 06:10 UTC). Vision bridge still fails (OpenAI credits, 83 failed runs since Dec 13, Salim's call). Open PRs #2 / #6 / #7 old, left. Speed check became ready -> did T3 time to Kalshi.
- Dec 20 (3rd run): all alive (kalshi_flow 18:13 UTC, robot.json 17:59 UTC, sports robot 17:26 UTC OK: h2h + prob + nfl_h2h + board_check + tickets for Dec 20, learn 15:38 UTC OK). BROKEN: selftest on main failed since the nightly ticket-test file (rounding in the check, not in the numbers): fixed in PR #66. Kalshi link timing READY: 1,089 reads, half under 0.1 s, 9 of 10 under 0.1 s, 0.2% failed -> fits = true (speed is not the blocker); MG second check 130 fills, 79 of 150 windows, day 2 of 7, +6.0c (halves +8.9 / +1.2, t 1.56): confirming, touched nothing. Fresh price tests so far all negative or within luck (Y5 -20% t -2.3, Y10 -37%, N10 -4%, ON10 +13% on 86 bets, sportsbook lean -8%). board_check: first live day is Dec 20 (shipped after the Dec 19 tips). Open PRs #2 / #6 / #7 old, left. Did T0 NHL.
- Dec 20 (5th run): all alive (kalshi_flow 22:13 UTC, robot.json 22:12 UTC, sports robot 21:25 UTC OK: h2h + nfl_h2h + nhl_h2h + board_check for Dec 20 (33 picks rated), learn 15:18 UTC OK, selftest PASS). Open PRs #2 / #6 / #7 old, left. Did T1 mix of both chances (no gain in replay; live third row).
- Dec 20 (6th run): alive (kalshi_flow 02:13 UTC Dec 21, robot.json 02:08 UTC, sports robot 02:00 UTC OK, h2h Dec 20 (10 games), nhl_h2h for Dec 21). BROKEN + FIXED (v12.85, PR #68): selftest on main failed ("NHL head-to-head ... player card Marco Rossi") once UTA @ VAN (Dec 21) was listed: ESPN calls Utah UTAH in 2024-25 box scores and UTA since; games match by team id (numbers right) but names were compared -> wrong "different team" note on Utah's players + failed check. nhl_h2h_lib abbrMap (team id -> today's short name) + lineOf(e, role, ab); kept cards of started games renamed too. Only Utah has two names (NHL 33 ids, NFL none). Vision bridge still fails (OpenAI credits, Salim's call). Open PRs #2 / #6 / #7 old, left. NEXT check: nhl_h2h.json after the next sports run has no 'UTAH' in any tm / opp. Next run: T6 Zone maker-fee test (2) or T3 NEXT 2 (news-minute signal); T0 / T1 were done 3 times today.
- Dec 21 (1st run): all alive (kalshi_flow 06:13 UTC, robot.json 06:06 UTC, lead lab 06:12 UTC leader OKX, sports robot 05:56 UTC OK: h2h + nhl_h2h (no 'UTAH' left) + prob + board_check for Dec 21 (10 games), learn Dec 20 15:42 UTC OK, news 06:13 UTC, selftest PASS). MG second check 166 fills, 107 of 150 windows, day 3 of 7, +5.3c (halves +8.9 / +1.7, t 1.57): confirming, touched nothing; link timing 2,240 reads, 9 of 10 under 0.1 s. Open PRs #2 / #6 / #7 old, left. Did T6 Zone maker-fee test (no version passes). Next run: T3 NEXT 2 (news-minute signal) or T1 / T2 upkeep (board_check live days, price mix fresh days).
- Dec 21 (live with Salim, same session): did T8 simple 15-minute page (v12.87, PR #70).
- Dec 21 (same session): FIXED (PR #71) the live board held only Bitcoin on the server (25 per-series searches a window were refused by Kalshi). Tickers are SERIES-YYMMMDDHHMM-MM (New York closing time), so createBoard now sends ONE 'tickers=' request per tick (windowTag). Verified on 'live': board 25 rows, 28 s old.
- Dec 21 (live with Salim, same session): did T8 part 2 (v12.88, PR #72): board on top of the app, own read + confidence + self-grading.
- Dec 21 (2nd run): alive (kalshi_flow 11:13 UTC, robot.json 11:12 UTC, sports robot 10:00 UTC OK, h2h Dec 21, learn Dec 20 15:18 UTC OK, selftest PASS 208). BROKEN: the board on 'live' was empty at 11:13 -> traced to the server restarting every ~16 min (its own 4-commit saves made Railway redeploy). Did T4 one-commit save (v12.90, PR #73), verified live at 11:44 UTC. Open PRs #2 / #6 / #7 old, left. Next run: T8 NEXT 1 (board own read vs Kalshi once 300+ rounds, now that the record fills) or T3 NEXT 2 (news-minute signal) or T1 / T2 upkeep.
- Dec 21 (3rd run): all alive (kalshi_flow 18:13 UTC, robot.json 18:12 UTC, sports robot 17:25 UTC OK: h2h + nhl_h2h + prob + combos + price_blend + book_record for Dec 21 (10 games), learn 17:28 UTC OK: zone_maker / variants / studies / h2h_factors today, news 17:10 UTC, watch 14:43 UTC; server: data commits single, board.rec 10-min n = 234 (own 158 / Kalshi 157 right)). Vision bridge still fails (OpenAI credits, Salim's call). Open PRs #2 / #6 / #7 old, left. Did T1 sportsbook anchor (v12.92, PR #74). Next run: T3 NEXT 2 (news-minute signal; few events, so set the rule first) or T0 upkeep; check book_anchor today.lines.
- Dec 21 (4th run): all alive (kalshi_flow 22:13 UTC, robot.json 21:59 UTC, sports robot 22:02 UTC OK: h2h + prob + book_anchor (1,795 lines, first same-run day file) for Dec 21 (10 games), news 21:43 UTC; Vision bridge still failing, Salim's call). Open PRs #2 / #6 / #7 old, left. Did T0 notes test.
- Dec 22 (1st run): all alive (kalshi_flow 06:13 UTC, robot.json 06:00 UTC, lead lab 06:12 UTC leader OKX, sports robot 03:18 UTC OK, h2h Dec 21 (10 games; Dec 22 not started yet), learn Dec 21 19:11 UTC OK, news 06:01 UTC, selftest PASS 221). MG second check 278 fills, 171 of 150 windows, day 4 of 7, +1.5c (halves +6.1 / -3.4, t 0.54): fading, touched nothing. Open PRs #2 / #6 / #7 old, left. Did T3 news minutes (v12.96, PR #77: too few reports, nothing proven). Next run: T1 / T2 upkeep (board_check live days, price mix / book value fresh days) or T0; T3 next = 1-hour KXBTCD rungs.
- Dec 22 (2nd run): all alive (kalshi_flow 11:13 UTC, robot.json 11:04 UTC, sports robot 07:05 UTC OK: h2h + prob + tickets + book_anchor for Dec 22 (3 games), learn Dec 21 19:11 UTC OK, news 10:41 UTC, selftest PASS 227). Fresh records: engine 11 days (model 179 / 211, stand-in rule 161 / 211, first half behind: not passed), price mix 4 of 10 days, book value V2 2 bets. Open PRs #2 / #6 / #7 old, left.
  BROKEN + FIXED (v12.98, PR #78): (a) board_check had Dec 20 still ungraded: 1 void + 5 picks replaced on the board after the robot's last look held the day for 4 days -> settleDay (void / not on the archived final board = settled); Dec 20 = 32 picks. (b) CAUSE: the board task commits NBA.json ~10 min AFTER it starts the robot (Dec 20: runs 23:25Z, board 23:36Z, next run 00:25Z), so games tipping in between kept the older picks in board_check AND in the board tickets (7 of 39 final picks unrated). sports_timer.mjs board follow-up: board_check.json 'sigs' (per game, picks as the robot saw them) vs NBA.json on GitHub every 3 min on a game day -> one extra sports.yml run when a game 6+ min away differs (max 2 tries per picks, 4-min gap). board_check.json 'cover' {final, rated, replaced} + one line in the app box.
  NEXT check: board_check.json has 'sigs' (non-empty strings once the board has picks) and cover.days grows; server log / run list shows a workflow_dispatch run a few minutes after each "NBA board ..." commit that changed picks (and NOT one every 3 minutes: if it loops, the robot's sigs do not match the timer's -> compare boardSigs on both sides); cover.rated / cover.final should be ~100% from Dec 22 (was 32 of 39 on Dec 20). Next run: T3 1-hour KXBTCD rungs, or T1 / T2 upkeep.
- Dec 22 (4th run): all alive (kalshi_flow 22:13 UTC, robot.json 22:06 UTC, lead lab 22:06 UTC leader OKX, sports robot 21:41 UTC OK: h2h + prob + tickets + board_check + combos for Dec 22 (3 games), learn 16:56 UTC OK, news 21:54 UTC, selftest PASS 234 before / 237 after). MG second check 395 fills, 221 of 150 windows, day 4 of 7, +2.3c (halves +6.1 / +0.1, t 0.98): still fading, touched nothing. Open PRs #2 / #6 / #7 old, left. Did T3 hour lab (v13.00, PR #80: shadow, no result yet). Next run: check data/lead_hour.json on 'live', then T1 / T2 upkeep (engine fresh days, price mix, book value) or T0 (other leagues).
- Dec 22 (5th run): all alive (kalshi_flow 02:13 UTC Dec 23, robot.json 02:01 UTC, sports robot 01:39 UTC OK: h2h + prob + tickets + board_check + combos + book_value for Dec 22 (3 games), learn 16:56 UTC OK, selftest PASS 237 before / 238 after). Hour lab on 'live': 4 of 150 hours, HG3 -4.4c (89 bets), HG5 +13c (27 bets, 4 hours = nothing yet), bid order -4.3c: touch nothing. Board follow-up: extra sports runs appear only after board commits (no loop). Open PRs #2 / #6 / #7 old, left. Did T2 picked-leg second try (v13.01, PR #81: not kept, search closed). Next run: T0 (other leagues: college basketball) or T1 upkeep (engine fresh days, price mix, book value V2 count); T2 next = NEXT 2 / 3 on prob_prices.
- Dec 23 (1st run): all alive (kalshi_flow 06:13 UTC, robot.json 06:11 UTC, sports robot 04:39 UTC OK: h2h + prob for Dec 22 (3 games; Dec 23 not started yet), news 05:36 UTC, selftest PASS 238 before / 243 after). Vision bridge still fails (OpenAI credits, Salim's call). Open PRs #2 / #6 / #7 old, left. Did T0 college basketball head-to-head (v13.02, PR #82). Next run: check cbb_h2h.json after a sports run, then T1 upkeep (engine fresh days, price mix, book value V2 count) or T2 NEXT 2 / 3 on prob_prices; not T0 again.
- Dec 23 (later run): all alive (kalshi_flow 18:14 UTC, robot.json 18:10 UTC, sports robot 17:44 UTC OK: h2h + nhl + cbb + prob for Dec 23, news 18:13 UTC, selftest PASS 255 before / 256 after). Did T9 past test with prices + short styles (v13.11, PR #90). Note: from this sandbox Node needs NODE_USE_ENV_PROXY=1 to reach Kalshi; a full first fetch took ~90 min here (cache is committed, so never needed again).
- Dec 23 (5th run, 22:13 UTC): all alive (kalshi_flow 22:13 UTC, robot.json 21:58 UTC, sports robot 21:48 UTC OK: h2h + nhl + cbb + prob for Dec 23 (15 games), watch 19:56 UTC, selftest PASS 256 before / 257 after). Open PRs #2 / #6 / #7 old, left. Did the open books bug from the team board: T9 demo books (v13.12, PR #91). Next run: check brkNow.demo.books gap, then NOT T9 again: T1 / T2 upkeep (engine fresh days, price mix, book value V2 count) or T6 Coinbase second signal (tested, own practice stream).
- Dec 23 (6th run, 02:14 UTC Dec 24): all alive (kalshi_flow 02:13 UTC, robot.json 02:08 UTC, sports robot 01:39 UTC OK: h2h + prob for Dec 23, news 01:50 UTC, selftest PASS 257 before / 258 after). Pairs record day 1 (Dec 22) ran hot in every band, singles the same night too: a high-scoring night, not a bug. Engine fresh record 12 days: model 195 / 231, board rule 177 / 231. Open PRs #2 / #6 / #7 old, left. Did the board's 30-order bar: BRK demo check (v13.13, PR #92). Next run: NOT demo / T9 again: T1 0b (layoff as a minutes effect, injury tag) or T2 NEXT 4, or T6 second Coinbase signal; Dec 24 has no NBA games, Dec 25 has 5: check h2h + prob + combos fill on Dec 25.
- Dec 24 (1st run, 06:14 UTC): all alive (kalshi_flow 06:13 UTC, robot.json 06:00 UTC, sports robot 02:55 UTC OK: h2h + prob for Dec 23 (15 games), news 05:16 UTC, selftest PASS 258 before / 259 after; Vision bridge still fails (OpenAI credits, Salim's call)). Demo: BRK check n 44, 26 won (59.1%, need 65.8%), result 'losing', 6 not-full orders all won; books gap +$2.11 (grew, still not explained: read fee_cost next T9 run); combo budget used up ($0.26 left, 2 of 29 won). Open PRs #2 / #6 / #7 old, left. Did T1 0b: back-from-time-out inputs (v13.14, PR #93), none passed. No NBA games Dec 24; Dec 25 has 5: check h2h + prob + combos fill. Next run: NOT T1 inputs again: T2 NEXT 4 (legs moving together), T6 second Coinbase signal, or T9 (a) more paper combo styles / demo books gap.
- Dec 24 (later run, 18:14 UTC): all alive (kalshi_flow 18:13 UTC, robot.json 18:00 UTC, sports robot 17:25 UTC OK: h2h + prob files for Dec 24 with 0 games (no NBA today), news 17:25 UTC, selftest PASS 264 before / 268 after). Ultron fixed the demo double orders (v13.18) since the last run. Open PRs #2 / #6 / #7 old, left. Did T1 0c: injury tag log (v13.19, PR #96). Next run: NOT T1 again: T9 demo NEXT WORK (2) adopt unknown fills + (3) real fill price / fee in demoFill, or T2 NEXT 4 (legs moving together), or T6 second Coinbase signal. Dec 25 has 5 NBA games: check h2h + prob + combos + injury log fill.
- Dec 24 (run 22:14 UTC): all alive (kalshi_flow 22:13 UTC, robot.json 21:59 UTC, sports robot 19:57 UTC OK: h2h + prob files for Dec 24 with 0 games (no NBA today), learn 16:37 UTC OK, news 21:28 UTC, selftest PASS 268 before / 269 after; Vision bridge still fails (OpenAI credits)). Open PRs #2 / #6 / #7 old, left. Did T9 demo NEXT WORK (2) + (3): books take Kalshi's own numbers (v13.20, PR #97). Next run: check the NEXT check above, then NOT T9 / demo again: T2 NEXT 4 (legs moving together) or T6 second Coinbase signal, or T0 / T1 upkeep on Dec 25 (5 NBA games: h2h + prob + combos + injury log must fill; first injury grades Dec 26).
- Dec 24 (run 02:14 UTC Dec 25): all alive (kalshi_flow 02:13 UTC, robot.json 02:06 UTC, sports robot 00:10 UTC OK: h2h + prob files for Dec 24 with 0 games, learn 16:37 UTC OK, news 01:44 UTC, selftest PASS 269 before / 269 after). Demo books next check OK (demo_audit fixed.n 85, differ 0, unknown 2, ownGap 0, books gap -1.84 = the 2 combo fills; adopt has 2 markets, the second (Dec 24 17:30 UTC, 3 YES, +$0.42) is AFTER the v13.18 fix: read that market's orders next T9 run). Open PRs #2 / #6 / #7 old, left. Did T8 last-minute formula in shadow (v13.21, PR #98).
- Dec 25 (1st run, 06:14 UTC): all alive (kalshi_flow 06:13 UTC, robot.json 06:00 UTC, sports robot 04:17 UTC OK: h2h + prob files for Dec 24 with 0 games (Dec 25 NBA day not started yet: 5 games, check h2h + prob + combos + injury log fill next run), news 05:59 UTC, selftest PASS 269 before / 271 after; Vision bridge still fails (OpenAI credits)). Open PRs #2 / #6 / #7 old, left. BROKEN + FIXED: 2 demo orders forgotten at server restarts since v13.18 -> saved at once now (v13.22, PR #99). Next run: NOT T9 / demo again: T2 NEXT 4 (legs moving together) or T6 second Coinbase signal; T0 / T1 upkeep for the Dec 25 games; 15-minute shadow count (v13.21) should be growing.
- Dec 25 (2nd run, 11:14 UTC): all alive (kalshi_flow 11:13 UTC, robot.json 11:07 UTC, sports robot 09:32 UTC OK: h2h + prob for Dec 25 (5 games), injury log + trial files 09:33 UTC, news 10:59 UTC, learn Dec 24 16:37 UTC OK, selftest PASS 272 before / 273 after). Open PRs #2 / #6 / #7 old, left. Did T2 NEXT 4 (legs moving together, v13.24, PR #100): not kept, legs barely linked. Next run: NOT T2 again: T6 second Coinbase signal, T3, or T1 NEXT; check test.together shows in prob_tickets.json and the 15-minute shadow count (v13.21) grows.
- Dec 25 (3rd run, 18:14 UTC): all alive (kalshi_flow 18:13 UTC, robot.json 18:09 UTC, sports robot 17:40 UTC OK: h2h + prob + tickets for Dec 25 (5 games), test.together present, 15-minute shadow count 558 rounds (b ahead at 2 and 5 min so far), lead lab MG 'confirming' +1.7c (389 windows), hour lab 64 hours, selftest PASS 273 before / 276 after). Open PRs #2 / #6 / #7 old, left. Did T2 / T7 waiting orders on Kalshi player lines (v13.25, PR #101): no edge, fills are the bad ones. Next run: NOT T2 / T7 again: T6 second Coinbase signal or T3 (MG follow stage verdict; if CONFIRMED the next step is demo orders with Salim's OK), T1 injury log first grades (Dec 26).
- Dec 25 (same session, Salim live ~21:20 UTC): he wants a PREDICTION on the 15-minute board, not Kalshi's number. Shipped OUR CALL box (v13.26, PR #102, see T8) + tested a candle-confluence model (adds nothing, not used). Server restarted on the merge at 21:27 UTC (minute 12), board.brk live at 21:30. Next run: T8 NEXT (a)-(b) first.
- Dec 25 (4th run, 22:14 UTC): all alive (kalshi_flow 22:13 UTC, robot.json 22:02 UTC, sports robot 21:51 UTC OK: h2h + prob for Dec 25 (5 games), selftest PASS 280 before / 284 after). Open PRs #2 / #6 / #7 old, left. Did T8 (mid-build, Salim's top ask): our call for every coin (v13.28, PR #104): past test says lean only (51.4%, grade A 53.6%, about break-even). Next run: check board.nx fills and grades; then NOT T8 unless broken: T1 injury log first grades (Dec 26) or T6 second Coinbase signal or T3 MG follow verdict; T8 commodities need a real live feed first (weekday).
- Dec 26 (1st run, 02:14 UTC): all alive (kalshi_flow 02:13 UTC, robot.json 02:02 UTC, sports robot 01:38 UTC OK: h2h + prob for Dec 25 (5 games), news 01:43 UTC, board.nx grading (BTC 9 of 14, ETH 7 of 14, SOL 8 of 14 so far), board.calls empty (markets shut, holiday), injury log days 0 (Dec 25 games not final yet), selftest PASS 287 before / 288 after; Vision bridge still fails (OpenAI credits)). Open PRs #2 / #6 / #7 old, left. T1 / T2 / T3 are all waiting on fresh days (trial last1 day 1 of 10, MG follow t 0.77, hour lab ~Dec 29), so did T8 NEXT (b): calls graded by kind (v13.30, PR #106): no kind passes; grade A at 40-59c is a lead. Next run: check brk_kinds.json moved with the News robot + nightly past part; injury log first graded day; then T1 NEXT 2 (early season / playoffs weak spot) or T6 second Coinbase signal, NOT T8 unless broken.
- Dec 26 (2nd run, 06:14 UTC): all alive (kalshi_flow 06:13 UTC, robot.json 06:02 UTC, sports robot 04:38 UTC OK: h2h + prob for Dec 25 (5 games), brk_kinds 05:55 UTC with the News robot, news 05:54 UTC, watch 04:53 UTC, injury log days 0 (late Dec 25 game not final at the last run), selftest PASS 288 before / 290 after; Vision bridge still fails (OpenAI credits)). Open PRs #2 / #6 / #7 old, left. FOUND: the engine's fresh-day record passed its Dec 11 bar (first with the Dec 22 games) and the app still said IN TEST -> did T1 test stages (v13.31, PR #107). Next run: check record.stage in prob.json + injury log first graded day; then T6 second Coinbase signal or T1 NEXT 2 (early season / playoffs), NOT T8 unless broken.
- Dec 26 (3rd run, 11:14 UTC): all alive (kalshi_flow 11:13 UTC, robot.json 11:00 UTC, sports robot 08:47 UTC OK: h2h + prob + tickets + pages for Dec 26, prob.json record.stage 'passed' (14 days, 85.2% vs 75.6%), injury log days 1, news 10:47 UTC, learn Dec 25 16:41 UTC OK, selftest PASS 290 before / 293 after; Vision bridge still fails (OpenAI credits)). Open PRs #2 / #6 / #7 old, left. Did T6 second Coinbase signal (deferred 8 runs): weekly coin strength (v13.33, PR #108): NO EDGE, fails all four checks. Next run: check xs_mom.json moved with the nightly learn run; then NOT T6 again: T1 NEXT 2 / 3 or T2 pages NEXT (price history per line), T0 upkeep for tonight's games; board check test 2 earliest ~Dec 30.
- Dec 26 (4th run, 18:14 UTC): alive (kalshi_flow 18:13 UTC, robot.json 18:07 UTC, sports robot 17:41 UTC OK: h2h + prob + tickets + pages + board_check + nhl for Dec 26 (8 games), prob record.stage 'passed' (14 days, 85.2% vs 75.6%), injury log days 1, xs_mom 16:11 UTC with the learn run (15:45 UTC OK), news 17:45 UTC, selftest PASS 293 before / 295 after; Vision bridge still fails (OpenAI credits)). Open PRs #2 / #6 / #7 old, left. BROKEN + FIXED: college head-to-head empty for Dec 27's games (v13.34, PR #109, see T0). Then did T2 pages NEXT: price today per line (v13.35, PR #110). Next run: check cbb_h2h.json shown = 4 and price_today.json moves; then NOT T2 pages again: T1 NEXT 2 (early season / playoffs weak spot) or T3 (MG follow verdict, hour lab ~Dec 29); board check test 2 earliest ~Dec 30.
- Dec 26 (Salim live in the 11:14 UTC session, ~21:25 UTC): he asked for up / down per coin all day, then sent screenshots: board said UP on 7 of 9 coins while all were far below target. Shipped v13.36 (PR #111): "This round" calls show AHEAD / LOSING now + red line + hit rate per grade (live15.js allBox, cache tag v=1336). Rule NOT turned around: in a run (3+ rounds same way, 7+ coins) the reverse call was right 57.7% after a big move (691), 54.0% medium (793). NEXT (T8): price-test that group (grade A during a market-wide run) with Kalshi's real ask in research/next_all/test.mjs, bar fixed first; chart confluences he asked for (trend, structure) called the next close 49-50% on 20,000 rounds: not added.
- Dec 26 (same live session, ~21:35 UTC): Salim wants a side + percentage for EVERY coin every round, never "no lean". Built + tested a next-round model (research/next_model/fit.mjs, 43,096 rounds walk-forward): 51.6% vs the board rule 51.5%, top band not calibrated -> NOT shipped. In chat always give UP or DOWN + the honest percentage. NEXT (T8): price-test "big move during a market-wide run" (57.7%) with Kalshi's real ask.
- Dec 26 (5th run, 22:14 UTC): all alive (kalshi_flow 22:13 UTC, robot.json 22:01 UTC, sports robot 21:41 UTC OK: h2h + prob + price_today for Dec 26, cbb_h2h for Dec 27, watch 21:27 UTC, news 21:46 UTC, selftest PASS 295 before / 298 after). Open PRs #2 / #6 / #7 old, left. Did T8 NEXT from Salim's live session: price test of the turn-back call in a market-wide run (v13.37, PR #112): NOT PROVEN (+2.0c pooled, fails thirds and per-round t); with the run -5.9c. Live paper record board.nx.runRec + run box on the board. Next run: check runRec on 'live'; then NOT T8 unless broken: T1 NEXT 2 (early season / playoffs weak spot) or T3 (MG follow verdict, hour lab ~Dec 29); board check test 2 earliest ~Dec 30.
- Dec 27 (1st run, 02:14 UTC): all alive (kalshi_flow 02:13 UTC, robot.json 02:02 UTC, sports robot 01:26 UTC OK: h2h + prob + price_today for Dec 26 (8 games), cbb_h2h for Dec 27 shown 4, watch 21:27 UTC, xs_mom 16:11 UTC, board.nx.runRec on 'live' (0 bets yet), selftest PASS 298 before / 303 after). Open PRs #2 / #6 / #7 old, left. Did T1 NEXT 2 (weak spot): third season of games passed the past test 6 of 6 and is on a new-days trial; playoff / season-start inputs not kept (v13.38, PR #113). Next run: check prob_third_trial.json fills before the first tip on Dec 27 and prob.json has 'third'; then NOT T1 again unless broken: T3 (MG follow verdict, hour lab ~Dec 29) or T0 upkeep; board check test 2 earliest ~Dec 30.
- Dec 27 (2nd run, 06:14 UTC): all alive (kalshi_flow 06:13 UTC, robot.json 06:08 UTC, sports robot 04:38 UTC OK: h2h + prob for Dec 26 (8 games; Dec 27 game day not started yet), prob.json has 'third', prob_third_trial open still empty (fills at the first pre-tip run today), news 05:58 UTC, learn Dec 26 OK, selftest PASS 303 before / 313 after). Lead lab MG +2.3c, t 1.97 at 789 windows (bar t 2: still testing, untouched); hour lab 98 hours. Open PRs #2 / #6 / #7 old, left. Did T0 "other leagues" + T1: NHL player chances in shadow (v13.39, PR #114), past test passed, new-days record starts with Dec 27's games. Next run: check ledger.open / first graded day (see T0); then T3 (MG verdict if t >= 2, hour lab ~Dec 29) or T2 (price research on prob_prices); board check test 2 earliest ~Dec 30.
- Dec 27 (3rd run, 11:14 UTC): alive (kalshi_flow 11:13 UTC, robot.json 11:02 UTC, news 11:11 UTC, h2h + prob + nhl_prob for Dec 27 (12 NBA / 7 NHL games), prob_third_trial open has Dec 27, nhl ledger open 7, Dec 26 graded (prob record 15 days), selftest PASS 318 before / 325 after). FOUND: no Sports robot run since 06:39 UTC: GitHub's timer ran it 98 min before the 3:17 AM New York slot and sportsDue's 'ran in the last 100 minutes' closed the whole slot (next run 14:17 UTC). FIXED in v13.41 (sports_timer.mjs slotInto / COVER_MIN 30: such a run closes the slot only when it started inside it or up to 30 min before; else the server waits and starts inside the slot). MG follow 459 windows, +1.2c, t 0.77 (confirming, untouched). Open PRs #2 / #6 / #7 old, left. Did T0 / T1 (NHL engine, mid-build): goalie saves model in shadow (PR #115). Next run: check a Sports run happened at 14:17 UTC and nhl_goalie.json moved; then T3 (hour lab verdict ~Dec 29, MG) or T2; NOT the NHL again unless broken; board check test 2 earliest ~Dec 30.
- Dec 27 (4th run, 18:14 UTC): all alive (kalshi_flow 18:13 UTC, robot.json 18:00 UTC, sports robot 14:17 / 15:25 / 15:46 / 17:25 / 17:47 UTC OK = the v13.41 timer fix works; h2h + prob + nhl_prob + nhl_goalie + price_today for Dec 27 (12 NBA / 7 NHL), cbb_h2h Dec 27, xs_mom 16:53 UTC, watch 13:13 UTC, news 18:04 UTC, selftest PASS 327 before / 328 after). NHL records still waiting (first graded day Dec 28). Open PRs #2 / #6 / #7 old, left. Did T6 / T3 second signal: funding-rate extremes on 10 coins, 2020-2026 -> NO EDGE (v13.42, PR #116, see T6 MORE TRADES). Next run: check funding_ext.json moved with the next learn run (~16 UTC Dec 28) and the NHL ledgers graded Dec 27 (record.days = 1); then T2 or T0 upkeep (NOT another crypto past test); T3 hour lab verdict ~Dec 29, MG at t >= 2; board check test 2 earliest ~Dec 30.
- Dec 27 (5th run, 22:14 UTC): all alive (kalshi_flow 22:13 UTC, robot.json 22:01 UTC, sports robot 21:39 UTC OK: h2h + prob + nhl_prob + nhl_goalie + price_today for Dec 27 (12 NBA games), prob record 15 days still 'passed' (84.5% vs 75.3%), selftest PASS 338 after). NHL records still waiting (first graded day Dec 28); funding_ext next learn run ~16 UTC Dec 28. Open PRs #2 / #6 / #7 old, left. Did T0 / T1 other leagues: NFL player chances in shadow (v13.43, PR #117), past test passed 6 of 6, new-days record starts with JAX @ DAL tonight. Next run: check nfl_prob.json moved with the next sports run and the NHL + NFL ledgers graded their first day; then T2 or T3 (hour lab verdict ~Dec 29, MG at t >= 2), NOT another league engine; board check test 2 earliest ~Dec 30.
- Dec 27 (6th run, 02:14 UTC Dec 28): alive (kalshi_flow 02:14 UTC, robot.json 02:05 UTC, sports robot 01:40 UTC OK: h2h + prob + tickets + pages + price_today for Dec 27 (12 games), nfl_prob 01:40 UTC, news 01:39 UTC, selftest PASS 338 before / 347 after). NHL + NFL records still waiting (first graded day Dec 28). MG follow 498 windows, +1.3c, t 0.85 (confirming, untouched); hour lab 118 of 150 hours, no edge so far. Open PRs #2 / #6 / #7 old, left. Did T4: robot check (v13.44, PR #118), which found the IPO list stale since Dec 17 and names Vision's 14 silent days. Next run: read data/health.json first (moved with a News run? rows right?), then FIX THE IPO LIST (see T4), then T2 / T3 (hour lab verdict ~Dec 29, MG at t >= 2); NOT another league engine; board check test 2 earliest ~Dec 30.
- Dec 28 (2nd run, 11:14 UTC): all alive (kalshi_flow 11:14 UTC, robot.json 11:03 UTC, sports robot 09:10 UTC OK: h2h + prob + nhl_prob + nhl_goalie for Dec 28 (4 NBA / 7 NHL games), news 10:44 UTC, health.json 1 of 7 (only Vision), selftest PASS 348 before / 351 after). NHL + NFL records graded their first day (NHL best 20: 19 hit vs counting 17; goalies 8 vs 5 of 10; NFL 16 vs 16). NBA test 1 still 'passed' (16 days, 85.5% vs 75.9%); last1 input trial behind after 4 days (t -5.15, left to its fixed checks). MG follow 912 fills, +1.65c, t 1.08 (confirming, weaker); hour lab 127 of 150 hours, HG3 -2.9c / HG5 +0.5c / HMG -2.0c (no edge so far, verdict ~Dec 29). Open PRs #2 / #6 / #7 old, left. Did T6 second signal: Coinbase premium tested, NO EDGE (v13.47, PR #120, merged 11:27 UTC = minute 12). Next run: check the nightly learn run made cb_premium.json again; then T2 / T3 (hour lab verdict; board check test 2 ~Dec 30) or T0 upkeep; not another "second signal" family unless a new free data source turns up.
- Dec 28 (3rd run, 18:14 UTC): alive (kalshi_flow 18:14 UTC, robot.json 18:08 UTC, sports robot 17:40 UTC OK: h2h + prob + nhl_prob + nhl_goalie + nfl_prob + tickets for Dec 28 (4 NBA games), news 17:59 UTC, health.json 17:59 UTC open = only Vision, selftest PASS 355 after). Learning robot: GitHub's timer had NOT started today's run by 18:22 UTC (it came 15:45-16:56 UTC on the 5 days before; cron says 09:23), so cb_premium / funding_ext / xs_mom still carry yesterday's or this morning's stamp; the server watchdog starts one 26 h after the last good run (16:21 UTC Dec 27 -> from 18:21 UTC, checks every 30 min): CHECK NEXT RUN that a learn run finished today and cb_premium.json ledger.days has 2026-12-29 after the next night. Hour lab 134 of 150 hours (HG3 -3.5c, HG5 -0.7c; verdict ~Dec 29). Open PRs #2 / #6 / #7 old, left. Did T2: sportsbook-counted picks test BP1 (v13.49, PR #121, see T2). Next run: learn-run check first; then T3 (hour lab verdict at 150 hours, MG) or T0 upkeep; board check test 2 earliest ~Dec 30; NOT T2 again unless broken.
- Dec 28 (4th run, 22:14 UTC): all alive (kalshi_flow 22:13 UTC, robot.json 21:59 UTC, sports robot 21:45 UTC OK: h2h + prob + nhl_prob for Dec 28, news 21:55 UTC, learn runs 18:32 + 20:09 UTC OK so cb_premium.json 20:35 UTC (ledger.days still empty: first day Dec 29), health open = only Vision (bridge still failing: Salim's OpenAI account), selftest PASS 359 before / 365 after). Hour lab 137 of 150 hours (-2.9c ask / -2.4c bid: no edge so far, verdict ~Dec 29). Open PRs #2 / #6 / #7 old, left. Did T0 + T2: NHL price check vs Kalshi (v13.50, PR #122, see T0). Next run: check nhl_price record.days = 1 and cb_premium ledger has 2026-12-29; then T3 (hour lab verdict at 150 hours) or the NFL price check (same shape; NFL games Thursday-Monday); board check test 2 ~Dec 30.
- Dec 28 (5th run, 02:14 UTC Dec 29): all alive (kalshi_flow 02:13 UTC, robot.json 02:05 UTC, sports robot 01:39 UTC OK: h2h + prob + nhl_prob + book_pick + nhl_price for Dec 28 (4 NBA games), news 02:11 UTC, health.json open = only Vision, selftest PASS 366 before / 367 after). nhl_price record.days still 0 and cb_premium ledger still empty (both first fill Dec 29: check next run). Hour lab 141 of 150 hours (HG3 -3.3c t -2.4, HG5 -1.0c, HMG -2.3c: verdict comes by itself ~11:00 UTC Dec 29). Open PRs #2 / #6 / #7 old, left. Did T8 + T3: price test of the commodity / currency / rate calls (v13.51, PR #123, see T8): no edge. Next run: read lead_hour.json verdict at 150 hours (report it; if nothing PROVEN the hour lab keeps counting, no new ids from this data); nhl_price days = 1; calls15_test.json re-made by the learn run; then the NFL price check (games Thursday) or T1 item 4 (ticket test on allRows).
- Dec 29 (1st run, 06:14 UTC): all alive (kalshi_flow 06:13 UTC, robot.json 06:02 UTC, sports robot 04:38 UTC OK: h2h + prob for Dec 28 (Dec 29 game day not started), news 05:42 UTC, health.json open = only Vision, selftest PASS 367 before / 377 after). board_check day 7 of 10 (237 picks), book_anchor slide 6 of 6 days 'testing', last1 trial day 4 (behind, t -5.2), prob stage 'passed' 16 days. Found: NFL tab empty since Monday night (ESPN still on week 16) -> fixed with the roll-over. Did T2 + T4: NFL price check (v13.52, PR #124, see T2). Open PRs #2 / #6 / #7 old, left. Next run: lead_hour.json verdict at 150 hours (~11:00 UTC; report it, no new ids from this data); nhl_price record.days = 1 and cb_premium ledger has Dec 29; nfl_price.json written by the robot (week.games >= 3); then T1 or T3 (not T2 again): e.g. T3 NEXT 5 (forward record per confluence for the Coinbase robot) or the T1 'role just changed' input with a fixed rule.
- Dec 29 (2nd run, 11:15 UTC): all alive (kalshi_flow 11:13 UTC, robot.json 11:11 UTC, sports robot 09:25 UTC OK: h2h + prob + nhl_prob + nfl_prob for Dec 29 (9 NBA games), news 11:02 UTC, health.json open = only Vision, selftest PASS 377 before / 379 after). Yesterday's checks: nhl_price record.days 1 (375 markets, Kalshi closer than the model 0.1905 vs 0.1961, V5 46 bets -7.1c: early), book_pick fresh.days 1, prob record 17 days (model 283 of 331 vs board 250), funding_ext ledger has Dec 28 (no trade yet). lead_hour.json VERDICT at 150 hours: HG3 1,257 bets -3.0c (t -2.22, dropped by itself), HG5 104 hours -0.9c, HMG 1,003 fills -1.7c, HMGx -1.2c -> the hourly leader gap has NO edge (no new ids from this data). Did T1: 'wo' input + trials side by side (v13.54, PR #125, see T1 2b). Open PRs #2 / #6 / #7 old, left. Next run: check trials.wo started; then T3 (NEXT 5: forward record per confluence for the Coinbase robot) or T0 upkeep; not T1 again unless the trial is stuck.
- Dec 29 (3rd run, 18:14 UTC): all alive (kalshi_flow 18:13 UTC, robot.json 18:06 UTC, sports robot 18:03 UTC OK: h2h for Dec 29, news 18:10 UTC, prob_trial has trials.wo (since Dec 29, open Dec 29 holds it), selftest PASS 379 before / 382 after). Open PRs #2 / #6 / #7 old, left. Did T3 NEXT 5: Crowd conditions scoreboard (v13.55, PR #126, see T3): 0 of 24 filters pass the past test, new trades counted from Dec 30. Next run: check crowd_conf.json after the nightly learn run; then T0 upkeep or T2 (not T3 again unless broken); trials.wo first graded day Dec 30.
- Dec 29 (4th run, 22:14 UTC): all alive (kalshi_flow 22:13 UTC, robot.json 22:12 UTC, sports robot 21:40 UTC OK: h2h + watch for Dec 29 (9 NBA games), selftest PASS 382 before / 385 after). Open PRs #2 #6 #7 are old v11 branches (left). Work: T0 with / without teammate note (PR #127).
- Dec 29 (5th run, 02:14 UTC Dec 30): all alive (kalshi_flow 02:13 UTC, robot.json 02:13 UTC, sports robot 01:51 UTC OK: h2h + prob + tickets + nhl_prob + price_today for Dec 29 (9 NBA games), health open = only Vision (bridge still failing: Salim's OpenAI account), crowd_conf 18:21 UTC, h2h_wo 22:17 UTC, selftest PASS 385 before / 386 after). Open PRs #2 / #6 / #7 old, left. Did T1 2c: role + schedule inputs (v13.57, PR #128): none passed. Next run: check prob_inputs.json rows mix / rc / g4 after the learn run and trials.wo first graded day (Dec 31); then NOT T1: T2 (model tickets all lose at Kalshi's ask in every gap bucket: -5% to -11%, 26,449 priced lines: next real step is the sportsbook side, book_value V2 count) or T0 'teammate BACK tonight' test (rule first) or T3.

- Dec 30 (1st run, 06:14 UTC): all alive (kalshi_flow 06:13 UTC, robot.json 06:02 UTC, sports robot 04:37 UTC OK: h2h + prob + tickets for Dec 29 (9 NBA games; Dec 30 game day not started), news 05:46 UTC, learn Dec 29 OK, nhl_price record.days 1, prob stage 'passed' 17 days (85.5% vs 75.5%), trials: last1 day 5 behind (t -6.4), wo day 0; selftest PASS 386 before / 387 after). health.json showed 2 open: Vision (old) + a FALSE one: 'Kalshi demo: busy (429)' under 'a key may have expired' -> fixed (health_lib skips 'busy'). Open PRs #2 / #6 / #7 old, left. Did T0: teammate BACK note (v13.58, PR #129, see T0): REAL, red note. Next run: check h2h_wo.json 'back' survives the nightly learn run + a back note on a real return night; then NOT T0: T2 sportsbook side (book_value V2 61 of 300 bets, slow: ~9 a day) or T3, or T1 only if a trial ended.
- Dec 30 (2nd run, 11:15 UTC): all alive (kalshi_flow 11:13 UTC, robot.json 11:01 UTC, sports robot 09:04 UTC OK: h2h + prob + tickets + kalshi_props + price_today for Dec 30, news 10:52 UTC, learn Dec 29 17:24 UTC OK (today's not due yet, so h2h_wo 'back' after a learn run is still unchecked), selftest PASS 387 before / 391 after). Open PRs #2 / #6 / #7 old, left. Did T3: spot-flow (order flow) test (v13.60, PR #130, see T3 item 6): NO EDGE, 0 of 12, nightly new-days count wired. Next run: check the learn run made spot_flow.json again with fresh.days 2 (GitHub -> Binance files unverified) and h2h_wo.json 'back' survived; then NOT T3: T2 (book_value V2 count, book_pick day 3) or T0 upkeep, T1 only if a trial ended (trials.wo first graded day Dec 31).
- Dec 30 (run at 18:15 UTC): all alive (kalshi_flow 18:13 UTC, robot.json 18:00 UTC, sports robot 17:46 UTC OK: h2h + prob + tickets + prices for Dec 30 (6 NBA games), news 17:57 UTC, learn OK, health.json 1 of 7 = Vision silent since Dec 13 (Salim's call)). Old PRs #2 / #6 / #7 (Dec 7-8) left alone. Work: T1 shot attempts (see 2d).
- Dec 30 (run at 22:14 UTC): all alive (kalshi_flow 22:13 UTC, robot.json 22:11 UTC, sports robot 21:51 UTC OK: h2h + prob + book_pick (fresh day 2) + nhl_price (2 days) for Dec 30 (6 NBA games), news 22:11 UTC, h2h_wo 'back' survived the learn run (verdict real), prob_inputs 17:27 UTC, tracker shots 491 of 491 games filled, selftest PASS 394 before / 395 after). Old PRs #2 / #6 / #7 left. Work: T2 player page 'Shots he took' card (v13.62, PR #132, see T2 NEXT 5). Next run: check player_pages.json has 'sh' after a sports run; then T3 or T0 upkeep (not T1 / T2 display again unless a trial ended: trials.wo first graded day Dec 31).
- Dec 30 (run at 02:14 UTC Dec 31): all alive (kalshi_flow 02:13 UTC, robot.json 01:59 UTC, sports robot 01:41 UTC OK: h2h + prob + player_pages ('sh' on 127 of 127) for Dec 30 (6 NBA games), news 01:51 UTC, health open = only Vision, spot_flow fresh.days 1 (second night due after today's learn run: still to check), lead lab MG +1.95c t 1.89 at 996 windows (testing; follow stage +1.2c, 2nd half -0.25c), selftest PASS 396 before / 397 after). Old PRs #2 / #6 / #7 left. Work: T0 college notes tested (v13.63, PR #133, see T0). Next run: check cbb_h2h.json 'measured' after a sports run + spot_flow fresh.days 2; then T3 (MG variants: past test first) or T1 if trials.wo graded its first day (Dec 31); not T0 again.
- Dec 31 (run at 06:14 UTC): all alive (kalshi_flow 06:13 UTC, robot.json 06:01 UTC, sports robot 04:18 UTC OK: h2h + prob for Dec 30 (Dec 31 game day not started), cbb_h2h Dec 31 with 'measured', news 06:07 UTC, health open = only Vision, spot_flow fresh.days 1 (Dec 30's night run is due ~17:00 UTC: still to check), trials.wo days 0 (first graded day comes with the next sports run), selftest PASS 399 before / 401 after). Old PRs #2 / #6 / #7 left. Work: T3 MG variants past test (0 of 4, replay not the live stream) + live Cancel check (v13.64, PR #134, see T3 item 7). Next run: check lead_lab.json on 'live' has 'cancel' + MG~C rows; then T1 if trials.wo graded a day, or T2 / T0 upkeep; not T3 again.
- Dec 31 (run at 11:14 UTC): all alive (kalshi_flow 11:13 UTC, robot.json 11:09 UTC, sports robot 09:09 UTC OK: h2h + prob + tickets + pages + cbb / nhl h2h for Dec 31 (9 NBA games), learn Dec 30 17:08 UTC OK, news 10:38 UTC, mg_var 07:08 UTC, watch 06:08 UTC; trials: last1 day 7 (behind, t -0.23), wo day 1 (ahead); board check (test 2) ENDED: not passed; book anchor slide 9 of 10 days; selftest 402 before / 406 after). Old PRs #2 / #6 / #7 left. FOUND: live model ~3 points too low vs Kalshi's price since Dec 25 (not a feed bug). Work: T1 price-gap study + level alarm (v13.66, PR #135).
- Dec 31 (run at 22:14 UTC): all alive (kalshi_flow 22:12 UTC, robot.json 22:02 UTC, sports robot 21:39 UTC OK: h2h + prob + price_moves for Dec 31 (9 NBA games), news 22:06 UTC, prob_level_test 18:22 UTC = learn ran, selftest PASS 409+ before / 412 after). Old PRs #2 / #6 / #7 left. Work: T1 Kalshi early list KL1 (v13.69, PR #137; list known in time, no gain forward). Next run: NOT T1 again (3 runs in a row now) unless a trial ended: T3, T2 or T0 upkeep; check kalshi_list.json days 18 after tonight's learn run.
- Dec 31 (run at 02:14 UTC Jan 1): all alive (kalshi_flow 02:13 UTC, robot.json 02:10 UTC, sports robot 01:53 UTC OK: h2h + prob for Dec 31 (9 NBA games), news 01:40 UTC, health open = only Vision (bridge failing: Salim's OpenAI account), lead_lab.json on 'live' has 'cancel' (day 1 of 7: -9.5c per order with the cancel vs -11.0c plain, 13 orders: early) + MG~C rows with cx, kalshi_list still 17 days (tonight's learn run not due), selftest PASS 412 before / 414 after). Old PRs #2 / #6 / #7 left. Work: T3 true gap check (v13.70, PR #138, see T3 item 8). The server's Node 20 had no WebSocket -> fixed in the same run (v13.71, PR #139), verified live 02:49 UTC (gap.feed ok, kind own). Next run: check lead_lab.json gap rows MG=T / MG=S on 'live' + gap.feed.opens, and kalshi_list.json days 18; then NOT T3: T2 (book_value V2 count, book_pick) or T0 upkeep, T1 only if a trial ended.
- Jan 1 (run at 06:14 UTC): alive (kalshi_flow 06:13 UTC, robot.json 06:02 UTC, sports robot 05:31 UTC OK: h2h for Jan 1 (6 NBA games), news 06:02 UTC, nfl_price record.days 1 (69 markets, Kalshi closer), lead_lab gap.feed ok / opens 1 / 57,783 msgs, no whole day yet, kalshi_list 17 days (learn not due), Vision bridge still failing (Salim's OpenAI account), selftest PASS 414 before / 416 after). Old PRs #2 / #6 / #7 left. FOUND + FIXED: ESPN's game injury list is cut at 5 per team -> out players read as healthy (v13.72, PR #140, see T4 top item); verified live 06:24 UTC. Next run: check injFull.league true + no "back tonight" note for a player who is Out; then T2 (book_value V2 count, book_pick) or T1 if a trial ended; not T4 unless something is broken.
- Jan 1 (run at 11:14 UTC): all alive (kalshi_flow 11:13 UTC, robot.json 11:00 UTC, sports robot 09:24 UTC OK: h2h + prob + tickets + pages + prices for Jan 1 (6 NBA games), injFull.league true (10 added), news 10:48 UTC, trials: last1 day 8 (t -0.12), wo day 2 (ahead), shot+vol day 0, older day 5 (behind); book_value V2 85 of 300 (+9.8%, t 0.87), book_pick day 4 of 10; selftest PASS 420 before / 422 after). Old PRs #2 / #6 / #7 left. Work: T4 + money rule: every test in one place (v13.74, PR #141, merged 11:26 UTC = minute 11). Next run: check tests.json moved with a News run (and the news 'Save' step pushed it); then T2 or T1 if a trial ended (last1 verdict at day 10), or T3 gap check after 2-3 whole days; not T4 unless broken.
- Jan 1 (run at 18:14 UTC): all alive (kalshi_flow 18:13 UTC, robot.json 18:06 UTC, sports robot 17:27 UTC OK: h2h + prob + pages + book files for Jan 1 (6 NBA games), tests.json 17:29 UTC (moves with the robots), health open = only Vision, learn running; trials: last1 day 8 of 10, no verdict yet; selftest PASS 424 before / 425 after). Old PRs #2 / #6 / #7 left. Work: T0 shot note, tested REAL 6 of 6 (v13.75, PR #142, see T0). Next run: check h2h.json players have 'shot' after a sports run + h2h_shot.json re-made by the learn run; then NOT T0: T2 (price test of the shot note on prob_prices, or book_value V2 / book_pick counts) or T1 if last1 ended, or T3 gap check after 2-3 whole days.
- Jan 1 (run at 22:14 UTC): all alive (kalshi_flow 22:13 UTC, robot.json 22:11 UTC, sports robot 21:38 UTC OK: h2h for Jan 1 (6 NBA games, players carry 'shot'), news 22:12 UTC, h2h_shot.json ran Jan 1 = learn ran; selftest PASS 428 before / 429 after). Old PRs #2 / #6 / #7 left. Work: T2 shot note at Kalshi's price, rule SP1, guide days show no edge (v13.76, PR #143, see T2 NEXT 7). Next run: check shot_price.json moved with a sports run and tests.json has HN / CY; then T3 (gap check after 2-3 whole days) or T1 if last1 ended; not T0 / T2 unless broken.
