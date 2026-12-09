#!/usr/bin/env python3
"""Collect candidate third-party notices from an installed, locked dependency tree.

Outputs a review bundle, not a license clearance or deployable legal notice.
"""
import argparse
import hashlib
import json
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
LEGAL = re.compile(r"^(licen[cs]es?|copying|copyright|notice|ofl|third[-_ ]party[-_ ]notices?)(?:[._ -].*)?$", re.I)
MAX_DOC = 4 * 1024 * 1024
LOCAL = (
    "LICENSE", "NOTICE", "src/icc/LICENSE-CC0-1.0.txt",
    "src/fonts/brush/OFL.txt", "src/fonts/brush/README.md",
    "src/fonts/chuanming/IPA_Font_License_Agreement_v1.0.md",
    "src/fonts/chuanming/README.md", "vendor/README.md",
    "src/cover/masters/art/provenance.json",
)


def safe_under(root, rel):
    path = root / rel
    if Path(rel).is_absolute() or ".." in Path(rel).parts or not path.resolve().is_relative_to(root.resolve()):
        raise ValueError("Unsafe resource path: " + rel)
    for parent in [path, *path.parents]:
        if parent == root:
            break
        if parent.is_symlink():
            raise ValueError("Symlink resource path: " + rel)
    return path


def collect(root, output):
    root = root.resolve()
    if output.exists() or output.is_symlink() or output.resolve().is_relative_to(root):
        raise ValueError("Choose a new output directory outside the checkout")
    lock = json.loads((root / "package-lock.json").read_text(encoding="utf-8"))
    output.mkdir(parents=True)
    files, packages, findings = [], [], []

    def copy(rel):
        source = safe_under(root, rel)
        if not source.is_file() or not 0 < source.stat().st_size <= MAX_DOC:
            raise ValueError("Missing, empty or oversized notice: " + rel)
        data = source.read_bytes()
        digest = hashlib.sha256(data).hexdigest()
        # Preserve byte-for-byte text and avoid executing or rendering untrusted content.
        dest = output / "documents" / digest
        dest.parent.mkdir(exist_ok=True)
        if not dest.exists():
            dest.write_bytes(data)
        row = {"source": rel, "sha256": digest, "bytes": len(data), "file": "documents/" + digest}
        files.append(row)
        return row

    for rel in LOCAL:
        try:
            copy(rel)
        except (OSError, ValueError) as exc:
            findings.append({"code": "local-notice-unavailable", "path": rel, "detail": str(exc)})

    for rel, locked in sorted(lock["packages"].items()):
        if not rel or locked.get("dev"):
            continue
        folder = safe_under(root, rel)
        row = {"path": rel, "version": locked.get("version"), "declaredLicense": locked.get("license"),
               "optional": bool(locked.get("optional")), "notices": [], "status": "review-required"}
        packages.append(row)
        if not folder.is_dir():
            row["status"] = "optional-not-installed" if row["optional"] else "missing-required-package"
            if not row["optional"]:
                findings.append({"code": row["status"], "path": rel})
            continue
        try:
            installed = json.loads(safe_under(root, rel + "/package.json").read_text(encoding="utf-8"))
            row["installedVersion"] = installed.get("version")
            row["installedLicense"] = installed.get("license")
            if row["installedVersion"] != row["version"] or row["installedLicense"] != row["declaredLicense"]:
                findings.append({"code": "package-metadata-mismatch", "path": rel})
            for p in sorted(folder.iterdir()):
                if LEGAL.fullmatch(p.name) and p.is_file():
                    row["notices"].append(copy(p.relative_to(root).as_posix()))
            if not row["notices"]:
                findings.append({"code": "no-root-notice-document", "path": rel})
        except (OSError, ValueError, TypeError) as exc:
            findings.append({"code": "package-notice-unavailable", "path": rel, "detail": str(exc)})

    report = {"schemaVersion": 1, "status": "candidate-review-only",
              "lockfileSha256": hashlib.sha256((root / "package-lock.json").read_bytes()).hexdigest(),
              "packages": packages, "documents": files, "findings": findings,
              "limitations": ["Non-dev lockfile entries include optional/platform packages; not a bundle SBOM.",
                              "Only root notice filenames are collected; nested notices, SPDX choices, attribution and source obligations need review.",
                              "Collected bytes are not certified as the complete license or approved for publication.",
                              "No production deployment or source change."]}
    (output / "index.json").write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--strict", action="store_true", help="Fail on reported collection gaps; not a legal gate.")
    args = parser.parse_args()
    try:
        report = collect(ROOT, args.output)
        print(json.dumps({"status": report["status"], "packages": len(report["packages"]),
                          "documents": len(report["documents"]), "findings": report["findings"]}, indent=2))
        return 1 if args.strict and report["findings"] else 0
    except (OSError, ValueError, KeyError, TypeError) as exc:
        print(f"Notice collection failed: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
