#!/usr/bin/env python3
"""Validate a reviewed notice delivery selection against a fresh local collection.

Review-only: no production approval, no changes to dist, no network or deployment.
"""
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile

ROOT=Path(__file__).resolve().parents[1]
def need(ok,message):
    if not ok: raise ValueError(message)
def sha(data): return hashlib.sha256(data).hexdigest()

def validate(collection, plan, lock_sha):
    report=json.loads((collection/"index.json").read_bytes())
    need(report["lockfileSha256"]==lock_sha and plan["lockfileSha256"]==lock_sha,"Stale lock")
    need(plan["schemaVersion"]==1 and plan["mode"]=="review-only","Invalid plan mode")
    need(plan["releaseReady"] is False and plan["distributionApproved"] is False,"Release approval not supported")
    need(isinstance(plan["selections"],list),"Invalid selections")
    docs={}
    for r in report["documents"]:
        d=r["sha256"]
        need(re.fullmatch(r"[0-9a-f]{64}",d) and r["file"]=="documents/"+d,"Unsafe document reference")
        p=collection/r["file"]
        need(p.is_file() and not p.is_symlink() and not p.parent.is_symlink(),"Unsafe document")
        raw=p.read_bytes()
        need(sha(raw)==d and len(raw)==r["bytes"],"Document digest mismatch")
        docs[d]=len(raw)
    packages={p["path"]:p for p in report["packages"]}
    need(len(packages)==len(report["packages"]),"Duplicate resolution path")
    findings={f.get("path") for f in report["findings"]}
    rows=[]
    seen=set()
    for selection in plan["selections"]:
        slot=selection["resolutionPath"]
        need(slot not in seen and slot in packages,"Unknown or duplicate selection")
        seen.add(slot)
        p=packages[slot]
        need(slot not in findings,"Selected package has collection finding: "+slot)
        need(selection["version"]==p["version"]==p["installedVersion"],"Version mismatch")
        need(selection["disposition"]=="candidate-only","Unsupported disposition")
        need(selection["selectedLicense"] is None,"License election not supported")
        refs=selection["noticeDigests"]
        need(isinstance(refs,list) and len(refs)==len(set(refs)) and refs,"Invalid notice selection")
        need(set(refs)=={r["sha256"] for r in p["notices"]},"Incomplete or foreign notice selection")
        need(all(d in docs for d in refs),"Unknown notice")
        rows.append({"resolutionPath":slot,"version":p["version"],"noticeDigests":sorted(refs),
                     "declaredLicense":p["declaredLicense"],"status":p["status"],
                     "selectedLicense":None,"deliveryApproved":False})
    return {"schemaVersion":1,"status":"notice-delivery-selection-review-only","releaseReady":False,
            "distributionApproved":False,"lockfileSha256":lock_sha,"selectedPackages":rows,
            "selectedUniqueDocuments":len({d for r in rows for d in r["noticeDigests"]}),
            "unselectedPackages":len(packages)-len(rows),"collectionFindings":report["findings"],
            "limitations":["Candidate selection only; no legal approval, public staging, source delivery or deployment.",
                           "Selection may omit runtime components; not a complete delivery manifest."]}

def main():
    need(len(sys.argv)==2,"Usage: validate-notice-delivery-selection.py PLAN.json")
    plan=json.loads(Path(sys.argv[1]).read_bytes())
    with tempfile.TemporaryDirectory(prefix="psg-delivery-selection-") as tmp:
        collection=Path(tmp)/"collection"
        subprocess.run([sys.executable,str(ROOT/"scripts/collect-resource-notices.py"),"--output",str(collection)],
                       cwd=ROOT,check=True,capture_output=True,text=True,timeout=180)
        report=validate(collection,plan,sha((ROOT/"package-lock.json").read_bytes()))
        print(json.dumps(report,indent=2,ensure_ascii=False))

if __name__=="__main__":
    try: main()
    except (ValueError,OSError,KeyError,TypeError,subprocess.SubprocessError) as exc:
        print("Notice selection rejected: "+str(exc),file=sys.stderr)
        sys.exit(2)
