# Piece by Piece / 拼出个字

Run a calligraphy stall for one market day. Each customer orders one shop sign, shown as a meaning hint
(English) or a masked word (Chinese) plus its pinyin. The agent picks one meaning part from rack A and one
sound or second part from rack B. The rules look the pair up in a table checked against the 2013 standard character list,
The component reverse lookup and the sourced component dataset. There are three results:

- **right**: the ordered character. The sign is hung and the next customer comes up.
- **wrong**: a different real character. The customer is unhappy and the same order stays open.
- **fake**: no standard character. The customer is unhappy and the same order stays open.

Every action spends one incense tick (patience). Completing a wrong or fake sign spends one more.
If incense runs out before the order is filled, the customer walks out unhappy.
Each unhappy customer puts out at most one lantern (the first wrong, fake or walkout with that customer),
and never during a lesson beat. On difficulty 0 only walkouts outside lessons put out lanterns.
Losing every lantern loses the day. Hanging the goal number of signs by the last
order wins. The day has four beats:

- morning (lesson): the 青 and 包 families
- noon: the 包 / 马 / 方 / 工 families
- dusk (lesson): two guided meaning compounds, 休 and 明, on a 2×2 rack
- evening: meaning compounds (会意), where neither part gives the sound, mixed with sound-part orders

| Setting | Value |
|---|---|
| Capability | `character-composition` |
| Scenario | `solo` |
| Difficulty 0 | 10 orders (3/3/2/2 by beat), goal 4, patience 11, 8 lanterns, lantern penalties only for walkouts outside lessons, +1 meaning distractor |
| Difficulty 1 (default) | 14 orders (4/4/2/4), goal 11, patience 9, 5 lanterns, +2 meaning / +1 sound distractors |
| Difficulty 2 | 14 orders (4/4/2/4), goal 12, patience 7, 4 lanterns, full racks |
| Difficulty 3 | 16 orders (4/5/2/5), goal 14, patience 5, 3 lanterns, full racks |
| Train | 100000–199999 |
| Held out | 400000–499999 |
| Showcase | 700000–709999 |
| Public input | Phase, current customer, orders total and served, goal, lanterns, patience and its maximum, wanted meaning hint and wanted pinyin, rack A and rack B parts (id and pinyin of sound parts), the two slots, the last result. The ordered character itself and future orders are not observed. |
| Actions | `a-<part>` put a meaning part on the paper; `b-<part>` put a sound or second part on the paper (the pair resolves when both are set); `clear` wash the paper; `wait` grind ink (idle, burns patience). |
| Reward and verifier | Success is `won` (served ≥ goal at the last order with a lantern left). Score is signs served. Metrics: served, coins, lanterns left, walkouts. |

Baseline policies:

- `informed` is `agents/informed.mjs`. It reads only the public observation. It maps the meaning hint to
  a field part, the pinyin to the sound part with the closest rhyme and initial, and known 会意 pairs.
  It remembers pairs that failed for the current customer.
- `random` is uniform over legal actions.
- `idle` always grinds ink.

Held-out results (n = 128 per tier, `ga arena --split heldout`, 95% intervals): informed 100% on every
tier [0.97, 1.00]; random 56% [0.48, 0.65] on tier 0 and 0% [0.00, 0.03] on tiers 1–3.

Leak check: `env.counterfactual` swaps later same-beat orders and the RNG while keeping the current
customer, racks and slots identical. The observation must not change.

```sh
node harness/cli/ga.mjs verify games/hanzi --only env,determinism
node harness/cli/ga.mjs arena games/hanzi --split heldout --n 128 --difficulty 0 --policies informed,random
node harness/cli/ga.mjs arena games/hanzi --split heldout --n 128 --difficulty 1 --policies informed,random
node harness/cli/ga.mjs arena games/hanzi --split heldout --n 128 --difficulty 2 --policies informed,random
node harness/cli/ga.mjs arena games/hanzi --split heldout --n 128 --difficulty 3 --policies informed,random
```
