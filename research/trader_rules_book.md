# The Edge Desk Rules Book (draft, grows with every rule Salim sends)

Source: research/trader_rules.md (Rules 1-22, still growing). Practice and demo money only. One combined rule: every rule below is applied together on every decision.

## Chapter 1. The one combined decision
1. Pick the side early; wait for a zone break with momentum and continuation (never trade the bounce guess).
2. Entry price 60-75c. Skip above about 85c (expensive favorite), skip very low prices (lottery trap).
3. Enough time left (time decay): only minutes 5-10 of a 15-minute market.
4. Order flow agrees: buy-side vs sell-side pressure points the same way; choppy or mixed flow means skip.
5. Zones weaken with every test; count touches.
6. Grade the setup (confluence A/B/C); only A and B bet; smaller size when confidence is low or no clear zone.
7. Skip coin flips: price near 50c or price right on the price to beat. Check flow, levels, zones, distance to the price to beat, Up vs Down premium together (Rule 23).
8. A signal is not enough: decisive candles only (no limping), skip rangebound markets, skip when priced out above 85c (Rule 24).
9. Chart clock: 10-second candles for 15-minute markets, 5-second for 5-minute markets (Rule 26; our data is 1-minute, 10-second feed to build). Continuation is the most important rule: no continuation, no trade; but confirm fast, late confirmation costs entries.
10. Multi-timeframe agreement: 15s, 1m, 3m, 15m all point the same way = highest grade; one chart alone can miss moves (Rule 27). Never enter AT the level, only after the confirmed break. Even full agreement can lose, so size stays capped.
11. Accumulation (no momentum on any timeframe) = no trade; AI suggestions without confirmation are ignored; no counter-trend trade without a technical reason (Rule 28). Example exit: limit sell at 74c after entering near 63c, about +18%.
12. Scaling in: one add only, after a clear rejection at a zone, total capped at about 3x the first stake, paper-test only (Rule 29 won, Rule 20 lost: confirmation is the difference). Prefer slow, low-volatility markets.
13. The one rule (Rule 30): the next candle must move with real volume and velocity; hesitation or slowdown = no trade; high confluence with 50/50 flow needs strong follow-through; far from the price to beat, one contrary candle can cancel the setup.
14. Possible is not probable (Rule 31): compare our probability of crossing the price to beat with the ask; no edge, no bet. Chart feed vs settlement feed can differ, so keep a safety margin on distance.
15. Only 15-minute markets (Rule 32): more time to read levels and flow; 5-minute markets are coin tosses, kept off. Check the ticker before every order.
16. Stake ladder by confidence (Rule 33): A full stake, B half, unsure one fifth or skip. No full port, ever. Lock small profits before the final minutes; test against holding as ONE exit rule.
17. Demand zones can be sold straight through (Rule 34): the break with momentum is the trade, the bounce guess is not. His Polymarket partnership means his results are marketing, not proof.
18. Bear-market regime (Rule 35): liquidation loops feed continuation on the down side; trade 15-second momentum, not headlines; leave the last 20% of a move.
19. Shark Tank (Rules 36-37): skip boring setups without momentum or volatility. Exit targets seen: +8%, +18%, +66%, or hold; the data decides which one.
20. Zone trapping (Rule 38): between a close supply and demand zone, stand aside; early leans with 9-12 minutes left are not settled.
21. Grades by confluences met out of 11 (Rule 43): C = 3 of 11 (smallest size only), B middle, A high. No doubling down or chasing losses, ever. "You can't go broke taking profits."
22. Display A and B only; C is weaker (Rule 44). Trend alignment ON vs OFF is tested, not assumed.
23. Size ladder 1 : 2 : 4 (C : B : A), unit $5 on paper (Rule 52). No stop loss: the stake is the stop, so size it as a full loss. Never a 97c favorite for pennies.
24. Exit: hold to 96-100c or the result, versus take profit early with a limit sell (Rule 25: the $171 trade went +$26 to zero). Tested together as ONE exit rule (part limit sell, part hold). Never let anyone talk you out of the exit rule.

## Chapter 2. Risk
- The stake is the stop-loss: only money you can lose entirely. Never all capital in one trade ("full porting").
- No averaging down in live logic (paper test only, capped; allowed only after a zone rejection).
- Hard cap on bets: max 6 per hour, 25 per day (live in scripts/robot.mjs now).
- Losses are tuition; one loss changes nothing about the rule.

## Chapter 3. Status of each rule
| Rule group | Status |
|---|---|
| Price band 60-75c, time window minutes 5-10 | live in K-streams |
| Break + momentum + continuation + pressure | live (K11-K13) |
| Anti-overtrading cap | live (Dec 6) |
| Coin-flip skip, distance gate, Up/Down premium | to build (Rule 23) |
| Confluence grade, flow ratio 1.5x, zone touch count | to build |
| Limit-sell exit, half-hold split | to test |
| Sports tickets: same all-together idea | to build |

## Chapter 4. Honest numbers
K11 and K12 look strong (80-90% wins) but have too few bets to prove anything. Forward test needs 150+ bets. Nothing here is proof of future profit.

## Chapter 5. Test of all rules as ONE gate (Dec 6, 62 days, real Kalshi prices and fees)
Script: research/kalshi_lab/all_rules_one_gate.mjs. Gate = range break + momentum + continuation + flow + strong flow + 15m trend + 60m trend + strong candle + volume + edge over price + calm market, price 60-75c, minutes 5-10, caps 6/hour and 25/day. Only the minimum score and the exit were varied.
- All hours: every setting loses (-1c to -4c per bet; 3.7 bets/day at score 6+). More confluences did NOT help: score 9+ was worse (-7c) and had few bets.
- Exit: selling at 85c raises the win rate (68% to 76%) but does not fix the loss.
- Evening only (4pm-12am ET, found after the fact, so only a lead): score 6+ hold +7.4c/bet, 83 bets, 79% won. But it was positive in the first 3 of 5 periods (+11, +9, +21) and negative in the last two (-0.7, -4.4). The edge may be fading.
- Weekend vs weekday: no clear separation.
Verdict: the combined rules did not produce a proven profitable rule. Keep everything on paper/demo. No real money.
