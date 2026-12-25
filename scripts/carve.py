"""Turn the clean base letters into the torn, fanged ones.

Fangs hang from every edge that faces down, horns rise from the ones that face up, and wedges
are torn out of the long sides. The amounts are random but seeded by the glyph's name, so a
rebuild always gives the same letters. Widths and kerning don't change.
"""

from __future__ import annotations

import random

import pathops
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

Point = tuple[float, float]
SHORT = 40  # edges shorter than this are left alone
STEM = 190  # edges up to this wide end in one fang, wider ones get a row of teeth


def edges(path: pathops.Path):
    """Straight edges of a path, as (start, end)."""
    start = here = (0.0, 0.0)
    for verb, points in path.segments:
        if verb == "moveTo":
            start = here = points[0]
        elif verb == "lineTo":
            yield here, points[0]
            here = points[0]
        elif verb == "closePath":
            if here != start:
                yield here, start
            here = start
        elif points:
            here = points[-1]


def polygon(points: list[Point]) -> pathops.Path:
    path = pathops.Path()
    pen = path.getPen()
    pen.moveTo(points[0])
    for point in points[1:]:
        pen.lineTo(point)
    pen.closePath()
    return path


def fangs(left: float, right: float, y: float, depth: float, rng: random.Random):
    """Teeth hanging from an edge. They start a little above it so the shapes join cleanly."""
    width = right - left
    if width <= STEM:
        tip = left + width * rng.uniform(0.2, 0.8)
        yield [(left, y + 4), (left, y), (tip, y - depth * rng.uniform(0.75, 1.15)), (right, y), (right, y + 4)]
        return
    count = round(width / 105)
    longest = rng.randrange(count)
    x = left
    for i in range(count):
        end = right if i == count - 1 else x + (right - x) / (count - i) * rng.uniform(0.8, 1.2)
        size = depth * (rng.uniform(0.9, 1.2) if i == longest else rng.uniform(0.3, 0.6))
        yield [(x, y + 4), (x, y), (x + (end - x) * rng.uniform(0.25, 0.75), y - size), (end, y), (end, y + 4)]
        x = end


def horn(left: float, right: float, y: float, rng: random.Random) -> list[Point]:
    """One corner of a top edge, pulled up to a point."""
    reach = min(right - left, 130) * rng.uniform(0.6, 0.95)
    height = rng.uniform(26, 58)
    if rng.random() < 0.5:
        return [(left, y - 4), (left - 4, y + height), (left + reach, y), (left + reach, y - 4)]
    return [(right - reach, y - 4), (right - reach, y), (right + 4, y + height), (right, y - 4)]


def tear(x: float, low: float, high: float, inward: int, rng: random.Random) -> list[Point]:
    """A thin wedge out of a vertical side."""
    y = rng.uniform(low + 45, high - 45)
    size = rng.uniform(12, 24)
    tip = (x + inward * rng.uniform(36, 68), y + rng.uniform(-34, 34))
    return [(x - inward * 6, y - size), (x - inward * 6, y + size), tip]


def carve(name: str, path: pathops.Path) -> pathops.Path:
    rng = random.Random(f"leet-blood/{name}")
    # Outer edges now run clockwise, so the ink is always on the right-hand side.
    path.simplify(fix_winding=True, keep_starting_points=False, clockwise=True)
    _, bottom, _, top = path.bounds
    if top - bottom < 200:  # dots, dashes and small accents
        return path
    add, cut = [], []
    for (x0, y0), (x1, y1) in list(edges(path)):
        if abs(y0 - y1) < 1 and abs(x0 - x1) >= SHORT:
            left, right = sorted((x0, x1))
            if x1 < x0:  # faces down
                outside = y0 < bottom + 60
                add += fangs(left, right, y0, 135 if outside else 58, rng)
            elif y0 > top - 60:
                add.append(horn(left, right, y0, rng))
        elif abs(x0 - x1) < 1 and abs(y0 - y1) > 170:
            low, high = sorted((y0, y1))
            inward = 1 if y1 > y0 else -1
            for _ in range(1 + (high - low > 420)):
                if rng.random() < 0.65:
                    cut.append(tear(x0, low, high, inward, rng))
    result = pathops.op(path, _union(add), pathops.PathOp.UNION) if add else path
    if cut:
        result = pathops.op(result, _union(cut), pathops.PathOp.DIFFERENCE)
    return result


def _union(shapes: list[list[Point]]) -> pathops.Path:
    whole = pathops.Path()
    for shape in shapes:
        whole = pathops.op(whole, polygon(shape), pathops.PathOp.UNION)
    return whole


def carve_font(font: TTFont) -> None:
    glyph_set = font.getGlyphSet()
    drawn = {}
    for name in font.getGlyphOrder():
        recording = DecomposingRecordingPen(glyph_set)
        glyph_set[name].draw(recording)
        if not recording.value:
            continue
        path = pathops.Path()
        recording.replay(path.getPen(glyphSet=None))
        pen = TTGlyphPen(None)
        carve(name, path).draw(pen)
        drawn[name] = pen.glyph()
    for name, glyph in drawn.items():
        advance, _ = font["hmtx"][name]
        font["glyf"][name] = glyph
        glyph.recalcBounds(font["glyf"])
        font["hmtx"][name] = (advance, glyph.xMin if glyph.numberOfContours else 0)
