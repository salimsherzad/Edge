# Kalshi lead test: is Kalshi's 15-min price slow after a Bitcoin jump?

Target T3 (Fable builder, Dec 11). Every Kalshi idea so far lost because Kalshi's price already knew it. A jump that happened
seconds ago on a big exchange is the one thing the price might not know yet. This folder tests that on past data; the live,
self-grading version is `scripts/lead_lab.mjs` (run every second by `server/run.mjs`, SHADOW mode, paper only).

## Run (no keys)
1. `sh research/kalshi_lead/fetch_binance.sh 2026-11-13 28`: Binance BTCUSDT 1-second prices (public data files).
2. `BLOCKS=2026-11-13,...,2026-12-10 STRIDE=2 PAR=6 node research/kalshi_lead/fetch.mjs`: Kalshi's public trades for each 15-min window,
   kept per second (first/last price a taker paid for YES and for NO). About 40,000 trades a window, so it is slow (Kalshi limits the speed).
3. `node research/kalshi_lead/test.mjs`: the test. `node research/kalshi_lead/okx_check.mjs`: OKX vs Binance second by second.
Data goes to `research/kalshi_lead/data/` (not committed). Result rows: `result.json`.

## The test
- Signal: Binance moved 3 / 5 / 8 hundredths of a percent (about $14 / $23 / $37) or more within 3 / 5 / 10 / 20 seconds, between 13:00 and
  1:00 left in the window; at most once a minute per signal per window.
- Bet: the jump's side, at the price a real taker paid on that side 1 second later (3 seconds later as a second version). Fee rounded up
  per contract, held to the close, graded with Kalshi's own result. Main row: prices 10-90c.
- Checks: three date blocks (Nov 13-16, Nov 25-28, Dec 7-10), the opposite side at the same moment, a luck check that counts each window
  once ("luck t": 2 or more = unlikely to be luck), walk-forward (best signal on the first two blocks, scored on the last).
- Limits: the price is what a taker paid, not our own fill; 12 sample days; the live leader is OKX (0.97 correlated with Binance on 5-second
  moves, 443 of 450 jumps the same way), not Binance (blocked for US servers).

## Result (Dec 11: 593 windows, every 2nd window of 12 days, Nov 13 - Dec 10)
- **No edge.** 0 of 12 signals made money after fees at a 1-second reaction (10-90c): from -0.0c (jump of 8+ in 5 s, 804 bets) to -2.5c a bet
  (3+ in 20 s, 4,332 bets). With a 3-second reaction every signal is 0.1-0.6c worse.
- Why: 1 second after the jump, takers were already paying 6-12c more for that side than before it. Kalshi reprices within the second.
- The jump side still does better than the opposite side at the same moment (-2.0c to -4.4c): the jump is real information, but the fee
  (about 2c near 50c) plus the repricing eats all of it.
- Walk-forward: the best signal on the first two blocks (8+ in 3 s, +1.8c) lost 2.3c a bet on the last block (336 bets). On the first 319
  windows fetched, 5 of 12 signals were above zero (best +3.8c, luck t 1.8); with all 593 none was. Small samples flatter.
- No pocket by price band or time left holds in all three blocks (best: 10-35c side after a 5+ jump in 10 s, +1.9c, luck t 0.7).
- So the live lab keeps only the 4 least bad jump signals plus 2 "leader ahead of Coinbase" signals (not testable on past data), all in
  SHADOW mode at Kalshi's real ask. Verdict rule: PROVEN = 150+ bets on 7+ days, +1c or more after fees, up in both halves, ahead of
  the opposite side, t >= 2. Otherwise NO BET.


## First bet of the window only: `first_only.mjs` (Dec 11, v12.05, answering Vision)
Vision's point: several bets inside one 15-min window share one result, so they are not separate proofs (the first live window graded 38 bets).
`DIR=... node research/kalshi_lead/first_only.mjs` (same data and rules as test.mjs; 568 windows re-fetched, every 2nd window of the same 12 days):
- **Still no edge.** Every bet: 1 of 12 signals above zero (8+ in 5 s: +0.3c, window luck t 0.2). First bet of each window only: 2 of 12 above zero
  (8+ in 5 s +1.0c, thirds +4.4 / -9.2 / +3.1, t 0.4; 5+ in 5 s +0.6c, t 0.3). First-only beat every-bet in 5 of 12: no pattern.
