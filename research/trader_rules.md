# Trader rules from Salim (Dec 6). All rules apply TOGETHER, to trading, scalping, Kalshi bets and sports.
Each numbered rule is one condition in the same combined decision. Ultron turns each into a testable condition, keeps ONE combined rule, and tests it on real prices with fees.

## Rule 1 (Salim, Dec 6; from the creator's video notes)
- Take quick, small profits (scalping) instead of holding; example: locked $5 profit on a $50 trade early. Small consistent profits avoid volatile reversals.
- Use an AI confluence tool: only take high-confluence signals, e.g. "A-grade" calls where 7 of 11 indicators align.
- Market mechanics: every 15 minutes there is a "price to beat"; bet whether Bitcoin closes above or below it.
- Supply zone = area with many sell orders; if supply > demand the price is unlikely to break higher (so no Up bet into supply). Mirror for demand and Down.
- Patience is ~90% of it: wait for confirmed signals, don't rush because the market moves.
- Reminder from the creator: not financial advice; most traders lose money.

## Rule 2 (Salim, Dec 6; creator's setup notes, Polymarket 15-minute Bitcoin)
- Watch several timeframes together: 10-second, 15-second, 1-minute, 3-minute, 5-minute, 15-minute.
- 10-second and 15-second charts give the quick scalping entries; the slower charts give the trend context.
- Patience: do NOT take the first trade after going live. First "sync up" with the market: is it choppy or clean? Skip choppy.
- Prefer HIGH volatility (clearer price movement).
- Market breadth: track how wide price moves this session ($5, $40, hundreds) and judge normal behavior from that (our "wild/normal" and distance-to-strike model).

## Rule 3 (Salim, Dec 6; creator's video notes)
- Scalp: take profit quickly rather than holding to the end. Volatile moves can swing a position fast (example: 90% to 50% in about a minute), so lock gains.
- Read supply and demand zones; wait for setup confirmation; never trade on emotion.
- Contract percentages are the potential value of the trade (a 70% contract = 70c per $1 payout).
- Safety: do not DM people from live streams (common scam).
- NOTE (Ultron): Salim also said "wait for 96-100% then cash out". Exit level is one condition to TEST (cash-out 90 / 95 / 97 / hold) on the combined rule; the exit is decided by the data.

## Rule 4 (Salim, Dec 6; creator's video notes)
- Scalping = enter and exit fast to capture small price moves. Long = bet up, short = bet down.
- Do not rush: wait for clear VELOCITY and CONTINUATION signals, then take profit quickly to avoid reversals.
- Risk: keep trade sizes small; only risk what you can fully lose.
- Exits: use a LIMIT order at a target price so the position closes automatically when that price is reached (robot: a resting sell at the target, not a manual market sell).

## Rule 5 (Salim, Dec 6; creator's video notes)
- Scalping = in and out fast. If price movement slows, the contract's value is "destroyed" (time decay), so speed and momentum are critical; do not hold when they fade.
- Sizing by conviction/velocity: clear momentum toward a supply or demand zone with high conviction may justify risking $50-$100 a trade (paper robot: small by default, scale up only on the strongest confluence and after the paper account has grown).
- A successful scalp = a signal + clear price continuation. Do not hold when both are not present.
- Setups: price hits a supply zone and FAILS to break -> short opportunity; if price persists and breaks through the zone, the trend likely continues the other way (up). Same mirrored for demand.

## Rule 6 (Salim, Dec 6; creator's video notes)
- His tool (Bucko) combines supply and demand zones, ORDER FLOW and momentum to guide decisions. Robot equivalents: our zones, buy/sell pressure (last 5 min taker flow), momentum.
- Prefers scalping: in and out fast, not holding.
- Wait for CONTINUATION and confirmation before entering; do not guess from the first move.
- Sentiment can flip fast (long to short); keep watching order flow and exit/skip when it flips.
- The same kind of market exists on Kalshi and Robinhood (our robot paper-bets Kalshi).

## Rule 7 (Salim, Dec 6; creator's video notes)
- Scalping like a spoon of ice cream: get in and out quickly; protects against sudden reversals (a 90% prediction can drop to 50% in about a minute).
- His "$100 account challenge": $100 grown to over $1,200 (his statement, unverified). He admits he once "full ported" (risked the whole balance) on one 5-minute trade and blew the account, then refilled it. => NEVER risk the whole balance on one trade (supports small paper sizing).
- Signal grades: only A and B grade signals are shown; C grade is hidden. Robot: a confluence score; bet only on A/B (high score), skip C.
- Safety: do not DM anyone from a stream chat (scam risk). Promo codes (e.g. a Polymarket bonus code) are sales links, not strategy.

## Rule 8 (Salim, Dec 6; repeat of rule 2 from another video, same setup)
- Layout: Polymarket to place trades, Bucko AI suite beside it.
- For 15-minute markets watch 10s, 15s, 1m, 3m, 5m, 15m charts; 10s and 15s charts give quick scalp entries.
- Do not take the first trade after going live: watch a few minutes first to judge (a) how the indicator is performing, (b) choppy vs clear movement, (c) how wide the market moves ($5, $40, hundreds).
- Same disclaimer: educational, not financial advice, significant risk.
- Robot: a "warm-up / market-state" gate (skip choppy sessions, use recent range as the volatility baseline).

