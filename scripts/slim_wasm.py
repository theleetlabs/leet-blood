"""Trim Blood's Wasm output to what HarfBuzz will accept.

Blood exports a few helpers next to `shape`. One of them, `__wasm_call_ctors`, makes
HarfBuzz refuse the whole module, because the runtime would call it without a time limit.
In our modules it's an empty function, so hiding it changes nothing. If a future version
puts real work in it, `slim` raises an error instead of quietly dropping that work.

The pool's module gets the same treatment, though only to keep it small.
"""

from __future__ import annotations

KEEP = {"memory", "shape"}
CTORS = "__wasm_call_ctors"
# Section ids from the WebAssembly spec.
CUSTOM, IMPORT, EXPORT, START, CODE = 0, 2, 7, 8, 10


class WasmError(Exception):
    pass


def read_u32(data: bytes, i: int) -> tuple[int, int]:
    """Read one LEB128 number. Returns it with the index after it."""
    value = shift = 0
    while True:
        byte = data[i]
        i += 1
        value |= (byte & 0x7F) << shift
        if not byte & 0x80:
            return value, i
        shift += 7


def write_u32(value: int) -> bytes:
    out = bytearray()
    while True:
        byte = value & 0x7F
        value >>= 7
        if not value:
            out.append(byte)
            return bytes(out)
        out.append(byte | 0x80)


def sections(data: bytes) -> list[tuple[int, bytes]]:
    if data[:8] != b"\0asm\1\0\0\0":
        raise WasmError("not a WebAssembly module")
    found, i = [], 8
    while i < len(data):
        kind = data[i]
        size, i = read_u32(data, i + 1)
        found.append((kind, data[i : i + size]))
        i += size
    return found


def read_exports(body: bytes) -> list[tuple[str, int, int]]:
    """(name, kind, index) for each export. Kind 0 is a function."""
    count, i = read_u32(body, 0)
    found = []
    for _ in range(count):
        size, i = read_u32(body, i)
        name = body[i : i + size].decode()
        kind = body[i + size]
        index, i = read_u32(body, i + size + 1)
        found.append((name, kind, index))
    return found


def read_imports(body: bytes) -> list[tuple[str, str]]:
    """(module, name) for each import. Only function imports are expected."""
    count, i = read_u32(body, 0)
    found = []
    for _ in range(count):
        size, i = read_u32(body, i)
        module, i = body[i : i + size].decode(), i + size
        size, i = read_u32(body, i)
        name, i = body[i : i + size].decode(), i + size
        if body[i] != 0:
            raise WasmError(f"{module}.{name} is not a function import")
        _, i = read_u32(body, i + 1)
        found.append((module, name))
    return found


def function_body(code: bytes, index: int) -> bytes:
    _, i = read_u32(code, 0)
    for _ in range(index):
        size, i = read_u32(code, i)
        i += size
    size, i = read_u32(code, i)
    return code[i : i + size]


def slim(data: bytes, keep: set[str] = KEEP) -> bytes:
    parts = sections(data)
    by_kind = dict(parts)
    if START in by_kind:
        raise WasmError("module has a start function, which HarfBuzz refuses")

    exports = read_exports(by_kind.get(EXPORT, b"\0"))
    imports = read_imports(by_kind.get(IMPORT, b"\0"))
    missing = keep - {name for name, _, _ in exports}
    if missing:
        raise WasmError(f"module doesn't export {', '.join(sorted(missing))}")

    for name, _, index in exports:
        # An empty body is "no locals, end".
        if name == CTORS and function_body(by_kind[CODE], index - len(imports)) != b"\x00\x0b":
            raise WasmError(f"{CTORS} is no longer empty, so it can't be dropped")

    kept = [e for e in exports if e[0] in keep]
    body = write_u32(len(kept))
    for name, kind, index in kept:
        encoded = name.encode()
        body += write_u32(len(encoded)) + encoded + bytes([kind]) + write_u32(index)

    out = bytearray(b"\0asm\1\0\0\0")
    for kind, content in parts:
        if kind == CUSTOM:  # debug names and tool versions
            continue
        content = body if kind == EXPORT else content
        out += bytes([kind]) + write_u32(len(content)) + content
    return bytes(out)
