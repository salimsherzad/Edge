# Edge Desk research: reproduce the tests

Everything Ultron reports on the Team board can be re-run from here. Node 20+, no keys needed.

## Data
- `data.json.gz`: the exact snapshot used on Dec 4: Coinbase BTC-USD 15-min (17,761 bars) and 1-hour candles, Jun 2 to Dec 3 2026,
  Hyperliquid BTC hourly funding, OKX daily long/short ratio. Unzip: `gunzip -k research/data.json.gz`
- Or rebuild fresh (same sources, newer dates): `node research/fetch_data.mjs`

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
