---
name: ga-mod
description: Build always-on enhancements for a game the player already owns. Use when a player wants a real principle to change regular play in Minecraft, Civilization VI, Cities Skylines, GTA V on FiveM, Stardew Valley, or Terraria. Generate a standalone mod or combine it with a mod they use. Not for browser games; not for quizzes.
---

# Enhance a game you already play

The player can name a topic (“crop rotation”) or a game (“I play Stardew Valley”). Pick a real
rule that changes an existing system. The effect should appear in the player's own save or
world during regular play. For example, planting the same crop repeatedly can deplete the
nutrients it needs, so rotating crops changes the harvest. Use the game's controls and feedback.

Run the CLI from the workspace with `npx ga` or from source with `node harness/cli/ga.mjs`.

| Game | Enhancement | Installation |
| --- | --- | --- |
| Minecraft Java 1.21.1 | Real Ore Deposits (`real-ore-deposits`) | Install a world generation data pack. It affects new terrain. NeoForge is optional. |
| Civilization VI | River Silt (`river-silt`) | Enable the gameplay mod with Gathering Storm. |
| Cities: Skylines | Heat Island (`heat-island`) | Install the source mod and let the first game compile it. |
| GTA V | Real Grip (`real-grip`) | The FiveM server host installs the resource. |
| Stardew Valley 1.6 | Real Soil (`real-soil`) | Install the player ZIP through SMAPI. It includes the tester-built DLL. |
| Terraria | Tides (`tides`) | Install the source and build it once in tModLoader for Terraria 1.4.4. |

## Match a request

Write `request.json` using the player's words.

```json
{ "schemaVersion": 1, "entry": "topic", "locale": "en", "topic": "crop rotation", "ownedGames": ["stardew-valley"] }
```

A game request uses `"entry": "game"` and adds `gameId` and, when supplied, `edition`.
Run `npx ga mod match request.json`. A result marked `agent-can-generate` has a template.
For `planned`, keep the request for later. For `no-match` or `topic-not-covered`, explain which
mechanic would need a template and which existing templates cover related topics.
Keep the player's choice of game.

## Create or remix

```sh
npx ga mod init request.json my-mod
npx ga mod remix request.json ./Existing-Mod my-mod
```

Choose one command. `init` accepts `--template <id>`. `remix` accepts a folder or ZIP and
copies it into `base/` after checking the game matches. Minecraft and Stardew Valley keep the
base files alongside the enhancement. The other hosts integrate the enhancement with the
existing mod. Read the generated installation steps for that game. If `base/` changes, run
`remix` again.

Use `parameters.json` for the supported tuning options. Keep the deciding rules, sources,
simplifications and counterexamples in `design/knowledge.json`. Keep the link between the
player's action and its visible effect in `plan.json`. Run `npx ga mod plan my-mod` to check
the workspace.

## Build and verify

```sh
npx ga mod build my-mod
npx ga mod verify my-mod
```

`build` writes `builds/<sha256>/player.zip` with `INSTALL.md`. Identical inputs produce the same
ZIP. The first Stardew Valley build supplies source for the tester to compile. The player ZIP
includes the tester's DLL. Use the player ZIP to collect Stardew Valley host evidence.

`verify` checks the workspace and package, then reads `qa/<sha256>/host-check.json`. Each
template supplies six observations for the tester to make in a normal save or world. Record
installation, first visible effect, the outcome of a good decision, its counterexample,
behavior after reload, and behavior under different conditions. Record what happened and link
the evidence for each step. The host status stays `not_run` while evidence is pending. A
changed ZIP needs its own host check.

`ga mod release my-mod` copies the latest package into `mod-releases/<id>/` with its
`release.json`, `INSTALL.md` and `host-check.json`, and lists it in `mod-releases/index.json`.
It refuses a package whose in-game run has not passed. `ga mod release my-mod --preview`
lists such a package as untested instead: GameHub offers it under an untested label, and a
recorded failure takes it down. Stardew Valley tester source is never released. Release the
same workspace again after its run passes to mark it tested. GameHub lists only mods that have a
release or a preview; `ga mod match` still offers every mod.
