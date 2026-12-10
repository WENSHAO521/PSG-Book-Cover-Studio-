#!/usr/bin/env python3
"""Refresh Met Open Access object evidence and bind local derivative identities; no publication."""
import hashlib
import json
from pathlib import Path
from datetime import datetime, timezone
import time
from urllib.request import Request, urlopen
from urllib.error import URLError
from urllib.parse import urlsplit
import sys

ROOT=Path(__file__).resolve().parents[1]
ART="src/cover/masters/art/"
PINS={ART+"provenance.json":"5c900db8d06d50cfeaab23b3c9b78f1195724442",
      "config/resource-license-inventory.json":"4f0c908af0f08ae014b7edadff9ba8c413141006"}
API="https://collectionapi.metmuseum.org/public/collection/v1/objects/"
def require(ok,msg):
    if not ok: raise ValueError(msg)
def sha(b): return hashlib.sha256(b).hexdigest()
def blob(b): return hashlib.sha1(b"blob "+str(len(b)).encode()+b"\0"+b).hexdigest()
def read(path):
    p=ROOT/path
    require(p.is_file() and not p.is_symlink() and p.resolve().is_relative_to(ROOT),"Unsafe source "+path)
    require(0<p.stat().st_size<=16*1024*1024,"Unexpected source size "+path)
    return p.read_bytes()
def load(path):
    raw=read(path)
    require(blob(raw)==PINS[path],"Manifest changed "+path)
    return json.loads(raw)
def image_url(url):
    u=urlsplit(url)
    return u.scheme=="https" and u.netloc=="images.metmuseum.org" and u.path.startswith("/CRDImages/") and not u.query and not u.fragment
def get(obj):
    url=API+str(obj)
    for attempt in range(3):
        try:
            with urlopen(Request(url,headers={"Accept":"application/json","User-Agent":"PSG-resource-rights-review/1.0"}),timeout=15) as r:
                require(r.status==200 and r.url==url,"Unexpected API response")
                raw=r.read(1024*1024+1)
            require(0<len(raw)<=1024*1024,"Unexpected API size")
            return raw
        except (URLError,TimeoutError) as e:
            if attempt==2: raise
            time.sleep(2**attempt)
def local(path,assets):
    a=assets[path]; raw=read(path)
    require(blob(raw)==a["gitBlob"] and len(raw)==a["size"] and a["license"]=="CC0-1.0","Local image identity mismatch "+path)
    if "sha256" in a: require(sha(raw)==a["sha256"],"Local image hash mismatch "+path)
    return {"path":path,"bytes":len(raw),"sha256":sha(raw),"gitBlob":blob(raw)}
def main():
    require(len(sys.argv)==2,"Usage: refresh-met-art-rights.py OUTDIR")
    out=Path(sys.argv[1]).resolve()
    require(not out.exists() and not out.is_relative_to(ROOT),"Choose new output outside checkout")
    records=load(ART+"provenance.json")
    assets={a["path"]:a for a in load("config/resource-license-inventory.json")["assets"] if a["group"]=="met-art"}
    require(len(records)==21 and len(assets)==42,"Unexpected resource scope")
    out.mkdir()
    rows=[]; findings=[]; used=set()
    for r in records:
        obj=r["objectId"]
        require(type(obj) is int and obj>0 and r["id"]=="met-"+str(obj),"Invalid object identity")
        require(r["rights"]=="CC0-1.0" and image_url(r["imageUrl"]),"Invalid local source declaration")
        name=r["id"]+".jpg"
        require(r["preview"]["file"]==name,"Unexpected preview name")
        preview=local(ART+name,assets); thumb=local(ART+"thumb/"+name,assets)
        used.update((preview["path"],thumb["path"]))
        require(preview["sha256"]==r["preview"]["sha256"],"Preview provenance mismatch")
        row={"objectId":obj,"sourcePage":r["sourcePage"],"historicalImageUrl":r["imageUrl"],
             "historicalAccessionNumber":r["accessionNumber"],"preview":preview,"thumbnail":thumb,
             "thumbnailDerivationVerified":False,"originalImageBytesVerified":False,"deliveryApproved":False}
        try:
            raw=get(obj); j=json.loads(raw)
            require(isinstance(j,dict),"Unexpected API JSON")
            (out/(str(obj)+".json")).write_bytes(raw)
            checks={"objectIdMatches":j.get("objectID")==obj,
                    "accessionMatches":j.get("accessionNumber")==r["accessionNumber"],
                    "publicDomain":j.get("isPublicDomain") is True,
                    "historicalImageStillListed":r["imageUrl"] in [j.get("primaryImage"),j.get("primaryImageSmall")]+(j.get("additionalImages") or []),
                    "currentPrimaryImageValid":image_url(j.get("primaryImage") or "")}
            row.update({"apiSha256":sha(raw),"apiBytes":len(raw),"apiChecks":checks,
                        "currentTitle":j.get("title"),"currentCreditLine":j.get("creditLine"),
                        "currentPrimaryImage":j.get("primaryImage"),"apiEvidence":"all-checks-match" if all(checks.values()) else "review-required"})
            for key,ok in checks.items():
                if not ok: findings.append({"objectId":obj,"code":key})
        except (URLError,TimeoutError,ValueError,OSError) as e:
            row["apiEvidence"]="unavailable"
            findings.append({"objectId":obj,"code":"api-unavailable","detail":str(e)[:300]})
        rows.append(row)
        time.sleep(0.25)
    require(used==set(assets) and len({r["objectId"] for r in rows})==21,"Coverage mismatch")
    result={"schemaVersion":1,"status":"met-current-rights-metadata-review-only","releaseReady":False,"distributionApproved":False,
      "retrievedAt":datetime.now(timezone.utc).isoformat(),"policy":"https://www.metmuseum.org/hubs/open-access",
      "manifestGitBlobs":PINS,"objects":rows,"findings":findings,
      "counts":{"objects":21,"localImageIdentities":42,"allApiChecksMatch":sum(r["apiEvidence"]=="all-checks-match" for r in rows),
                "apiUnavailable":sum(r["apiEvidence"]=="unavailable" for r in rows),"thumbnailDerivationsVerified":0},
      "limitations":["Current object metadata and exact local file identities only. No original image downloaded or compared.",
        "A current matching image URL does not prove historical original bytes or thumbnail transformation lineage.",
        "No visual review, print-quality certification, rights clearance or binary publication."]}
    (out/"met-rights-review.json").write_text(json.dumps(result,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
    print(json.dumps({"counts":result["counts"],"findings":findings,"releaseReady":False},indent=2))
if __name__=="__main__": main()
