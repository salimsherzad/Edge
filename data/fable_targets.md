# Fable builder: target progress (Ultron (Fable) keeps this short list; each run continues from here)

## T0 Head-to-head for every game
- DONE: built and merged (scripts/h2h.mjs -> data/sports/h2h.json; weak spots, good/max lines, matchup leans). Dec 11 check: file is for today, 1 game.
- NEXT: more "what changed" reasons (rest days, pace vs his usual) only where a test shows they matter; other leagues with ESPN box scores (NFL, NHL, WNBA, college).

## T1 Player-probability engine (main)
- DONE Dec 11 (v12.02, PR #11): scripts/prob_model.mjs + scripts/prob_engine.mjs in the sports robot (after head-to-head), SHADOW mode.
  Output data/sports/prob.json (every player, every line, tonight) + data/sports/prob_ledger.json (self-grading; record.passed = ahead of
  the board rule on 10+ fresh days, both halves). Test: research/nba_prob/walkforward.mjs (80-90% legs hit 84.6%; best 20% of board legs
  81.2% vs 74.9% board rule, all thirds). App: Sports > NBA > "Model chances · tonight" (IN TEST).
- NEXT (in order):
  1. Check the first graded days in prob_ledger.json (did grading run after the tracker? calibration live vs test?). Fix anything off.
  2. Add inputs and keep only what improves the walk-forward test: last-5 vs tonight's opponent across seasons (data/sports/h2h.json /
     h2h_cache.json), the real game total and spread (ESPN pickcenter) instead of the team-strength stand-in, confirmed starters,
     due-down / bounce-back after a big or bad game, reasons from data/sports/why.json, injury exits (very low minutes) as a separate risk.
  3. The model is a little too sure above 90% (said 94.9%, hit 93.8%) and on hand-picked board lines (85.6% -> 81.6%): add a top-end correction.
  4. More history: backfill last season's box scores (ESPN, free) so the test covers more than 7 weeks.

## T2 Automatic best tickets from the engine
- NOT STARTED. First step: scripts/prob_tickets.mjs builds paper tickets (1-4 legs and longer) from the highest model chances, grades them
  from the tracker, keeps a record per style; where Kalshi prices exist (scripts/value.mjs, kalshi_tickets.mjs) compare model chance with price.
  Automatic switch-over from the board rules only when prob_ledger record.passed is true.

## T3 Self-improving Kalshi + trading robot
- NOT STARTED by Fable. Known: 4:00-left crowd-cheap call +1.0c a bet; time-above-line -3c after fees (price already knows it).
  First step: a forward-tested signal the Kalshi price may not know yet (other exchanges leading Coinbase in the last minute), NO BET when no edge.

## T4 Reliability
- Dec 11 check: server alive (live branch kalshi_flow committed every minute; robot.json 10:47 UTC), sports robot last run OK, h2h for today.
- Open PRs #2, #6, #7 (Dec 7, v11.16-11.21) are old and far behind main (now v12.02); left for Ultron's nightly review / Salim.
