# Glide Home

From the Game-Anything checkout, run `node harness/cli/ga.mjs serve games/glider` and open the printed URL.
The game needs a browser with WebGL. Add `?lang=en` or `?lang=zh-CN` to choose the language,
`?day=0|1|2|3` to pick a day, and `?gfx=low|high` to force the render quality.

You are released from tow with no engine and one afternoon. Climb under the clouds, then race
your sailplane home before sunset. Circle where the vario beeps, fly faster through sinking air,
and keep your speed above the red stall band when you bank.

| Input | Action |
| --- | --- |
| W / ↑ | Faster (target speed +20 km/h) |
| S / ↓ | Slower (target speed −20 km/h) |
| D / → | Circle, then tighter bank (30°, 45°, 60°) |
| A / ← | Wider bank, then straighten |
| Space | Hold course for one tick |

Days: Day 1 Cloud Street (24 km), Day 2 Blue Hole (32 km), Day 3 Into the Wind (40 km),
and Drill Final Glide (5 km). The RL environment is described in `ga.json` (`env`) and the
rule-aware baseline is `agents/informed.mjs`.

## Known issue

The first action-button press after load can produce one 50–100 ms frame (root cause unknown; not script, audio, DOM or focus). It tripped the anim maxGap gate once at load ~35 and passes at normal load.