## Rule 9 (Salim, Dec 6; creator's video notes)
- A signal alone is NOT enough: wait for market confirmation (continuation) before entering.
- Exit with a LIMIT sell at a target percentage (example: 89%) so profit locks automatically.
- Split the position: e.g. $100 with a profit-taking limit sell + $100 held "naked" (no target) to capture more if the trend continues.
- Always lock profits before the close; reversals can erase gains fast (example: 93% falling to 66% with minutes left).
- Robot test ideas: half the stake exits at a limit (~89-95c), half holds to expiry; compare against all-hold and all-limit on the combined rule.

## Rule 10 (Salim, Dec 6; creator's video notes)
- Problem he names: "hyperscalping" on 10-second charts gives small quick profits, but ONE loss often wipes out the gains (account stuck at $1,200 in that video). => loss size vs win size must be controlled (small stakes, no oversized bets, a hard stop-out rule).
- 1-minute charts: cleaner data and more reliable demand-zone call-outs, but slower to react.
- Hybrid (from a viewer): 10-second chart TRIGGERS the entry, 1-minute chart gives the EXIT points (e.g. short entered on the 10s chart, cashed out for +$14 as price hit a 1-minute demand zone).
- He trades 15-minute markets but does not use 15-minute charts (too slow).
- No fixed rules on very short trades (a 2-second trade shown is not a rule): he takes profit when the move feels sufficient or an indicator signals a bounce.
- Robot: entry trigger on seconds/1-minute data, exit at the next 1-minute opposite zone or the target limit; test against hold.

## Rule 11 (Salim, Dec 6; creator's video notes)
- Start every session by OBSERVING without trading: read multiple timeframes (10s to 15m), find supply and demand zones, see if price is "shy" (rejected) or finding support, and gauge the session's volatility (past 15-minute markets often move $100-$200).
- Tool = a "lean" (momentum direction) plus buy-side vs sell-side pressure. NOT a crystal ball: an extra layer of confidence; the data is often a "mixed bag" -> if order flow is mixed, WAIT, do not trade.
- "Shark Tank" rule: a signal is only a pitch. Require continued momentum and velocity (confirmation) before putting money in.
- Scalping over long holds.
- Risk: no traditional stop-loss on Polymarket; instead SMALL position sizes, mentally accepting a total loss of the stake, which also prevents overtrading.
- Robot: skip when pressure is mixed (|press| small), size small, accept stake-loss as the stop for 15-minute binary bets; baseline volatility = recent $100-$200 15-minute range.

## Rule 12 (Salim, Dec 6; same video as rule 10, extra detail)
- Hyper-scalping on 10-second charts: fast, high-frequency trades with 10-20% profit per move, but one bad loss wipes out many small gains (stuck at ~$1,200).
- 1-minute chart alternative: slower, cleaner, more stable.
- Hybrid (enter fast, exit slow): 10-second chart for entry, 1-minute chart for exit near demand/supply zones (example: short exited +$14 at a 1-minute demand zone).
- He trades 15-minute markets but does not use 15-minute charts.
- Very quick (2-second) trades are not a rule, just a reaction to being in profit early.
- His results are self-reported; most traders lose money; educational, not advice.

## Rule 13 (Salim, Dec 6; creator's video notes)
- Long = bet up, short = bet down.
- Continuation: even with a signal, wait to see price move "with violence and conviction" in the signal's direction before entering.
- Tool maps supply and demand zones, FAIR VALUE GAPS, key levels, plus real-time order flow (buy vs sell pressure).
- SKIP example: he saw a short signal but never got continuation; market "boring", buyers "relentless" answering every sell, coin-flip behavior -> NO TRADE. Staying out was right because his criteria were never met.
- Robot: no trade when momentum/velocity is weak or when flow keeps flipping (coin flip). Add fair value gaps as a zone feature to test.

## Rule 14 (Salim, Dec 6; creator's video notes)
- No traditional stop-loss: the TRADE SIZE is the stop-loss. Only enter with an amount you can lose 100%. "Marathon, not a sprint", stay alive.
- Confidence-based sizing: lower confidence = smaller entry.
- Drawdowns: when a trade goes against him he may "weasel out" by ADDING to the position (averaging down) to lower cost basis if he thinks momentum may shift.
- Check overall sentiment (buy-side vs sell-side pressure) before entering.
- Limit sell orders set right after entry to secure profit (or limit loss) automatically.
- NOTE (Ultron): averaging down is the one rule that can turn a small loss into a big one. TEST it on paper separately (cap total stake per 15-minute market) before using it live; never on real money without a hard cap.

