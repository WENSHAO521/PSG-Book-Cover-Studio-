#!/usr/bin/env python3
"""Read-only metadata for 1.1 candidate reference archives. Never writes measurement data."""
import argparse
import importlib.util
import json
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("reference", Path(__file__).with_name("inspect-icc-reference.py"))
reference = importlib.util.module_from_spec(spec)
spec.loader.exec_module(reference)


def inspect(path):
    plan = json.loads((ROOT / "src/icc/expansion-v1-1.json").read_text())
    targets = {x["condition"] for x in plan["candidates"]}
    inventory = reference.inspect_path(path)
    found = {name: [] for name in sorted(targets)}
    for row in inventory.get("members", []):
        name = row["member"]
        for condition in found:
            if re.search(r"(?<![A-Z0-9])" + condition + r"(?![0-9])", name.upper()) and row["hasCMYKLab"]:
                found[condition].append(row)
    return {"schemaVersion": 1, "status": "reference-metadata-only", "archive": inventory["file"],
            "archiveSha256": inventory["sha256"], "candidates": found,
            "missing": [key for key, value in found.items() if not value],
            "limitations": ["Filename matching locates candidates, not final condition identity.",
                            "No measurements, ICC generation or distribution approval."]}


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("archive", type=Path)
    args = p.parse_args()
    result = inspect(args.archive)
    print(json.dumps(result, indent=2, ensure_ascii=False))
    sys.exit(1 if result["missing"] else 0)
