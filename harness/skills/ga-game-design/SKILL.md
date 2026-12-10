---
name: ga-game-design
description: Choose a genre and design a Game-Anything loop whose outcomes follow real domain rules. Use for the concept, first minute, playable decisions, difficulty and endings. Use ga-domain to source the rules. Not for sourcing the rules themselves or for art direction.
---

# Game design

## Who this is for

Two audiences play a learning game, and they need opposite things.

**The willing learner** already wants the knowledge. They will sit through a plain explanation
because the explanation is what they came for; terms, definitions and worked steps help them.

**The reluctant learner** does not want the knowledge and did not choose the game. A teacher, a
parent or a grade put them here. Nothing they feel is about the subject; everything they feel is
about whether the next ten seconds are worth staying for. Terms repel them, being taught at
repels them, and a clear explanation of something they never wanted is the exact shape of the
thing they are avoiding.

Unless `brief.md` states otherwise, design for the reluctant learner. The willing learner is
served by the same game and simply moves faster. The reverse is not true: a game built for the
willing learner loses the reluctant one inside the first minute, and no explanation recovers them.

What follows, and it is not negotiable:

- Interest comes from two feelings only — *I did that myself* and *it tricked me and I want it
  back*. Clarity, good numbers and well-written feedback produce neither.
- A knowledge point is playable when it contains something unfair, surprising or
  counter-intuitive: a place where the obvious answer turns out to be wrong. A knowledge point
  with no such place becomes a quiz, however the interface is dressed.
- Name a concept only after the player has done the thing it names. The name is a reward, never
  a door.

Inputs: `brief.md`, `requirements.json`, `design/knowledge.json`.
Outputs: `design/concept.md`, `design/design.md`.

## Concept (stage 4)

