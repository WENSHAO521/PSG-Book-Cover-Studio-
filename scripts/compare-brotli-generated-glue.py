#!/usr/bin/env python3
"""Compare static JS template lines in the pinned generator to exact emitted glue.
Not a full template expansion, complete linkage map, or license determination.
"""
import hashlib
import json
from pathlib import Path
import re
import sys
import urllib.request

ROOT=Path(__file__).resolve().parents[1]
SCOPE=ROOT/"docs/brotli-generated-glue-source-scope.json"
EXPECTED="aec0cec2ec1dc814759cc7945394533f0b2dfec1be33bbcda2039d72b62447b6"

def require(ok,msg):
    if not ok:
        raise ValueError(msg)

def sha(b):
    return hashlib.sha256(b).hexdigest()

def blob(b):
    return hashlib.sha1(b"blob "+str(len(b)).encode()+b"\0"+b).hexdigest()

def main(glue,out):
    scope=json.loads(SCOPE.read_bytes())
    require(scope["releaseReady"] is False and scope["distributionApproved"] is False,"Review state changed")
    upstream=scope["upstream"]
    require(upstream["commit"]=="22cfd556870fa897d0b2db4c84603c1a9643298c","Generator revision changed")
    entry=next(f for f in upstream["files"] if f["path"]=="crates/cli-support/src/js/mod.rs")
    url="https://raw.githubusercontent.com/wasm-bindgen/wasm-bindgen/"+upstream["commit"]+"/"+entry["path"]
    with urllib.request.urlopen(url,timeout=60) as response:
        data=response.read(4*1024*1024+1)
    require(len(data)<=4*1024*1024 and blob(data)==entry["gitBlob"],"Generator source identity mismatch")
    js=glue.read_bytes()
    require(sha(js)==EXPECTED==scope["observedCandidate"]["jsSha256"],"Emitted glue identity mismatch")
    for n in scope["notices"]:
        require(blob((ROOT/n["path"]).read_bytes())==n["gitBlob"],"Notice identity mismatch")
    source=data.decode("utf-8").splitlines()
    target=js.decode("utf-8").splitlines()
    # Compare only static, substantive lines from the pinned initialization template.
    # Double braces are Rust format-string escapes; whitespace at line boundaries is ignored.
    # Do not expand variable placeholders, unescape strings, or guess semantic equivalence.
    matches=[]
    candidates=[]
    for i in range(889,975):
        raw=source[i-1].strip()
        if re.search(r"(?<!\{)\{[A-Za-z_][A-Za-z_0-9]*\}(?!\})",raw):
            continue
        line=raw.replace("{{","{").replace("}}","}")
        if len(line)<24 or "\\" in line or not re.match(r"^(?:if |const |return |async function |wasm(?:Module)? =|module_or_path =|module =|function expectedResponseType|case )",line):
            continue
        found=[n for n,t in enumerate(target,1) if t.strip()==line]
        item={"sourceLine":i,"emittedLines":found,"normalizedLineSha256":sha(line.encode())}
        candidates.append(item)
        if found:
            matches.append(item)
    require(len(candidates)>=10,"Unexpected template candidate count")
    require(len(matches)>=5,"Insufficient static template matches; do not infer scope")
    report={"schemaVersion":1,"status":"exact-generated-glue-static-template-evidence",
      "releaseReady":False,"distributionApproved":False,"generatorCommit":upstream["commit"],
      "generatorSourceBlob":entry["gitBlob"],"generatorSourceSha256":sha(data),
      "generatedJsSha256":sha(js),"sourceLineRange":[889,974],
      "staticLinesCompared":len(candidates),"matchedStaticLines":len(matches),
      "comparisons":candidates,"noticeIdentities":scope["notices"],
      "limitations":["Only static substantive lines in one initialization template; whitespace and Rust format-brace normalization permitted.",
      "Not an exact full template expansion or proof of all emitted code origins.",
      "Preserve both upstream MIT and Apache notices; no legal clearance."]}
    out.write_text(json.dumps(report,indent=2)+"\n",encoding="utf-8")
    print(json.dumps({k:report[k] for k in ("status","staticLinesCompared","matchedStaticLines","generatedJsSha256","releaseReady")},indent=2))

if __name__=="__main__":
    main(Path(sys.argv[1]),Path(sys.argv[2]))
