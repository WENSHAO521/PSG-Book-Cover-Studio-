#!/usr/bin/env python3
"""Inspect the upstream umbrella publication for evidence of bundled subpackages.
No upstream code execution, dependency replacement or license scope inference.
"""
import base64
import hashlib
import io
import json
from pathlib import Path, PurePosixPath
import re
import sys
import tarfile
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
LIMIT = 32 * 1024 * 1024
VERSION = "0.7.18"
COMMIT = "430b40996373d341fb2f830e34ffdc0993d29e05"
LICENSE_BLOB = "5c9a178574b442fad2ea44c209f152d5b408eda9"
EVIDENCE = ROOT / "docs/third-party-notices/citation-subpackage-original-48438696186.json"
EVIDENCE_BLOB = "d4a2a2a6647d1be569f551580b3ab456b9c22783"

def require(ok, message):
    if not ok:
        raise ValueError(message)

def sha(data):
    return hashlib.sha256(data).hexdigest()

def blob(data):
    return hashlib.sha1(b"blob "+str(len(data)).encode()+b"\0"+data).hexdigest()

def fetch(url):
    with urllib.request.urlopen(url,timeout=60) as r:
        data=r.read(LIMIT+1)
    require(len(data)<=LIMIT,"Download exceeds limit")
    return data

def archive(url,integrity):
    data=fetch(url)
    require("sha512-"+base64.b64encode(hashlib.sha512(data).digest()).decode()==integrity,"Archive integrity mismatch")
    files={}
    total=0
    with tarfile.open(fileobj=io.BytesIO(data),mode="r:gz") as t:
        for m in t:
            if m.isdir():
                continue
            require(m.isfile() and m.name.startswith("package/") and ".." not in PurePosixPath(m.name).parts,"Unsafe archive member")
            p=m.name[8:]
            require(p and p not in files,"Duplicate archive member")
            total+=m.size
            require(total<=LIMIT,"Expanded archive exceeds limit")
            files[p]=t.extractfile(m).read()
    return sha(data),files

def normal_eol(data):
    # Permit only a line-ending change. Do not discard semantically meaningful tokens.
    return data.replace(b"\r\n",b"\n").strip(b"\n")

def main(output):
    evidence_raw=EVIDENCE.read_bytes()
    require(blob(evidence_raw)==EVIDENCE_BLOB,"Subpackage evidence identity changed")
    evidence=json.loads(evidence_raw)
    require(evidence["releaseReady"] is False,"Review-only invariant")
    registry=json.loads(fetch("https://registry.npmjs.org/citation-js/"+VERSION))
    require(registry["name"]=="citation-js" and registry["version"]==VERSION and registry["license"]=="MIT","Umbrella release metadata mismatch")
    require(registry.get("gitHead")==COMMIT,"Umbrella release Git revision mismatch")
    url="https://registry.npmjs.org/citation-js/-/citation-js-"+VERSION+".tgz"
    require(registry["dist"]["tarball"]==url,"Umbrella archive URL mismatch")
    umbrella_sha,files=archive(url,registry["dist"]["integrity"])
    meta=json.loads(files["package.json"])
    require(meta["version"]==VERSION and meta["license"]=="MIT","Umbrella package identity mismatch")
    license=files["LICENSE.md"]
    require(blob(license)==LICENSE_BLOB,"Umbrella LICENSE differs from pinned source")
    bundle=files["build/citation.js"]
    norm_bundle=normal_eol(bundle)
    require(len(bundle)>0,"Missing browser bundle")
    report={"schemaVersion":1,"status":"umbrella-bundle-license-context-review-only","releaseReady":False,"distributionApproved":False,
        "umbrella":{"name":"citation-js","version":VERSION,"sourceCommit":COMMIT,"npmIntegrity":registry["dist"]["integrity"],
                    "npmSha256":umbrella_sha,"license":"MIT","licenseFile":"LICENSE.md","licenseGitBlob":blob(license),
                    "licenseSha256":sha(license),"bundlePath":"build/citation.js","bundleSha256":sha(bundle),"bundleBytes":len(bundle)},
        "subpackages":[],"limitations":["Umbrella license evidence does not independently establish that its copyright statement covers every bundled module.",
          "Exact body matches are positive evidence only; Babel/Browserify may change bytes. Nonmatches are not evidence of absence.",
          "No author-to-copyright-owner inference, no permission grant and no dependency replacement."]}
    for p in evidence["packages"]:
        name=p["name"]
        short=name.split("/")[-1]
        version=p["version"]
        require(meta["dependencies"][name]==version and registry["dependencies"][name]==version,"Umbrella dependency pin mismatch")
        url="https://registry.npmjs.org/"+name+"/-/"+short+"-"+version+".tgz"
        npm_sha,sub=archive(url,p["npmIntegrity"])
        require(npm_sha==p["npmSha256"],"Subpackage archive identity changed")
        expected={f["path"]:f["sha256"] for f in p["npm"]["files"]}
        require({k:sha(v) for k,v in sub.items()}==expected,"Subpackage member identity changed")
        matches=[]
        for path,data in sorted(sub.items()):
            if not path.startswith("lib/") or not path.endswith(".js"):
                continue
            needle=normal_eol(data)
            offset=norm_bundle.find(needle)
            # Report offsets in the normalized bundle, not raw file offsets.
            matches.append({"path":path,"bytes":len(data),"sha256":sha(data),
                            "completeBodyMatch":offset>=0,"normalizedBundleOffset":offset if offset>=0 else None})
        references=[]
        for m in re.finditer(re.escape(name.encode()),bundle):
            references.append({"offset":m.start(),"context":bundle[max(0,m.start()-35):min(len(bundle),m.end()+45)].decode("utf-8",errors="replace")})
            if len(references)>=20:
                break
        report["subpackages"].append({"name":name,"version":version,"exactDependencyPin":True,"moduleBodyComparisons":matches,
                                     "bundleReferenceCandidates":references,"noticeScope":"pending-review"})
    output.write_text(json.dumps(report,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
    print(json.dumps({"releaseReady":False,"umbrella":report["umbrella"],
      "subpackages":[{"name":p["name"],"completeModuleMatches":sum(m["completeBodyMatch"] for m in p["moduleBodyComparisons"]),
                      "modulesCompared":len(p["moduleBodyComparisons"]),"referenceCandidates":len(p["bundleReferenceCandidates"])} for p in report["subpackages"]]},indent=2))

if __name__=="__main__":
    main(Path(sys.argv[1]))
