# Who's Next / 下一位

Run an emergency department triage desk through one night. Walk-ins arrive on a schedule; each one sits at
the desk. The agent assesses the patient (free), may take vital signs (one 5-minute tick) and clips an ESI
band 1–5. The band sends the patient to a bed queue: 1 → resus, 2–3 → acute, 4–5 → fast track (fast track
sends anyone who truly needs a work-up back to the acute queue). Bands 1 and 2 cost two ticks because the
nurse escorts the patient. The true level comes from the ESI v5 algorithm (the triage handbook, 5th ed., 2023,
Figure 2-2): A lifesaving need → 1; B high risk, new confusion or systemic severe pain → 2; C count resource
*types* (Table 5-1) → 5 / 4 / 3; D adult HR > 100, RR > 20 or SpO2 < 92 with 2+ types → 2. A patient is
harmed when their wait at the door or for a clinician passes the safe window for their true level, or when a
level-1 patient is not banded 1 into a free resus bed at once. Two harms (three at difficulty 2) lose.

| Setting | Value |
|---|---|
| Capability | `acuity-triage-under-time-pressure` (evaluated on held-out tasks) |
| Scenario | `solo` |
| Difficulty 1 | 6 patients in two beats (3, 3), 3–4 ticks apart; beds R1 A4 F3; 2 harms lose; 40% of 2+ type patients have danger vitals |
| Difficulty 2 | 9 patients in three beats (3, 4, 2), 2–3 ticks apart; beds R1 A3 F2; 3 harms lose; 50% danger vitals |
| Difficulty 3 (default, the browser night) | 14 patients: first hour 3 at 3-tick gaps, midnight 5 and rush 6 at 1–2-tick gaps, fixed beat order; beds R1 A3 F2; 2 harms lose; 60% danger vitals |
| Difficulty 4 | 14 patients in three beats (3, 4, 7), shuffled within each beat, at 1–2-tick gaps; beds R1 A3 F2; 2 harms lose; 60% danger vitals |
| Train | 100000–199999 |
| Held out | 400000–499999 |
| Showcase | 700000–709999 |
| Public input | Tick, harm and limit, shift size, arrived, banded, line length, longest wait, free beds per area, banded patients waiting; at the desk: present, assessed, visible signs, and after assessment the complaint, age, pain score, likely orders and minutes waited; vitals (HR, RR, SpO2, temp) only after `vitals`; the last band and its true level. Future arrivals and unmeasured vitals are not observed. |
| Actions | `assess`, `vitals`, `esi-1` … `esi-5`, `wait` (idle, one tick). |
| Reward and verifier | Reward −0.25 per harm on the step, ±1 at the end. Success is `won` (everyone triaged and seen with fewer harms than the limit). Score is correct bands − harms; metrics: harm, correct, patients. |

Baseline policies: `informed` is `agents/informed.mjs`, a rule-aware policy that reads only the public
observation and applies A → B → C → D (lifesaving signs, a high-risk complaint list, Table 5-1 resource types,
vitals only for 2+ types). `random` is uniform over legal actions; `idle` always waits.

Leak check: `env.counterfactual` swaps future patients' cases, changes the unmeasured vitals of the patient at
the desk and flips the RNG; the observation must not change.

Measured on 2026-12-02 (`n = 40` held-out tasks each, 95 % intervals):

| Policy | d1 | d2 | d3 | d4 |
|---|---|---|---|---|
| informed | 40/40 | 40/40 | 40/40 | 40/40 |
| random | 35/40 | 13/40 | 0/40 | 0/40 |
| idle (d3) | | | 0/40 | |

Knowledge ablation at difficulty 3 (informed with one rule removed):
no K1 0/40, no K2 0/40, no K3 (pain score decides) 13/40, no K4 (count items) 17/40, no K5 (skip vitals) 4/40.

```sh
node harness/cli/ga.mjs verify games/triage --only env,determinism
node harness/cli/ga.mjs arena games/triage --policies informed,random,idle
node harness/cli/ga.mjs arena games/triage --policies informed,random --difficulty 1
node harness/cli/ga.mjs arena games/triage --policies informed,random --difficulty 2
node harness/cli/ga.mjs arena games/triage --policies informed,random --difficulty 4
```
