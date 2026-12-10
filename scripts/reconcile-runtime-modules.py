#!/usr/bin/env python3
"""Reconcile emitted Vite chunk attribution with actual local delivery fingerprints."""
import hashlib
import json
from collections import Counter, defaultdict
from pathlib import Path
import sys

def require(ok,msg):
    if not ok: raise ValueError(msg)
def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def main():
    require(len(sys.argv)==4,"Usage: reconcile-runtime-modules.py LOG INVENTORY CATALOG")
    log,invfile,catfile=map(Path,sys.argv[1:])
    events=[json.loads(l) for l in log.read_text().splitlines() if l.strip()]
    inv=json.loads(invfile.read_bytes())
    cat=json.loads(catfile.read_bytes())
    require(all(j["releaseReady"] is False and j["distributionApproved"] is False for j in (inv,cat)),"Not review-only")
    require(inv["lockfile"]["sha256"]==cat["lockfileSha256"],"Different lock identities")
    actual={r["path"]:r for r in inv["files"]}
    notices={r["resolutionPath"]:r for r in cat["packages"]}
    require(len(actual)==inv["fileCount"],"Duplicate delivery paths")
    require({e["scope"] for e in events}=={"application","browser-worker"},"Missing build scope")
    chunks=[]
    findings=[]
    mapped=defaultdict(set)
    rendered=defaultdict(set)
    for event in events:
        scope=event["scope"]
        for chunk in event["chunks"]:
            name=chunk["fileName"]
            f=actual.get(name)
            exact=bool(f and f["sha256"]==chunk["codeSha256"] and f["bytes"]==chunk["codeBytes"])
            if not exact:
                findings.append({"code":"chunk-bytes-or-path-not-exact","scope":scope,"path":name})
            for m in chunk["modules"]:
                s=m["source"]
                if s["kind"]=="locked-package":
                    slot=s["resolutionPath"]
                    mapped[slot].add(name)
                    if m["renderedLength"]>0: rendered[slot].add(name)
                elif s["kind"] not in ("virtual","project-file"):
                    findings.append({"code":"unresolved-module-origin","scope":scope,"path":name,"source":s})
            chunks.append({"scope":scope,"exactDeliveredChunk":exact,**chunk})
        for m in event["externalModules"]:
            findings.append({"code":"external-module-review-required","scope":scope,"source":m})
    paths={r["fileName"] for r in chunks if r["exactDeliveredChunk"]}
    for path in sorted(actual):
        if Path(path).suffix.lower() in (".js",".mjs",".cjs") and path not in paths:
            findings.append({"code":"delivered-js-not-exactly-attributed","path":path})
    packages=[]
    for slot,names in sorted(mapped.items()):
        c=notices.get(slot)
        packages.append({"resolutionPath":slot,"chunks":sorted(names),"positiveRenderedLengthChunks":sorted(rendered[slot]),
            "noticeCatalogRecord":c,"deliveryApproved":False})
    print(json.dumps({"schemaVersion":1,"status":"vite-module-scope-review-only","releaseReady":False,
        "distributionApproved":False,"revision":inv["revision"],"lockfileSha256":cat["lockfileSha256"],
        "inventorySha256":sha(invfile),"catalogSha256":sha(catfile),"moduleEventSha256":sha(log),
        "counts":{"events":dict(Counter(e["scope"] for e in events)),"chunks":len(chunks),
                  "exactChunkPaths":len(paths),"mappedPackages":len(packages),
                  "positiveRenderedLengthPackages":sum(bool(p["positiveRenderedLengthChunks"]) for p in packages),
                  "packagesWithoutNoticeCatalogRecord":sum(p["noticeCatalogRecord"] is None for p in packages),
                  "deliveredJs":sum(Path(p).suffix.lower() in (".js",".mjs",".cjs") for p in actual),
                  "findings":dict(Counter(f["code"] for f in findings))},
        "packages":packages,"chunks":chunks,"findings":findings,
        "limitations":["Rollup module attribution and reported renderedLength are not byte-level attribution of minified code.",
            "Virtual/generated modules, CSS, fonts, WASM internals, embedded data and copied public assets require separate review.",
            "Browser Worker scope differs from Cloudflare Worker bundling; Cloudflare Worker is not included in this module capture.",
            "No complete runtime SBOM, license approval, source delivery or deployment."]},indent=2,ensure_ascii=False))
if __name__=="__main__": main()
