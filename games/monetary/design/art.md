# Twelve Months at the Bank art bible

**Look:** a mid-century (1955–1965) editorial magazine illustration of a central bank's press hall.
Flat geometric shapes, confident brush-ink contours of varying weight, a limited spot-ink palette on
warm cream newsprint, round halftone dots wherever there is shadow or gradient, slight ink
misregistration and paper grain. Never photoreal, never 3D, never anime, never a cold pure black.

**Palette** (`design/palette.json`): ink navy for contours and text, cream paper for panels, vermilion
for hikes, alarms and the title, mustard for the hold stamp, oil and warm light, teal for cuts, calm
and the chalkboard, tan for wood and floor. Slate, night, oxblood and warm white are mixes used only
for shadows, overlays and type on vermilion. The UI tokens in `game/style-pack/` start from the
built-in Bold Comic kit with these inks mapped onto its roles (`game/style-pack/overrides.json`);
every CSS colour and canvas colour is read from those tokens. The type, spacing, leading and shape
tokens are declared beside the inks in `design/palette.json` (`properties`) and exposed on `:root`;
CSS and canvas text use only those tokens.

**Type:** Anton (OFL, shipped at `game/assets/style-bold-comic/display.woff2`) for nameplate,
stamps, gauges and press cards; Chinese falls back to the system sans (the system CJK sans / the fallback CJK sans).

**Scene:** one full-bleed press hall (`game/assets/art/hall.jpg`, generated). A tall window shows the
city — factories on the left, river and bridge on the right — that reacts months after each
decision. A chalkboard on the left wall carries the live chart. The chair stands at the podium; the
hawk sits left, the dove right; three reporters (photographer, radio man, wire reporter) fill the
foreground corners. The camera is straight on at standing height.

**Cast:** separate generated sprites in the same ink style, each with 2–5 expressions
(`chair-calm/announce/alarm/win/think`, `hawk-stern/shout/smug`, `dove-plead/happy`,
`cam-aim/flash/shock`, `wire-write/ask/gasp`, `radio-listen/ask/laugh`). Silhouettes differ: round
glasses and a red jacket; a long nose and pinstripes; a round white moustache and cardigan.

**Motion:** a rubber-stamp slam with a one-beat shake and flashbulb on every rate move; rate balloons
drift from the podium to the factories over two to three meetings (the policy lag) and burst where
they land; chimney smoke, amber oil haze and grey crunch clouds follow the economy; the year ends
with confetti or falling newspapers, then tomorrow's front page.

**UI:** newspaper furniture: a nameplate masthead, wire-service gauges, an EXTRA strip, round rubber
stamps for rate moves and speech cards for the press. Text sits on cream panels at 18 px or more.

**Provenance:** prompts and hashes for every generated file are in `game/assets/manifest.json` and
`design/art-provenance/`.
