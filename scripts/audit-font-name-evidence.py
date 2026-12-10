#!/usr/bin/env python3
"""Inspect exact historical font source identities and local derivative name metadata."""
import hashlib
import json
from pathlib import Path
import re
import sys
from fontTools.ttLib import TTFont
from importlib import import_module

audit=import_module("audit-built-delivery")
ROOT=Path(__file__).resolve().parents[1]
PIN="3495ad54707f7eac4a9be07b6edf7287ffad19c62b3722bb9db0ac8e0ffc6240"
FAMILIES={
 "src/fonts/brush/qj-maobi":("QJ Maobi","OFL-1.1",25),
 "src/fonts/brush/qj-xingshu":("QJ Xingshu","OFL-1.1",25),
 "src/fonts/chuanming/qj-chuanming":("QJ Chuanming","IPA",76),
}
def need(ok,message):
    if not ok: raise ValueError(message)
def sha(b): return hashlib.sha256(b).hexdigest()
def names(path):
    with TTFont(path,lazy=True) as font:
        out={}
        for n in font["name"].names:
            val=n.toUnicode(errors="strict")
            out.setdefault(str(n.nameID),set()).add(val)
        return {k:sorted(v) for k,v in sorted(out.items())}
def main():
    raw=Path(sys.argv[1]).read_bytes()
    need(sha(raw)==PIN,"Historical font mapping digest mismatch")
    j=json.loads(raw)
    need(j["releaseReady"] is False and j["distributionApproved"] is False,"Invalid review state")
    need(j["lockfileSha256"]==sha((ROOT/"package-lock.json").read_bytes()),"Lock changed")
    need(j["resourceInventorySha256"]==sha((ROOT/"config/resource-license-inventory.json").read_bytes()),"Inventory changed")
    records=[s for s in j["sourceRecords"] if s["kind"]=="managed-source" or s.get("name")=="katex"]
    findings=[]
    rows=[]
    for s in records:
        path=s["path"]
        f=audit.local_file(ROOT,path)
        need(audit.fingerprints(f)["sha256"]==s["sha256"],"Font changed: "+path)
        n=names(f)
        parent=path.rsplit("/",1)[0]
        row={"path":path,"sha256":s["sha256"],"names":n,"deliveryApproved":False}
        if parent in FAMILIES:
            family,license,count=FAMILIES[parent]
            row["expectedFamily"]=family
            row["declaredLicense"]=license
            for ident in ("1","16","21"):
                if any(x!=family for x in n.get(ident,[])):
                    findings.append({"path":path,"code":"unexpected-family-name","nameId":ident,"values":n[ident]})
            if n.get("1")!=[family]:
                findings.append({"path":path,"code":"missing-exact-family-name"})
            marker="Modified Version" if license=="OFL-1.1" else "Derived Program"
            if not any(marker in v and "全景印務" in v for v in n.get("0",[])):
                findings.append({"path":path,"code":"missing-derivative-copyright-marker"})
            if not n.get("13") and not n.get("14"):
                findings.append({"path":path,"code":"no-embedded-license-fields","note":"External license delivery still required; not itself a violation."})
        else:
            need(s.get("name")=="katex","Unknown scope")
            row["declaredPackageLicense"]="MIT"
        rows.append(row)
    need(len([r for r in rows if "expectedFamily" in r])==126,"Unexpected local scope")
    need(len([r for r in rows if r.get("declaredPackageLicense")=="MIT"])==40,"Unexpected KaTeX scope")
    for parent,(family,license,count) in FAMILIES.items():
        need(sum(r["path"].rsplit("/",1)[0]==parent for r in rows)==count,"Unexpected family count")
    # Identify license documents actually present in KaTeX's exact installed package.
    docs=[]
    for p in audit.walk(ROOT/"node_modules/katex"):
        if re.search(r"licen[cs]e|copying|notice|copyright",p.name,re.I):
            fp=audit.fingerprints(p)
            docs.append({"path":p.relative_to(ROOT).as_posix(),**fp})
    print(json.dumps({"schemaVersion":1,"status":"font-name-and-license-evidence-review-only",
      "releaseReady":False,"distributionApproved":False,"historicalMappingSha256":PIN,
      "localDerivativeCount":126,"katexFileCount":40,"records":rows,"katexNoticeCandidates":docs,
      "findings":findings,"limitations":["Name table review only, not a complete reserved-name or derivative rights determination.",
        "Original font/source licensing, modification history, external license delivery and IPA replacement method remain subject to review.",
        "KaTeX font-specific license must be verified independently of package metadata.",
        "No font binaries exported; no build or deployment."]},indent=2,ensure_ascii=False))
if __name__=="__main__": main()
