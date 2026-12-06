# Objection! / 异议！

Practise spotting when a question gives a specific ground for objection, calling it in time, and letting proper testimony stand. The timed environment uses the courtroom’s existing federal evidence rules scenarios, scoring, patience and exhibit decisions.

| Setting | Value |
|---|---|
| Case tasks | `convenience-receipt` (30 questions), `museum-loading-bay` (56 questions) |
| 0 · Practice | Four questions from the first examination on a favorable stipulated record, with a nine-point lead above the existing acquittal line. Two ordinary questions and two seeded challenges. The Receipt covers leading and hearsay. The Museum covers character and hearsay. The window is 5 seconds. |
| 1 · Standard | Full trial and all grounds, starting at 20 jury points. Use `pass` once to hear the whole question, then decide within 3.5 seconds. |
| 2 · Advanced | Full trial and all grounds, starting at 20 jury points. Wait to hear the question in increments, optionally object during the question, and decide within 2 seconds once the question is complete. |
| Train | 1000–1999 |
| Held out | 400000–499999 |
| Showcase | 700000–709999 |
| Public input | Case, act, examination type, timing phase, visible English question prefix, visible decision time, jury score, judge patience, exhibit status, and practice flag. `questionFeatures` detects surface cues such as reported speech and source mentions in the visible prefix. `actionMask` mirrors the legal ID list in manifest action order. the single-agent adapter also exposes the adapter's sorted mask in `info`. |
| Actions | `wait` advances two seconds. `pass` reveals the question during listening on practice and standard and lets it stand after reveal. On advanced, `arm` freezes the question for choosing a ground. Objection grounds become available after some testimony is visible and follow the docket's scope. |
| Reward and verifier | Each ruling emits its jury-point change, including any timing or exhibit bonus. Listening and waiting without a ruling emit zero. Jury score floors at zero. The original verdict lines apply to all three tasks. An acquittal is a win, a hung jury a draw, and guilt or contempt a loss. |

The browser campaign uses frame time and the chosen language's reveal units, with its existing coaching and difficulty buttons. Agent replays use the English timeline and fixed per-tier timers so the clock cannot reveal that a new ground has appeared. Both use the same rulings, scoring and exhibit decisions. `window.ga` provides the legacy question-at-a-time interface and its original seeds and results.

The reference policy recognizes phrases in the shipped English case scripts. It is a fixed baseline for those cases. The seed splits vary question order within each act. Measuring transfer to new testimony would require new questions or cases.

```sh
node harness/cli/ga.mjs verify games/objection --only env,determinism,launch,i18n
node harness/cli/ga.mjs arena games/objection --split heldout --difficulty 1 --scenario convenience-receipt --n 128 --policies random,informed
node harness/cli/ga.mjs arena games/objection --split heldout --difficulty 1 --scenario museum-loading-bay --n 128 --policies random,informed
```

## Held-out baseline

Standard difficulty, 128 matched held-out seeds per docket. Both policies completed every run.

| Docket | Legal random | Rule-aware | Mean return, random / rule-aware |
| --- | --- | --- | --- |
| The Convenience Store Receipt | 0/128 acquittals | 128/128 acquittals | −32.62 / +87.00 |
| The Empty Trolley | 0/128 acquittals | 128/128 acquittals | −47.48 / +146.00 |

For each docket the 95% Wilson intervals are 0–2.9% for random and 97.1–100% for
rule-aware. The paired advantage is +100 percentage points, with a 95% interval of
+76.0 to +100 points. Random returns fell from the previous card (−23.59 and −21.50) because the
judge now stops at a last warning during each case's first witness, so a random caller stays on the
stand longer and collects more overruled penalties.

**Training evidence.** Fixed policies were compared first. The [prior PPO experiment](../../harness/agent-api/docs/RL_STANDARD.md#objection)
used a learned ruling policy on fully revealed authored testimony and a fixed listening
controller. Transfer to unfamiliar testimony and learned timing remain unverified.
