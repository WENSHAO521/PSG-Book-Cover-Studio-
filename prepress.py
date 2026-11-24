"""Audit a PDF produced by export.mjs and optionally set its page boxes."""
import argparse
import json
import os
import re
import subprocess
import tempfile
from pathlib import Path

import pymupdf

PT = 72 / 25.4


def examine(source, export, dpi, svg):
    meta = json.loads(Path(str(source) + ".geometry.json").read_text(encoding="utf-8"))
    width, height = map(float, meta["psgPage"].split(","))
    trim_w, trim_h = map(float, meta["psgTrim"].split(","))
    offset = float(meta["psgOffset"])
    bleed = float(meta["psgBleed"])
    with pymupdf.open(source) as document:
        if len(document) != 1:
            raise ValueError(f"Expected one page, got {len(document)}")
        page = document[0]
        actual = [round(p / PT, 3) for p in (page.mediabox.width, page.mediabox.height)]
        if any(abs(a - e) > 0.3 for a, e in zip(actual, [width, height])):
            raise ValueError(f"Incorrect physical size: {actual} mm")
        trim = pymupdf.Rect(offset * PT, offset * PT, (offset + trim_w) * PT, (offset + trim_h) * PT)
        margin = max(0, offset - bleed) * PT
        bleed_box = pymupdf.Rect(margin, margin, width * PT - margin, height * PT - margin)
        if export:
            media = pymupdf.Rect(0, 0, width * PT, height * PT)
            page.set_mediabox(media)
            page.set_cropbox(page.mediabox)
            page.set_trimbox(page.mediabox if not offset else trim)
            page.set_bleedbox(page.mediabox if not margin else bleed_box)
            document.save(export, garbage=3, deflate=True)
            with pymupdf.open(export) as checked:
                for actual_box, expected_box in [(checked[0].mediabox, media),
                                                  (checked[0].trimbox, trim),
                                                  (checked[0].bleedbox, bleed_box),
                                                  (checked[0].cropbox, media)]:
                    if max(abs(a - b) for a, b in zip(actual_box, expected_box)) > .01:
                        raise ValueError("Written PDF page box did not match requested geometry")
        if dpi:
            page.get_pixmap(dpi=dpi, alpha=False).save(source.with_suffix(f".{dpi}dpi.png"))
        if svg:
            svg.write_text(page.get_svg_image(text_as_path=True), encoding="utf-8")
        fonts = []
        for xref, _, subtype, name, *_ in page.get_fonts(full=True):
            embedded = bool(xref and document.extract_font(xref)[3])
            if subtype == "Type3" and xref:
                _, char_procs = document.xref_get_key(xref, "CharProcs")
                embedded = char_procs != "null"
            fonts.append({"name": name, "subtype": subtype, "embedded": embedded})
        images = []
        for img in page.get_image_info():
            box = pymupdf.Rect(img["bbox"])
            if box.width and box.height:
                images.append({"dpi_x": round(72 * img["width"] / box.width, 1),
                               "dpi_y": round(72 * img["height"] / box.height, 1),
                               "color_space": img["cs-name"]})
        print(json.dumps({"pages": len(document), "media_mm": actual,
                          "trim_mm": [trim_w, trim_h], "pdf_boxes_written": bool(export),
                          "fonts": fonts, "searchable_characters": len(page.get_text().strip()),
                          "images": images, "full_color_space_status": "unverified"},
                         ensure_ascii=True, indent=2))

def render_html(source, output, browser):
    text = source.read_text(encoding="utf-8")
    data = dict(re.findall(r'data-psg-(page|trim|offset|bleed|mode)="([^"]*)"', text))
    if len(data) != 5:
        raise ValueError("Use a standalone HTML file exported by the studio")
    output = output.resolve()
    with tempfile.TemporaryDirectory(prefix="psg-print-", dir=output.parent) as profile:
        launcher = Path(__file__).with_name("render-pdf.mjs")
        completed = subprocess.run(["node", str(launcher), browser, str(source.resolve()), str(output), profile],
                                   capture_output=True, text=True, timeout=50)
        if completed.returncode:
            raise RuntimeError("Chromium rendering failed: " + completed.stderr[-900:])
    if not output.is_file():
        raise RuntimeError("The browser did not write a PDF")
    settings = {"psg" + k.title(): v for k, v in data.items()}
    Path(str(output) + ".geometry.json").write_text(json.dumps(settings), encoding="utf-8")
    return output


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("--boxes", type=Path, help="Write separate PDF with explicit page boxes")
    parser.add_argument("--png", type=int, choices=(300, 600), help="Rasterize at the chosen DPI")
    parser.add_argument("--svg", type=Path, help="Export the actual PDF page as SVG with outlined text")
    parser.add_argument("--render", type=Path, help="Render an input standalone HTML to this PDF path")
    parser.add_argument("--browser", default=os.environ.get("PSG_CHROMIUM"), help="Path to Edge or Chromium")
    args = parser.parse_args()
    if args.render and not args.browser:
        parser.error("--render requires --browser or PSG_CHROMIUM")
    source = render_html(args.source, args.render, args.browser) if args.render else args.source
    examine(source, args.boxes, args.png, args.svg)
