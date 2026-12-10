#!/usr/bin/env python3
"""Private tracked-tree archive rehearsal; NOT a corresponding-source offer."""
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import subprocess
import tarfile
import tempfile
import sys
import gzip
import importlib.util

ROOT=Path(__file__).resolve().parents[1]
REVISION="8981dad28261c835ac2db25e11b6b082ffcd1358"
def require(ok,msg):
    if not ok:
        raise ValueError(msg)
def git(*args):
    return subprocess.check_output(["git","-C",str(ROOT),*args])
def digest(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f,"sha256").hexdigest()
def main():
    require(os.environ.get("GITHUB_ACTIONS")=="true","Runner only")
    require(os.environ.get("GITHUB_REF_NAME")=="verify/psg-source-archive-v1","Isolated review branch only")
    require(git("rev-parse","HEAD").decode().strip()==REVISION,"Unexpected candidate revision")
    require(not git("status","--porcelain","--untracked-files=no").strip(),"Dirty tracked checkout")
    spec=importlib.util.spec_from_file_location("source_scope",ROOT/"scripts/audit-source-delivery-scope.py")
    mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)
    evidence=mod.inspect(ROOT)
    records=evidence["entries"]
    expected={}
    for row in records:
        p=row["path"]; q=PurePosixPath(p)
        require(not q.is_absolute() and ".." not in q.parts and "\\" not in p,"Unsafe tree path")
        require(row["type"]=="blob" and row["mode"] in ("100644","100755"),"Special tree entry")
        require(p not in expected,"Duplicate path")
        expected[p]=row
    def pack(out):
        # Archive exact Git object bytes; do not consume untracked inputs or working-tree transformations.
        with out.open("wb") as raw, gzip.GzipFile(filename="",mode="wb",fileobj=raw,mtime=0,compresslevel=6) as gz, tarfile.open(fileobj=gz,mode="w|",format=tarfile.PAX_FORMAT) as tar:
            for path,row in sorted(expected.items()):
                data=git("cat-file","blob",row["gitObject"])
                require(len(data)==row["bytes"],"Object length mismatch: "+path)
                require(hashlib.sha1(b"blob "+str(len(data)).encode()+b"\0"+data).hexdigest()==row["gitObject"],"Blob mismatch: "+path)
                import io
                member=tarfile.TarInfo(path);member.size=len(data);member.mode=int(row["mode"],8)&0o777;member.uid=member.gid=0;member.uname=member.gname="";member.mtime=0
                tar.addfile(member,io.BytesIO(data))
    with tempfile.TemporaryDirectory(prefix="psg-private-source-",dir=os.environ["RUNNER_TEMP"]) as tmp:
        one=Path(tmp)/"first.tar.gz";two=Path(tmp)/"second.tar.gz"
        pack(one);pack(two)
        sha=digest(one)
        require(one.stat().st_size==two.stat().st_size and sha==digest(two),"Repeat archive mismatch")
        actual={}
        with tarfile.open(one,"r:gz") as tar:
            for m in tar:
                require(m.isfile() and m.name in expected and m.name not in actual,"Unexpected archive entry")
                row=expected[m.name]
                f=tar.extractfile(m);require(f is not None,"Unreadable file")
                b=f.read()
                require(len(b)==m.size==row["bytes"],"Archived size mismatch")
                require(hashlib.sha1(b"blob "+str(len(b)).encode()+b"\0"+b).hexdigest()==row["gitObject"],"Archived object mismatch")
                require(m.mode==int(row["mode"],8)&0o777,"Mode mismatch")
                actual[m.name]=hashlib.sha256(b).hexdigest()
        require(set(actual)==set(expected),"Archive coverage mismatch")
        report={"schemaVersion":1,"status":"private-tracked-tree-archive-review-only","revision":REVISION,"tree":evidence["tree"],"releaseReady":False,"distributionApproved":False,"correspondingSourceComplete":False,"trackedFiles":len(expected),"trackedBytes":sum(r["bytes"] for r in records),"archiveBytes":one.stat().st_size,"archiveSha256":sha,"repeatArchiveMatch":True,"allArchivedGitBlobsMatch":True,"localArchives":evidence["localArchives"],"findings":evidence["findings"],"entries":[{"path":p,"gitBlob":expected[p]["gitObject"],"sha256":actual[p],"bytes":expected[p]["bytes"]} for p in sorted(actual)],"limitations":["Full tracked tree only; not a legal source selection or offer.","Private rehearsal archives deleted after local checks; no archive is uploaded, committed or published.","Upstream dependency sources, generated build inputs, rights and actual release revision require separate review.","Same-runner repeat only; not cross-platform reproducibility."]}
        output=Path(os.environ["RUNNER_TEMP"])/"psg-source-archive-review.json"
        output.write_text(json.dumps(report,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
        print(json.dumps({k:v for k,v in report.items() if k!="entries"},ensure_ascii=False))
if __name__=="__main__":
    try:main()
    except Exception as e:
        print("Private archive review failed:",e,file=sys.stderr)
        sys.exit(2)
