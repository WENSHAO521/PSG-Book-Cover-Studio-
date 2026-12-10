#!/usr/bin/env python3
"""Collect exact Citation.js subpackage license evidence without inferring project-wide scope."""
import base64
import hashlib
import io
import json
from pathlib import Path, PurePosixPath
import re
import subprocess
import sys
import tarfile
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
TARGETS = [
    ("date", "0.5.1", "fb39b251c731bb08cba64ea5e93e3b1adcf06d86", "8d32665990029b24caa59defe80d30d84e90549d"),
    ("name", "0.4.2", "5f9c40db372eec65913344e8b6815be4de3c26ca", "a941acf8ca46d8c5b0425320ed6493383b60452b"),
]
LEGAL = re.compile(r"licen[cs]e|copyright|copying|notice|authors|third.party",re.I)
COPYRIGHT = re.compile(r"copyright|©|SPDX|permission is hereby granted|MIT licen[cs]e",re.I)
LIMIT = 8 * 1024 * 1024

def require(ok, msg):
    if not ok:
        raise ValueError(msg)

def sha(data):
    return hashlib.sha256(data).hexdigest()

def blob(data):
    return hashlib.sha1(b"blob "+str(len(data)).encode()+b"\0"+data).hexdigest()

def fetch(url):
    with urllib.request.urlopen(url, timeout=60) as response:
        data=response.read(LIMIT+1)
    require(len(data)<=LIMIT,"Download exceeds limit")
    return data

def inspect(files):
    result={"files":[],"noticePathCandidates":[],"sourceLineCandidates":[]}
    for path,data in sorted(files.items()):
        result["files"].append({"path":path,"sha256":sha(data),"gitBlob":blob(data),"bytes":len(data)})
        if LEGAL.search(PurePosixPath(path).name):
            result["noticePathCandidates"].append(path)
        try:
            lines=data.decode("utf-8").splitlines()
        except UnicodeDecodeError:
            continue
        for n,line in enumerate(lines,1):
            if COPYRIGHT.search(line):
                result["sourceLineCandidates"].append({"path":path,"line":n,"text":line[:1000]})
    return result

def tar_files(raw):
    files={}
    total=0
    with tarfile.open(fileobj=io.BytesIO(raw),mode="r:gz") as t:
        for m in t:
            if m.isdir():
                continue
            require(m.isfile() and m.name.startswith("package/") and ".." not in PurePosixPath(m.name).parts,
                    "Unsafe or unsupported tar member")
            name=m.name[len("package/"):]
            require(name and name not in files,"Duplicate tar path")
            total+=m.size
            require(total<=LIMIT,"Expanded archive exceeds limit")
            files[name]=t.extractfile(m).read()
    return files

def git(repo,*args):
    return subprocess.check_output(["git","-C",str(repo),*args])

def main(out, scratch):
    lock=json.loads((ROOT/"package-lock.json").read_bytes())["packages"]
    report={"schemaVersion":1,"status":"exact-citation-subpackage-source-review-only",
            "releaseReady":False,"distributionApproved":False,"packages":[],
            "limitations":["An MIT declaration and author metadata do not by themselves identify a complete copyright notice.",
                           "A separate repository's MIT text is not automatically applicable.",
                           "No upstream code execution, publication, or license clearance."]}
    for short,version,commit,meta_blob in TARGETS:
        name="@citation-js/"+short
        entry=lock["node_modules/"+name]
        require(entry["version"]==version and entry["license"]=="MIT","Lock identity changed")
        url="https://registry.npmjs.org/@citation-js/"+short+"/-/"+short+"-"+version+".tgz"
        require(entry["resolved"]==url,"Unexpected npm archive URL")
        registry=json.loads(fetch("https://registry.npmjs.org/@citation-js%2f"+short+"/"+version))
        require(registry["name"]==name and registry["version"]==version and registry["license"]=="MIT",
                "Registry metadata mismatch")
        require(registry["dist"]["integrity"]==entry["integrity"] and registry["dist"]["tarball"]==url,
                "Registry distribution mismatch")
        require(registry.get("gitHead") in (None,commit),"Registry gitHead differs from pinned release")
        raw=fetch(url)
        require("sha512-"+base64.b64encode(hashlib.sha512(raw).digest()).decode()==entry["integrity"],
                "npm archive integrity mismatch")
        published=tar_files(raw)
        metadata=json.loads(published["package.json"])
        require(metadata["name"]==name and metadata["version"]==version and metadata["license"]=="MIT",
                "Published metadata mismatch")
        checkout=scratch/short
        checkout.mkdir()
        git(checkout,"init","-q")
        git(checkout,"fetch","--depth=1","https://github.com/citation-js/"+short+".git",commit)
        require(git(checkout,"rev-parse","FETCH_HEAD").decode().strip()==commit,"Source revision mismatch")
        sources={}
        for line in git(checkout,"ls-tree","-rz",commit).split(b"\0"):
            if not line:
                continue
            header,path=line.split(b"\t",1)
            mode,kind,oid=header.decode().split()
            require(kind=="blob" and mode in ("100644","100755"),"Unexpected source entry")
            data=git(checkout,"cat-file","blob",oid)
            require(blob(data)==oid,"Git blob mismatch")
            sources[path.decode()]=data
        require(blob(sources["package.json"])==meta_blob,"Source metadata blob mismatch")
        source_meta=json.loads(sources["package.json"])
        require(all(source_meta.get(k)==metadata.get(k) for k in ("name","version","license","author","repository")),
                "Source and package metadata mismatch")
        report["packages"].append({"name":name,"version":version,"declaredLicense":"MIT",
            "authorsMetadata":metadata.get("author"),"sourceCommit":commit,"registryGitHead":registry.get("gitHead"),
            "npmIntegrity":entry["integrity"],"npmSha256":sha(raw),"npm":inspect(published),"source":inspect(sources),
            "noticeScope":"pending-manual-interpretation"})
    out.write_text(json.dumps(report,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
    print(json.dumps({"releaseReady":False,"packages":[{"name":p["name"],"registryGitHead":p["registryGitHead"],
       "npmFiles":len(p["npm"]["files"]),"sourceFiles":len(p["source"]["files"]),
       "npmNoticePaths":p["npm"]["noticePathCandidates"],"sourceNoticePaths":p["source"]["noticePathCandidates"],
       "sourceLineCandidates":p["source"]["sourceLineCandidates"]} for p in report["packages"]]},ensure_ascii=False,indent=2))

if __name__=="__main__":
    main(Path(sys.argv[1]),Path(sys.argv[2]))
