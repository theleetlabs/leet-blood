"""Shape tests/cases.json with real HarfBuzz and compare.

    HB_SHAPE=path/to/hb-shape python scripts/test_harfbuzz.py            check
    HB_SHAPE=path/to/hb-shape python scripts/test_harfbuzz.py --update   rewrite the expected output

hb-shape must be built with the Wasm shaper. scripts/build_harfbuzz.sh does that.
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CASES = ROOT / "tests/cases.json"
FONT = ROOT / "fonts/dist/leet-blood.ttf"
HB_SHAPE = os.environ.get("HB_SHAPE", str(ROOT / "build/harfbuzz/util/hb-shape"))


def shape(case: dict) -> str:
    features = ",".join(f"{tag}={value}" for tag, value in case["features"].items())
    command = [HB_SHAPE, "--shapers=wasm", "--no-glyph-names", f"--features={features}",
               str(FONT), case["text"]]
    result = subprocess.run(command, capture_output=True, text=True)
    if result.returncode:
        sys.exit(f"hb-shape failed on {case['text']!r}: {result.stderr.strip()}")
    return result.stdout.strip()


def main() -> None:
    if not Path(HB_SHAPE).exists():
        sys.exit(f"No hb-shape at {HB_SHAPE}. Run scripts/build_harfbuzz.sh or set HB_SHAPE.")
    cases = json.loads(CASES.read_text())
    failed = 0
    for case in cases:
        actual = shape(case)
        if "--update" in sys.argv:
            case["expected"] = actual
        elif actual != case["expected"]:
            failed += 1
            print(f"FAIL {case['text']!r} {case['features']}\n  want {case['expected']}\n  got  {actual}")
    if "--update" in sys.argv:
        rows = ",\n".join("  " + json.dumps(case, ensure_ascii=False) for case in cases)
        CASES.write_text(f"[\n{rows}\n]\n")
    print(f"{len(cases) - failed} of {len(cases)} cases match HarfBuzz")
    sys.exit(bool(failed))


if __name__ == "__main__":
    main()
