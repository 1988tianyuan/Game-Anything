# Piece by Piece — art bible

- Look: Chinese ink wash on warm rice paper. Wet grey washes, dry-brush contours, visible paper fibre,
  soft bleeding edges. Never flat vector, never glossy 3D, never cold pure black.
- Palette (design/palette.json): rice paper, ink, wash grey, seal red, ochre lamplight, counter wood.
  Seal red is reserved for stamps, the active prompt, lanterns and the sound rack label.
- Light: late-afternoon to lantern-hour warmth from the left; mist and ink hills behind the street.
- Setting: an inland old-town market street seen from behind the calligrapher's counter. Shops line
  both sides and hang carved signboards. Every sign the player makes goes up on a beam (DOM text over
  the generated blank signboard, so glyphs are real type, not painted).
- Cast: the calligrapher (high ponytail, red ribbon, ink-stained sleeves) appears in the HUD portrait,
  and six customers (tea house, herbalist, noodle cook, tailor, smith, kite boy) each come in idle /
  joy / angry poses. All are chroma-keyed from generated 3×3 sheets (design/provenance/*.json).
- UI: paper cards with ink borders, regular-script (楷书) system type for glyphs (Kaiti SC / STKaiti / KaiTi, falling back to Songti), the shipped Cormorant Garamond (OFL) for Latin text. Every colour and size comes from design/palette.json.
  Part tiles are paper chips with the glyph large and the gloss and pinyin small. Text never sits on
  the painting without a card.
- Motion: the brush stroke reveals the glyph; the seal thumps in with a hit-stop and red spark burst;
  a wrong result crumples the paper; a fake one blots it. Idle motion (petals, incense smoke, sign
  sway, prompt nudge) is a pure function of frame time. Under reduced motion it is off and results
  appear without movement.
- Anchor: game/assets/art/street-wide.webp. All other generated art derives from it
  (game/assets/manifest.json).
