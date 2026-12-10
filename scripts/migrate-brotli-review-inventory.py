#!/usr/bin/env python3
"""Migrate the resource inventory in an isolated local-package review checkout only."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
from brotli_review_notices import PACKAGE, ARCHIVE, INSTALL, exact_notice_rows, require, safe_file, git_blob

ROOT = Path(__file__).resolve().parents[1]
OLD = "node_modules/brotli-dec-wasm"
BRANCH = "verify/brotli-inventory-migration-v1"

def read(path):
    return json.loads(path.read_bytes())

def entries(lock):
    return sorted([{"path": p, "version": x.get("version"), "license": x.get("license"),
                    "scope": "dev" if x.get("dev") else "production-or-optional",
                    "integrity": x.get("integrity")}
                   for p, x in lock["packages"].items() if p], key=lambda x:x["path"])

def main():
    require(os.environ.get("GITHUB_ACTIONS") == "true" and os.environ.get("GITHUB_REF_NAME") == BRANCH,
            "Isolated inventory migration only")
    before = read(Path(os.environ["RUNNER_TEMP"]) / "original-lock.json")
    after = read(ROOT / "package-lock.json")
    path = ROOT / "config/resource-license-inventory.json"
    inventory = read(path)
    require(inventory["schemaVersion"] == 1, "Unexpected inventory schema")
    require(sorted(inventory["packages"], key=lambda x:x["path"]) == entries(before), "Stale original inventory")
    old, new = before["packages"], after["packages"]
    require(OLD in old and PACKAGE not in old and OLD not in new and PACKAGE in new,
            "Unexpected migration identities")
    require("node_modules/brotli" not in new, "Legacy Brotli lock entry")
    require({k:v for k,v in old.items() if k not in ("", OLD)} ==
            {k:v for k,v in new.items() if k not in ("", PACKAGE)}, "Unrelated lock entries changed")
    require(len(exact_notice_rows(ROOT, new[PACKAGE])) == 19, "Nested notice verification failed")
    archive = safe_file(ROOT, ARCHIVE).read_bytes()
    require(not any(r["path"] == ARCHIVE for r in inventory["assets"]), "Archive already registered")
    # Include the exact tarball in the *temporary index* for the tracked-resource audit.
    # No commit or push. The workflow is read-only and uploads JSON only.
    subprocess.run(["git", "add", "-f", "--", ARCHIVE], cwd=ROOT, check=True)
    require(subprocess.check_output(["git","diff","--cached","--name-only"],cwd=ROOT,text=True).splitlines()==[ARCHIVE],
            "Unexpected staged path")
    inventory["assets"].append({"path":ARCHIVE,"gitBlob":git_blob(archive),"size":len(archive),
        "group":"vendor","license":"SEE LICENSE IN THIRD-PARTY-NOTICES.md",
        "evidence":INSTALL,"status":"conditional-review","sha256":hashlib.sha256(archive).hexdigest()})
    inventory["assets"].sort(key=lambda x:x["path"])
    inventory["assetCounts"]["vendor"] += 1
    inventory["packages"] = entries(after)
    previous = inventory["dependencyMigration"]
    inventory["dependencyMigration"] = {"previous":previous,"removed":"brotli-dec-wasm@2.3.2",
        "added":"@psg/brotli-wasm@2.3.2-review.1","status":"candidate-review-only",
        "historicalEvidenceRetained":True,"releaseReady":False}
    path.write_text(json.dumps(inventory,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
    print(json.dumps({"status":"isolated-inventory-migration-review-only","releaseReady":False,
        "assets":len(inventory["assets"]),"packages":len(inventory["packages"]),
        "unrelatedLockEntriesUnchanged":True,"archiveSha256":hashlib.sha256(archive).hexdigest()}))

if __name__ == "__main__":
    main()