## Rule 15 (Salim, Dec 6; creator's video notes)
- Skip the first trade you see: gauge market speed and volatility first.
- Take profits when they appear ("you can't go broke taking profits").
- His tool is a CONFLUENCE CALCULATOR: market movement, order flow, volume, direction, for entry and exit; an indicator plus an "oracle" for live data.
- Demand and supply zones = where price may bounce or get rejected.
- 10-second Bitcoin chart for fast short-term action (intense).
- Example: a short signal with 6 of 11 confluences hitting, while watching buy-side vs sell-side pressure and reactions at liquidity levels. (Earlier rule: A-grade = 7 of 11; so 6 of 11 is below A.)
- Robot: build an 11-point confluence score (zone, trend, momentum, continuation, pressure, volume, volatility, price band, session, news, structure); bet only at A/B (about 6-7 or more of 11), skip C.

## Rule 16 (Salim, Dec 6; creator's video notes)
- Trade the 15-MINUTE Bitcoin market, not the 5-minute one. 15 minutes gives wiggle room: he has been wrong for the first 6 minutes and still finished profitable, impossible in a 5-minute market.
- 5-minute markets are "dirty, nasty, messy": prices can swing 14% -> 60% -> 1% inside one minute.
- He once "full ported" (whole account) on a 5-minute trade and lost it. 5-minute only rarely, small, and for fun ($5 scalp for +$1).
- Robot: only the 15-minute market (KXBTC15M); no 5-minute markets.

## Rule 17 (Salim, Dec 6; creator's teaching video on supply and demand)
- Price follows supply vs demand: lots of supply and little demand pushes price DOWN; scarce supply and big demand pushes price UP.
- Supply zone = price level with heavy selling interest; demand zone = price level with heavy buying interest.
- Live example: price hits a demand zone, but there is far more supply than demand there, so the zone FAILS, price breaks through and craters; his tool calls this a SHORT. (This is the zone-break rule: a demand zone that breaks = short; a supply zone that breaks = long.)
- Robot: zone BREAK with continuation = trade in the break direction; zone that HOLDS and rejects = trade the bounce. The data decides which fires in which context.

## Rule 18 (Salim, Dec 6; creator's video notes)
- The question before EVERY trade: "Is the buying stronger than the selling?" (order flow). The tool is a confluence calculator showing current activity and the WHY.
- A zone gets WEAKER every time price hits it, until it breaks (count the touches: more touches = more likely to break).
- Wait for continuation after a zone break.
- Examples: clear trend = e.g. $643K of buying blasting through a supply zone; equilibrium = e.g. $135K vs $144K (about 50/50) = coin flip, NO trade; reversal = momentum runs out, e.g. a long rejected by a $100K wall of selling.
- Risk only what you can lose completely; this lets you hold through drawdowns while the thesis plays out.
- Robot: flow ratio gate (buy:sell near 50/50 = skip; strong imbalance in the trade direction = go), zone touch count (we already have "held Nx" in zones), wall/rejection check.

## Rule 19 (Salim, Dec 6; creator's video notes)
- "Entry is the stop-loss": invest only what you are 100% willing to lose; no traditional stop. Prevents emotional trading.
- Risk management is 90% of trading: small sizes aligned with what you can comfortably lose.
- If you feel fear, the size is too big: cut it a lot and treat the money as already lost the moment the trade opens.
- Go smaller ($50 instead of $100) when confidence is low or when a clear supply/demand zone is missing.
- Losses are "tuition". Do not panic-sell a good trade at a small loss; that comes from over-leveraging and overtrading.
- Discipline: avoid overtrading; be mentally ready for a full loss on any single trade.
- Robot: size by confluence grade (A bigger, B smaller, C none; no clear zone = half size); a hard cap on trades per hour/day (anti-overtrading); the stake is the max loss.

## Rule 20 (Salim, Dec 6; creator's video notes: a LOSING trade)
- Wait for clear momentum and a zone break before entering (supply/demand zones, Bucko signals).
- Example: Down $100 at 69c after sell pressure + demand-zone break. Small profit first, limit sell at 77c to lock gains.
- Market failed to drop, challenged the supply zone, trade turned against him.
- He doubled down: second $100 at 39c, average about 49c. Market never delivered; full loss, first "L" of the night.
- Lessons: even a strong win rate has losses; only trade money you can lose entirely; adding to a loser makes losses accelerate fast.
- Robot: count losses as normal; if price falls back through the entry zone, exit rule or accept the loss; averaging down is paper-test only with a hard stake cap (default OFF); record a limit-sell target at about +8c.

## Rule 21 (Salim, Dec 6; creator's video notes: favorites, lottery, time decay)
- Entering when already heavily favored (72-80%+) is expensive: poor risk/reward, BTC can be volatile or manipulated. Matches the 60-75c entry band; skip above ~85c.
- Lottery trap: do not buy 2c-type longshots hoping for a huge payout; markets rarely flip in the final minutes. Set a minimum entry price (about 55c) and no late-minute longshots.
- Time decay (theta): as the 15-minute clock runs down it gets harder to reach the price to beat; if momentum slows, a long position loses value fast. Require enough minutes left and the needed move vs remaining time.
- Avoid chasing; pass when risk outweighs reward or momentum is missing.
- Use buy-side vs sell-side pressure; if volume/conditions are not there it is not a high-quality trade.
- No "full porting" (all capital in one trade).

