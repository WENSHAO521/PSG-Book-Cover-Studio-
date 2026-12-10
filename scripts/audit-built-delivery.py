#!/usr/bin/env python3
"""Read-only inventory of actual built delivery files and declared Worker entry.

This is not a runtime SBOM, deployment attestation, legal review or release gate.
No network, archive publication, deployment or modification of dist.
"""
import argparse
from collections import Counter, defaultdict
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]

def require(ok, message):
    if not ok:
        raise ValueError(message)

def fingerprints(path):
    require(path.is_file() and not path.is_symlink(), f"Nonregular file: {path.name}")
    size = path.stat().st_size
    sha = hashlib.sha256()
    blob = hashlib.sha1(b"blob " + str(size).encode("ascii") + b"\0")
    count = 0
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            sha.update(block)
            blob.update(block)
            count += len(block)
    require(count == size and path.stat().st_size == size, "File changed during inspection")
    return {"bytes": size, "sha256": sha.hexdigest(), "gitBlob": blob.hexdigest()}

def local_file(root, name):
    p = PurePosixPath(name)
    require(name and not p.is_absolute() and ".." not in p.parts and "\\" not in name,
            "Invalid local file path")
    target = root.joinpath(*p.parts)
    require(target.resolve().is_relative_to(root.resolve()), "Path escapes root")
    require(not target.is_symlink() and all(not x.is_symlink() for x in target.parents
            if x == root or root in x.parents), "Symlink in local path")
    require(target.is_file(), "Missing local file: " + name)
    return target

def walk(root):
    require(root.is_dir() and not root.is_symlink(), "Missing or symlink distribution directory")
    def failed(error):
        raise error
    for folder, dirs, names in os.walk(root, followlinks=False, onerror=failed):
        for name in sorted(dirs):
            require(not (Path(folder)/name).is_symlink(), "Symlink directory in distribution")
        dirs.sort()
        for name in sorted(names):
            path = Path(folder)/name
            require(path.is_file() and not path.is_symlink(), "Nonregular distribution file")
            yield path

def inspect(root, dist):
    root = root.resolve()
    require(not dist.is_symlink() and dist.resolve().is_relative_to(root), "Unexpected dist directory")
    config_path = local_file(root, "wrangler.jsonc")
    config = json.loads(config_path.read_bytes())  # current project config is strict JSON
    require(config["assets"]["directory"] == "./dist" and dist.resolve() == root/"dist",
            "Declared asset directory differs from inspected dist")
    worker_path = config["main"]
    worker = {"path": worker_path, **fingerprints(local_file(root, worker_path))}
    inventory_file = local_file(root, "config/resource-license-inventory.json")
    inventory = json.loads(inventory_file.read_bytes())
    require(inventory["schemaVersion"] == 1, "Unexpected resource inventory schema")
    resources = defaultdict(list)
    for asset in inventory["assets"]:
        require(re.fullmatch(r"[0-9a-f]{40}", asset["gitBlob"]) is not None,
                "Invalid source blob identity")
        resources[(asset["gitBlob"], asset["size"])].append({
            "path": asset["path"], "licenseDeclaration": asset["license"], "reviewStatus": asset["status"]})
    docs = {name: fingerprints(local_file(root,name)) for name in ("LICENSE","NOTICE")}
    matches = {name: [] for name in docs}
    files = []
    for p in walk(dist):
        rel = p.relative_to(dist).as_posix()
        record = {"path": rel, **fingerprints(p)}
        record["exactManagedSourceMatches"] = resources.get((record["gitBlob"], record["bytes"]), [])
        for name, doc in docs.items():
            if record["sha256"] == doc["sha256"] and record["bytes"] == doc["bytes"]:
                matches[name].append(rel)
        files.append(record)
    require(any(f["path"] == "index.html" and f["bytes"] > 0 for f in files), "Missing built index.html")
    files.sort(key=lambda x:x["path"])
    revision = subprocess.check_output(["git","rev-parse","HEAD"],cwd=root,text=True).strip()
    changes = subprocess.check_output(["git","status","--porcelain","--untracked-files=no"],cwd=root,text=True)
    require(not changes.strip(), "Tracked checkout changed; exact build revision cannot be attributed")
    findings = [{"code":"exact-root-document-not-found-in-dist","document":n} for n,v in matches.items() if not v]
    report = {
        "schemaVersion":1,"status":"delivery-file-inventory-review-only","releaseReady":False,
        "distributionApproved":False,"revision":revision,
        "lockfile":fingerprints(local_file(root,"package-lock.json")),
        "resourceInventory":fingerprints(inventory_file),
        "wrangler":{"config":fingerprints(config_path),"assetsDirectory":"./dist",
                    "notFoundHandling":config["assets"].get("not_found_handling"),
                    "runWorkerFirst":config["assets"].get("run_worker_first"),"workerSourceEntry":worker},
        "fileCount":len(files),"totalBytes":sum(f["bytes"] for f in files),
        "extensions":dict(sorted(Counter(Path(f["path"]).suffix.lower() or "(none)" for f in files).items())),
        "exactManagedAssetMatches":sum(bool(f["exactManagedSourceMatches"]) for f in files),
        "rootDocuments":[{"name":name,**doc,"exactDistPaths":matches[name]} for name,doc in docs.items()],
        "findings":findings,"files":files,
        "limitations":["Exact byte matches to the declared managed-resource inventory only; unmatched or transformed files are not determined unlicensed.",
            "No module attribution or completeness claim for JavaScript, generated resources, embedded assets, npm fonts or Worker bundles.",
            "Records local built files and declared Worker source entry, not actual Cloudflare uploaded or served bytes.",
            "Exact root document matches do not prove discoverability, corresponding-source delivery or all applicable notice obligations.",
            "A clean tracked checkout identifies source revision, not independent proof of how dist was built. Run directly after a controlled build.",
            "No deployment, network access or legal approval."]}
    return report

def main():
    try:
        print(json.dumps(inspect(ROOT,ROOT/"dist"),indent=2,ensure_ascii=False))
        return 0
    except (OSError,ValueError,KeyError,TypeError,subprocess.SubprocessError) as exc:
        print(f"Delivery inventory incomplete: {exc}",file=sys.stderr)
        return 2

if __name__ == "__main__":
    sys.exit(main())
