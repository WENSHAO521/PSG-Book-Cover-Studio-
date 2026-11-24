"""Exercise the actual output service engine with rendered Studio HTML."""
import io
import json
import sys
from pathlib import Path
from zipfile import ZipFile

import pymupdf
from PIL import Image
from output_server import export_job

browser, fixtures = sys.argv[1:]
html = json.loads(Path(fixtures).read_text(encoding="utf-8"))
documents = [{"name": mode, "html": source} for mode, source in html.items()]
data, mime = export_job(browser, {"format": "pdf", "documents": documents})
assert mime == "application/zip"
with ZipFile(io.BytesIO(data)) as archive:
    for filename in archive.namelist():
        payload = archive.read(filename)
        if filename.endswith(".pdf"):
            with pymupdf.open(stream=payload, filetype="pdf") as document:
                assert len(document) == 1
                assert "CropBox" in document.xref_object(document[0].xref)
                assert document[0].get_text().strip()
        elif filename.endswith(".json"):
            assert json.loads(payload)["pdf_boxes_written"]
for kind in ("svg", "png", "jpeg", "tiff"):
    data, mime = export_job(browser, {"format": kind, "dpi": 150, "documents": [documents[-1]]})
    if kind == "svg":
        assert b"<svg" in data
    else:
        with Image.open(io.BytesIO(data)) as image:
            assert (abs(image.width - 3118) <= 2 and abs(image.height - 1417) <= 2), image.size
            assert image.format.lower() == kind
print("P0 output integration passed: four PDF modes, ZIP reports, SVG, PNG, JPEG and TIFF")
