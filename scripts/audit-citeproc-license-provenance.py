#!/usr/bin/env python3
"""Read-only exact citeproc release/license evidence; no license election or publication."""
import base64
import hashlib
import io
import json
from pathlib import Path
import re
import subprocess
import tarfile
import tempfile
from urllib.request import urlopen

ROOT=Path(__file__).resolve().parents[1]
VERSION="2.4.63"
INTEGRITY="sha512-68F95Bp4UbgZU/DBUGQn0qV3HDZLCdI9+Bb2ByrTaNJDL5VEm9LqaiNaxljsvoaExSLEXe1/r6n2Z06SCzW3/Q=="
UPSTREAM="https://github.com/Juris-M/citeproc-js.git"
def need(ok,message):
    if not ok: raise ValueError(message)
def sha(b): return hashlib.sha256(b).hexdigest()
def integrity(b): return "sha512-"+base64.b64encode(hashlib.sha512(b).digest()).decode()
def get(url,limit):
    with urlopen(url,timeout=60) as r:
        need(r.status==200,"HTTP status")
        b=r.read(limit+1)
    need(len(b)<=limit,"Oversized response")
    return b
def git(root,*args): return subprocess.check_output(["git",*args],cwd=root,timeout=120,stderr=subprocess.DEVNULL)

def main():
    lock=json.loads((ROOT/"package-lock.json").read_bytes())["packages"]
    slot=lock["node_modules/citeproc"]
    need(slot["version"]==VERSION and slot["integrity"]==INTEGRITY,"Unexpected lock")
    url="https://registry.npmjs.org/citeproc/-/citeproc-"+VERSION+".tgz"
    need(slot["resolved"]==url,"Unexpected archive URL")
    meta=json.loads(get("https://registry.npmjs.org/citeproc/"+VERSION,2*1024*1024))
    need(meta["name"]=="citeproc" and meta["version"]==VERSION and meta["dist"]["integrity"]==INTEGRITY,"Registry identity mismatch")
    archive=get(url,16*1024*1024)
    need(integrity(archive)==INTEGRITY,"Archive integrity mismatch")
    files={}
    with tarfile.open(fileobj=io.BytesIO(archive),mode="r:gz") as t:
        for m in t.getmembers():
            if m.isdir(): continue
            need(m.isfile() and m.name.startswith("package/") and ".." not in Path(m.name).parts and m.size<=16*1024*1024,"Unexpected member")
            rel=m.name.removeprefix("package/")
            need(rel not in files,"Duplicate member")
            data=t.extractfile(m).read()
            need(len(data)==m.size,"Truncated member")
            files[rel]=data
    manifest=json.loads(files["package.json"])
    need(manifest["name"]=="citeproc" and manifest["version"]==VERSION,"Package identity")
    notice_names=sorted(n for n in files if re.match(r"^(LICENSE|COPYING|NOTICE|COPYRIGHT|CPAL|AGPL)([._-].*)?$",Path(n).name,re.I))
    need(notice_names,"No license documents")
    notices=[]
    for n in notice_names:
        data=files[n]
        s=data.decode("utf-8",errors="replace")
        notices.append({"path":n,"bytes":len(data),"sha256":sha(data),
            "gitBlob":hashlib.sha1(b"blob "+str(len(data)).encode()+b"\0"+data).hexdigest(),
            "versionStatements":[line.strip() for line in s.splitlines() if re.search(r"(version [13]|AGPLv[13]|Affero|Copyright|Exhibit B|Attribution Phrase)",line,re.I)][:35]})
    head=meta.get("gitHead","")
    comparisons=[]
    source_tree=None
    source_status="registry-gitHead-unavailable"
    if re.fullmatch(r"[0-9a-f]{40}",head):
        with tempfile.TemporaryDirectory(prefix="psg-citeproc-source-") as t:
            root=Path(t)
            git(root,"init","-q")
            try:
                git(root,"fetch","--depth=1",UPSTREAM,head)
            except subprocess.CalledProcessError:
                source_status="exact-gitHead-fetch-failed"
            else:
                need(git(root,"rev-parse","FETCH_HEAD").decode().strip()==head,"Commit mismatch")
                source_status="exact-gitHead-fetched"
                source_tree=git(root,"rev-parse",head+"^{tree}").decode().strip()
                for rel,b in sorted(files.items()):
                    try: source=git(root,"show",head+":"+rel)
                    except subprocess.CalledProcessError:
                        comparisons.append({"path":rel,"presentInGit":False,"exact":False})
                        continue
                    comparisons.append({"path":rel,"presentInGit":True,"exact":source==b,"gitSha256":sha(source),"npmSha256":sha(b)})
    main_file=manifest.get("main","").removeprefix("./")
    need(main_file in files,"Unknown entrypoint")
    entry=files[main_file].decode("utf-8",errors="replace")
    consumers=[k for k,v in lock.items() if "citeproc" in v.get("dependencies",{})]
    print(json.dumps({"schemaVersion":1,"status":"citeproc-exact-license-evidence-review-only",
        "releaseReady":False,"distributionApproved":False,"selectedLicense":None,
        "version":VERSION,"lockLicense":slot["license"],"registryLicense":meta.get("license"),"packageLicense":manifest.get("license"),
        "archiveSha256":sha(archive),"integrity":INTEGRITY,"registryGitHead":head or None,
        "sourceStatus":source_status,"sourceTree":source_tree,"npmGitFileComparison":comparisons,
        "archiveFiles":[{"path":n,"bytes":len(b),"sha256":sha(b)} for n,b in sorted(files.items())],
        "notices":notices,"entrypoint":main_file,"entrypointSha256":sha(files[main_file]),
        "entrypointHeader":entry[:6000],"consumers":consumers,
        "limitations":["License strings and original text evidence only; no election, compatibility conclusion or legal clearance.",
          "Git comparison does not prove generation of the published entrypoint or all source availability.",
          "No npm package, binary, notice archive or source archive published."]},indent=2,ensure_ascii=False))

if __name__=="__main__": main()
