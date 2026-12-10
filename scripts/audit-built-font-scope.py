#!/usr/bin/env python3
"""Map historical built font fingerprints to exact installed and managed source bytes.
No build, font output, publication, or legal approval.
"""
import hashlib
import json
import os
from collections import defaultdict,Counter
from pathlib import Path
import sys
from importlib import import_module

audit=import_module("audit-built-delivery")
ROOT=Path(__file__).resolve().parents[1]
EXTS={".woff2",".woff",".ttf",".otf"}
HISTORICAL_SHA="7085c773b1cd1d43634460f3e50c292e1b667d0df5f3ac5e9eff2120f7761de7"
def need(ok,message):
    if not ok: raise ValueError(message)
def sha(raw): return hashlib.sha256(raw).hexdigest()
def key(row): return (row["sha256"],row["bytes"])

def main():
    need(len(sys.argv)==3,"Usage: audit-built-font-scope.py BUILT_REPORT.json NOTICE_CATALOG.json")
    raw=Path(sys.argv[1]).read_bytes()
    need(sha(raw)==HISTORICAL_SHA,"Historical build report mismatch")
    old=json.loads(raw)
    lockraw=(ROOT/"package-lock.json").read_bytes()
    invraw=(ROOT/"config/resource-license-inventory.json").read_bytes()
    catalog=json.loads(Path(sys.argv[2]).read_bytes())
    need(old["releaseReady"] is False and old["distributionApproved"] is False,"Invalid build evidence")
    need(old["lockfile"]["sha256"]==sha(lockraw)==catalog["lockfileSha256"],"Lock differs from historical build")
    need(old["resourceInventory"]["sha256"]==sha(invraw),"Managed inventory differs from historical build")
    need(catalog["releaseReady"] is False and catalog["distributionApproved"] is False,"Invalid notice catalog")
    lock=json.loads(lockraw)["packages"]
    inv=json.loads(invraw)
    cat={r["resolutionPath"]:r for r in catalog["packages"]}
    fontfiles=[r for r in old["files"] if Path(r["path"]).suffix.lower() in EXTS]
    need(len(fontfiles)==7847 and len({r["path"] for r in fontfiles})==7847,"Unexpected historical font count")
    matches=defaultdict(list)
    sources=[]
    for slot,record in sorted(lock.items()):
        if not slot or record.get("dev"): continue
        folder=ROOT/slot
        if not folder.is_dir(): continue
        # Scan only each package's own files, never descend into another dependency.
        manifest=json.loads(audit.local_file(ROOT,slot+"/package.json").read_bytes())
        row=cat[slot]
        need(manifest.get("name")==row["installedName"] and manifest.get("version")==record["version"]==row["version"],"Installed identity mismatch: "+slot)
        for current,dirs,files in os.walk(folder,followlinks=False):
            dirs[:]=sorted(d for d in dirs if d!="node_modules" and not (Path(current)/d).is_symlink())
            for filename in sorted(files):
                if Path(filename).suffix.lower() not in EXTS: continue
                path=(Path(current)/filename).relative_to(ROOT).as_posix()
                fp=audit.fingerprints(audit.local_file(ROOT,path))
                s={"kind":"npm-package","path":path,"resolutionPath":slot,"name":manifest["name"],
                   "version":record["version"],"declaredPackageLicense":record.get("license"),
                   "noticeDigests":sorted(set(row["noticeDigests"])),**fp}
                matches[key(s)].append(s)
                sources.append(s)
    for asset in inv["assets"]:
        path=asset["path"]
        if Path(path).suffix.lower() not in EXTS: continue
        fp=audit.fingerprints(audit.local_file(ROOT,path))
        need(fp["gitBlob"]==asset["gitBlob"] and fp["bytes"]==asset["size"],"Managed font changed: "+path)
        s={"kind":"managed-source","path":path,"declaredAssetLicense":asset["license"],
           "reviewStatus":asset["status"],**fp}
        matches[key(s)].append(s)
        sources.append(s)
    rows=[]
    package_counts=Counter()
    managed_counts=Counter()
    findings=[]
    used_sources=set()
    for f in fontfiles:
        hits=matches.get(key(f),[])
        # Hash collisions across package versions/families are retained, never guessed.
        owners={s.get("resolutionPath",s["path"]) for s in hits}
        if not hits: findings.append({"code":"unmatched-historical-font","path":f["path"]})
        elif len(owners)>1: findings.append({"code":"multiple-candidate-source-owners","path":f["path"],"owners":sorted(owners)})
        for s in hits:
            used_sources.add(s["path"])
        for slot in {s["resolutionPath"] for s in hits if s["kind"]=="npm-package"}: package_counts[slot]+=1
        for family in {s["path"].rsplit("/",1)[0] for s in hits if s["kind"]=="managed-source"}: managed_counts[family]+=1
        expected={s["path"] for s in f["exactManagedSourceMatches"]}
        observed={s["path"] for s in hits if s["kind"]=="managed-source"}
        need(expected==observed,"Historical managed asset mapping mismatch: "+f["path"])
        rows.append({"path":f["path"],"sha256":f["sha256"],"bytes":f["bytes"],
                     "exactCandidateSources":[s["path"] for s in hits],"deliveryApproved":False})
    package_rows=[]
    for slot,record in sorted(lock.items()):
        if not slot or record.get("dev") or (record.get("license")!="OFL-1.1" and slot not in package_counts): continue
        package_rows.append({"resolutionPath":slot,"version":record["version"],"declaredPackageLicense":record.get("license"),
            "matchedHistoricalFiles":package_counts[slot],"noticeDigests":sorted(set(cat[slot]["noticeDigests"])),
            "fontSpecificLicenseReviewRequired":True,"deliveryApproved":False})
    print(json.dumps({"schemaVersion":1,"status":"historical-built-font-byte-mapping-review-only",
        "releaseReady":False,"distributionApproved":False,"historicalBuildRevision":old["revision"],
        "historicalReportSha256":HISTORICAL_SHA,"lockfileSha256":sha(lockraw),"resourceInventorySha256":sha(invraw),
        "historicalFontCount":len(rows),"matchedFiles":sum(bool(r["exactCandidateSources"]) for r in rows),
        "unmatchedFiles":sum(not r["exactCandidateSources"] for r in rows),"sourceCandidates":len(sources),
        "usedSourcePaths":len(used_sources),"oflPackageCount":sum(r["declaredPackageLicense"]=="OFL-1.1" for r in package_rows),
        "oflPackagesMatched":sum(r["declaredPackageLicense"]=="OFL-1.1" and r["matchedHistoricalFiles"]>0 for r in package_rows),
        "managedFamilyMatches":dict(managed_counts),"packages":package_rows,"findings":findings,
        "files":rows,"sourceRecords":[s for s in sources if s["path"] in used_sources],
        "limitations":["Historical build inventory, not a fresh dist or Cloudflare deployment.",
            "Byte identity gives candidate source attribution, not proof of actual import or font license applicability.",
            "Package license may not cover fonts (e.g. KaTeX); verify font-specific notices and reserved names separately.",
            "Does not inspect remote fonts, document export embeddings, transformed bytes or font name tables.",
            "No font files are exported or published."]},indent=2,ensure_ascii=False))
if __name__=="__main__": main()