- The slow signals are WORSE first-only (5+ in 20 s: -3.4c vs -1.8c; 3+ in 20 s: -3.7c vs -2.7c).
- Luck check with the window as the unit vs every bet as separate: almost the same here (naive is 0.94x), because later jumps in a window point
  the same way as the first only ~49% of the time, so repeats mostly cancel instead of stacking. That is this data, not a rule: the live lab's
  first window stacked 38 bets, so the live grader now uses the window as the unit anyway.
- Live lab change (scripts/lead_lab.mjs): the record counts WINDOWS; PROVEN needs 150+ different windows on 7+ days, +1c after fees, both halves,
  ahead of the opposite side, window luck t >= 2. Each signal also keeps a first-bet-of-the-window record with the same bar. Days recorded
  before v12.05 have no window split and count as ONE window each. Rows: `first_only.json`.

## Resting orders: wait at the bid instead of paying the ask: `maker_test.mjs` (Dec 13, v12.26)
Every taker test above lost about the cost of getting in (1c gap + ~2c fee). A resting order pays neither on KXBTC15M (series fee type
"quadratic", no maker fee; the live lab re-checks it). The catch is "only the losers fill". Rules: `scripts/rest_lab.mjs` (shared with the live lab).
- Data: `BLOCKS=2026-11-18,2026-11-19,2026-12-01,2026-12-02,2026-12-11,2026-12-12 STRIDE=3 OUT=dir node research/kalshi_lead/fetch_ticks.mjs`
  (every trade of every 3rd window, 190 windows), then `DIR=dir node research/kalshi_lead/maker_test.mjs maker_result.json`.
- Every minute (2:00 in to 2:00 left) one YES order at the bid and one NO order at the bid, 60 seconds each, 10-90c: 3,128 orders.
  Our bid = the lowest price sellers got in the last second (never above the real bid). Fill versions: THROUGH (a trade below our price),
  QUEUE (through, or 400+ contracts sold at our price), TOUCH (any trade at our price). Held to the close, no fee.
- **Result: no edge, but 2c better than paying.** Filled 85-91%. A fill made -0.57c (touch) / -0.89c (queue) / -1.14c (through); luck t -2.1 to -3.2
  (window = unit). Three date blocks touch/through: -0.41/-0.81, -0.23/-1.38, -0.99/-1.22 (all negative). Queue 100 / 2,000 / 4,500 instead of 400: -0.72c / -0.97c / -1.07c (the live book showed about 4,500 contracts ahead at the best bid).
  Paying the ask at the same moments: -2.76c. "Every order filled at the bid": +0.95c, so the fill selection costs about 1.5-2c.
- By price: 10-35c -0.6 to -0.8c, 35-65c -0.3 to -1.0c, 65-90c -0.7 to -1.9c. No band above zero.
- Lead, found after the fact, NOT proven: resting only on the side Kalshi's price moved toward in the last minute (3c+): +1.36c touch / +0.67c through
  (t 1.5 / 0.7); by block through +0.76 / -1.27 / +2.05. Against the move: -2.2 to -2.5c. The live lab's "With the jump" stream tests the forward version.
- Limits: 6 sample days; the real queue ahead is unknown on past data (the live lab reads it from the book); one contract, no market impact.
- Live lab (scripts/lead_lab.mjs, `rest` in data/lead_lab.json): streams MC (every minute, both sides), MJ / MJx (with / against a jump),
  MG / MGx (with / against the leader gap). Queue ahead read from the real book; fills from the real trade list every ~5 s; same PROVEN bar.

