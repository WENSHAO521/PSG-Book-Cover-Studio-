#!/usr/bin/env python3
"""Review-only static reference scan and optional isolated retirement fixture."""
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
import os

ROOT=Path(__file__).resolve().parents[1]
PIN="4f0c908af0f08ae014b7edadff9ba8c413141006"
PREFIX="public/masters/concept/"
EXPECTED={PREFIX+f"m{i:02d}.png" for i in range(1,49)}
PATTERN=re.compile(r"masters[/\\]+concept|concept[/\\]+m|(?<![A-Za-z0-9])m(?:0[1-9]|[1-3][0-9]|4[0-8])\.png",re.I)
TEXT_EXT={".ts",".tsx",".js",".jsx",".mjs",".cjs",".css",".scss",".html",".json",".jsonc",".md",".yaml",".yml",".xml",".svg",".py",".sh",".txt",".webmanifest"}
def require(ok,msg):
    if not ok: raise ValueError(msg)
def blob(b): return hashlib.sha1(b"blob "+str(len(b)).encode()+b"\0"+b).hexdigest()
def main():
    require(len(sys.argv)==1 or sys.argv[1:]==["--isolated-remove"],"Unexpected argument")
    remove=len(sys.argv)==2
    if remove:
        require(os.environ.get("GITHUB_ACTIONS")=="true" and os.environ.get("GITHUB_REF_NAME","").startswith("verify/psg-concept-retirement-"),"Removal fixture only in dedicated CI")
        require(not subprocess.check_output(["git","status","--porcelain"],cwd=ROOT).strip(),"Expected clean checkout")
    raw=(ROOT/"config/resource-license-inventory.json").read_bytes()
    require(blob(raw)==PIN,"Inventory changed")
    rows={a["path"]:a for a in json.loads(raw)["assets"] if a["path"].startswith(PREFIX)}
    require(set(rows)==EXPECTED,"Unexpected concept scope")
    actual={p.relative_to(ROOT).as_posix() for p in (ROOT/PREFIX).rglob("*") if p.is_file() or p.is_symlink()}
    require(actual==EXPECTED,"Unexpected concept directory contents")
    for name,r in rows.items():
        p=ROOT/name
        require(p.is_file() and not p.is_symlink() and p.resolve().is_relative_to(ROOT),"Unsafe path "+name)
        b=p.read_bytes()
        require(len(b)==r["size"] and blob(b)==r["gitBlob"] and r["license"] is None,"Concept identity changed "+name)
    files=subprocess.check_output(["git","ls-files","-z"],cwd=ROOT).decode().split("\0")
    hits=[]; globs=[]; scanned=0; skipped=[]
    for name in files:
        if not name or name in EXPECTED: continue
        p=ROOT/name
        if p.suffix.lower() not in TEXT_EXT: continue
        if not p.is_file() or p.is_symlink():
            skipped.append(name);continue
        if p.stat().st_size>8*1024*1024:
            # One known large review-only toolchain notice; scan it rather
            # than silently skipping or raising the general input bound.
            if name!="docs/third-party-notices/brotli-self-build-toolchain/rust-1.94.0/release-notices/COPYRIGHT.html" or p.stat().st_size!=13854550 or blob(p.read_bytes())!="942ed71d5c74fdf1293cd7604246d6458c3d6745":
                skipped.append(name);continue
        try: s=p.read_text(encoding="utf-8")
        except UnicodeError:
            skipped.append(name);continue
        scanned+=1
        # Build sources, public resources and HTML entries count as delivery scope.
        # Review scripts, docs and tests are retained as separately reported evidence.
        review=name.startswith(("docs/","scripts/","tests/","e2e/",".github/","config/")) or name in ("README.md","NOTICE","CHANGELOG.md")
        for i,line in enumerate(s.splitlines(),1):
            if PATTERN.search(line):
                hits.append({"path":name,"line":i,"scope":"review-or-documentation" if review else "potential-runtime","excerpt":line.strip()[:300]})
            if not review and ("import.meta.glob" in line or "readdirSync" in line or "publicDir" in line or "copyPublicDir" in line):
                globs.append({"path":name,"line":i,"excerpt":line.strip()[:300]})
    runtime=[h for h in hits if h["scope"]=="potential-runtime"]
    report={"schemaVersion":1,"status":"concept-retirement-fixture-review-only","releaseReady":False,"distributionApproved":False,
      "inventoryGitBlob":PIN,"counts":{"conceptImages":48,"conceptBytes":sum(r["size"] for r in rows.values()),"scannedTextFiles":scanned,
      "potentialRuntimeReferences":len(runtime),"reviewReferences":len(hits)-len(runtime),"skippedTextFiles":len(skipped)},
      "references":hits,"dynamicDiscoveryLeads":globs,"skippedTextFiles":skipped,
      "isolatedRemovalPerformed":False,
      "limitations":["Literal-reference scan cannot rule out all computed paths, encoded URLs or external consumers.",
      "Tracked concept files stay in feature branch and history. No rights decision or production exclusion.",
      "A successful isolated build/browser test covers tested routes only."]}
    if remove and not runtime and not skipped:
        for name in sorted(EXPECTED): (ROOT/name).unlink()
        (ROOT/PREFIX).rmdir()
        report["isolatedRemovalPerformed"]=True
    print(json.dumps(report,indent=2,ensure_ascii=False))
if __name__=="__main__": main()
