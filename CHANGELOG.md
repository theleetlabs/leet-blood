# Changelog

## Unreleased

- A new demo page. Your text fills the first screen, and you can type in it or drag it.
- Drops now fall into a pool, splash and make ripples. A second Blood program, `web/pool.wasm`,
  does this. The font and its program are unchanged.
- The page compares the font with and without its program, shows the `drip` function choosing what
  a drop does, and draws the font file to scale.
- `npm run pool` builds the new program. CI builds and tests it too.
- A new README, with an animation. `npm run media` redraws its pictures from the real font.
- The "Run Blood" switch is gone. The comparison takes its place.
- The page's options look like blood-lang.org's tabs, and the word starts out flat, with no wave.

## 0.2.0

- Scarier letters: fangs on every edge that faces down, horns on top and tears down the sides.
- The Blood code now makes the letters drip. `DRIP` sets how many, from 0 to 3.
- Linting skips a local `.venv` folder.
- Drips use zero-width glyphs, so they never change spacing.
- The demo page uses the exact colors of blood-lang.org. It is dark only, like that site.

## 0.1.0

First version.

- A text shaper written in Blood 0.0.22 and stored in the font's `Wasm` table.
- Three settings: `WAVE` for height, `PHAS` for animation and `LEET` for 1337 digits.
- A demo page that runs the font's code in the browser.
- Tests that compare the page's results with real HarfBuzz.