## Rule 22 (Salim, Dec 6; creator's video notes: zones + order flow)
- Supply zone = many sellers (price tends down); demand zone = many buyers (hold/bounce).
- Zones weaken every time they are tested; repeated tests raise the chance of a break. Robot: count touches per zone, break odds rise with the touch count.
- Order flow: buy-side vs sell-side pressure shows sentiment. Match zones with flow before entering.
- Examples: $170K buy vs $90K sell broke a supply zone (about 1.9x); a demand zone held on $261K buy pressure.
- Short scalp: break below a demand zone with enough momentum, enter and exit quickly.
- Robot: zone break + flow ratio (buy/sell about 1.5x or more in the break direction) + momentum, all together.

## Rule 23 (Salim, Dec 6; creator's video notes: the checklist for a non-coin-flip)
- Tools: TradingView + Bucko indicator (zones), Bucko Oracle (order flow), Bucko HQ (AI analysis).
- Some markets are 50/50 coin flips: do not over-analyze, skip them (price near 50c and price near the price to beat).
- If not a coin flip, check ALL: (1) one-sided order flow, (2) key levels vs free trend, (3) supply/demand zones, (4) distance from price to beat, (5) premium of Up vs Down.
- Live example on the 5-minute market: BTC breaks a supply zone, decide if it continues or meets resistance.
- Robot: coin-flip filter (|pUp-0.5| small and distance under ~0.3 sd = skip), distance-to-strike gate, Up/Down price gap check, 5-minute markets as a later test.

## Rule 24 (Salim, Dec 6; creator's video notes: continuation, price to beat, patience)
- A signal alone is not enough: require continuation/momentum, decisive candles. No "limping" weak indecisive candles.
- 15-minute market = will BTC finish above or below the price to beat.
- Supply zone = many sellers, low demand, price down; demand zone = many buyers, price up.
- Skip when the market is rangebound or when the price is too high (priced out at 85%+), even with a signal.
- Patience is a muscle: wait for ideal conditions.
- Robot: candle-body strength gate (last 2-3 one-minute bodies above a fraction of ATR), range filter, 85c hard ceiling (already 75c).

## Rule 25 (Salim, Dec 6; creator's video notes: scalp definition, profit discipline, the $171 lesson)
- Scalp = quick short trade: watch, wait for a signal, small size, exit as soon as profit is there.
- Creator takes profit immediately rather than holding to the end; avoids losses when markets flip.
- "Picking up pennies in front of a steamroller": works only with high accuracy and caution.
- Use limit orders to automate exits at a set percentage.
- Hold time depends on time left and distance from the price to beat; no magic ratio.
- $171 lesson: held against his judgment, was +$26, market flipped, went to zero. Do not let others talk you into holding; follow the exit rule.
- CONFLICT to test, not guess: Salim's Kalshi rule says hold to 96-100c, this rule says take profit early. Test both as ONE exit rule: limit-sell part at a profit target, hold the rest, on the 66 days of data.

## Rule 26 (Salim, Dec 6; creator's video notes: continuation rule, timeframes)
- Most important: after a signal, wait for clear continuation with momentum; no continuation = stay out.
- Timeframes: 5-second charts for 5-minute markets, 10-second charts for 15-minute markets.
- Watch how price reacts at demand zones; if it fails to break through, trend may reverse; wait for confirmation before entering.
- Tools: Bucko indicator = confluence calculator (direction); Oracle = order flow, buy vs sell pressure.
- Examples: $50 entry on a clear continuation aiming for about $5 (10%). Waiting too long for confirmation also missed entries or lost to slow reaction: the cost of patience is real, test the confirmation delay.
- Robot: add a 10-second price series for 15m markets (we only have 1-minute now), confirmation window limit, $50-style small size at about 10% target.

## Rule 27 (Salim, Dec 6; creator's video notes: order flow at supply, Oracle upgrade, accuracy)
- You cannot know demand strength at a supply zone for sure; use order flow (buy vs sell pressure) for an educated read.
- Do not enter exactly at a key level; wait for a confirmed breakout through it.
- Oracle upgrade: order flow shown with 15-second, 1-minute, 3-minute and 15-minute charts for easy multi-timeframe alignment. A single 10s chart missed a $200 BTC drop that the 15s chart had flagged as a B-grade short.
- Reads are not infallible: flow can lean down while price rises, and even 3 timeframes agreeing can fail.
- Strong signal = 15s, 1m, 3m all agree (high confidence long).
- Robot: multi-timeframe agreement count (15s/1m/3m/15m) as part of the grade; B-grade is tradable (smaller size); no entry at the level itself, only after the break.

## Rule 28 (Salim, Dec 6; creator's video notes: a won scalp with a limit exit)
- AI can say long and short; ignore it without confirmation. Accumulation phase with no momentum on 15s/1m/3m/15m = no trade ("I need to be convinced").
- Watch how price reacts to pre-defined supply/demand zones; enter only after the demand zone clearly broke down.
- Example: $50 Down, limit sell at 74c, +18% (about $9).
- No counter-trend scalp on a green candle without a technical reason; ignore chat suggestions.
- Robot: accumulation/range detector = skip; limit-sell about +18% target tested as part of the single exit rule (Rule 25); no counter-trend trades.

