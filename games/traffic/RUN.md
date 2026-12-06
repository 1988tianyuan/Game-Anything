# Green Wave

From the Game-Anything checkout, run `node harness/cli/ga.mjs serve games/traffic` and open the printed URL.
The game needs a browser with WebGL 2. The package serves its own engine files over HTTP.
Add `?lang=en` or `?lang=zh-CN` to choose the language.

You manage a miniature town’s traffic lights from 7:00 to 9:00. Each round is ten minutes of traffic.
Before a round you get three changes: split the green at a junction (green arrows on Main St and on
the cross street), trim or lengthen the common cycle at the clock tower, and, from 7:30, shift Elm's
and Pine's green start so the platoon from the last light arrives on green. Then press Run.
A queue that fills its whole block is a spillback; two rounds in a row and the town locks up.
Reach 9:00 with an average wait of 55 s or less to win.

| Input | Action |
| --- | --- |
| Click or tap a button on the street | Make that change (uses one of the round's three changes) |
| Run button, Enter or Space | Run the next ten minutes |
| ♪ | Sound on or off |
| 中文 / EN | Switch language in place |

Restart replays the same seed; use `?seed=23` for different traffic.
`?quality=low` gives a cheaper render. `?fast=1` gives a harness-owned clock with no animation.
`?look=plain` and `?look=dusk` show the two style-frame alternatives (review only).
