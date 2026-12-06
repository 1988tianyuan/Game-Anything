# Tomorrow's Sky: art bible

## Identity
An original cel-shaded anime landscape. The sky is the game board, so it takes the upper half
of every frame and changes with the simulated weather hour by hour. Painted land and
characters sit under one key light (summer afternoon, upper right), and code re-lights them
for dawn, dusk, overcast and storm. The style does not imitate any studio, film or artist.

## Camera and silhouettes
- Wide side view from a hilltop weather station across an inland farming valley. West is left and
  east is right, matching the telegraph tags (Westbrook on the left, Eastfield on the right).
- There are three actors at the foot of the frame: Yun the forecaster beside the hut, Grandpa Gu (the
  almanac rival) on the left, and the townsperson whose plan depends on tomorrow between them.
- The forecast flags hang on a line from a post to the station mast. Each flag shape reads without
  text (sun disc, cloud, drops, bolt, fog bands). The temperature pennants are triangles with
  up and down arrows.

## Lighting and palette
Five roles plus ink: cerulean sky `#5da9e9`, cream cloud `#fff6e6`, periwinkle shade `#9aa6d6`,
meadow `#7cbf5b`, sunflower and terracotta accents `#f5c042` / `#d96f48` (terracotta text on cream darkens to `#a8482a` for 5.4:1 contrast), and indigo ink `#2e3352`
(never pure black). `design/palette.json` lists every colour the game paints (the five roles plus the hour-by-hour sky stops, flag cloths, wood and instrument tones), and its `properties` hold every UI size, weight and typeface; `game/style.css` exposes all of them as root custom properties and the canvas reads its type from them. Weather recolours the world through a multiply tint and a land buffer:
- overcast: grey-lilac;
- storm: indigo with lightning flashes;
- fog: cream veil;
- dusk: apricot.

## Style choice
Hard-edged cel shading: a flat base, one shadow band and a thin rim light on each surface. Fine
indigo line art. Painted texture appears only inside large flat land shapes. The clouds are
painted sprites of each the governing meteorological source genus the rules use (Ci, Cs veil, As/Ns, Sc, Cu, Cg, Cb, St fog),
so a player can learn the genera by sight.

## Asset pipeline
The art comes from five generation jobs (land, clouds, station, town, yun) using the host
image tool. Their prompts are in `design/art-provenance/*.json`. Each sheet is drawn on flat #FF00FF and keyed and cropped. The landscape is the anchor for the set and every other sprite derives
from it. The sky, sun, moon, halo, rain, fog, lightning, flags, instruments and HUD are drawn
in code.