## Rule 29 (Salim, Dec 6; creator's video notes: scaling in at a supply zone, won)
- $50 Down first. Stayed patient when it moved against him (no panic sell), only money he can lose entirely.
- Price approached a supply zone; after a clear rejection he added $99 to lower the cost basis, then price fell, limit sell, +$31.
- Prefers slower, less volatile markets for this approach.
- Scaling in is allowed ONLY after a rejection at a zone, never blind. Contrast with Rule 20 (doubling down with no confirmation lost everything).
- Robot: paper test of "add once after zone rejection", cap total at about 3x the first stake, volatility filter (skip wild markets), compare with and without the add on the 66 days.

## Rule 30 (Salim, Dec 6; creator's video notes: the one rule)
- The one rule: AI gives long/short calls, but enter only on continuation: the next candle moves with significant volume and velocity.
- Scalp, do not hold; never trade slowdowns or hesitations in price.
- Focus on supply/demand zones for reversals or breakouts; confluence calculator = order flow + volume + directional pressure for entry and exit.
- Calls are not guarantees; watch for confirmation.
- High confluence with 50/50 order flow needs strong follow-through to be viable.
- When price is far from the price to beat, one contrary candle (green) can cancel a short.
- Robot: continuation test = next 1-minute candle volume above the recent average and body above a fraction of ATR; skip if flow is near 50/50 unless follow-through is strong; distance-to-strike matters against one contrary candle.

## Rule 31 (Salim, Dec 6; creator's video notes: possible vs probable)
- Core question of every 5/15-minute market: can price cross the price to beat in the time left?
- Possible is not probable: never take a low-probability trade just because a tool says long/short. Robot already has pUp (normal model on distance, vol, time left): require edge = our probability minus ask price above a minimum.
- Scalps are volatile: one opposing candle can wipe the trade's value.
- Creator's chart uses Binance BTC/USDT for speed, so it differs from the market's reference price. Robot: our feed (Coinbase) vs the Kalshi strike source differ; always measure distance with the settlement-source gap in mind.
- Watching without a position builds understanding; no betting the house; be fast on reversals.

## Rule 32 (Salim, Dec 6; creator's video notes: a losing session, 15m vs 5m)
- He mis-clicked a $50 15-minute trade thinking it was 5-minute, held it and scalped the 5-minute market to recover. Robot: verify the market ticker and timeframe before every order (KXBTC15M only).
- Strong preference for 15-minute markets: more time to read levels, order flow, and recover from poor entries. 5-minute markets are "degenerate", a coin toss with one chance. Robot: 5-minute markets stay OFF.
- 10-second TradingView candles.
- Final trade: up about $25 at one point, did not cash out, went to zero; session loss about $49. Lesson = Rule 25: use the limit-sell exit so profits are taken automatically.

## Rule 33 (Salim, Dec 6; creator's video notes: sizing and profit-taking)
- Never risk more than you can lose entirely; large all-in sizes cause fear and emotional exits at a loss.
- Ignore audience pressure to full port. Size by confidence: $50 when unconfident, $10 when unconvinced (about 1/5 of the base).
- Scalp: quick small profits; "profit's profit"; locking $7 beats risking a flip in the final minutes.
- Losers are often "trading to trade": follow discipline, no overtrading.
- Robot: stake ladder by grade (A full $20, B $10, C/unsure $4, or skip); take-profit before the last minutes (tested with the single exit rule, Rule 25).

## Rule 34 (Salim, Dec 6; creator's video notes: zones sold through)
- Supply zone: big sell orders; with too little demand price falls. Demand zone: buyers active, but strong selling can "sell right through" it.
- Example: AI called a short; the Down price went 25% to 85% as BTC melted through a demand zone. Zone breaks with momentum move the price a lot (the payoff of waiting for the break).
- Note: he has a partnership with Polymarket (promotion), so his posted results are not independent proof. Keep the honest forward test (150+ bets) before real money.
- Robot: nothing new to add beyond zone break + flow; this rule confirms the break-and-continuation entry.

## Rule 35 (Salim, Dec 6; creator's video notes: bear market, 15-second momentum)
- Context: BTC fell from about $80K to $64K in a month (Fed, ETF risk-off, AI-bubble worries); ETF sells liquidate leveraged longs, which forces more selling (liquidation loop).
- Bearish trend still has volatility inside 15-minute windows = opportunity; use 15-second candles for short-term momentum, not broad sentiment.
- Keep the account alive; risk only what you can lose entirely.
- Waited while the indicator gave mixed signals; entered $50 Down once the short trend was confirmed; +$8; exited early and left the last 20% of the move.
- Robot: in a down regime the Down side has more continuation (tr60/tr15 trend filter already exists); leave the last part of a move; early exit again points to the single exit rule test.

## Rule 36 (Salim, Dec 6; creator's video notes: basics)
- Candle = a battle between buyers and sellers in that period (10-second chart: each candle is 10 seconds). Red = sellers in control, green = buyers.
- Supply/demand zones decide entry and exit: supply above demand = price falls, demand above supply = price rises.
- Order flow = the actual buy and sell orders; volume and velocity toward a zone help decide positioning.
- Background and tools (Bucko Oracle) are promotion; no new numeric rule.
- Robot: already uses candle direction, volume, zones. Nothing new beyond Rules 22, 26 and 30.

