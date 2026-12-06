# Auntie Chen's Pills

From the Game-Anything checkout, run `node harness/cli/ga.mjs serve games/pharma` and open the printed URL.
The game needs a browser with WebGL 2. Add `?lang=en` or `?lang=zh-CN` to choose the language and `?seed=23` for a
different shift.

You are the one nurse on a four-bed ward for a 24-hour shift. Each bed has a clay jar: the syrup is the patient's drug
level and the green ring is the safe window. Every hour you get one med round: give one patient a Small, Regular or
Loading dose, or let the hour pass. Doses stack on what is still in the jar, and every hour the jar drains by the same
fraction (the card says how many hours it takes to halve). Keep enough patient-hours in the window and nobody out of
hearts until the 8 p.m. handover.

| Input | Action |
| --- | --- |
| Click or tap a dose under a bed | Give that dose and pass the hour |
| Hover or focus a dose | Preview where the level would land |
| Space or "Let an hour pass" | Wait an hour |
| Sound / 中文 · English | Toggle sound, switch language mid-shift |

The ending card shows each patient's level trace against their window, the lesson behind the first mistake, "Same
shift again" (same seed) and "Next shift" (seed + 1). Use `?fast=1` for automated play (no animations).
