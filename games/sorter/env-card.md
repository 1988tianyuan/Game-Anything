# Big-O Warehouse / 大O仓库

Practise choosing the sorting or search algorithm that suits the data. Each truck's crates (keys 1–99) must be sorted by one card from a three-card hand; the robot pays one charge per key comparison, counted by running the real algorithm on the real keys. Each sorted truck pays ⌈lg n!⌉ × pay back. Late crates are inserted into the sorted shelf by binary search or by a walk from either end. After each truck the agent drafts a card, scraps one or takes an upgrade (floor slots for merge sort, counting bins, a spare battery).

| Setting | Value |
|---|---|
| Difficulty 0 | 6 trucks (6→14 crates), battery 70, pay ×1.3, 8 bins, 1 late-crate truck |
| Difficulty 1 | 7 trucks (6→18 crates), battery 60, pay ×1.2, 8 bins, 2 late-crate trucks |
| Difficulty 2 (default) | 8 trucks (6→22 crates), battery 55, pay ×1.1, 8 bins, 3 late-crate trucks |
| Difficulty 3 | 9 trucks (8→28 crates), battery 45, pay ×1.0, 6 bins, 3 late-crate trucks |
| Train | 100000–199999 |
| Held out | 400000–499999 |
| Showcase | 700000–709999 |
| Public input | Stage (sort / late / draft / done), truck index and count, battery, floor slots, bins, the current crate keys in belt order, the hand, deck counts by card, draw-pile size, the late crate's key and how many remain, and the three draft offers. The future trucks, the draw order and the RNG are hidden. |
| Actions | `sort-<card>` for each distinct card in hand (insert, merge, quick, heap, count, runs, bubble, select, rquick); `redraw` (idle, costs 3); `slot-binary`, `slot-left`, `slot-right` (`hold` idle, costs 1); `pick-0..2`, `skip` (idle). |
| Reward and verifier | +0.05 for a non-final delivery, +1 on a win, −1 if a move needs more charge than remains. The score is trucks delivered, with charge left divided by 100 added on a win. `verify` reports `delivered`, `battery` and `spent` as separate metrics. |

The comparison counts are exact for the shipped implementations: insertion sort and bubble sort with early exit (the cited algorithms textbook 3e §2.1, the cited analysis of sorting §5.2.2), selection sort, top-down merge sort (the cited algorithms textbook §2.3) and natural merge (the cited analysis of sorting §5.2.4) which need floor slots ≥ n, Lomuto last-pivot quicksort (the cited algorithms textbook §7.1) and randomized quicksort (§7.3), heapsort (ch. 6), counting sort (§8.2, zero comparisons, keys must fit the bins). A card that does not fit (merge without floor slots, counting with a key above the last bin) spills: nothing is sorted and it costs two charges per crate. The rules are in `game/rules.js`; `design/knowledge.json` lists each rule with its source.

The reference policy (`agents/informed.mjs`) counts each card's comparisons on the visible keys and plays the cheapest card that fits; `agents/ablated.mjs` is the same planner with the facts replaced by the misconceptions (cost by n alone, every card fits, walk the shelf).

```sh
node harness/cli/ga.mjs verify games/sorter --only env,determinism,outcome,groundTruth
node harness/cli/ga.mjs arena games/sorter --split heldout --n 128 --policies informed,games/sorter/agents/ablated.mjs,random
node harness/cli/ga.mjs arena games/sorter --split heldout --n 128 --difficulty 0 --policies informed,random
```