## Rule 37 (Salim, Dec 6; creator's video notes: 10s vs 1m, Shark Tank, 66% limit exit)
- Prefers 10-second charts for fast scalpable data; his AI indicators also work on 1-minute charts. Aligns timeframes (10s vs 15s) with a custom module to confirm trend before entry.
- "Shark Tank" selectivity: no boring setups without momentum or volatility.
- Trade: waits for momentum, short after a supply-zone break; limit sell at a +66% target; sentiment drifting back to 50/50 makes it a coin flip; target hit after the demand zone broke.
- Robot: limit-sell targets to test inside the single exit rule: +8%, +18% (Rule 28), +66% and hold to 96-100c; volatility/momentum gate to skip boring setups.

## Rule 38 (Salim, Dec 6; creator's video notes: 11 confluences, theta, zone trapping)
- 15-second candles; Bucko AI indicator = 11 confluences giving Long/Short direction (our 11-point score to build).
- Scalp, not hold: theta decay means one sudden opposite move can destroy the contract.
- Zone trapping: price often gets stuck between supply and demand; be careful near a level, rejection is common.
- Order flow check: heavy sell-side pressure favors Down.
- Remaining time: with 9-12 minutes left a lot can happen, so odds rarely jump to 90-100% early; do not assume an early lean is settled.
- Market later broke the demand zones down; ran out of volume and pressure at the close.
- Robot: no entry while price sits between a nearby supply and demand zone (trapped); require remaining-time-adjusted probability (pUp already does this).

## Rule 39 (Salim, Dec 6; creator's video notes: distance and time left)
- Two most critical checks before any trade: (1) distance from the price to beat, (2) time remaining.
- Over 14 minutes left = risky / only a scalp. Price far past the target with seconds left (e.g. $109 above, 50 seconds) = market is done; beware over-leveraging.
- Far under the target with 5 minutes left ($68 under) needs "violence" (very strong momentum); without it the trade is unlikely to win.
- Example reversal: a position went from 1% to 100% on strong momentum and a demand-zone break, so keep watching continuation.
- Robot: gate = distance in sd units vs minutes left (pUp already); do not buy the far-behind side unless momentum is extreme (tested on 66 days); minutes 5-10 only.

## Rule 40 (Salim, Dec 6; creator's video notes: London session, partial profit)
- London session is highly volatile ("terrifying"): do not overtrade or overleverage.
- Trade: $200 Down after a short signal; took partial profit at 80c, left $46 with a limit sell at 93c; then price reversed and two Long signals added gains; target hit.
- Sessions he names (ET): New York 9:30am-4:00pm, Asia about 4:00pm-12:00am, London opens 12:00am.
- Partial-exit pattern = confirms the single exit rule test: sell part at a target (about 80c), leave the rest with a limit near 93c.
- Robot: our session tags (Asia/London/NY/Eve) differ slightly from his; test his definitions too. London hours get reduced size and the daily cap applies.

## Rule 41 (Salim, Dec 6; creator's video notes: "scoop in, scoop out")
- Scalping = rapid in and out, like scooping ice cream; small quick profits, not big moves.
- Zones: when price hits a zone, enter depending on bounce or break; order flow (buy vs sell pressure) decides break vs reversal.
- Trade only money you can lose 100%. Slow steady compounding beats big high-risk flips. Stay emotionless, no greed; take small profits early.
- Hot take: keep a steady job for income so you do not trade out of desperation. (Applies to Salim: real-money trading should only use spare money.)
- Polymarket "cash out" button secures profit before close (our equivalent: limit sell / sell at bid).
- Robot: compounding rule = stake a fixed small percent of the paper balance, never martingale.

## Rule 42 (Salim, Dec 6; creator's video notes: dips, old calls, ping pong)
- Scalping leaves profit on the table; it suits his active style.
- Buy the dip: when the favored side pulls back (example: back to 66c) it can be a buy-and-hold for the rest of the 15 minutes, if the thesis is still valid.
- Riding an old call: if the thesis is still valid, an older signal can be held to the close.
- Indicator settings matter: 10-second chart, "requires bias alignment" OFF. Our rule: log the settings with every test so results can be reproduced.
- Careful with short calls when the price is far above the price to beat with little time left; a big move is needed to be a viable scalp.
- No "ping pong": do not keep flipping sides. Robot: one side per market, no reversal bet in the same market (K-streams already one bet per rule per market; add a cross-rule check).

