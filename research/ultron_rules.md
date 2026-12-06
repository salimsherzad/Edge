# Ultron's Rulebook: top 15 (Dec 6)

Salim (Dec 6): "Read the books and strategies, make your own best rules, top 10-15, write them down and apply them in the app, the robot and the setup. Same for bets and sports."

Where the ideas came from: the 579-strategy library (research/strategy_library_test.mjs) already turned ~15 classic sources into testable rules:
ICT liquidity sweeps / fair value gaps / killzones, Raschke & Connors *Street Smarts* (Turtle Soup, 80-20), Connors & Alvarez *Short Term
Trading Strategies That Work* (RSI(2)), *Way of the Turtle* (Donchian breakouts), Crabel (opening range, NR4/NR7), Bollinger, Carter (TTM
squeeze), Elder *Trading for a Living* (Triple Screen), Appel (MACD), VWAP, Asian-range breakouts, CME gap fill, liquidation fades. Risk rules
come from Van Tharp (*Trade Your Way to Financial Freedom*: R-multiples, position sizing), Mark Douglas (*Trading in the Zone*: think in
samples, not single trades) and Jack Schwager (*Market Wizards*: cut losses, size small, survive).

**The honest lesson from the books:** of 579 book strategies tested on 6 months of real Bitcoin prices with real costs, only 2 passed, and
random fake strategies would pass ~9 by luck. Most famous setups lose after costs. So our rules are the few things that held up on OUR data,
plus risk rules that keep us alive while we test.

Status: **LIVE** = in the app and robot now. **TESTING** = running on paper as a forward test. **REJECTED** = tested, lost.

## Bitcoin (Coinbase)
1. **Trade from strong supply/demand zones, not in the middle.** Zone signal: 6-month test 439 trades, 75% won, +$47 a trade after $30 costs, profitable in all three periods. LIVE.
2. **One Zone trade at a time.** +$1,121 vs allowing overlaps over 6 months (Dec 6 test). LIVE.
3. **Don't trade INTO the next zone.** Rules signal check "Not into a zone": no long straight into supply, no short straight into demand. LIVE.
4. **Wait for the break and continuation, never guess the bounce** (Salim's rule 2, Raschke). Rules signal requires range break + momentum + 2-candle continuation. LIVE.
5. **Trend first.** Supertrend on 15m and 1h: trades WITH the 15-min trend earn more ($60 vs $43 a trade, better in all 3 periods, `research/ultron_rules_test.mjs`). But trades against it still make money (+$13,926 in 6 months), so we DON'T skip them. TESTING as a size rule (bigger with the trend).
6. **New York session is the best time.** Zone trades 8 AM-4 PM ET: 81% won, +$82 a trade (best in all 3 periods). London 3-8 AM ET is the weakest (+$14 a trade, lost in the first period). TESTING as a size rule (bigger in NY, smaller in London). Skipping any session loses money, so none are skipped.
7. **Risk 5% per practice trade, A grade full size, B grade half** (Van Tharp R-sizing). LIVE. Real money starts at 1-2%.
8. **Stops go one normal hourly move past the zone, not right behind it.** Stops right behind a zone got hunted more in tests. LIVE.
9. **Pause for big news.** No new trades from 30 min before to 60-90 min after CPI, Fed decisions and jobs reports (market brief `pauseUntil`). LIVE.
10. **Wild market = half size.** When the hourly move is 1.5x normal, halve size (app warning). LIVE in the app.
11. **Think in samples (Douglas).** No rule is judged on 1-5 trades. Go-live needs 20+ finished live trades over 5+ days, in profit, Zone win rate 60%+, drawdown under 20%. LIVE (go-live check).

## Kalshi (15-min Bitcoin)
12. **Pay 60-75c, enter in minutes 5-10, skip coin flips near 50c and anything above ~85c.** LIVE (Salim's rules, rules K11-K14).
13. **Every rule stream gets its own limits** (6 an hour, 25 a day, stop after +$40 / -$30), so one hot or cold stream can't silence the others. LIVE since Dec 6.

## Sports (NBA props)
14. **Line under the season average.** Lines under 60% of a player's season average hit 85%; above his average only 51% (17,497 graded targets). Safest picks stay at or under ~65%. LIVE (publish_board check).
15. **Minutes and teammates first.** No pick without steady minutes; when a star teammate returns, lower or skip the others' scoring lines; in a 10+ point spread keep star lines low (blowout benching). Avoid a stat that just ran hot 3 games in a row (54%); favor a bounce-back after a bad game on normal minutes (64%). LIVE.

## Rule 0: stop what loses (Salim, Dec 6) — LIVE
- Coinbase signals (Zone, Crowd, Rules): no new trades once the LIVE record is losing after 10+ trades, or down $100+ at any count.
- Kalshi rule streams: stop once losing after 8+ settled bets, or down $60+. (K1 stopped: 8 bets, -$31.92.)
- Strategy lab streams: retired once losing after 15+ live trades, or down $100+. (Stopped: 1-min scalp 48 trades -$90; 5-min zone 22 trades -$56.)
- A stopped strategy comes back only if the daily upgrade re-tests it on fresh data and it wins. Winners keep running: Crowd +$111, Kalshi K4 +$53, K5 +$52, K6 +$10.
- Sports: Safest/Safe/Elevated tiers already self-tighten when they miss (results.json); ticket types with 10+ finished tickets and no profit get dropped.

## Rejected (don't bring back without new evidence)
- Skip Zone trades against the 15-min trend: loses $13,926 over 6 months (Dec 6).
- Skip weekend Zone trades: loses $579 (Dec 6). One open trade per direction: weaker than one at a time.
- 577 of 579 book strategies (see `data/strategy_library.json`). Fading traps, graded 5-min scalps, limit entries on the Crowd signal.
- Big 17-25 leg parlays: 0 wins. Safest 6-8 and Elevated 10-15 leg tickets now tracked instead (`data/sports/my_tickets.json`).

## Next tests (queued for the 4:43 AM upgrade)
- Rule 5 as sizing: full risk WITH the 15m trend, 60% risk against it. Must beat flat sizing on % return in all three periods.
- Rule 6 as sizing: 1.25x in NY, 0.75x in London. Same bar.
- Rules signal: when an opposite A-grade signal fires while a rules trade is open, close it and flip (today 4 signals were skipped while one long was open).
