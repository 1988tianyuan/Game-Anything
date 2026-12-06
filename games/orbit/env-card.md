# Space Courier — environment card

- Serve: `node harness/cli/ga.mjs env games/orbit` (JSON Lines) or `--http`.
- Observation: time, deadline (s), tug x/y/vx/vy (km, km/s), fuel, cargo, target radius and angle, legs done/total, retro allowed.
- Actions: coast (1 min), warp (10 min, idle after the first contract), burn-pro/retro-200/50/10 (m/s, only at a burn point), dock.
- Tasks: difficulty 1 close pass (one station drifting through reach, 130 m/s budget, deadline);
  2 one two-burn transfer; 3 adds a same-ring catch-up; 4 adds a heavy inward descent. Margins 1.4/1.3/1.2.
- Splits: train 100000–199999, heldout 400000–499999, showcase 700000–709999.
- Reward: +0.25 per delivery, ±1 at the end. Score = 1000 × deliveries + fuel saved (kg) on a win.
- Baselines: `agents/informed.mjs` (two-burn transfer planner that waits for the phase window and phases down to catch up),
  `agents/ablated.mjs` (same planner without the window and catch-up rules), built-in random.
- Arena: `node harness/cli/ga.mjs arena games/orbit --policies informed,random,games/orbit/agents/ablated.mjs --split heldout --difficulty <1-4> --n 30`.
