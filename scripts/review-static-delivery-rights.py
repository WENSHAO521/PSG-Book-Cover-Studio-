#!/usr/bin/env python3
"""Reconcile existing image/ICC manifests to exact historical built files, review only."""
import hashlib
import json
from collections import Counter
from pathlib import Path
import sys
from importlib import import_module

audit=import_module("audit-built-delivery")
icc=import_module("audit-icc-archives")
ROOT=Path(__file__).resolve().parents[1]
REPORT="9c9fb1a3e5b9770f76e9d034db40ee50262f2d3fc458678fe2bbcb7d7b7b6c07"
REVISION="447826f39a45638adce4271dd8dcadd626d7914a"
PINS={
 "config/resource-license-inventory.json":"4f0c908af0f08ae014b7edadff9ba8c413141006",
 "src/icc/resource-manifest.json":"1dc82f00f5bf99ccf48cc5343231d2ae5931a9c8",
 "src/cover/masters/art/provenance.json":"5c900db8d06d50cfeaab23b3c9b78f1195724442",
}
EXTS={".png",".jpg",".jpeg",".svg"}
def need(ok,msg):
    if not ok: raise ValueError(msg)
def sha(b): return hashlib.sha256(b).hexdigest()
def load(path):
    p=audit.local_file(ROOT,path)
    need(audit.fingerprints(p)["gitBlob"]==PINS[path],"Manifest changed: "+path)
    return json.loads(p.read_bytes())
