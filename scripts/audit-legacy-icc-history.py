#!/usr/bin/env python3
"""Inventory known retired ICC objects reachable from local Git refs; never mutate Git."""
import argparse
import json
from pathlib import Path
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]


def git(root, *args):
    return subprocess.run(["git", "-C", str(root), *args], check=True,
                          stdout=subprocess.PIPE, stderr=subprocess.PIPE).stdout


def audit(root, retired):
    if not retired or any(not re.fullmatch(r"[a-f0-9]{40}", x["gitBlob"]) for x in retired):
        raise ValueError("Invalid retired Git blob inventory")
    known = {x["gitBlob"]: x["path"] for x in retired}
    shallow = git(root, "rev-parse", "--is-shallow-repository").strip() == b"true"
    refs = git(root, "for-each-ref", "--format=%(refname)").decode().splitlines()
    head = git(root, "rev-parse", "HEAD").decode().strip()
    # --all includes local remote-tracking refs, tags and other available refs.
    # --no-object-names avoids path parsing and matches renamed blobs.
    reachable = set(git(root, "rev-list", "--objects", "--no-object-names", "--all", "HEAD").decode().splitlines())
    tip_objects = {line.split(b"\t", 1)[0].split()[2].decode()
                   for line in git(root, "ls-tree", "-r", "-z", "HEAD").split(b"\0") if line}
    hits = [{"gitBlob": h, "originalPath": known[h], "atHead": h in tip_objects}
            for h in sorted(known.keys() & reachable)]
    return {"schemaVersion": 1, "head": head, "shallow": shallow, "localRefs": refs,
            "knownRetiredCount": len(known), "reachableRetired": hits,
            "headRetiredCount": sum(x["atHead"] for x in hits),
            "status": "historical-matches" if hits else "no-match-in-local-reachable-objects",
            "limitations": ["Local refs and HEAD only; remote refs not fetched are not assessed.",
                            "Shallow history is incomplete." if shallow else "Full local history does not imply all remote refs.",
                            "Unreachable objects, remote PR refs, external copies, archives and deployments are not assessed.",
                            "No legal clearance or deletion is performed."]}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--root", type=Path, default=ROOT)
    p.add_argument("--manifest", type=Path, default=ROOT / "src/icc/resource-manifest.json")
    p.add_argument("--require-clean", action="store_true", help="Fail if known objects are reachable or history is shallow.")
    args = p.parse_args()
    try:
        result = audit(args.root, json.loads(args.manifest.read_text())["retired"])
        print(json.dumps(result, indent=2, ensure_ascii=False))
        if args.require_clean and (result["shallow"] or result["reachableRetired"]):
            return 1
        return 0
    except (OSError, ValueError, KeyError, subprocess.CalledProcessError) as exc:
        print(f"Historical audit failed: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
