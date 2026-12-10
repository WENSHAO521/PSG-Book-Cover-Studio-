#!/usr/bin/env python3
"""Stage and verify review-only notice delivery in an isolated built checkout.

Documents are delivered as inert text bytes. No release approval or deployment.
"""
import hashlib
import json
import os
from pathlib import Path
import sys
from urllib.request import urlopen
from brotli_review_notices import PACKAGE, exact_notice_rows, safe_file, require

ROOT = Path(__file__).resolve().parents[1]
BRANCH = "verify/brotli-notice-delivery-v1"
PREFIX = "third-party-notices/brotli-review"


def digest(data):
    return hashlib.sha256(data).hexdigest()


def stage():
    require(os.environ.get("GITHUB_ACTIONS") == "true" and os.environ.get("GITHUB_REF_NAME") == BRANCH,
            "Only permitted in isolated notice delivery verification")
    dist = ROOT / "dist"
    require(dist.is_dir() and not dist.is_symlink() and (dist / "index.html").is_file(), "Build dist first")
    target = dist / PREFIX
    require(not target.exists() and not target.is_symlink(), "Notice target already exists")
    require(target.resolve().is_relative_to(dist.resolve()), "Unsafe notice target")
    locked = json.loads((ROOT / "package-lock.json").read_bytes())["packages"][PACKAGE]
    rows = exact_notice_rows(ROOT, locked)
    target.mkdir(parents=True)
    documents = []
    for row in rows:
        data = safe_file(ROOT, row["source"]).read_bytes()
        require(len(data) == row["bytes"] and digest(data) == row["sha256"], "Notice changed before delivery")
        filename = row["sha256"] + ".txt"
        dest = target / filename
        if dest.exists():
            require(dest.read_bytes() == data, "Conflicting content-addressed notice")
        else:
            dest.write_bytes(data)
        documents.append({"originalPath": row["relative"], "file": filename,
                          "bytes": len(data), "sha256": digest(data)})
    index = {"schemaVersion": 1, "status": "review-only-not-for-distribution",
             "releaseReady": False, "distributionApproved": False,
             "documents": documents,
             "limitations": ["Original bytes delivered as inert text, including HTML source.",
                             "Conservative notice inventory, not final legal determination."]}
    (target / "index.json").write_text(json.dumps(index, indent=2) + "\n", encoding="utf-8")
    return index


def verify_http(base):
    require(base == "http://127.0.0.1:4173", "Local preview only")
    target = ROOT / "dist" / PREFIX
    raw = (target / "index.json").read_bytes()
    index = json.loads(raw)
    require(index["releaseReady"] is False and index["distributionApproved"] is False, "Review status changed")
    require(len(index["documents"]) == 19, "Unexpected notice count")
    def get(name, expected_type, max_bytes):
        with urlopen(base + "/" + PREFIX + "/" + name, timeout=30) as r:
            require(r.status == 200 and r.headers.get_content_type() == expected_type,
                    "Unexpected HTTP response for " + name)
            b = r.read(max_bytes + 1)
            require(len(b) <= max_bytes, "Oversized HTTP response")
            return b
    require(get("index.json", "application/json", len(raw)) == raw, "Served index mismatch")
    for row in index["documents"]:
        filename = row["file"]
        require(filename == row["sha256"] + ".txt", "Invalid notice link")
        b = get(filename, "text/plain", row["bytes"])
        require(len(b) == row["bytes"] and digest(b) == row["sha256"], "Served notice mismatch: " + filename)
        require((target / filename).read_bytes() == b, "Disk and served bytes differ")
    unique = {r["file"] for r in index["documents"]}
    require({p.name for p in target.iterdir()} == unique | {"index.json"}, "Unexpected delivery files")
    print(json.dumps({"status": "isolated-http-notice-delivery-review-only", "releaseReady": False,
                      "distributionApproved": False, "noticeReferences": len(index["documents"]),
                      "uniqueDeliveredDocuments": len(unique), "indexSha256": digest(raw),
                      "httpBytesVerified": True, "scope": "Vite local preview only; Cloudflare not deployed"}))


if __name__ == "__main__":
    require(len(sys.argv) in (2, 3), "Usage: stage | verify-http BASE")
    if sys.argv[1:] == ["stage"]:
        print(json.dumps({"noticeReferences": len(stage()["documents"]), "releaseReady": False}))
    elif len(sys.argv) == 3 and sys.argv[1] == "verify-http":
        verify_http(sys.argv[2])
    else:
        raise ValueError("Invalid operation")
