# Glide Home / 滑翔回家

Fly an unpowered sailplane cross-country and land at the home field before sunset: climb in thermals
(circle where the air rises, never below the stall speed for the bank), then cruise at the speed to fly
for the air you are in. One action is one 2-second tick of flight.

| Setting | Value |
|---|---|
| Model | Point-mass glider, 2 s ticks integrated in four 0.5 s sub-steps. Still-air sink from a Standard-class polar fit `0.62 + 1.583e-4 × (V − 78)²` m/s (best L/D ≈ 40 near 100 km/h). In a turn the load factor is `n = 1/cos(bank)`, stall speed `65 × √n` km/h and sink `sink(V/√n) × n^1.5`; turn radius `V²/(g tan bank)`. Thermals are columns with a core strength and radius that form under growing cumulus, mature and decay; some are blue (no cloud). Along-course wind adds to ground speed. Sources: the cited aviation handbook the glider handbook, rev. B, ch. 3, 5, 10, 11 (quoted lines in `design/knowledge.json`). |
| 0 · Drill (final glide) | 5.2 km, released at 1000 m, 420 ticks of daylight. |
| 1 · Cloud Street (browser default) | 24 km, released at 750 m, tailwind 2 m/s, 540 ticks of daylight (the light fades on a 660-tick day). |
| 2 · Blue Hole | 32 km, headwind 1 m/s, half the thermals blue, 1000 ticks. |
| 3 · Into the Wind | 40 km, headwind 2 m/s, 60% blue thermals, a ridge on course, 1400 ticks. |
| Train | 100000–199999 |
| Held out | 400000–499999 |
| Showcase | 700000–709999 |
| Observation | `day`, `phase` (release / street / blue / evening / final), `distance` to home, `altitude`, `agl`, `airspeed`, `target` speed, `bank` (0–3 = 0°, 30°, 45°, 60°), `vario`, `netto`, `wind`, `cloudbase`, `timeLeft` (s), `recovering` (after a stall), `arrival` (glide-computer metres to spare on a direct glide home), up to 8 visible `clouds` (`dx`, `stage`, `size`, `birds`), up to 6 `ground` features ahead (`dx`, `kind`), and the `rival` (`dx`, `dh`, `circling`, `mode`). Thermals without a cloud or birds are not observable until you fly into them. |
| Actions | `wait` (idle: hold course for a tick), `faster` / `slower` (target speed ±20 km/h, 60–180), `steeper` (start circling, then 30° → 45° → 60°), `shallower` (open the bank, then roll level). |
| Reward and verifier | Per step `10 ×` the change in progress toward a safe arrival (distance flown plus the height that can be glided home, capped once a final glide clears every hill); terminal `+1` for landing at the home field, `−1` for a landout or sunset. `verify` returns `{success, outcome, score, metrics}` with `score = 100 + minutes to spare + 20 if you beat the rival` on a win, else `50 × best distance / goal`; metrics `distance`, `stalls`, `minutesToSpare`, `beatRival`. |

The browser and the headless environment run the same `game/rules.js` (the browser plays one tick every
250 ms). Baselines: `agents/informed.mjs` reads only the observation: speed to fly for the expected climb rate from the
published polar, circle in lift without going under the turning stall speed, open the bank when the climb
fades or near cloud base. `random` picks any legal action.

```sh
node harness/cli/ga.mjs verify games/glider --only env,determinism,launch,i18n
node harness/cli/ga.mjs arena games/glider --difficulty 1   # held-out split, 40 tasks, informed vs random
```

Held-out arena, 40 tasks each (2026-12-02/03): informed won 40/40 at difficulty 0, 35/40 at 1,
12/40 at 2 and 6/40 at 3; random won 28/40 at difficulty 0 and 0/40 at 1–3.

Not flight training: the polar, thermals and timings are simplified game values built on the handbook's
relationships.
