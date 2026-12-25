<div align="center">

<h1>leet-blood</h1>

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="./assets/leet-blood-still.png" />
  <img alt="The word leet-blood in torn red letters. Drops grow from the fangs, fall, and splash into a pool of blood." src="./assets/leet-blood.gif" width="900" />
</picture>

<p><strong>A torn, fanged font with a program inside it that makes the letters bleed.</strong></p>

<p>This is an experimental font, made for fun.</p>

<p>
  <a href="#run-it-locally">Run it</a> &middot;
  <a href="#settings">Settings</a> &middot;
  <a href="#how-it-works">How it works</a> &middot;
  <a href="#where-it-bleeds">Where it bleeds</a> &middot;
  <a href="#change-the-blood-code">Change it</a>
</p>

<a href="https://github.com/theleetlabs/leet-blood/actions/workflows/ci.yml"><img alt="CI status" src="https://github.com/theleetlabs/leet-blood/actions/workflows/ci.yml/badge.svg?branch=main" /></a>

</div>

The program is written in [Blood](https://blood-lang.org/), compiled to WebAssembly and stored in the
font file. It hangs drips from the fangs, puts text on a wave and can turn letters into 1337 digits.
The letters are based on [Chakra Petch](https://github.com/m4rc1e/Chakra-Petch), carved up by a script.

## Run it locally

You need Node 20.19 or newer.

```sh
npm install
npm run dev
```

Open the address it prints. You can type your own text and drag it around. The built font and pool module
are in the repository, so you don't need Blood or Python for this.

## Settings

<img alt="The word leet-blood four times: plain, with drips, on a wave, and spelled with digits as 1337-b100d." src="./assets/settings.svg" width="840" />

The program reads its settings from OpenType features, the same mechanism that turns ligatures on
and off.

| Feature | Values | What it does |
| --- | --- | --- |
| `WAVE` | 0 to 5, default 1 | Height of the wave. 0 is flat. |
| `DRIP` | 0 to 3, default 1 | How many letters drip. 0 is none, 3 is nearly all. Spaces and dashes stay dry. |
| `PHAS` | degrees, default 0 | The moment in the wave and the drips. Change it over time to animate. |
| `LEET` | 0 or 1, default 0 | Swaps A E I L O S T for 4 3 1 1 0 5 7. |

From JavaScript:

```js
import { BloodFont } from "./web/host.js";

const bytes = await (await fetch("leet-blood.ttf")).arrayBuffer();
const font = new BloodFont(bytes);
const { glyphs, width } = font.shape("leet-blood", { WAVE: 2, DRIP: 3 });
// Each glyph has id, x, y, advance and cluster. Drips are glyphs too, with an advance of 0.
// font.path(id) gives its SVG path.
```

Use the `.ttf` here. HarfBuzz can't read compressed `.woff2` files directly.

With HarfBuzz:

```sh
hb-view --features="WAVE=2,DRIP=3" -o out.png fonts/dist/leet-blood.ttf "leet-blood"
```

## How it works

Picture a printing shop. The font is the drawer of metal letters, and the shaping engine is the
person who sets them in a row. Normally that person works from a fixed rule book. leet-blood keeps
its own instructions in the drawer: "set these as usual, then nudge each one up or down and
let some of them drip."

In real terms:

1. `blood/` compiles to a 12 KB WebAssembly module that exports one function, `shape`.
2. `scripts/build_font.py` puts that module in a font table named `Wasm`.
3. [HarfBuzz](https://harfbuzz.github.io/), if built with its Wasm shaper, finds the table and
   calls `shape` for each run of text.
4. The Blood code asks HarfBuzz to shape the text normally, then changes the heights. For each
   letter that should drip, it reads the outline, finds a fang and adds a drop at the tip.

This is the part that times each drop, with comments added, from
[`effects.blood`](blood/effects/effects.blood). `turn` goes from 0 to 1 and starts over:

```rust
if turn < 0.6 {
    let grown = turn / 0.6
    strand(longest * grown * grown)      // swell and stretch
} else {
    let gone = (turn - 0.6) / 0.4
    let size = (gone * DROPS.to_f32()).to_u32() + 1
    Drip {                               // let go
        drop: if size > DROPS { DROPS } else { size }
        fall: longest + gone * gone * 0.45
        ..strand(longest * (1.0 - gone))
    }
}
```

## Where it bleeds

| Where | Fangs | Drips and wave |
| --- | :-: | :-: |
| The demo page, or any page using `web/host.js` | Yes | Yes |
| HarfBuzz built with its Wasm shaper | Yes | Yes |
| A normal web font in a browser | Yes | No |
| Word, Figma and most other apps | Yes | No |

Browsers ignore the `Wasm` table. The demo page gets around that: it downloads the font, takes the
module out of the table and runs it, with `web/host.js` playing the part of HarfBuzz.

### What the demo page adds

The font's program grows each drop and lets it go. On the demo page, a second Blood program then
takes over the fall, the splash and the ripples in the pool. It is a separate 5 KB module,
`web/pool.wasm`, and isn't part of the font. `web/pool.js` lends it memory and reads back the
results, and the page draws them.

The animation at the top of this README was made with the same two programs, with the wave set to 0.

## Change the Blood code

You also need Python 3.10 or newer, Clang with `wasm-ld`, and Blood 0.0.22.

```sh
# Clang and wasm-ld
sudo apt install clang lld        # Ubuntu, Debian
brew install llvm lld             # macOS, then add both to your PATH:
export PATH="$(brew --prefix llvm)/bin:$(brew --prefix lld)/bin:$PATH"

# Blood
curl -fsSLO https://github.com/anomalyco/blood/raw/HEAD/tools/install/install.sh
sh install.sh --version 0.0.22
export PATH="$HOME/.blood/bin:$PATH"

pip install -r requirements.txt
```

Edit `blood/effects/effects.blood`, or `scripts/carve.py` to change the letters, then:

```sh
npm run test:blood    # type-check and test the Blood code
npm run font          # compile it and rebuild the font
npm run dev           # see it
```

To change how drops fall or the pool moves, edit `blood/pool/pool.blood`, then:

```sh
npm run test:blood
npm run pool          # compile it to web/pool.wasm
```

If the letters or drips look different, run `npm run media` to redraw the pictures in this README. It
needs `ffmpeg` and `rsvg-convert`.

Commit `fonts/dist` or `web/pool.wasm` along with your change. The site is built from those files.

Blood is an early pre-alpha and changes often, so the version is pinned in `workspace.blood` and in
`.github/workflows/ci.yml`. Update both together.

## Good to know

- **HarfBuzz is strict about modules.** It refuses any that export `__wasm_call_ctors`, and Blood
  always does. `scripts/slim_wasm.py` removes that export after checking the function is empty.
- **No SIMD.** Blood uses Wasm SIMD by default, but HarfBuzz's runtime is often built without it,
  so the build turns it off.
- **Every drop is a glyph.** A shaper can pick and place glyphs, but it can't draw. So the font has
  strands in six lengths, and the code hides the top of each one inside a fang to make it seem to
  grow smoothly.
- **Give it room.** Drops can fall about 0.8 em below the line, so use a generous line height.
- **Left to right only on the demo page.** The font has no right-to-left letters.

## More

<details>
<summary><strong>Test against real HarfBuzz</strong></summary>

The HarfBuzz your system comes with almost certainly has the Wasm shaper turned off. This builds
one with it on, inside `build/`, and compares the results:

```sh
npm run harfbuzz        # needs meson, ninja, cmake, and glib, cairo and freetype headers
npm run test:harfbuzz
```

`tests/cases.json` holds HarfBuzz's own output. `npm test` checks `web/host.js` against the same
file, which is how we know the demo page and HarfBuzz agree. If you change the effect on purpose,
run `python3 scripts/test_harfbuzz.py --update`.

</details>

<details>
<summary><strong>Put it on GitHub Pages</strong></summary>

1. Push this folder to a repository with `main` as its default branch.
2. In the repository, open **Settings**, then **Pages**, and set **Source** to **GitHub Actions**.
3. Push again, or run "Deploy to GitHub Pages" from the **Actions** tab.

The site appears at `https://<username>.github.io/<repository>/`. On a free GitHub plan the
repository has to be public.

</details>

<details>
<summary><strong>What's where</strong></summary>

```
blood/effects/     the wave, drips and digits, with tests
blood/shaper/      the entry point and the calls to HarfBuzz
blood/pool/        how drops fall and the pool ripples, with tests
blood/basin/       the pool's entry points, and the memory it shares with the page
fonts/src/         the original font
fonts/dist/        the built font and module
scripts/           carve.py cuts the letters, drips.py draws the drops, build_font.py runs it all,
                   build_pool.py builds the pool, make_media.js draws this page's pictures
web/               the demo page, host.js, which runs the font's module, and pool.js, which runs
                   the pool's
assets/            the pictures in this README
tests/             tests, and reference output from HarfBuzz
```

</details>

## License

The code is [MIT](LICENSE). The font files are under the
[SIL Open Font License](fonts/OFL.txt), and changes to the original are listed in
[fonts/FONTLOG.txt](fonts/FONTLOG.txt).
