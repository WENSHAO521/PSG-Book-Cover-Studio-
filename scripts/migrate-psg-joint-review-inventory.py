#!/usr/bin/env python3
"""Review-only inventory migration after verified Brotli and named parser installs."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
from brotli_review_notices import ARCHIVE, require, safe_file, git_blob

ROOT=Path(__file__).resolve().parents[1]
BRANCH="verify/psg-joint-dependency-v1"

def read(p): return json.loads(p.read_bytes())
def entries(lock):
    return sorted([{"path":p,"version":x.get("version"),"license":x.get("license"),
                    "scope":"dev" if x.get("dev") else "production-or-optional","integrity":x.get("integrity")}
                   for p,x in lock["packages"].items() if p],key=lambda x:x["path"])

def main():
    require(os.environ.get("GITHUB_ACTIONS")=="true" and os.environ.get("GITHUB_REF_NAME")==BRANCH,"Isolated joint trial only")
    temp=Path(os.environ["RUNNER_TEMP"])
    before=read(temp/"psg-named-original-lock.json")
    after=read(ROOT/"package-lock.json")
    verified=read(temp/"named-parser-install-review.json")
    require(verified["status"]=="named-psg-local-parser-identity-verified" and verified["releaseReady"] is False and verified["distributionApproved"] is False,"Missing parser installation evidence")
    require(verified["unchangedOtherLockRecords"] is True,"Parser lock isolation failed")
    path=ROOT/"config/resource-license-inventory.json"
    inv=read(path)
    require(sorted(inv["packages"],key=lambda x:x["path"])==entries(before),"Stale Brotli-stage inventory")
    expected={"@citation-js/date":"@psg/date-parser","@citation-js/name":"@psg/name-parser"}
    require({r["slot"]:r["name"] for r in verified["records"]}==expected,"Unexpected parser identities")
    for r in verified["records"]:
        p=r["archive"]
        require(p=="vendor/psg-"+r["slot"].rsplit("/",1)[1]+"-parser-1.0.0-review.1.tgz","Unexpected archive path")
        data=safe_file(ROOT,p).read_bytes()
        require(hashlib.sha256(data).hexdigest()==r["archiveSha256"],"Archive changed")
        k="node_modules/"+r["slot"]
        locked=after["packages"][k]
        require(locked["name"]==r["name"] and locked["version"]==r["version"] and locked["integrity"]==r["integrity"] and locked["license"]=="UNLICENSED","Lock identity changed")
        require(not any(x["path"]==p for x in inv["assets"]),"Duplicate archive entry")
        subprocess.run(["git","add","-f","--",p],cwd=ROOT,check=True)
        inv["assets"].append({"path":p,"gitBlob":git_blob(data),"size":len(data),"group":"vendor","license":"UNLICENSED","evidence":"scripts/verify-psg-named-citation-review.mjs","status":"conditional-review","sha256":r["archiveSha256"]})
        inv["assetCounts"]["vendor"]+=1
    paths=subprocess.check_output(["git","diff","--cached","--name-only"],cwd=ROOT,text=True).splitlines()
    require(set(paths)=={ARCHIVE,*[r["archive"] for r in verified["records"]]},"Unexpected staged paths")
    inv["assets"].sort(key=lambda x:x["path"])
    inv["packages"]=entries(after)
    inv["dependencyMigration"]={"previous":inv["dependencyMigration"],"status":"joint-candidate-review-only","releaseReady":False,
        "parserIdentities":[{"slot":r["slot"],"name":r["name"],"version":r["version"],"integrity":r["integrity"]} for r in verified["records"]]}
    path.write_text(json.dumps(inv,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
    print(json.dumps({"status":"joint-candidate-review-only","assets":len(inv["assets"]),"packages":len(inv["packages"]),"stagedArchives":paths,"releaseReady":False,"distributionApproved":False},indent=2))
if __name__=="__main__":main()
