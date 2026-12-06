# Space Courier art bible

## Identity
A 1960s space-age travel poster pulled as a screen print. Flat shapes in five inks on warm paper, halftone
dots where a gradient would be, a little misregistration, paper grain over every frame (`main.js` multiplies
a fixed noise tile over the canvas). Hard offset shadows instead of soft drop shadows. Never photoreal, never
3D, never neon, never a cold pure black.

**Type:** Barlow Condensed Bold (OFL, shipped at `game/assets/fonts/barlow-condensed-700.woff2`) for the
nameplate, contract, meters and buttons, set in capitals with wide tracking like poster type; Chinese falls
back to the system sans (the system CJK sans / the fallback CJK sans). Sizes, spacing and tracking are tokens in
`design/palette.json`.

**Motion:** the hovered burn draws its orbit as a dashed orange ghost with the station's position at closest
approach; a burn kicks a flame and sparks with a one-beat shake; the target ring's dashes flow the way
stations travel; docking flashes paper and throws mustard confetti. Wins end in a mustard sunburst, losses
under red diagonal stripes. With reduced motion every change lands in one frame and ambient loops stop.

**UI:** poster furniture: a cream nameplate, a mustard contract tag, cream meter chips with ink shadows,
square print buttons floating over space. All text sits on opaque cream, mustard or ink.

## Camera and silhouettes
A poster Earth at true scale on an orbital plane tilted toward the viewer (flatter in landscape, rounder in
portrait), zoomed to fit the active contract's rings and the tug's orbit. Station rings are dashed print
lines; the tug's orbit is a two-ink line (ink under paper) so it reads over both space and Earth. Each
station has a distinct silhouette (Juniper's spoked wheel, Mustard's cargo drum with its crane, Halo's ringed sphere, Beacon's
striped tower) and the tug is a stubby orange hull with a round cockpit window and a cargo crate in its claws. Pip and Comet sit in the cockpit porthole at the lower
left; the dispatcher you left and the one you fly to sit in radio portholes at the lower right: Gus
(Juniper), Marisol (Mustard), Ade (Halo), Nanabo (Beacon).

## Lighting and palette
No modelled light: the sun is implied by two-tone cel shading, with halftone only inside shadows. Palette in `design/palette.json`: ink navy for space, contours and type; paper cream for
panels and the tug's own orbit; hot orange for speed-up burns, danger and the air shell; warm mustard for the
target ring, the fuel bar and cues; teal for slow-down burns, the departure window and "meet". Deep red and
deep teal are the darker pulls of the same inks, used where text or icons need 4.5:1 contrast; the pale
"meet" mint, porthole navy, paper shade, paper highlight and disabled grey are the only extra mixes. Every
colour the CSS and canvas paint with is declared there and reaches the page through `game/tokens.css`.

## Style choice
The poster style was chosen because the decade of the first orbital flights already had a visual language
for optimistic space travel, and because flat inks keep orbit lines, rings and the ghost legible over a busy
planet.

## Asset pipeline
Sprites, the planet and the backdrop were generated as four sheets from one shared style block,
each dispatcher and the cat derived from the Pip anchor so line weight
and inks match. A cut script removes the magenta key and trims each cell to WebP; prompts, sizes and hashes
are recorded in `game/assets/manifest.json`. Orbit lines, rings, grain, flames, confetti and end screens are
drawn by code from the tokens.
