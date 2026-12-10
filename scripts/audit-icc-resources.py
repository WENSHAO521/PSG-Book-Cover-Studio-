#!/usr/bin/env python3
"""Read-only standalone ICC inventory and distribution guard. No legal certification."""
import argparse
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
EXCLUDED = {".git", "node_modules", "dist", "coverage", "playwright-report", "test-results", ".wrangler", ".icc-build"}
HEX = re.compile(r"[0-9a-f]{64}")


def load_manifest(path):
    data = json.loads(path.read_text(encoding="utf-8"))
    if data["schemaVersion"] != 1:
        raise ValueError("Unsupported manifest schema")
    profiles, retired = data["profiles"], data["retired"]
    if not profiles or not retired:
        raise ValueError("Missing profile or retired inventory")
    for row in profiles + retired:
        if not HEX.fullmatch(row["sha256"]) or type(row["size"]) is not int or row["size"] < 128:
            raise ValueError("Invalid fingerprint or size")
        p = PurePosixPath(row["path"])
        if p.is_absolute() or ".." in p.parts or p.as_posix() != row["path"] or "\\" in row["path"]:
            raise ValueError("Invalid resource path")
    if len({r["sha256"] for r in profiles + retired}) != len(profiles + retired):
        raise ValueError("Duplicate or conflicting fingerprint")
    if len({r["path"] for r in profiles}) != len(profiles):
        raise ValueError("Duplicate source path")
    if len({r["condition"] for r in profiles if r["disposition"] == "trial"}) != sum(r["disposition"] == "trial" for r in profiles):
        raise ValueError("Duplicate admitted condition")
    for row in profiles:
        if row["disposition"] not in {"trial", "isolated"} or row["license"] != "CC0-1.0" or not row["source"].startswith("https://"):
            raise ValueError("Unreviewed manifest record")
    return data


def file_sha256(path):
    digest = hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda: f.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def audit(root, manifest, mode):
    if mode not in {"source", "dist"} or not root.is_dir() or root.is_symlink():
        raise ValueError("Invalid audit root or mode")
    records = manifest["profiles"]
    expected = {r["sha256"]: r for r in records if mode == "source" or r["disposition"] == "trial"}
    known = {r["sha256"]: r for r in records}
    retired = {r["sha256"]: r for r in manifest["retired"]}
    sizes = {r["size"] for r in records + manifest["retired"]}
    found, issues, seen = [], [], set()

    def reject(code, path):
        issues.append({"code": code, "path": path})

    def walk_error(error):
        raise error

    for folder, dirs, names in os.walk(root, followlinks=False, onerror=walk_error):
        directory = Path(folder)
        for d in sorted(dirs):
            p = directory / d
            if p.is_symlink():
                reject("symlink", p.relative_to(root).as_posix())
                dirs.remove(d)
            elif mode == "source" and directory == root and d in EXCLUDED:
                dirs.remove(d)
        dirs.sort()
        for name in sorted(names):
            p = directory / name
            rel = p.relative_to(root).as_posix()
            if p.is_symlink() or not p.is_file():
                reject("non-regular-file", rel)
                continue
            size = p.stat().st_size
            with p.open("rb") as f:
                header = f.read(128)
            is_icc = len(header) >= 40 and header[36:40] == b"acsp"
            if not is_icc and p.suffix.lower() not in {".icc", ".icm"} and size not in sizes:
                continue
            sha = file_sha256(p)
            if sha in retired:
                reject("retired-profile", rel)
                continue
            if sha not in known:
                if is_icc or p.suffix.lower() in {".icc", ".icm"}:
                    reject("unknown-profile", rel)
                continue
            row = known[sha]
            if not is_icc or size != row["size"] or len(header) < 128 or int.from_bytes(header[:4], "big") != size or header[12:20] != b"prtrCMYK":
                reject("invalid-profile-header", rel)
                continue
            found.append({"path": rel, "condition": row["condition"], "sha256": sha, "disposition": row["disposition"]})
            if sha not in expected:
                reject("isolated-profile-distributed", rel)
            if mode == "source" and rel != row["path"]:
                reject("unexpected-source-path", rel)
            if sha in seen:
                reject("duplicate-profile", rel)
            seen.add(sha)
    for sha, row in expected.items():
        if sha not in seen:
            reject("missing-profile", row["path"])
    if mode == "source":
        for path in ("LICENSE", "NOTICE", manifest["licenseDocument"]):
            p = root / path
            if not p.is_file() or p.is_symlink() or p.stat().st_size == 0:
                reject("missing-license-document", path)
    return {
        "schemaVersion": 1, "mode": mode, "passed": not issues,
        "expectedCount": len(expected), "found": found, "issues": issues,
        "limitations": ["Standalone files only; excludes embedded ICC, archives and encoded payloads.",
                        "Source excludes designated local build/dependency folders.",
                        "No history, deployment, cache or legal rights determination."]
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=("source", "dist"))
    parser.add_argument("--root", type=Path)
    parser.add_argument("--manifest", type=Path, default=ROOT / "src/icc/resource-manifest.json")
    args = parser.parse_args()
    try:
        manifest = load_manifest(args.manifest)
        root = args.root or (ROOT if args.mode == "source" else ROOT / "dist")
        report = audit(root, manifest, args.mode)
        print(json.dumps(report, indent=2, ensure_ascii=False))
        return 0 if report["passed"] else 1
    except (OSError, ValueError, KeyError, TypeError) as exc:
        print(f"Resource audit failed: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
