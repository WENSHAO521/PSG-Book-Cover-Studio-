#!/usr/bin/env python3
"""Read exact pinned RGB mapping identity and embedded copyright tag; no redistribution decision."""
import argparse
import hashlib
import json
from pathlib import Path
import struct
import sys

ROOT = Path(__file__).resolve().parents[1]


def inspect(path, expected):
    if not path.is_file() or path.is_symlink() or not 132 <= path.stat().st_size <= 16*1024*1024:
        raise ValueError("Invalid mapping profile input")
    data = path.read_bytes()
    digest = hashlib.sha256(data).hexdigest()
    if digest != expected:
        raise ValueError("Mapping profile digest mismatch")
    if data[16:20] != b"RGB " or data[36:40] != b"acsp" or int.from_bytes(data[:4], "big") != len(data):
        raise ValueError("Invalid mapping profile header")
    count = int.from_bytes(data[128:132], "big")
    if count > 4096 or 132 + 12*count > len(data):
        raise ValueError("Invalid tag table")
    tags = []
    for i in range(count):
        sig, off, size = struct.unpack_from(">4sII", data, 132+12*i)
        if off < 132+12*count or size < 8 or off+size > len(data):
            raise ValueError("Invalid ICC tag bounds")
        if sig == b"cprt":
            tags.append(data[off:off+size])
    if len(tags) != 1:
        raise ValueError("Missing or ambiguous copyright tag")
    tag = tags[0]
    if tag[:4] == b"text":
        notice = tag[8:].rstrip(b"\0").decode("ascii", errors="strict")
    elif tag[:4] == b"mluc":
        if len(tag) < 16:
            raise ValueError("Invalid mluc")
        n, record = struct.unpack_from(">II", tag, 8)
        if record != 12 or n > 64 or 16+n*record > len(tag):
            raise ValueError("Invalid mluc records")
        notice = []
        for i in range(n):
            lang, size, off = struct.unpack_from(">4sII", tag, 16+i*record)
            if off < 16+n*record or off+size > len(tag) or size % 2:
                raise ValueError("Invalid mluc text bounds")
            notice.append({"language":lang.decode("ascii"),"text":tag[off:off+size].decode("utf-16-be")})
    else:
        raise ValueError("Unsupported copyright tag encoding")
    if not notice:
        raise ValueError("Empty copyright notice")
    return {"schemaVersion":1,"sha256":digest,"size":len(data),"copyrightTag":notice,
            "status":"mapping-copyright-evidence-only","releaseAllowed":False}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("profile",type=Path)
    a = p.parse_args()
    try:
        pins = json.loads((ROOT/"src/icc/evidence/expansion-toolchain-48398658470.json").read_text())
        print(json.dumps(inspect(a.profile,pins["mapping"]["sha256"]),indent=2))
        return 0
    except (OSError,ValueError,KeyError,struct.error) as exc:
        print(f"Mapping notice inspection failed: {exc}",file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
