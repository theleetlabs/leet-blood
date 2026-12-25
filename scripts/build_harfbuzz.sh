#!/usr/bin/env bash
# Builds hb-shape and hb-view with the Wasm shaper, in build/. Nothing is installed system-wide.
# Needs git, cmake, ninja, meson, a C++ compiler, and the glib, cairo and freetype headers.
set -euo pipefail
cd "$(dirname "$0")/.."
root="$PWD/build"

# The commits this project was tested with. HarfBuzz's own CI uses the same runtime commit.
harfbuzz=e8f33a5e13a1e06f540a8a1087ae3a8ea7ce7968
wamr=0fa421193212b3fb45c7f59ec53662cc2851fcc7

fetch() { # url commit folder
  git init -q "$3"
  git -C "$3" fetch -q --depth=1 "$1" "$2"
  git -C "$3" checkout -q FETCH_HEAD
}

fetch https://github.com/bytecodealliance/wasm-micro-runtime "$wamr" "$root/wamr-src"
cmake -S "$root/wamr-src" -B "$root/wamr" -G Ninja -DCMAKE_BUILD_TYPE=Release \
  -DBUILD_SHARED_LIBS=ON -DWAMR_BUILD_INSTRUCTION_METERING=1 -DWAMR_BUILD_SIMD=0 \
  -DCMAKE_INSTALL_PREFIX="$root/prefix" -DCMAKE_INSTALL_LIBDIR=lib
cmake --build "$root/wamr"
cmake --install "$root/wamr" >/dev/null

fetch https://github.com/harfbuzz/harfbuzz "$harfbuzz" "$root/harfbuzz-src"
export CXXFLAGS="-I$root/prefix/include"
export LDFLAGS="-L$root/prefix/lib -Wl,-rpath,$root/prefix/lib"
export LIBRARY_PATH="$root/prefix/lib"
rm -rf "$root/harfbuzz"
meson setup "$root/harfbuzz" "$root/harfbuzz-src" -Dwasm=enabled -Dcairo=enabled \
  -Dtests=disabled -Ddocs=disabled -Dintrospection=disabled -Dgobject=disabled \
  -Dicu=disabled -Dgpu=disabled -Draster=disabled -Dsubset=disabled
ninja -C "$root/harfbuzz" util/hb-shape util/hb-view
"$root/harfbuzz/util/hb-shape" --list-shapers | grep -qx wasm
echo "Built $root/harfbuzz/util/hb-shape"
