#!/usr/bin/env python3
"""Stage a private local npm review package; only run in an isolated Actions checkout."""
import hashlib
import json
import os
from pathlib import Path
import sys

def require(ok,msg):
    if not ok: raise ValueError(msg)
def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()

root=Path(__file__).resolve().parents[1]
stage=Path(sys.argv[1]).resolve()
require(os.environ.get("GITHUB_ACTIONS")=="true" and os.environ.get("GITHUB_REF_NAME")=="verify/brotli-inventory-migration-v1","Isolated review branch only")
manifest=json.loads((root/"docs/brotli-controlled-package-review-manifest.json").read_bytes())
report=json.loads((stage/"review-report.json").read_bytes())
require(manifest["releaseReady"] is False and report["releaseReady"] is False and report["distributionApproved"] is False,"Review-only invariant")
for f in report["files"]:
    p=stage/f["path"]
    require(p.is_file() and p.stat().st_size==f["bytes"] and sha(p)==f["sha256"],"Staged bytes mismatch: "+f["path"])
require(len(report["files"])==25,"Unexpected retained file count")
for f in manifest["candidateFiles"]:
    require(sha(stage/"pkg"/f["name"])==f["sha256"],"Runtime fingerprint mismatch")
# This is an internal review package, not an aggregate license conclusion.
meta={"name":"@psg/brotli-wasm","version":"2.3.2-review.1","private":True,"type":"module",
      "description":"Isolated controlled-source-build review candidate; not approved for distribution",
      "license":"SEE LICENSE IN THIRD-PARTY-NOTICES.md",
      "exports":{"./web":{"types":"./pkg/brotli_dec_wasm.d.ts","import":"./pkg/brotli_dec_wasm.js","default":"./pkg/brotli_dec_wasm.js"},"./web/bg.wasm":"./pkg/brotli_dec_wasm_bg.wasm"},
      "files":["pkg","LICENSES","THIRD-PARTY-NOTICES.md","evidence","review-report.json"]}
(stage/"package.json").write_text(json.dumps(meta,indent=2)+"\n",encoding="utf-8")
lock=root/"package-lock.json"
Path(os.environ["RUNNER_TEMP"],"original-lock.json").write_bytes(lock.read_bytes())
p=root/"src/core/fontParse.ts"
s=p.read_text(encoding="utf-8")
for old,new in (("import('brotli-dec-wasm/web')","import('@psg/brotli-wasm/web')"),
                ("import('brotli-dec-wasm/web/bg.wasm?url')","import('@psg/brotli-wasm/web/bg.wasm?url')")):
    require(s.count(old)==1,"Unexpected import baseline")
    s=s.replace(old,new)
p.write_text(s,encoding="utf-8")
