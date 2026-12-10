#!/usr/bin/env python3
"""Inspect local Wrangler dry-run output. No deployment, no complete Worker SBOM claim."""
import hashlib
import json
from pathlib import Path
import re
import sys

ROOT=Path(__file__).resolve().parents[1]
def require(ok,msg):
    if not ok: raise ValueError(msg)
def fp(raw):
    return {"bytes":len(raw),"sha256":hashlib.sha256(raw).hexdigest()}
def main():
    require(len(sys.argv)==2,"Usage: audit-wrangler-dry-run.py OUTDIR")
    out=Path(sys.argv[1]).resolve()
    require(out.is_dir() and not out.is_relative_to(ROOT),"Expected isolated output directory")
    configraw=(ROOT/"wrangler.jsonc").read_bytes()
    config=json.loads(configraw)
    require(config["main"]=="worker/fontsource.mjs" and config["assets"]["directory"]=="./dist","Unexpected entry")
    source=(ROOT/config["main"]).read_bytes()
    lockraw=(ROOT/"package-lock.json").read_bytes()
    lock=json.loads(lockraw)["packages"]
    wr=lock["node_modules/wrangler"]
    pkg=json.loads((ROOT/"node_modules/wrangler/package.json").read_bytes())
    require(wr["version"]==pkg["version"]=="4.172.1" and pkg["name"]=="wrangler","Wrong Wrangler version")
    require(wr["integrity"]=="sha512-SbuDOa55HmlQp1f4WhAMYeswaQUcpdonZ7k1QxduwtP6HV/pve56VqodAiPAkbHEVqV9/ZWZbJI1ZN8CEGdWaQ==","Wrong Wrangler lock identity")
    files=[]
    sources=[]
    unresolved=[]
    for path in sorted(out.rglob("*")):
        require(not path.is_symlink(),"Symlink in dry-run output")
        if path.is_dir(): continue
        require(path.is_file() and path.stat().st_size<=32*1024*1024,"Unexpected output file")
        data=path.read_bytes()
        name=path.relative_to(out).as_posix()
        files.append({"path":name,**fp(data)})
        if path.suffix==".map":
            j=json.loads(data)
            require(j["version"]==3,"Unexpected map format")
            contents=j.get("sourcesContent")
            if not isinstance(contents,list) or len(contents)!=len(j["sources"]):
                unresolved.append({"code":"missing-map-content","map":name})
                contents=[None]*len(j["sources"])
            for label,body in zip(j["sources"],contents):
                exact=isinstance(body,str) and body.encode()==source
                sources.append({"map":name,"source":label,"exactWorkerSource":exact,
                                "contentFingerprint":fp(body.encode()) if isinstance(body,str) else None})
                if not exact:
                    unresolved.append({"code":"other-or-unmatched-map-source","map":name,"source":label})
    js=[f for f in files if Path(f["path"]).suffix in (".js",".mjs",".cjs")]
    require(js,"No dry-run JS")
    if not any(s["exactWorkerSource"] for s in sources):
        unresolved.append({"code":"no-exact-worker-source-map-content"})
    print(json.dumps({"schemaVersion":1,"status":"wrangler-local-dry-run-review-only","releaseReady":False,
        "distributionApproved":False,"wranglerVersion":wr["version"],"wranglerIntegrity":wr["integrity"],
        "lockfile":fp(lockraw),"config":fp(configraw),"entry":{"path":config["main"],**fp(source)},
        "assetsBinding":config["assets"],"files":files,"sourceMapRecords":sources,"findings":unresolved,
        "limitations":["Actual Worker source and Wrangler configuration, but a placeholder dist directory; no website asset build or upload.",
        "Source map matching does not prove complete generated code attribution, runtime dependencies, or license scope.",
        "No Cloudflare API authentication, deployment, remote configuration or production attestation."]},indent=2))
if __name__=="__main__": main()
