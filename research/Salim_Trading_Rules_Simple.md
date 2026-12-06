# Salim's Trading Rules, in plain words (57 rules, grouped)

Practice and demo money only. Nothing here is proof of profit.

## 1. When to enter (all must be true together)
1. Wait for a signal AND continuation: the next candle must move the same way with real size and volume. No continuation, no trade. (Rules 1, 24, 26, 30, 51)
2. Wait for a supply or demand zone to BREAK. Do not enter at the zone, and do not guess a bounce. (Rules 22, 27, 34)
3. Order flow agrees: real buy pressure vs sell pressure points your way (about 1.5 times stronger). Mixed or 50/50 flow means no trade. (Rules 22, 27, 38)
4. Several time frames agree (15 second, 1 minute, 3 minute, 15 minute). (Rules 2, 27)
5. Count the confluences (11 checks). A or B grade only. C grade (3 of 11) is skipped or very small. (Rules 43, 44, 46)
6. Skip coin flips (price near 50c and price right on the price to beat). Skip accumulation and slow, hesitating markets. (Rules 23, 28)
7. Skip when price is trapped between a close supply and demand zone. (Rule 38)

## 1b. Supply and demand zones, live (Salim, Dec 6)
- Zones are recomputed live from Coinbase candles about once a minute on 4-hour, 1-hour and 15-minute charts (app: "Zones by timeframe (live)" card; robot: every 30 seconds).
- Each timeframe shows its trend (Supertrend) plus its nearest unbroken demand and supply. A zone that price CLOSES through is gone; a broken supply often turns into demand (and the reverse).
- Rules signal: "Not into a zone" is one of the 11 checks: no LONG straight into the nearest supply, no SHORT straight into the nearest demand.
- Wait for the break, don't guess the bounce (rule 2): a close through a zone with continuation is the entry, not the first touch.
- To test next (Dec 6 market watch): Zone trades against the 15-minute trend lost twice in a row on Dec 6 (both shorts while the 15m trend was up). Test skipping or half-sizing them on 6 months of data before changing the robot.
- The market watch (every 2 hours) writes the 4h/1h/15m bias and key zones into data/market_brief.json; the app shows it as "Market watch".

## 2. Price and time
8. Buy between 60c and 75c. Above about 85c is "expensive", and tiny longshots are the lottery trap. (Rules 21, 49)
9. Time matters (theta): enter in minutes 5-10 of the 15 minute market, never late. (Rules 21, 39, 49, 56)
10. Check distance to the price to beat. Far behind with little time left needs violent momentum or skip. (Rule 39)
11. 15 minute markets only. 5 minute markets are coin tosses. (Rules 32, 49)
12. Possible is not probable: our probability must be above the price paid. (Rule 31)

## 3. Size and risk
13. The stake is the stop loss. Only bet what you can lose 100%. (Rules 19, 52, 57)
14. Never put everything in one trade. Bigger when confident, smaller when unsure, for example $100, $50, $25. (Rules 33, 52)
15. No doubling down to chase losses. Adding once after a clear zone rejection is paper-test only. (Rules 20, 29, 43, 45)
16. Do not overtrade. Max 6 bets an hour and 25 a day. After a good day (+$40) or bad day (-$30) stop. (Rules 19, 53, 56)
17. Do not flip sides in the same market (no ping pong). (Rule 42)

## 4. Exit
18. Take profits. "You can't go broke taking profits." Use limit sells at a target (examples seen: 55c, 70c, 74c, 77c, 80c, 93c). (Rules 3, 25, 28, 43)
19. Your own wish is to hold to 96-100c. My test result is that selling at 85c wins more often but does not turn a losing rule into a winner. Both are tested. (Rules 25, 37)
20. Do not let chat talk you into holding or cutting. (Rules 25, 55, 57)

## 5. Context
21. Sessions: New York 9:30am-4pm ET, Asia 4pm-12am, London opens 12am. Be careful at session opens. (Rules 40, 48)
22. Weekends are slow and thin. In a downtrend, the Down side has more continuation. (Rules 35, 50)
23. Zones weaken each time price tests them. (Rules 22, 45)

## What the robot does right now (Dec 6)
- Live on paper/demo: price 60-75c, minutes 5-10, break + momentum + continuation + flow, one side per market, 6/hour and 25/day cap, daily lock, real Coinbase order flow logged (K14 needs 1.5x flow).
- Runs around the clock. K11, K12, K14 are evening only (best in testing). K13 runs at any hour.
- Not built yet: 10-second candles, zone touch counts, rejection zones, fair value gaps, confidence-based stake, limit sell exit in the robot.

## What the test said
All rules as one gate over 62 days of real prices lost 1-4c per bet at all hours. Evening only looked good (+7c) but faded in the last two periods. We need 150+ forward bets before any real money.
