# Light the Town / 点亮小镇

Wire a 120 V hillside town from 18:00 to midnight in twelve half-hour turns. Each shop that arrives
states its resistance and the half-hour window in which its big appliance adds a parallel load.
The agent chooses where each load goes (its own parallel branch on Line A, B or C, or in series on a
line's last branch), when to put a larger fuse in a line, and when to replace a blown one. The rules
decide the outcome by topology and component choice: I = V / R per branch, line current is the sum of
branches, series loads share 120 V, a fuse blows above its rating, an oversized fuse on thin wire
starts a fire, and the town's total current must stay under the main breaker.

| Setting | Value |
|---|---|
| Capability | `circuit-load-planning` |
| Scenario | `solo` |
| Difficulty 1 | Two thick lines (10 AWG, 30 A fuses), 100 A main, 5 shops, no lantern strings, no surprise plug-ins, patience 14 |
| Difficulty 2 (default) | Lines A 14 AWG / 15 A, B 12 AWG / 20 A, C 10 AWG behind an old 15 A fuse opening at 19:30; 70 A main; 7 shops, 1 lantern string, 3 hidden plug-ins; patience 16 |
| Difficulty 3 | As 2 with a 52 A main, 2 lantern strings, three-tick appliance windows; patience 14 |
| Train | 100000–199999 |
| Held out | 400000–499999 |
| Showcase | 700000–709999 |
| Public input | Tick, patience, main rating, total amps; per line: open, opening tick, wire limit, fuse, blown, amps, branch topology; per element: kind, status, line, mode, ohms, lamps, rated volts, appliance ohms and window, volts and glow; the pending queue. Future arrivals and hidden plug-ins are not observed. |
| Actions | `hang-{a,b,c}` new parallel branch; `chain-{a,b,c}` series on the line's last branch; `swap-{a,b,c}` next fuse size (15, 20, 30 A); `mend-{a,b,c}` replace a blown fuse; `run` advance half an hour (idle). |
| Reward and verifier | Success is reaching midnight (`won`). Score is one point per lit shop or lantern string per half-hour. The metrics are patience left, fuses blown, fire, and total lit half-hours. Each dark element costs one patience per half hour. Patience at zero or a fire ends the run. |

Baseline policies: `informed` is `agents/informed.mjs`, a rule-aware planner that reads only the public
observation (peak current against the fuse and main, series only when lamp ratings add to 120 V, fuse
upgrades only up to the wire limit). `random` is uniform over legal actions; `idle` always runs the clock.

Leak check: `env.counterfactual` changes the RNG, the seed, future surprise plug-ins and future shop kinds
while keeping everything already on the street identical; the observation must not change.

```sh
node harness/cli/ga.mjs verify games/circuits --only env,determinism
node harness/cli/ga.mjs arena games/circuits --split heldout --n 48 --difficulty 1 --policies informed,random
node harness/cli/ga.mjs arena games/circuits --split heldout --n 48 --difficulty 2 --policies informed,random
node harness/cli/ga.mjs arena games/circuits --split heldout --n 48 --difficulty 3 --policies informed,random
```
