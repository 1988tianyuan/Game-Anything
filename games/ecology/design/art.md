# Ten Winters — art direction

## Identity
A warden's shadow-box diorama: the valley is built from layered sheets of matte construction paper, every animal and person is a hand-cut figure standing on the paper floor, and soft drop shadows separate the layers. Warm cream paper, sage meadow, deep pine teal, vermilion and sun gold; no ink outlines, no glossy 3D, no pure black.

## Camera and silhouettes
Fixed raised front view into the box. Silhouettes are chosen to read at thumbnail size: the warden's vermilion jacket against green, the rancher's wide hat, the biologist's round parka, deer with pale rumps, wolves as grey-teal wedges. Actors are sorted by their feet and scaled smaller toward the horizon so the herd reads as a crowd in depth.

## Lighting and palette
Soft top-left light; every cut-out carries a short blurred shadow toward the lower right, baked into the sprite at load. Autumn adds a warm ochre wash, deep winters a cold blue-grey wash and falling paper snow, an overgrazed meadow shows bare tan patches. Palette: #F4EAD6 paper, #8FA876 sage, #2F4A4A pine, #B4442F vermilion, #E8B04B gold, #C7834B ochre, #59626E slate.

## Style choice
Cut-paper was chosen because an ecosystem is a set of layers that depend on each other, and paper layers show that literally: the meadow is a sheet under the herd, the pack a sheet above it, and the census ribbon is a paper strip pinned to the sky. It is also clearly different from the house style's painted courtroom look.

## Asset pipeline
Four generated sheets (cast, animals, props, valley plate) from the built-in image tool with a shared palette and craft description, each on a flat magenta key. A local script keys out the magenta, slices the grid and scales each sheet uniformly, so relative sizes stay consistent. Shadows, tints, snow, grass blades and the ribbon chart are drawn in code over the sprites. Provenance for every file is in game/assets/manifest.json.

## Tokens

`design/palette.json` is the project style definition the harness reads: `palette` holds the five roles (paper, meadow, pine, vermilion, straw) plus every supporting tint the renderer and UI actually paint, and `properties` holds the type and spacing tokens. `game/style.css` exposes all of them on `:root`, and the canvas text reads its weight and family from the same tokens, so a colour or size outside the file is a conformance error rather than a quiet drift.
