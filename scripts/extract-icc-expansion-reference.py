#!/usr/bin/env python3
"""Extract exactly one pinned reference member to an explicit local-only file."""
import argparse
import hashlib
import io
import json
from pathlib import Path
import sys
import zipfile

ROOT = Path(__file__).resolve().parents[1]
MAX_BYTES = 16 * 1024 * 1024


def sha(data):
    return hashlib.sha256(data).hexdigest()


def extract(config, condition, archive, output):
    if not archive.is_file() or archive.is_symlink() or archive.stat().st_size > MAX_BYTES:
        raise ValueError("Invalid archive input")
    if output.resolve().is_relative_to(ROOT) or output.exists() or output.is_symlink():
        raise ValueError("Reference output must be new and outside the checkout")
    row = next((p for p in config["candidates"] if p["condition"] == condition), None)
    if row is None:
        raise ValueError("Unknown condition")
    data = archive.read_bytes()
    if sha(data) != config["source"]["archiveSha256"]:
        raise ValueError("Archive digest mismatch")
    ref = row["reference"]
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        matches = [m for m in z.infolist() if m.filename == ref["member"]]
        if len(matches) != 1 or matches[0].file_size != ref["size"] or matches[0].file_size > MAX_BYTES:
            raise ValueError("Reference member identity mismatch")
        payload = z.read(matches[0])
    if len(payload) != ref["size"] or sha(payload) != ref["sha256"]:
        raise ValueError("Reference member digest mismatch")
    with output.open("xb") as f:
        f.write(payload)
    return {"condition": condition, "sha256": sha(payload), "size": len(payload),
            "descriptor": ref["descriptor"], "expectedCount": ref["count"],
            "status": "local-reference-only", "releaseAllowed": False}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("condition")
    parser.add_argument("--archive", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    try:
        config = json.loads((ROOT / "src/icc/expansion-v1-1.json").read_text())
        print(json.dumps(extract(config, args.condition, args.archive, args.output), indent=2))
        return 0
    except (OSError, ValueError, KeyError, zipfile.BadZipFile) as exc:
        print(f"Reference extraction failed: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
