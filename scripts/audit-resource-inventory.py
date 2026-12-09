#!/usr/bin/env python3
"""Check pinned tracked asset inventory and dependency metadata, not legal clearance."""
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
EXT = re.compile(r"\.(png|jpe?g|webp|svg|woff2?|ttf|otf|wasm|tgz|csl)$", re.I)


def selected(p):
    return bool(EXT.search(p) or re.fullmatch(r"src/interior/csl/.*\.xml", p))


def audit(root):
    inventory = json.loads((root / "config/resource-license-inventory.json").read_text())
    lock = json.loads((root / "package-lock.json").read_text())
    if inventory["schemaVersion"] != 1:
        raise ValueError("Unsupported inventory version")
    paths = subprocess.check_output(["git", "-C", str(root), "ls-files", "-z"]).decode().split("\0")
    actual = {p for p in paths if selected(p)}
    rows = inventory["assets"]
    expected = {row["path"]: row for row in rows}
    if len(expected) != len(rows):
        raise ValueError("Duplicate asset path")
    issues = [{"code": "unregistered-asset", "path": p} for p in sorted(actual - expected.keys())]
    issues += [{"code": "missing-asset", "path": p} for p in sorted(expected.keys() - actual)]
    for rel in sorted(actual & expected.keys()):
        row = expected[rel]
        path = root / rel
        if path.is_symlink() or not path.is_file():
            issues.append({"code": "non-regular-asset", "path": rel})
            continue
        data = path.read_bytes()
        blob = hashlib.sha1(f"blob {len(data)}\0".encode() + data).hexdigest()
        if blob != row["gitBlob"] or len(data) != row["size"]:
            issues.append({"code": "asset-identity-changed", "path": rel})
        if row.get("sha256") and hashlib.sha256(data).hexdigest() != row["sha256"]:
            issues.append({"code": "asset-sha256-mismatch", "path": rel})
        if row.get("evidence") and not (root / row["evidence"]).is_file():
            issues.append({"code": "missing-evidence", "path": rel})
    dependencies = [{"path": p, "version": x.get("version"), "license": x.get("license"),
                     "scope": "dev" if x.get("dev") else "production-or-optional",
                     "integrity": x.get("integrity")} for p, x in lock["packages"].items() if p]
    if sorted(dependencies, key=lambda x: x["path"]) != sorted(inventory["packages"], key=lambda x: x["path"]):
        issues.append({"code": "dependency-inventory-changed", "path": "package-lock.json"})
    return {"schemaVersion": 1, "passed": not issues, "assets": len(actual),
            "packages": len(dependencies), "missingDeclaredPackageLicenses": [x["path"] for x in dependencies if not x["license"]],
            "assetReviewRequired": [r["path"] for r in rows if r["status"] in {"review-required", "conditional-review"}],
            "issues": issues, "limitations": ["Tracked selected paths only; not a full build/SBOM or runtime asset scan.",
            "License metadata and evidence presence are not legal clearance or proof of attribution."]}


if __name__ == "__main__":
    try:
        report = audit(ROOT)
        print(json.dumps(report, indent=2, ensure_ascii=False))
        sys.exit(0 if report["passed"] else 1)
    except (OSError, ValueError, KeyError, subprocess.CalledProcessError) as exc:
        print(f"Resource inventory audit failed: {exc}", file=sys.stderr)
        sys.exit(2)
