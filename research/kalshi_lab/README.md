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
