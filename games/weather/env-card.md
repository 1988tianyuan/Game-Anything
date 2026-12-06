# Tomorrow's Sky / 明日天空

Be the valley town's forecaster. Each evening, read the sky, the barograph, the wind, the humidity and the telegraph from the upwind town. Then clip a temperature pennant and hoist one sky flag for tomorrow. A correct sky earns trust. Calling a wet day dry costs the most. A blown call (dry, wet or fog on the wrong side) halves trust, except in the practice season. Finish the season at or above the trust target.

| Setting | Value |
|---|---|
| Tasks | Difficulty 1–4 (`ga.json env.tasks`). The default is 3. |
| 1 · Practice | 6 days, start 10, target 1, one front, telegraph always up, no halving. |
| 2 · Standard | 8 days, start 8, target 12, a front plus humid and convective spells, one big day. |
| 3 · Season (default) | 16 days, start 6, target 24, two fronts with humid and convective blocks, telegraph up 60% of days, 3 big days in the second half. |
| 4 · Storm season | 16 days, start 4, target 34, two cold-air blocks added, telegraph up 30% of days, 4 big days. |
| Train | 100000–199999 |
| Held out | 400000–499999 |
| Showcase | 700000–709999 |
| Observation | Day, days, trust, target, stage (`temp` or `sky`), the clipped pennant, morning, noon and evening slots (9 cloud genera present, oktas, halo, precipitation, wind direction and Beaufort force, humidity, temperature), the 9-point barograph since morning, Westbrook (upwind) and Eastfield (downwind) weather when the telegraph is up, today's weather, tomorrow's town event and whether it is a big day. Tomorrow's weather is never in the observation. |
| Actions | `temp-warmer`, `temp-cooler`, or `wait` (same) at the pennant stage. Then `fly-sun`, `fly-cloud`, `fly-rain`, `fly-storm`, `fly-fog`, or `wait` (persistence: fly today's weather). |
| Reward and verifier | Each reveal emits (sky + temperature points) / 6, plus +1 on a win or −1 on a loss. Sky: exact +2, dry before wet −4 (−6 for storms), false alarm −2, fog missed −3, near miss −1. Big days count double. `verify` reports success, outcome, final trust, hits and how often the grandfather's folk forecast was right. |

The informed baseline (`agents/informed.mjs`) applies the seven sourced rules K1–K7 to the observation alone. The ablated baseline (`agents/ablated.mjs`) runs the same reader but swaps each reading for a wrong category. Comparing the two isolates the value of the weather knowledge.

## Baselines (held-out split, 128 tasks per tier, 95% Wilson intervals)

| Policy | 1 | 2 | 3 (default) | 4 |
|---|---|---|---|---|
| random | 64.1% [55.5, 71.9] | 0% [0, 2.9] | 0% [0, 2.9] | 0% [0, 2.9] |
| idle (persistence) | 100% [97.1, 100] | 0% [0, 2.9] | 0% [0, 2.9] | 0% [0, 2.9] |
| informed (K1–K7) | 100% [97.1, 100] | 97.7% [93.3, 99.2] | 75.8% [67.7, 82.4] | 29.7% [22.5, 38.1] |
| knowledge-ablated | 6.2% [3.2, 11.8] | 0% [0, 2.9] | 0% [0, 2.9] | 0% [0, 2.9] |

```sh
node harness/cli/ga.mjs verify games/weather --only env,determinism,outcome,groundTruth,difficulty
for d in 1 2 3 4; do
  node harness/cli/ga.mjs arena games/weather --split heldout --difficulty $d --n 128 \
    --policies random,idle,informed,games/weather/agents/ablated.mjs
done
```
