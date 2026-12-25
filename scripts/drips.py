"""Draw the drip glyphs that the Blood code hangs from the letters.

They have no width and sit at private characters, so nobody types them by accident. The counts
and lengths must match the constants in blood/effects/effects.blood.
"""

from __future__ import annotations

from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

STRANDS = 6
STRAND_STEP = 0.04  # em
DROP_SIZES = (33, 28, 22, 15, 8)  # radius, for a font with 1000 units per em
ROOT = 45  # how far a strand reaches up into the fang, so the two never come apart
STRAND_CHARACTER = 0xE000
DROP_CHARACTER = 0xE010


def teardrop(neck_top: float, neck: float, y: float, radius: float):
    """A drop centered at `y`, with a neck of half-width `neck` reaching up to `neck_top`."""
    pen = TTGlyphPen(None)
    r, k = radius, radius * 0.42
    pen.moveTo((-neck * 0.5, neck_top))
    if neck:
        pen.lineTo((neck * 0.5, neck_top))
    pen.qCurveTo((neck, y + r * 1.9), (r * 0.72, y + r * 0.7))
    pen.qCurveTo((r, y + k), (r, y))
    pen.qCurveTo((r, y - r), (0, y - r))
    pen.qCurveTo((-r, y - r), (-r, y))
    pen.qCurveTo((-r, y + k), (-r * 0.72, y + r * 0.7))
    pen.qCurveTo((-neck, y + r * 1.9), (-neck * 0.5, neck_top))
    pen.closePath()
    return pen.glyph()


def add_drips(font: TTFont) -> None:
    unit = font["head"].unitsPerEm / 1000
    glyphs = {}
    for i in range(1, STRANDS + 1):
        length = i * STRAND_STEP * 1000 * unit
        glyphs[STRAND_CHARACTER + i] = (f"strand.{i}", teardrop(ROOT * unit, 14 * unit, -length, 30 * unit))
    for i, radius in enumerate(DROP_SIZES, 1):
        r = radius * unit
        glyphs[DROP_CHARACTER + i] = (f"drop.{i}", teardrop(r * 2.6, 0, 0, r))

    font.setGlyphOrder(font.getGlyphOrder() + [name for name, _ in glyphs.values()])
    for character, (name, glyph) in glyphs.items():
        font["glyf"][name] = glyph
        glyph.recalcBounds(font["glyf"])
        font["hmtx"][name] = (0, glyph.xMin)
        for table in font["cmap"].tables:
            if table.isUnicode():
                table.cmap[character] = name