## Rule 43 (Salim, Dec 6; creator's video notes: grades, exits, no doubling)
- "You can't go broke taking profits": small consistent profits over holding for the max.
- No doubling down, no chasing losses (calls it crazy and irresponsible). This overrides the scale-in idea in Rule 29: scale-in stays OFF in the live robot, paper test only.
- Raw indicator signal vs broader AI analysis are different; do not mix them up.
- Trade 1: $100 long near 50c, limit sell 55c, +$6.30. Trade 2: $200 short on a C-grade signal (only 3 of 11 confluences) near 79c, cashed out at 94c with about 2 minutes left, +$34. Do not full port a C grade.
- Grades: C = 3 of 11 confluences (tradable only small). The score ladder to build: A high, B middle, C 3 of 11.
- Fade the market only with order flow and zones backing it.
- Live example: Up spiked above 90c in the final seconds but settled Down by 3 cents: early cash-out wins. Supports an exit target around 90-95c instead of holding to 100 (conflicts with Salim's 96-100c: test both).

## Rule 44 (Salim, Dec 6; creator's video notes: the indicator's settings)
- 11 factors checked at once within a single candle give direction; each signal gets a grade (A, B, C).
- Bucko Map = supply/demand zones for targets.
- Minimum grade shown: default A and B only; C is weaker (turn on only for more volume).
- Require bias alignment: ON forces trades with the trend only; he keeps it OFF to trade both directions. Our test: run the combined rule with trend alignment ON and OFF and keep the better one.
- It is a tool for rapid data, not a blind signal: use a 10-second chart, wait for confirmation and continuation at key levels before entry or exit.
- Robot: grade = count of confluences met (of 11); live bets need A or B; C is paper-only at the smallest size.

## Rule 45 (Salim, Dec 6; creator's video notes: $100 to ~$1,200, scaling in)
- Trade only an amount you can lose 100%; consistent smaller profits, no home runs. Claims $100 to nearly $1,200 (his claim, unverified).
- Scale in when a trade goes against him to lower the average, exit at a small profit when price moves back. Example: $100 Down, down $64, scaled up to $150 total, cashed out +$6.82 after the demand zone broke.
- Supply zone weakens with each test. Signal came when sell-side pressure rose; wait for continuation and confirmation (Shark Tank mindset).
- Takes profit early despite chat criticism: "you can't go broke taking profit".
- Note: Rule 43 says no doubling down, this rule says scale in. They conflict; both stay OFF in the live robot. Paper test only: one add, capped, after a zone rejection, compared with no add.

## Rule 46 (Salim, Dec 6; creator's video notes: filtering signals, pump fakes)
- Tool is intra-candle, non-lagging: real-time analysis on 11 confluences plus zone map. Our robot reads on the minute close, so it lags more; a 10-second feed is on the to-build list.
- Never enter on the signal alone; wait for continuation and momentum.
- Filter out C-grade (3 of 11): low quality, though they sometimes win.
- Pump fakes: signal appears, price does not follow; avoided by requiring confirmation.
- Only risk capital you can lose fully.
- Robot: C = skip on live paper; pump-fake check = the next candle must continue in the signal's direction or the signal is void.

## Rule 47 (Salim, Dec 6; creator's video notes: setup and markers)
- 10-second chart with 11 real-time confluences; Oracle gauges short and long-term trend; order flow, multi-timeframe alignment and a "lean detector" give the current direction.
- Chart markers: supply zones, demand zones, rejection zones, fair value gaps (FVG).
- Treat every trade as a 100% loss at entry; no emotional decisions.
- Trade: $100 short after a demand-zone break, held through fluctuations, limit sell for +84%.
- Promo code for sign-ups = marketing; ignored.
- Robot to add: rejection zones (long wick closing back inside a zone) and fair value gaps (3-candle gap) as confluence points; a lean detector = net direction of flow + trend over the last N minutes.

## Rule 48 (Salim, Dec 6; creator's video notes: skip most trades)
- Patience: he skips many potential trades and never forces outcomes; a side project, not a job.
- Bucko indicator + order flow find demand/supply zones. Short after downside momentum; $100 in, limit sell at 78c, +$13.24.
- End of the Asia session: be careful as London prepares to open (session transitions are risky).
- Promo and card-pack content ignored.
- Robot: skip most setups (grade A/B only, hard cap), and reduce size or skip near session opens (London 12am ET, NY 9:30am ET).

## Rule 49 (Salim, Dec 6; creator's video notes: basics and theta)
- Price to beat is set every 15 minutes; finish above or below it. Long = up, short = down.
- The percentage is the premium: buying at 86% is expensive, less profit potential than at a lower price. Matches the 60-75c band.
- Theta: with less time left, a contract loses value fast if price does not move your way. Late in the window you need strong momentum; a bounce against you near expiry means the trade is cooked.
- 15-minute preferred over 5-minute (5-minute only for quick trades or hedging); more time and room to scale.
- If you feel scared, the size is too big: scale down to an amount you can lose 100%.
- Robot: entry window minutes 5-10 (already), exit early if price bounces against the position late in the window; 5-minute markets off.

## Rule 50 (Salim, Dec 6; creator's video notes: weekend slow meltdown)
- Saturday: London and Asia sessions are closed, so BTC "slowly melts down" with thin liquidity. Weekend regime: our session tag should add Weekend.
- Downtrend causes: Fed policy reaction, ETFs slowly liquidating, cascading liquidation of leveraged longs.
- Top-down awareness of the big trend, but trade individual 15-minute windows, not long-term positions.
- 15-minute preferred: he is sometimes wrong for the first six minutes before price moves his way, which a 5-minute market would not allow.
- Robot: test weekend vs weekday separately on the 66 days; in a downtrend lean Down for continuation (tr60 filter).

## Rule 51 (Salim, Dec 6; creator's video notes: the checklist)
- Checklist before any entry: (1) signal, (2) continuation and momentum in the signal direction, (3) violence and volume confirming strength, (4) supply/demand zones mapped.
- Do not trade INTO a zone without clear confirmation; zones cause big reversals.
- Patience: moving too fast or missing criteria cost him trades. No forced scalps without a valid signal and confirmation, even if it might have been profitable.
- If a trade does not meet the "pitch" criteria (Shark Tank), skip it; protect the money.
- Robot: all four checklist items must be true together = one combined gate; "violence" = the last candle body above 1.5x its recent average with volume above average.

## Rule 52 (Salim, Dec 6; creator's video notes: sizing ladder, no stop loss)
- Size by feeling: $25 fearful, $50 lukewarm, $100 confident (ladder 1 : 2 : 4). Matches Rules 19 and 33.
- Averaging down when the trade moves against him (second position lowers cost basis). Example: $50 short, +$50 add, cashed out +7% in under 15 minutes. Same conflict as Rules 43/45: paper-test only.
- You can't go broke taking profits (+7% example).
- No stop loss: the whole entry is the risk ("my loss is my entry"); a $100 trade with a $50 stop equals $50 with no stop, with less stress. Tight stops cause panic and overtrading. Robot: the stake is the stop; no stop-out inside the 15-minute window, except the optional late-window bounce exit under test.
- Do not full port at 97% for tiny returns: bad odds (matches the 60-75c band).
- Robot stake ladder (paper): A = 4 units, B = 2, C = 1 unit; unit = $5.

## Rule 53 (Salim, Dec 6; creator's video notes: options-like decay, FOMO, log off after a win)
- 15-minute BTC markets behave like options: value decays with theta; one red candle can wipe gains; FOMO is dangerous.
- His claimed records: best day +$46,000 (Nvidia calls), worst about -$23,000 in a day. Personal details ignored. He does not signal entries to his audience.
- Told a viewer who had just made $498 to log off: a win's dopamine causes overconfidence, overtrading, and giving back profits.
- Robot: daily profit lock. After a profit goal for the day (about +$40 on the $100 paper account, or a big gain) the robot stops betting until the next day; also stop after a daily loss limit (about -$30). Adds to the existing 6/hour, 25/day cap.

## Rule 54 (Salim, Dec 6; creator's video notes: slippage and a small limit exit)
- Waited in a 50/50 market for direction; short signal; tried to enter at 50c but slippage filled about 63c.
- Sizing is the stop-loss; only money he can lose completely.
- Limit sell at 70c to close the unfavorable entry; a fat red candle hit it: +$2 on $50. Market then went to 91c (missed upside, accepted).
- Robot: slippage rule. Entry at the real ask (we already pay the ask), plus a max-chase limit: skip if the ask moved more than 5c above the price at signal time. Paper results should include a slippage allowance of 1-2c (test result sensitivity).

## Rule 55 (Salim, Dec 6; creator's video notes: a recovered loser, no dip-buying by default)
- Long entered on 6 of 11 confluences at an expensive price, which he later admitted was rushing.
- Set a limit sell at 75c, canceled it when the market dumped; ignored chat telling him to cut losses; the market recovered and he cashed out +$26 with about 2 minutes left. This is survivorship: it worked once, it is not proof the hold is right (Rule 25's $171 trade did not recover).
- Buys dips only if confluences align; never adds just to lower the cost basis. Confirms scale-in stays OFF unless signals support it.
- 15-minute gives a buffer for a mistimed entry.
- Passed on a short signal because there was no bearish momentum; one green candle would cancel it.
- Robot: do not rush entries, expensive-price entries are skipped (above 75c); a mixed-confluence entry (6 of 11) is a B/C at small size; cancel-and-hold decisions are not automated.

## Rule 56 (Salim, Dec 6; creator's video notes: skip four setups, stop after a win)
- Highly selective: four setups seen in one session, none taken.
- Core rule: stop trading once the session is in profit; step away, relax, no emotional decisions. Already live as the daily lock (+$40) from Rule 53.
- Position size is the stop loss; comfortable losing it entirely.
- Indicator = intra-candle confluence calculator, 11 confluences, any timeframe.
- Late scalps are high risk: theta erodes late-market contracts. Robot: no new entries after minute 10 (already).

## Rule 57 (Salim, Dec 6; creator's video notes: hold through a brutal trade)
- No traditional stop loss; the position size is the stop; only enter what you can lose 100%.
- Held a short that went against him despite chat advice to cash out; it flipped and he cashed out in profit. Again survivorship (Rules 25 and 55 show the opposite outcomes); test the "hold vs cut" exit on data, do not assume.
- Scalped a quick long after a new signal.
- He does not study patterns by hand; relies on the AI indicator (our equivalent: the tested rule set).
- Slippage: very large orders ($20,000) on these markets slip because liquidity is thin. Robot: keep stakes small ($5-20); check the order book depth before sizing.
- Beware of fake accounts impersonating the creator; verify handles. Salim, be careful with any "signal seller" or DM offering his tools.
