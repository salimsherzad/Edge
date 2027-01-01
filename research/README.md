# Edge Desk research: reproduce the tests

Everything Ultron reports on the Team board can be re-run from here. Node 20+, no keys needed.

## 1-hour lab: skip a breakout right under near supply? `lab1h_supply_veto.mjs` (Jan 1 2027, v13.73) — REJECTED; nothing changed
`node research/lab1h_supply_veto.mjs` (~50 s, fetches Coinbase BTC-USD 15m + 1h from 2024-07-01) -> research/lab1h_supply_veto_results.json
Idea: Dec 31 market watch (three 1h lab longs bought just under the held 51,000-51,250 supply, all stopped). Rules fixed before the run: lab rules1h + bos1h
copied from scripts/lab.mjs; strict fill = next 1h open, stop first, $30/BTC; V1 = engine keyZones nearest supply within 0.5 x 1h ATR above a long (demand below a
short); V2 = V1 + last 3 closed 1h highs falling (lows rising). Bar: better overall, 2 of 3 thirds, no third worse by $50+, beats random skips in 95% of 2,000.
Result (2024-07-01 -> 2027-01-01, 21,938 1h candles): rules1h 521 trades +$13.4 a trade (thirds -104 / +116 / +38); V1 skips 118 that made +$40 a trade ->
kept +$5.6 (1 of 3 thirds, worst -$67, beats random 37%). V2 never fires on rules1h (a 20-hour breakout cannot have falling highs). bos1h 1,249 trades -$8.4;
V1 skips 540 that made +$14.6 -> -$25.8 (beats random 27%); V2 skips 8. FAILED: trades under near supply did BETTER, not worse.

