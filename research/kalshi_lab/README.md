# Kalshi lab: keep searching for a rule that beats Kalshi's own price

Salim (Dec 4): keep combining market structure, trend, supply/demand zones, distance from the line, buy/sell pressure and timing
(his 12/8-minute pattern), including cashing out at 85-90c, and find WHEN each works. This folder does that every night.

Run (no keys): `node research/kalshi_lab/fetch.mjs && node research/kalshi_lab/features.mjs && node research/kalshi_lab/forward.mjs && node research/kalshi_lab/search.mjs`
- `fetch.mjs`: settled KXBTC15M markets + Kalshi 1-min yes ask/bid + Coinbase 1-min BTC (starts from data/*.json.gz, fetches only new).
- `features.mjs`: per market and decision minute: Kalshi prices, distance model (how far BTC is from the line vs recent volatility),
  last-5-min buy/sell pressure, 3-min momentum, 15-min/1-hour trend and zone at the open (closed bars only), session, normal/wild.
- `rules.mjs`: the rule language (who to back, extra condition, minutes, price band, model edge, cash-out at 85/90c or hold). Real ask prices, fee rounded up, sells at the bid.
- `search.mjs`: ~22,000 combinations. Passes only if it makes money in 4+ of 5 periods, overall and in the newest quarter. Writes last_search.json.
- `forward.mjs`: grades the FROZEN rules in candidates.json only on markets after their freeze date. READY for demo = 150+ forward bets,
  positive after fees, positive in every forward fortnight.

Dec 4 result (5,721 markets, Oct 5 - Dec 4):
- Luck check: rules that back a RANDOM side pass the 4-of-5 bar 4% of the time; 2.6% of the searched rules passed. So most survivors are luck.
- One family has a logical shape. At 3-4 min left with the price 30-60c, back the side where the 15-min trend AND the last-5-min pressure agree:
  +5.1c/bet over 647 bets (trend alone +1.7c, pressure alone +2.2c, the two disagreeing -1.2c, random side -2.0c).
  The same at 6-5 min left loses (-4.3c). Adding the 12/8-minute leader makes it worse (-6.0c).
- Frozen as K1-K5 in candidates.json on Dec 4. None is proven until the forward test says READY.

## Dec 4, run 2: does Kalshi lag Bitcoin? (no)
New feature `kmom` (Kalshi price move over the last 2 min) and filters `kalshi lags` / `kalshi agrees`.
- Back the buy/sell pressure when Kalshi has NOT moved yet: +0.4c (lost in 3 of 5 periods). At 8-10 or 5-6 min left: -3.6c / -3.3c.
- K1 plus "Kalshi lagging": +1.2c, worse than K1 alone (+5.3c). Kalshi reprices fast; the lag idea is rejected.

## Dec 4, run 3: Salim's timing by time of day, weekends, calm markets; favorite/long-shot bias
- 12/8-min favorite (buy at 8 left, or on the dip to 60c/50c at 6-4 left), split by ET hour, weekday/weekend, normal/wild and combos:
  nothing wins in all 3 periods. Small pockets (weekend night +1.6c, 5-9am dip to 50c +2.8c, late night calm dip to 50c +2.0c) each lose one period.
- K1 holds across slices: wins all 3 periods overall, weekdays, normal AND wild markets; best 4-8pm (+11.0c) and 8pm-12am (+9.4c); weak 5-9am.
  Frozen K6 = K1 limited to 4pm-12am ET.
- Favorite/long-shot bias (buy 3-10c long shots, 10-25c, 75-90c or 90-97c favorites at 8/5/3/2 min left): none positive in all periods
  (best +0.5c). Kalshi's BTC 15-min prices show no such bias.

## Dec 8: Salim's "house side" idea (house_side_test.mjs, 6,774 markets Sep 27 - Dec 8)
Idea: Kalshi/Polymarket close the market on the side that pays them least (the expensive side / the side that led longest), and BTC
"blows up" that way at the end. Test: buy that side at the real ask (fee included) and see whether it wins MORE than its price says.
- Expensive side at 12/10/8/6/5/4/3/2/1 min left, by price 50-97c: wins almost exactly as often as its price (e.g. 70-80c at 5 left:
  74.3% won at 74.8c; 80-90c at 8 left: 83.9% at 84.4c). After fees nearly every cell loses 1-5c/bet.
- Side that led EVERY minute: 80.6% won at 81c (8 left), 87.7% at 88.6c (5 left), 92.5% at 93.4c (3 left): no extra wins.
- Salim's 65/70/80c thresholds at 8 and 5 min left: -0.5 to -2.1c/bet.
- Last 2 minutes: the favorite lost 10.2% of the time vs 9.8% priced: no late push toward the favorite.
- After the close, BTC kept going the settled way in the next 15 min only 48.3% of the time: no "blow-up" in that direction.
- By ET hour: favorite 60-90c at 5 left loses money at every hour.
- Note: Kalshi is an exchange; each YES has a matching NO bought by another trader, so winners are paid from losers' money and Kalshi
  earns the fee either way. Results follow an outside BTC price index, which matches the "no bias" numbers above.
- Only pocket: 90-97c side at 10 min left, +1.1c/bet (rounded-up fees), 558 bets, 4 of 5 periods positive. Frozen as H1 for the
  forward test; likely luck (1 of ~45 cells).

## Dec 12: BRK zone-break stream replayed (`brk_replay.mjs`, 6,869 windows, Oct 1 - Dec 12, 73 days; Kalshi history starts Sep 27)
The robot's BRK rules (v12.16) at Kalshi's real 1-min ask, fee rounded up, one bet a window, held. Runs every night (learn.yml) -> data/brk_replay.json.
- All: 6,166 bets (84.5 a day), won 64.2% at 64.5c = **-1.77c a contract**; thirds -0.71 / -2.47 / -2.11; day luck check t -2.96.
  Random side -2.03c, opposite side -2.29c. $100 at 10% a bet -> $0.96. One minute late: -1.81c. **NO EDGE.**
- Real zone break (A + B-break): 3,513 bets, -2.71c (thirds -0.54 / -3.03 / -4.46); the OPPOSITE side loses less (-1.42c).
- No break (B 4/4 + C): 2,653 bets, -0.53c (thirds -0.93 / -1.71 / +0.92). Grade C alone: 722 bets, 74.0% at 71.7c, +0.92c, t 0.6 (not proven).
- Vision's persistence rule (pressure + line two minutes running): 4,688 bets, -1.77c, all thirds negative. No help.
- No session, price band or entry minute is positive in all three thirds.
- Fidelity vs the live robot on Dec 12: same call in 9 of 11 windows, entry price within ~1-8c. History has no trade tape, so
  "pressure" uses the 5-min candle pressure only.
- Kalshi lists no 5-minute BTC series (series list, category Crypto: only KXBTC15M fifteen_min, KXBTCD / KXBTC hourly).
