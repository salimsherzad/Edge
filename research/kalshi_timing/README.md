# Kalshi timing test (Salim's 12/8-minute pattern) + real-price check of the zone Lab

Run in order (no keys needed; Kalshi's public API):
1. `node list.mjs`: settled KXBTC15M markets since Aug 1 (history starts Sep 27, 2026).
2. `node candles.mjs`: 1-min Kalshi yes ask/bid for every market (~6,400 markets).
3. `node test.mjs`: timing pattern at REAL Kalshi prices, fee rounded up per contract, thirds, normal vs wild.
4. `gunzip -k ../data.json.gz && node zones.mjs && node test2.mjs`: zone bets joined with real Kalshi prices.

Dec 4 result (5,719 markets, 60 days):
- The pattern is real: leader at 12 AND 8 min left wins 75-78%. But Kalshi charges ~78c for it then, so it loses 1-5c a bet in every third.
  Buying at 5 or 4 min left or on the "dip and return" is no better. Normal vs wild doesn't change it.
- Zone bounce (the current $2 Lab rule) at real prices: 42-46% won at ~46c, -2 to -6c a bet in all three thirds.
  The 57/52/51% in kalshi15_test.mjs scored Coinbase bars at an assumed 50c; real Kalshi prices already move with the zone.
- Nothing tested beats Kalshi's price in every period. Data files (markets.json, candles.json, zones.json) are not committed.

## Wait-for-the-dip version (`node test3.mjs`, Salim's refinement)
Favored side = the one leading at 12 AND 8 min left; then wait (until 1 min left) for its price to come down to 60 / 55 / 50c and buy.
- Dips to 60c or less happen in ~28 windows a day, but the favored side then wins only 38-48% while costing ~46c: -2 to -10c a bet, every third.
- A resting limit at 60c fills more often (50-56% won at 60c) and loses more. 55c and 50c, the 4-min cutoff, and normal vs wild are all negative.
- Why: when the favorite gets that cheap, it is usually because price really turned, not a quick test. Kalshi's price tracks the true odds.

## Dip at 6-4 min left vs our own signals (`node zones.mjs && node test4.mjs`)
Favored side (leading at 12 and 8 left) dips to 70 / 60 / 50c between 6 and 4 min left; split by normal/wild, zone, 15m/1h trend,
session (NY time) and how strong the favorite was at 8 left: 69 combinations.
- None made money in all three periods. Most lose 3-6c a bet.
- Best: London session (3-8am ET), dip to 50c or less: +6c / -3c / +11c a bet (191 bets, about 3 a day). Among 69 tries one this
  good can be luck, so it is a candidate to WATCH on the demo, not a rule.
- Oct-Nov (middle third) lost for nearly everything.
