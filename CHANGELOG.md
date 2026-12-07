# Changelog

## Unreleased

- Supported coding agents are now one list, `integrations/hosts.json`. The installer, `ga doctor`, review sessions, plugin manifests and the host tables in the docs all read it, and one shared instructions file replaces the seven per-host templates. The README shows which tools support automated review and model hosts.
- `install.sh --nanobot` installs for nanobot. It copies the skills into `.agents/skills`, because nanobot skips skills that link outside that folder, and `ga doctor` reports whether nanobot can load them.
- Fix `ga init` and template builds on Windows, which refused to move the finished game folder into place (`EPERM`).
- `ga mod` turns a learning request into a mod, world or content pack for a game the player already owns, or adds the challenge to a mod they already use. Packages are deterministic ZIPs with an install guide; `ga mod verify` reports `not_run` until a run in the real game is recorded for those exact bytes. GameHub lists every challenge and offers a download only for verified releases.

## 0.1.1 (2026-12-06)

- Create original browser games whose domain rules drive both ordinary play and headless agent training. Play and training share rules, seeds and rewards.
- Start with a browser engine template or a playable genre template, including the bilingual room-management bakery. Two additional engine templates provide separate web export paths.
- Choose from 13 style packs (all in preview) or bring a project style. Approve the style on desktop and phone, then play the greybox and revise the slice with the maintainer.
- Use the six game checks to review playability, newcomer understanding, visual quality, fair challenge, rule fidelity and reproducible training.
- Run deterministic environments over JSON Lines or HTTP. Use the JavaScript and .py clients, the single-agent and multi-agent adapters, and tools for baseline matches, difficulty windows, replay and run cards.
- Browse the launch catalogue in GameHub, play in the browser and download offline games or agent environments.
- Install the harness for supported coding agents. The release package includes the CLI, guidance, templates and third-party notices.

### Launch games

- Truss Me! · `games/bridge/`
- Light the Town · `games/circuits/`
- Ten Winters · `games/ecology/`
- What Will Bloom · `games/genetics/`
- Glide Home · `games/glider/`
- Piece by Piece · `games/hanzi/`
- Street Band · `games/harmony/`
- Twelve Months at the Bank · `games/monetary/`
- 异议！ · `games/objection/`
- Space Courier · `games/orbit/`
- Auntie Chen's Pills · `games/pharma/`
- Not One Atom · `games/reaction/`
- Big-O Warehouse · `games/sorter/`
- Green Wave · `games/traffic/`
- Who's Next · `games/triage/`
- Tomorrow's Sky · `games/weather/`