Start from the activity. In a fishing game, anglers pick water, depth and tackle, read the
bite and land the catch. Species, habitat, season and behaviour change what lands. The
collection gives players a reason to fish new waters. For a larger release, use
[ga-domain](../ga-domain/SKILL.md) to choose situations and rule families that add decisions.
Use the setting agreed in the brief. For a house release follow the [catalogue profile](../../README.md#catalogue-profile).
Run the seven-step [activity-first derivation](references/activity-first.md) and write
the practitioner, verb, stakes, rules, genre, collection and scale in `concept.md`.
Then run the [hook method](references/hooks.md): friction list, ban the five obvious concepts,
at least 22 hooks through 11 lenses, a four-line card each, and the eight tests. Only hooks that
score 10 of 16 go on to the vetoes below; every concept must be fun to watch as well as to play.
Then design each surviving concept backwards with [experience first](references/mda.md): the
experience the player should feel, the dynamics that produce it, then the rules. Run its early
loop: calibrate on the obvious design, have a separate reviewer score the rubric, revise up to
three rounds, and drop concepts that still fail. No template is chosen before this loop passes.

Read the genre cards in `genres/` whose "Knowledge fits" match the rule shapes in the knowledge
map. Write two or three concepts, one paragraph each: the player's role, the core verb, what is
at stake, and how the main skill rule decides wins and losses. Then veto any concept that fails:

1. **Ablation** – swap the domain rules for arbitrary ones: if play would feel the same, veto.
2. **Outside the loop** – the knowledge appears only in text, questions or rewards: veto.
3. **Number go up** – progress is only scrolling text or growing counters: veto.
4. **The person's words** – the concept contradicts a `user` requirement: veto.
5. **Reader** – the player would mostly read text, pick from cards or click a list of buttons on
   a panel: veto. Show a place with inhabitants, objects the player can act on and staged results.
   The built game is checked too: `ga verify` fails a game whose turns are mostly a worded choice
   menu (U28).
6. **Stepper** – the player carries out the domain's procedure step by step, each turn has one
   obviously right move, or the screen marks the next move: veto. Put the procedure's laws in the
   world and give the player a problem they do not solve for them (see the plays-itself red flags
   in [experience first](references/mda.md)).
7. **Explanation** – the concept's reason to exist is that it explains the rule clearly. Clear
   explanation is a property of a lesson, not of a game. If stripping the explanatory text
   leaves nothing worth doing, the design was a lesson with a skin: veto.
8. **Named too early** – a term, definition or formula appears before the player has done the
   thing it names: veto. Order is play, then consequence, then the name.
9. **Unnamed next** – at the end of a beat or a run the player cannot point at the specific
   thing they still want (a rival unseated, a route unopened, a number unexplained — not "the
   next level"): veto.
10. **Resemblance** – a quantity that decides the outcome stands in for the real one because it
    *looks* like it: the height where two tangents cross stands in for a limit, a bar's length
    stands in for a force, a full meter stands in for a probability. Resemblance is not identity:
    two tangents through a shared point cross at that point whatever the limit is. Veto until the
    faithfulness ledger in the Design stage shows the mechanism reads the quantity itself.

Each concept names the location, era, player verb and camera. Describe who or what moves on
screen, the targets of the player's actions, and the payoff the game should stage. Sketch two
different ways to frame the same decision. For example, a tactics board can show threats from
above, while a close inspection view can place the evidence and the disputed event in one shot.
Choose controls and a HUD that leave the action readable at the target play size. The card
examples show possible premises. Derive a fresh premise and give it a plain working title. Record the five catalogue IDs when preparing a portfolio submission.

Pick one and say why in `concept.md`. If the requested genre fails the veto, describe the
specific loop failure and offer the closest passing concept. From the matching [genre teardown](teardowns/),
pick one playable reference with a comparable core decision and payoff. In published `concept.md`
and `brief.md`, record its genre, mechanism, teardown path and comparison segment. Keep the
playable source and version in private working notes. Carry the reference into [play-first acceptance](../game-anything/references/acceptance.md).
Match the chosen genre card to
the [workflow ID](../ga-production/workflows/README.md#genre-card-routing), then pass the
concept and workflow to [production](../ga-production/SKILL.md).

## Design (stage 5)

`design.md` holds, in this order:

**Faithfulness ledger.** A game can be perfectly self-consistent and still teach a false rule.
`ga verify` checks that the domain rules decide wins and losses; it never checks that those rules
match the world, so a game can pass every check and still be wrong. This stage is where that is
caught, and the tool cannot catch it for you.

List every quantity that can decide a win or a loss, and answer three questions for each. A
quantity that leaves any question unanswered is a fabrication: do not build that mechanism.

1. **What is it called?** Its name, symbol and unit in the world outside the game. A quantity
   with no name out there is decoration, not knowledge.
2. **Where does its true value come from?** One source a reader could open: a formula, a clause,
   a measured dataset, a dated case.
3. **How does someone else check it without trusting you?** Name the action — substitute these
   numbers and compare, open this clause and compare, replay this case and compare. "It is
   obviously right" is not a check.

Rate each quantity by where its truth lives:

| Level | True value comes from | Check action | Passes when |
|---|---|---|---|
| **E1** | a closed-form result or a computable model | substitute numbers in a script, print mechanism output beside the true value | the numbers agree |
| **E2** | an authoritative text: guideline, code, standard, textbook | cite the clause, compare the staged consequence to it | the consequence matches the clause |
| **E3** | a real case that can be replayed | put the case in, see whether the same direction comes out | the direction agrees |
| **E4** | none of the above | hand it to a domain expert | **mark it unverified; it never counts as passed** |

Three rules hold at every level. Do the arithmetic with a script or a calculator, never in your
head — mental arithmetic bends toward the answer the design needs. Check three inputs: a typical
one, a boundary one, and the one you least want to test, because a wrong mechanism usually
survives the first two. And if a check fails the mechanism is void and the beat is redesigned —
never tune the mapping until it lands, since a mapping tuned to fit was never doing the work.

Write the ledger under the mechanic table, one row per quantity:
`quantity | unit | evidence level | source | check action | verdict`. An empty verdict, an E4 row
presented as passed, or a source nobody can open are the same failure. "This field is too complex
to check" decides which level applies, never whether one applies: complexity is not an exemption.

**Experience targets.** The primary and secondary experience as moments a player would retell,
the dynamic behind each and the behaviour a recording would show, copied from the passing
concept with its rubric scores. Every later section serves these.

**Knowledge → mechanic table.** One row per skill rule:
`rule | the world object the player manipulates | the decision it creates | what the misconception does in play | the feedback that shows why`.
Every row names the quantity the mechanic actually reads, and that quantity must already be a row
of the faithfulness ledger. A mechanic that reads a proxy for the rule's quantity is the
**Resemblance** veto, not a wording problem: named after the rule but measuring something else.
Name an object in the scene such as a cart, valve or courtier. In a card battler, give the
card a target in the world and stage its effect there. Name feedback the player can see or
hear in the world, such as a queue forming, a wall cracking or a customer leaving.

**Core loop** in one line: observe → decide → act → the world answers → read the result.
The loop should present consequential choices, whether they resolve per turn, per event or continuously.

**Opening.** What the player sees first, the one thing they can do, and how they learn it
by doing. They act on purpose within 30 seconds, with at most two controls introduced.
During the first minute, a new player should have met a meaningful decision, received a clear
response and seen what is at stake. Observe the normal opening before giving help.

**Beats.** Follow the rule dependencies. Give the player a safe first encounter, repeat under
pressure, stage a costly temptation and combine familiar rules. Introduce one new idea per
beat where possible and respect the two-concept ceiling.
Plan beats, difficulty, pacing and balance and write `design/levels.json` with `ga-level-design`.

**The hook (上头).** Aim for a game people want to replay. Teach the controls in the scene and let
the world's response reveal how the rules work (润物细无声). Design three nested loops and write each in
one line with its time scale:
- **Moment loop (seconds)**: act → instant, juicy answer in the world (ga-ux-flow feel tiers).
- **Run loop (minutes)**: a run, a day, a match or a level with rising stakes, a near miss that
  shows how close the player was, and a result screen staged as a ceremony.
- **Meta loop (hours)**: what persists and grows across runs (collection log, tech tree, city,
  roster, rank) and the next goal visible before the current one ends ("one more run").
Add variety the player can read (new situations, rare finds, rivals), choices that create
stories, and a reason to replay with a different strategy. The knowledge rides on all three:
it is what makes the moment land, the run succeed and the collection grow. The blind playtest
asks whether the player wanted another run; "no" is a P1.

**Rule granularity (the action grammar).** Express play as a small set of general verbs (often
move, speak/signal, interact, plus the genre's own: build, trade, aim…) acting on objects that
carry attributes, and let rules combine them, instead of one bespoke button per situation. Fine,
robust rules are what let strategies emerge, let agents find play humans did not script, and make
the same grammar the environment's action space for humans and agents alike. Systems depth comes
before visual polish: a beautiful world on thin rules is not immersive.
Give actions that share a verb the same explicit `type` in `legalActions()` and keep their
IDs stable per target. For example, two circuits can use `probe-input` and
`probe-output` with type `probe`.

**Win, lose, and recovery.** Losing must be possible through the misconceptions, legible
(the player can say why), and cheap enough to retry. Winning should take many decisions.

**Progress heuristic.** Define `progress(S)` in 0..1 as how close a careful player is to winning
(not just score). The search agent in `npx ga verify` uses it; a poor heuristic makes a winnable game
look unwinnable.

**Knowledge tags.** For each action, when it is `K:follow` and when `K:violate`. Tag the action
that acts out the misconception at the moment it would.

**Agent environment.** Name the capability, the longer-horizon task that exercises it and
the baseline to beat. Define the rules-based verifier, observations and legal actions, the
difficulty controls and the train/held-out split. Use the shared rules and test for leakage.
Follow [ga-environment](../ga-environment/SKILL.md).

**Scope.** List what is in this build, what is a thin stand-in, what is later. Cut features,
never the gates.

**Visible response.** For each verb from [activity first](references/activity-first.md),
name the acting role, the target, the first visible response and the state it exposes. A rival
can change posture, a crew can move a load, or a system can show a physical state change. Plan
idle, action and recovery for the chosen cast. Select speech, gesture and instrument feedback
where each helps the player read the decision.

## Feel rules that apply to every genre

- Every action answers within a fraction of a second: motion, sound, a number that moves.
- The cause of every loss is visible on screen at the moment it happens.
- Show consequences in the world first, numbers second, words last.
- Randomness creates situations; it should not decide outcomes the player could not influence.
- Each beat leaves the player with one clear next goal on screen.