## Order-book signals: forward test only (Dec 14, v12.35)
Kalshi's API keeps no old order books, so "many more buyers waiting on one side" cannot be replayed. It runs only in the live lab
(`scripts/lead_lab.mjs`, `bookImb`): once a minute (2:00 or more left) the lab reads the top 10 price steps of each side and compares the
contracts waiting to buy YES with those waiting to buy NO. Frozen signals: `B1-60` (best price only, 60%+ heavier), `B3-33` (top 3 prices,
33%+), `B10-15` (top 10, 15%+). Thresholds were set from frequency only (a 31-look live sample on Dec 14: each fires on roughly a quarter
to a third of the minutes), not from results. Bet: the heavier side at the real ask, the lighter side as the control; resting streams
`MB` / `MBx` wait at the bid with / against `B3-33`. Same PROVEN bar as every other signal; until then NO BET. No result yet.

## Futures signals (Dec 14, v12.38): premium, volume, open interest
Question: does the Bitcoin perpetual future (the leveraged market) know something Kalshi's 15-min price has not priced yet?
- Run: `node research/kalshi_lab/fetch.mjs && node research/kalshi_lead/fetch_perp.mjs && node research/kalshi_lead/fetch_oi.mjs && node research/kalshi_lead/perp_test.mjs`
  (every night in learn.yml). Rules: `scripts/perp_lab.mjs`. Output: `perp_result.json` here and `data/perp_test.json` (app: Lead test box).
- Data: OKX BTC-USDT-SWAP + spot index 1-minute bars (`perp1m.json.gz` snapshot, newer minutes fetched), Binance BTCUSDT perp open interest and
  taker buy/sell ratio every 5 minutes (public daily files, `oi5m.json.gz`), Kalshi's real 1-minute ask/bid for every settled window.
- 14 frozen signals, thresholds set from frequency only (1 in 10 and 1 in 30): premium vs its 60-minute usual (PZ), premium change in 5 minutes
  (DP), 1-minute and 5-minute volume bursts (V1, V5), open interest up / down with the 5-minute move (OU, OD), takers heavy on one side (TK).
- Bet with the signal and against it, at Kalshi's ask at that minute's close (zero delay) and one minute later; fee rounded up; asks 10-90c.
- **Timing trap (fixed):** Binance stamps each 5-minute row with the START of its period. Read at its own stamp, the taker ratio showed +21c a bet
  (t 24) because it already held the next 5 minutes. The test uses only the row stamped 5 minutes before the bet.
- **Result (79 days, Sep 28 - Dec 15, 7,409 windows): NO EDGE.** With the signal: -1.0c to -4.5c a bet for 13 of 14; against: -0.9c to -7.4c
  (TK-20 against +0.05c). Only green row: OU-30 with, +2.8c on 158 bets, t 0.8, last third -1.7c: not more than luck. Walk-forward: the best
  pick on the first two thirds (PZ-15 with, -0.3c) made -1.4c on the last third. With is about 1.5c better than against on the price signals:
  the information is real, but it is already in Kalshi's price.
- Forward test built in: `fresh` in the output grades each signal on days from Dec 16 only (150+ windows, 7+ days, +1c, both halves, ahead of the
  opposite side, t >= 2 = PROVEN). Nothing in the live lab follows it until then.

## Follow stage (v12.66, Dec 17): a second, fresh record after PROVEN
- Why: 25 tests run side by side (9 signals x 2 records + 7 resting streams), so one can pass the PROVEN bar by luck. Live at the time:
  resting stream MG ("with the leader gap", order at the bid) 580 fills, 278 windows, 6 days, +4.4c a fill, halves +4.6 / +4.2, t 2.57,
  opposite side -5.0c; taker G3 on the same signal +1.25c after the fee (t 0.9). Only the 7th day was missing.
- Rule (fixed before any signal passed): the moment a test is PROVEN, `followStart` opens a new record from zero (`fstate` in
  data/lead_lab.json on 'live'); only bets / orders made after that moment are added (`followAdd`), $5 paper bets, whole contracts.
  CONFIRMED = the same bar again on the new record alone (150+ windows, 7+ days, +1c, both halves up, t >= 2). FAILED = enough data and
  at or below zero: never called again. A follow record is never restarted or deleted.
- Not modelled by the paper order: the race against other resting orders that react to the same gap (we assume our place in the line is
  right behind what the book showed 0.3 s earlier). Real money stays Salim's call and only after CONFIRMED.