def main():
    need(len(sys.argv)==2,"Usage: review-static-delivery-rights.py HISTORICAL_INVENTORY.json")
    raw=Path(sys.argv[1]).read_bytes()
    need(sha(raw)==REPORT,"Historical delivery report changed")
    old=json.loads(raw)
    need(old["revision"]==REVISION and old["releaseReady"] is False and old["distributionApproved"] is False,"Wrong review identity")
    inv,manifest,art=[load(p) for p in PINS]
    need(old["resourceInventory"]["gitBlob"]==PINS["config/resource-license-inventory.json"],"Wrong resource inventory")
    need(old["lockfile"]["sha256"]==sha((ROOT/"package-lock.json").read_bytes()),"Lock changed")
    assets={a["path"]:a for a in inv["assets"]}
    objects={a["id"]:a for a in art}
    need(len(objects)==21,"Unexpected Met object inventory")
    files=old["files"]
    images=[f for f in files if Path(f["path"]).suffix.lower() in EXTS]
    profiles=[f for f in files if Path(f["path"]).suffix.lower() in {".icc",".icm"}]
    need(len(images)==94 and len(profiles)==9,"Unexpected historical delivery scope")
    seen=set()
    rows=[]
    inspector=icc.Inspector(manifest)
    for f in images:
        matches=f["exactManagedSourceMatches"]
        need(len(matches)==1,"Image source not unique: "+f["path"])
        path=matches[0]["path"]
        need(path not in seen and path in assets,"Duplicate or unknown image source")
        seen.add(path)
        a=assets[path]
        source=audit.local_file(ROOT,path)
        fp=audit.fingerprints(source)
        need(fp["gitBlob"]==f["gitBlob"]==a["gitBlob"] and fp["sha256"]==f["sha256"] and fp["bytes"]==f["bytes"]==a["size"],"Image mismatch: "+path)
        row={"sourcePath":path,"deliveredPath":f["path"],**fp,"declaredLicense":a["license"],"deliveryApproved":False}
        if a["group"]=="met-art":
            r=objects[Path(path).stem]
            need(r["rights"]=="CC0-1.0" and a["license"]==r["rights"],"Unexpected Met rights declaration")
            need(r["sourcePage"]=="https://www.metmuseum.org/art/collection/search/"+str(r["objectId"]),"Met object identity mismatch")
            thumb="/thumb/" in path
            if not thumb:
                need(r["preview"]["file"]==Path(path).name and r["preview"]["sha256"]==fp["sha256"],"Preview provenance mismatch")
            row.update({"reviewCategory":"met-thumbnail-lineage-review" if thumb else "met-declared-cc0-preview",
                "objectId":r["objectId"],"sourcePage":r["sourcePage"],"accessionNumber":r["accessionNumber"],
                "rightsBasis":r["rightsBasis"],"visualReviewRecorded":r["visuallyReviewed"],
                "previewHashVerified":not thumb,"thumbnailDerivationVerified":False})
        else:
            need(a["license"] is None and a["group"]=="publication-art","Unexpected publication image scope")
            row["reviewCategory"]="concept-art-rights-required" if path.startswith("public/masters/concept/") else "brand-image-rights-required"
        rows.append(row)
        with source.open("rb") as stream:
            data=inspector.read(stream,fp["bytes"],path)
        if data is not None: inspector.inspect(data,path)
    absent=[]
    for a in inv["assets"]:
        if Path(a["path"]).suffix.lower() in EXTS and a["path"] not in seen:
            absent.append({"path":a["path"],"gitBlob":a["gitBlob"],"declaredLicense":a["license"],"group":a["group"],
                           "exactHistoricalBuiltMatch":False,"deliveryApproved":False})
    need(len(absent)==8,"Unexpected nonmatching source images")
    profile_rows=[]
    seen_profiles=set()
    for f in profiles:
        candidates=[r for r in manifest["profiles"] if r["sha256"]==f["sha256"]]
        need(len(candidates)==1,"Unknown standalone ICC")
        r=candidates[0]
        need(r["disposition"]=="trial" and r["license"]=="CC0-1.0" and r["path"] not in seen_profiles,"Wrong ICC disposition")
        seen_profiles.add(r["path"])
        fp=audit.fingerprints(audit.local_file(ROOT,r["path"]))
        need(fp["sha256"]==f["sha256"] and fp["gitBlob"]==r["gitBlob"]==f["gitBlob"] and fp["bytes"]==f["bytes"]==r["size"],"ICC identity mismatch")
        profile_rows.append({"sourcePath":r["path"],"deliveredPath":f["path"],**fp,"declaredLicense":r["license"],
            "source":r["source"],"condition":r["condition"],"disposition":r["disposition"],"deliveryApproved":False})
    need(seen_profiles=={r["path"] for r in manifest["profiles"] if r["disposition"]=="trial"},"Trial scope mismatch")
    isolated=[r for r in manifest["profiles"] if r["disposition"]=="isolated"]
    need(len(isolated)==5 and not any(f["sha256"] in {r["sha256"] for r in isolated+manifest["retired"]} for f in files),"Isolated/retired ICC in historical output")
    for r in isolated:
        fp=audit.fingerprints(audit.local_file(ROOT,r["path"]))
        need(fp["sha256"]==r["sha256"] and fp["gitBlob"]==r["gitBlob"] and fp["bytes"]==r["size"],"Isolated profile identity mismatch")
    result={"schemaVersion":1,"status":"historical-static-rights-scope-review-only","releaseReady":False,"distributionApproved":False,
        "historicalRevision":REVISION,"historicalReportSha256":REPORT,"manifestGitBlobs":PINS,
        "counts":{"images":len(rows),"imageReviewCategories":dict(Counter(r["reviewCategory"] for r in rows)),
            "sourceImagesWithoutExactHistoricalMatch":len(absent),"trialIcc":len(profile_rows),"isolatedIcc":len(isolated),
            "retiredIcc":len(manifest["retired"])},
        "images":rows,"sourceImagesWithoutExactHistoricalMatch":absent,"trialIcc":profile_rows,
        "isolatedIcc":isolated,"embeddedImageIccReview":inspector.report(),
        "cslSourceRecords":[{"path":a["path"],"gitBlob":a["gitBlob"],"declaredLicense":a["license"],
            "status":"transformed-content-attribution-review-required","deliveryApproved":False} for a in inv["assets"] if a["group"]=="csl"],
        "limitations":["Historical exact-byte mapping, not fresh product build or legal clearance.",
           "Met CC0 declaration and preview provenance are retained; no current museum API refresh, original image comparison or thumbnail lineage proof.",
           "No license inferred for concept artwork or brand assets. No source image exact match does not imply absence from transformed output.",
           "Embedded ICC inspection is limited to existing parser scope; unknown profile findings do not establish infringement.",
           "Standalone ICC candidate status remains trial or isolated; no physical print certification or historical deployment review.",
           "CSL records are source scope only; embedded transformed content, attribution and share-alike obligations remain separate.",
           "No image, font or ICC binaries published."]}
    print(json.dumps(result,indent=2,ensure_ascii=False))
if __name__=="__main__": main()
