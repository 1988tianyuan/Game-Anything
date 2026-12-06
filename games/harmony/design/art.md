# Street Band — art

## Identity

A risograph gig poster come alive: coarse halftone dots, overprinted spot inks with slight
misregistration, newsprint paper showing through, chunky ink outlines on every character. Every
frame should read as a printed street poster first and a game second.

## Camera and silhouettes

Fixed frontal street-level view. Four band members stand in a row on a milk-crate stage with
distinct silhouettes: a small drummer behind a kit, a tall thin sax player in a hat, a keytar player
with headphones, a broad bassist with an upright bass. Six fans stand in the foreground, three facing
in from each side, each with a cheering and a bored pose.

## Lighting and palette

Dusk: warm yellow lamp light against a violet-blue brick wall. Inks: paper #F2EADB, pink #FF4FA3,
blue #2F5FD0, yellow #FFC22E, dark #2E2A4F, with violet, green and coral accents. Function colours
are fixed: tonic blue, predominant yellow, dominant pink. Loss tints the street blue with a halftone
night overlay.

## Palette and type tokens

This is a project style (`ga.json` `style.source: "project"`). `design/palette.json` supplies `game/tokens.css`,
with each ink as `--c-<name>` and
each type, leading, tracking, space and radius value as a declared property. The HUD (`style.css`)
uses only `var(--…)` tokens. The canvas (`main.js`) reads inks through `col(name)` and `rgba(name, a)`,
and reads type sizes through `--type-*` tokens. Alpha is applied to an ink, never to a new hue.

| Role | Tokens |
|---|---|
| Paper | `paper` #f2eadb · `paper-hi` #fff8ea (focused ticket, hit flash) · `ticket` #efe4d2 (later tickets) |
| Key line | `dark` #2e2a4f: outlines, shadows, text |
| Function inks | `blue` #2f5fd0 tonic · `yellow` #ffc22e predominant · `pink` #ff4fa3 dominant |
| Accents | `coral` #ff7a45 (pre-cadence flag, PD pad halftone) · `violet` #6b3fa0 (paving halftone) · `green` #3f8f5a (tick sticker, half-cadence flag) |

**Face.** The display face is Anton 400 (OFL), shipped at `game/assets/fonts/anton-400.woff2` with its
licence in `fonts/OFL.txt`. CJK text falls back to the system CJK sans or the fallback CJK sans SC.
- `--font-ui`: the HUD.
- `--font-mark`: the pad numerals.
- `--font-print` / `--font-print-cjk`: canvas print.

**Canvas sizes.** These are ratio tokens in px units: the drawn size is the token times the box it
prints into. Examples: `--type-syllable: 0.5px` × ticket height, and `--type-stamp: 0.45px` × band
height.

**Layers.**
- `#street` holds the scaled picture and the lamp's resting glow. It is painted once per layout.
- `#lamp` holds the street around the lamp with the glow at its beat peak. Its opacity `--level` (0–1)
  is the beat's breath. The screen glow is linear in its alpha, so this plain fade between the resting
  and peak copies is exactly the breathing glow.
- `#stage` paints only what moves.

## Style choice

Risograph pop-art was chosen over a clean vector look because three spot inks map one-to-one onto the
three harmonic functions, and because a printed poster suits a street band. With fewer than three inks the pads lose the
function colours.

## Asset pipeline

One generated hero background is the style anchor; band and crowd sheets are generated with the
anchor as reference, cut into per-pose sprites, and recorded in
`game/assets/manifest.json` with prompts and provenance. Pads, lead sheet, stamps, bursts, coins and
speech bubbles are drawn in code with the same inks and halftone tiles.
