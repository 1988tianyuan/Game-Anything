# Glide Home — art direction

## Identity
A low-poly countryside in miniature under afternoon light. Soft patchwork fields, small houses and cone-shaped trees sit beneath faceted white clouds and a banded pastel sky. Keep the colours warm and muted, with a paper-like finish.

## Camera and silhouettes
Chase camera beside and behind the glider. The sailplane reads by its very long slender wings and teal
tips; the rival by coral tips; hawks by brown swept wings; people as round low-poly figures. Models are
scaled up (glider ×2.2, hawks ×2.6) so silhouettes read at phone size.

## Lighting and palette
One warm sun and a hemisphere light. Palette: periwinkle #8fa9e4, lilac #d7c3ee, peach #ffd2bd, sage
#9fc890, butter #e9d08a, terracotta #b98b6e, paper #fff8ef, teal #2f8f8a, coral #ff7d63 and plum #3b2f4a
for text. No pure black anywhere. The sky bands shift toward peach in the evening beat.

## Style choice
Low-poly with a pastel gradient sky, a project style of its own (ga.json `style.source: "project"`). It
keeps triangle counts low for software WebGL, makes thermals readable as clean shapes, and fits a calm,
sunny game about reading air. Alternatives were considered in style-frames.json.

## Tokens and type
`design/palette.json` is the single list of every colour the game draws (HUD, instruments, portraits,
the 3D world table in `game/world.js`) and every UI size, weight, radius and leading. `game/tokens.css`
exposes all of them on `:root`; `game/style.css` uses only those tokens for type and spacing, and only
palette colours. One typeface, Outfit SemiBold (`game/assets/fonts/outfit-600.woff2`, OFL), with the
system CJK sans for Chinese; canvas instruments read the same `--font-ui` token. Buttons are chunky toy
keys with a thick bottom edge; panels are paper cards with a plum outline and a soft drop.

## Asset pipeline
All world art is built in code at run time: terrain and fields as chunked merged geometry, instanced
trees and houses, merged faceted clouds, the gliders, hawks and people from primitives, and canvas
portraits for the radio. The cover key art was generated with the image tool from an in-game screenshot
as a style reference; prompts and hashes live in store/provenance.json.
