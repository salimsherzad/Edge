# Robot check (target T4, v13.44)

`scripts/health.mjs` (end of the News robot, about every hour, and the Sports robot) -> `data/health.json` + `data/health_log.json`.
It reads only each robot's "updated" time and a few status words, and says in plain words what is late.

How the limits were set (GitHub run list, good runs only, `runs.json`, replay: `node research/health/replay.mjs`):

| Robot | Real gaps between good runs | Limit |
|---|---|---|
| Sports | evening about 2 h; night up to 330 min; the two stuck days 431 min (Dec 22) and 457 min (Dec 27, timer bug fixed in v13.41) | 3.5 h from 17:00 to 04:00 UTC, else 6 h |
| News | longest 98 min since the server timer (Dec 16) | 3 h |
| Nightly learning | longest 26 h | 34 h |
| Stock + coin watch | works every 5-6 h | 9 h; a part (stocks / IPO list / coins / headlines) that could not refresh for 36 h is named |
| Server files (robot, 15-minute board, Kalshi labs) | saved every 5-10 min | 20-25 min, read fresh from GitHub |
| Kalshi 1-hour lab (v13.53) | saves only after a new paper bet or grade: Dec 25-29, 799 saves, middle gap 3 min, 99th 34 min, longest 89 min (both long gaps on quiet evenings while the 15-minute lab kept saving every 2 min) | 95 min (44 false alarms at 20 min, 0 at 95) |
| Connection check | when a status changes, else every 6 h (connect.mjs keep-alive) | 6 h 40 min (v13.67; was 3 h, a false alarm on calm days), plus any account not "connected" |
| Vision | posts several times a day when it works | no entry on the Team board for more than 2 days |

Replay on 300 sports runs (Dec 13 - Dec 28): the check rings 2 times, on exactly the two stuck days, 70 and 96 minutes before the
robot came back by itself. News 0 rings on 285 runs, learning 0 on 21. The limits were chosen on this same history, so this only shows
they do not ring on a normal day; how well they catch the next problem is what `data/health_log.json` will show.

Also checked: NBA files must be on today's games from 10:30 AM New York; a finished game day must be graded by the next late morning.

First run (Dec 28, 02:21 UTC) found two real problems: the IPO list has not refreshed since Dec 17 (Nasdaq's calendar times out from
GitHub's servers; the app showed the old list with a small note), and Vision has not posted since Dec 13 (OpenAI answers
"no credits remaining").
