#!/usr/bin/env python3
"""Fail CI if either packaged ARM64 ELF has a PT_LOAD alignment below 16 KiB."""
import struct
import sys
import zipfile

def verify(data, name):
    assert data[:4] == b"\x7fELF", name
    assert data[4:6] == b"\x02\x01", f"{name}: expected little-endian ELF64"
    assert struct.unpack_from("<H", data, 18)[0] == 183, f"{name}: not AArch64"
    phoff = struct.unpack_from("<Q", data, 32)[0]
    entsize, count = struct.unpack_from("<HH", data, 54)
    assert entsize >= 56 and phoff + entsize * count <= len(data)
    loads = 0
    for i in range(count):
        typ, flags, off, vaddr, paddr, filesz, memsz, align = struct.unpack_from("<IIQQQQQQ", data, phoff + i * entsize)
        if typ == 1:
            loads += 1
            assert align >= 16384 and align & (align - 1) == 0, f"{name}: PT_LOAD alignment {align}"
            assert (vaddr - off) % 16384 == 0, f"{name}: noncongruent segment"
    assert loads > 0
    print(f"{name}: {loads} load segments, ARM64, 16 KiB aligned")

with zipfile.ZipFile(sys.argv[1]) as apk:
    for library in ("librust_pet.so", "libgtp_native.so"):
        path = f"lib/arm64-v8a/{library}"
        verify(apk.read(path), path)
    assert "assets/gtp-terrain.js" in apk.namelist(), "legacy streaming asset missing"
    assert "assets/gtp-village-export.js" in apk.namelist(), "village converter missing"
    assert "classes.dex" in apk.namelist(), "Android Java code missing"
