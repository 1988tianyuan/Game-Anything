# Auntie Chen's Pills / 陈阿姨的药

Practise scheduling doses so that each patient's drug level stays inside a therapeutic window: account for drug still in the blood (accumulation), load slow drugs, and stretch the interval when the kidneys clear a drug slowly. One action is one hour of a 24-hour ward shift.

| Setting | Value |
|---|---|
| Model | One compartment, IV bolus, first-order elimination. A dose adds `dose_mg ÷ (Vd/kg × weight)`; each hour multiplies the level by `e^(−k)`, `k = ln2 ÷ t½ × ((1 − fe) + fe × min(CrCl, 100) ÷ 100)` (Dettli). Drugs, windows and vial sizes are fictional game values. |
| 1 · Teach | 12 hours, one patient on a fast drug with a wide window; the chart needs ≥ 70% of patient-hours in the window. |
| 2 · Standard (browser default) | 24 hours, four arrivals: a settled patient (t½ 6 h), an acute patient on a 20 h drug who loses a heart every hour under the window, a patient with CrCl 20–35 on a renally cleared drug (fe 0.9, label t½ 3 h), and a narrow-window patient (10–16, t½ 4 h). Needs ≥ 60%. |
| 3 · Hard | As 2, kidney patient CrCl 12–22, the narrow patient arrives about three hours earlier; needs ≥ 65%. |
| 4 · Expert | As 3, everyone arrives earlier and CrCl 10–18; needs ≥ 70%. |
| Train | 100000–199999 |
| Held out | 400000–499999 |
| Showcase | 700000–709999 |
| Observation | `hour`, `hours`, `minTir`, `tir`, and for each of 4 beds: `present`, `drug`, `level`, `lo`, `hi`, `halfLife` (label), `renal` (fe), `doses` (patient-specific mg for small / regular / loading), `vdPerKg`, `weight`, `crcl`, `hearts`, `out` (hours out of window in a row), `since` (hours since last dose), `acute`. Absent beds are zero-filled with `drug: "none"`. Patients who have not arrived yet are not observable. |
| Actions | `wait` (idle) or `dose-<bed>-<size>` for a present bed, size 1 small, 2 regular, 3 loading (target level × Vd × weight). Every action advances one hour. |
| Reward and verifier | Per step `0.05 ×` share of present patients inside the window; terminal `+1` when the chart is signed (time in range ≥ `minTir`, nobody crashed), `−1` otherwise. A patient loses a heart for a peak above 1.5× the ceiling, for a third hour in a row outside the window, and (acute patient) for every hour under the floor; a patient at 0 hearts ends the shift. `verify` returns `{success, outcome, score: time-in-range, metrics}`. |

The browser and the headless environment run the same `game/rules.js`. Baselines: `agents/informed.mjs` predicts each level with the same decay law (kidney-scaled), loads slow drugs and spends each hour on the patient who will leave the window first; `agents/ablated.mjs` is the same planner with the three rules removed (no kidney scaling, ignores the level still on board, never loads).

```sh
node harness/cli/ga.mjs verify games/pharma --only env,determinism,launch,i18n
node harness/cli/ga.mjs arena games/pharma --split heldout --n 64 --difficulty 2 --policies informed,games/pharma/agents/ablated.mjs,random
```

Not medical advice: the drugs are fictional and the model omits absorption, distribution phases, protein binding and dialysis.
