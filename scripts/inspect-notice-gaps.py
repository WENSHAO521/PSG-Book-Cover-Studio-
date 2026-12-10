#!/usr/bin/env python3
"""Read-only evidence for known notice gaps; exact npm version and installed paths.

Requires npm ci. No downloaded license is automatically accepted or published.
"""
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
TARGETS = {
    "@citation-js/date": "citation-js/date",
    "@citation-js/name": "citation-js/name",
    "brotli": "devongovett/brotli.js",
    "isarray": "juliangruber/isarray",
    "qrcode-generator": "kazuhikoarase/qrcode-generator",
}
NAME = re.compile(r"licen[cs]e|copying|copyright|notice|^readme", re.I)
HEADER = re.compile(rb"copyright|permission is hereby granted|SPDX-License-Identifier|licensed under", re.I)


def inspect(root):
    lock = json.loads((root / "package-lock.json").read_text())
    rows = []
    for name, upstream in TARGETS.items():
        rel = "node_modules/" + name
        entry = lock["packages"][rel]
        version = entry["version"]
        folder = root / rel
        installed = json.loads((folder / "package.json").read_text())
        if installed.get("version") != version:
            raise ValueError("Installed version mismatch: " + name)
        raw = subprocess.check_output(["npm", "view", name + "@" + version,
                                       "--json", "--registry=https://registry.npmjs.org",
                                       "--fetch-retries=1", "--fetch-timeout=20000"], timeout=60)
        meta = json.loads(raw)
        if meta.get("version") != version or meta.get("dist", {}).get("integrity") != entry["integrity"]:
            raise ValueError("Registry release identity mismatch: " + name)
        git_head = meta.get("gitHead")
        if not isinstance(git_head, str) or not re.fullmatch(r"[0-9a-f]{40}", git_head):
            git_head = None
        candidates, header_files = [], []
        for path in sorted(folder.rglob("*")):
            if not path.is_file() or path.is_symlink() or "node_modules" in path.relative_to(folder).parts:
                continue
            if path.stat().st_size > 4 * 1024 * 1024:
                continue
            relative = path.relative_to(folder).as_posix()
            data = path.read_bytes()
            if NAME.search(path.name):
                candidates.append({"path": relative, "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()})
            elif path.suffix in {".js", ".mjs", ".c", ".h", ".ts"} and HEADER.search(data[:8192]):
                header_files.append(relative)
        rows.append({"package": name, "version": version, "declaredLicense": entry.get("license"),
                     "integrity": entry["integrity"], "registryRepository": meta.get("repository"),
                     "expectedUpstream": upstream, "gitHead": git_head,
                     "exactSourceUrl": "https://github.com/" + upstream + "/tree/" + git_head if git_head else None,
                     "installedCandidateDocuments": candidates, "installedHeaderCandidates": header_files,
                     "status": "review-required"})
    return {"schemaVersion": 1, "status": "evidence-only", "packages": rows,
            "limitations": ["Registry gitHead is a locator, not proof of license coverage.",
                            "Header matches and README files are candidates; no text is copied or approved.",
                            "Nested upstream dependencies and source obligations require review."]}


if __name__ == "__main__":
    try:
        print(json.dumps(inspect(ROOT), indent=2, ensure_ascii=False))
    except (OSError, ValueError, KeyError, subprocess.SubprocessError) as exc:
        print(f"Notice gap evidence failed: {exc}", file=sys.stderr)
        sys.exit(2)
