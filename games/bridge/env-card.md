# Truss Me! / 信我，桥能过

Build plane truss bridges over five ravines and send a truck across each one. Member forces come from joint
equilibrium (direct stiffness solve, identical to the method of joints for determinate trusses); cables carry pull
only, struts buckle at the Euler load, and any member past its capacity fails during the 1 m-step truck test.

| Setting | Value |
|---|---|
| Sites | goat-gap (2 bays, pickup), orchard-notch (3 bays), mill-cut (4 bays, mail van), long-ravine (6 bays over a pier), quarry-road (5 bays, dump truck) |
| Difficulty 0 | goat gap and orchard notch, 85% of the working design pre-built, budget ×1.8, load ×0.85, 4 trucks |
| Difficulty 1 | first three sites, 35% pre-built, budget ×1.2, load ×1.0, 3 trucks |
| Difficulty 2 (default, browser campaign) | all five sites, nothing pre-built beyond the tutorial bottom chord, budget ×1.0, 3 trucks |
| Difficulty 3 | all five sites, budget ×0.92, load ×1.1, 2 trucks |
| Train | 100000–199999 |
| Held out | 400000–499999 |
| Observation | site index and count, bays, panel height, pier joint, budget, daylight left, trucks left, practice runs left, current tool and unlocked tools, truck weight, axle spacing and rear-axle share, joints (x, y, support), slots (joint pair, material, locked, last signed peak force), last test result |
| Actions | `tool-timber` / `tool-cable` / `tool-steel` pick a material; `slot-0`…`slot-24` place it (or take the same material out for a refund); `test` (the idle action) sends the truck. Each build action uses an hour of daylight; at dusk the truck goes anyway. |
| Tutorial | goat gap is a practice site: a failed test costs no truck (`practiceLeft` counts down from 3); after the third practice collapse the crew build the working bridge and the campaign moves on with no budget bonus, so every episode ends |
| Reward | +0.5 per crossing, −0.25 per collapse, ±1 at a win or loss |
| Verifier | success = all sites crossed; score = coins left + 10 per crossing; metrics sitesCleared, trucksLeft, budgetLeft |

Nothing is hidden from the player: loads, geometry, budget and past chalk marks are all in the observation. The
counterfactual leak check varies the seed and kernel RNG with the current site fixed.

The reference policy (`agents/informed.mjs`) rebuilds the site from the observation, runs the game's own statics and
builds the cheapest passing design. `agents/ablated.mjs` is the same planner with a shuffled material table (knowledge
ablation). Knowledge tags compare the chosen material with what that slot carries in the site's working design.

```sh
node harness/cli/ga.mjs verify games/bridge --only env,determinism
node harness/cli/ga.mjs arena games/bridge --split heldout --n 64 --difficulty 2 --policies informed,random,games/bridge/agents/ablated.mjs
```

Held-out arena, 64 seeds per difficulty (wins / 64), difficulties 0–3: informed 64, 64, 64, 64; random 41, 0, 0, 0;
ablated 37, 0, 0, 0. The informed policy wins every tier because it solves the exact statics; the ablated planner (same
search, shuffled material table) is no better than random once the sites stop being mostly pre-built, which is the
value of the rules.
