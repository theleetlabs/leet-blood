"""Build web/pool.wasm, the Blood code that runs the page's falling drops and its pool."""

from __future__ import annotations

import subprocess
import sys

from build_font import ROOT, compile_blood
from slim_wasm import WasmError, slim

POOL = ROOT / "web/pool.wasm"

if __name__ == "__main__":
    try:
        POOL.write_bytes(slim(compile_blood("basin", ROOT / "build/pool.wasm"), {"memory", "release", "tick"}))
    except (WasmError, subprocess.CalledProcessError) as error:
        sys.exit(f"build failed: {error}")
    print(f"{POOL.relative_to(ROOT)}  {POOL.stat().st_size:,} bytes of Blood")
