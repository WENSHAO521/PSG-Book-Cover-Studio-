#!/usr/bin/env python3
"""Prepare a metadata-only third-party notice review catalog, never public delivery."""
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile

ROOT=Path(__file__).resolve().parents[1]

def sha(data):
    return hashlib.sha256(data).hexdigest()

def require(ok,message):
    if not ok:
        raise ValueError(message)

def main():
    with tempfile.TemporaryDirectory(prefix="psg-notice-catalog-") as tmp:
        target=Path(tmp)/"collection"
        subprocess.run([sys.executable,str(ROOT/"scripts/collect-resource-notices.py"),"--output",str(target)],
                       cwd=ROOT,check=True,capture_output=True,text=True,timeout=180)
        report=json.loads((target/"index.json").read_bytes())
        lock=json.loads((ROOT/"package-lock.json").read_bytes())["packages"]
        require(report["lockfileSha256"]==sha((ROOT/"package-lock.json").read_bytes()),"Stale lock")
        docs={}
        for item in report["documents"]:
            digest=item["sha256"]
            require(re.fullmatch(r"[0-9a-f]{64}",digest) and item["file"]=="documents/"+digest,"Unsafe document reference")
            raw=(target/item["file"]).read_bytes()
            require(sha(raw)==digest and len(raw)==item["bytes"],"Notice digest mismatch")
            docs[digest]={"sha256":digest,"bytes":len(raw)}
        rows=[]
        for package in report["packages"]:
            slot=package["path"]
            record=lock[slot]
            manifest=ROOT/slot/"package.json"
            require(not manifest.is_symlink(),"Symlink manifest")
            installed=json.loads(manifest.read_bytes()) if manifest.is_file() else None
            refs=[n["sha256"] for n in package["notices"]]
            require(all(r in docs for r in refs),"Unknown document reference")
            rows.append({"resolutionPath":slot,
                "installedName":installed.get("name") if installed else None,
                "version":record.get("version"),"licenseDeclaration":record.get("license"),
                "integrity":record.get("integrity"),"noticeDigests":refs,
                "status":package["status"],"noticeOrigin":package.get("noticeOrigin","package-root" if refs else None),
                "licenseEvidence":package.get("licenseEvidence"),
                "pinnedNoticeEvidence":[{"source":n["source"],"sha256":n["sha256"],**n["evidence"]}
                                        for n in package["notices"] if "evidence" in n]})
        require(len(rows)==sum(bool(k) and not v.get("dev") for k,v in lock.items()),"Incomplete lock coverage")
        result={"schemaVersion":1,"status":"third-party-notice-catalog-review-only","releaseReady":False,
            "distributionApproved":False,"lockfileSha256":report["lockfileSha256"],
            "packageCount":len(rows),"documentReferences":len(report["documents"]),"uniqueDocuments":len(docs),
            "packages":rows,"documents":list(docs.values()),"findings":report["findings"],
            "limitations":["Metadata only; no notice bytes are published, no files are staged in dist.",
               "Includes non-dev lock entries; not a complete runtime SBOM or legal determination.",
               "Missing or unconfirmed notices and declared license choices remain subject to review."]}
        print(json.dumps(result,indent=2,ensure_ascii=False))

if __name__=="__main__":
    main()
