# Space Courier

Run `node harness/cli/ga.mjs serve games/orbit` from the repository root and open the printed URL (any static
server serving `game/index.html` works). `?lang=en` or `?lang=zh-CN` picks the language, `?seed=N` the
campaign, `?fast=1` skips animation.

Controls: the console buttons (Speed up / Slow down 200·50·10 m/s, Coast, Warp, Dock). Hold Coast or
Warp to repeat; it stops at the next burn point, when docking is in reach or when the window opens.
Point at a burn to see the orbit it would make. Keys: 1–6 burns, Space coast, W warp, D dock.

RL: `node harness/cli/ga.mjs env games/orbit`; baselines `agents/informed.mjs` (planner) and
`agents/ablated.mjs` (the same planner without the phase-window and catch-up rules).
