#!/usr/bin/env python3
"""Read-only attribution evidence from exact Cargo.lock registry archives.
No archive extraction to disk, code execution, builds or distribution approval.
"""
import hashlib
import io
import json
from pathlib import Path, PurePosixPath
import re
import sys
import tarfile
import tomllib
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
LOCK = ROOT / "docs/third-party-notices/brotli-dec-wasm-2.3.2-Cargo.lock"
INDEX = ROOT / "docs/third-party-notices/brotli-dec-wasm-2.3.2-rust/index.json"
MAX_ARCHIVE = 32 * 1024 * 1024
MAX_EXPANDED = 128 * 1024 * 1024
COPYRIGHT = re.compile(r"copyright|©|SPDX-FileCopyrightText", re.I)
INTEREST = re.compile(r"dictionary|unicode|license|licence|copyright|notice|authors", re.I)

def digest(data):
    return hashlib.sha256(data).hexdigest()

def collect():
    raw_lock = LOCK.read_bytes()
    index = json.loads(INDEX.read_bytes())
    if digest(raw_lock) != index["cargoLockSha256"] or index["releaseReady"] is not False:
        raise ValueError("Unexpected Cargo.lock identity or review status")
    packages = []
    for p in tomllib.loads(raw_lock.decode())["package"]:
        if p.get("source") != "registry+https://github.com/rust-lang/crates.io-index":
            if p["name"] != "brotli-dec-wasm" or p["version"] != "2.3.2":
                raise ValueError("Unexpected non-registry package")
            continue
        name, version = p["name"], p["version"]
        if not re.fullmatch(r"[A-Za-z0-9_-]+", name) or not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version):
            raise ValueError("Invalid package identity")
        prefix = f"{name}-{version}/"
        url = f"https://static.crates.io/crates/{name}/{name}-{version}.crate"
        with urllib.request.urlopen(url, timeout=60) as response:
            data = response.read(MAX_ARCHIVE + 1)
        if len(data) > MAX_ARCHIVE or digest(data) != p["checksum"]:
            raise ValueError(f"Locked archive mismatch: {name}")
        entry = {"name":name,"version":version,"archiveUrl":url,"archiveSha256":digest(data),
                 "archiveBytes":len(data),"metadata":{},"noticeAndDataFiles":[],
                 "copyrightLineCandidates":[],"attributionStatus":"source-evidence-only"}
        expanded = 0
        seen = set()
        with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as tar:
            for member in tar:
                if not member.isfile():
                    continue
                if not member.name.startswith(prefix) or ".." in PurePosixPath(member.name).parts or member.name in seen:
                    raise ValueError("Unexpected archive member")
                seen.add(member.name)
                expanded += member.size
                if expanded > MAX_EXPANDED:
                    raise ValueError("Archive expanded size limit exceeded")
                rel = member.name[len(prefix):]
                f = tar.extractfile(member)
                if f is None:
                    raise ValueError("Unreadable archive member")
                payload = f.read()
                if rel == "Cargo.toml":
                    meta = tomllib.loads(payload.decode())["package"]
                    if (meta["name"],meta["version"]) != (name,version):
                        raise ValueError("Package metadata mismatch")
                    entry["metadata"] = {k:meta[k] for k in ("name","version","license","authors","repository") if k in meta}
                if rel == ".cargo_vcs_info.json":
                    entry["vcs"] = json.loads(payload)
                if INTEREST.search(rel):
                    entry["noticeAndDataFiles"].append({"path":rel,"sha256":digest(payload),"bytes":len(payload)})
                try:
                    content = payload.decode("utf-8")
                except UnicodeDecodeError:
                    continue
                for number, line in enumerate(content.splitlines(),1):
                    if COPYRIGHT.search(line):
                        entry["copyrightLineCandidates"].append({"path":rel,"line":number,"text":line.strip()})
        if not entry["metadata"]:
            raise ValueError("Missing package metadata")
        entry["noticeAndDataFiles"].sort(key=lambda x:x["path"])
        entry["copyrightLineCandidates"].sort(key=lambda x:(x["path"],x["line"]))
        packages.append(entry)
    if len(packages) != 16:
        raise ValueError("Unexpected registry package count")
    return {"schemaVersion":1,"status":"exact-locked-source-attribution-evidence-only",
            "releaseReady":False,"cargoLockSha256":digest(raw_lock),"packages":packages,
            "limitations":["Copyright search includes license boilerplate and references; manual interpretation required.",
            "Authors are metadata, not proof of copyright ownership.",
            "No claim all package files or generated code survive final linking.",
            "Root upstream Git source, compiler runtime and generated glue require separate review."]}

if __name__ == "__main__":
    report = collect()
    output = Path(sys.argv[1])
    output.write_text(json.dumps(report,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
    print(json.dumps({"status":report["status"],"releaseReady":False,"packages":[
        {"name":p["name"],"version":p["version"],"noticeAndDataFiles":len(p["noticeAndDataFiles"]),
         "copyrightLineCandidates":len(p["copyrightLineCandidates"])} for p in report["packages"]]},indent=2))
