#!/usr/bin/env python3
"""Inspect a downloaded Actions ZIP without extracting or republishing its contents."""
import argparse
import hashlib
import importlib.util
import json
from pathlib import Path
import stat
import sys
import zipfile

ROOT = Path(__file__).resolve().parents[1]
MAX_ARCHIVE = 256 * 1024 * 1024
spec = importlib.util.spec_from_file_location("archive_audit", Path(__file__).with_name("audit-icc-archives.py"))
audit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audit)


def scan(path, expected_sha, manifest):
    if path.is_symlink() or not path.is_file() or not 0 < path.stat().st_size <= MAX_ARCHIVE:
        raise ValueError("Invalid or oversized artifact")
    digest = hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda: f.read(1024 * 1024), b""):
            digest.update(block)
    if digest.hexdigest() != expected_sha:
        raise ValueError("Artifact digest mismatch")
    inspector = audit.Inspector(manifest)
    inspector.archives += 1
    with zipfile.ZipFile(path) as archive:
        for info in archive.infolist():
            if info.is_dir():
                continue
            name = info.filename
            if inspector.members >= audit.MAX_MEMBERS or inspector.total >= audit.MAX_TOTAL:
                inspector.issue("inspection-limit", name)
                break
            if stat.S_ISLNK(info.external_attr >> 16) or info.flag_bits & 1:
                inspector.issue("unreadable-archive-member", name)
                continue
            try:
                with archive.open(info) as f:
                    data = inspector.read(f, info.file_size, name)
                if data is not None:
                    inspector.inspect(data, name, depth=1)
            except (OSError, EOFError, ValueError, RuntimeError, NotImplementedError, zipfile.BadZipFile) as exc:
                inspector.issue("member-inspection-error:" + type(exc).__name__, name)
    report = inspector.report()
    report["artifactSha256"] = digest.hexdigest()
    report["artifactBytes"] = path.stat().st_size
    report["limitations"].append("No PDF compressed stream decoding, full rights review, or remote accessibility determination.")
    return report


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("archive", type=Path)
    p.add_argument("--sha256", required=True)
    p.add_argument("--manifest", type=Path, default=ROOT / "src/icc/resource-manifest.json")
    args = p.parse_args()
    try:
        report = scan(args.archive, args.sha256, json.loads(args.manifest.read_text()))
        print(json.dumps(report, indent=2, ensure_ascii=False))
        return 0 if report["passed"] else 1
    except (OSError, ValueError, KeyError, RuntimeError, zipfile.BadZipFile) as exc:
        print(f"Artifact inspection incomplete: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
