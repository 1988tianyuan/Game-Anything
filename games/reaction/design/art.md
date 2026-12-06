# Not One Atom — art bible

## Look
A painterly gaslamp alchemist's workshop, seen straight on across the workbench. Oil-paint
brushwork with soft edges, warm lamp light pooling on brass and glass, and a violet-umber night
beyond the shop window. The customers, the alchemist and the cat are painted characters with
clear expressions (waiting, pleased, cross). The cover key art and the game share one look.

- **Brass:** dials, the balance, the coin and the HUD plates. Polished highlights run into deep bronze.
- **Glass:** jars, the flask and the still. Clear with mint-teal reflections; the contents show the substance colour.
- **Walnut:** the bench and the jar corks.
- **Parchment:** labels, speech bubbles and plates.
- **Verdigris:** "balanced" and "delivered".
- **Wine red:** the lever, misfires and lost reputation.

## Palette
The palette is `design/palette.json` (`palette`). `game/tokens.css` uses `--c-<name>` for palette entries. The canvas (`main.js`) and the HUD (`style.css`) read colours only through those
tokens. Alpha is applied to a token (`rgba(name, a)` in `main.js`, `color-mix(... transparent)` in CSS),
never to a new hue.

The core roles are:

| Role | Tokens |
|---|---|
| Brass | `brass-hi` #f3d48b · `brass` #c8913a · `brass-lo` #8a5a22 · `brass-deep` #b9822f · `bronze` #7a5220 |
| Walnut | `walnut` #6e4529 · `pipe` #7a4a26 · `cork-hi` / `cork-lo` |
| Parchment | `parch-hi` #fbefd6 · `parch-mid` #f1dcb4 · `parch-lo` #e8cc9c · `parchment` #f7e6c4 · `label` |
| Ink | `ink` #2b1c10 · `ink-warm` #3a2a22 |
| Verdigris | `verdigris` #2f7f78 · `verdigris-wash` · `verdigris-ink` · `mint` |
| Wine | `wine` #a8352c · `wine-lo` · `lever-red-hi` · `seal-hi` · `rose` |
| Lamp and night | `lamp` #e8c28a · `night` #2e2836 · `night-umber` |

The rest of the palette consists of the shades these props need:
- **Light and fire:** `flame*`, `fire-glow*`, `ember`, `flask-glow`, `flash`, `deliver-glow`.
- **Glass:** `glass-*`, `flask-*`.
- **Shadows:** `*-shadow`, `count-outline*`.
- **Smoke:** `smoke*`, `misfire-smoke`.

**Substance key.** The substance colours are a fixed key, one colour per atom or substance:
- `atom-<symbol>`: atom chips on the balance pans.
- `reagent-<formula>`: liquid in each reagent jar.
- `product-<formula>`: the product on each order.

They stay muted, so the brass and the lamp light still lead the eye. Highlights and shadows of a
substance colour come from shading that colour in `main.js`, never from a separate hue.

## Type
The face is Fraunces SemiBold, shipped as `game/assets/fonts/fraunces-600.woff2` (OFL-1.1, licence in
`game/assets/fonts/OFL.txt`). It falls back to Songti SC or Noto Serif CJK SC for Chinese.

Sizes, weights, line heights, spacing and radii are the `properties` in `design/palette.json`, used
as `var(--type-*)`, `var(--weight-*)`, `var(--leading-*)`, `var(--space-*)` and `var(--radius-*)`. The
canvas text uses `--font-ui` and the `--weight-*` tokens.

## Motion
Motion stays physical:
- Dials click with a spark.
- The beam swings and settles.
- Scoops drop into the flask.
- The lever pulls.
- The flask boils and glows.
- The cat startles.

With reduced motion, each action shows a static end state and no particles.
