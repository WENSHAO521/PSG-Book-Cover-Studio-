#!/usr/bin/env python3
"""Compare synthetic actual PDF renders and pre-conversion RGB, not glyph geometry."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess

import numpy as np
from PIL import Image, ImageDraw


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("directory",type=Path)
    a=p.parse_args()
    root=a.directory
    meta=json.loads((root/"geometry.json").read_text())
    dpi=meta["dpi"]
    expected=(meta["width"],meta["height"])
    sizes={}
    images={}
    for name in ("native","cmyk"):
        subprocess.run(["pdftoppm","-f","1","-l","1","-r",str(dpi),"-png","-singlefile",str(root/(name+".pdf")),str(root/(name+"-render"))],check=True,timeout=120)
    for name,file in [("native","native-render.png"),("rgb","rgb.png"),("cmyk","cmyk-render.png")]:
        with Image.open(root/file) as src:
            sizes[name]=list(src.size)
            if any(abs(x-y)>8 for x,y in zip(src.size,expected)):
                raise ValueError("Unexpected rendered dimensions: "+name)
            im=src.convert("RGB")
            # At most 8 pixel dimension discrepancy from browser/PDF quantization.
            images[name]=im if im.size==expected else im.resize(expected,Image.Resampling.BICUBIC)
    scale=dpi/25.4
    gray={name:np.asarray(im.convert("L")) for name,im in images.items()}
    report={"schemaVersion":1,"status":"synthetic-pdf-render-diagnostic-only","dpi":dpi,
            "geometry":meta["geometry"],"template":meta.get("template","classic"),"binding":meta.get("binding","flapped"),"originalImageSizes":sizes,"comparisonSize":expected,
            "method":"Poppler PDF rasterization; small dimension normalization; luminance masks include artwork, not only text. No local registration or shift optimization.",
            "panels":{}}
    offset=meta["offset"]
    for panel in meta["panels"]:
        x0=round((offset+panel["x"])*scale)
        x1=round((offset+panel["x"]+panel["width"])*scale)
        y0=round(offset*scale)
        y1=expected[1]-y0
        regions={k:v[y0:y1,x0:x1] for k,v in gray.items()}
        if any(not v.size for v in regions.values()):
            raise ValueError("Empty panel")
        comparisons={}
        for a,b in (("native","rgb"),("native","cmyk"),("rgb","cmyk")):
            x,y=regions[a],regions[b]
            iou={}
            for threshold in (96,160,224):
                m,n=x<threshold,y<threshold
                union=int(np.count_nonzero(m|n))
                iou[str(threshold)]=float(np.count_nonzero(m&n)/union) if union else None
            comparisons[a+"-"+b]={"maskIoU":iou,"meanAbsLuminanceDifference":float(np.mean(np.abs(x.astype(np.int16)-y.astype(np.int16))))}
        report["panels"][panel["key"]]=comparisons
    # Rendered previews only: synthetic sample, no embedded font/profile/PDF bytes.
    thumb_width=1400
    thumb_height=round(expected[1]*thumb_width/expected[0])
    sheet=Image.new("RGB",(thumb_width+40,3*(thumb_height+42)+20),"white")
    draw=ImageDraw.Draw(sheet)
    for i,name in enumerate(("native","rgb","cmyk")):
        y=20+i*(thumb_height+42)
        draw.text((20,y),{"native":"Native PDF / Poppler","rgb":"RGB canvas / before color conversion","cmyk":"CMYK PDF / Poppler"}[name],fill="black")
        sheet.paste(images[name].resize((thumb_width,thumb_height),Image.Resampling.LANCZOS),(20,y+24))
    sheet.save(root/"comparison.png")
    report["previewSha256"]=hashlib.sha256((root/"comparison.png").read_bytes()).hexdigest()
    (root/"comparison.json").write_text(json.dumps(report,indent=2)+"\n")
    print(json.dumps(report,indent=2))


if __name__=="__main__":
    main()
