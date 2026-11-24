"""Serve the Studio and its print engine on localhost only."""
import argparse
import contextlib
import io
import json
import os
import re
import tempfile
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

import pymupdf
from prepress import examine, render_html

FORMATS = {"pdf": "application/pdf", "svg": "image/svg+xml", "png": "image/png",
           "jpeg": "image/jpeg", "tiff": "image/tiff"}
LIMIT = 32 * 1024 * 1024
CSP = ("default-src 'none'; script-src 'none'; connect-src 'none'; "
       "style-src 'unsafe-inline' https://fonts.googleapis.com; "
       "font-src data: https://fonts.gstatic.com; img-src data:; base-uri 'none'; form-action 'none'")

def export_job(browser, request):
    kind = request["format"]
    dpi = int(request.get("dpi", 300))
    if kind not in FORMATS or dpi not in (150, 300, 600):
        raise ValueError("Unsupported output format or resolution")
    documents = request["documents"]
    if not isinstance(documents, list) or not 1 <= len(documents) <= 24:
        raise ValueError("Select 1 to 24 volumes")
    if len(documents) > 1 and kind != "pdf":
        raise ValueError("Batch rendering currently supports PDF")
    output = io.BytesIO()
    with tempfile.TemporaryDirectory(prefix=".psg-output-", dir=Path(__file__).resolve().parent) as tmp:
        root = Path(tmp)
        with ZipFile(output, "w", ZIP_DEFLATED) as archive:
            for index, item in enumerate(documents, 1):
                html = item["html"]
                if not re.match(r'\s*<!doctype html>\s*<html\b', html, re.I) or not re.search(r'<head>', html, re.I):
                    raise ValueError("Expected Studio-generated HTML")
                source = root / f"{index}.html"
                source.write_text(re.sub(r'<head>', '<head><meta http-equiv="Content-Security-Policy" content="'+CSP+'">', html, count=1, flags=re.I), encoding="utf-8")
                raw = render_html(source, root / f"{index}.raw.pdf", browser)
                pdf = root / f"{index}.pdf"
                report = io.StringIO()
                with contextlib.redirect_stdout(report):
                    examine(raw, pdf, None, None)
                audit = json.loads(report.getvalue())
                with pymupdf.open(pdf) as document:
                    page = document[0]
                    audit["crop_box_pt"] = list(page.cropbox)
                    audit["vector_paths_detected"] = len(page.get_drawings())
                    audit["output_intent_status"] = "unverified"
                    audit["glyph_and_substitution_status"] = "unverified"
                    audit["barcode_verification_status"] = "unverified"
                    audit["pdfx_status"] = "not requested"
                    audit["results"] = [{"status": "pass", "check": "single page and page box geometry"}]
                    audit["results"] += [{"status": "warning", "check": "effective image resolution", **image}
                                         for image in audit["images"] if min(image["dpi_x"], image["dpi_y"]) < 300]
                    if any(not font["embedded"] for font in audit["fonts"]):
                        audit["results"].append({"status": "error", "check": "unembedded font resource"})
                        if 'data-psg-mode="print-bleed"' in html or 'data-psg-mode="marks"' in html:
                            raise ValueError("An unembedded font resource was detected in the generated PDF")
                    audit["results"].append({"status": "unverified", "check": "glyph coverage, substitutions, barcode geometry and output intent"})
                    if kind == "pdf":
                        payload = pdf.read_bytes()
                    elif kind == "svg":
                        payload = page.get_svg_image(text_as_path=True).encode("utf-8")
                    else:
                        pixels = (page.rect.width / 72) * (page.rect.height / 72) * dpi ** 2
                        if pixels > 200_000_000:
                            raise ValueError("Output exceeds 200 megapixels; select a lower resolution")
                        pixmap = page.get_pixmap(dpi=dpi, alpha=kind == "png" and bool(request.get("transparent")))
                        if kind == "tiff":
                            buffer = io.BytesIO()
                            pixmap.pil_save(buffer, format="TIFF", compression="tiff_lzw", dpi=(dpi, dpi))
                            payload = buffer.getvalue()
                        else:
                            payload = pixmap.tobytes(kind, jpg_quality=max(1, min(100, int(request.get("quality", 90)))))
                filename = re.sub(r'[\x00-\x1f/\\:*?"<>|]', '_', str(item.get("name", "cover")))[:100]
                audit_text = json.dumps(audit, indent=2)
                archive.writestr(f"{index:02d}-{filename}.{kind}", payload)
                archive.writestr(f"{index:02d}-{filename}.preflight.json", audit_text)
                if len(documents) == 1 and not request.get("bundle"):
                    return payload, FORMATS[kind]
    return output.getvalue(), "application/zip"


class Handler(SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path == "/api/output":
            self.respond(b'{"engine":"psg-local"}', "application/json")
            return
        super().do_GET()

    def respond(self, payload, content_type, status=200):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(payload)

    def do_POST(self):
        origin = self.headers.get("Origin", "")
        host = f"127.0.0.1:{self.server.server_port}"
        if (self.path != "/api/output" or origin != "http://"+host or self.headers.get("Host") != host
                or self.headers.get_content_type() != "application/json"):
            self.send_error(403)
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= LIMIT:
                raise ValueError("Output job exceeds the 32 MiB limit")
            payload, mime = export_job(self.server.browser, json.loads(self.rfile.read(length)))
            self.respond(payload, mime)
        except (BrokenPipeError, ConnectionResetError):
            return
        except Exception as exc:
            self.respond(json.dumps({"error": str(exc)}).encode("utf-8"), "application/json", 422)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--browser", default=os.environ.get("PSG_CHROMIUM", r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"))
    parser.add_argument("--port", default=8000, type=int)
    args = parser.parse_args()
    root = Path(__file__).resolve().parent / "dist"
    if not (root / "index.html").is_file():
        parser.error("Run npm run build first")
    from functools import partial
    with ThreadingHTTPServer(("127.0.0.1", args.port), partial(Handler, directory=str(root))) as server:
        server.browser = args.browser
        print(f"PSG Studio: http://127.0.0.1:{args.port}/", flush=True)
        server.serve_forever()
