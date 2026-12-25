import sys
import unittest
from pathlib import Path

from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import drips  # noqa: E402
from carve import carve_font  # noqa: E402
from slim_wasm import EXPORT, IMPORT, WasmError, read_exports, read_imports, sections, slim  # noqa: E402

DIST = ROOT / "fonts/dist"
HEADER = b"\0asm\1\0\0\0"
# One type (no arguments, no result) used by three functions, and one page of memory.
TYPES = b"\x01\x04\x01\x60\x00\x00" + b"\x03\x04\x03\x00\x00\x00" + b"\x05\x03\x01\x00\x01"


def export(name, kind, index):
    return bytes([len(name)]) + name.encode() + bytes([kind, index])


def module(ctors_body, *extra):
    exports = [export("memory", 2, 0), export("shape", 0, 0), export("__wasm_call_ctors", 0, 1), export("helper", 0, 2)]
    body = bytes([len(exports)]) + b"".join(exports)
    bodies = [b"\x00\x0b", ctors_body, b"\x00\x0b"]
    code = b"\x03" + b"".join(bytes([len(b)]) + b for b in bodies)
    return HEADER + TYPES + bytes([7, len(body)]) + body + b"".join(extra) + bytes([10, len(code)]) + code


class SlimTest(unittest.TestCase):
    def test_keeps_only_what_harfbuzz_needs(self):
        parts = dict(sections(slim(module(b"\x00\x0b"))))
        self.assertEqual([name for name, _, _ in read_exports(parts[EXPORT])], ["memory", "shape"])

    def test_refuses_to_drop_real_start_up_work(self):
        with self.assertRaisesRegex(WasmError, "no longer empty"):
            slim(module(b"\x00\x01\x0b"))

    def test_refuses_a_start_function(self):
        with self.assertRaisesRegex(WasmError, "start function"):
            slim(module(b"\x00\x0b", b"\x08\x01\x00"))

    def test_refuses_other_files(self):
        with self.assertRaises(WasmError):
            slim(b"not wasm")

    def test_encodes_utf8_export_name_byte_length(self):
        utf8_name = "s\u00e9"
        raw = export(utf8_name, 0, 0)
        # export() above uses len(name) (char count), so build a valid export with byte length 3:
        encoded = utf8_name.encode()
        exports = [export("memory", 2, 0), export("shape", 0, 0), bytes([len(encoded)]) + encoded + bytes([0, 2])]
        body = bytes([len(exports)]) + b"".join(exports)
        bodies = [b"\x00\x0b", b"\x00\x0b", b"\x00\x0b"]
        code = b"\x03" + b"".join(bytes([len(b)]) + b for b in bodies)
        wasm = HEADER + TYPES + bytes([7, len(body)]) + body + bytes([10, len(code)]) + code
        parts = dict(sections(slim(wasm, {"memory", "shape", utf8_name})))
        self.assertEqual([name for name, _, _ in read_exports(parts[EXPORT])], ["memory", "shape", utf8_name])


class PoolTest(unittest.TestCase):
    def test_pool_imports_nothing(self):
        parts = dict(sections((ROOT / "web/pool.wasm").read_bytes()))
        self.assertEqual(read_imports(parts.get(IMPORT, b"\0")), [])
        self.assertEqual({name for name, _, _ in read_exports(parts[EXPORT])}, {"memory", "release", "tick"})


class FontTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.font = TTFont(DIST / "leet-blood.ttf")

    def test_both_files_hold_the_shaper(self):
        shaper = (DIST / "shaper.wasm").read_bytes()
        self.assertEqual(self.font["Wasm"].data, shaper)
        self.assertEqual(TTFont(DIST / "leet-blood.woff2")["Wasm"].data, shaper)

    def test_shaper_only_imports_harfbuzz_functions(self):
        # HarfBuzz refuses a module that asks its runtime for anything else.
        parts = dict(sections(self.font["Wasm"].data))
        allowed = {"shape_with", "buffer_copy_contents", "buffer_set_contents",
                   "buffer_contents_free", "buffer_get_direction", "font_get_scale",
                   "buffer_contents_realloc", "font_get_glyph", "font_copy_glyph_outline",
                   "glyph_outline_free"}
        for source, name in read_imports(parts[IMPORT]):
            self.assertEqual(source, "env")
            self.assertIn(name, allowed)

    def test_drip_glyphs_match_the_blood_code(self):
        source = (ROOT / "blood/effects/effects.blood").read_text()
        self.assertIn(f"STRANDS: u32 = {drips.STRANDS}\n", source)
        self.assertIn(f"STRAND_STEP: f32 = {drips.STRAND_STEP}\n", source)
        self.assertIn(f"DROPS: u32 = {len(drips.DROP_SIZES)}\n", source)
        cmap = self.font.getBestCmap()
        wanted = [drips.STRAND_CHARACTER + i for i in range(1, drips.STRANDS + 1)]
        wanted += [drips.DROP_CHARACTER + i for i in range(1, len(drips.DROP_SIZES) + 1)]
        for character in wanted:
            self.assertEqual(self.font["hmtx"][cmap[character]][0], 0)

    def test_carving_keeps_widths_and_repeats_exactly(self):
        base = TTFont(ROOT / "fonts/src/ChakraPetch-Bold.ttf")
        widths = {name: advance for name, (advance, _) in base["hmtx"].metrics.items()}
        carve_font(base)
        for name, advance in widths.items():
            self.assertEqual(self.font["hmtx"][name][0], advance)
            self.assertEqual(self.font["glyf"][name], base["glyf"][name], name)

    def test_names(self):
        names = self.font["name"]
        self.assertEqual(names.getDebugName(1), "leet-blood")
        self.assertEqual(names.getDebugName(6), "LeetBlood-Regular")
        self.assertIn("Chakra Petch Project Authors", names.getDebugName(0))
        self.assertIn("SIL Open Font License", names.getDebugName(13))

    def test_win_metrics_cover_carved_glyphs(self):
        self.assertGreaterEqual(self.font["OS/2"].usWinDescent, -self.font["head"].yMin)
        self.assertGreaterEqual(self.font["OS/2"].usWinAscent, self.font["head"].yMax)


if __name__ == "__main__":
    unittest.main()
