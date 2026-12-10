#!/usr/bin/env python3
"""Generate KaTeX font notice candidate from pinned evidence, not a license grant."""
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys

ROOT=Path(__file__).resolve().parents[1]
REPORT="25200c80aea4409a8d8b130aca35cf8d361a60537f2c14983cf009949bdeae4b"
COMMIT="8000fbd4e29cca2c0cb1e88b745af3ed2f436b66"
TREE="ce7844cbe47a25da1c958384f4d04fac6226e643"
INTEGRITY="sha512-jG8uKntjSEcm2EpQOh0XturpPuuC9r3Sq5HLHdsFdWZT27E672SF19QEi+of0/YeOy15lDgRhKvr5614uRrEfA=="
OFL_BLOB="77b17316cf1e8ab216bd6743996dfc67cc86216a"
MIT_SHA="766ccc1f306c885aa45542a9846bbd0a505b27a0374f146778171c2254ce18e3"
def need(ok,message):
    if not ok: raise ValueError(message)
def sha(b): return hashlib.sha256(b).hexdigest()
def blob(b): return hashlib.sha1(b"blob "+str(len(b)).encode()+b"\0"+b).hexdigest()
def git(root,*args): return subprocess.check_output(["git","-C",str(root),*args],timeout=120)
def main():
    need(len(sys.argv)==4,"Usage: prepare-katex-font-notice.py REPORT UPSTREAM_CHECKOUT OUTPUT_DIR")
    report=Path(sys.argv[1]).read_bytes()
    need(sha(report)==REPORT,"Historical report changed")
    j=json.loads(report)
    need(j["releaseReady"] is False and j["distributionApproved"] is False and not j["findings"],"Invalid report")
    upstream=Path(sys.argv[2])
    need(git(upstream,"rev-parse","HEAD").decode().strip()==COMMIT,"Upstream release commit changed")
    need(git(upstream,"rev-parse","HEAD^{tree}").decode().strip()==TREE,"Upstream release tree changed")
    lock=json.loads((ROOT/"package-lock.json").read_bytes())["packages"]["node_modules/katex"]
    need(lock["version"]=="0.19.1" and lock["integrity"]==INTEGRITY and lock["license"]=="MIT","Lock changed")
    folder=ROOT/"node_modules/katex"
    package=json.loads((folder/"package.json").read_bytes())
    need(package["name"]=="katex" and package["version"]=="0.19.1" and package["license"]=="MIT","Installed package changed")
    need(sha((folder/"LICENSE").read_bytes())==MIT_SHA,"Code LICENSE changed")
    records=[r for r in j["records"] if r.get("declaredPackageLicense")=="MIT"]
    need(len(records)==40,"Unexpected font count")
    families={}
    files=[]
    for r in sorted(records,key=lambda x:x["path"]):
        path=r["path"]
        name=Path(path).name
        need(path=="node_modules/katex/dist/fonts/"+name and re.fullmatch(r"KaTeX_[A-Za-z0-9]+-[A-Za-z]+\.(ttf|woff2)",name),"Unexpected font path")
        raw=(ROOT/path).read_bytes()
        need(sha(raw)==r["sha256"],"Installed font changed: "+name)
        upstream_blob=git(upstream,"rev-parse","HEAD:fonts/"+name).decode().strip()
        need(blob(raw)==upstream_blob,"Upstream font differs: "+name)
        n=r["names"]
        need(len(n["1"])==len(n["13"])==1,"Ambiguous font metadata")
        family=n["1"][0]
        statement=n["13"][0]
        need("with Reserved Font Name "+family+"." in statement and "SIL Open Font License, Version 1.1" in statement,"Unexpected embedded terms")
        need(family not in families or families[family]==statement,"Inconsistent family notice")
        families[family]=statement
        files.append({"path":path,"sha256":sha(raw),"gitBlob":upstream_blob,"family":family})
    need(len(families)==12 and len({f["path"] for f in files})==40,"Unexpected family coverage")
    ofl=(ROOT/"src/fonts/brush/OFL.txt").read_bytes()
    need(blob(ofl)==OFL_BLOB,"Retained OFL text changed")
    # Separate original embedded statements from the already-retained generic license text.
    notice=("KaTeX 0.19.1 font notice — compiled review candidate\n"
       "This is a compiled notice, not an upstream standalone LICENSE file.\n"
       "KaTeX program code retains its original MIT LICENSE separately.\n"
       "The following 12 statements are transcribed from the original font name tables.\n\n"
       +"\n\n".join(families[k] for k in sorted(families))
       +"\n\nFull SIL OFL 1.1 text (retained generic license document):\n\n").encode()+ofl
    output=Path(sys.argv[3])
    output.mkdir(exist_ok=False)
    (output/"katex-0.19.1-font-OFL-review.txt").write_bytes(notice)
    manifest={"schemaVersion":1,"status":"katex-font-notice-candidate-review-only",
        "releaseReady":False,"distributionApproved":False,"version":"0.19.1","lockIntegrity":INTEGRITY,
        "upstreamTree":TREE,"upstreamCommit":git(upstream,"rev-parse","HEAD").decode().strip(),
        "nameReportSha256":REPORT,"programLicenseSha256":MIT_SHA,
        "fontLicenseEvidence":"OFL-1.1","reservedFontNames":sorted(families),
        "notice":{"path":"katex-0.19.1-font-OFL-review.txt","sha256":sha(notice),"bytes":len(notice),"genericOflGitBlob":OFL_BLOB},
        "files":files,"limitations":["Compiled candidate notice; no final legal or public delivery approval.",
        "Exact upstream font bytes and embedded attribution, not an assessment of all future font modifications or exported document use."]}
    (output/"katex-0.19.1-font-provenance.json").write_text(json.dumps(manifest,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
    print(json.dumps({"fontFiles":len(files),"families":len(families),"notice":manifest["notice"],"upstreamCommit":manifest["upstreamCommit"],"releaseReady":False}))
if __name__=="__main__": main()
