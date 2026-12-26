<div align="center">

<h1>leet-blood</h1>

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="./assets/leet-blood-still.png" />
  <img alt="The word leet-blood in torn red letters. Drops grow from the fangs, fall, and splash into a pool of blood." src="./assets/leet-blood.gif" width="900" />
</picture>

<p>A torn, fanged font for horror games. A program inside it makes the letters bleed.</p>

<a href="https://github.com/theleetlabs/leet-blood/actions/workflows/ci.yml"><img alt="CI status" src="https://github.com/theleetlabs/leet-blood/actions/workflows/ci.yml/badge.svg?branch=main" /></a>

</div>

Use it for a title screen, a menu or the words "you died". It's free in commercial games too: the font is
under the SIL Open Font License and the code is MIT.

In a browser game the letters can drip while people play. You run the font through `web/host.js` and draw
the outlines it gives you ([example](#settings)). Game engines like Godot load it as an ordinary font, so
there you get the fangs without the drips. [Where it bleeds](#where-it-bleeds) has the full list.

The program is written in [Blood](https://blood-lang.org/), compiled to WebAssembly and stored in the font
file itself. It hangs drips from the fangs, and it can also put text on a wave or swap letters for 1337
digits. The letters started out as [Chakra Petch](https://github.com/m4rc1e/Chakra-Petch), and a script
carves them up.

## Run it locally

You need Node 20.19 or newer.

```sh
npm install
npm run dev
```

Open the address it prints. Click the word to type your own, or drag it: up for a wave, sideways to move
through time. The built font and pool module are in the repository, so this doesn't need Blood or Python.

## Settings

<img alt="The word leet-blood four times: plain, with drips, on a wave, and spelled with digits as 1337-b100d." src="./assets/settings.svg" width="840" />

Settings are OpenType features, the same switches that turn ligatures on and off.

| Feature | Values | What it does |
| --- | --- | --- |
| `WAVE` | 0 to 5, default 1 | Height of the wave. 0 is flat. |
| `DRIP` | 0 to 3, default 1 | How many letters drip. 0 is none, 3 is nearly all. Spaces and dashes stay dry. |
| `PHAS` | degrees, default 0 | Where the wave and drips are in their cycle. Change it over time to animate. |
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

Use the `.ttf` here, because HarfBuzz can't read compressed `.woff2` files directly.

With a HarfBuzz that has [its Wasm shaper turned on](#test-against-real-harfbuzz):

```sh
hb-view --features="WAVE=2,DRIP=3" -o out.png fonts/dist/leet-blood.ttf "leet-blood"
```

## How it works

Think of a font as a printer's drawer of metal letters, and the shaping engine as the person who sets
them in a row. That person normally works from a fixed rule book. This drawer comes with its own
instructions: set these as usual, then nudge each one up or down and let some of them drip.

1. `blood/` compiles to a 13 KB WebAssembly module that exports one function, `shape`.
2. `scripts/build_font.py` puts that module in a font table named `Wasm`.
3. [HarfBuzz](https://harfbuzz.github.io/), if built with its Wasm shaper, finds the table and
   calls `shape` for each run of text.
4. The Blood code asks HarfBuzz to shape the text normally, then changes the heights. For each
   letter that should drip, it reads the outline, finds a fang and adds a drop at the tip.

This bit of [`effects.blood`](blood/effects/effects.blood) times each drop (comments added). `turn` goes
from 0 to 1 and starts over:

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

### Credit

Putting a program in a font isn't our idea. HarfBuzz added its experimental
[Wasm shaper](https://github.com/harfbuzz/harfbuzz/blob/main/docs/wasm-shaper.md) in version 8.0, and that's
what makes this possible. Its [collection of examples](https://github.com/harfbuzz/harfbuzz-wasm-examples)
links to other fonts that do it, including [one with a language model inside](https://fuglede.github.io/llama.ttf/).

## Why it's a good fit for Blood

A function's signature says what it can reach. In [`shaper.blood`](blood/shaper/shaper.blood), `wave` can
only touch memory, while `fang` can also call HarfBuzz:

```rust
priv fn wave(run: Contents, em: Scale, features: u32, count: u32) needs { std.Unsafe }

priv fn fang(font: u32, glyph: u32, em: Scale, pick: u32) -> Option<(f32, f32)> needs { Host, std.Unsafe }
```

`fang` borrows the letter's outline from HarfBuzz and has to give it back. After this `defer` there are four
ways out of the function, and the outline is handed back on all of them:

```rust
let outline = Outline {}
if Host.copy_outline(font, glyph, mut outline) == 0 { return .None }
defer Host.free_outline(mut outline)
```

The pool's physics is a package with no capabilities (`caps: []`), so the compiler won't let it touch raw
memory, and its tests run without a browser. This is the ripple, from
[`pool.blood`](blood/pool/pool.blood):

```rust
pub fn ripple(c: Column, left: f32, right: f32, dt: f32) -> Column {
    let force = (left + right - c.up * 2.0) * SPREAD - c.up * PULL - c.speed * CALM
    let speed = c.speed + force * dt
    Column { up: c.up + speed * dt, speed }
}
```

## Where it bleeds

| Where | Fangs | Drips and wave |
| --- | :-: | :-: |
| The demo page, or any page using `web/host.js` | Yes | Yes |
| HarfBuzz built with its Wasm shaper | Yes | Yes |
| A normal web font in a browser | Yes | No |
| Godot and other game engines | Yes | No |
| Word, Figma and most other apps | Yes | No |

Browsers ignore the `Wasm` table. The demo page gets around that by downloading the font, taking the
module out of the table and running it, with `web/host.js` playing the part of HarfBuzz.

### What the demo page adds

The font's program grows each drop and lets it go. From there the page hands the drop to a second Blood
program, which does the fall, the splash and the ripples in the pool. That one is a separate 5 KB module,
`web/pool.wasm`, and isn't part of the font. `web/pool.js` lends it memory and reads back the results
for the page to draw.

The animation at the top of this README comes from the same two programs, with the wave set to 0.

## Change the Blood code

For this you also need Python 3.10 or newer, Clang with `wasm-ld`, and Blood 0.0.22.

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

Commit `fonts/dist` or `web/pool.wasm` along with your change, because the site is built from those files.

If the letters or drips look different, run `npm run media` to redraw the pictures in this README. It
needs `ffmpeg` and `rsvg-convert`.

Blood is an early pre-alpha and changes often. Its version is pinned in both `workspace.blood` and
`.github/workflows/ci.yml`, so update the two together.

## Good to know

- Drops can fall about 0.8 em below the line, so use a generous line height.
- The demo page only does left-to-right text. The font has no right-to-left letters.
- HarfBuzz refuses any module that exports `__wasm_call_ctors`, and Blood always exports it.
  `scripts/slim_wasm.py` checks that the function is empty, then removes the export.
- Blood uses Wasm SIMD by default. HarfBuzz's runtime is often built without it, so the build turns it
  off.
- A shaper can pick and place glyphs, but it can't draw, so every drop has to be a glyph. The font has
  strands in six lengths, and the code hides the top of each one inside a fang so it seems to grow
  smoothly.

## Test against real HarfBuzz

The HarfBuzz your system comes with almost certainly has the Wasm shaper turned off. This builds one
with it on, inside `build/`, and compares the results:

```sh
npm run harfbuzz        # needs meson, ninja, cmake, and glib, cairo and freetype headers
npm run test:harfbuzz
```

`tests/cases.json` holds HarfBuzz's own output. `npm test` checks `web/host.js` against the same file,
which is how we know the demo page and HarfBuzz agree. If you change the effect on purpose, run
`python3 scripts/test_harfbuzz.py --update`.

<details>
<summary>What's in each folder</summary>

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

## Contributing

Found a bug or have an idea? [Open an issue](https://github.com/theleetlabs/leet-blood/issues). Pull requests
are only open to collaborators, so please don't start on a fix before we've talked about it there.

## License

Everything in `fonts/` is under the [SIL Open Font License 1.1](LICENSE-OFL), because the letters come from
Chakra Petch, which uses it too. The rest of the repository is [MIT](LICENSE-MIT).

[fonts/FONTLOG.txt](fonts/FONTLOG.txt) lists what changed from the original font.
