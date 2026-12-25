"""Build fonts/dist/leet-blood.ttf and .woff2.

    python scripts/build_font.py              compile the Blood shaper, then build the font
    python scripts/build_font.py --prebuilt   reuse the shaper committed in fonts/dist
"""

from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys
from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.ttLib.tables.DefaultTable import DefaultTable

from carve import carve_font
from drips import add_drips
from slim_wasm import WasmError, slim

ROOT = Path(__file__).resolve().parent.parent
BASE_FONT = ROOT / "fonts/src/ChakraPetch-Bold.ttf"
DIST = ROOT / "fonts/dist"
SHAPER = DIST / "shaper.wasm"
RAW = ROOT / "build/shaper.raw.wasm"
FAMILY = "leet-blood"
POSTSCRIPT_NAME = "LeetBlood-Regular"
VERSION = "0.2.0"


def find_blood() -> str:
    local = Path.home() / ".blood/bin/blood"
    blood = shutil.which("blood") or (str(local) if local.exists() else None)
    if not blood:
        sys.exit("Can't find the Blood compiler. Install it (see README) or pass --prebuilt.")
    return blood


def compile_blood(package: str, raw: Path) -> bytes:
    raw.parent.mkdir(exist_ok=True)
    command = [find_blood(), "build", package, "--target", "wasm32-unknown-unknown",
               "--emit", "cdylib", "--opt", "s", "-o", str(raw)]
    # HarfBuzz's runtime is usually built without SIMD, so don't use it.
    env = {**os.environ, "BLOOD_CPU": "-mno-simd128"}
    subprocess.run(command, cwd=ROOT, env=env, check=True)
    return raw.read_bytes()


def rename(font: TTFont) -> None:
    names = font["name"]
    copyright_line = names.getDebugName(0)
    for name_id in (3, 8, 9, 11, 12, 16, 17):  # the original's IDs, vendor and links
        names.removeNames(nameID=name_id)
    values = {
        0: f"{copyright_line}. leet-blood modifications: Copyright 2026 the leet-blood authors.",
        1: FAMILY,
        2: "Regular",
        3: f"{VERSION};{POSTSCRIPT_NAME}",
        4: FAMILY,
        5: f"Version {VERSION}",
        6: POSTSCRIPT_NAME,
        10: "Chakra Petch Bold, torn and fanged, with code written in Blood inside the font file that makes it drip.",
    }
    for name_id, value in values.items():
        names.setName(value, name_id, 3, 1, 0x409)
        names.setName(value, name_id, 1, 0, 0)
    # One weight, sold as Regular, so apps don't look for a missing one or fake a bolder one.
    font["OS/2"].usWeightClass = 400
    font["OS/2"].fsSelection = (font["OS/2"].fsSelection & ~0b100001) | 0b1000000
    font["head"].macStyle &= ~0b11


def build_font() -> None:
    font = TTFont(BASE_FONT, recalcTimestamp=False)
    del font["DSIG"]  # the original's signature no longer applies
    rename(font)
    carve_font(font)
    add_drips(font)
    glyf = font["glyf"]
    y_min = min(glyf[name].yMin for name in font.getGlyphOrder() if glyf[name].numberOfContours)
    y_max = max(glyf[name].yMax for name in font.getGlyphOrder() if glyf[name].numberOfContours)
    font["OS/2"].usWinDescent = max(font["OS/2"].usWinDescent, -y_min)
    font["OS/2"].usWinAscent = max(font["OS/2"].usWinAscent, y_max)
    table = DefaultTable("Wasm")
    table.data = SHAPER.read_bytes()
    font["Wasm"] = table
    for flavor, suffix in ((None, "ttf"), ("woff2", "woff2")):
        font.flavor = flavor
        path = DIST / f"leet-blood.{suffix}"
        font.save(path)
        print(f"{path.relative_to(ROOT)}  {path.stat().st_size:,} bytes")


def main() -> None:
    parser = argparse.ArgumentParser(description="Build the leet-blood font.")
    parser.add_argument("--prebuilt", action="store_true", help="skip the Blood compiler")
    args = parser.parse_args()
    DIST.mkdir(parents=True, exist_ok=True)
    try:
        if not args.prebuilt:
            SHAPER.write_bytes(slim(compile_blood("shaper", RAW)))
        build_font()
    except (WasmError, subprocess.CalledProcessError) as error:
        sys.exit(f"build failed: {error}")
    print(f"{SHAPER.relative_to(ROOT)}  {SHAPER.stat().st_size:,} bytes of Blood")


if __name__ == "__main__":
    main()
