#!/usr/bin/env python3
"""Plan isolated ICC 1.1 generation against pinned Fogra reference bytes."""
import argparse
import hashlib
import json
from pathlib import Path
import sys
import zipfile

ROOT = Path(__file__).resolve().parents[1]
PLAN = ROOT / "src/icc/expansion-v1-1.json"
MAX_BYTES = 16 * 1024 * 1024


def digest(data):
    return hashlib.sha256(data).hexdigest()


def make_plan(config, condition, archive, mapping):
    row = next((x for x in config["candidates"] if x["condition"] == condition), None)
    if row is None:
        raise ValueError("Unknown expansion condition")
    if archive.stat().st_size > MAX_BYTES or archive.is_symlink():
        raise ValueError("Invalid reference archive")
    data = archive.read_bytes()
    if digest(data) != config["source"]["archiveSha256"]:
        raise ValueError("Reference archive differs from pinned official bytes")
    import io
    reference = row["reference"]
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        matches = [x for x in z.infolist() if x.filename == reference["member"]]
        if len(matches) != 1 or matches[0].file_size != reference["size"] or matches[0].file_size > MAX_BYTES:
            raise ValueError("Reference member identity mismatch")
        payload = z.read(matches[0])
    if digest(payload) != reference["sha256"]:
        raise ValueError("Reference member digest mismatch")
    if mapping.is_symlink() or not mapping.is_file() or not 128 <= mapping.stat().st_size <= MAX_BYTES:
        raise ValueError("Invalid RGB mapping input")
    rgb = mapping.read_bytes()
    if rgb[16:20] != b"RGB " or rgb[36:40] != b"acsp" or int.from_bytes(rgb[:4], "big") != len(rgb):
        raise ValueError("Invalid mapping ICC header")
    p = row["parameters"]
    if not 0 < p["generationTac"] < p["acceptanceTac"] <= 400 or not 0 < p["maxK"] <= 100:
        raise ValueError("Invalid provisional limits")
    if p["gcr"] != [0, 0.2, 1, 1, 0.7]:
        raise ValueError("Unexpected GCR plan")
    name = condition + "-" + str(p["generationTac"]) + "-psg-local"
    commands = [
        ["txt2ti3", "reference.txt", "reference"],
        ["colprof", "-D", name, "-C", "Fogra characterization data; experimental local evaluation only",
         "-r", "2", "-n", "c", "-q", "u", "-b", "h", "-cmt", "-dpp",
         "-K", "p", *map(str,p["gcr"]), "-L", str(p["maxK"]), "-l", str(p["generationTac"]),
         "-S", "mapping.icc", "-O", "candidate.icc", "reference"],
        ["profcheck", "-k", "reference.ti3", "candidate.icc"],
    ]
    return {"schemaVersion":1, "condition":condition, "status":"planned-local-only",
            "referenceArchiveSha256":digest(data), "referenceSha256":digest(payload),
            "referenceDescriptor":reference["descriptor"], "referenceCount":reference["count"],
            "mappingSha256":digest(rgb), "parameters":p, "commands":commands,
            "releaseAllowed":False}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("condition")
    p.add_argument("--archive", required=True, type=Path)
    p.add_argument("--srgb", required=True, type=Path)
    a = p.parse_args()
    try:
        print(json.dumps(make_plan(json.loads(PLAN.read_text()), a.condition, a.archive, a.srgb), indent=2))
        return 0
    except (OSError, ValueError, KeyError, zipfile.BadZipFile) as exc:
        print(f"Expansion planning failed: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
