#!/usr/bin/env python3
"""Offline comparison of accepted Met preview and thumbnail files.

Exact reproduction is evidence of a possible transformation, not historical authorship.
No font, image or other binary is written or published.
"""
import hashlib
import io
import json
from pathlib import Path
import sys
from PIL import Image, ImageChops, ImageStat

ROOT=Path(__file__).resolve().parents[1]
PIN="472cd271511f3a77d256cd8d146c655f733ebfcd3c5e701cd6592f7951d49e22"
ART="src/cover/masters/art/"
Image.MAX_IMAGE_PIXELS=30_000_000

def require(ok,msg):
    if not ok: raise ValueError(msg)
def sha(b): return hashlib.sha256(b).hexdigest()
def blob(b): return hashlib.sha1(b"blob "+str(len(b)).encode()+b"\0"+b).hexdigest()
def checked_image(record,expected):
    require(record["path"]==expected,"Unexpected image path")
    p=ROOT/expected
    require(p.is_file() and not p.is_symlink() and p.resolve().is_relative_to(ROOT),"Unsafe image path")
    require(p.stat().st_size==record["bytes"]<=16*1024*1024,"Image size mismatch")
    raw=p.read_bytes()
    require(sha(raw)==record["sha256"] and blob(raw)==record["gitBlob"],"Image changed")
    with Image.open(io.BytesIO(raw)) as im:
        require(im.format=="JPEG" and 0<im.width*im.height<=Image.MAX_IMAGE_PIXELS,"Unexpected image")
        im.load()
        return raw,im.convert("RGB"),{"dimensions":[im.width,im.height],
          "exifPresent":bool(im.info.get("exif")),"iccPresent":bool(im.info.get("icc_profile")),
          "progressive":bool(im.info.get("progressive") or im.info.get("progression")),
          "quantization":im.quantization,"jfifDensity":im.info.get("jfif_density")}

def main():
    require(len(sys.argv)==2,"Usage: review-met-thumbnail-lineage.py MET_REPORT")
    raw=Path(sys.argv[1]).read_bytes()
    require(sha(raw)==PIN,"Accepted rights report changed")
    j=json.loads(raw)
    require(j["releaseReady"] is False and j["distributionApproved"] is False
      and not j["findings"] and j["counts"]["allApiChecksMatch"]==21,"Unexpected review state")
    rows=[]
    for r in j["objects"]:
        name="met-"+str(r["objectId"])+".jpg"
        pb,p,pm=checked_image(r["preview"],ART+name)
        tb,t,tm=checked_image(r["thumbnail"],ART+"thumb/"+name)
        # Evaluate only a finite set of conventional resize/encoding candidates.
        # Never use an approximate score as a rights or historical lineage decision.
        scores=[]; matches=[]
        for method in ("LANCZOS","BICUBIC","BILINEAR","BOX","HAMMING","NEAREST"):
            res=p.resize(t.size,getattr(Image.Resampling,method))
            mae=sum(ImageStat.Stat(ImageChops.difference(res,t)).mean)/3
            scores.append({"resampling":method,"meanAbsoluteRgbError":round(mae,4)})
            # Existing thumbnail quantization tables are used only for reproducibility.
            for subsampling in (0,1,2):
                for optimize in (False,True):
                    buf=io.BytesIO()
                    res.save(buf,format="JPEG",qtables=tm["quantization"],subsampling=subsampling,
                        optimize=optimize,progressive=tm["progressive"])
                    if buf.getvalue()==tb:
                        matches.append({"resampling":method,"subsampling":subsampling,"optimize":optimize,
                             "progressive":tm["progressive"],"encoding":"existing-thumbnail-quantization-tables"})
        rows.append({"objectId":r["objectId"],"previewSha256":sha(pb),"thumbnailSha256":sha(tb),
            "previewDimensions":pm["dimensions"],"thumbnailDimensions":tm["dimensions"],
            "aspectRatioDifference":round(abs(p.width/p.height-t.width/t.height),6),
            "bestResizeComparison":min(scores,key=lambda x:x["meanAbsoluteRgbError"]),
            "exactReproductionCandidates":matches,"exactReproductionFound":bool(matches),
            "historicalDerivationVerified":False,"originalImageBytesVerified":False,"deliveryApproved":False})
    require(len(rows)==21 and len({r["objectId"] for r in rows})==21,"Incomplete coverage")
    print(json.dumps({"schemaVersion":1,"status":"met-thumbnail-offline-reproduction-review-only",
      "releaseReady":False,"distributionApproved":False,"rightsReportSha256":PIN,
      "counts":{"objects":len(rows),"exactReproductionsFound":sum(r["exactReproductionFound"] for r in rows),
      "historicalDerivationsVerified":0},"rows":rows,
      "limitations":["Finite conventional resize/encoding candidate set, not exhaustive.",
      "Exact reconstruction demonstrates a reproducible transformation only, not historic origin.",
      "RGB error is diagnostic, not proof of provenance or image rights.",
      "No original image download, binary publication, print approval or release clearance."]},indent=2))
if __name__=="__main__": main()