## Player model: Kalshi's early list `nba_prob/kalshi_list.mjs` (Dec 31, v13.69) — counting + forward check; no gain so far; nothing changed
`node research/nba_prob/kalshi_list.mjs` (~15 s first run, nightly in learn.yml; counted days are kept in the file) -> data/sports/kalshi_list.json (rules in scripts/kalshi_list_lib.mjs, id KL1, fixed before the first run)
Question (from UL1 below / Ultron Dec 31): is Kalshi's player list known early enough to be a model input, and does the EARLY list still split the players?
Data: data/sports/price_moves/DATE.json.gz (first time each line was seen, in hours before the player's tip-off; Dec 13-30 2026, 17 days) + the walk-forward model.
Early = first seen 3+ h before his tip-off; late = listed later; never = not listed. Usual minutes = average of his last 10 games.
Timing: 91.9% of listed players are there 3+ h before (86.6% 6+ h; worst day 86.9%); 96.7% of early-listed players then played.
Said - hit (plus = model too high), early vs not-early (late + never) vs never: 0-15 min -6.2 / +1.1 / +1.2; 15-22 -3.0 / +3.4 / +5.3; 22-28 +0.1 / +2.2 / +10.3;
28+ -0.3 / +4.9 / +16.9 (213 lines). Late-listed players look like listed ones (-2.9 / -3.5), so the 3-hour list is weaker than the tip-off list.
Halves (not-early diff by bucket): +0.2 / +4.7 / +3.7 / +3.8 then +1.8 / +2.2 / +0.9 / +5.7. Never listed overall: said 39.0%, hit 34.8% (8,765 lines).
Forward check (chance x hit / said of not-early players in the bucket on EARLIER days; 5 days + 300 lines; 0.60-1.10): 12 days, 8,283 lines, miss 0.19363 -> 0.19407,
better on 5 of 12 days, t 0.12, halves worse / better. NO GAIN. 'upper' (added after the first run: never-listed only, not knowable 3 h before): 0.19635 -> 0.19572,
6 of 12, t 0.43. Stage 'testing' until 10 days from Dec 31 on; a pass only means "worth a model-input trial". Do NOT move the 3 hours or the buckets.

## Player model: "recent league level" correction + listed-or-not count `nba_prob/level_test.mjs` (Dec 31, v13.68) — 0 of 3 versions passed; nothing changed
`node research/nba_prob/level_test.mjs` (~100 s, nightly in learn.yml) -> data/sports/prob_level_test.json (rules in scripts/prob_level_lib.mjs, id LV1, fixed before the first run)
Idea (level-alarm work list, item c): multiply tonight's expected number by (what all players got) / (what the walk-forward model forecast) over the 7 or 14
calendar days before (300+ player-games, capped 0.90-1.10). Versions L7, L14, L7h (half of the gap). Same walk and rule as inputs_test.mjs (Dec 1 2025 -> now,
refit every 7 test days, 6 periods, both errors lower in every period, best 20% of board legs not worse by 0.5 pt).
Result (237 days, 602,831 lines, base 0.17022): L7 0.17028 (1 of 6), L14 0.17026 (2 of 6), L7h 0.17018 (4 of 6). NONE PASSED. Day level vs the 7 days before
(PRA, 172 days): slope 0.64, correlation 0.39; after a low week the next day got 0.978 of forecast, after a high week 1.008, in between 1.010. On Dec 25-30 the
prior-week level was 0.993-1.008, so no version would have moved the forecast (said 46.3% -> 46.3%, hit 47.6%).
Listed or not (item b; 17 price days, model lines split by Kalshi's list): listed line said 48.9% / hit 49.9%; listed player, other line 51.0 / 51.6; player NOT
listed 40.0 / 36.0 (model too high on 16 of 17 days). Said - hit before Dec 25 vs Dec 25-30: A -0.002 -> -0.027, B +0.001 -> -0.021, C +0.046 -> +0.028: the
~2-point shift is in all three groups, so it is not Kalshi choosing lines. Do NOT add versions (W, S, cap) to make one pass.

## Player model vs Kalshi's price: where is the gap? `scripts/prob_gap.mjs` + `nba_prob/level_probe.mjs` (Dec 31, v13.66) — counting only; ALARM: model ~3 points too low since Dec 25
`node scripts/prob_gap.mjs` (0.4 s, every sports run) -> data/sports/prob_gap.json | `node research/nba_prob/level_probe.mjs` (~90 s, by hand, writes nothing)
Data: every graded Kalshi NBA player line (data/sports/prob_prices/DATE.json.gz: model chance, ask, bid, result; Dec 13-30 2026, 17 days, 29,823 lines,
1,705 player-nights) + tracker box scores (what was known about each player = games before that day only).
Rules fixed before the first run (scripts/prob_gap_lib.mjs, id G1): gap = model miss - price miss per line; 9 group families (stat, price band, starter / bench,
usual minutes, teammates out old / fresh, back from a missed game, second night, model above / below the price, and after the game minutes played vs usual);
a group is marked FOUND at t 3+ / LIKELY at t 2+ per player-night AND the same direction in both halves of the days. ~30 groups: 1-2 LIKELY by luck are normal.
Result: price 0.1594, model 0.1648, gap 0.0054 (t 6.67, halves 0.0051 / 0.0057). Before-the-game player groups: NO difference (starter 0.0055 vs bench 0.0052;
teammates fresh-out t 1.09; back t -0.42; second night t -0.88; minutes groups |t| < 0.5); PRA lines likely (16% of lines, 29% of the gap, t 2.59).
After the game: nights with 125%+ of usual minutes = 9% of lines, 35% of the gap (t 4.82, both halves); under 75% minutes: nothing (t -0.27).
LEVEL (added after the first run, an alarm not a test): model avg - price avg on the same lines: Dec 13-21 -0.002, Dec 22-23 -0.016, Dec 25-30 -0.034
(each of 6 days -0.029 .. -0.042); hit rate Dec 25-30 0.419 vs price 0.424 vs model 0.390. Engine's own ledger (all players): said - hit negative on all 6 days (avg -0.021).
level_probe: the model re-fitted with the TRUE line-ups agrees with the live one on every day (0.004-0.011 apart, same miss), so no broken feed and "who sat" is not what the
price knows; 'teammates out' part averaged +0.01..+0.04 until Dec 23 and -0.018 / -0.030 / -0.038 on Dec 25 / 28 / 29 (teammates back), players did their level anyway.
Ruled out: league scoring (220.9 points a game Dec 25-30 vs 224 before; book totals flat), return to season average (season avg below last-10), a holiday effect
(same window last season: said - hit +0.004). Cause of the rest NOT found. Nothing in the model was changed.

## Kalshi 15-min: can the one live lead (order waiting at the bid with the leader gap) be run better? `mg_var/test.mjs` (Dec 31, v13.64) — no version passed; the replay did not rebuild the live stream; the cancel version is now counted live
`PAST=1 node research/mg_var/fetch.mjs; PAST=1 LIVE=<copy of data/lead_lab.json from the 'live' branch> node research/mg_var/test.mjs` (past block, written once and frozen; about 40 minutes of downloads)
-> data/mg_var.json (rules in scripts/mg_var_lib.mjs, all fixed before the first result). Not in the nightly job (the data takes about 8 minutes a day).
Data: OKX BTC-USDT 1-second candles (public history, the live lab's leader) + the last Coinbase BTC-USD trade of every second (public market-trades list, about
1,700 pages a day) + every public Kalshi trade from 3 s before to 61 s after each gap moment, every KXBTC15M window of Dec 19-30 2026 (1,144 windows; the days
after the live stream MG was picked). Gap = leader / Coinbase minus the middle value of the 60 s before, 3/10000 or more, at most one order a minute, 2:00 in to 2:00 left.
Order at the bid (lowest sale of the last 3 s) behind 7,000 contracts, strict fill (scripts/rest_lab.mjs), held to the close, no fee; the other side = control.
Bar fixed first: 300+ fills in 150+ windows, +1.0c, all 3 four-day blocks above zero, ahead of the control, t >= 2 by window.
First and only run, 666 gap moments: **0 of 4 pass.** MG (live rule, 60 s) 323 orders, 252 fills, -3.0c a fill (other side +0.9c, blocks -1.7 / -5.6 / -2.9, t -1.1);
L20 (20 s) 213 fills -3.9c, vs MG per order -0.2c (t -0.22); C3 (cancel when the leader moved 3/10000 against, 1 s to cancel) 211 fills -1.8c, vs MG per order
+1.2c (t 1.47); G5 (gaps of 5/10000+) 42 fills +2.1c (blocks +1.7 / -3.0 / +9.6, t 0.28).
**The replay is not the live stream:** on the same 12 days the live lab left 1,242 MG orders (1,142 fills, +1.5c a fill; MGx -2.6c). Measured Dec 31 (40 reads, one a
second): the Coinbase ticker the live lab reads is served from a web cache (every read a cache HIT) and its last trade was 1.25 s old at the median (max 2.3 s); OKX 0.8 s.
So part of the live "gap" is OKX's own move of the last second that the cached Coinbase read has not shown yet; true same-second gaps of 3/10000 are rarer (666 moments, 323 with a usable bid on the trade tape).
Consequence: the forward test runs where the book and the queue are real. scripts/rest_lab.mjs CANCEL CHECK: at every live leader-gap moment the lead lab keeps one
more paper copy (MG~C / MGx~C), cancelled when the leader has moved 3/10000 against it (1 s to land), compared with the on-time copy MG+0 on whole days.
Rule fixed before the first order: 7+ whole days, 300+ fills each, more per order left than the plain order overall and on 70%+ of the days = HELPS. Measurement only.
Limits: bid read from trades, not from the book (fills 78% here vs 92% live); 12 days; few orders. Do NOT change VARS / BAR / QUEUE / PAST_DAYS / CXL* (a new number = a new id).

## Kalshi 15-min: does the price already know who is buying harder? `spot_flow/test.mjs` (Dec 30, v13.60) — no edge, new days counted every night
`PAST=1 DIR=research/kalshi_lead/data node research/spot_flow/test.mjs` (past block, written once and frozen) · nightly: `node research/spot_flow/fetch.mjs; node research/spot_flow/test.mjs`
-> data/spot_flow.json + data/spot_flow_ledger.json (learn.yml; rules in scripts/spot_flow_lib.mjs). The "order flow" confluence on the T3 list, never tested before.
Data: Binance BTCUSDT 1-second candles (volume and taker-buy volume per second, public files) + every public Kalshi trade of the sampled KXBTC15M windows
(past data: `sh research/kalshi_lead/fetch_binance.sh 2026-12-12 17` and research/kalshi_lead/fetch_ticks.mjs with the window list from pickWindows).
Signal F<W>-<TH>: buyers who paid the ask minus sellers who hit the bid over the last W seconds is TH% or more of the volume one way, in a stretch at least as busy as
the 15 minutes before; 2:00 in to 1:00 left, once a minute per signal per window; the six pairs were picked from how often they fire on Dec 17 (outside the test).
Bets: T = pay for the heavier side (highest price a real taker paid 1-5 s later, taker fee); M = an order at the bid on that side for 60 s behind 7,000 contracts,
strict fill (scripts/rest_lab.mjs), no fee; the other side at the same moment is the control; 10-90c only. Bar fixed before the first run: 300+ bets in 150+ windows,
+1.0c a bet, all 3 blocks above zero, ahead of the control, t >= 2 counting each window once.
Past test, Dec 13-16 / 19-22 / 25-28 2026, every 4th window (the quarter-hour rotates by day), 288 windows, first and only run: **0 of 12 pass.**
Paying the ask: F10-50 -4.3c (1,507 bets, t -3.5), F10-70 -3.3c, F30-50 -2.7c, F30-70 -2.8c, F60-40 -3.0c, F60-60 -3.5c; negative in all 3 blocks for all six;
the other side lost about the same (-1.4c to -3.1c), so the side carries no information beyond the cost of getting in.
Waiting at the bid: F10-50 -2.1c (1,047 fills), F10-70 -1.3c, F30-50 -0.8c, F30-70 +0.6c (446 fills, t 0.26, blocks -4.5 / +3.6 / +1.1), F60-40 +0.7c (533, t 0.36,
blocks -2.1 / +1.3 / +2.6), F60-60 -0.7c; fills 81-85% of orders. Nothing near the bar.
Detail (not a rule): heavy flow while the price had NOT moved did not help either (F10-50 quiet -8.1c, 418 bets).
Limits: flow read on Binance (the live lab's leader is OKX); taker prices are what others paid, not our fills; 12 days; ~24 windows a day on new days.
A row that failed here stays dropped whatever new days say; the nightly count is the record that this stays true.

## US buyers vs the rest of the world (Coinbase premium) `cb_premium/test.mjs` (Dec 28, v13.47) — no edge, paper count on new days only
`node research/cb_premium/fetch.mjs; node research/cb_premium/test.mjs` -> data/cb_premium.json (nightly in learn.yml; rules in scripts/cb_premium_lib.mjs).
Search for a second trading signal, a family not tested before: WHO is buying, read from two spot prices (the "Coinbase premium" traders follow).
Premium of an hour = Coinbase BTC-USD close / (Binance BTCUSDT close x Coinbase USDT-USD close) - 1. Free hourly candles from Jul 1 2021 (48,155 hours, 7-12 missing per source).
Rules fixed before the first run: every day 00:00 UTC, average premium of the 24 hours before vs the same on the 90 days before; higher than on 80% of them = UP for
one day, lower than on 80% = DOWN; entry / exit = Coinbase price at 00:00 UTC; cost $30 per Bitcoin; pass = profit in all 3 thirds + last 365 days + t >= 2 + ahead of
95% of random days (same number of UP and DOWN bets). Sep 21 2021 - Dec 28 2026, percent of one trade's money added up, after cost:
rule (verdict) 771 trades -34.7% (before cost +17.3%), won 46%, t -0.46, thirds -64.1 / -15.0 / +44.4, last year +29.1, random 59% -> FAIL (thirds, t, random).
10% extremes: 408 trades -11.9% (t -0.21, random 62%). Sign only (UP when Coinbase is higher): 2,004 trades +50.7% (t 0.41, thirds -32.1 / +60.0 / +22.7, random 91%).
Every 4 hours, held 4 hours: 4,863 trades -200.7% after cost, +129.5% before cost (about 0.03% a trade against a 0.06% cost), random 94.9%: the only version with
something before cost, and far too small to pay for a trade. By year (rule): 2021 -27.6, 2022 -40.6, 2023 -5.9, 2024 +14.6, 2025 -5.7, 2026 +30.6.
The opposite bets lose too (-69.4%): the gap says nothing either way at a one-day horizon. 2024 + 2026 up = seen after the fact, NOT a rule.
The file keeps a forward count of the fixed rule on days from Dec 29 2026 (ledger: a day is looked at once, never rewritten) and shows the gap right now.
Limits: one coin, hourly closes (a late print on one exchange looks like a gap), USDT turned into dollars with Coinbase's own USDT price.

## College head-to-head notes test `cbb_h2h/notes_test.mjs` (Dec 30, v13.63) — display only; runs inside the sports robot every run
`node research/cbb_h2h/notes_test.mjs` prints the table (2 s, writes nothing). Rule + conditions: scripts/cbb_notes_lib.mjs (the card in scripts/cbb_h2h.mjs
calls the same flag functions; result in data/sports/cbb_h2h.json 'measured'). Subject = a player who would have had a card (team 5+ earlier games on
file that season, played in one of its last 3, top 7 by minutes, 5+ own games); result = points / minutes vs his own last-10 average, set against players
on days without the note; 4 date periods; 300 random draws (fixed seed). REAL = 4 of 4 periods, 2%+, beyond 95%; LIKELY = 3 of 4, 2%+, beyond 90%.
First run (2,736 games, 16,560 player-games, 2026-03-13 -> 2026-12-29; points / minutes):
softDef +10.0% REAL / +0.4% no · toughDef -8.9% REAL / +3.1% REAL · bigDog -13.9% REAL / -2.2% REAL · bigFav +6.2% REAL / -5.5% REAL ·
missed -9.8% REAL / -9.1% REAL · minUp +3.2% LIKELY / +7.1% REAL · minDown -3.6% LIKELY / -7.1% REAL · mateOut +3.8% LIKELY / +3.4% REAL ·
startNow +3.3% no (2 of 4) / +7.1% REAL · benchNow -2.0% no / -7.0% REAL · b2b -0.7% no · rest8 +0.5% no · back: too few (165) ·
home +9.6% REAL / -4.0% REAL (not a card note; confounded: Nov-Dec home games are mostly vs much weaker visitors).
Limits: only players who played can be counted; small schools have gaps in the files; opponent points allowed not schedule-adjusted; favorite /
soft-defense / home overlap (weak opponent). Do NOT change NP / MINN / DRAWS / TEAMMIN / OWNMIN / MIN_PCT or the flag cut-offs after seeing results.

## NHL player chances `nhl_prob/test.mjs` (Dec 27, v13.39) — passed the past test, runs in shadow, new-days record started
`node research/nhl_prob/test.mjs` -> data/sports/nhl_prob_test.json + nhl_prob/results.json (6 s; nightly in learn.yml). Model: scripts/nhl_prob_lib.mjs
(one Poisson model per stat: shots on goal, points, goals, assists; inputs known before the game: last 40 / 10 / 5 games, ice time and power-play
trend, defenseman, opponent's shots / goals allowed so far, home, back-to-backs, money line, total, a 10+ day break; then a 2-number straightening per target).
Walk-forward: 4,800 ESPN games Oct 2023 - Dec 26 2026; the 295 game days of 2025-26 and 2026-27 in 6 blocks, the model learns only from games before
each block; every skater with 10+ earlier games; targets 2+ / 3+ / 4+ shots, 1+ point, 1+ goal, 1+ assist; 421,176 chances.
Rule fixed before the first run: (1) error below the last-10 count AND the last-40 count in 6 of 6 blocks, (2) best 20 a day above the counting
rule's best 20 in 5+ blocks and overall, (3) every 10-point band with 500+ legs within 3 points. Result (first run, nothing tuned after): PASSED.
Error 0.15692 vs 0.16978 (last 10) / 0.15914 (last 40), 6 of 6. Best 20 a day 75.6% vs 69.8% (5,900 picks each; blocks 78.1 / 77.0 / 78.0 / 69.0 /
73.2 / 78.6 vs 71.6 / 71.6 / 70.7 / 64.6 / 67.1 / 73.6; days better 194, worse 54). Said -> happened: 5 -> 6, 15 -> 15, 25 -> 25, 35 -> 34, 45 -> 45,
55 -> 55, 65 -> 65, 74 -> 73, 84 -> 83 (2,117), 92 -> 88 (145 only). The best picks are 79% "2+ shots" and 17% "1+ point" legs.
Limits: HIT RATE ONLY, no price (a 76% leg is worth nothing at a 80% price); only players who played are scored (a scratch voids a prop);
line-mates and confirmed lines are not in the data; goalies not modeled. Live: scripts/nhl_prob.mjs (sports robot) saves the last look before each
game and grades it next to the counting rule; bar for new days fixed Dec 27: 10 game days, 150 best picks, +3 points and lower error.

## Next-round model for the nine coins `next_model/fit.mjs` (Dec 26, Salim live: "find a way to predict") — no better than the rule on the board, not shipped
`node research/next_model/fit.mjs` -> next_model/results.json. Logistic model, chance of UP for the next 15-minute round: own move, market move, Bitcoin move
(normal-size units), RSI, rounds in a row, interactions. Coinbase 15-min candles, 9 coins, 62 days, 52,383 rounds; walk-forward in 6 blocks (weights from
earlier days only), 43,096 rounds scored. Right 51.6% (by block 53.6 / 52.6 / 51.3 / 50.4 / 49.4: fading), the plain "call the reverse" rule 51.5%.
By how sure it was: said 51% -> 50.6%; 53% -> 52.4%; 55% -> 52.8%; 57% -> 55.1% (1,705 calls; blocks 45.9 to 61.0); 60% -> 52.0% (812; last block 35.7).
So it is not calibrated at the top and not better than the board rule. Hit rate only, no price. Same day, one-off checks (not saved as scripts):
trend / structure / last direction each 49-50% on 20,000 rounds; "call the reverse" after a big move in a market-wide run 57.7% (691), halves 58.9 / 56.5.

## Strong coins vs weak coins `xs_momentum/test.mjs` (Dec 26, v13.33) — no edge, paper count on new weeks only
`node research/xs_momentum/fetch.mjs && node research/xs_momentum/test.mjs` -> data/xs_mom.json (nightly in learn.yml; rules in scripts/xs_mom_lib.mjs).
Search for a second trading signal in a family not tested before (coins against each other, not Bitcoin's own chart). Source: Liu, Tsyvinski & Wu,
"Common Risk Factors in Cryptocurrency" (NBER w25882; sample 2014-2018): strongest fifth minus weakest fifth by the last 1-4 weeks, weekly, best at 3 weeks
(4.1% a week before costs), only among large coins. Rules fixed before the first run: the 10 large Coinbase coins already on file (BTC ETH SOL LTC BCH
LINK XRP DOGE ADA AVAX), Monday 00:00 UTC, 6+ coins, long the strongest fifth / short the weakest fifth, equal money, one week, cost 0.10% of everything
traded; verdict = the 3-week version; pass = profit in all 3 thirds + in the last 104 weeks + t >= 2 + ahead of 95% of random picks.
Jul 29 2019 - Dec 21 2026, 386 weeks (all after the paper's sample), percent of the weekly stake added up, after cost:
3 weeks (verdict) +118.3%, t 0.92, thirds +95.3 / +24.4 / -1.3, last 104 weeks -32.0%, random 93.6% -> FAIL on all four checks.
1 week +207.2% (t 1.88, thirds +175.9 / +57.5 / -26.1, last 104 -46.5%, random 99.7%); 2 weeks +22.1% (t 0.19); 4 weeks +96.4% (t 0.80, last 104 -90.2%).
3-week rule by year: 2019 -8.4, 2020 +68.8, 2021 +36.5, 2022 +5.9, 2023 +30.5, 2024 +6.5, 2025 +19.3, 2026 -40.9. Holding all coins: +339%, worst fall 126.5%.
So the effect was there until about 2023 and is gone / reversed since (every version loses 41-62% in 2026). "Buy the weak, sell the strong" is NOT a rule:
it shows in one year only and was seen after the fact. The file keeps a forward count of the fixed 3-week rule on weeks starting Dec 28 2026 or later.
Limits: today's large coins only (dead coins missing, flatters the past), equal weights, no funding, shorting needs a futures contract per coin.
Data fix found on the way: `fetch_daily.mjs` skips one day at every 300-day page edge and stops a coin's history at the first failed request
(XRP came back with 1,259 days instead of 2,858). `xs_momentum/fetch.mjs` overlaps the pages, retries, never drops saved days; research/daily_crypto.json
now has no holes (XRP: 3 real ones). The Dec 21 slow-trend test read the file with holes (a hole on one day shifts its daily returns slightly; not re-run).

## Candle-confluence call for the 15-minute close `kalshi15_own/call_test.mjs` (Dec 25, v13.26) — adds nothing, not on the board
`node research/kalshi15_own/call_test.mjs` -> kalshi15_own/call_test_results.json (model: kalshi15_own/call_lib.mjs). Salim: "predict the close from all the
confluences, not where the market is". Logistic model on the coin's own 1-minute candles: position vs target (the old read), momentum 1 / 3 / 5 / 15 min,
hour and 4-hour trend, the last two rounds' results, signed volume burst, place in the hour's range. No Kalshi price inside. Rules fixed first:
6,421 Bitcoin rounds Sep 28 - Dec 4 in 6 parts, part 1 teaches, parts 2-6 are called with weights from earlier parts only (5,353 rounds scored),
one fit per minutes-left; replaces the old read only if lower squared miss in 4 of 5 parts at 14, 10 and 5 min; money test = our call 5+ points
above ask + fee -> paper bet, pass = 200+ bets, +1.0c, 4 of 5 parts, t >= 2, ahead of the other side.
Squared miss call / old read / Kalshi middle: 14 min 0.2344 / 0.2344 / 0.2330; 10 min 0.1940 / 0.1941 / 0.1924; 5 min 0.1330 / 0.1319 / 0.1291;
3 min 0.0991 / 0.0979 / 0.0937. Ahead of the old read in 2 / 3 / 2 / 1 / 0 / 2 of 5 parts (14 / 12 / 10 / 7 / 5 / 3 min); ahead of Kalshi 0-2 of 5.
Rounds where the call and Kalshi lean to different sides: call right 49.7 / 46.3 / 46.3 / 43.8 / 40.3 / 39.1%. Money test, cents a contract:
-0.5 / -2.4 / -2.2 / -1.3 / -3.7 / -0.6 (396-912 bets each), none passes. Fitted weights besides position are all near zero (largest 0.17).
So candle momentum / trend / last-round confluences do not predict the close beyond "where the price is now", and the price already has that.
What IS on the board as "our call" is the robot's BRK rule (zones + pressure + candles + trend), with its live record (scripts/brk_call.mjs).

## Waiting orders on Kalshi player lines `kalshi_rest_props/test.mjs` (Dec 25, v13.25) — no price group passed
`node research/kalshi_rest_props/fetch.mjs && node research/kalshi_rest_props/test.mjs` -> kalshi_rest_props/results.json + data/sports/rest_props_test.json
(nightly in learn.yml; day files data/sports/rest_props_days/DATE.json.gz, written once per game day). Public Kalshi data, no key.
Every settled NBA player line Kalshi still lists with its events (points / rebounds / assists / threes / PRA; Nov 1 - Dec 23 2026, 50 game days,
80,109 lines with a quote, 71,343 used: bid >= 1c, ask <= 99c, gap <= 5c). Rules fixed before the first result: order moment = the full hour at or before
tip-off - 6 h (tip-off = Kalshi's expected expiration - 3 h, checked on 4,829 lines); buy NO at 1 - ask and YES at the bid, 1 contract, cancelled at the
last full hour before tip-off; STRICT fill = the market went through our price (trade past it, or the other side's best price reached it), EASY = any
trade at it; held to Kalshi's settlement (fair-price settlements paid as such); no maker fee (fee type "quadratic"); control = paying the ask + fee.
Cents per filled contract, strict: NO all -1.53 (35,778 fills, 50% filled, 1 of 6 periods up, t -3.4), YES all -0.26 (42,098, 59%, 4 of 6, t -1.1);
paying the ask -2.70 / -2.62; unfilled orders would have made +3.51 / +3.00 (adverse selection). By price paid, NO: -0.84 / -1.83 / -2.39 / -1.43 /
-1.13 / -0.32; YES: -0.23 / -0.30 / -0.58 / -0.59 / +0.74 / +1.18 (YES 90-99c: 1,219 fills, 5 of 6, t 1.8). Bar (500+ fills, +1.0c, 5 of 6 periods,
t >= 3 by game day because 12 groups are looked at, easy fills above zero too): 0 of 12 pass. No forward stream is started without a LEAD.
Limits: hourly candles (fills inside the order's own hour are not counted), place in line unknown (strict fills are the careful side), 2 months only
(older events no longer carry their markets in the public list), Dec 25 itself was seen only as "unfinished" and is not in the test.

## BRK strict fill `kalshi_lab/brk_strict_fill.mjs` (Dec 25, v13.23) — waiting order rejected, taker +1c shipped to the demo
Every live BRK paper bet (813, Dec 13-25) against Kalshi's real 1-min price record. Fee 0.07*p*(1-p), cents per contract, 3 equal thirds.
paper (fill at shown ask) +3.07c (4.44 / 3.33 / 1.45); limit that waits, fills only if our side's ask comes back after the order minute: -3.09c
(-1.45 / -2.47 / -5.37), 675 fills; 1c through: -3.75c; the 138 bets a waiting order misses won 138 of 138. Taker at ask +1c +2.09c (3.46 / 2.35 / 0.47),
+2c +1.11c (last third -0.51). Demo orders now take at shown +1c and expire after 20 s. Note: the edge shrinks third by third.
Run: `node research/kalshi_lab/fetch.mjs && node research/kalshi_lab/brk_strict_fill.mjs` -> brk_strict_fill_results.json.

## Hour lab `scripts/lead_hour.mjs` (Dec 22, v13.00) — forward test only, no result yet
The lead lab's leader-vs-Coinbase gap on Kalshi's 1-HOUR Bitcoin market (KXBTCD, the $100 rung nearest the Coinbase price). No past test is possible
(no stored 1-second OKX-vs-Coinbase history next to Kalshi's hourly book), so the live paper record on the server is the test. Frozen before the first
result, copied from the 15-min lab: gap 3 / 5 hundredths of a percent (HG3 / HG5, pay the real ask, fee rounded up, other side = control), a 60-second
order at the best bid with / against the gap (HMG / HMGx, fill rules of scripts/rest_lab.mjs), 2:00-58:00 left, prices 10-90c, once a minute.
One HOUR = one window (also across rungs). PROVEN = 150+ hours on 7+ days, +1c, both halves up, ahead of the other side, t >= 2; then a second record
from zero must pass the same bar (CONFIRMED). Output: data/lead_hour.json on the 'live' branch. Try it: `node scripts/lead_hour.mjs 300 out.json`.
Live check Dec 22 (KXBTCD-26DEC2218): near rungs 1c wide, 250-2,400 contracts at the best prices, 40-80 thousand contracts traded per rung per hour.

## Data
- `data.json.gz`: the exact snapshot used on Dec 4: Coinbase BTC-USD 15-min (17,761 bars) and 1-hour candles, Jun 2 to Dec 3 2026,
  Hyperliquid BTC hourly funding, OKX daily long/short ratio. Unzip: `gunzip -k research/data.json.gz`
- Or rebuild fresh (same sources, newer dates): `node research/fetch_data.mjs`

## Shot attempts `nba_prob/inputs_test.mjs` inputs shot / vol / bundle shots (Dec 30, v13.61) — neither passed alone; the pair is a lead
New data first: `scripts/shots_lib.mjs` adds fg / fga / tpa / fta to every played box-score row (ESPN summary, free). Past seasons filled once by
`scripts/shots_backfill.mjs` (history_2025: 1,316 games, 28,484 rows; history_2024: 1,315 games, 28,024 rows; every row agrees with its points);
this season by `scripts/tracker.mjs` (new games at once, older ones 200 a run). League check on this season: 2P 53.9%, 3P 35.6%, FT 77.8%.
Inputs (fixed before the first run, prob_model.mjs XTRA notes): shot = last-10 points vs the points his shots give at his own usual accuracy;
vol = tries a minute in his last 5 vs his level. `ONLY=shot,vol node research/nba_prob/inputs_test.mjs` (~4 min), Dec 1 2025 - Dec 29 2026,
236 days, 600,656 lines, base error 0.17023: shot 0.17014, better in 5 of 6 periods (change x1e-5 by period: -19.9 / -4.4 / -8.2 / -7.7 / +3.1 /
-15.9), size pts -0.376, threes -0.608, PRA -0.342 (hot shooting fades); vol 0.17026, 2 of 6 (+15.0 / +2.9 / +1.4 / -7.9 / -8.4 / +8.3), size pts
+0.193, threes +0.455, ast +0.167; both together 0.17015, 6 of 6 (-13.6 / -4.4 / -6.9 / -12.5 / -5.2 / -9.7), best 20% of board legs 82.9% -> 82.6%
(inside the 0.5-point limit in every period). Rule unchanged: nothing kept alone -> nothing on. Bundle `shots` = shot + vol was named AFTER
this run (like form3): a lead only; it runs in the nightly test and a pass there only starts a new-days trial.

## Back from time out `nba_prob/inputs_test.mjs` inputs lay3 / back / bundle ret (Dec 24, v13.14) — neither passed
`node research/nba_prob/inputs_test.mjs` (~25 min on 2 cores, 20 variants). Raw read, Dec 1 2025 - Dec 22 2026, 27,599 player-games: first game after
3+ missed team games (702): minutes 83% of expected, PRA 85% of his level; 2nd game back (679): 95% / 94%; 3rd (612): 99% / 96%; everyone else 101% / 99%.
Inputs fixed before the run: lay3 = yes / no "missed 3+" | back = 1 on the 2nd, 0.5 on the 3rd game back | ret = layoff + back together.
Same rule (both errors lower in all 6 periods), 230 days, 579,564 lines, squared error base 0.17022: lay3 0.17012, 5 of 6 (fitted size -14% PRA);
layoff (old slope, for comparison) 0.17006, 5 of 6 (-18% at 6+ missed); back 0.17024, 1 of 6 (size -2%: last-3 form and minutes trend already carry it);
ret 0.17009, 5 of 6. All three layoff forms lose the same first period (Dec 1 2025 - Jan 9 2026). No input switched on, no trial started.

## Two-stat targets `nba_prob/pairs_test.mjs` (Dec 22, v12.99) — passed its bar, display + shadow record only
`node research/nba_prob/pairs_test.mjs` (~3 min) -> nba_prob/pairs_results.json + data/sports/prob_pairs_test.json (nightly in learn.yml).
Model chance for pts+reb / pts+ast / reb+ast (scripts/prob_pairs_lib.mjs): expected number = sum of the two single-stat expected numbers; the spread
(k = c x mu^e) and the final correction are fitted on the pair's own results in earlier games. Walk-forward Dec 1 2025 - Dec 21 2026, 229 days, model +
pair fit redone every 7 days on earlier games only, 6 periods, 559,279 lines: said 80-90% -> said 85.3 / hit 85.2; 90%+ -> 94.5 / 94.4; squared error
0.1579 vs last-10 hit rate 0.1706 (lower in 6 of 6, log too); 42,740 "reached in 7 of his last 10" legs hit 64.0%: model's best 20% 80.1% vs last-10
count's best 20% 68.3% (6 of 6 periods; random 20% as good 0 of 2,000); legs the model put at 80%+: said 85.0 / hit 83.4. Weak period: May 18 - Nov 11
(playoffs + season start): 80-90% lines hit 82.4%. Bar (fixed before the run): honest within 3 / 2 points, closer than last-10 in every period, best 20%
ahead overall and in 5+ of 6. Hit rate only, no prices. Pair picks are NOT part of board_check's fixed switch rule (own record: board_check.json pairs).

## News minutes `kalshi_lead/news_test.mjs` (Dec 22, v12.96) — too few reports, nothing stands out; grades each new report by itself
`node scripts/news_cal.mjs && node research/kalshi_lab/fetch.mjs && node research/kalshi_lead/news_test.mjs` -> data/news_cal.json + data/news_test.json.
Calendar: release minute = Kalshi's own report markets' close time rounded up to the quarter hour (KXCPI, KXPAYROLLS / KXU3, KXFEDDECISION, KXPCECORE,
KXJOBLESSCLAIMS, KXUSRETAIL; old ones from /historical/markets) + BEA release file (GDP, PCE); only 8:30 / 10:00 / 14:00 New York slots are kept.
Rules fixed before the first run: N1 / N3 = buy Kalshi's side in front 1 / 3 minutes after the report (x = side behind), ND = next window, one minute
in, the side the report window ended on (x = other side). Real 1-minute ask, 10-90c, fee rounded up, one report = one unit.
Sep 27 - Dec 22, 8,090 windows, 22 reports (11 big): N1 +12.1c (21 bets, t 1.51, halves -2.6 / +25.4; big +1.8, small +21.4), N1x -16.7c, N3 +1.3c,
N3x -6.0c, ND +1.4c (t 0.13), NDx -6.4c; the same rules on ordinary windows -2.0 to -2.9c (7,800+ bets each). Bitcoin's 15-minute move, median:
big report 0.87%, small report 0.13%, same clock time without a report 0.10%, ordinary 0.11%.
Bar: 40+ reports, 15+ after Dec 22, +1c or more, both halves up, new reports alone above zero, ahead of the opposite and of ordinary windows, t >= 2.

## Same target, two prices `scripts/book_value.mjs` (Dec 21, v12.95) — shadow forward test, no edge on the guide days
`node scripts/book_value.mjs` -> data/sports/book_value.json. Targets priced by both DraftKings (over X.5, real odds) and Kalshi ("reaches X+1",
ask / bid at most 6c apart), same robot run. Paper $1 at the sportsbook's odds on the side Kalshi's middle says pays 2%+ (V2) / 5%+ (V5) too much.
Guide days Dec 16-20 (paired afterwards from prob_prices + book_lines; book read later than the price, never counts): 1,065 shared targets,
squared miss Kalshi middle 0.2469 vs book 0.2459 (Kalshi closer on 2 of 5 days); V2 74 bets -11.9% (other side -1.0%, t -0.89), V5 26 bets -1.6%.
PROVEN = 300+ bets, 10+ days from Dec 21, both halves up, ahead of the other side, t >= 2 by player-game. Thresholds are frozen (new number = new id).

## Stale-feed guard `feed_guard/halts.mjs` (Dec 19) — safety stop, shipped (v12.76)
`node research/feed_guard/halts.mjs` -> `feed_guard/halts.json`. A year of Coinbase BTC-USD 15-min candles (35,100): 32 zero-volume candles,
all inside 2 trading stops (May 8 2026, 01:30-07:45 UTC, reopened flat; Dec 19 2026, 16:04-18:13 UTC, reopened -0.76%, first 45 min range
0.67% vs a usual 0.44%). No missing candles: Coinbase sends flat candles during a stop, so the robot's old "candle older than 30 min" check
never fired. Guard (`scripts/feed_guard.mjs`: last trade > 180 s old, or a zero-volume candle in the last 3 closed) blocks 35 of 35,050
steps (0.1%), none outside the two stops. Count only: a safety stop, no profit claim.

## Lab shorts: only early in a 4h downtrend `trend_age_short_test.mjs` (Dec 19) — rejected
Shorts kept only when the 4h Supertrend is down and turned down <= 48 / 24 / 12 h before entry (same signals, fills, exits, $30/BTC as the
bounce test, Coinbase Jun 3 - Dec 5). 12 live streams, shorts total -33.1R (1,625) -> 48h -52.8R (299), 24h -17.5R (158, -0.11R a trade),
12h +3.6R (67; thirds -0.33 / -0.16 / +0.56, all 3 thirds 1 of 12, random drops as good 21%). 4h down at any age: -49.3R. No filter passes.

## Lab shorts: bounce entry `bounce_entry_test.mjs` (Dec 19) — rejected
Market entries replaced by a limit back toward the stop (25% / 50% of the stop distance, wait max(4 bars, 1 h), strict 0.03% fill),
same stop / target / exit, $30/BTC, Coinbase Jun 3 - Dec 5. 12 live streams, shorts: total -33.1R -> -95.4R (b25) / -156R (b50); better in
all 3 thirds 1 / 0 of 12. Random-time shorts: -0.13R -> -0.27R / -0.37R a trade. The fills that happen are mostly losers (adverse selection).

## Crowd on three unseen years `crowd_years.mjs` (Dec 21, v12.89) — Crowd does NOT hold up
`node research/fetch_crowd_years.mjs && node research/crowd_years.mjs` -> crowd_years_results.json + data/crowd_years.json (app card, ready meter).
Live rule unchanged, bars fixed before the run. Jun 20 2023 - Jun 1 2026: 1,213 trades, 31% won, -$38 a trade ($30/BTC; -$8 before cost), 1 of 6
half-years up, beats 65% of random same-side entries inside the same trend (bar 95%). 48h hold: -$45, better in 2 of 6 -> rejected.
Replay check: 15 of 16 live Crowd trades reproduced (same entry time, side and exit type). WARNING for every older Crowd test here: data.json starts
185 days back but funding needs 30 days first, so "6 months" really began mid-July. Jun 2 - Jul 18: 61 trades, -$216 a trade; Jul 19 - Dec 21: 175, +$168.
Any new Crowd filter must be judged on data_crowd_years.json, not on data.json alone.

## Kalshi Zone bet at a fair price `kalshi_zone_bet.mjs` (Dec 21, v12.89) — retired (watch only)
The old count priced the bet at the end of the fill minute. On 20 live bets with both quotes the robot paid 25.3c; quote before 25.2c, after 18.0c.
PRICE=end +$986 / mid +$70 / start +$311 / worst +$165; without the best single bet +$662 / -$214 / -$228 / -$374; chance of a loss 3.5% / 45% / 36% / 45%.

## BRK repeat break against the 15m trend `kalshi_lab/brk_repeat.mjs` (Dec 21) — rejected
Skips 923 of 6,723 bets (Oct 1 - Dec 21). Total less bad in all 3 thirds, but only better than 33% of same-count random skips of break bets (bar 90%).

## Slow Bitcoin trend ensemble `donchian_ensemble_btc.mjs` (Dec 21) — failed its bar, not shipped
Zarattini / Pagani / Barbon 2025 rules, untouched, 0.10% cost, Jul 2016 - Dec 2026: +21.8% a year, worst drop 19% (holding: +50%, drop 84%), all 3 thirds
up, but -3.3% after the paper (Mar 15 2025 ->; holding -44.7%) and 94.8% vs random dates (bar 95%).

## Crowd: 1-hour cool-down after a stop `crowd_cooldown.mjs` (Dec 20, 10:30 run) — rejected
Trigger: live Dec 20, SHORT stopped 14:15Z, reverse LONG opened the same bar, stopped an hour later (2 x -$13.73). Rule fixed before the
run: skip a Crowd flip within 1 h of a stop-out. Jun 18 - Dec 20, $30/BTC: 173 trades +$30,593 (+$177/trade) vs 176 trades +$29,604
(+$168/trade); thirds -72 / +174 / +348 vs -72 / +164 / +330 (2 of 3 better, none worse) but it touches only 3 trades in 6 months (all
same-bar reverses, all lost, -$330 each) and beats 76.3% of random same-size drops (bar 90%) -> FAIL (too rare to tell from luck).
4h cool-down: +$28,541, first third worse by $35 a trade. Watch: count live same-bar reverses after a stop.

## Crowd: only with the 4-hour trend `crowd_4h_filter.mjs` (Dec 20) — rejected
Take a Crowd flip only if the last closed 4h Supertrend (10, 3; 4h built from 1h, UTC-aligned) points the same way (multi-timeframe
alignment, Elder's Triple Screen). Fresh data Jun 18 - Dec 20: 65 trades 29% won +$16,015 (+$246/trade) vs current 174 trades 36% won
+$30,534 (+$175/trade) per BTC; thirds -$199 / +$489 / +$417 vs -$72 / +$164 / +$354 (first third worse by $127 a trade); beats 74.8% of
random same-size drops -> FAIL. Older window Jun 2 - Dec 4: +$9,250 vs +$15,597, 78.9% random -> FAIL. Against-4h flips alone: +$133/trade.
No halt sample (the 2 Coinbase halts fall outside the funding-history window).

## Crowd: skip weekend flips `crowd_weekend_filter.mjs` (Dec 19) — rejected
Skip Crowd flips that open Sat/Sun UTC (data.json, Jun 2 - Dec 4): 125 trades +$10,037 vs 181 trades +$15,597 per BTC; better in 1 of 3
thirds (worst -$40 a trade), beats 49.7% of random same-size drops. Weekend flips alone made +$99 a trade.

## Zone signal: `zone_backtest.mjs`
```
TPM=0.5 PEN=0.05 SLIP=0 node research/zone_backtest.mjs
```
- `TPM`: target in hourly moves (0.5 = current). `PEN`: how far price must trade THROUGH the zone edge to count as a fill
  (0 = any touch, the old optimistic rule; 0.05 = current). `SLIP`: extra $ slippage per trade on top of the $30 cost.
- Zones are rebuilt every closed hour from closed candles only (engine.js keyZones, the same code the app and robot use);
  a zone can only be traded on 15-min candles that START after the hour in which it was first seen.
- Entry = limit at the zone edge; stop = 0.25 hourly moves past the far side; same-candle stop and target count as a STOP.
- Output rows: all touches, strong/normal, trend/crowd splits, deduped "max 1 per direction per 4h" (the live rule),
  grade A/B, a RANDOM baseline (same direction, stop and target distances at random times), and a $100/$500 money simulation.
- Results Dec 4 (strict fill, PEN=0.05): won 74% / 77% / 73%, +$28 / +$50 / +$50 a trade per BTC by period; random -$28 to -$35.

## Crowd signal: `crowd_variants.mjs`
`node research/crowd_variants.mjs`: the Crowd signal and the tested variants (limit entries, fixed targets).

## Known limits (open questions for Vision)
- 15-min OHLC can't show queue position or exact fills; Coinbase spot prices stand in for futures; costs are a flat $30 per BTC.

## Kalshi 15-min test: `kalshi15_test.mjs`
`node research/kalshi15_test.mjs`: scores simple UP/DOWN guesses for every 15-min bar (Kalshi KXBTC15M question) by thirds.
Dec 4 result: guessing every bar (trend, last bar, always up) = 48-52%, which loses to fees (breakeven ~53.5% at 50c).
Price opening near a zone, bet the bounce: 57% / 52% / 51%, ~10 a day. That's promising but not proven, so the robot runs it as a $2 LAB stream on Kalshi demo.

## Kalshi 1-hour test: `kalshi60_test.mjs`
Same idea for the hourly "above the starting price at H:00" question. Dec 4 result: no edge.
- Every hour: 46–53%.
- Near-zone bounce: 55 / 51 / 47%, about 2 a day.
- Near-zone with the trend: too few bets and mixed results.
Not added to the robot.

## Zone: one trade at a time: `zone_one_open.mjs` (Dec 6)
`node research/fetch_data.mjs && node research/zone_one_open.mjs` (data Jun 4-Dec 6 2026). Per 1 BTC, $30 cost, strict fill.
- CURRENT (1 per direction per 4h): 450 trades, 74% won, +$18,911. ONE-ANY (no new Zone trade while one is open): 434 trades, 75%, +$20,032;
  by thirds -$31 / +$550 / +$602 vs current. The 16 skipped trades won 50%, -$70 each. ONE-OPEN per direction only: +$71, better in 1 of 3 thirds (rejected).
- Shipped ONE-ANY in robot.mjs and app zoneCalc (v11.03).

## Zone on weekends: `zone_weekend.mjs` (Dec 6)
Weekend (Sat/Sun UTC) Zone trades: 115, 74% won, +$5 a trade (+$579 total) vs weekdays +$61. Skipping weekends loses $579 overall
and is worse in 2 of 3 thirds, so rejected. Theory: half size on weekends (not tested).


## Strategy library (Dec 5): `strategy_library_test.mjs` and `combo_search.mjs`
Data: `gunzip -k research/data5.json.gz` (Coinbase BTC-USD 5m/15m/1h, Jun 3 to Dec 5 2026) or `node research/fetch_data5.mjs`.
- Rules live in `scripts/strategy_lib.mjs` (shared with the lab, so the lab trades exactly what was tested): ICT sweeps of Asia/London/
  previous-day/previous-week highs and lows, sweep + structure shift (+ FVG entry), FVG continuation, inverse FVG, order blocks, midnight
  open, Silver Bullet; Turtle Soup and 80-20 (Raschke/Connors), RSI(2) (Connors), Donchian 20/55 (Turtles), ORB/NR7/inside bars (Crabel),
  Bollinger reversion and squeeze, Triple Screen (Elder), MACD, EMA cross, VWAP, Supertrend, CME weekend gap, big-candle fade/follow.
- `node research/strategy_library_test.mjs`: 579 versions; pass = 40+ trades, profitable in all three 2-month periods, beats the same
  trades at random times. Luck check: 400 random fake strategies through the same test.
- `node research/combo_search.mjs`: each version x session window x volatility regime x weekday/weekend x target (104,220). Picked on
  the first 4 months only, judged on the last 2 (hold-out). Fake strategies go through the identical funnel. Writes
  `data/strategy_library.json`; its `live` list = the streams the lab forward-tests.
- Result Dec 5: 2 of 579 passed (luck alone predicts ~9). 737 combos passed discovery, 291 held up in the hold-out (39.5% vs 30.9% for
  fakes): a small edge over luck at best. Costs ($30/BTC) kill most tight-stop 5-min ICT entries.

## Zone: no shorts after a big bounce? `zone_capitulation_block.mjs` (Dec 7)
`node research/fetch_data.mjs && node research/zone_capitulation_block.mjs` (Jun 5-Dec 7 2026, live Zone rule, strict fill, $30/BTC).
- Current: 438 trades, 74% won, +$17,013. Skip shorts 48h after a daily close >=8% above the 5-day low: 406 trades, +$19,299, but by thirds
  -$63 / -$281 / +$2,630 vs current: the whole gain is the Nov-Dec crash. 5% and 10% versions: also better in only 1 of 3. Rejected.

## Zone at the US stock open: `zone_us_open.mjs` (Dec 7)
Idea: BTC volatility clusters at the US open, so limit orders at zones might get run over. Result: the opposite. Zone trades from the open
to +60 min: 33 trades, 88% won, +$116 a trade, positive in every third; skipping them costs ~$3,900. Rejected. Theory: bigger size there.

## Zone shorts by session + live parity: `zone_session_shorts.mjs` (Dec 9)
`node research/fetch_data.mjs && node research/zone_session_shorts.mjs` (Jun 7-Dec 9 2026; `PARITY=1` also lists backtest vs live robot Zone trades).
- Current: 437 trades, 75% won, +$19,460 per BTC. No shorts outside NY: -$3,205 (worse 3/3 thirds); shorts need 1h Supertrend: -$3,866;
  outside-NY + Supertrend: -$1,386; no Asia shorts: -$681 (worse 2/3). All rejected. Dec 6-9 the backtest itself was 6/10, -$1,002 per BTC.

## Round numbers (Osler, NY Fed SR125): `zone_round_numbers.mjs` (Dec 9)
`MODE= | MODE=RT | MODE=RS node research/zone_round_numbers.mjs`. RT (take profit before a $1,000 number): +$100 total (+326/+313/-539), noise.
RS (stop past a nearby $1,000 number): -$537. Both rejected.

## Rules signal on 150 days + by session: `rules_session_test.mjs` (Dec 10)
`node research/fetch_1m.mjs 150 btc1m_150d.json.gz && node research/rules_session_test.mjs btc1m_150d.json.gz` (Jul 13-Dec 10 2026, Coinbase 1-min).
Replays robot.mjs RULES exactly (26/26 live trades matched, same entry times). Order flow proxied (FLOW=1/0 bound it). Result: 1,184 trades,
41% won, -82R (thirds -26/-37/-19R; NY -43R, London -7R, Evening -11R, Asia -20R; FLOW on/off -80/-92R). No NY variant (skip 8:15-10 ET,
+1 check, half size) turns it positive; the skip does not beat random skips (69%). Decision: Rules retired to WATCH ONLY in robot + app (v11.89).

## News events vs Zone trades: `event_open_trades.mjs` (Dec 10)
FOMC/CPI/jobs times Jul-Dec 2026 (Fed + BLS calendars). Only 1 Zone trade was open 30 min before an event in 5 months (too few to test
keep/break-even/close). No Zone entries in the 3h before events would cost $801/BTC (9 trades, 7 won): rejected. Zone entries inside the
robot's news pause window (T-30 to T+90): 8 trades, 6 won, +$497/BTC: Theory that the pause costs Zone a little; too few to change.


## Dec 11 tests (Ultron)
- `zone_trend_veto.mjs`: should Zone skip trades against the 1h Supertrend (and/or a 24h lower high / higher low)? Jun 9-Dec 11: every variant
  LOSES vs current (E longs need 1h up -$6,911/BTC; F -$3,748; G both sides -$11,279; H -$5,347), worse in all 3 thirds. Zone is a fade signal:
  trades against the 1h trend win 75-77%. Rejected.
- `kalshi_zone_bet.mjs`: the robot's Kalshi bet on each Zone fill (needs `kalshi_lab/fetch.mjs` data). Sep 28-Dec 11: 128 bets, 27% won at 20c avg,
  +$8.16/bet, thirds +0.25 / +19.25 / +4.55, random same side -$1.09/bet, day bootstrap 3% chance of losing. Lottery-shaped: most profit is 3-20c bets.
- `zone_volume_retest.mjs` (+ `fetch_old.mjs` for Dec 2025-Jun 2026, `DATA=data_old.json`): traders' "light-volume retest holds" is WRONG for Zone:
  heavy approach (3 bars >= 2x the prior 20) won 93%, +0.41R vs +0.12R (Jun-Dec 2026); out of sample +0.26R vs +0.17R with one flat third.
  Skipping heavy touches loses in every third. Logged on live Zone trades (`vr`) for a forward test; not traded on.
- Out-of-sample check of Zone itself (Dec 2025-Jun 2026, never used to build it): 431 trades, 76% won, +$26,862/BTC, all thirds positive.

## NBA player-probability model (Dec 11, target T1): `nba_prob/walkforward.mjs`
`node research/nba_prob/walkforward.mjs` (model code: `scripts/prob_model.mjs`, shared with the live engine `scripts/prob_engine.mjs`).
- For every test day (Nov 12 - Dec 10, 27 days, 3,465 player-games) the model is fitted only on earlier games, then predicts that day.
- Calibration on 71,945 lines: said 85.0% -> hit 84.6%; 75.1% -> 76.0%; 65.0% -> 65.8%; 94.9% -> 93.8% (a little too sure at the top).
- Accuracy (Brier, lower is better) vs the plain last-10 hit rate: 0.1744 / 0.1704 / 0.1663 vs 0.1830 / 0.1785 / 0.1755 by thirds.
- Board legs (tracker target = reached in 7 of last 10; 8,357 legs, 67.4% hit): model's best 20% hit 79.6 / 81.3 / 82.2% by thirds
  (81.2% overall) vs 73.1 / 74.8 / 75.6% (74.9%) for the board rule's best 20% (most hits in last 10). Random 20%: 0 of 2,000 tries as good.
- Limits: 7 weeks of one season; on the board's hand-picked lines the model's "85.6%" legs hit 81.6%; "teammates out" in past games =
  who actually sat (`DROP=7,8` switches it off: 81.0% vs 74.9%, so no leak drives the result); no sportsbook prices, so hit rate, not profit.
- `START=2026-11-25 node ...` changes the first test day; `DROP=i,j` switches features off. Runs in SHADOW in the sports robot.

## NBA player model with last season: `nba_prob/history_test.mjs` (Dec 12)
`node research/nba_prob/history_test.mjs` (about 2 minutes). Last season's box scores: `node scripts/history_backfill.mjs` (ESPN, free; already
saved in `data/sports/tracker/history_2025.json.gz`, 1,316 games). Part 1: same test days and legs (Nov 12 2026 on), model learned from this
season only vs also from last season, fitted fresh before every day. Part 2: Dec 1 2025 to now, refit every 7 days on earlier games only, 6 periods.
- Dec 12 result, part 1 (70,693 legs): error 0.1722 -> 0.1709, better in every third on both measures; best 20% of board legs 81.1% -> 82.0%
  (by third 80.2/81.0/82.4 -> 81.0/82.9/82.1: the last third is a touch lower, the error measures are still better there).
- Part 2 (26,007 player-games, 546,872 legs): said 80-90% hit 84.6%; said 90%+ (94.8%) hit 93.5% (still a little too sure at the top).
  Best 20% of the board's own legs: model 83.0% vs board rule 73.9%; by period 82.1/83.8/83.9/81.2/84.2/83.1 vs 75.1/73.1/72.4/73.9/71.6/75.7.
  Random 20% as good as the model: 0 of 2,000. Weak spot: playoffs + the first two weeks of a season (80-90% lines hit 81.2%).
- Limits: hit rate only (no sportsbook prices for last season), so this is not a profit claim. The engine stays in shadow mode.

## Session-open scalps (Dec 12): `sessions/open_scalps_test.mjs`
`DAYS=200 node research/fetch_data5.mjs && node research/sessions/open_scalps_test.mjs` (or `FETCH=1 node research/sessions/open_scalps_test.mjs`).
Rules in `scripts/open_scalps_lib.mjs` (shared with the live practice stream `scripts/open_scalps.mjs`): opening-range break, false break,
opening push (follow / fade), pre-open range breakout; 136 versions x Asia / London / New York opens, weekdays, 5-min candles, $30/BTC.
Walk-forward: pick per open every 30 days from past trades only (25+ trades, profit in both halves of the past), count only the next 30 days.
- Result May 26 - Dec 12 2026 (judged Aug 24 - Dec 12, 80 weekdays): 237 trades (3.0 a day), won 41%, -$32/BTC a trade (-0.008R, t -0.1),
  30-day blocks -$10 / -$67 / +$117 / -$239; $500 at 2% -> $453. Same trades at random weekday times: -$33/BTC. NO EDGE.
- In-sample scale: 376 versions with 40+ trades, 81 above zero, 10 positive in all thirds (luck alone would give ~47).
- The nightly Learning robot re-runs this and writes `data/open_scalps_test.json` (result + the stream's pick, re-picked every 30 days).

## Player model top end: `nba_prob/short_test.mjs` (Dec 12)
`node research/nba_prob/short_test.mjs` (about 5 min; other pairs: `A=plain B=cut+iso NOSAVE=1 node research/nba_prob/short_test.mjs`).
Walk-forward Dec 1 2025 -> Dec 11 2026 (219 days, 546,872 lines, refit every 7 days on earlier games only, 6 periods), same legs for both.
- 90%+ lines, said -> hit: plain 95.0 -> 93.4 | cut-short minutes mix 94.5 -> 93.5 | full minutes mix 94.7 -> 93.6 | plain + step correction
  94.4 -> 94.2 | cut + step 94.3 -> 94.2 | full + step 94.4 -> 94.2. Shipped: plain + step correction (`OPT.iso`); the minutes mix stays off.
- plain vs plain + step: log error lower in 6 of 6 periods (0.5125 -> 0.5119); squared error lower in 4, equal in 1, 0.0001 higher in 1
  (May-Nov: playoffs + season start); 90%+ closer in 6 of 6; best 20% of board legs 83.0% -> 82.9% (board rule 73.9%), ahead in all 6.
- Honest limit: the strict "lower error in every period on both measures" check did NOT pass (see `pass` in short_results.json); this is a
  calibration step on a shadow engine, not a pick-rule change. Playoffs + season start are still the weak spot (90%+ said 94.4, hit 93.2).

## Dec 13 tests (Ultron)
- `zone_reward_risk.mjs` (Vision: only take Zone when net target reward >= stop risk). Jun 11-Dec 13 live rule 449 trades, 73%, +$18,671/BTC.
  Net reward/risk cut 1.0: 16 trades, -$19,123 vs current (worse 3/3 thirds); 0.6: -$10,430; 0.4: -$2,478; 0.3: -$649; 0.2: -$228. Out of sample
  (Dec 2025-Jun 2026, `DATA=data_old.json`): every cut also loses or is flat. Zone's edge IS the high win rate on a small target. Rejected.
- `kalshi_lab/brk_cooldown.mjs` (Vision: after a losing momentum-only BRK bet skip the next two same-side windows unless a real zone break).
  5,465 bets -1.80c/contract -> 5,031 bets -1.84c; skipped bets won 67.5% (better than kept); beats only 38% of equal random skips. Rejected.
- `zone_expiry.mjs` (world idea: Deribit Friday 08:00 UTC expiry pins then releases price). Theory backwards: the pin window (Thu 20 - Fri 08 UTC)
  is mixed (-$30 / +$34 a trade). AFTER expiry, Fri 08-16 UTC: 26 trades 88% +$144 (thirds +97/+135/+189) and out of sample 28 trades 82% +$113
  (+83/+151/+94), best window in all 6 periods; random times lose. Shipped v12.24: those Zone trades get 1.5x size (E.expiryWin, robot + app),
  tagged `xp:1` on live trades for the forward test.

## Player model, more inputs: `nba_prob/inputs_test.mjs` (Dec 13)
`node research/nba_prob/inputs_test.mjs` (about 6 minutes): six new inputs (games he just missed, opponent players out, blowout risk for
a starter, favorite, last game vs his level, early-season form), each alone against the model as it runs, same days and lines, 6 periods,
refit every 7 days on earlier games only. Rule: kept only if both error measures are lower in every period. Dec 13 (220 days, 550,256
lines): none kept; "games he just missed" and "last game vs his level" better in 5 of 6. Runs every night in learn.yml and writes
`data/sports/prob_inputs.json`; `scripts/prob_engine.mjs` switches an input on only when that file says the rule passed.

## Dec 14 tests (Ultron)
- `kalshi_zone_parity.mjs`: live Kalshi Zone bets vs the replay of the same Zone trades. 10 of 29 live bets were placed 15+ min late (fill first
  seen after its 15-min candle closed), so they bought the NEXT window at ~50c, a bet the replay never made. Next-window bet on 123 replayed
  Zone trades (Sep 28-Dec 13): 46% won at 48c, **-$1.17 a bet** (thirds +1.06 / -5.47 / +1.07), random same side +$0.31 -> no edge.
  Live those 10 late bets went 6/10, +$28 (too few to count). Fix v12.34: the robot skips fills seen late. Price floor 10c / 15c / 20c: all
  lose to the current 3-60c band in at least 2 thirds (the 3-20c band is +$8 / +$750 / +$14) -> rejected. Replay now 130 bets, +$8.55 a bet.
- `zone_prior_day_sweep.mjs` (world idea, "liquidity sweep" of yesterday's high/low): Jun-Dec 2026 sweep fills 137 tr 78% +$61 vs 72% +$40,
  but 1.5x on them is beaten by random picks 20% of the time; out of sample (Dec 2025-Jun 2026) sweep fills are WORSE: 71% +$36 vs 77% +$80,
  random beats it 93%. Rejected.

## z5room: no shorts on a strong 6h/daily floor? `z5room_htf_floor.mjs` (Dec 14)
`node research/z5room_htf_floor.mjs` (MINT=3 touches, BUF=0.3 ATR(1h); data5.json.gz Jun 4-Dec 5). 1,203 z5room trades: −0.296R a trade.
Blocking shorts inside/just above a 6h or daily demand zone held 3+ times: −0.308R, better in 1 of 3 thirds, random skips beat it 93%;
the skipped shorts were the better trades (−0.13R). Mirror for longs too: 1 of 3, random beats it 97%. Rejected.
- `kalshi_lead/perp_test.mjs` (Dec 14, v12.38): 14 futures signals (premium, volume, open interest, taker ratio) vs Kalshi 15-min, 79 days, 7,409 windows:
  NO EDGE (with -1.0c to -4.5c, against -0.9c to -7.4c; one green row +2.8c on 158 bets, t 0.8). Re-run nightly; fresh days graded from Dec 16.
- `zone_breakeven.mjs` (Dec 15, v12.40): move the Zone stop to breakeven (or breakeven + $30 cost) once price has gone 50% / 75% of the
  way to the target (data.json, Jun 2-Dec 4, 439 trades, R = result / (stop distance + cost) as the robot sizes). Current 0.146R a trade,
  75% won. BE 50%: 0.132R (worse in the middle third, -8.8R); BE 75%: 0.129R (worse in all 3); BE+cost 50%: 0.153R but the middle third
  is -5.4R and the same exit on random-time trades gains more (+0.032R vs +0.008R); BE+cost 75%: worse in all 3. All cut the win rate to
  53-66%. Rejected (matches MQL5's 56,724-trade gold test: saved losers about equal cut winners).

## Kalshi safest combos, past-season test: `nba_prob/combo_test.mjs` (Dec 15, v12.45)
`node research/nba_prob/combo_test.mjs` (about 1 minute; `LIST=all` offers every line on Kalshi's grid instead of the usually listed range).
Walk-forward, Dec 1 2025 -> now (222 game days, 6 periods), model fitted only on earlier games (refit every 7 days), legs and combos built
with the robot's own code (`scripts/kalshi_combo_lib.mjs`), price check neutral (no past Kalshi prices exist). Control "log" = same builder
with the player's plain season hit rate in place of the model. Output `data/sports/kalshi_combo_test.json`, nightly in learn.yml.
- Result Dec 15 (usually listed lines): Safest 8 (6.8 legs on average, 671 combos) ALL HIT 69.7%, said 70.8%, independent legs would give 71.2%;
  periods 74.3 / 66.0 / 62.2 / 76.2 / 82.4 / 71.2%; control 59.8% (model ahead in 5 of 6 periods, behind in period 2: 62.2 vs 65.8).
  16 legs (11.5 on average, 330 combos) 53.9%, said 54.1%; control 33.9%. Max: only 10 combos (too few to read).
- Legs: 5,779, all NO (Kalshi lists no line low enough for a 93% YES), hit 95.0% (said 94.8%); 93-95% tier 94.7%, 95-97% tier 95.4%.
- Money: break-even leg price 94.8c; live legs cost 95-96c (Dec 15: $1 brings back $0.94-0.96). Safe, honest, NOT underpriced: no edge.
- `LIST=all` (far-away lines Kalshi does not usually list): Safest 8 94.1% (said 87.9%), legs 96.8-99%; shows the cap at 98.5% understates far lines.
- Limits: listed-line range measured on one day (Dec 15); past days hold only players who played; no injury tags; win rate, not profit.

## Dec 16 upgrade tests
- `zone_session_4h.mjs` (live: Zone 8/8 in New York hours, 8/16 outside). Jun 14-Dec 16, 451 Zone trades, strict fill, $30/BTC. NY only: 77% won, $69 a trade
  but $5,681 less in total (worse in all 3 thirds); outside NY only with the 4h trend: -$2,514 (worse in 2 of 3); skip all counter-4h: -$7,439. All FAIL:
  outside-NY trades still make +$19 a trade vs -$6 at random hours. Results in `zone_session_4h_results.json`. Not shipped.
- `kalshi_lab/brk_stale.mjs`: skip a BRK zone-break bet after price bounced 0.5+ hourly moves off the 45-min extreme against it: 327 of 5,465 bets
  skipped (won 55.7%, -4.5c a contract), +$268 on flat $10 bets, better in 2 of 3 thirds, beats 91% of random skips. SHIPPED v12.54 (robot + replay).
  15m/1h trend disagree skip: better in 3 of 3 but beats only 67% of random skips (generic fewer-bets effect): not shipped. BRK as a whole still has no edge.
- `overnight/max10_overnight.mjs` (Quantpedia "MAX(10) overnight": long at the 4 PM ET close Fri/Mon/Tue at a 10-day high, out at the next 9:30 open).
  Coinbase 1h, Dec 2024-Dec 2026, $30/BTC: 43 trades, 40% won, -0.04% a trade, thirds +0.2 / -5.1 / +3.3%. FAIL (random hours -0.21%). Not added.

## Zone on other coins + honest fill-candle count: `zone_coins/test.mjs` (Dec 16, v12.60)
`node research/zone_coins/fetch.mjs 370 && node research/zone_coins/fetch_m1.mjs && node research/zone_coins/test.mjs` -> `data/zone_coins_test.json`
(nightly in learn.yml). Rules: `scripts/zone_coins_lib.mjs` = the Bitcoin robot's Zone rule, nothing changed (other coins' candles are scaled to
Bitcoin-size numbers because the zone code rounds to whole dollars). Dec 12 2025 - Dec 16 2026, 6 two-month periods, cost 4 bp in and out
(Bitcoin: also the flat $30), random times = same direction, stop and target in hourly moves.
- FOUND: every Zone test so far (`zone_backtest.mjs`, `trade_search.mjs`, `zone_one_open.mjs` and all the `zone_*.mjs` filters) starts the exit
  check ON the candle that filled the order, so a high (low for shorts) made BEFORE the fill counts as the target. 'robot' = that counting,
  'm1' = the fill candle replayed on 1-minute candles (the fill minute counts a target only if it closes past it), 'close' = certain lower bound.
- Bitcoin: robot 893 trades, 74% won, +$50 a trade ($30 cost) -> m1 890 trades, 61% won, **-$15** (+$15 before cost; -2.0 bp vs random -2.7 bp),
  periods +0.8 / -6.0 / -1.4 / -4.5 / +1.0 / -2.4 bp. 501 of 765 same-candle "targets" (ungated fills) were not real on 1-minute candles.
- ETH 939 trades 63% 0.0 bp; SOL 870, 60%, -1.6 bp; XRP 866, 63%, -0.1 bp (robot counting: +9.9 / +12.8 / +8.5 bp). NO COIN PASSED; double cost -4 to -6 bp.
- Same-day link with Bitcoin's Zone trades: 0.14 / -0.04 / 0.01 (the coins would have spread risk, if there were an edge to spread).
- Shipped: honest counting in `scripts/zone_exit.mjs` (fillBarTarget), the robot's rebuilt list and the app's zoneCalc; red box on the Zone card;
  ready-meter row `zonetest`. NOT shipped: any other-coin stream. Every earlier Zone result in this file (expiry window, US open, volume retest,
  one-at-a-time, session tests) used the old counting and must be re-run with `zoneTrades(..., { same: 'm1' })` before it is trusted.

## NFL head-to-head + measured reasons (Dec 20, v12.82) — `scripts/nfl_h2h.mjs` + `scripts/nfl_h2h_lib.mjs` (`measure`) + `scripts/nfl_box.mjs` -> `data/sports/nfl_h2h.json` (every sports robot run)
Display only (no pick, no bet). Box scores: ESPN, seasons 2021-2026, `data/sports/nfl/box.json.gz` (first fill `node scripts/nfl_box.mjs 2021`, then topped up by the robot).
Measured reasons, rule fixed before the run: player with 4+ earlier games that season and a real job (QB 20+ passes, runner 8+ carries, catcher 4+ targets);
his yards that day vs his own average before that day; condition known before the game (defense's yards allowed so far, sportsbook line); effect = players in the
condition vs all players the same season. HOLDS = 3+ seasons, same direction in every season, 2%+ overall; LEANS = all seasons but one; else NOT CLEAR.
Dec 20 result (1,570 regular-season games): runners vs 8 easiest run defenses +9.5% (6 of 6 seasons), vs 8 toughest -10.8% (6 of 6); quarterbacks +5.7% (5 of 6, LEANS) /
-5.6% (6 of 6); catchers +4.6% (5 of 6) / -4.3% (6 of 6). High total (47.5+): QB +2.6%, catchers +2.3%, runners -6.0% (3 of 4, LEANS). Big favorite: runners +4.1% (3 of 4, LEANS),
QB +0.1% and catchers -1.9% NOT CLEAR; big underdog NOT CLEAR for QB / runners (only 1-2 seasons have saved lines: 2021, 2022, part of 2025, 2026), catchers -3.3% (LEANS).
Home: runners +2.6% (LEANS), others under 2%. Descriptive splits, not a betting test: a sportsbook line already contains the defense.

## Head-to-head reasons test (Dec 18, v12.69) — `research/nba_h2h/factors_test.mjs` -> `data/sports/h2h_factors.json` (nightly, learn.yml)
- Question: which "what changed" reasons in the Head-to-head box really move a player's number? Every reason the player model reads
  (FEATS 2-13), every stat, 30,739 player-games (2025-10-30 -> 2026-12-17), 6 equal periods. Rule fixed before the run: PROVEN = leaving the
  reason out makes the forecast (Poisson deviance) worse in all 5 later periods (fit on earlier periods only) AND its sign is the same when
  fitted inside each of the 6 periods alone; LEANS = 4+ of 5 and 5+ of 6; else NOT SHOWN.
- Result: PROVEN on all 5 stats: opponent defense vs his position (-4% / +4% at the 10th / 90th percentile), teammates out (-8% / +9%).
  PROVEN on some: his games vs this team (reb, ast, pra), minutes trend (pra), starter (threes -6%, pra +3%). LEANS: home (pts +1.3%, ast
  +2.4%), teammates out at his position (reb, ast, pra), pace (rebounds only). NOT SHOWN on any stat: back-to-back (points +1.7%, 4 of 5
  / 4 of 6), blowout risk (team-strength stand-in; the real spread also failed the nightly inputs test), long rest.
- Limits: only players who played are counted (a rested star is a DNP, not a low game); sizes are "all else equal" from one fit on all
  games; the same reasons stay in the model either way (this test changes no chance). Display only: `scripts/h2h_factors_lib.mjs`
  (movesOf -> prob.json players[].moves; unproven -> grey wording in h2h.mjs).

## nba_prob/tickets_test.mjs — model tickets, full season (v12.73, Dec 19)
Every ticket style (1 / 2 / 3 / 4 / 6 legs x Safest / Safe / Strong) built with the robot's own builder on 226 days the model never saw
(Dec 1 2025 -> now, last season + this one, model fitted on earlier games only, 6 periods), next to the same builder fed with the board's
last-10 ranking. Runs every night in learn.yml -> data/sports/prob_tickets_test.json (ticket robot + app read it).
Dec 19: model ahead in every period in 14 of 15 styles (2 legs safest 90.3% vs 74.7%, 4 legs 79.8% vs 54.0%, 6 legs 69.7% vs 39.5%);
tickets win what the legs multiplied say (6 safest: said 70.5%, won 69.7%). Real Kalshi prices (768 legs, 16 days): no value edge
(model 5+ points above the price: -4.2% per $1, random legs as good in 69% of tries). Win rate is not profit.

## Zone with resting-order ("maker") costs: `zone_coins/maker.mjs`
`node research/zone_coins/fetch.mjs 370 && node research/zone_coins/fetch_m1.mjs && node research/zone_coins/maker.mjs` -> data/zone_maker.json
(nightly in learn.yml; `maker.mjs prev` once for the year before -> zone_coins/maker_prev_year.json). The four shown Zone versions with
strict resting-order fills (target only when price trades $5 through it, stops $10 slippage) and fee cases 0.02% a side / 0.01%-0.02% /
0%-0.03%, 6 periods, random times, and the year before as unseen data. Rule fixed first.
Dec 21: NO VERSION PASSES. Before any fee: +$1 to +$12 a trade this year, -$9 to -$36 the year before. At 0.02% a side: -$18 to -$28
this year, -$50 to -$77 the year before. 0% maker: zl15b +$5 this year (t 0.3), -$35 the year before. The cost was not the whole loss.

## Our own 15-minute read: `kalshi15_own/past_test.mjs`
`node research/kalshi15_own/past_test.mjs BTC 64` -> kalshi15_own/past_test_BTC.json. Chance of finishing above Kalshi's target from the real
Coinbase price: z = ln(price / target) / (1-minute move size x sqrt(minutes left + 0.5)), bell curve (scripts/kalshi15_own.mjs). Kalshi's
own targets and results, 6,067 Bitcoin rounds Oct 18 - Dec 21: right 70.1% / 80.6% / 90.0% at 10 / 5 / 2 minutes left (both halves the
same), well calibrated at 10 minutes (said 85 -> was 86), too careful at 2 minutes (said 75 -> was 87). Last-3-minutes direction near the
target: 52-55%, worse than the read, left out. Not compared with Kalshi's price in the past (no old prices here): the live board grades
both every round (data/kalshi_flow.json on 'live', board.rec).

## Head-to-head notes test (Dec 21, v12.94) — `research/nba_h2h/notes_test.mjs` -> `data/sports/h2h_notes.json` (nightly, learn.yml)
Every rule-of-thumb note on the Head-to-head cards replayed on all past box scores with the card's own conditions (rule written before the
first run: stat tonight / own last-10 average, set against the same kind of player on nights without the note; 6 periods; 300 random draws;
REAL = the note's direction in 6 of 6, 2%+, beyond 95% of draws; LEANS = 5 of 6, beyond 90%). 32,303 player-games, Oct 2025 - Dec 2026:
main passer out +11.1% assists (first 3 games out +15.3%, later +4.5%), main rebounder out +5.1% rebounds (+7.8% / +1.1%), 14+ pt teammate
out +10.4% points (+14.0% / +5.3%), opponent missing a main rebounder +3.1% rebounds, bench player with a teammate out at his position
+30.7% minutes / +36.5% points, first game back after 3+ missed -13.9% minutes (real) / -8.9% points (5 of 6: leans), minutes up / down
lately +16.9% / -16.5% minutes, cold scoring run -9.8% points: all 6 of 6. NOT FOUND: opponent missing a 16+ pt player at his position
(+0.8% points, 4 of 6), hot scoring run (-0.1%, 3 of 6). An "absent" player is read from the box scores (no row), not the injury report.
`noteOf()` gives scripts/h2h.mjs the ending of each note. Display only: no chance, pick or ticket reads it.

## Crowd: break-even stop at 1R `crowd_breakeven_test.mjs` (Dec 31, v13.65) — rejected
World idea: the classic "move the stop to break-even once the trade is 1R up" rule (Van Tharp R-multiples). Rule + bar fixed before the run, same bar as the chandelier test. Unseen 2023-06-20 -> 2026-06-01, $30/BTC: live 1,213 trades -$39 a trade (-36 / -35 / +16 / -116 / -26 / -30); BE1 -$22 (-31 / -6 / +1 / -93 / -17 / +17), better in 5 of 6, worst period -$15 (right at the limit), 242 break-even exits. FAILS the luck check: closing the 172 changed trades at a random bar inside their live hold did better than break-even 100% of the time (beats random 0%), so the gain is "get out earlier", not the rule. Jun-Dec 2026 (seen): +$57 -> +$44 a trade. Not shipped.

## Crowd: chandelier trailing stop `crowd_chandelier_test.mjs` (Dec 30, v13.59) — rejected (narrowly)
World idea: LeBeau's Chandelier exit (best price since entry minus 3 x ATR). Rule + bar fixed before the run (same bar as crowd_confirm_test, luck check = each changed trade closed at a random bar inside its live hold). Unseen 2023-06-20 -> 2026-06-01, $30/BTC: live 1,213 trades -$39 a trade (periods -36 / -35 / +16 / -116 / -26 / -30); CH3 1,213 trades **-$27** (-33 / +4 / 0 / -104 / -24 / +2), better in 5 of 6, beats random exits 95%, but period 3 is **$16 worse** (limit $15) -> fails. Jun-Dec 2026 (seen): +$60 -> **+$16** a trade: it cuts the big runs Crowd lives on. Not shipped; still a loser on the 3 years either way.

## Crowd: box + wrong-side zone, and the Choppiness Index `crowd_box_test.mjs` (Dec 27, v13.40) — both rejected
`node research/fetch_crowd_years.mjs && node research/crowd_box_test.mjs`. Rules fixed before the run (board, Dec 26). Unseen Jun 2023 - Jun 2026, live Crowd
(1,213 trades, -$39 a trade), $30/BTC. BX = skip when the last 48 closed 1h bars span < 3.5% AND room < 0.5 x 1h ATR to the opposite zone: kept -$83 a trade,
skipped +$61; 0 of 6 periods better; skips worse than random 2%. Box entries are Crowd's BEST group (+$33 a trade, 422) but uneven by period
(-13 / +2 / +402 / -140 / +37 / +94): no rule. CHOP (1h Choppiness Index(14) > 61.8, Dreiss): kept -$26 vs skipped -$118, better 4 of 6, worst -$28
(bar -$15), beats random 86% (bar 90%): fails narrowly; on every flip (no funding filter) 5 of 6, 93%, worst -$37: fails.

## Crowd: room to the next zone `crowd_room_test.mjs` (Dec 22, v12.97) — rejected
`node research/fetch_crowd_years.mjs && node research/crowd_room_test.mjs`. Unseen Jun 2023 - Jun 2026, live Crowd, $30/BTC. 635 of 1,213 entries start inside
an opposite zone. Skip room < 0.5 x 1h ATR: kept 144 trades -$70 a trade vs skipped -$35; 3 of 6 periods better; skips worse than random 36%. R10 kept -$134.

## Crowd: longs after a short squeeze `crowd_oi_test.mjs` (Dec 22, v12.97) — not proven
`node research/fetch_oi_years.mjs && node research/crowd_oi_test.mjs` (Binance BTCUSDT hourly open interest from data.binance.vision daily metrics).
Squeeze long = price up and OI down over the prior 3 h. Unseen: squeeze longs -$45 (380) vs other longs -$13 (382); skip filter better 4 of 6, worst -$36
(bar -$15), beats random 67% (bar 90%). Holdout Jun-Dec 2026 (also skipping flush shorts): +$175 vs +$65 but first half worse; flush shorts +$23. Re-check on new data only.

## 15-minute rounds: the turn-back call during a market-wide run `next_all/run_test.mjs` (Dec 26, v13.37) — not proven
`node research/kalshi15_own/fetch_coin.mjs <COIN> <folder>/<COIN> 62` for the nine coins, then `node research/next_all/run_test.mjs <folder>` -> `data/next_run_test.json`.
Run = 7+ of 9 coins went the same way 3 rounds in a row (296 of 4,774 rounds, Nov 6 - Dec 26). Bar fixed first: 500+ bets, +1.0c, all 3 thirds up, t >= 3 per round.
Turn-back call after a big move: right 56.9% (540 bets), paid 52.8c, +2.0c per $1 pooled, thirds -4.7 / +9.7 / +2.8, per round -2.2c, t -0.6 -> FAILS.
Betting WITH the run: right 44.2% (2,297), -5.9c, t -2.7. Grade A outside a run +0.4c. Live paper record at Kalshi's real ask: `board.nx.runRec` (scripts/next_all.mjs).

## nba_prob/third_season_test.mjs — a third season + the model's weak spots (v13.38, Dec 27)
`node research/nba_prob/third_season_test.mjs` (about 8 minutes, 5 variants side by side; weekly in learn.yml when data/sports/prob_third.json is 6+ days old).
Data: `data/sports/tracker/history_2024.json.gz` = every 2024-25 game (`FILE=data/sports/tracker/history_2024.json.gz FROM=2024-10-22 TO=2025-06-23 SEASON=2024-25 node scripts/history_backfill.mjs`).
Part A: live model (2 seasons) vs the same model that also learned from 2024-25, same days and lines, Dec 1 2025 -> now, refit every 7 days, 6 periods.
Rule (fixed before the run): both errors lower in every period, best 20% of board legs not worse by more than 0.5 pt. Dec 27: PASSED 6 of 6
(squared error 0.17070 -> 0.17034, best 20% 82.9% -> 83.1%, board rule 73.9%). A pass only starts a new-days trial (scripts/prob_third.mjs, same RULE as
the input trials); the live model reads the older season only when that trial ends 'on' (prob_rows.mjs modelRows).
Part B: inputs `po` (playoff game for a bench player) and `ss` (first games of a season) on 3 seasons, same rule. Dec 27: po 4 of 6 (playoff bench lines
called 80-90% hit 80.5% -> 86.1%, but May 20 - Nov 14 got worse), ss 1 of 6, both 3 of 6: NOT KEPT. These two are tested here only (not in inputs_test.mjs).

## Crowd: only flips on an above-normal-volume bar `crowd_volume_test.mjs` (Dec 28, v13.46) — rejected
`node research/fetch_crowd_years.mjs && node research/crowd_volume_test.mjs` -> crowd_volume_results.json. World idea (breakout volume confirmation),
rule fixed before the run: skip a Crowd entry when the flip bar's 15m volume is under the average of the 20 bars before. Unseen Jun 2023 - Jun 2026,
live Crowd 1,213 trades -$39 a trade, $30/BTC. VOL: kept 888 at -$29, skipped 325 at -$66; periods -18 / -19 / +60 / -48 / -81 / -60 (better 4 of 6),
worst period -$55 vs live (bar -$15), skips worse than random 71% (bar 90%): fails. x1.5 version (shown only) 3 of 6, worst -$163. Buckets by volume
show no steady order (1-1.5x is the only plus bucket, +$26). Jun-Dec 2026 (seen): kept +$60 vs skipped +$41.

## Crowd: wait one bar to confirm the flip `crowd_confirm_test.mjs` (Dec 29, v13.53) — rejected
`node research/fetch_crowd_years.mjs && node research/crowd_confirm_test.mjs` -> crowd_confirm_results.json. World idea (the "second close" whipsaw filter).
Rule fixed before the run: enter only if the next 15m bar keeps the Supertrend on the new side, at that bar's close. Unseen Jun 2023 - Jun 2026
(data re-fetched Dec 29): live 1,213 trades -$39 a trade (reproduced); C1 1,211 trades **-$51** a trade, periods -48 / -61 / -47 / -122 / -5 / -24
vs -36 / -35 / +16 / -116 / -26 / -30 (better 2 of 6, worst -$63), 0% vs random drops. Only 3 flips turned back after one bar, so it is
really "enter 15 min later", and that costs about $12 a trade. Jun-Dec 2026 (seen): +$49 vs +$60. **Fails.** Lesson: Crowd's whipsaws last
several bars, not one; the first bar of the move is part of the edge it has.

## Crowd shorts vs the 4h trend / NY hours `crowd_short_trend_test.mjs` (Dec 28) — both rejected
Asked by the 4:52 AM market watch (live: 7 shorts against the 4h uptrend since Dec 18, 1 won). Unseen Jun 2023 - Jun 2026, live Crowd, $30/BTC.
S4 (skip shorts unless 4h Supertrend down or 4h lower lows): kept -$23 vs -$39, skipped 218 at -$110, but 3 of 6 periods, worst -$33, 88% vs random: fails.
NY (skip shorts 8am-4pm ET): kept -$30, 4 of 6, worst -$28, 74%: fails. Jun-Dec 2026 (seen): the skipped shorts made +$92 / +$212 a trade.

## calls15/ (Dec 28, v13.51): the commodity / currency / rate calls at Kalshi's real price
`node research/calls15/test.mjs` (nightly in learn.yml) -> `data/calls15_test.json` + cache `data/calls15_cache.json.gz`. Replays the server's own
call (scripts/calls15.mjs ownRead + follow rule, frozen 1:15 before the round) on Yahoo 1-minute candles, buys the called side at Kalshi's price
after the round's first minute + fee, grades on Kalshi's result. Two feeds: 'live' (futures 10 minutes late, what the server has) and 'fast'
(to the minute). Bar fixed first: 500+ bets, +1.0c, 3 thirds up, t >= 3 per round. First run (Dec 6 - Dec 29, 1,405 rounds, 18,856 bets):
every call -2.8c (right 51 of 100, needed 54, t -5.4); commodities -3.2c, currencies -2.3c, grade A -1.0c; other side -4.5c; fast feed
commodities -2.9c. NO EDGE; a faster feed would not fix it. Not judged, shown only: currencies after a big move +1.9c (904 bets, t 0.5, middle third -3.6c).
