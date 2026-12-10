#!/usr/bin/env python3
"""Inspect exact registry archives for unresolved license alternatives and composite terms."""
import base64
import hashlib
import io
import json
from pathlib import Path, PurePosixPath
import re
import tarfile
from urllib.request import urlopen

ROOT=Path(__file__).resolve().parents[1]
NAMES=("duck","jszip","opencc-js","pako")
CATALOG="docs/third-party-notices/psg-joint-notice-review-48455189564/joint-notice-catalog.json"
CATALOG_SHA="94e30dbe8d74085ac4dafc9e1ff77271aff4c4b88af7adfdaf85933c7f827810"
LEGAL=re.compile(r"^(licen[cs]es?|copying|copyright|notice|ofl|third[-_ ]party[-_ ](?:notices?|licen[cs]es?))(?:[._ -].*)?$",re.I)

def legal_path(rel):
    p=PurePosixPath(rel)
    return bool(LEGAL.fullmatch(p.name) or any(part.lower() in ("licenses","licences") for part in p.parts[:-1]))
def require(ok,message):
    if not ok: raise ValueError(message)
def sha(data): return hashlib.sha256(data).hexdigest()
def get(url,limit):
    with urlopen(url,timeout=60) as response:
        require(response.status==200,"HTTP failure")
        b=response.read(limit+1)
    require(len(b)<=limit,"Oversized registry response")
    return b

def main():
    catalog=(ROOT/CATALOG).read_bytes()
    require(sha(catalog)==CATALOG_SHA,"Archived catalog changed")
    c=json.loads(catalog)
    require(c["releaseReady"] is False and c["distributionApproved"] is False,"Review invariant")
    rows={r["resolutionPath"]:r for r in c["packages"]}
    lock=json.loads((ROOT/"package-lock.json").read_bytes())["packages"]
    result=[]
    for name in NAMES:
        slot="node_modules/"+name
        record=lock[slot]
        old=rows[slot]
        version=record["version"]
        require(old["installedName"]==name and old["version"]==version and old["integrity"]==record["integrity"],"Historical identity mismatch")
        require(old["licenseDeclaration"]==record["license"],"Historical license metadata mismatch")
        url="https://registry.npmjs.org/"+name+"/-/"+name+"-"+version+".tgz"
        require(record["resolved"]==url,"Unexpected registry URL")
        meta=json.loads(get("https://registry.npmjs.org/"+name+"/"+version,4*1024*1024))
        require(meta["name"]==name and meta["version"]==version and meta["dist"]["integrity"]==record["integrity"],"Registry identity mismatch")
        data=get(url,64*1024*1024)
        require("sha512-"+base64.b64encode(hashlib.sha512(data).digest()).decode()==record["integrity"],"Archive integrity mismatch")
        files={}
        total=0
        with tarfile.open(fileobj=io.BytesIO(data),mode="r:gz") as tar:
            for m in tar:
                if m.isdir(): continue
                p=PurePosixPath(m.name)
                require(m.isfile() and m.name.startswith("package/") and ".." not in p.parts and "\\" not in m.name and 0<=m.size<=32*1024*1024,"Unsafe tar member")
                total+=m.size
                require(total<=128*1024*1024,"Oversized expanded archive")
                rel=m.name.removeprefix("package/")
                require(rel not in files,"Duplicate member")
                b=tar.extractfile(m).read()
                require(len(b)==m.size,"Truncated member")
                files[rel]=b
        package=json.loads(files["package.json"])
        require(package["name"]==name and package["version"]==version and package["license"]==record["license"],"Package identity mismatch")
        notices=[]
        for rel,b in sorted(files.items()):
            if not legal_path(rel): continue
            s=b.decode("utf-8",errors="replace")
            flags={
                "mitText": "permission is hereby granted" in s.lower(),
                "gplV3Text": bool(re.search(r"GNU GENERAL PUBLIC LICENSE|GPLv3",s,re.I)),
                "apacheV2Text": bool(re.search(r"Apache License[\s\S]{0,100}Version 2\.0|Apache-2\.0",s,re.I)),
                "zlibText": bool(re.search(r"origin of this software must not be misrepresented",s,re.I)),
                "bsdRedistributionText": bool(re.search(r"redistribution and use in source and binary forms",s,re.I)),
                "bsdNonEndorsementText": bool(re.search(r"neither the name|name of .* may not be used to endorse",s,re.I)),
                "bsdAdvertisingText": bool(re.search(r"advertising materials",s,re.I))}
            notices.append({"path":rel,"sha256":sha(b),"bytes":len(b),"flags":flags,
                "copyrightLines":[line.strip()[:400] for line in s.splitlines() if re.search(r"copyright|©",line,re.I)][:40]})
        root_notices={n["sha256"] for n in notices if "/" not in n["path"]}
        require(set(old["noticeDigests"]).issubset(root_notices),"Historical root notice mismatch: "+name)
        # Identify source/header evidence without executing package code; text matches are leads only.
        headers=[]
        for rel,b in sorted(files.items()):
            if PurePosixPath(rel).suffix not in (".js",".mjs",".cjs",".ts"): continue
            prefix=b[:8192].decode("utf-8",errors="replace")
            for m in re.finditer(r"(?:copyright|@license|SPDX-License-Identifier|\(C\)|origin of this software must not be misrepresented)[^\r\n]{0,250}",prefix,re.I):
                headers.append({"path":rel,"text":m.group(0).strip()})
                if len(headers)>=100: break
            if len(headers)>=100: break
        source_notices=[]
        if name=="pako":
            for rel,b in sorted(files.items()):
                if not rel.startswith("lib/zlib/") or not rel.endswith(".js"): continue
                s=b[:8192].decode("utf-8",errors="replace")
                if "origin of this software must not be misrepresented" in s:
                    lines=s.splitlines(keepends=True)
                    end=next((i for i,line in enumerate(lines) if "This notice may not be removed" in line),None)
                    require(end is not None,"Incomplete zlib notice in "+rel)
                    start=next(i for i,line in enumerate(lines[:end]) if re.search(r"\(C\)|copyright",line,re.I))
                    notice="".join(lines[start:end+1]).encode()
                    source_notices.append({"path":rel,"sourceSha256":sha(b),"noticeSha256":sha(notice),"noticeBytes":len(notice)})
            require(source_notices,"No original zlib header evidence")
        result.append({"name":name,"version":version,"lockIntegrity":record["integrity"],"archiveSha256":sha(data),
            "registryGitHead":meta.get("gitHead"),"repository":meta.get("repository"),"declaredLicense":record["license"],
            "selectedLicense":None,"deliveryApproved":False,"archiveFileCount":len(files),
            "archiveBytesExpanded":total,"historicalRootNoticeDigestsVerified":True,"additionalRootNoticeDigests":sorted(root_notices-set(old["noticeDigests"])),"notices":notices,
            "entrypoints":{k:package[k] for k in ("main","module","browser","exports") if k in package},
            "headerCandidates":headers,"zlibSourceNoticeEvidence":source_notices,"consumers":[k or "(application)" for k,v in lock.items() if name in v.get("dependencies",{})]})
    print(json.dumps({"schemaVersion":1,"status":"exact-four-package-license-review-only","releaseReady":False,
        "distributionApproved":False,"catalogSha256":CATALOG_SHA,"packages":result,
        "limitations":["Text indicators are evidence, not a license classification or election.",
         "Exact root notice match proves identity only; bundled code/data, dictionary origins, nested attributions and runtime selection remain subject to review.",
         "No package code executed, no archive/source/notice publication, no dependency changes."]},indent=2,ensure_ascii=False))

if __name__=="__main__": main()
