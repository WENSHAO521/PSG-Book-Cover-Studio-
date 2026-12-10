#!/usr/bin/env python3
"""Read-only tracked-source and local package evidence; not corresponding source certification."""
import base64
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import subprocess
import sys

ROOT=Path(__file__).resolve().parents[1]
REQUIRED=("LICENSE","NOTICE","package.json","package-lock.json","vite.config.ts","tsconfig.json","wrangler.jsonc","worker/fontsource.mjs")

def need(ok,message):
    if not ok: raise ValueError(message)

def git(root,*args):
    return subprocess.check_output(["git",*args],cwd=root)

def safe(root,rel):
    p=PurePosixPath(rel)
    need(rel and not p.is_absolute() and ".." not in p.parts and "\\" not in rel,"Unsafe source path")
    path=root.joinpath(*p.parts)
    need(path.resolve().is_relative_to(root) and path.is_file() and not path.is_symlink(),"Missing or unsafe source file: "+rel)
    need(all(not x.is_symlink() for x in path.parents if x==root or root in x.parents),"Symlink source ancestor")
    return path

def inspect(root):
    root=root.resolve()
    need(not git(root,"status","--porcelain","--untracked-files=no").strip(),"Tracked checkout changed")
    revision=git(root,"rev-parse","HEAD").decode().strip()
    tree=git(root,"rev-parse","HEAD^{tree}").decode().strip()
    records=[]
    issues=[]
    for row in git(root,"ls-tree","-r","-z","-l","HEAD").split(b"\0"):
        if not row: continue
        meta, raw=row.split(b"\t",1)
        mode,kind,oid,size=meta.decode("ascii").split()
        path=raw.decode("utf-8")
        if kind!="blob" or mode not in ("100644","100755"):
            issues.append({"code":"special-tree-entry-needs-review","path":path,"kind":kind,"mode":mode})
        records.append({"path":path,"mode":mode,"type":kind,"gitObject":oid,"bytes":int(size) if size!="-" else None})
    by_path={r["path"]:r for r in records}
    need(len(by_path)==len(records),"Duplicate source path")
    def pinned(path):
        data=safe(root,path).read_bytes()
        row=by_path.get(path)
        blob=hashlib.sha1(b"blob "+str(len(data)).encode()+b"\0"+data).hexdigest()
        need(row and row["gitObject"]==blob and row["bytes"]==len(data),"Tracked bytes mismatch: "+path)
        return {"path":path,"sha256":hashlib.sha256(data).hexdigest(),"gitBlob":blob,"bytes":len(data)}
    pins=[pinned(path) for path in REQUIRED]
    lock=json.loads(safe(root,"package-lock.json").read_bytes())
    locals=[]
    for slot,entry in sorted(lock["packages"].items()):
        resolved=entry.get("resolved","")
        if not resolved.startswith("file:"): continue
        path=resolved[5:]
        # File paths are the root-relative archive paths used in this repository.
        need(path.endswith(".tgz"),"Unreviewed local dependency shape: "+path)
        evidence=pinned(path)
        data=safe(root,path).read_bytes()
        integrity="sha512-"+base64.b64encode(hashlib.sha512(data).digest()).decode()
        need(entry.get("integrity")==integrity,"Local archive lock integrity mismatch: "+slot)
        locals.append({"slot":slot,"version":entry.get("version"),"licenseDeclaration":entry.get("license"),
            "lockIntegrity":integrity,"archive":evidence})
        issues.append({"code":"local-archive-underlying-source-scope-unreviewed","path":path})
    return {"schemaVersion":1,"status":"tracked-source-evidence-review-only",
        "releaseReady":False,"distributionApproved":False,"correspondingSourceComplete":False,
        "revision":revision,"tree":tree,"trackedEntries":len(records),
        "trackedBytes":sum(r["bytes"] or 0 for r in records),"requiredPins":pins,
        "localArchives":locals,"findings":issues,"entries":records,
        "limitations":["Tree enumeration does not establish legal corresponding-source scope or availability.",
            "Only selected critical files and local archive bytes are rehashed against Git objects.",
            "No archive creation or publication; no dependency source retrieval or remote delivery test.",
            "Untracked/generated files, dependency sources and third-party asset terms require separate review."]}

if __name__=="__main__":
    try: print(json.dumps(inspect(ROOT),indent=2,ensure_ascii=False))
    except (ValueError,OSError,KeyError,TypeError,subprocess.SubprocessError) as exc:
        print("Source evidence incomplete: "+str(exc),file=sys.stderr)
        sys.exit(2)
