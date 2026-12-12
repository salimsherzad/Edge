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
